import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "@rstest/core";
import {
  assetFor,
  download,
  type FetchLike,
  FLYCTL_VERSION,
  type FlyctlAsset,
  INSTALL_DIR,
  install,
  isPinnedVersion,
} from "../../scripts/install-flyctl.mjs";

// #8951 (2026-12-07): both `Set up flyctl` attempts in `release · deploy` died on `socket hang up`,
// because setup-flyctl asks api.fly.io/app/flyctl_releases for every version, pinned or not, and
// that path of Fly's web app was down. These specs pin the replacement's three promises: a cached
// binary needs no network, a fresh install never asks Fly anything, and a host blip shorter than the
// retry budget is not a red deploy — while a wrong URL or the wrong bytes still are.

const noWait = () => Promise.resolve();
const quiet = (_line: string) => undefined;

/** A fetch that replays `answers` in order: a number is an HTTP status, an Error a dropped socket. */
function replay(answers: Array<number | Error | Buffer>) {
  const calls: string[] = [];
  const fetchImpl: FetchLike = (url) => {
    calls.push(url);
    const next = answers.shift();
    if (next instanceof Error) return Promise.reject(next);
    if (typeof next === "number") {
      return Promise.resolve({
        ok: false,
        status: next,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
      });
    }
    const bytes = next ?? Buffer.alloc(0);
    return Promise.resolve({
      ok: true,
      status: 200,
      arrayBuffer: () => Promise.resolve(Uint8Array.from(bytes).buffer),
    });
  };
  return { calls, fetchImpl };
}

const hangUp = () =>
  Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

/** A tarball holding a stand-in `flyctl` that answers `version` like the real one. */
function fakeRelease(version = FLYCTL_VERSION): { bytes: Buffer; asset: FlyctlAsset } {
  const work = mkdtempSync(join(tmpdir(), "flyctl-src-"));
  const bin = join(work, "flyctl");
  writeFileSync(bin, `#!/bin/sh\necho "flyctl v${version} linux/amd64 Commit: test"\n`);
  chmodSync(bin, 0o755);
  const tarball = join(work, "out.tar.gz");
  execFileSync("tar", ["-czf", tarball, "-C", work, "flyctl"]);
  const bytes = readFileSync(tarball);
  rmSync(work, { recursive: true, force: true });
  return {
    bytes,
    asset: { name: "flyctl.tar.gz", sha256: sha(bytes), url: "https://example.test/f" },
  };
}

const freshDir = () => join(mkdtempSync(join(tmpdir(), "flyctl-dir-")), "bin");

describe("install-flyctl — where the binary comes from", () => {
  it("downloads the pinned release straight from GitHub, never through Fly's web app", () => {
    const { url } = assetFor("linux", "x64");
    expect(url).toBe(
      `https://github.com/superfly/flyctl/releases/download/v${FLYCTL_VERSION}/flyctl_${FLYCTL_VERSION}_Linux_x86_64.tar.gz`,
    );
    expect(url).not.toContain("fly.io");
  });

  it("refuses a platform it has no pinned digest for, naming the fix", () => {
    expect(() => assetFor("darwin", "arm64")).toThrow(/add its name and sha256 to ASSETS/);
  });

  it("recognises the pinned build from its own `version` line, and nothing else", () => {
    expect(isPinnedVersion(`flyctl v${FLYCTL_VERSION} linux/amd64 Commit: ab8d26d`)).toBe(true);
    expect(isPinnedVersion("flyctl v0.4.98 linux/amd64 Commit: x")).toBe(false);
    expect(isPinnedVersion(`flyctl v${FLYCTL_VERSION}1 linux/amd64`)).toBe(false);
    expect(isPinnedVersion("")).toBe(false);
  });
});

