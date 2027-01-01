// One encrypted file holding everything on the data disk, and the way back out of it.
//
// Plain Node, no packages: on the day this is needed, the repo and Node may be all there is. Inside
// the encryption it is an ordinary .tar.gz, so nothing here is the only program that can read it.
//
// On disk: MAGIC · salt(16) · iv(12) · AES-256-GCM(gzip(tar)) · tag(16). The last file in the tar is
// MANIFEST.json, the size and SHA-256 of every other file, and a copy is only good when all match.
// Everything streams: the server that makes copies has 512 MB and a history of running out (#4425).
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { mkdir, mkdtemp, open, readdir, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";

const MAGIC = Buffer.from("SKYCOPY1");
const HEAD = MAGIC.length + 16 + 12;
const TAG = 16;
const BLOCK = 512;
const MANIFEST = "MANIFEST.json";

const keyFrom = (passphrase, salt) => scryptSync(passphrase, salt, 32);
const sha256 = () => createHash("sha256");

/** Half-written and scratch files: `.tmp` is renamed when complete, and SQLite is copied its own way. */
const isScratch = (name) => /\.(tmp|db-wal|db-shm|db-journal)$/.test(name) || name === "lost+found";

/** Every file under `root`, as paths with forward slashes, sorted. */
export async function filesUnder(root) {
  const found = [];
  const walk = async (rel) => {
    for (const entry of await readdir(join(root, rel), { withFileTypes: true })) {
      if (isScratch(entry.name)) continue;
      const path = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) found.push(path);
    }
  };
  await walk("");
  return found.sort();
}

/** A ustar header. A path too long for the format throws: a copy never leaves a file out quietly. */
function tarHeader(path, size, mtimeMs) {
  let name = path;
  let prefix = "";
  if (Buffer.byteLength(name) > 100) {
    const cut = path.indexOf("/", Math.max(0, path.length - 101));
    prefix = path.slice(0, Math.max(0, cut));
    name = path.slice(cut + 1);
    if (cut < 1 || Buffer.byteLength(name) > 100 || Buffer.byteLength(prefix) > 155) {
      throw new Error(`path too long to copy: ${path}`);
    }
  }
  const octal = (n, width) => `${Math.floor(n).toString(8).padStart(width - 1, "0")}\0`;
  const h = Buffer.alloc(BLOCK);
  h.write(name, 0);
  h.write(`${octal(0o600, 8)}${octal(0, 8)}${octal(0, 8)}`, 100);
  h.write(octal(size, 12), 124);
  h.write(octal(mtimeMs / 1000, 12), 136);
  h.write("        0", 148); // the checksum counts itself as spaces; then type 0, an ordinary file
  h.write("ustar\x0000", 257);
  h.write(prefix, 345);
  const checksum = h.reduce((a, b) => a + b, 0);
  h.write(`${octal(checksum, 7)} `, 148);
  return h;
}
const padding = (size) => Buffer.alloc((BLOCK - (size % BLOCK)) % BLOCK);

/**
 * One file into the tar. Its size is fixed when it is opened, so a log still being appended to is
 * copied up to that point; a torn last line is skipped by the stores' own readers (jsonl-store.ts).
 */
async function* tarFile(path, source, manifest) {
  const handle = await open(source, "r");
  try {
    const { size, mtimeMs } = await handle.stat();
    yield tarHeader(path, size, mtimeMs);
    const hash = sha256();
    let read = 0;
    if (size > 0) {
      for await (const chunk of handle.createReadStream({ end: size - 1, autoClose: false })) {
        hash.update(chunk);
        read += chunk.length;
        yield chunk;
      }
    }
    if (read !== size) throw new Error(`${path} shrank while it was being copied`);
    yield padding(size);
    manifest.files.push({ path, size, sha256: hash.digest("hex") });
  } finally {
    await handle.close();
  }
}

/** The whole disk as a tar. A live SQLite file goes through SQLite's own backup, never a raw read. */
async function* tarOf(root, scratch, manifest) {
  for (const path of await filesUnder(root)) {
    if (!path.endsWith(".db")) {
      yield* tarFile(path, join(root, path), manifest);
      continue;
    }
    const still = join(scratch, "still.db");
    const db = new DatabaseSync(join(root, path), { readOnly: true });
    try {
      await backup(db, still);
    } finally {
      db.close();
    }
    yield* tarFile(path, still, manifest);
    await rm(still, { force: true });
  }
  if (manifest.files.length === 0) throw new Error(`nothing to copy under ${root}`);
  const list = Buffer.from(JSON.stringify(manifest));
  yield tarHeader(MANIFEST, list.length, Date.parse(manifest.made));
  yield list;
  yield padding(list.length);
  yield Buffer.alloc(BLOCK * 2);
}

/** Copy everything under `root` into the encrypted file `out`. Returns what went in. */
export async function writeCopy({ root, out, passphrase, made = new Date() }) {
  const manifest = { made: made.toISOString(), files: [] };
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const head = Buffer.concat([MAGIC, salt, iv]);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(passphrase, salt), iv);
  cipher.setAAD(head);
  const scratch = await mkdtemp(join(tmpdir(), "data-copy-"));
  try {
    await pipeline(
      tarOf(root, scratch, manifest),
      createGzip(),
      async function* seal(source) {
        yield head;
        for await (const chunk of source) yield cipher.update(chunk);
        yield cipher.final();
        yield cipher.getAuthTag();
      },
      createWriteStream(out, { mode: 0o600 }),
    );
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
  return summary(manifest);
}

