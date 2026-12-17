import { afterAll, describe, expect, it } from "@rstest/core";
// @ts-expect-error — plain .mjs helper, no types.
import { scoreRun } from "../../scripts/review-replay.mjs";
import { GH_ANSWERS, GH_FAILS, runStaleReport } from "../support/dream-stale-report";
import { makeReplayClones } from "../support/replay-clones";
import { type Reply, runWorkflow } from "../support/run-workflow";

// A READ THAT FAILED MUST NOT PRINT ITS CLEAN ANSWER (#6724). The post-merge audit of 2026-11-02,
// batch E, confirmed four findings with one cause: a read in the memory review or the lens replay
// failed, or never ran, and came back as the empty answer a healthy read gives (#6717, #6718, #6723).
// `[]` means "checked, nothing found", so a review read the gap as clean. docs/LESSONS.md has the
// shape twice: a curl without --fail that hid a 404 as success, and an empty guest list that could
// not be told from an unreadable one ("The guest list was never on the volume").
//
// So each row below is one read that feeds a verdict. It runs the real code twice: once with the read
// healthy and its answer empty (or, where a read has no empty answer, plain healthy), and once with
// the read failing. The two outputs must differ, and the failing one must carry the marker that says
// so. The fixes' own cases live here, not beside them. A new read of that kind gets a row here.
// Sibling: tests/scripts/meter-partial-input.spec.ts holds the agent meter's rows (#6694). Not a gate.

type Row = {
  /** The read, and the fix that made its failure say so. */
  read: string;
  healthy: () => unknown;
  failing: () => unknown;
  /** What the healthy run must print: the clean answer the failing run must not look like. */
  clean: (healthy: never) => void;
  /** The marker the failing run carries instead. */
  says: (failing: never) => void;
};

// ── the memory review's stale report: scripts/dream-digest.mjs --memory ─────────────────────────────

const UNREAD = "unread: not checked, so not clean";
const CITES_MAIN = { "a.md": "Run `npm run live -- --real` and `node scripts/live.mjs --real`." };
type Report = ReturnType<typeof runStaleReport>;

const STALE_REPORT: Row[] = [
  {
    // #6717 (fixed in #7292): a gh that failed read as "open", so a memory waiting on a closed
    // issue came back clean.
    read: "dream-digest --memory: the issue state, when gh cannot answer (#7292)",
    healthy: () =>
      runStaleReport(
        { "a.md": "Wait until #6699 lands.", "b.md": "See #6699." },
        { gh: GH_ANSWERS },
      ),
    failing: () =>
      runStaleReport({ "a.md": "Wait until #6699 lands.", "b.md": "See #6699." }, { gh: GH_FAILS }),
    clean: ({ rows }: Report) => {
      for (const row of rows)
        expect(row).toMatchObject({ unreadIssues: [], closedIssues: [], unreadCauses: {} });
    },
    says: ({ rows, stderr, calls }: Report) => {
      for (const row of rows) {
        expect(row.unreadIssues).toEqual([6699]);
        expect(row.closedIssues).toEqual([]);
        expect(row.unreadCauses).toEqual({ "6699": "could not reach" });
      }
      expect(rows[0].futureOnClosedIssue).toEqual([]);
      expect(calls).toHaveLength(1); // read once, however many memories cite it
      expect(stderr).toContain("#6699");
      expect(stderr).toContain("HTTP 403");
    },
  },
  {
    read: "dream-digest --memory: cited paths and npm scripts, when there is no origin/main (#7292)",
    healthy: () => runStaleReport(CITES_MAIN),
    failing: () => runStaleReport(CITES_MAIN, { main: false }),
    clean: ({ rows: [row] }: Report) =>
      expect(row).toMatchObject({ missingPaths: [], missingNpmScripts: [], flagsNotInScript: [] }),
    says: ({ rows: [row], stderr }: Report) => {
      expect(row).toMatchObject({
        missingPaths: UNREAD,
        missingNpmScripts: UNREAD,
        flagsNotInScript: UNREAD,
      });
      expect(stderr).toContain("no origin/main");
    },
  },
  {
    read: "dream-digest --memory: npm scripts, when main has no package.json (#7292)",
    healthy: () =>
      runStaleReport({
        "a.md": "Run `npm run live -- --real`, see `scripts/gone.mjs`.",
        "b.md": "Nothing to run here.",
      }),
    failing: () =>
      runStaleReport(
        {
          "a.md": "Run `npm run live -- --real`, see `scripts/gone.mjs`.",
          "b.md": "Nothing to run here.",
        },
        { packageJson: false },
      ),
    clean: ({ rows: [cites] }: Report) =>
      expect(cites).toMatchObject({ missingNpmScripts: [], flagsNotInScript: [] }),
    says: ({ rows: [cites, quiet], stderr }: Report) => {
      expect(cites).toMatchObject({
        missingPaths: ["scripts/gone.mjs"], // the paths are still checked
        missingNpmScripts: UNREAD,
        flagsNotInScript: UNREAD,
      });
      // A memory that cites no npm script has nothing left unchecked.
      expect(quiet).toMatchObject({ missingNpmScripts: [], flagsNotInScript: [] });
      expect(stderr).toContain("no package.json");
    },
  },
];

