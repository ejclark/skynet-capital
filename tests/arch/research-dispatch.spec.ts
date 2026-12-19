import { existsSync, readFileSync } from "node:fs";
import {
  dueForResearch,
  loadDispatchCap,
  researchCapFor,
  researchCapNow,
  STUCK_DUE_DAYS,
  stuckDueWarnings,
} from "../../scripts/moneypenny/events.mjs";
import type { WorkMode } from "../../scripts/moneypenny/work-mode.d.mts";

// THE DISPATCH CEILING GATE (#2946).
//
// moneypenny-events.yml's matrix buys ONE Sonnet session per row `dueForResearch` returns, at
// --max-turns 150. The lane spent a full weekly token quota in ~24 hours because nothing bounded
// that COUNT: max-parallel bounds concurrency, --max-turns bounds one session's depth, the
// open-PR dedupe bounds repeats. `event-scan --due` returned 108 rows on the day this landed.
//
// These specs pin the properties that make the ceiling load-bearing rather than decorative:
//   - it truncates, and truncates in PRIORITY order, so the budget buys the right events;
//   - it caps what SURVIVES the dedupe, not what enters it — capping first would let six stuck
//     research/* PRs refill the top slots every tick and dispatch zero, forever;
//   - close-outs can never be starved, because they are the one class the cap could destroy
//     rather than delay (closeOutWithinDays ages a passed event out permanently);
//   - it fails CLOSED — a missing or nonsensical budget file must never read as "no limit",
//     which is the exact shape of the fail-open bug at moneypenny-events.yml:229.

const ev = (
  id: string,
  impact: "critical" | "high" | "medium" | "low",
  daysUntil: number,
  reason = "interval-elapsed",
) => ({ id, impact, daysUntil, reason });

const FIVE = [
  ev("crit-near", "critical", 5),
  ev("crit-mid", "critical", 35),
  ev("crit-far", "critical", 96),
  ev("high-near", "high", 3),
  ev("low-near", "low", 5),
];

const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

