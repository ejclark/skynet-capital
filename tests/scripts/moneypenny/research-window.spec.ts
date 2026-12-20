import { dueForResearch, researchCapNow } from "../../../scripts/moneypenny/events.mjs";
import {
  DAILY_PASS_AT_NORMAL,
  dailyPassCap,
  hasResearchLeg,
  passRanSince,
  researchPass,
  windowFor,
} from "../../../scripts/moneypenny/research-window.mjs";
import type { WorkMode } from "../../../scripts/moneypenny/work-mode.d.mts";

// THE DAILY RESEARCH PASS (#9709 slice 1). Research goes out once a day, in a window that opens at
// 21:00Z, at most DAILY_PASS_AT_NORMAL sessions at `normal`. The issue's acceptance, in EARS:
//   WHEN a tick lands outside the window, or after the day's pass, dueForResearch SHALL return [].
//   WHEN the window opens, it SHALL return at most the daily cap.
// The production call passes no cap, so researchCapNow's default is the path; these specs drive
// it with an injected clock and run-list read, never the network.

const at = (iso: string) => Date.parse(iso);

const mode = (position: string, researchPerTick: number) =>
  ({
    position,
    until: null,
    caps: { inFlightCap: 3, researchPerTick, governorDispatches: 4, grindWidth: 200 },
    reason: `set to ${position}`,
  }) as WorkMode;

const ev = (id: string, daysUntil: number) => ({
  id,
  impact: "critical",
  daysUntil,
  reason: "interval-elapsed",
});
const EIGHT = Array.from({ length: 8 }, (_, i) => ev(`event-${i}`, i + 1));

/** Silence the stderr notices both functions write; return what they said. */
const quietly = <T>(fn: () => T): { value: T; said: string[] } => {
  const said: string[] = [];
  const original = console.error;
  console.error = (msg: string) => said.push(msg);
  try {
    return { value: fn(), said };
  } finally {
    console.error = original;
  }
};

/** The production chain, with the clock and the run-list answer injected. */
const dispatchAt = (iso: string, ranAlready: boolean, dial = mode("normal", 6)) =>
  quietly(() => {
    let reads = 0;
    const cap = researchCapNow(
      () => dial,
      6,
      () =>
        researchPass(at(iso), () => {
          reads += 1;
          return ranAlready;
        }),
    );
    return { out: dueForResearch(EIGHT, [], cap), reads };
  }).value;

describe("the daily research window", () => {
  it.each([
    ["the minute before it opens", "2026-12-19T20:59:59Z", null],
    ["the moment it opens", "2026-12-19T21:00:00Z", "2026-12-19T21:00:00.000Z"],
    [
      "after midnight, still the evening before's window",
      "2026-12-20T04:59:59Z",
      "2026-12-19T21:00:00.000Z",
    ],
    ["the moment it closes", "2026-12-20T05:00:00Z", null],
    ["midday", "2026-12-19T15:00:00Z", null],
  ])("%s", (_what, iso, start) => {
    const w = windowFor(at(iso));
    expect(w ? new Date(w.start).toISOString() : null).toBe(start);
  });
});

