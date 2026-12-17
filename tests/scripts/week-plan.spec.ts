import { describe, expect, it } from "@rstest/core";
import {
  buildWeekPlan,
  newsletterHeadline,
  type RankRow,
  suggestionOf,
  weekStart,
} from "../../scripts/week-plan.mjs";

// The proposal behind /app/week (#8677; Eric, 2026-12-15). Load-bearing: one quota week starts at
// the weekly reset; the cards are rank.mjs's own order, never a second rank; Claude suggests First
// only for a ready fix-first item, and an item not yet ready is suggested for later, which writes
// nothing unless Eric taps it.

const ANCHOR = "2026-11-03T05:00:00Z";
const row = (number: number, over: Record<string, unknown> = {}) =>
  ({
    number,
    title: `Build ${number}`,
    cls: "P2",
    why: "standard",
    hand: false,
    kind: "Improvement",
    ready: true,
    readyHours: 50,
    splitFirst: false,
    remainder: false,
    ...over,
  }) as RankRow;

describe("week-plan: the week", () => {
  it("is the next reset on or after now, Tuesday 05:00Z", () => {
    expect(weekStart(Date.parse("2026-12-15T02:00:00Z"), ANCHOR).toISOString()).toBe(
      "2026-12-15T05:00:00.000Z",
    );
    expect(weekStart(Date.parse("2026-12-15T06:00:00Z"), ANCHOR).toISOString()).toBe(
      "2026-12-22T05:00:00.000Z",
    );
  });
  it("reads the newsletter's opening bold sentence", () => {
    expect(
      newsletterHeadline("2026-W50.md", "# Weekly\n\n**A surge week:\n337 PRs.** More"),
    ).toEqual({
      edition: "2026-W50",
      headline: "A surge week: 337 PRs.",
    });
    expect(newsletterHeadline("2026-W50.md", "no bold")).toBeNull();
  });
});

describe("week-plan: the cards", () => {
  it("suggests First only for a ready fix-first item", () => {
    expect(suggestionOf(row(1, { cls: "P0" }))).toBe("first");
    expect(suggestionOf(row(2, { cls: "P0", ready: false }))).toBe("later");
    expect(suggestionOf(row(3))).toBe("week");
  });
  it("takes ready cards in rank order, then a few not yet ready, skipping split-first ones", () => {
    const rows = [
      row(10, { ready: false, readyHours: null }),
      row(11, { ready: false, readyHours: null, splitFirst: true }),
      row(12, { cls: "P0" }),
      row(13),
    ];
    const open = [
      {
        number: 20,
        title: "A call",
        labels: [{ name: "needs-eric" }],
        created_at: "2026-12-01T00:00:00Z",
      },
      {
        number: 21,
        title: "A held PR",
        labels: [{ name: "needs-eric" }],
        created_at: "2026-11-01T00:00:00Z",
        pull_request: true,
      },
    ];
    const plan = buildWeekPlan({
      rows,
      open,
      newsletter: null,
      nowMs: Date.parse("2026-12-15T02:00:00Z"),
      anchorIso: ANCHOR,
    });
    expect(plan.week).toBe("2026-12-15");
    expect(plan.items.map((i) => [i.number, i.suggestion])).toEqual([
      [12, "first"],
      [13, "week"],
      [10, "later"],
    ]);
    expect(plan.calls).toEqual([{ number: 20, title: "A call", days: 14 }]);
    expect(plan.queue).toEqual({ total: 4, ready: 2 });
  });
});
