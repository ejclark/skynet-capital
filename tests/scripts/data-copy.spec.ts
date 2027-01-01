import { createHash } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { filesUnder, readCopy, writeCopy } from "../../scripts/data-copy/archive.mjs";
import { copyIfDue, slotFor } from "../../scripts/data-copy/nightly.mjs";
import { authorization, copyConfig, r2 } from "../../scripts/data-copy/r2.mjs";
import { startDataCopy } from "../../src/scripts/data-copy-wiring.js";

// The nightly off-machine copy. What matters is the way back: a copy that can't be opened, or that
// lost a file, has to fail loudly, both on the night it is made and on the day it is needed.
// Every byte here is made up.

const passphrase = "a-long-made-up-passphrase-for-tests";
const config = {
  account: "0123456789abcdef0123456789abcdef",
  bucket: "made-up-bucket",
  keyId: "made-up-id",
  keySecret: "made-up-secret",
  passphrase,
};
const env = {
  SKYNET_DATA_COPY_ACCOUNT: config.account,
  SKYNET_DATA_COPY_BUCKET: config.bucket,
  SKYNET_DATA_COPY_KEY_ID: config.keyId,
  SKYNET_DATA_COPY_KEY_SECRET: config.keySecret,
  SKYNET_DATA_COPY_PASSPHRASE: passphrase,
};
const LONG = `activity/${"a-long-folder-name/".repeat(5)}${"n".repeat(60)}.jsonl`;

let dir: string;
let root: string;
let db: DatabaseSync;
const put = (path: string, data: string | Buffer) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), data);
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "data-copy-spec-"));
  root = join(dir, "data");
  put("participants.json", '{"v":1,"enc":true}');
  put("empty.json", "");
  put("history/one.jsonl", '{"equity":1}\n'.repeat(20_000));
  put("history/exact-block.bin", Buffer.alloc(1024, 7));
  put(LONG, "deep\n");
  put("allowlist.json.tmp", "half written");
  mkdirSync(join(root, "insights"));
  db = new DatabaseSync(join(root, "insights/decisions.db"));
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE t (n INTEGER); INSERT INTO t VALUES (1),(2),(3)");
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const make = async () => {
  const file = join(dir, "copy");
  await writeCopy({ root, out: file, passphrase });
  return file;
};