describe("research dispatch ceiling", () => {
  it("returns at most the cap even when far more are due", () => {
    expect(dueForResearch(FIVE, [], 2)).toHaveLength(2);
  });

  it("spends the ceiling on impact first, then proximity — so the budget buys the right events", () => {
    expect(ids(dueForResearch(FIVE, [], 10))).toEqual([
      "crit-near",
      "crit-mid",
      "crit-far",
      "high-near",
      "low-near",
    ]);
  });

  it("truncates from the bottom of that order, never the top", () => {
    expect(ids(dueForResearch(FIVE, [], 3))).toEqual(["crit-near", "crit-mid", "crit-far"]);
  });

  it("is deterministic when impact and proximity tie", () => {
    const tied = [ev("b-event", "high", 4), ev("a-event", "high", 4)];
    expect(ids(dueForResearch(tied, [], 9))).toEqual(["a-event", "b-event"]);
  });

  // THE DEADLOCK GUARD. Capping before the dedupe would let in-flight events occupy the top slots
  // on every tick, get filtered here, and dispatch nothing while the backlog waits forever.
  it("caps what survives the dedupe, so stuck PRs cannot starve the whole lane", () => {
    const heads = ["research/crit-near", "research/crit-mid", "research/crit-far"];
    const out = dueForResearch(FIVE, heads, 2);
    expect(ids(out)).toEqual(["high-near", "low-near"]);
    expect(out).toHaveLength(2); // the cap is spent on dispatchable work, not on in-flight rows
  });

  it("returns nothing when every eligible event is already in flight", () => {
    const heads = FIVE.map((e) => `research/${e.id}`);
    expect(dueForResearch(FIVE, heads, 6)).toEqual([]);
  });

  // Close-outs are the one class the ceiling could DESTROY rather than delay: a passed event ages
  // out of closeOutWithinDays permanently, so a starved low-impact close-out loses its outcome
  // record for good. They outrank every upcoming event regardless of impact.
  it("never starves a close-out behind higher-impact upcoming work", () => {
    const rows = [
      ev("crit-upcoming", "critical", 2),
      ev("low-closeout", "low", -3, "event-passed-unscored"),
    ];
    expect(ids(dueForResearch(rows, [], 1))).toEqual(["low-closeout"]);
  });

  it("orders close-outs most-overdue first — closest to aging out wins", () => {
    const rows = [
      ev("fresh-closeout", "critical", -1, "event-passed-unscored"),
      ev("stale-closeout", "low", -5, "event-passed-unscored"),
    ];
    expect(ids(dueForResearch(rows, [], 9))).toEqual(["stale-closeout", "fresh-closeout"]);
  });

  // First coverage is the OTHER class the ceiling could destroy: a never-assessed event whose date
  // passes is re-listed as a close-out, and its pre-event call can never be registered after the
  // print. #5979: intc-fq3-2026-results-2026-10-29 (medium) sat at rank 41 of 92 behind a cap of 6
  // for three days while critical pulses refilled the top slots every tick.
  it("never starves a first-coverage event behind pulses that refresh an existing stance", () => {
    const rows = [
      ev("crit-pulse", "critical", 3),
      ev("high-pulse", "high", 1),
      ev("medium-first", "medium", 4, "never-assessed"),
    ];
    expect(ids(dueForResearch(rows, [], 1))).toEqual(["medium-first"]);
  });

  it("serves first coverage soonest first, and still behind every close-out", () => {
    const rows = [
      ev("crit-first-far", "critical", 40, "never-assessed"),
      ev("low-first-near", "low", 2, "never-assessed"),
      ev("low-closeout", "low", -1, "event-passed-unscored"),
    ];
    expect(ids(dueForResearch(rows, [], 9))).toEqual([
      "low-closeout",
      "low-first-near",
      "crit-first-far",
    ]);
  });

  it("reports the deferred remainder on stderr, and says nothing when everything fits", () => {
    const seen: string[] = [];
    // The deferral ::notice:: goes to stderr by design — stdout carries the matrix JSON — so
    // stubbing console.error is the only way to assert both that it fires and that it stays
    // silent when nothing is deferred.
    // biome-ignore lint/suspicious/noConsole: capturing the stderr notice under test
    const original = console.error;
    console.error = (msg: string) => seen.push(msg);
    try {
      dueForResearch(FIVE, [], 2);
      dueForResearch(FIVE, [], 99);
    } finally {
      console.error = original;
    }
    expect(seen).toHaveLength(1);
    expect(seen[0]).toContain("::notice::dispatch ceiling");
    expect(seen[0]).toContain("2 of 5");
    expect(seen[0]).toContain("3 deferred");
  });

  // FAIL CLOSED.
  it("refuses to dispatch when the budget file is missing", () => {
    expect(() => loadDispatchCap("no/such/budget.json")).toThrow(/dispatch budget missing/);
  });

  it.each([
    ["zero", "tests/fixtures/dispatch-budget/zero.json"],
    ["negative", "tests/fixtures/dispatch-budget/negative.json"],
    ["fractional", "tests/fixtures/dispatch-budget/fractional.json"],
    ["absent key", "tests/fixtures/dispatch-budget/absent.json"],
    ["a string", "tests/fixtures/dispatch-budget/string.json"],
  ])("refuses a %s ceiling rather than guessing one", (_label, file) => {
    expect(() => loadDispatchCap(file)).toThrow(/maxPerTick must be a positive integer/);
  });

  // The live gate: the committed policy file must exist and be sane, or the lane is uncapped in
  // production no matter how well the logic above behaves.
  it("ships a committed, sane budget file", () => {
    expect(existsSync("research-dispatch-budget.json")).toBe(true);
    const budget = JSON.parse(readFileSync("research-dispatch-budget.json", "utf8"));
    expect(Number.isInteger(budget.maxPerTick)).toBe(true);
    expect(budget.maxPerTick).toBeGreaterThan(0);
    // A ceiling this lane cannot outrun. Raising it is a reviewed policy change with a reason —
    // not a quiet edit, and this spec is where that argument has to surface.
    expect(budget.maxPerTick).toBeLessThanOrEqual(12);
    expect(loadDispatchCap()).toBe(budget.maxPerTick);
  });

  // No ratchet, deliberately: the house `Math.min(prev, debt)` idiom is right for debt that should
  // only shrink, but on a dispatch ceiling it would pin the cap to whatever a quiet day produced
  // and eventually to 0, silently stopping all research. See the budget file's own $comment.
  it("has no ratchet that could drive the ceiling to zero", () => {
    const src = readFileSync("scripts/moneypenny/events.mjs", "utf8");
    expect(src).not.toMatch(/maxPerTick.*Math\.min|Math\.min.*maxPerTick/);
  });

  // `--due` must stay the honest, UNCAPPED answer to "is this event still outstanding?" — it is
  // the oracle for .github/prompts/event-research.md and moneypenny-event-stall-repair.md, and it
  // feeds routeSweep's receipt issues. A cap there makes deferred look handled.
  it("leaves event-scan --due uncapped, so deferred never reads as handled", () => {
    const src = readFileSync("scripts/event-scan.mjs", "utf8");
    expect(src).not.toMatch(/maxPerTick|dispatch-budget/);
  });
});

