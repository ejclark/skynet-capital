import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "@rstest/core";
import {
  COMMENTS,
  commitUnion,
  conflictFirst,
  type Decision,
  decideConflict,
  newPulse,
  outOfScope,
  parses,
  refusalFor,
} from "../../../scripts/moneypenny/conflict-first.mjs";
import { hermeticGitEnv } from "../../support/hermetic-git.js";

// WHEN a conflicted PR is dispatched for repair, the script SHALL settle it with no session if the
// conflict is gone, `main` already has the research, or both sides only added; it SHALL hand every
// other PR, and every failure of its own, to the Claude session.

let cwd = "";
let base = "";
const git = (...args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8", env: hermeticGitEnv() }).trim();

/** Commits `files` on `branch`, cut from `from` when it is new. Returns the commit. */
function commit(branch: string, files: Record<string, string | null>, from?: string) {
  if (from) git("checkout", "-q", "-B", branch, from);
  else if (git("branch", "--show-current") !== branch) git("checkout", "-q", branch);
  for (const [path, text] of Object.entries(files)) {
    if (text === null) git("rm", "-q", path);
    else {
      mkdirSync(dirname(join(cwd, path)), { recursive: true });
      writeFileSync(join(cwd, path), text);
    }
  }
  git("add", "-A");
  git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "c");
  return git("rev-parse", "HEAD");
}

const ENVELOPE = JSON.stringify({ protected: [{ pattern: "docs/locked/**", why: "test" }] });
const EVENT = "docs/research/events/cpi-2026-12-10.md";
const KILLS = "docs/research/kills.md";
const ledger = (...dates: string[]) =>
  `# CPI\n\n| Date | Row |\n|---|---|\n${dates.map((d) => `| ${d} | seen |`).join("\n")}\n\n${dates
    .map((d) => `**Last assessed:** ${d}`)
    .join("\n\n")}\n`;
const kills = (...entries: string[]) =>
  `# Kills\n\n${entries.map((e) => `- ${e}\n`).join("")}- old\n`;

const TESTS = "docs/research/forward-tests/cpi-2026-12-10.md";
/** `main`'s own pulse of the same day, in its own words. */
const READ_ON_MAIN = ledger("2026-12-01", "2026-12-08").replace(
  "| 2026-12-08 | seen |",
  "| 2026-12-08 | read |",
);
/** A ledger whose last row is the free screen's, as event-material-decide.mjs writes it. */
const screened = (...dates: string[]) =>
  ledger(...dates).replace(
    `| ${dates.at(-1)} | seen |`,
    `| ${dates.at(-1)} | D-2 | **Deterministic screen (no Claude session).** quiet | — |`,
  );

/** A PR and a `main` that both moved on from `base`. */
function sides(
  branch: string,
  pr: Record<string, string | null>,
  main: Record<string, string | null>,
) {
  const head = commit(branch, pr, base);
  return { cwd, branch, head, main: commit("main", main) };
}

/** A repository per test, for the blocks that read real git objects. */
function withRepo() {
  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), "conflict-first-spec-"));
    git("init", "-q", "-b", "main");
    writeFileSync(join(cwd, "envelope.json"), ENVELOPE);
    base = commit("main", { [EVENT]: ledger("2026-12-01"), [KILLS]: kills(), "a.ts": "one\n" });
  });
  afterEach(() => rmSync(cwd, { recursive: true, force: true }));
}

