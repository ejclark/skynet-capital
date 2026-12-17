import { describe, expect, it } from "@rstest/core";
import {
  labelChange,
  quietChoices,
  suggestedPicks,
  tally,
  type WeekPlan,
} from "../../src/live/week-plan";

// The lock-in step's preview (#8677): it must say exactly what the server will change, so a card
// left on Claude's pick shows no change, and the counts follow his picks.

const plan = {
  week: "2026-12-15",
  startsAt: "2026-12-15T05:00:00.000Z",
  endsAt: "2026-12-22T05:00:00.000Z",
  items: [
    {
      number: 1,
      title: "a",
      kind: "Bug",
      cls: "P0",
      ready: true,
      readyDays: 1,
      why: "",
      suggestion: "first",
      reason: "",
    },
    {
      number: 2,
      title: "b",
      kind: "Bug",
      cls: "P1",
      ready: true,
      readyDays: 1,
      why: "",
      suggestion: "week",
      reason: "",
    },
    {
      number: 3,
      title: "c",
      kind: "Bug",
      cls: "P1",
      ready: false,
      readyDays: null,
      why: "",
      suggestion: "later",
      reason: "",
    },
  ],
} as unknown as WeekPlan;

describe("week plan preview", () => {
  it("shows no change while every card keeps Claude's pick", () => {
    expect(tally(plan, suggestedPicks(plan))).toMatchObject({
      first: 1,
      week: 1,
      later: 1,
      changed: [],
    });
  });
  it("names each change the lock-in will make", () => {
    const t = tally(plan, { ...suggestedPicks(plan), "2": "later", "3": "first" });
    expect(t.changed.map((c) => [c.item.number, c.change])).toEqual([
      [2, "P3, later"],
      [3, "P1 and ready it"],
    ]);
    expect(labelChange(plan.items[2] as never, "week")).toBe("ready it");
  });
  it("offers anytime, the week's Friday, or the next plan", () => {
    expect(quietChoices(plan).map((q) => q.date)).toEqual([null, "2026-12-18", "2026-12-22"]);
  });
});