// ── the memory review itself: .claude/workflows/dream.js ────────────────────────────────────────────

const DIAL = {
  found: true,
  dispatch: true,
  position: "normal",
  grindWidth: 200,
  reason: "cleared: work-mode is normal",
};
const PATTERN = {
  what: "re-ran a failed push",
  kind: "repeated mistake",
  sessions: ["s1", "s2", "s3"],
  occurrences: 3,
  example: "s1: push again",
};
const OUTAGE = (file: string, cause?: string) => ({
  file,
  kind: "unchecked",
  ...(cause ? { cause } : {}),
  detail: "#101 unreadable",
  evidence: "gh: API rate limit exceeded",
});

/** Every judging agent answers, and finds nothing; `over` replaces one label's answer. */
const dreamReply =
  (over: Record<string, () => unknown> = {}): Reply =>
  (_prompt, { label = "" }) => {
    const swap = Object.entries(over).find(([key]) => label.startsWith(key));
    if (swap) return swap[1]();
    if (label === "work-mode") return DIAL;
    if (label.startsWith("analyze")) return { patterns: [PATTERN] };
    if (label === "check:memory") return { findings: [] };
    if (label === "propose") return { proposals: [], dropped: [] };
    return null;
  };
const dead = () => null;
const throws = () => {
  throw new Error("api down");
};

async function dream(answer: Reply) {
  const run = await runWorkflow(
    "dream",
    { digests: ["1", "2", "3"], memoryDir: "m", staleReport: "none" },
    answer,
  );
  if (!run.result) throw run.error ?? new Error("dream.js returned nothing");
  return { result: run.result as Record<string, unknown>, calls: run.calls };
}
type Dream = Awaited<ReturnType<typeof dream>>;
const noFindings = ({ result }: Dream) => {
  expect(result.notRun).toBeUndefined();
  expect(result.proposals).toEqual([]);
  expect(result.memoryFindings).toEqual([]);
};