describe("decideConflict", () => {
  withRepo();

  it("is clean when the PR merges as it stands", () => {
    const at = sides("feedback/1", { "b.ts": "b\n" }, { "a.ts": "two\n" });
    expect(decideConflict(at)).toEqual({ kind: "clean" });
  });

  it("closes a pulse `main` already logged that day, never keeping both rows", () => {
    const at = sides(
      "research/cpi-2026-12-10",
      { [EVENT]: ledger("2026-12-01", "2026-12-08") },
      { [EVENT]: READ_ON_MAIN },
    );
    expect(decideConflict(at)).toEqual({
      kind: "superseded",
      eventId: "cpi-2026-12-10",
      prAssessed: "2026-12-08",
      mainAssessed: "2026-12-08",
    });
  });

  it("hands over a research PR `main` only screened, however new the screen", () => {
    const at = sides(
      "research/cpi-2026-12-10",
      { [EVENT]: ledger("2026-12-01", "2026-12-08") },
      { [EVENT]: screened("2026-12-01", "2026-12-08") },
    );
    expect(decideConflict(at)).toMatchObject({ kind: "session" });
  });

  it("hands over a research PR that logged no pulse of its own", () => {
    const at = sides(
      "research/cpi-2026-12-10",
      { [EVENT]: ledger("2026-12-01").replace("| seen |", "| seen, scored |") },
      { [EVENT]: READ_ON_MAIN.replace("| 2026-12-01 | seen |", "| 2026-12-01 | seen again |") },
    );
    expect(decideConflict(at)).toMatchObject({ kind: "session" });
  });

  it("hands over a superseded PR that still holds something `main` lacks, naming it", () => {
    const mine = { [EVENT]: ledger("2026-12-01", "2026-12-08") };
    const cases: [Record<string, string>, string][] = [
      [{ ...mine, "docs/research/new.md": "n\n" }, "docs/research/new.md"],
      [{ ...mine, "a.ts": "two\n" }, "a.ts"],
      [{ ...mine, [TESTS]: "| ID | Test |\n|---|---|\n| FT-cpi-2 | up |\n" }, "FT-cpi-2"],
    ];
    for (const [pr, named] of cases) {
      git("checkout", "-q", "-B", "main", base);
      const d = decideConflict(sides("research/cpi-2026-12-10", pr, { [EVENT]: READ_ON_MAIN }));
      expect(d.kind === "session" ? d.reason : d.kind).toContain(named);
    }
  });

  it("hands over a conflict git only mentions, beside one it could settle", () => {
    const four = [1, 2, 3, 4].map((n) => [`d/${n}.md`, `file ${n} has its own long line\n`]);
    git("checkout", "-q", "main");
    base = commit("main", Object.fromEntries(four));
    const head = commit("feedback/5", { [KILLS]: kills("mine"), "d/5.md": "new\n" }, base);
    git("checkout", "-q", "main");
    for (const [n, to] of ["x", "x", "y", "y"].entries()) {
      mkdirSync(join(cwd, to), { recursive: true });
      git("mv", `d/${n + 1}.md`, `${to}/${n + 1}.md`);
    }
    const main = commit("main", { [KILLS]: kills("theirs") });
    const d = decideConflict({ cwd, branch: "feedback/5", head, main });
    expect(d.kind === "session" ? d.reason : d.kind).toContain("directory rename");
  });

  it("hands over a file that is not UTF-8 instead of rewriting its bytes", () => {
    const at = (entry: string) => Buffer.from(kills(entry, "caf\u00e9"), "latin1");
    const write = (branch: string, bytes: Buffer, from?: string) => {
      commit(branch, { "b.ts": `${branch}\n` }, from);
      writeFileSync(join(cwd, KILLS), bytes);
      return commit(branch, {});
    };
    base = write("main", Buffer.from(kills("caf\u00e9"), "latin1"));
    const head = write("feedback/6", at("mine"), base);
    git("rm", "-q", "--cached", "b.ts");
    git("checkout", "-qf", "main");
    writeFileSync(join(cwd, KILLS), at("theirs"));
    const main = commit("main", {});
    const d = decideConflict({ cwd, branch: "feedback/6", head, main });
    expect(d.kind === "session" ? d.reason : d.kind).toContain("UTF-8");
  });

  it("keeps a research PR whose own pulse is newer: only the shared list conflicts", () => {
    const at = sides(
      "research/cpi-2026-12-10",
      { [EVENT]: ledger("2026-12-01", "2026-12-08"), [KILLS]: kills("cpi (FT-cpi-1)") },
      { [KILLS]: kills("jobs (FT-jobs-1)") },
    );
    const d = decideConflict(at);
    expect(d.kind).toBe("union");
    if (d.kind !== "union") return;
    expect(d.files.map((f) => f.path)).toEqual([KILLS]);
    expect(d.files[0]?.text).toBe(kills("cpi (FT-cpi-1)", "jobs (FT-jobs-1)"));
  });

  it("never unions a ledger, even on a branch that is not that event's", () => {
    const at = sides(
      "feedback/2",
      { [EVENT]: ledger("2026-12-01", "2026-12-08") },
      { [EVENT]: ledger("2026-12-01", "2026-12-09") },
    );
    expect(decideConflict(at)).toMatchObject({ kind: "session" });
  });

  it("hands over code, a rewritten sentence, a deleted file, and one bad file among good ones", () => {
    const cases: [Record<string, string | null>, Record<string, string | null>][] = [
      [{ "a.ts": "two\n" }, { "a.ts": "three\n" }],
      [{ [KILLS]: "# Kills\n\n- new\n" }, { [KILLS]: "# Kills\n\n- other\n" }],
      [{ [KILLS]: null }, { [KILLS]: kills("x") }],
      [
        { "a.ts": "two\n", [KILLS]: kills("x (FT-x-1)") },
        { "a.ts": "three\n", [KILLS]: kills("y (FT-y-1)") },
      ],
    ];
    for (const [pr, main] of cases) {
      git("checkout", "-q", "-B", "main", base);
      expect(decideConflict(sides("feedback/3", pr, main))).toMatchObject({ kind: "session" });
    }
  });
});