// CAMPAIGN RELEVANCE (#6949 criterion 5): "WHEN a campaign is active, the research lane SHALL order
// due assessments by campaign relevance before impact × time-to-event, keeping the cadence floor."
// A row's `campaigns` comes from event-scan --due (scripts/campaign-links.mjs). Relevance leads
// among pulses; the two expiring classes keep their deadline order, which is the floor.
describe("research dispatch puts campaign events first", () => {
  const linked = (via: "cast" | "force") => [{ id: "ai-buildout", via }];
  const withCampaigns = (
    id: string,
    impact: "critical" | "high" | "medium" | "low",
    daysUntil: number,
    campaigns: { id: string; via: "cast" | "force" }[],
    reason = "interval-elapsed",
  ) => ({ ...ev(id, impact, daysUntil, reason), campaigns });

  it("ranks a pulse the cast names, then one a force matches, ahead of impact and proximity", () => {
    const rows = [
      withCampaigns("crit-unlinked", "critical", 1, []),
      withCampaigns("low-force", "low", 20, linked("force")),
      withCampaigns("medium-cast", "medium", 30, linked("cast")),
      withCampaigns("high-force", "high", 40, linked("force")),
    ];
    expect(ids(dueForResearch(rows, [], 10))).toEqual([
      "medium-cast",
      "high-force",
      "low-force",
      "crit-unlinked",
    ]);
  });

  it("keeps the cadence floor: a close-out's slack still beats a campaign event's", () => {
    const rows = [
      withCampaigns("campaign-close", "critical", -1, linked("cast"), "event-passed-unscored"),
      withCampaigns("plain-close", "low", -5, [], "event-passed-unscored"),
      withCampaigns("campaign-pulse", "critical", 2, linked("cast")),
    ];
    expect(ids(dueForResearch(rows, [], 10))).toEqual([
      "plain-close",
      "campaign-close",
      "campaign-pulse",
    ]);
  });

  it("keeps first coverage soonest first, and uses relevance only to break a tie", () => {
    const rows = [
      withCampaigns("campaign-later", "high", 9, linked("cast"), "never-assessed"),
      withCampaigns("plain-sooner", "low", 3, [], "never-assessed"),
      withCampaigns("plain-tied", "critical", 9, [], "never-assessed"),
    ];
    expect(ids(dueForResearch(rows, [], 10))).toEqual([
      "plain-sooner",
      "campaign-later",
      "plain-tied",
    ]);
  });

  it("orders a row with no campaigns field exactly as before this slice", () => {
    expect(ids(dueForResearch(FIVE, [], 10))).toEqual([
      "crit-near",
      "crit-mid",
      "crit-far",
      "high-near",
      "low-near",
    ]);
  });
});