const summary = (manifest) => ({
  made: manifest.made,
  files: manifest.files.length,
  bytes: manifest.files.reduce((sum, f) => sum + f.size, 0),
});

/** The decrypted bytes of a copy; ends in an error if a single byte of it was changed. */
async function* unseal(file, passphrase) {
  const { size } = await stat(file);
  if (size < HEAD + TAG) throw new Error("too short to be a copy");
  const handle = await open(file, "r");
  try {
    const head = (await handle.read(Buffer.alloc(HEAD), 0, HEAD, 0)).buffer;
    const tag = (await handle.read(Buffer.alloc(TAG), 0, TAG, size - TAG)).buffer;
    if (!head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("not a Skynet data copy");
    const salt = head.subarray(MAGIC.length, MAGIC.length + 16);
    const decipher = createDecipheriv(
      "aes-256-gcm",
      keyFrom(passphrase, salt),
      head.subarray(HEAD - 12),
    );
    decipher.setAAD(head);
    decipher.setAuthTag(tag);
    if (size > HEAD + TAG) {
      for await (const chunk of createReadStream(file, { start: HEAD, end: size - TAG - 1 })) {
        yield decipher.update(chunk);
      }
    }
    yield decipher.final();
  } finally {
    await handle.close();
  }
}

/** Reads exact byte counts off a stream of chunks of any size. */
function byteReader(source) {
  const chunks = source[Symbol.asyncIterator]();
  let held = Buffer.alloc(0);
  async function* take(count) {
    let left = count;
    while (left > 0) {
      if (held.length === 0) {
        const next = await chunks.next();
        if (next.done) throw new Error("the copy ends early");
        held = next.value;
        continue;
      }
      const part = held.subarray(0, left);
      held = held.subarray(part.length);
      left -= part.length;
      yield part;
    }
  }
  const bytes = async (count) => {
    const parts = [];
    for await (const part of take(count)) parts.push(part);
    return Buffer.concat(parts);
  };
  const drain = async () => {
    let next = await chunks.next();
    while (!next.done) next = await chunks.next();
  };
  return { take, bytes, drain };
}

const text = (block, from, length) =>
  block
    .subarray(from, from + length)
    .toString()
    .split("\0")[0];

/** Where the bytes go when a copy is only being checked. */
const nowhere = () => new Writable({ write: (_chunk, _encoding, done) => done() });

/** A path from inside a copy may only land inside the folder being restored into. */
function safePath(out, path) {
  const parts = path.split("/");
  if (path.includes("\\") || parts.some((p) => p === "" || p === "." || p === "..")) {
    throw new Error(`refusing to restore outside the folder: ${path}`);
  }
  return join(out, parts.join(sep));
}

/** Walk the tar, hashing every file and writing it under `out` when there is one. */
async function unpack(source, out) {
  const reader = byteReader(source);
  const seen = new Map();
  let manifest;
  for (;;) {
    const h = await reader.bytes(BLOCK);
    if (h.every((b) => b === 0)) break;
    const prefix = text(h, 345, 155);
    const path = prefix ? `${prefix}/${text(h, 0, 100)}` : text(h, 0, 100);
    const size = Number.parseInt(text(h, 124, 12), 8);
    if (path === MANIFEST) {
      manifest = JSON.parse((await reader.bytes(size)).toString());
    } else {
      const hash = sha256();
      const body = async function* () {
        for await (const part of reader.take(size)) {
          hash.update(part);
          yield part;
        }
      };
      const target = out && safePath(out, path);
      if (target) await mkdir(dirname(target), { recursive: true });
      await pipeline(body(), target ? createWriteStream(target, { mode: 0o600 }) : nowhere());
      seen.set(path, hash.digest("hex"));
    }
    await reader.bytes(padding(size).length);
  }
  await reader.drain(); // the encryption's own check runs on the last byte
  if (!manifest) throw new Error("the copy has no list of its files");
  const wrong = manifest.files.filter((f) => seen.get(f.path) !== f.sha256).map((f) => f.path);
  if (wrong.length > 0 || seen.size !== manifest.files.length) {
    throw new Error(`the copy does not match its own list: ${wrong.join(", ") || "extra files"}`);
  }
  return manifest;
}

/** SQLite's own health check on every database that came back. */
async function checkDatabases(out, manifest) {
  for (const { path } of manifest.files.filter((f) => f.path.endsWith(".db"))) {
    const db = new DatabaseSync(join(out, path), { readOnly: true });
    try {
      const { integrity_check: verdict } = db.prepare("PRAGMA integrity_check").get();
      if (verdict !== "ok") throw new Error(`${path} came back damaged: ${verdict}`);
    } finally {
      db.close();
    }
  }
}

/**
 * Open a copy and prove it: decrypt, unpack, and match every file to the list. With `out`, also
 * write the files there; the folder appears only once everything has checked out.
 */
export async function readCopy({ file, passphrase, out }) {
  if (out && existsSync(out)) throw new Error(`${out} already exists; restore into a new folder`);
  const partial = out ? `${out}.partial` : undefined;
  let manifest;
  try {
    if (partial) {
      await rm(partial, { recursive: true, force: true });
      await mkdir(partial, { recursive: true });
    }
    await pipeline(unseal(file, passphrase), createGunzip(), async (source) => {
      manifest = await unpack(source, partial);
    });
    if (partial) {
      await checkDatabases(partial, manifest);
      await rename(partial, out);
    }
  } catch (cause) {
    if (partial) await rm(partial, { recursive: true, force: true });
    const why = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`this copy can't be used (wrong passphrase, or damaged): ${why}`, { cause });
  }
  return summary(manifest);
}