describe("newPulse", () => {
  it("is the newest pulse added, never a screen's row, even beside a real one", () => {
    const before = ledger("2026-12-01");
    expect(newPulse(before, ledger("2026-12-01", "2026-12-08"))).toBe("2026-12-08");
    expect(newPulse(before, screened("2026-12-01", "2026-12-08"))).toBeNull();
    expect(newPulse(before, screened("2026-12-01", "2026-12-05", "2026-12-08"))).toBe("2026-12-05");
    expect(newPulse(before, before)).toBeNull();
    expect(newPulse(null, before)).toBe("2026-12-01");
  });
});

describe("commitUnion", () => {
  withRepo();

  it("is a merge commit on the PR's head that carries both sides and touches no checkout", () => {
    const at = sides(
      "feedback/4",
      { [KILLS]: kills("mine"), "b.ts": "b\n" },
      { [KILLS]: kills("theirs"), "a.ts": "two\n" },
    );
    const d = decideConflict(at);
    if (d.kind !== "union") throw new Error(`expected a union, got ${d.kind}`);
    const sha = commitUnion({ ...at, ...d });
    expect(git("rev-parse", `${sha}^1`, `${sha}^2`).split("\n")).toEqual([at.head, at.main]);
    expect(`${git("show", `${sha}:${KILLS}`)}\n`).toBe(kills("mine", "theirs"));
    expect([git("show", `${sha}:a.ts`), git("show", `${sha}:b.ts`)]).toEqual(["two", "b"]);
    expect(git("status", "--porcelain")).toBe("");
    // `main` merges the result with nothing left to resolve.
    expect(() => git("merge-tree", "--write-tree", sha, at.main)).not.toThrow();
  });
});

describe("refusalFor", () => {
  const stages = Object.fromEntries([1, 2, 3].map((n) => [n, { mode: "100644", oid: "0" }]));
  const rules = [{ pattern: "docs/locked/**", why: "test" }];

  it("allows a running doc and the audit's prompt file, and nothing it cannot judge", () => {
    expect(refusalFor("docs/LESSONS.md", stages, rules)).toBeNull();
    expect(refusalFor(".claude/workflows/post-merge-audit.js", stages, rules)).toBeNull();
    for (const path of [
      "docs/locked/x.md",
      "docs/playbooks/nvda.md",
      "docs/BOTS-SAURON.md",
      "docs/research/events/x.md",
      "docs/research/forward-tests/x.md",
      "src/trading/guard.ts",
      ".claude/workflows/grind.js",
      "README.md",
    ])
      expect(refusalFor(path, stages, rules)).toBeTruthy();
  });

  it("refuses a file that changed mode or is missing on a side", () => {
    expect(
      refusalFor("docs/a.md", { ...stages, 3: { mode: "120000", oid: "0" } }, []),
    ).toBeTruthy();
    expect(refusalFor("docs/a.md", { 1: stages[1], 2: stages[2] }, [])).toBeTruthy();
  });
});

describe("outOfScope", () => {
  const repo = { full_name: "o/r" };
  const pr = {
    base: { ref: "main", repo },
    head: { ref: "feedback/1", repo },
    user: { type: "Bot" },
    draft: false,
    body: "",
    labels: [],
  };

  it("takes this repo's own PR on main, and leaves a stacked, held, forked or re-based one", () => {
    expect(outOfScope(pr)).toBeNull();
    expect(outOfScope({ ...pr, body: "- Stacked on #12" })).toContain("stacked");
    expect(outOfScope({ ...pr, labels: [{ name: "hold-merge" }] })).toContain("held");
    expect(outOfScope({ ...pr, body: "Stacked on [#12](https://x.test/12)" })).toContain("stacked");
    expect(outOfScope({ ...pr, base: { ref: "feat/x", repo } })).toContain("feat/x");
    expect(outOfScope({ ...pr, head: { ref: "main", repo: { full_name: "x/r" } } })).toContain(
      "fork",
    );
  });

  it("leaves a draft, a person's PR, Eric's batch, and one waiting on a person or a session", () => {
    expect(outOfScope({ ...pr, draft: true })).toContain("draft");
    expect(outOfScope({ ...pr, user: { type: "User" } })).toContain("person");
    expect(outOfScope({ ...pr, head: { ref: "platter/2026-12-24", repo } })).toContain("Eric");
    for (const name of ["needs-eric", "needs-session", "session-held"])
      expect(outOfScope({ ...pr, labels: [{ name }] })).toContain(name);
    expect(outOfScope({ ...pr, labels: [{ name: "conflict-flagged" }] })).toBeNull();
  });
});

describe("parses", () => {
  it("compiles the real audit workflow and refuses a broken string in it", () => {
    const source = readFileSync(".claude/workflows/post-merge-audit.js", "utf8");
    expect(parses(source)).toBe(true);
    expect(parses(`${source}\nconst broken = "`)).toBe(false);
  });
});

