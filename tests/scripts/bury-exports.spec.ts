import { readFileSync } from "node:fs";
import { describe, expect, it } from "@rstest/core";
import {
  buryNow,
  buryPr,
  debtOf,
  flaggedFiles,
  nextOwner,
  openWork,
  planBury,
  reportLine,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/bury-exports.mjs";
// @ts-expect-error plain .mjs script, no declarations
import { moduleName, namedElsewhere } from "../../scripts/bury/named.mjs";

// The dead-code coach's daily rep was a Claude agent that, 12 times in 13, took `export` off symbols
// only their own file reads. This script does that part. WHEN knip flags a symbol its own file reads
// and nothing else names, it SHALL lose its `export`; anything else SHALL be left, with a reason.

type Flag = { name: string };
const issue = (file: string, exports: string[], types: string[] = []) => ({
  file,
  exports: exports.map((name): Flag => ({ name })),
  types: types.map((name): Flag => ({ name })),
});
const USED = "export const LIMIT = 3;\nexport const twice = () => LIMIT * 2;\n";
const reads = (files: Record<string, string>) => ({
  read: (path: string) => files[path] ?? null,
  corpus: Object.entries(files),
});

describe("flaggedFiles — dead-scan's own order", () => {
  it("lists the root project first, then app/, the file with the most first", () => {
    const report = {
      issues: [
        issue("app/src/a.ts", ["a", "b", "c"]),
        issue("src/one.ts", ["x"]),
        issue("src/two.ts", ["y"], ["Z"]),
      ],
    };
    expect(flaggedFiles(report).files.map((f: { file: string }) => f.file)).toEqual([
      "src/two.ts",
      "src/one.ts",
      "app/src/a.ts",
    ]);
  });

  it("keeps an unused file apart, and counts the same debt dead-scan does", () => {
    const report = {
      issues: [
        { ...issue("src/gone.ts", []), files: [{ name: "src/gone.ts" }] },
        issue("src/x.ts", ["a"], ["B"]),
      ],
    };
    expect(flaggedFiles(report).unused).toEqual(["src/gone.ts"]);
    expect(debtOf(report)).toBe(3);
  });
});

describe("planBury — what comes off, and what stays", () => {
  const plan = (files: Record<string, string>, issues: unknown[], over = {}) =>
    planBury({ issues }, { ...reads(files), ...over });

  it("takes export off a symbol its own file reads", () => {
    const got = plan({ "src/limits.ts": USED }, [issue("src/limits.ts", ["LIMIT"])]);
    expect(got.files[0].edits).toEqual([
      { path: "src/limits.ts", text: USED.replace("export const LIMIT", "const LIMIT") },
    ]);
    expect(got.left).toEqual([]);
  });

  it("drops the declaration from a script's .d.mts in the same edit", () => {
    const got = plan(
      {
        "scripts/limits.mjs": USED,
        "scripts/limits.d.mts": "export const LIMIT: number;\nexport const twice: () => number;\n",
      },
      [issue("scripts/limits.mjs", ["LIMIT"])],
    );
    expect(got.files[0].edits[1]).toEqual({
      path: "scripts/limits.d.mts",
      text: "export const twice: () => number;\n",
    });
  });

  it("leaves a symbol a workflow names, and says which", () => {
    const got = plan(
      { "scripts/limits.mjs": USED, ".github/workflows/x.yml": "run: limits LIMIT" },
      [issue("scripts/limits.mjs", ["LIMIT"])],
    );
    expect(got.files).toEqual([]);
    expect(got.left[0].reason).toBe(".github/workflows/x.yml names it");
  });

  it("leaves a symbol nothing reads: that is a deletion, and a judgment", () => {
    const got = plan({ "src/limits.ts": "export const LIMIT = 3;\n" }, [
      issue("src/limits.ts", ["LIMIT"]),
    ]);
    expect(got.files).toEqual([]);
    expect(got.left[0].reason).toContain("may be deletable");
  });

  it("leaves a protected path, a file an open PR touches, and a file type it does not edit", () => {
    const issues = [
      issue("scripts/envelope-scan.mjs", ["LIMIT"]),
      issue("src/limits.ts", ["LIMIT"]),
      issue("src/page.css", ["LIMIT"]),
    ];
    const files = Object.fromEntries(issues.map((i) => [i.file, USED]));
    const got = plan(files, issues, { busy: { "src/limits.ts": 12 } });
    expect(got.files).toEqual([]);
    expect(got.left.map((l: { reason: string }) => l.reason)).toEqual([
      "a protected path",
      "open PR #12 touches it",
      "not a .ts, .tsx or .mjs file",
    ]);
  });

  it("stops at the limit and says how many files it did not look at", () => {
    const names = ["a", "b", "c"].map((n) => `src/${n}.ts`);
    const got = plan(
      Object.fromEntries(names.map((n) => [n, USED])),
      names.map((n) => issue(n, ["LIMIT"])),
      { limit: 2 },
    );
    expect(got.files).toHaveLength(2);
    expect(got.waiting).toBe(1);
    expect(reportLine(got)).toBe(
      "bury: 2 exports in 2 files, 0 left for a session, 1 file not looked at yet",
    );
  });
});

describe("namedElsewhere — what knip's graph cannot see", () => {
  const flagged = { file: "src/checks/desk.ts", name: "runPrefix" };
  const named = (path: string, text: string) => namedElsewhere(flagged, [[path, text]]);

  it("finds the symbol in a workflow, a config file or a loose script that names the module", () => {
    expect(named(".github/workflows/x.yml", "run: node -e 'desk.runPrefix()'")).toBeTruthy();
    expect(named("e2e/x.ts", 'import { runPrefix } from "../src/checks/desk.js";')).toBeTruthy();
    expect(
      named("e2e/x.ts", 'const m = await import("../src/checks/desk");\nm["runPrefix"]();'),
    ).toBeTruthy();
  });

  it("ignores a comment, a word of prose, and a file that never names the module", () => {
    expect(named("src/y.ts", 'import "./desk";\n// see runPrefix\n')).toBeNull();
    expect(named("src/y.ts", 'import "./desk";\nconst s = "a runPrefix story";\n')).toBeNull();
    expect(named("src/y.ts", "const runPrefix = 1;\nuse(runPrefix);\n")).toBeNull();
  });

  // app/src/live/week-plan.ts keeps its own LockResult beside src/server/week-plan.ts's; the coach
  // un-exported the server's on 2026-12-15 with both files in the tree.
  it("ignores a file with its own symbol of that name, declared or imported from elsewhere", () => {
    expect(named("app/y.ts", 'fetch("/api/desk");\nexport const runPrefix = 1;\n')).toBeNull();
    expect(named("app/src/y.ts", 'import { runPrefix } from "./desk";\nrunPrefix();\n')).toBeNull();
  });

  it("names an index file by its folder", () => {
    expect(moduleName("src/checks/index.ts")).toBe("checks");
    expect(moduleName("scripts/a.d.mts")).toBe("a");
  });
});

describe("nextOwner — does dead-scan's next target need a session?", () => {
  const next = (files: Record<string, string>, issues: unknown[]) =>
    nextOwner({ issues }, reads(files)).owner;

  it("answers script, session or none", () => {
    expect(next({ "src/a.ts": USED }, [issue("src/a.ts", ["LIMIT"])])).toBe("script");
    expect(next({ "src/a.ts": USED }, [issue("src/a.ts", ["LIMIT", "twice"])])).toBe("session");
    expect(next({}, [{ ...issue("src/a.ts", []), files: [{ name: "src/a.ts" }] }])).toBe("session");
    expect(next({}, [])).toBe("none");
  });
});

describe("openWork — what is already in flight", () => {
  const rest = (refs: string[]) => (path: string) =>
    path.startsWith("pulls?")
      ? refs.map((ref, i) => ({ number: i + 1, head: { ref } }))
      : [{ filename: "src/a.ts" }];

  it("finds a coach's rep or a whole cycle, and otherwise which PR touches which file", () => {
    expect(openWork(rest(["feat/x", "refactor/bury-desk"])).debt).toBe(2);
    expect(openWork(rest(["refactor/governed-cycle-2026-12-28"])).debt).toBe(1);
    expect(openWork(rest(["feat/x"]))).toEqual({ debt: null, busy: { "src/a.ts": 1 } });
  });
});

describe("buryNow — one run", () => {
  const go = (over: Record<string, unknown> = {}) => {
    const files: Record<string, string> = { "src/a.ts": USED };
    const ran: string[][] = [];
    const reports = [{ issues: [issue("src/a.ts", ["LIMIT"])] }, { issues: [] }];
    const io = {
      gate: () => ({ dispatch: true }),
      open: () => ({ debt: null, busy: {} }),
      knip: () => reports.shift(),
      ...reads(files),
      corpus: () => Object.entries(files),
      write: (path: string, text: string) => {
        files[path] = text;
      },
      run: (cmd: string, args: string[]) => ran.push([cmd, ...args]),
      ...over,
    };
    return { files, ran, call: () => buryNow({}, io) };
  };

  it("edits, formats, writes a ledger row at 0 tokens and lowers the budget", () => {
    const { files, ran, call } = go();
    expect(call()).toMatchObject({ outcome: "buried", before: 1, after: 0 });
    expect(files["src/a.ts"]).toMatch(/^const LIMIT/);
    expect(ran[0]).toEqual(["npx", "biome", "format", "--write", "src/a.ts"]);
    expect(ran[1]?.join(" ")).toContain("--loop governor-bury --before 1 --after 0 --tokens-m 0");
    expect(ran[2]).toEqual(["node", "scripts/dead-scan.mjs", "--update"]);
  });

  it("does nothing when the dial refuses, or a dead-code PR is open", () => {
    const halted = go({ gate: () => ({ dispatch: false, reason: "refused: work-mode is halt" }) });
    expect(halted.call().outcome).toBe("halted");
    const open = go({ open: () => ({ debt: 7, busy: {} }) });
    expect(open.call().outcome).toBe("pr-open");
    expect([...halted.ran, ...open.ran]).toEqual([]);
  });

  it("refuses to ship when the count did not fall by what it took off", () => {
    const same = { issues: [issue("src/a.ts", ["LIMIT"])] };
    const { ran, call } = go({ knip: () => same });
    expect(call).toThrow("not shipping that");
    expect(ran.flat().join(" ")).not.toContain("loop-ledger");
  });

  it("opens a PR whose title commitlint takes", () => {
    const plan = planBury({ issues: [issue("src/a.ts", ["LIMIT"])] }, reads({ "src/a.ts": USED }));
    const pr = buryPr(plan, {
      before: 388,
      after: 387,
      branch: "refactor/bury-exports-2026-12-28",
    });
    expect(pr.title).toBe("refactor: un-export 1 symbol nothing outside its file reads");
    expect(pr).toMatchObject({ head: "refactor/bury-exports-2026-12-28", base: "main" });
    expect(pr.body).toContain("| `src/a.ts` | `LIMIT` |");
  });
});

describe("print-dates.yml — the bury job", () => {
  const text = readFileSync(".github/workflows/print-dates.yml", "utf8");
  const job = text.slice(text.indexOf("\n  bury:\n"), text.indexOf("\n  edition:\n"));

  it("adds no clock and holds no Claude token", () => {
    expect(text.match(/^\s+- cron:/gm)).toHaveLength(1);
    expect(job).not.toMatch(/CLAUDE|ANTHROPIC|claude-code-action|FLY_|ALPACA/);
  });

  it("compiles and lints before it pushes, and mints the App token only for a real change", () => {
    expect(job.indexOf("npm run typecheck")).toBeGreaterThan(-1);
    expect(job.indexOf("npm run typecheck")).toBeLessThan(job.indexOf("git push"));
    expect(job.match(/outcome == 'buried'/g)).toHaveLength(3);
    expect(job).not.toContain("--force");
  });

  it("is asked before the daily loops spend a dead-code rep", () => {
    const loops = readFileSync("docs/process/LOOPS-ROUTINE.md", "utf8");
    expect(loops).toContain("`node scripts/bury-exports.mjs --next`");
  });
});