const MEMORY_REVIEW: Row[] = [
  {
    // #6718 (fixed in #7290): a dead check agent returned the shape of a review that found nothing.
    read: "dream: the check agent returns nothing (#7290)",
    healthy: () => dream(dreamReply()),
    failing: () => dream(dreamReply({ "check:memory": dead })),
    clean: noFindings,
    says: ({ result, calls }: Dream) => {
      expect(result.notRun).toMatch(/check/);
      expect(result.notRun).not.toMatch(/propose/);
      const propose = calls.find((c) => c.opts.label === "propose");
      expect(propose?.prompt).toMatch(/memory check did not return/);
    },
  },
  {
    read: "dream: the check agent throws (#7290)",
    healthy: () => dream(dreamReply()),
    failing: () => dream(dreamReply({ "check:memory": throws })),
    clean: noFindings,
    says: ({ result }: Dream) => expect(result.notRun).toMatch(/check/),
  },
  {
    read: "dream: the propose agent returns nothing (#7290)",
    healthy: () => dream(dreamReply()),
    failing: () => dream(dreamReply({ propose: dead })),
    clean: noFindings,
    says: ({ result }: Dream) => {
      expect(result.notRun).toMatch(/propose/);
      expect(result.notRun).not.toMatch(/check/);
    },
  },
  {
    read: "dream: the propose agent throws (#7290)",
    healthy: () => dream(dreamReply()),
    failing: () => dream(dreamReply({ propose: throws })),
    clean: noFindings,
    says: ({ result }: Dream) => expect(result.notRun).toMatch(/propose/),
  },
  {
    read: "dream: the check and propose agents both return nothing (#7290)",
    healthy: () => dream(dreamReply()),
    failing: () => dream(dreamReply({ "check:memory": dead, propose: dead })),
    clean: noFindings,
    says: ({ result }: Dream) => {
      expect(result.notRun).toMatch(/check/);
      expect(result.notRun).toMatch(/propose/);
    },
  },
  {
    // Not one of batch E's four: an analyze batch that dies is counted in coverage, never hidden.
    read: "dream: an analyze batch returns nothing",
    healthy: () => dream(dreamReply({ analyze: () => ({ patterns: [] }) })),
    failing: () => dream(dreamReply({ analyze: dead })),
    clean: ({ result }: Dream) =>
      expect(result.coverage).toEqual({ sessions: 3, batchesReturned: 1, batches: 1 }),
    says: ({ result }: Dream) =>
      expect(result.coverage).toEqual({ sessions: 3, batchesReturned: 0, batches: 1 }),
  },
  {
    // #8260 (fixed in #8975): the check agent's own issue read failed for a passing reason. A re-run
    // clears that, so the run is not run, never scored.
    read: "dream: the check agent could not reach a cited issue (#8975)",
    healthy: () => dream(dreamReply()),
    failing: () =>
      dream(
        dreamReply({
          "check:memory": () => ({
            findings: [OUTAGE("m/a.md", "could not reach"), OUTAGE("m/b.md", "could not reach")],
          }),
        }),
      ),
    clean: noFindings,
    says: ({ result }: Dream) => {
      expect(result.notRun).toMatch(/m\/a\.md/);
      expect(result.notRun).toMatch(/m\/b\.md/);
      expect(result.notRun).toMatch(/re-run/);
      expect(result.unchecked).toBeUndefined();
    },
  },
  {
    read: "dream: the check agent gives no cause for an unread issue (#8975)",
    healthy: () => dream(dreamReply()),
    failing: () => dream(dreamReply({ "check:memory": () => ({ findings: [OUTAGE("m/a.md")] }) })),
    clean: noFindings,
    // Doubt re-runs, never scores.
    says: ({ result }: Dream) => expect(result.notRun).toMatch(/m\/a\.md/),
  },
];

// ── the lens replay: scripts/review-replay.mjs and .claude/workflows/review-replay.js ───────────────

const clones = makeReplayClones();
afterAll(() => clones.cleanup());
type Cli = ReturnType<typeof clones.cli>;
const cli = (run: Cli) => ({ status: run.status, stdout: run.stdout, stderr: run.stderr });
const casesIn = (cwd: string) => cli(clones.cli(cwd, "cases", "--lens", "performance"));
const promptIn = (cwd: string, lens = clones.lensFile) =>
  cli(
    clones.cli(cwd, "prompt", "--lens", "performance", "--head", clones.two, "--lens-file", lens),
  );
type Out = ReturnType<typeof cli>;
/** Exit 2 and nothing on stdout: nothing a workflow could read back as a list or a task. */
const refused = (run: Out) => {
  expect(run.status).toBe(2);
  expect(run.stdout).toBe("");
  expect(run.stderr).toContain("UNKNOWN");
};

const GATE = { found: true, dispatch: true, position: "normal", grindWidth: 200 };
const input = (pr: number) => ({ pr, base: `b${pr}`, head: `h${pr}`, caseIds: [`C${pr}`] });
const CASES = {
  found: true,
  inputs: [input(1), input(2)],
  price: { reviewers: 2, lookups: 2, agents: 4, startTokens: 120_000 },
};
// What the score reads: PR 1 holds a defect, PR 2 is a control. Its heads match CASES.
const SET = {
  facets: {},
  cases: [
    {
      id: "C1",
      pr: 1,
      head: "h1",
      base: "b1",
      mergedOn: "2026-10-01",
      isControl: false,
      facet: "performance",
      defect: { file: "src/a.ts", line: 7, summary: "the answer" },
    },
    {
      id: "C2",
      pr: 2,
      head: "h2",
      base: "b2",
      mergedOn: "2026-10-01",
      isControl: true,
      cleanFor: ["performance"],
      note: "none",
    },
  ],
};
const HIGH = { severity: "high", file: "src/a.ts", summary: "s", failure_scenario: "f" };