// THE DIAL ON TOP OF THE CEILING (#3960 slice 2, criteria 2 and 3).
//
// Two controls bound one number, so these specs pin WHICH WINS and what survives of the other:
//   - the dial wins, because `surge` has to raise the ceiling ABOVE the budget file's number and a
//     `Math.min` of the two could never do that;
//   - `normal` reads the budget file, so today's behavior is byte-identical and the file keeps a
//     real job (it DEFINES normal) rather than becoming decorative;
//   - the budget file is still loaded every tick, so #2946's loud failure survives the dial;
//   - the position goes to stderr, never stdout — the workflow feeds stdout to `fromJSON()`.
describe("the research ceiling follows the work spigot's dial", () => {
  const mode = (position: string, researchPerTick: number): WorkMode =>
    ({
      position,
      until: null,
      caps: { inFlightCap: 3, researchPerTick, governorDispatches: 4, grindWidth: 200 },
      reason: `set to ${position}`,
    }) as WorkMode;

  it.each([
    ["halt dispatches nothing", "halt", 0, 0],
    ["conserve drops below the file's ceiling", "conserve", 2, 2],
    ["surge raises above it, which a min() could not", "surge", 12, 12],
  ])("%s", (_what, position, perTick, expected) => {
    expect(researchCapFor(mode(position, perTick), 6)).toBe(expected);
  });

  it("reads the budget file at normal, so the committed ceiling stays the normal-mode knob", () => {
    expect(researchCapFor(mode("normal", 99), 6)).toBe(6);
  });

  it("treats a mode with no usable number as zero, never as unlimited", () => {
    expect(researchCapFor(undefined, 6)).toBe(0);
    expect(researchCapFor({ position: "conserve" } as WorkMode, 6)).toBe(0);
  });

  // The daily pass (#9709) rides researchCapNow's third parameter; an open pass here keeps these
  // specs about the dial. tests/scripts/moneypenny/research-window.spec.ts pins the closed side.
  const openPass = () => ({ open: true });

  it("announces the position and the override on stderr, and holds normal to the daily pass", () => {
    const seen: string[] = [];
    // biome-ignore lint/suspicious/noConsole: capturing the stderr notices under test
    const original = console.error;
    console.error = (msg: string) => seen.push(msg);
    let conserve: number;
    let normal: number;
    try {
      conserve = researchCapNow(() => mode("conserve", 2), 6, openPass);
      normal = researchCapNow(() => mode("normal", 6), 6, openPass);
    } finally {
      console.error = original;
    }
    expect([conserve, normal]).toEqual([2, 5]);
    expect(seen.filter((l) => l.includes("::notice::work-mode="))).toHaveLength(2);
    const overrides = seen.filter((l) => l.includes("::notice::work spigot"));
    expect(overrides).toHaveLength(2);
    expect(overrides[0]).toContain("conserve");
    expect(overrides[0]).toContain("is 2, not research-dispatch-budget.json's 6");
    expect(overrides[1]).toContain("is 5, not research-dispatch-budget.json's 6");
  });

  it("still refuses when the budget file is gone, dial or no dial", () => {
    expect(() => researchCapNow(() => mode("surge", 12), loadDispatchCap("no/such.json"))).toThrow(
      /dispatch budget missing/,
    );
  });
});

