import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hermeticGitEnv } from "./hermetic-git.js";

// A throwaway repo of three commits and a depth-1 clone of it, with a two-PR replay set over them, so
// `node scripts/review-replay.mjs` runs for real in the clone a cloud session has (shallow: the older
// shas are missing) and in one that holds every sha (#6723). Shared by tests/scripts/review-replay.spec.ts
// and tests/scripts/read-failure-rows.spec.ts; each call builds its own pair, since a spec may deepen
// the shallow one.
export function makeReplayClones() {
  const root = mkdtempSync(join(tmpdir(), "review-replay-git-"));
  const env = hermeticGitEnv();
  const git = (cwd: string, ...args: string[]) => {
    const run = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
      cwd,
      encoding: "utf8",
      env,
    });
    if (run.status !== 0) throw new Error(`git ${args[0]}: ${run.stderr}`);
    return run.stdout.trim();
  };
  const full = join(root, "full");
  const shallow = join(root, "shallow");
  git(root, "init", "-q", full);
  const commit = (name: string) => {
    writeFileSync(join(full, "a.ts"), `export const v = "${name}";\n`);
    git(full, "add", "a.ts");
    git(full, "commit", "-q", "-m", name);
    return git(full, "rev-parse", "HEAD");
  };
  const one = commit("one");
  const two = commit("two");
  const three = commit("three");
  git(root, "clone", "-q", "--depth", "1", `file://${full}`, shallow);
  const setFile = join(root, "set.json");
  const lensFile = join(root, "lens.md");
  writeFileSync(lensFile, "# Lens\n");
  const defect = (id: string, pr: number, base: string, head: string) => ({
    id,
    pr,
    base,
    head,
    mergedOn: "2026-10-01",
    isControl: false,
    facet: "performance",
    defect: { file: "a.ts", line: 7, summary: `the answer for ${id}` },
  });
  writeFileSync(
    setFile,
    JSON.stringify({ cases: [defect("P1", 1, one, two), defect("P2", 2, two, three)] }),
  );
  const script = join(process.cwd(), "scripts/review-replay.mjs");
  const cli = (cwd: string, ...args: string[]) =>
    spawnSync("node", [script, ...args, "--set", setFile], { cwd, encoding: "utf8", env });
  const cleanup = () => rmSync(root, { recursive: true, force: true });
  return { root, full, shallow, one, two, three, lensFile, git, cli, cleanup };
}