/** The workflow's return value and the score it gets, as `score` would read it. */
async function replay(over: { cases?: unknown; review?: () => unknown } = {}) {
  const answer: Reply = (_prompt, { label = "" }) => {
    if (label === "work-mode") return GATE;
    if (label === "cases") return "cases" in over ? over.cases : CASES;
    if (over.review && label.startsWith("review #")) return over.review();
    return { ran: true, findings: [] };
  };
  const run = await runWorkflow("review-replay", { lens: "performance" }, answer);
  if (!run.result) throw run.error ?? new Error("review-replay.js returned nothing");
  const result = run.result as unknown as { results: unknown[]; notRun?: string };
  const score = scoreRun(SET, { lens: "performance", results: result.results });
  return { result, recall: score.recall, controls: score.controls };
}
type Replay = Awaited<ReturnType<typeof replay>>;
/** Nothing found: PR 1's defect missed, PR 2's control clean. The answer a dead reviewer must not get. */
const scoredClean = ({ recall, controls }: Replay) => {
  expect(recall).toMatchObject({ reviewed: 1, hit: 0, missed: [1], unknown: [] });
  expect(controls).toMatchObject({ clean: 1, unknown: [] });
};
const scoredUnknown = ({ result, recall, controls }: Replay) => {
  expect(result.results).toEqual([
    { pr: 1, head: "h1", caseIds: ["C1"], returned: false, findings: [] },
    { pr: 2, head: "h2", caseIds: ["C2"], returned: false, findings: [] },
  ]);
  expect(recall).toMatchObject({ reviewed: 0, missed: [], unknown: [1] });
  expect(controls).toMatchObject({ clean: 0, unknown: [2] });
};

const LENS_REPLAY: Row[] = [
  {
    // #6723 (fixed in #9012): a cloud session's shallow clone holds none of the set's older shas.
    read: "review-replay cases: the shas, in a clone that does not hold them (#9012)",
    healthy: () => casesIn(clones.full),
    failing: () => casesIn(clones.shallow),
    clean: (run: Out) => {
      expect(run.status).toBe(0);
      expect(JSON.parse(run.stdout).inputs).toHaveLength(2);
    },
    says: (run: Out) => {
      refused(run);
      expect(run.stderr).toMatch(/#1\b/);
      expect(run.stderr).toMatch(/#2\b/);
      expect(run.stderr).toContain("git fetch --unshallow");
    },
  },
  {
    read: "review-replay prompt: one reviewer's diff, in a clone that does not hold it (#9012)",
    healthy: () => promptIn(clones.full),
    failing: () => promptIn(clones.shallow),
    clean: (run: Out) => {
      expect(run.status).toBe(0);
      expect(run.stdout).toContain(`git diff ${clones.one} ${clones.two}`);
    },
    says: refused,
  },
  {
    read: "review-replay prompt: the lens file, when it is not there (#9012)",
    healthy: () => promptIn(clones.full),
    failing: () => promptIn(clones.full, `${clones.root}/absent.md`),
    clean: (run: Out) => expect(run.status).toBe(0),
    says: refused,
  },
  {
    read: "review-replay workflow: the cases lookup returns nothing",
    healthy: () => replay({ cases: { ...CASES, inputs: [] } }),
    failing: () => replay({ cases: null }),
    clean: ({ result }: Replay) => {
      expect(result.results).toEqual([]);
      expect(result.notRun).toBeUndefined();
    },
    says: ({ result }: Replay) => {
      expect(result.results).toEqual([]);
      expect(result.notRun).toContain("re-run");
    },
  },
  {
    read: "review-replay workflow: a reviewer that could not read its diff (#9012)",
    healthy: () => replay(),
    // It returns a finding too: one from a diff it never read must not count.
    failing: () => replay({ review: () => ({ ran: false, findings: [HIGH] }) }),
    clean: scoredClean,
    says: scoredUnknown,
  },
  {
    read: "review-replay workflow: a reviewer that died",
    healthy: () => replay(),
    failing: () => replay({ review: () => null }),
    clean: scoredClean,
    says: scoredUnknown,
  },
];

describe.each([
  ["the memory review's stale report", STALE_REPORT],
  ["the memory review", MEMORY_REVIEW],
  ["the lens replay", LENS_REPLAY],
] as const)("%s: a read that fails never prints its clean answer", (_group, rows) => {
  it.each(rows.map((row) => [row.read, row] as const))("%s", async (_read, row) => {
    const healthy = await row.healthy();
    const failing = await row.failing();
    row.clean(healthy as never);
    expect(failing).not.toEqual(healthy);
    row.says(failing as never);
  });
});