const superseded: Decision = {
  kind: "superseded",
  eventId: "cpi-2026-12-10",
  prAssessed: "2026-12-08",
  mainAssessed: "2026-12-08",
};
const union: Decision = { kind: "union", tree: "t", files: [] };

describe("conflictFirst", () => {
  const repo = { full_name: "o/r" };
  const open = {
    number: 7,
    state: "open",
    body: "",
    labels: [],
    user: { type: "Bot" },
    base: { ref: "main", repo },
    head: { ref: "research/cpi-2026-12-10", sha: "h", repo },
  };
  const at = { head: "h", main: "m" };
  const start = (
    decision: Decision,
    opts: { now?: object; branchAt?: string; run?: (cmd: string) => string } = {},
  ) => {
    let reads = 0;
    const calls: string[][] = [];
    const got = () =>
      conflictFirst(7, {
        rest: (path) => {
          if (path === `git/ref/heads/${open.head.ref}`)
            return { object: { sha: opts.branchAt ?? "h" } };
          if (path !== "pulls/7")
            return path.startsWith("commits?") ? [{ sha: "abcdef123" }] : [{ number: 5 }];
          reads += 1;
          return reads > 1 ? { ...open, ...opts.now } : open;
        },
        run: (cmd, args) => {
          calls.push([cmd, ...args]);
          return opts.run?.(cmd) ?? "";
        },
        sides: () => at,
        merge: () => "merged",
        decide: () => decision,
      });
    return { got, calls };
  };

  it("closes a superseded PR, naming what landed, and starts no session", () => {
    const { got, calls } = start(superseded);
    expect(got().session).toBe(false);
    expect(calls[0]?.slice(0, 4)).toEqual(["gh", "pr", "close", "7"]);
    expect(calls[0]?.at(-1)).toContain("#5");
  });

  it("sends a judgment to the session and touches nothing", () => {
    const { got, calls } = start({ kind: "session", reason: "`a.ts` is code" });
    expect(got()).toEqual({ session: true, line: "#7 goes to a session: `a.ts` is code" });
    expect(calls).toEqual([]);
  });

  it("starts no session for a PR that closed while it waited", () => {
    const rest = () => ({ ...open, state: "closed" });
    expect(conflictFirst(7, { rest }).session).toBe(false);
  });

  it("throws when the act failed, so the session runs; not when only its follow-up did", () => {
    const refuse = () => {
      throw new Error("HTTP 403");
    };
    expect(() => start(superseded, { run: refuse }).got()).toThrow("403");
    expect(start(superseded, { run: refuse, now: { state: "closed" } }).got().session).toBe(false);
  });

  it("closes nothing when the branch gained a commit after it was judged", () => {
    const { got, calls } = start(superseded, { branchAt: "newer" });
    expect(got).toThrow("moved");
    expect(calls).toEqual([]);
  });

  it("runs the session when somebody else moved the branch and the push was refused", () => {
    const run = (cmd: string) => {
      if (cmd === "git") throw new Error("non-fast-forward");
      return "";
    };
    expect(() => start(union, { run, branchAt: "someone-else" }).got()).toThrow("push refused");
    // The push landed and git still complained: the branch is at the commit this run made.
    expect(start(union, { run, branchAt: "merged" }).got().session).toBe(false);
  });

  it("reads `main` and the PR only after the PR is in scope", () => {
    const sides = () => {
      throw new Error("fetched a PR that is out of scope");
    };
    const rest = () => ({ ...open, body: "Stacked on #3" });
    expect(conflictFirst(7, { rest, sides }).session).toBe(true);
  });
});

describe("the workflow step", () => {
  const yml = readFileSync(".github/workflows/moneypenny-repair.yml", "utf8");

  it("runs before the conflict session, which only `session=false` skips", () => {
    const script = yml.indexOf("node scripts/moneypenny/conflict-first.mjs");
    const session = yml.indexOf("Read `.github/prompts/moneypenny-conflict-repair.md`");
    expect(script).toBeGreaterThan(0);
    expect(session).toBeGreaterThan(script);
    expect(yml).toContain("steps.conflict-first.outputs.session != 'false'");
    expect(yml.slice(yml.indexOf("- id: conflict-first"), script)).toContain(
      "continue-on-error: true",
    );
  });
});

describe("COMMENTS", () => {
  it("names the files kept, and what landed instead of a closed PR", () => {
    expect(COMMENTS.union({ files: [{ path: KILLS }], sha: "abc" })).toContain(`\`${KILLS}\``);
    const close = { ...superseded, successor: { sha: "abcdef123", pr: 5 } };
    expect(COMMENTS.superseded(close)).toContain("#5");
  });
});
