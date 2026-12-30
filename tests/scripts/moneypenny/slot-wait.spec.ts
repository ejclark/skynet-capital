import { audit } from "../../../scripts/moneypenny/audit.mjs";
import {
  isWaitingForSlot,
  legsSince,
  parseLeg,
  withoutSlotWaits,
} from "../../../scripts/moneypenny/slot-wait.mjs";

// The stall audit's one new question (#9709): is a quiet `[event-research]` receipt waiting its turn
// under the daily cap, or stuck? The first must never buy a repair session and the second always must.

const NOW = Date.parse("2026-12-29T23:51:00Z");
const at = (iso: string) => Date.parse(iso);
const leg = (id: string, iso: string, reason = "event-passed-unscored", done = true) => ({
  id,
  reason,
  at: at(iso),
  done,
});
const receipt = (over: Record<string, unknown> = {}) => ({
  id: "pce-2027-01-28",
  number: 9790,
  title: "[event-research] pce-2027-01-28",
  quietDays: 2,
  createdAt: "2026-12-27T22:00:52Z",
  ...over,
});
// What really ran on the two evenings #9790 waited: five close-outs a night.
const TWO_FULL_PASSES = [
  leg("boj-summary-2026-12-28", "2026-12-28T21:32:00Z"),
  leg("cpi-2027-01-13", "2026-12-28T21:32:00Z", "never-assessed"),
  leg("us-2y-note-2026-12-28", "2026-12-29T21:05:00Z"),
];
/** The audit's own answer, so these pin what reaches the repair bot and not just the helper. */
const flags = (receipts: ReturnType<typeof receipt>[], legs: ReturnType<typeof leg>[]) =>
  audit({
    unclaimedIssues: withoutSlotWaits(receipts, NOW, { readLegs: () => legs, log: String }),
  }).map((i) => [i.kind, i.issueNumber]);

describe("the stall audit under the daily research cap", () => {
  it("sends no repair for research that is only waiting for a slot (#9790)", () => {
    expect(flags([receipt()], TWO_FULL_PASSES)).toEqual([]);
  });

  it("still sends a repair when the event's own research ran and left no ledger", () => {
    const failed = leg("pce-2027-01-28", "2026-12-27T22:30:00Z", "never-assessed");
    expect(flags([receipt()], [...TWO_FULL_PASSES, failed])).toEqual([["flag-stall", 9790]]);
  });

  it("still sends a repair when a failing event is retried every night", () => {
    const tries = ["2026-12-27T22:30:00Z", "2026-12-28T21:32:00Z", "2026-12-29T21:05:00Z"];
    const legs = tries.map((t) => leg("pce-2027-01-28", t, "never-assessed"));
    expect(flags([receipt()], legs)).toEqual([["flag-stall", 9790]]);
  });

  it("still sends a repair when no research went out for anyone, so the lane is down", () => {
    expect(flags([receipt()], [])).toEqual([["flag-stall", 9790]]);
    expect(flags([receipt()], [leg("old", "2026-12-26T21:30:00Z")])).toEqual([
      ["flag-stall", 9790],
    ]);
  });

  it("still sends a repair when a pulse went out ahead of owed first coverage", () => {
    const pulse = leg("fomc-2027-01-27", "2026-12-29T21:05:00Z", "interval-elapsed");
    expect(flags([receipt()], [...TWO_FULL_PASSES, pulse])).toEqual([["flag-stall", 9790]]);
  });

  it("judges each receipt on its own: one waits, the other is repaired", () => {
    const stuck = receipt({ id: "adp-2027-01-06", number: 9773, title: "[event-research] adp" });
    const failed = leg("adp-2027-01-06", "2026-12-27T21:30:00Z", "never-assessed");
    expect(flags([receipt(), stuck], [...TWO_FULL_PASSES, failed])).toEqual([["flag-stall", 9773]]);
  });
});

describe("isWaitingForSlot — a receipt whose research has started", () => {
  it("leaves a leg that is still running alone", () => {
    const running = leg("pce-2027-01-28", "2026-12-27T21:05:00Z", "never-assessed", false);
    expect(isWaitingForSlot(receipt(), [running], NOW)).toBe(true);
  });

  it("gives tonight's finished leg time to land its PR", () => {
    const tonight = leg("pce-2027-01-28", "2026-12-29T21:05:00Z", "never-assessed");
    expect(isWaitingForSlot(receipt(), [tonight], NOW)).toBe(true);
  });
});

describe("withoutSlotWaits — the reads", () => {
  it("reads nothing when no receipt is about to be flagged", () => {
    const readLegs = () => {
      throw new Error("should not be called");
    };
    const lines: string[] = [];
    const quiet = [receipt({ quietDays: 1 }), receipt({ number: 9773 })];
    const opts = { readLegs, alreadyFlagged: [9773], log: (l: string) => lines.push(l) };
    expect(withoutSlotWaits(quiet, NOW, opts)).toEqual(quiet);
    expect(lines).toEqual([]);
  });

  it("holds the flag for the next push, with a warning, when the legs cannot be read", () => {
    const lines: string[] = [];
    const readLegs = () => {
      throw new Error("HTTP 502");
    };
    const left = withoutSlotWaits([receipt()], NOW, { readLegs, log: (l) => lines.push(l) });
    expect(left).toEqual([]);
    expect(lines[0]).toMatch(/^::warning::.*HTTP 502/);
  });
});

describe("legsSince", () => {
  it("reads the legs of dispatch runs inside a research window and skips the rest", () => {
    const calls: string[] = [];
    const rest = (path: string) => {
      calls.push(path);
      if (path.includes("/runs?"))
        return {
          total_count: 2,
          workflow_runs: [
            { id: 2, created_at: "2026-12-29T21:05:00Z" },
            { id: 1, created_at: "2026-12-29T17:00:00Z" },
          ],
        };
      return {
        jobs: [
          { name: "route", status: "completed", conclusion: "success" },
          { name: "research due events", status: "completed", conclusion: "skipped" },
          {
            name: "research due events (cpi-2027-01-13, interval-elapsed, vix-regime-change:-5.9pt, ne...",
            status: "in_progress",
            conclusion: null,
          },
        ],
      };
    };
    expect(legsSince(NOW, { rest })).toEqual([
      {
        id: "cpi-2027-01-13",
        reason: "interval-elapsed",
        at: at("2026-12-29T21:05:00Z"),
        done: false,
      },
    ]);
    expect(calls).toHaveLength(2);
  });

  it("refuses a partial run list", () => {
    const rest = () => ({ total_count: 101, workflow_runs: [] });
    expect(() => legsSince(NOW, { rest })).toThrow(/partial read/);
  });
});

describe("parseLeg", () => {
  it("reads the id and the reason, and nothing from another job", () => {
    expect(parseLeg("research due events (a-2027-01-01, never-assessed)")).toEqual({
      id: "a-2027-01-01",
      reason: "never-assessed",
    });
    expect(parseLeg("research due events")).toBeNull();
    expect(parseLeg("route")).toBeNull();
  });
});