describe("dueForResearch under the daily pass (#9709 acceptance)", () => {
  it("returns [] for a tick outside the window, and never reads the run list for it", () => {
    const { out, reads } = dispatchAt("2026-12-19T14:00:00Z", false);
    expect(out).toEqual([]);
    expect(reads).toBe(0);
  });

  it("returns [] for a tick after the day's pass ran", () => {
    expect(dispatchAt("2026-12-19T22:30:00Z", true).out).toEqual([]);
  });

  it("returns at most the daily cap when the window opens, in priority order", () => {
    const { out } = dispatchAt("2026-12-19T21:05:00Z", false);
    expect(out).toHaveLength(DAILY_PASS_AT_NORMAL);
    expect(DAILY_PASS_AT_NORMAL).toBe(5);
    expect(out.map((e) => e.id)).toEqual(["event-0", "event-1", "event-2", "event-3", "event-4"]);
  });

  it("keeps the dial's own number at the other positions: halt 0, conserve 2, surge 12", () => {
    expect(dispatchAt("2026-12-19T21:05:00Z", false, mode("halt", 0)).out).toEqual([]);
    expect(dispatchAt("2026-12-19T21:05:00Z", false, mode("conserve", 2)).out).toHaveLength(2);
    expect(dailyPassCap(mode("surge", 12), 12)).toBe(12);
    expect(dailyPassCap(mode("normal", 6), 3)).toBe(3);
  });

  it("a zero ceiling says no stuck-due warnings, so closed ticks stay quiet", () => {
    const stuck = { ...ev("stuck", 2), dueDays: 9, dueSince: "2026-12-10" };
    const { value, said } = quietly(() => dueForResearch([stuck], [], 0));
    expect(value).toEqual([]);
    expect(said).toEqual([]);
  });

  it("fails closed, with a warning, when the run list cannot be read", () => {
    const pass = researchPass(at("2026-12-19T21:05:00Z"), () => {
      throw new Error("HTTP 502");
    });
    expect(pass.open).toBe(false);
    expect(pass.failed).toBe(true);
    expect(pass.reason).toContain("HTTP 502");
  });
});

describe("passRanSince — the pass's durable trace is a research leg in a dispatch run", () => {
  const job = (name: string, conclusion: string | null = null) => ({ name, conclusion });

  const restFrom = (runs: { id: number; jobs: ReturnType<typeof job>[] }[]) => {
    const paths: string[] = [];
    const rest = (path: string) => {
      paths.push(path);
      if (path.startsWith("actions/workflows/"))
        return { total_count: runs.length, workflow_runs: runs.map(({ id }) => ({ id })) };
      const id = Number(/actions\/runs\/(\d+)\/jobs/.exec(path)?.[1]);
      return { jobs: runs.find((r) => r.id === id)?.jobs ?? [] };
    };
    return { rest, paths };
  };

  it("finds a leg, reading oldest first and stopping at the first hit", () => {
    // REST lists newest first: 30 is the newest, 10 the oldest.
    const { rest, paths } = restFrom([
      { id: 30, jobs: [job("route", "success")] },
      {
        id: 20,
        jobs: [job("route", "success"), job("research due events (nvda-print, interval-elapsed)")],
      },
      { id: 10, jobs: [job("route", "success")] },
    ]);
    expect(passRanSince("2026-12-19T21:00:00Z", { rest })).toBe(true);
    expect(paths.filter((p) => p.includes("/jobs"))).toEqual([
      "actions/runs/10/jobs?per_page=100",
      "actions/runs/20/jobs?per_page=100",
    ]);
    expect(paths[0]).toContain("event=workflow_dispatch");
    expect(paths[0]).toContain(`created=${encodeURIComponent(">=2026-12-19T21:00:00Z")}`);
  });

  it("does not count a build-events job skipped for an empty due list", () => {
    const { rest } = restFrom([
      { id: 10, jobs: [job("route", "success"), job("research due events", "skipped")] },
    ]);
    expect(passRanSince("2026-12-19T21:00:00Z", { rest })).toBe(false);
  });

  it("counts a leg still queued or in progress", () => {
    expect(hasResearchLeg([job("research due events (fomc, never-assessed)", null)])).toBe(true);
    expect(hasResearchLeg([job("research due events (fomc, never-assessed)", "failure")])).toBe(
      true,
    );
    expect(hasResearchLeg(undefined)).toBe(false);
  });

  it("refuses a partial read rather than miss the pass", () => {
    const rest = () => ({ total_count: 101, workflow_runs: [] });
    expect(() => passRanSince("2026-12-19T21:00:00Z", { rest })).toThrow(/refusing a partial read/);
  });
});