describe("install-flyctl — a host blip is not a red deploy", () => {
  const { bytes, asset } = fakeRelease();

  it("rides out dropped sockets and 5xx answers inside the retry budget (#7106, #8951)", async () => {
    const { calls, fetchImpl } = replay([hangUp(), 504, 503, bytes]);
    const got = await download(asset, { fetchImpl, sleep: noWait, log: quiet });
    expect(sha(got)).toBe(asset.sha256);
    expect(calls).toHaveLength(4);
  });

  it("waits longer than #7106's 35s blip across its attempts", async () => {
    const slept: number[] = [];
    const { fetchImpl } = replay([504, 504, 504, bytes]);
    await download(asset, {
      fetchImpl,
      sleep: async (ms) => void slept.push(ms),
      log: quiet,
    });
    expect(slept.reduce((a, b) => a + b, 0)).toBeGreaterThan(35_000);
  });

  it("fails after the last attempt, naming every failure", async () => {
    const { fetchImpl } = replay([hangUp(), 504, 500, 502]);
    await expect(download(asset, { fetchImpl, sleep: noWait, log: quiet })).rejects.toThrow(
      /after 4 attempt\(s\): ECONNRESET; HTTP 504; HTTP 500; HTTP 502/,
    );
  });

  it("does not retry a 404: a wrong URL will not fix itself", async () => {
    const { calls, fetchImpl } = replay([404, bytes]);
    await expect(download(asset, { fetchImpl, sleep: noWait, log: quiet })).rejects.toThrow(
      /HTTP 404/,
    );
    expect(calls).toHaveLength(1);
  });

  it("never hands back bytes whose sha256 is not the pinned one", async () => {
    const { fetchImpl } = replay([Buffer.from("not flyctl"), Buffer.from("still not"), 500, 500]);
    await expect(download(asset, { fetchImpl, sleep: noWait, log: quiet })).rejects.toThrow(
      /is not the pinned/,
    );
  });
});

describe("install-flyctl — install", () => {
  it("uses a cached binary of the pinned version without touching the network", async () => {
    const dir = freshDir();
    mkdirSync(dir, { recursive: true });
    const { bytes } = fakeRelease();
    const work = mkdtempSync(join(tmpdir(), "flyctl-tar-"));
    writeFileSync(join(work, "f.tgz"), bytes);
    execFileSync("tar", ["-xzf", join(work, "f.tgz"), "-C", dir]);
    const { calls, fetchImpl } = replay([]);
    await expect(install({ dir, fetchImpl, log: quiet })).resolves.toEqual({ source: "cache" });
    expect(calls).toHaveLength(0);
  });

  it("replaces a cached binary of another version with a verified download", async () => {
    const dir = freshDir();
    mkdirSync(dir, { recursive: true });
    const stale = join(dir, "flyctl");
    writeFileSync(stale, `#!/bin/sh\necho "flyctl v0.0.1 linux/amd64"\n`);
    chmodSync(stale, 0o755);
    const { bytes, asset } = fakeRelease();
    const { calls, fetchImpl } = replay([hangUp(), bytes]);
    await expect(install({ dir, asset, fetchImpl, sleep: noWait, log: quiet })).resolves.toEqual({
      source: "download",
    });
    expect(calls).toHaveLength(2);
    expect(execFileSync(join(dir, "flyctl"), ["version"], { encoding: "utf8" })).toMatch(
      new RegExp(`^flyctl v${FLYCTL_VERSION} `),
    );
  });

  it("fails when the extracted binary is not the pinned version", async () => {
    const { bytes, asset } = fakeRelease("0.0.2");
    const { fetchImpl } = replay([bytes]);
    await expect(
      install({ dir: freshDir(), asset, fetchImpl, sleep: noWait, log: quiet }),
    ).rejects.toThrow(/not v/);
  });
});

describe("install-flyctl — the workflow restores the directory the script installs into", () => {
  const pipeline = readFileSync(".github/workflows/pipeline.yml", "utf8");

  it("caches the same path the script defaults to", () => {
    expect(pipeline).toContain(`path: ${INSTALL_DIR}`);
  });
});
