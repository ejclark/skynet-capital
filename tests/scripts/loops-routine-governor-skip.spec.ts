import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

// #9355: the guard reads only pushed refs, and a cycle used to push nothing for its first 10–35
// minutes (reps still working in worktrees, the cycle branch not pushed until after the first
// wave). A firing in that window saw "not running", and its <n> came out as the running cycle's own
// number. So a cycle now claims its number before it dispatches: the step's claim command pushes
// `refactor/governed-cycle-<n>` at once, and the guard and the <n> rule both already read that.
const CLAIM = "**Claim the cycle before dispatch.**";
const claimCommand = () => {
  const after = step7.slice(step7.indexOf(CLAIM));
  const block = /```bash\n([\s\S]*?)\n\s*```/.exec(after)?.[1] ?? "";
  return block.replace(/^ {5}/gm, "");
};

/** Runs the doc's claim command in `cwd`, the way a Routine session runs it at dispatch time. */
const claim = (cwd: string, cmd = claimCommand()) =>
  spawnSync("bash", ["-c", cmd], {
    cwd,
    encoding: "utf8",
    env: {
      ...hermeticGitEnv(),
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@t",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@t",
    },
  });

/** A second, fresh clone of the same origin: another session firing later. */
const cloneAgain = (clone: string) => {
  const fresh = `${clone}-${Math.random().toString(36).slice(2, 8)}`;
  git(join(clone, ".."), ["clone", "-q", join(clone, "..", "origin.git"), fresh]);
  return fresh;
};

describe("a cycle that has dispatched but pushed nothing yet (#9355)", () => {
  it("claims before the dispatch, after the eyes say there is work", () => {
    expect(step7).toContain(CLAIM);
    expect(step7.indexOf(CLAIM)).toBeGreaterThan(step7.indexOf("**Every eye clean → skip.**"));
    expect(step7.indexOf(CLAIM)).toBeLessThan(step7.indexOf("**Otherwise run one cycle**"));
  });

  it("is seen by the next firing's guard from the moment it claims", () => {
    const first = origin(now - 30 * HOUR, {});
    const r = claim(first);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain("claimed refactor/governed-cycle-21");
    expect(running(cloneAgain(first))).toEqual(["refactor/governed-cycle-21"]);
  });

  it("never hands the running cycle's number to a second claim", () => {
    const first = origin(now - 30 * HOUR, {});
    expect(claim(first).status).toBe(0);
    const second = claim(cloneAgain(first));
    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout).toContain("claimed refactor/governed-cycle-22");
  });

  // Two runs that both took "highest merged plus one" pushed the same name, and the second push is
  // refused (no force-push). A cycle that opened no PR leaves its branch on origin, so count it.
  it("counts cycle branches already on origin, not only cycles merged to main", () => {
    const left = origin(now - 30 * HOUR, { "refactor/governed-cycle-23": now - 10 * HOUR });
    const r = claim(left);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain("claimed refactor/governed-cycle-24");
  });

  it("refuses to take a number someone else's claim already holds", () => {
    const clone = origin(now - 30 * HOUR, {});
    // A racing session pushed its claim between this one's fetch and push: simulate it by giving
    // origin the branch while this clone's refs still say nothing is there. Same identity, same
    // second, same message: without the claim's nonce the two commits are byte-identical, and git
    // takes the second push as a no-op success, so both sessions would think they hold cycle 21.
    const racer = cloneAgain(clone);
    git(racer, ["commit", "-q", "--allow-empty", "-m", "chore: claim governed cycle 21"]);
    git(racer, ["push", "-q", "origin", "HEAD:refs/heads/refactor/governed-cycle-21"]);
    const cmd = claimCommand().slice(claimCommand().indexOf("n=$("));
    const r = claim(clone, cmd);
    expect(r.status, r.stdout).not.toBe(0);
    expect(r.stdout).not.toContain("claimed");
  });
});

// #9432: the claim is a raw `git push`, and a cloud session has husky's pre-push hook installed
// (session-start runs `npm install` with CI unset, so `prepare` runs husky). The hook used to run a
// full verify on whatever tree the session had checked out, and refuse when HEAD sat on a branch
// whose PR had merged. Either refusal printed no `claimed` line, so the step reported a lost race
// and the day's cycle never ran. The claim's tree is origin/main's, so verify-locked.sh now skips the
// verify for it, and the claim detaches HEAD in place first, so no merged upstream is in view. These
// run the doc's claim block through the repo's real hook, with a verify that always fails.
const HOOK = readFileSync(".husky/pre-push", "utf8");
const VERIFY_LOCKED = readFileSync("scripts/verify-locked.sh", "utf8");