describe("a copy and its way back", () => {
  it("brings every file back byte for byte, long paths and empty files included", async () => {
    const out = join(dir, "back");
    const { files } = await readCopy({ file: await make(), passphrase, out });
    const expected = await filesUnder(root);
    expect(files).toBe(6);
    expect(await filesUnder(out)).toEqual(expected);
    for (const path of expected.filter((p) => !p.endsWith(".db"))) {
      expect(readFileSync(join(out, path)).equals(readFileSync(join(root, path)))).toBe(true);
    }
  });

  it("copies a database that is open and has rows only in its write-ahead log", async () => {
    const out = join(dir, "back");
    await readCopy({ file: await make(), passphrase, out });
    const back = new DatabaseSync(join(out, "insights/decisions.db"));
    expect(back.prepare("SELECT sum(n) AS total FROM t").get()?.total).toBe(6);
    back.close();
  });

  it("leaves half-written scratch files out", async () => {
    expect(await filesUnder(root)).not.toContain("allowlist.json.tmp");
  });

  it("keeps nothing readable in the stored file", async () => {
    const stored = readFileSync(await make());
    expect(stored.includes("participants.json")).toBe(false);
    expect(stored.includes("equity")).toBe(false);
  });

  it("refuses a wrong passphrase and leaves no folder behind", async () => {
    const out = join(dir, "back");
    const file = await make();
    await expect(readCopy({ file, passphrase: "wrong", out })).rejects.toThrow(/can't be used/);
    expect(existsSync(out)).toBe(false);
    expect(existsSync(`${out}.partial`)).toBe(false);
  });

  it("refuses a copy with one byte changed, wherever it is, or cut short", async () => {
    const good = readFileSync(await make());
    const bad = join(dir, "bad");
    for (const at of [0, 10, 30, Math.floor(good.length / 2), good.length - 20, good.length - 1]) {
      const bytes = Buffer.from(good);
      bytes[at] = (bytes[at] ?? 0) ^ 1;
      writeFileSync(bad, bytes);
      await expect(readCopy({ file: bad, passphrase })).rejects.toThrow(/can't be used/);
    }
    writeFileSync(bad, good.subarray(0, good.length - 5000));
    await expect(readCopy({ file: bad, passphrase })).rejects.toThrow(/can't be used/);
  });

  it("never writes over a folder that is already there", async () => {
    await expect(readCopy({ file: await make(), passphrase, out: root })).rejects.toThrow(/exists/);
  });

  it("refuses to copy an empty disk, so a missing mount can't replace a good copy", async () => {
    const bare = join(dir, "bare");
    mkdirSync(bare);
    await expect(writeCopy({ root: bare, out: join(dir, "c"), passphrase })).rejects.toThrow(
      /nothing to copy/,
    );
  });
});

/** A stand-in for storage that checks what the real one checks, then keeps the object. */
function fakeStorage() {
  const objects = new Map<string, { body: Buffer; day: string | null }>();
  const calls: { method: string; url: URL; headers: Headers }[] = [];
  const answer = async (input: unknown, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input));
    const headers = new Headers(init.headers);
    const method = init.method ?? "GET";
    calls.push({ method, url, headers });
    if (method === "PUT") {
      const body = Buffer.from(await (init.body as Blob).arrayBuffer());
      const hash = createHash("sha256").update(body).digest("hex");
      if (hash !== headers.get("x-amz-content-sha256")) return new Response(null, { status: 400 });
      objects.set(url.pathname, { body, day: headers.get("x-amz-meta-day") });
      return new Response(null, { status: 200 });
    }
    const found = objects.get(url.pathname);
    if (!found) return new Response(null, { status: 404 });
    return new Response(method === "HEAD" ? null : new Uint8Array(found.body), {
      headers: { "x-amz-meta-day": found.day ?? "" },
    });
  };
  return { objects, calls, fetch: answer as typeof fetch };
}

describe("one night", () => {
  const night = new Date("2026-12-25T08:30:00Z");

  it("stores a copy that downloads and restores, once a day", async () => {
    const storage = fakeStorage();
    const store = r2(config, { fetch: storage.fetch });
    const first = await copyIfDue({ root, passphrase, store, now: night });
    expect(first.stored?.files).toBe(6);
    const again = await copyIfDue({ root, passphrase, store, now: night });
    expect(again.skipped).toBe("already stored");

    const file = join(dir, "downloaded");
    await store.get(slotFor("2026-12-25"), file);
    expect((await readCopy({ file, passphrase, out: join(dir, "back") })).files).toBe(6);
    expect(storage.calls.every((c) => c.url.host.endsWith(".r2.cloudflarestorage.com"))).toBe(true);
  });

  it("replaces last month's copy in the same slot, and waits for the hour", async () => {
    const storage = fakeStorage();
    const store = r2(config, { fetch: storage.fetch });
    const at = (iso: string) => copyIfDue({ root, passphrase, store, now: new Date(iso) });
    expect((await at("2026-12-25T07:59:00Z")).skipped).toBe("too early");
    await at("2026-12-25T08:00:00Z");
    expect((await at("2027-01-25T08:00:00Z")).stored).toBeDefined();
    expect(storage.objects.size).toBe(1);
  });

  it("says so when storage refuses, instead of passing for a good night", async () => {
    const no = (() => Promise.resolve(new Response(null, { status: 403 }))) as typeof fetch;
    const store = r2(config, { fetch: no });
    await expect(copyIfDue({ root, passphrase, store, now: night })).rejects.toThrow(/403/);
  });

  it("copies a log that is being written to at the same moment", async () => {
    const busy = setInterval(() => appendFileSync(join(root, "history/one.jsonl"), "{}\n"), 0);
    try {
      const store = r2(config, { fetch: fakeStorage().fetch });
      expect((await copyIfDue({ root, passphrase, store, now: night })).stored?.files).toBe(6);
    } finally {
      clearInterval(busy);
    }
  });
});

describe("signing", () => {
  // Amazon's own published examples (S3 docs, "Signature Calculations for the Authorization
  // Header"), with its published example key. Matching them is what stands in for real storage.
  const example = {
    keyId: "AKIAIOSFODNN7EXAMPLE",
    keySecret: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
    region: "us-east-1",
    service: "s3",
  };
  const host = "examplebucket.s3.amazonaws.com";
  const at = { host, "x-amz-date": "20130524T000000Z" };

  it("matches the published download example", () => {
    const signed = authorization({
      ...example,
      method: "GET",
      url: new URL(`https://${host}/test.txt`),
      headers: {
        ...at,
        range: "bytes=0-9",
        "x-amz-content-sha256": createHash("sha256").digest("hex"),
      },
    });
    expect(signed).toContain(
      "Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41",
    );
  });

  it("matches the published upload example", () => {
    const signed = authorization({
      ...example,
      method: "PUT",
      url: new URL(`https://${host}/test%24file.text`),
      headers: {
        ...at,
        date: "Fri, 24 May 2013 00:00:00 GMT",
        "x-amz-storage-class": "REDUCED_REDUNDANCY",
        "x-amz-content-sha256": createHash("sha256")
          .update("Welcome to Amazon S3.")
          .digest("hex"),
      },
    });
    expect(signed).toContain(
      "Signature=98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd",
    );
  });
});

describe("the switch", () => {
  it("stays off with nothing set, a part set, or a weak passphrase", () => {
    expect(copyConfig({}).reason).toBe("not set up");
    expect(copyConfig({ ...env, SKYNET_DATA_COPY_KEY_ID: undefined }).reason).toContain("KEY_ID");
    expect(copyConfig({ ...env, SKYNET_DATA_COPY_PASSPHRASE: "short" }).reason).toContain("24");
    expect(copyConfig({ ...env, SKYNET_DATA_COPY_ACCOUNT: "pub-1.r2.dev" }).config).toBe(undefined);
    expect(copyConfig(env).config).toEqual(config);
  });

  it("starts nothing without the settings, or offline", () => {
    expect(startDataCopy({}, "live")).toBe(undefined);
    expect(startDataCopy(env, "offline")).toBe(undefined);
    const stop = startDataCopy(env, "live");
    expect(stop).toBeDefined();
    stop?.();
  });
});
