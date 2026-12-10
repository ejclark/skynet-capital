import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "@rstest/core";
import { hermeticGitEnv } from "../support/hermetic-git.js";

// #9251: the daily loops Routine's debt step (docs/process/LOOPS-ROUTINE.md step 7) used to skip
// only on an open `refactor/governed-cycle-*` PR. A governor cycle still running has no PR yet:
// its reps push their own branches, then the cycle branch is pushed between waves, and the PR
// opens after the last wave (.claude/skills/governor/SKILL.md step 2). So a 16:00Z firing during
// a surge cycle started a second cycle on the same targets. These run the step's own command
// against a throwaway origin, because a spec that only greps the prose cannot see it misfire.
const doc = readFileSync("docs/process/LOOPS-ROUTINE.md", "utf8");
const step7 = doc.slice(doc.indexOf("7. **Debt**"), doc.indexOf("8. **Report in one line.**"));
const RUNNING = "**A cycle still running → skip.**";

/** The fenced command under the guard's bullet, de-indented the way the Routine runs it. */
const guardCommand = () => {
  const after = step7.slice(step7.indexOf(RUNNING));
  const block = /```bash\n([\s\S]*?)\n\s*```/.exec(after)?.[1] ?? "";
  return block.replace(/^ {5}/gm, "");
};

const now = Math.floor(Date.now() / 1000);
const HOUR = 3600;
let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

// hermeticGitEnv scrubs every GIT_* key, the caller's included, so the identity and the commit
// time are set after it, never passed through it.
const git = (cwd: string, args: string[], at?: number) => {
  const date =
    at === undefined ? {} : { GIT_AUTHOR_DATE: `@${at} +0000`, GIT_COMMITTER_DATE: `@${at} +0000` };
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
    cwd,
    encoding: "utf8",
    env: { ...hermeticGitEnv(), ...date },
  });
  expect(r.status, r.stderr).toBe(0);
  return r.stdout;
};

/**
 * An origin whose main last landed a governed cycle at `landed`, plus one branch per entry
 * (name → its head's commit time), then a fresh clone: the state a Routine session starts from.
 */
const origin = (landed: number, branches: Record<string, number>) => {
  const root = mkdtempSync(join(tmpdir(), "loops-governor-skip-"));
  dirs.push(root);
  const bare = join(root, "origin.git");
  const work = join(root, "work");
  git(root, ["init", "-q", "--bare", "-b", "main", bare]);
  git(root, ["init", "-q", "-b", "main", work]);
  git(work, ["commit", "-q", "--allow-empty", "-m", "chore: start"], landed - 30 * HOUR);
  git(
    work,
    ["commit", "-q", "--allow-empty", "-m", "refactor: governed cycle 20 — bury x (#1)"],
    landed,
  );
  git(work, ["remote", "add", "origin", bare]);
  git(work, ["push", "-q", "origin", "main"]);
  for (const [name, at] of Object.entries(branches)) {
    git(work, ["checkout", "-q", "-B", name, "main"]);
    git(work, ["commit", "-q", "--allow-empty", "-m", `rep ${name}`], at);
    git(work, ["push", "-q", "origin", name]);
  }
  const clone = join(root, "clone");
  git(root, ["clone", "-q", bare, clone]);
  return clone;
};

const running = (cwd: string) => {
  const r = spawnSync("bash", ["-c", guardCommand()], {
    cwd,
    encoding: "utf8",
    env: hermeticGitEnv(),
  });
  expect(r.status, r.stderr).toBe(0);
  return r.stdout.split("\n").filter(Boolean).sort();
};

describe("the loops Routine's debt step, while a governor cycle is still running", () => {
  it("has a guard for a running cycle, ahead of the eyes, and a step-8 clause for it", () => {
    expect(step7).toContain(RUNNING);
    expect(step7.indexOf(RUNNING)).toBeLessThan(step7.indexOf("**Every eye clean → skip.**"));
    expect(guardCommand()).toContain("git for-each-ref");
    expect(step7).toContain("governor skipped (running <branch>)");
  });

  it("names a rep branch pushed with no PR yet: the first wave, before any cycle branch exists", () => {
    const clone = origin(now - 30 * HOUR, { "test/backfill-live": now - 20 * 60 });
    expect(running(clone)).toEqual(["test/backfill-live"]);
  });

  it("names a cycle branch pushed between waves", () => {
    const clone = origin(now - 30 * HOUR, { "refactor/governed-cycle-21": now - 10 * 60 });
    expect(running(clone)).toEqual(["refactor/governed-cycle-21"]);
  });

  // Rep branches outlive their cycle: delete_branch_on_merge removes only the PR head (the cycle
  // branch), and on 2026-12-10 origin held 147 of them. A guard that counted every one would skip
  // every day forever.
  it("ignores the reps of a cycle that already landed, however recent", () => {
    const clone = origin(now - 1 * HOUR, {
      "refactor/bury-landed": now - 2 * HOUR,
      "refactor/dedupe-landed": now - 90 * 60,
    });
    expect(running(clone)).toEqual([]);
  });

  it("ignores a branch older than three hours, so a cycle that died with no PR stops blocking", () => {
    const clone = origin(now - 30 * HOUR, { "refactor/decompose-abandoned": now - 5 * HOUR });
    expect(running(clone)).toEqual([]);
  });

  it("ignores branches outside the governor's prefixes", () => {
    const clone = origin(now - 30 * HOUR, { "refactor/some-feature": now - 5 * 60 });
    expect(running(clone)).toEqual([]);
  });
});

describe("the cycle number <n>", () => {
  // Two runs that both took "highest merged plus one" pushed the same name, and the second push is
  // refused (no force-push). A cycle that opened no PR leaves its branch on origin, so count it.
  it("also counts cycle branches already on origin, not only cycles merged to main", () => {
    const rule = step7.slice(step7.indexOf("`<n>` is one more than"));
    expect(rule.slice(0, 400)).toContain("refs/remotes/origin/refactor/governed-cycle-*");
  });
});
