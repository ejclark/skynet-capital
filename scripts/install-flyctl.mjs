#!/usr/bin/env node
// Puts the pinned flyctl on PATH for the Fly jobs in pipeline.yml, without asking Fly's web app
// anything, and without the network at all when the binary is already in the Actions cache.
//
// Provenance (#8951, 2026-12-07): `release · deploy` went red in `Set up flyctl` twice in a row,
// each try a bare `socket hang up` after 30s. `superfly/flyctl-actions/setup-flyctl` v1.6 resolves
// EVERY version, pinned or not, through `https://api.fly.io/app/flyctl_releases/<os>/<arch>/<ver>`
// before it downloads anything, and that path of Fly's web app hung for over an hour while Fly's
// GraphQL and Machines APIs, and GitHub's release asset, all answered. So the pin from 2026-09-05
// (docs/LESSONS.md) never removed the lookup; it only changed which host the lookup goes to. Before
// that, #7106 (2026-11-08) went red on three 504s from GitHub's release-asset host, the download
// itself. Two hosts, two single points of failure, in a step that installs the same bytes each time.
//
// What this does instead:
//   1. Cache hit (the workflow restores INSTALL_DIR with actions/cache): run `<dir>/flyctl version`;
//      if it reports the pinned version, put the dir on PATH. No network.
//   2. Otherwise download the release asset straight from GitHub (the URL is fixed by the version, so
//      there is nothing to resolve), retrying through a host blip longer than #7106's 35s, check its
//      sha256 against the digest pinned below, extract, check `flyctl version` again, put it on PATH.
// A digest mismatch after every attempt fails the job: the bytes are not the ones this file pins,
// and a deploy step runs next to the Fly token.
//
// Bumping flyctl: change FLYCTL_VERSION and every digest in ASSETS together (the release page lists
// them: `gh release view v<ver> -R superfly/flyctl --json assets`). The workflow's cache key hashes
// this file, so the bump also retires the old cached binary.
//
// CLI: `node scripts/install-flyctl.mjs`, no arguments. FLYCTL_DIR overrides the install dir (the
// spec uses it); GITHUB_PATH, when set, receives the dir. Exit 0 = flyctl is on PATH; 1 = it is not.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { isMain } from "./is-main.mjs";

export const FLYCTL_VERSION = "0.4.99";

/** Release assets by `${process.platform}-${process.arch}`. GitHub-hosted runners are linux-x64. */
export const ASSETS = {
  "linux-x64": {
    name: `flyctl_${FLYCTL_VERSION}_Linux_x86_64.tar.gz`,
    sha256: "384a14958b214b18ebda784dee101a633ceae626ac4bcccee0fc7ebb111247a4",
  },
};

/** The dir actions/cache restores and saves. pipeline.yml names the same path; the spec checks. */
export const INSTALL_DIR = "~/.flyctl-pinned";

/** Waits between download attempts: 4 attempts, 100s of waiting, past #7106's ~35s blip. */
export const RETRY_WAITS_MS = [10_000, 30_000, 60_000];

/** Pure. The download for this platform, or an error naming what to add. */
export function assetFor(platform, arch, version = FLYCTL_VERSION) {
  const asset = ASSETS[`${platform}-${arch}`];
  if (!asset) {
    throw new Error(
      `no pinned flyctl asset for ${platform}-${arch}: add its name and sha256 to ASSETS in scripts/install-flyctl.mjs`,
    );
  }
  return {
    ...asset,
    url: `https://github.com/superfly/flyctl/releases/download/v${version}/${asset.name}`,
  };
}

/** Pure. Whether `flyctl version` output is the pinned build ("flyctl v0.4.99 linux/amd64 …"). */
export function isPinnedVersion(output, version = FLYCTL_VERSION) {
  return new RegExp(`^flyctl v${version.replaceAll(".", "\\.")}\\s`).test(String(output ?? ""));
}

/** Pure. Whether a failed attempt is worth another: a host blip yes, a wrong URL no. */
export function isRetryable(failure) {
  if (failure.kind === "network" || failure.kind === "digest") return true;
  return failure.status === 429 || failure.status >= 500;
}

/**
 * Download `asset` and return its bytes once their sha256 matches the pin. Every dependency that
 * touches the outside world is injected, so the spec can replay a blip without waiting 100s.
 */
export async function download(asset, { fetchImpl = fetch, sleep, waits = RETRY_WAITS_MS, log }) {
  const failures = [];
  for (let attempt = 0; attempt <= waits.length; attempt++) {
    if (attempt > 0) {
      log(
        `· flyctl download attempt ${attempt + 1}/${waits.length + 1} in ${waits[attempt - 1] / 1000}s`,
      );
      await sleep(waits[attempt - 1]);
    }
    const failure = await fetchImpl(asset.url, { redirect: "follow" }).then(
      async (res) => {
        if (!res.ok) return { kind: "http", status: res.status, detail: `HTTP ${res.status}` };
        const bytes = Buffer.from(await res.arrayBuffer());
        const got = createHash("sha256").update(bytes).digest("hex");
        if (got !== asset.sha256) {
          return { kind: "digest", detail: `sha256 ${got} is not the pinned ${asset.sha256}` };
        }
        return { kind: "ok", bytes };
      },
      (error) => ({
        kind: "network",
        detail: String(error?.cause?.code ?? error?.message ?? error),
      }),
    );
    if (failure.kind === "ok") return failure.bytes;
    failures.push(failure.detail);
    log(`· flyctl download failed: ${failure.detail}`);
    if (!isRetryable(failure)) break;
  }
  throw new Error(
    `flyctl ${asset.name} not installed after ${failures.length} attempt(s): ${failures.join("; ")}`,
  );
}

/** The installed binary's own answer to `version`, or "" when there is no runnable binary. */
function versionOf(dir) {
  try {
    return execFileSync(join(dir, "flyctl"), ["version"], { encoding: "utf8", stdio: "pipe" });
  } catch {
    return "";
  }
}

export async function install({
  dir,
  platform = process.platform,
  arch = process.arch,
  asset = undefined,
  fetchImpl = fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  waits = RETRY_WAITS_MS,
  log = (line) => console.error(line),
}) {
  if (isPinnedVersion(versionOf(dir))) {
    log(`· flyctl ${FLYCTL_VERSION} restored from the cache — no download`);
    return { source: "cache" };
  }
  const target = asset ?? assetFor(platform, arch);
  const bytes = await download(target, { fetchImpl, sleep, waits, log });
  const scratch = mkdtempSync(join(tmpdir(), "flyctl-"));
  try {
    const tarball = join(scratch, target.name);
    writeFileSync(tarball, bytes);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    execFileSync("tar", ["-xzf", tarball, "-C", dir, "flyctl"], { stdio: "pipe" });
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  const installed = versionOf(dir);
  if (!isPinnedVersion(installed)) {
    throw new Error(`installed flyctl reports "${installed.trim()}", not v${FLYCTL_VERSION}`);
  }
  log(`· flyctl ${FLYCTL_VERSION} downloaded from GitHub, sha256 verified`);
  return { source: "download" };
}

if (isMain(import.meta.url)) {
  const dir = process.env.FLYCTL_DIR || INSTALL_DIR.replace(/^~/, homedir());
  install({ dir }).then(
    () => {
      if (process.env.GITHUB_PATH) appendFileSync(process.env.GITHUB_PATH, `${dir}\n`);
      console.log(dir);
    },
    (error) => {
      console.error(`::error::${error.message}`);
      process.exit(1);
    },
  );
}