/** An origin whose main carries the real hook, and a clone with it installed the way husky 9 does. */
const hooked = () => {
  const root = mkdtempSync(join(tmpdir(), "loops-claim-hook-"));
  dirs.push(root);
  const bare = join(root, "origin.git");
  const seed = join(root, "seed");
  git(root, ["init", "-q", "--bare", "-b", "main", bare]);
  git(root, ["init", "-q", "-b", "main", seed]);
  mkdirSync(join(seed, ".husky"));
  mkdirSync(join(seed, "scripts"));
  writeFileSync(join(seed, ".husky", "pre-push"), HOOK);
  writeFileSync(join(seed, "scripts", "verify-locked.sh"), VERIFY_LOCKED);
  git(seed, ["add", "-A"]);
  git(seed, ["commit", "-q", "-m", "refactor: governed cycle 20 — bury x (#1)"]);
  git(seed, ["remote", "add", "origin", bare]);
  git(seed, ["push", "-q", "origin", "main"]);
  const clone = join(root, "clone");
  git(root, ["clone", "-q", bare, clone]);
  // husky 9's .husky/_/pre-push runs `sh -e .husky/pre-push "$@"`; this shim does the same.
  const hooks = join(root, "hooks");
  mkdirSync(hooks);
  writeFileSync(join(hooks, "pre-push"), '#!/bin/sh\nexec sh -e .husky/pre-push "$@"\n', {
    mode: 0o755,
  });
  git(clone, ["config", "core.hooksPath", hooks]);
  // `npm run verify` always fails here: a 5 s timeout, a missing app/node_modules, any red.
  const bin = join(root, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "npm"), "#!/bin/sh\necho 'verify: red' >&2\nexit 1\n", { mode: 0o755 });
  return { clone, bare, path: `${bin}:${process.env.PATH}` };
};

const hookedEnv = (path: string) => ({
  ...hermeticGitEnv(),
  PATH: path,
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@t",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@t",
});

const hookedClaim = (clone: string, path: string) =>
  spawnSync("bash", ["-c", claimCommand()], { cwd: clone, encoding: "utf8", env: hookedEnv(path) });

/** Pushes `branch` from the clone with an upstream, then deletes it on origin: its PR merged. */
const mergedBranch = (clone: string, bare: string, branch: string, path: string) => {
  git(clone, ["checkout", "-q", "-b", branch]);
  writeFileSync(join(clone, "change.txt"), "x\n");
  git(clone, ["add", "-A"]);
  git(clone, ["commit", "-q", "-m", "feat: x"]);
  const r = spawnSync("git", ["push", "-q", "--no-verify", "-u", "origin", branch], {
    cwd: clone,
    encoding: "utf8",
    env: hookedEnv(path),
  });
  expect(r.status, r.stderr).toBe(0);
  git(bare, ["branch", "-q", "-D", branch]);
};

describe("the claim under the repo's pre-push hook (#9432)", () => {
  it("claims even when the session's own verify would fail", () => {
    const { clone, bare, path } = hooked();
    const r = hookedClaim(clone, path);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain("claimed refactor/governed-cycle-21");
    expect(r.stderr).not.toContain("verify: red");
    expect(git(bare, ["branch", "--list", "refactor/governed-cycle-21"])).toContain(
      "governed-cycle-21",
    );
  });

  it("claims while HEAD sits on an earlier branch whose PR already merged", () => {
    const { clone, bare, path } = hooked();
    mergedBranch(clone, bare, "docs/earlier-step", path);
    const r = hookedClaim(clone, path);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain("claimed refactor/governed-cycle-21");
  });

  // The two refusals the hook exists for still hold for every push that is not a claim.
  it("still refuses a push that would re-create HEAD's own merged branch (#1765)", () => {
    const { clone, bare, path } = hooked();
    mergedBranch(clone, bare, "docs/earlier-step", path);
    const r = spawnSync("git", ["push", "-q", "origin", "docs/earlier-step"], {
      cwd: clone,
      encoding: "utf8",
      env: hookedEnv(path),
    });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("origin/docs/earlier-step is gone");
  });

  it("still runs the full verify on a pushed commit whose tree is not main's", () => {
    const { clone, path } = hooked();
    git(clone, ["checkout", "-q", "-b", "feat/new"]);
    writeFileSync(join(clone, "change.txt"), "x\n");
    git(clone, ["add", "-A"]);
    git(clone, ["commit", "-q", "-m", "feat: x"]);
    const r = spawnSync("git", ["push", "-q", "origin", "feat/new"], {
      cwd: clone,
      encoding: "utf8",
      env: hookedEnv(path),
    });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain("verify: red");
    expect(r.stderr).toContain("pre-push: refused");
  });
});
