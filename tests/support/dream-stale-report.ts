import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { hermeticGitEnv } from "./hermetic-git.js";

// `node scripts/dream-digest.mjs --memory <dir>` end to end through the command line, so the wiring is
// in the test: a real git repo standing in for origin/main, and a stub gh that says which issues are
// closed. No network, no real memory folder. Shared by tests/scripts/dream-digest.spec.ts (what the
// report finds) and tests/scripts/read-failure-rows.spec.ts (what it says when a read fails).

const SCRIPT = resolve("scripts/dream-digest.mjs");

/** A stub gh for the REST read the report makes: #123 is closed, every other number open. */
export const GH_ANSWERS =
  '#!/bin/sh\necho "$@" >> "$(dirname "$0")/calls"\ncase "$2" in */123) echo closed;; *) echo open;; esac\n';
/** No login, an expired token or a spent rate bucket. Logs each call so a spec can count them. */
export const GH_FAILS =
  '#!/bin/sh\necho "$@" >> "$(dirname "$0")/calls"\necho "HTTP 403: API rate limit exceeded" >&2\nexit 1\n';

export function runStaleReport(
  memories: Record<string, string>,
  { gh = GH_ANSWERS, main = true, packageJson = true } = {},
) {
  const root = mkdtempSync(join(tmpdir(), "dream-stale-"));
  const repo = join(root, "repo");
  const memory = join(root, "memory");
  const bin = join(root, "bin");
  mkdirSync(join(repo, "scripts"), { recursive: true });
  mkdirSync(memory);
  mkdirSync(bin);
  if (packageJson)
    writeFileSync(
      join(repo, "package.json"),
      JSON.stringify({
        scripts: { live: "node scripts/live.mjs", nodejsless: "rstest run" },
      }),
    );
  writeFileSync(join(repo, "scripts", "live.mjs"), 'const a = flag("real");\n');
  const env = hermeticGitEnv({ PATH: `${bin}:${process.env.PATH}` });
  const git = (...args: string[]) =>
    spawnSync(
      "git",
      ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args],
      { cwd: repo, env, encoding: "utf8" },
    );
  git("init", "-q");
  git("add", "-A");
  git("commit", "-q", "-m", "base");
  if (main) git("update-ref", "refs/remotes/origin/main", "HEAD");
  writeFileSync(join(bin, "gh"), gh);
  chmodSync(join(bin, "gh"), 0o755);
  for (const [name, text] of Object.entries(memories)) writeFileSync(join(memory, name), text);
  const res = spawnSync("node", [SCRIPT, "--memory", memory], { cwd: repo, env, encoding: "utf8" });
  // A report that failed outright is not one a spec can read; say so rather than parse nothing.
  if (res.status !== 0)
    throw new Error(`dream-digest --memory exited ${res.status}: ${res.stderr}`);
  const calls = existsSync(join(bin, "calls"))
    ? readFileSync(join(bin, "calls"), "utf8").trim().split("\n")
    : [];
  return { rows: JSON.parse(res.stdout), stderr: res.stderr, calls };
}
