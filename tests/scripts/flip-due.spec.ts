import { describe, expect, it } from "@rstest/core";
import {
  batchSize,
  decide,
  feedbackPile,
  judgeablePile,
  main,
  pickCandidates,
  pullableCount,
  render,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/flip-due.mjs";
import {
  flipYield,
  readiedRows,
  recentlyRefused,
  refusalRows,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/flip-refusals.mjs";

// #7311 slice 3. The flip starts itself when the lanes run dry. These pin the plan's criterion: WHEN
// the lanes' pullable count is below the work dial's inFlightCap, list up to 6 top-ranked unready
// `feedback` issues not refused by a flip in the last 7 days (halved under conserve, nothing under
// halt); otherwise `due: false`. And a failed read is never a quiet `due: false`.

const NOW = Date.parse("2026-11-10T12:00:00Z");
const DAY = 86_400_000;

type Over = {
  labels?: string[];
  ageDays?: number; // created this long before NOW
  idleDays?: number; // last touched this long before NOW
  state?: string;
  blockedBy?: number;
  pr?: boolean;
  subs?: { total: number; completed: number };
};
const issue = (number: number, over: Over = {}) => ({
  number,
  title: `issue ${number}`,
  body: "",
  state: over.state ?? "open",
  ...(over.ageDays === undefined
    ? {}
    : { created_at: new Date(NOW - over.ageDays * DAY).toISOString() }),
  ...(over.idleDays === undefined
    ? {}
    : { updated_at: new Date(NOW - over.idleDays * DAY).toISOString() }),
  labels: (over.labels ?? ["feedback"]).map((name) => ({ name })),
  issue_dependencies_summary: { blocked_by: over.blockedBy ?? 0, blocking: 0 },
  ...(over.subs ? { sub_issues_summary: over.subs } : {}),
  ...(over.pr ? { pull_request: {} } : {}),
});
const readyIssue = (n: number, extra: string[] = []) =>
  issue(n, { labels: ["feedback", "ready", ...extra] });

const gate = (position = "normal", cap = 3, dispatch = true) => ({
  dispatch,
  position,
  caps: { inFlightCap: cap },
  reason: dispatch ? `cleared: work-mode is ${position}` : `refused: work-mode is ${position}`,
});

describe("what the lanes can pull right now", () => {
  it("counts a ready issue and leaves out parked, in-progress, blocked, closed and pull requests", () => {
    const rows = [
      readyIssue(1),
      readyIssue(2, ["needs-eric"]),
      readyIssue(3, ["in-progress"]),
      { ...readyIssue(4), issue_dependencies_summary: { blocked_by: 1, blocking: 0 } },
      { ...readyIssue(5), state: "closed" },
      { ...readyIssue(6), pull_request: {} },
      readyIssue(7, ["next-slice"]),
    ];
    expect(pullableCount(rows)).toBe(2); // #1, and #7 (ready + next-slice is legal)
  });
});

describe("which unready feedback issues are worth judging", () => {
  it("lists only open, unready, unparked, unblocked feedback issues, top-ranked first", () => {
    const rows = [
      issue(10, { labels: ["feedback", "idea"] }), // P3
      issue(11), // P2
      issue(12, { labels: ["feedback", "bug"] }), // P1
      issue(13, { labels: ["feedback", "bug", "fast-track"] }), // P0
      readyIssue(14), // already ready
      issue(15, { labels: ["feedback", "needs-eric"] }),
      issue(16, { labels: ["feedback", "in-progress"] }),
      issue(17, { blockedBy: 2 }),
      issue(18, { labels: ["enhancement"] }), // not feedback
      issue(19, { pr: true }),
      issue(20, { state: "closed" }),
      issue(21, { subs: { total: 3, completed: 1 } }), // its work lives in sub-issues
      issue(22, { labels: ["feedback", "curated", "ia-U3"] }), // evidence on a known IA problem
    ];
    expect(pickCandidates(rows, { now: NOW }).ranked).toEqual([13, 12, 11, 10]);
  });

  it("leaves out an issue a flip refused in the last 7 days and says how many", () => {
    const rows = [issue(30), issue(31), issue(32)];
    const out = pickCandidates(rows, { refused: new Set([31]), now: NOW });
    expect(out).toEqual({ ranked: [30, 32], skippedRefused: 1 });
  });
});

describe("plans in the flip's list (#8037 slice 2)", () => {
  const plan = (n: number, idleDays: number, extra: string[] = []) =>
    issue(n, { labels: ["plan", ...extra], idleDays });

  it("lists a plan without ready only once nobody has touched it for 14 days", () => {
    const rows = [plan(50, 15), plan(51, 3), plan(52, 40), issue(53)];
    expect(pickCandidates(rows, { now: NOW }).ranked).toEqual([50, 52, 53]);
  });

  it("leaves out a ready, parked or in-progress plan, and a plan with open sub-issues", () => {
    const rows = [
      plan(60, 30, ["ready"]),
      plan(61, 30, ["needs-eric"]),
      plan(62, 30, ["in-progress"]),
      { ...plan(63, 30), sub_issues_summary: { total: 2, completed: 0 } },
      plan(64, 30),
    ];
    expect(pickCandidates(rows, { now: NOW }).ranked).toEqual([64]);
  });

  it("leaves a plan with no update date out rather than calling it old", () => {
    expect(pickCandidates([issue(70, { labels: ["plan"] })], { now: NOW }).ranked).toEqual([]);
  });
});

describe("the pile of feedback waiting for ready (#8037 slice 2)", () => {
  const waiting = (count: number, ageDays = 1) =>
    Array.from({ length: count }, (_, i) => issue(200 + i, { ageDays }));

  it("is piled past 20 waiting, and not at 20", () => {
    expect(feedbackPile(waiting(21), NOW)).toMatchObject({ unready: 21, piled: true });
    expect(feedbackPile(waiting(20), NOW)).toMatchObject({ unready: 20, piled: false });
  });

  it("is piled when the oldest has waited over 14 days, and not at 14", () => {
    expect(feedbackPile([...waiting(2), issue(300, { ageDays: 15 })], NOW)).toMatchObject({
      oldestDays: 15,
      piled: true,
    });
    expect(feedbackPile([issue(301, { ageDays: 14 })], NOW).piled).toBe(false);
  });

  it("does not count a ready, parked or in-progress issue, or a plan", () => {
    const rows = [
      readyIssue(1),
      issue(2, { labels: ["feedback", "needs-eric"] }),
      issue(3, { labels: ["feedback", "in-progress"] }),
      issue(4, { labels: ["plan"], ageDays: 90 }),
      issue(5, { ageDays: 2 }),
    ];
    expect(feedbackPile(rows, NOW)).toEqual({ unready: 1, oldestDays: 2, piled: false });
  });

  it("does not count a filing matched to a known IA problem", () => {
    const rows = [
      issue(7, { labels: ["feedback", "ia-U12"], ageDays: 40 }),
      issue(8, { ageDays: 1 }),
    ];
    expect(feedbackPile(rows, NOW)).toEqual({ unready: 1, oldestDays: 1, piled: false });
  });

  it("reads an age it was not given as unknown, never as old", () => {
    expect(feedbackPile([issue(6)], NOW)).toEqual({ unready: 1, oldestDays: null, piled: false });
  });
});

describe("the part of the pile a flip could judge (#9044)", () => {
  // 25 unready feedback issues: 3 judgeable, 22 a flip would never list.
  const mostlyStuck = () => [
    issue(500, { ageDays: 2 }),
    issue(501, { ageDays: 3 }),
    issue(502, { ageDays: 4 }),
    ...Array.from({ length: 10 }, (_, i) => issue(510 + i, { ageDays: 40, blockedBy: 1 })),
    ...Array.from({ length: 6 }, (_, i) =>
      issue(530 + i, { ageDays: 30, subs: { total: 2, completed: 1 } }),
    ),
    ...Array.from({ length: 6 }, (_, i) => issue(540 + i, { ageDays: 20 })),
  ];
  const refused = new Set([540, 541, 542, 543, 544, 545]);

  it("is not piled when most of a big, old pile is blocked, a parent, or refused", () => {
    const rows = mostlyStuck();
    const pile = feedbackPile(rows, NOW);
    expect(pile).toMatchObject({ unready: 25, oldestDays: 40, piled: true });
    expect(judgeablePile(rows, pile, { refused, now: NOW })).toEqual({
      unready: 25,
      oldestDays: 40,
      judgeable: 3,
      judgeableOldestDays: 4,
      piled: false,
    });
  });

  it("is piled once the judgeable part alone passes 20, and not at 20", () => {
    const over = [...mostlyStuck(), ...Array.from({ length: 18 }, (_, i) => issue(600 + i))];
    const pileOver = feedbackPile(over, NOW);
    expect(judgeablePile(over, pileOver, { refused, now: NOW })).toMatchObject({
      judgeable: 21,
      piled: true,
    });
    const at = over.slice(0, -1);
    expect(judgeablePile(at, feedbackPile(at, NOW), { refused, now: NOW })).toMatchObject({
      judgeable: 20,
      piled: false,
    });
  });

  it("is piled when a judgeable issue has waited over 14 days, never for an old blocked one", () => {
    const rows = [...mostlyStuck(), issue(700, { ageDays: 15 })];
    expect(judgeablePile(rows, feedbackPile(rows, NOW), { refused, now: NOW })).toMatchObject({
      judgeable: 4,
      judgeableOldestDays: 15,
      piled: true,
    });
  });

  it("reads an age it was not given as unknown, never as old, and skips a plan without feedback", () => {
    const rows = [issue(701), issue(702, { labels: ["plan"], idleDays: 30, ageDays: 90 })];
    const pile = { unready: 30, oldestDays: 90, piled: true };
    expect(judgeablePile(rows, pile, { now: NOW })).toMatchObject({
      judgeable: 1,
      judgeableOldestDays: null,
      piled: false,
    });
  });
});

describe("the refusal record", () => {
  it("records each refuted and not-clear issue once, and never a survivor", () => {
    const result = {
      survivors: [{ issue: 1 }],
      refuted: [{ issue: 2 }, { issue: 3 }],
      notClear: [{ issue: 3 }, { issue: 4 }, { issue: "x" }, {}],
    };
    expect(refusalRows(result, "2026-11-10T12:00:00Z")).toEqual([
      { at: "2026-11-10T12:00:00Z", issue: 2, kind: "refuted" },
      { at: "2026-11-10T12:00:00Z", issue: 3, kind: "refuted" },
      { at: "2026-11-10T12:00:00Z", issue: 4, kind: "notClear" },
    ]);
    expect(refusalRows({}, "2026-11-10T12:00:00Z")).toEqual([]);
  });

  it("reads back only the refusals inside the window, and skips a line that is not JSON", () => {
    const row = (issue: number, ageDays: number) =>
      JSON.stringify({ at: new Date(NOW - ageDays * DAY).toISOString(), issue, kind: "refuted" });
    const body = [row(1, 1), row(2, 6.9), row(3, 7.1), "not json", row(4, 30)].join("\n");
    expect([...recentlyRefused(body, NOW)].sort()).toEqual([1, 2]);
    expect(recentlyRefused("", NOW).size).toBe(0);
    expect(recentlyRefused(undefined, NOW).size).toBe(0);
  });
});

// #7311 slice 4. The flip's yield is the number the newsletter prints beside its falsifier: of the
// issues a flip judged in the week, how many it readied. A readied row shares the refusals file but
// never keeps an issue out of the next list.
describe("the flip's yield", () => {
  const WEEK_FROM = Date.parse("2026-11-09T00:00:00Z");
  const WEEK_TO = Date.parse("2026-11-16T00:00:00Z");
  const row = (at: string, issue: number, kind: string) => JSON.stringify({ at, issue, kind });

  it("records one readied row per distinct posted issue, and nothing for junk", () => {
    expect(readiedRows([5, 5, 6, 0, "x"], "2026-11-10T12:00:00Z")).toEqual([
      { at: "2026-11-10T12:00:00Z", issue: 5, kind: "readied" },
      { at: "2026-11-10T12:00:00Z", issue: 6, kind: "readied" },
    ]);
    expect(readiedRows([], "2026-11-10T12:00:00Z")).toEqual([]);
  });

  it("counts readied of judged inside the week, an issue readied after a refusal as readied", () => {
    const body = [
      row("2026-11-10T01:00:00Z", 1, "readied"),
      row("2026-11-10T01:00:00Z", 2, "refuted"),
      row("2026-11-10T01:00:00Z", 3, "notClear"),
      row("2026-11-10T01:00:00Z", 4, "refuted"),
      row("2026-11-12T01:00:00Z", 4, "readied"),
      row("2026-11-02T01:00:00Z", 9, "refuted"), // last week
      "not json",
    ].join("\n");
    expect(flipYield(body, WEEK_FROM, WEEK_TO)).toEqual({
      judged: 4,
      readied: 2,
      refused: 2,
      readiedShare: 0.5,
    });
  });

  it("reads unknown, never 0%, in a week no flip ran", () => {
    const none = { judged: null, readied: null, refused: null, readiedShare: null };
    expect(flipYield("", WEEK_FROM, WEEK_TO)).toEqual(none);
    expect(flipYield(undefined, WEEK_FROM, WEEK_TO)).toEqual(none);
    expect(flipYield(row("2026-11-02T01:00:00Z", 9, "readied"), WEEK_FROM, WEEK_TO)).toEqual(none);
  });

  it("does not let a readied row keep an issue out of the next flip list", () => {
    const at = new Date(NOW - DAY).toISOString();
    const body = [row(at, 1, "readied"), row(at, 2, "refuted")].join("\n");
    expect([...recentlyRefused(body, NOW)]).toEqual([2]);
  });
});

describe("whether a flip is due", () => {
  const candidates = (n: number, skippedRefused = 0) => ({
    ranked: Array.from({ length: n }, (_, i) => 100 + i),
    skippedRefused,
  });

  it("is due when fewer issues are pullable than the cap, listing up to 6", () => {
    const v = decide({
      gate: gate("normal", 3),
      ready: [readyIssue(1)],
      candidates: candidates(9, 2),
    });
    expect(v).toMatchObject({ due: true, pullable: 1, cap: 3, refusedRecently: 2, waiting: 3 });
    expect(v.issues).toEqual([100, 101, 102, 103, 104, 105]);
  });

  it("is not due once the pullable count reaches the cap and the pile is small", () => {
    const ready = [readyIssue(1), readyIssue(2), readyIssue(3)];
    const pile = { unready: 4, oldestDays: 3, piled: false };
    const v = decide({ gate: gate("normal", 3), ready, pile, candidates: candidates(5) });
    expect(v.due).toBe(false);
    expect(v.why).toContain("fed");
    expect(v.why).toContain("4 feedback waiting");
  });

  it("is due with the lanes fed when the pile is big or old, and says it is the pile", () => {
    const ready = [readyIssue(1), readyIssue(2), readyIssue(3)];
    const pile = { unready: 56, oldestDays: 22, piled: true };
    const v = decide({ gate: gate("normal", 3), ready, pile, candidates: candidates(9) });
    expect(v).toMatchObject({ due: true, because: ["piled"], pullable: 3 });
    expect(v.issues).toEqual([100, 101, 102, 103, 104, 105]);
    expect(render(v)).toContain("piled: 3 pullable against the in-flight cap of 3, 56 feedback");
  });

  it("names both reasons when the lanes are starved and the pile is big", () => {
    const pile = { unready: 30, oldestDays: 2, piled: true };
    const v = decide({ gate: gate("normal", 3), ready: [], pile, candidates: candidates(2) });
    expect(v.because).toEqual(["starved", "piled"]);
  });

  it("still lists nothing under halt, however big the pile", () => {
    const pile = { unready: 90, oldestDays: 60, piled: true };
    const v = decide({ gate: gate("halt", 0, false), ready: [], pile, candidates: candidates(9) });
    expect(v).toMatchObject({ due: false, why: "refused: work-mode is halt" });
  });

  it("halves the batch under conserve, and lists nothing under halt", () => {
    const conserve = decide({ gate: gate("conserve", 1), ready: [], candidates: candidates(9) });
    expect(conserve.issues).toEqual([100, 101, 102]);
    const halt = decide({ gate: gate("halt", 0, false), ready: [], candidates: candidates(9) });
    expect(halt).toMatchObject({ due: false, why: "refused: work-mode is halt" });
    expect(batchSize(5, "conserve")).toBe(3);
    expect(batchSize(1, "conserve")).toBe(1);
  });

  it("is not due, and says why, when the lanes are starved but nothing is worth judging", () => {
    const v = decide({ gate: gate(), ready: [], candidates: candidates(0, 4) });
    expect(v.due).toBe(false);
    expect(v.why).toContain("no unready issue is worth judging");
  });

  it("prints the run line a Routine follows, and a one-line reason when not due", () => {
    const due = render(
      decide({ gate: gate(), ready: [], candidates: { ranked: [7, 8], skippedRefused: 1 } }),
    );
    expect(due).toContain("due: true");
    expect(due).toContain('{"issues":[7,8]}');
    expect(due).toContain("clear-path-post.mjs");
    expect(render(decide({ gate: gate("halt", 0, false), ready: [] }))).toBe(
      "due: false · refused: work-mode is halt",
    );
  });
});

describe("the CLI", () => {
  const seams = (over: Record<string, unknown> = {}) => {
    const reads = { ready: 0, feedback: 0, plans: 0, refusals: 0 };
    return {
      reads,
      io: {
        gate: () => gate("normal", 3),
        token: () => undefined,
        now: () => NOW,
        readReady: () => {
          reads.ready++;
          return [readyIssue(1)];
        },
        readFeedback: () => {
          reads.feedback++;
          return [issue(40), issue(41), issue(42)];
        },
        readPlans: () => {
          reads.plans++;
          return [issue(50, { labels: ["plan"], idleDays: 20 })];
        },
        readRefusals: () => {
          reads.refusals++;
          return JSON.stringify({
            at: new Date(NOW - DAY).toISOString(),
            issue: 41,
            kind: "refuted",
          });
        },
        ...over,
      },
    };
  };

  it("lists the starved queue's candidates (a stale plan too), minus the one refused yesterday", () => {
    const { io } = seams();
    const v = JSON.parse(main(["--json"], io));
    expect(v).toMatchObject({ due: true, pullable: 1, issues: [40, 42, 50], refusedRecently: 1 });
  });

  it("costs two reads when the lanes are fed and the pile is small: no plans, no refusals file", () => {
    const { io, reads } = seams({ readReady: () => [readyIssue(1), readyIssue(2), readyIssue(3)] });
    expect(main([], io)).toContain("due: false");
    expect(reads).toMatchObject({ feedback: 1, plans: 0, refusals: 0 });
  });

  it("is due with the lanes fed once more than 20 feedback issues wait", () => {
    const { io } = seams({
      readReady: () => [readyIssue(1), readyIssue(2), readyIssue(3)],
      readFeedback: () => Array.from({ length: 21 }, (_, i) => issue(400 + i, { ageDays: 1 })),
    });
    const v = JSON.parse(main(["--json"], io));
    expect(v).toMatchObject({ due: true, because: ["piled"], pullable: 3 });
    expect(v.issues).toHaveLength(6);
  });

  it("is due with the lanes fed once the oldest feedback has waited over 14 days", () => {
    const { io } = seams({
      readReady: () => [readyIssue(1), readyIssue(2), readyIssue(3)],
      readFeedback: () => [issue(410, { ageDays: 15 }), issue(411, { ageDays: 1 })],
    });
    expect(JSON.parse(main(["--json"], io))).toMatchObject({ due: true, issues: [50, 410, 411] });
  });

  it("is not due with the lanes fed when the pile is mostly blocked: refusals read, plans not", () => {
    const stuck = [
      issue(800, { ageDays: 1 }),
      ...Array.from({ length: 24 }, (_, i) => issue(810 + i, { ageDays: 30, blockedBy: 1 })),
    ];
    const { io, reads } = seams({
      readReady: () => [readyIssue(1), readyIssue(2), readyIssue(3)],
      readFeedback: () => stuck,
    });
    const out = main([], io);
    expect(out).toContain("due: false");
    expect(out).toContain("25 feedback waiting, 1 a flip could judge (oldest 1d");
    expect(reads).toMatchObject({ refusals: 1, plans: 0 });
  });

  it("names only starved when the lanes are dry and the pile is mostly blocked", () => {
    const stuck = [
      issue(900, { ageDays: 1 }),
      ...Array.from({ length: 24 }, (_, i) => issue(910 + i, { ageDays: 30, blockedBy: 1 })),
    ];
    const { io } = seams({ readFeedback: () => stuck });
    const v = JSON.parse(main(["--json"], io));
    expect(v).toMatchObject({ due: true, because: ["starved"], issues: [50, 900] });
    expect(v.pile).toMatchObject({ unready: 25, judgeable: 1, piled: false });
  });

  it("lists a plan that carries feedback once, not twice", () => {
    const both = issue(420, { labels: ["feedback", "plan"], idleDays: 30, ageDays: 1 });
    const { io } = seams({ readFeedback: () => [both], readPlans: () => [both] });
    expect(JSON.parse(main(["--json"], io)).issues).toEqual([420]);
  });

  it("reads nothing but the dial under halt", () => {
    const { io, reads } = seams({ gate: () => gate("halt", 0, false) });
    expect(main([], io)).toBe("due: false · refused: work-mode is halt");
    expect(reads).toEqual({ ready: 0, feedback: 0, plans: 0, refusals: 0 });
  });

  it("throws, rather than print due: false, when a read fails", () => {
    const boom = () => {
      throw new Error("HTTP 502");
    };
    expect(() => main([], seams({ readReady: boom }).io)).toThrow("502");
    expect(() => main([], seams({ readFeedback: boom }).io)).toThrow("502");
    expect(() => main([], seams({ readPlans: boom }).io)).toThrow("502");
    expect(() => main([], seams({ readRefusals: boom }).io)).toThrow("502");
    expect(() => main([], seams({ gate: boom }).io)).toThrow("502");
  });

  it("refuses a --max over the workflow's cap of 6", () => {
    expect(() => main(["--max", "7"], seams().io)).toThrow("--max");
    expect(() => main(["--max", "0"], seams().io)).toThrow("--max");
    expect(JSON.parse(main(["--json", "--max", "1"], seams().io)).issues).toEqual([40]);
  });
});