// #6251 (2026-10-26): a queued workflow_dispatch checks out main as it was when dispatched. The
// scan ran on that old tree and the open heads were read live after it, so a research/<id> PR that
// merged in the wait was in neither, and the event was dispatched again — 35 of 146 legs, 22% of
// the lane's spend. The order below closes that gap: heads first, then fresh main, then the scan.
describe("List due events — the scan reads a main at least as new as the heads it filters by", () => {
  const workflow = readFileSync(".github/workflows/moneypenny-events.yml", "utf8");
  const start = workflow.indexOf("- name: List due events");
  const step = workflow.slice(start, workflow.indexOf("\n      - name: ", start + 1));
  const at = (needle: string) => step.indexOf(needle);

  it("reads open heads, then fetches and detaches to origin/main, then scans for due events", () => {
    const heads = at("gh pr list --state open");
    const fetch = at("git fetch --quiet origin main");
    const detach = at("git checkout --quiet --detach origin/main");
    const scan = at("node scripts/event-scan.mjs --due");
    expect(heads).toBeGreaterThan(-1);
    expect(heads).toBeLessThan(fetch);
    expect(fetch).toBeLessThan(detach);
    expect(detach).toBeLessThan(scan);
  });

  it("scans exactly once, so no older-tree read can slip back in ahead of the fetch", () => {
    expect(step.match(/^\s+node scripts\/event-scan\.mjs --due\b/gm)).toHaveLength(1);
  });
});

// THE STUCK-DUE WARNING (#8782). An open red PR on research/nvda-2026-11-18-print (#7241) made the
// in-flight filter drop the critical print every tick from 11-11 to 11-23, and no line said so.
describe("stuck-due warning", () => {
  const stuck = (id: string, dueDays: number, reason = "event-passed-unscored") => ({
    ...ev(id, "critical", -2, reason),
    dueSince: "2026-11-11",
    dueDays,
  });
  const warnings = (fn: () => void) => {
    const lines: string[] = [];
    // biome-ignore lint/suspicious/noConsole: capturing the stderr warning under test
    const orig = console.error;
    console.error = (line: string) => lines.push(line);
    try {
      fn();
    } finally {
      console.error = orig;
    }
    return lines.filter((l) => l.includes("stuck due"));
  };

  it("names an event an open research PR has held for 3+ days, and why", () => {
    expect(STUCK_DUE_DAYS).toBe(3);
    const nvda = stuck("nvda-2026-11-18-print", 9);
    const lines = warnings(() => dueForResearch([nvda], ["research/nvda-2026-11-18-print"], 6));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(
      /^::warning::stuck due \(#8782\) — nvda-2026-11-18-print \(critical\)/,
    );
    expect(lines[0]).toContain("DUE for 9 days (since 2026-11-11, now event-passed-unscored)");
    expect(lines[0]).toContain("an open PR on research/nvda-2026-11-18-print holds it");
  });

  it("names the ceiling, with the event's rank, when the cap deferred it", () => {
    const heldBack = { ...stuck("held-back", 4, "interval-elapsed"), daysUntil: 5 };
    const rows = [ev("crit-near", "critical", 1), heldBack];
    const [line] = warnings(() => dueForResearch(rows, [], 1));
    expect(line).toContain("held-back");
    expect(line).toContain("deferred behind the dispatch ceiling (cap 1, ranked 2 of 2)");
  });

  it("stays quiet under 3 days, for a dispatched event, and for a row with no clock", () => {
    expect(warnings(() => dueForResearch([stuck("young", 2)], ["research/young"], 6))).toEqual([]);
    expect(warnings(() => dueForResearch([stuck("sent", 9)], [], 6))).toEqual([]);
    expect(
      warnings(() => dueForResearch([ev("old-scan", "critical", 1)], ["research/old-scan"], 6)),
    ).toEqual([]);
  });

  it("names the five longest-stuck and counts the rest in one line", () => {
    const rows = Array.from({ length: 7 }, (_, i) => stuck(`e${i}`, 3 + i));
    const lines = stuckDueWarnings(rows, [], new Set(), rows, 0);
    expect(lines).toHaveLength(6);
    expect(lines[0]).toContain("e6 (critical) has read DUE for 9 days");
    expect(lines[5]).toContain("2 more event(s)");
    expect(lines[5]).toContain("e1, e0");
  });
});
