import { describe, expect, it } from "@rstest/core";
import {
  dialAlarm,
  dialState,
  failStreak,
  isFailed,
  quoted,
  signature,
  sortFailures,
  streakAlarm,
  writtenEnd,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/digest/alarms.mjs";

// The cautions a hand-written digest opened with, as rules: a dial past its written end, a workflow
// that keeps failing, and a failure whose text changed.

const NOW = Date.parse("2026-12-24T13:00:00Z");
const HALT = "`work-mode:halt` until 2026-12-22T05:00Z\n\nEric's call: protect the quota.";
const gate = (position: string) => ({ position, until: null });

describe("the dial past its written end", () => {
  it("reads the end time beside the position, the newest comment first", () => {
    const old = { body: "`work-mode:halt` until 2026-11-01" };
    expect(writtenEnd("halt", [old, { body: HALT }])).toBe(Date.parse("2026-12-22T05:00Z"));
  });

  it("ends a bare date when its UTC day does, and ignores another position's date", () => {
    expect(writtenEnd("halt", [{ body: "halt until 2026-12-22" }])).toBe(
      Date.parse("2026-12-23T00:00Z"),
    );
    expect(writtenEnd("halt", [{ body: "surge until 2026-12-22" }])).toBeNull();
  });

  it("says how late the 12-20 halt was on 12-24, and names what it holds up", () => {
    const dial = dialState({ gate: gate("halt"), comments: [{ body: HALT }], nowMs: NOW });
    expect(dial.overdueHours).toBe(56);
    const text = dialAlarm(dial, { issue: 4153, byDial: [{ name: "Discovery" }], research: 80 });
    expect(text).toContain("**The dial still reads halt, 56 hours past the end written for it.**");
    expect(text).toContain("80 research events due");
    expect(text).toContain("turns Discovery red");
  });

  it("is silent before the end, at normal, and when no end was written", () => {
    const early = Date.parse("2026-12-21T00:00Z");
    for (const [position, comments, nowMs] of [
      ["halt", [{ body: HALT }], early],
      ["normal", [{ body: HALT }], NOW],
      ["halt", [], NOW],
    ] as const) {
      const dial = dialState({ gate: gate(position), comments, nowMs });
      expect(dialAlarm(dial, { issue: 4153 })).toBeNull();
    }
  });
});

const run = (conclusion: string, text: string | null = null, id = 1) => ({
  id,
  at: "2026-12-23T21:45:00Z",
  conclusion,
  text,
});
const flow = (streak: number, newest: string | null, previous: string | null) => ({
  name: "Edition",
  streak,
  open: false,
  newest: run("failure", newest, 2),
  previous: run("failure", previous, 1),
});

describe("workflows failing on main", () => {
  it("counts the newest runs without a success; a skipped run decides nothing", () => {
    const of = (...c: string[]) => c.map((conclusion) => ({ conclusion }));
    expect(failStreak(of("failure", "skipped", "cancelled", "success", "failure"))).toBe(2);
    expect(failStreak(of("success", "failure"))).toBe(0);
    expect(failStreak(of("failure", "timed_out"))).toBe(2);
  });

  it("ignores a run its own queue replaced, and counts one that hung until it was stopped", () => {
    const cancelled = (mins: number) => ({
      conclusion: "cancelled",
      run_started_at: "2026-12-22T21:45:00Z",
      updated_at: new Date(Date.parse("2026-12-22T21:45:00Z") + mins * 60_000).toISOString(),
    });
    expect(isFailed(cancelled(0))).toBe(false);
    expect(isFailed(cancelled(20))).toBe(true);
    expect(failStreak([cancelled(0), cancelled(20), { conclusion: "success" }])).toBe(1);
  });

  it("reads two days of one fault as the same, numbers and ids aside", () => {
    expect(signature("XLK: no close on 2026-12-22")).toBe(signature("XLK: no close on 2026-12-21"));
    expect(signature("HTTP 429")).not.toBe(signature("no close on 2026-12-22"));
  });

  it("cautions at three in a row, counts a one-off, and says when the fault changed", () => {
    const { alarms, counted } = sortFailures([
      flow(3, "no close on 2026-12-22", "Yahoo answered HTTP 429"),
      { ...flow(1, "ENOENT", null), previous: undefined },
    ]);
    expect(alarms).toHaveLength(1);
    expect(counted).toHaveLength(1);
    expect(streakAlarm(alarms[0])).toContain("The two failed differently");
    const same = sortFailures([flow(4, "HTTP 429", "HTTP 429")]).alarms[0];
    expect(streakAlarm(same)).not.toContain("failed differently");
  });

  it("does not claim a change when one of the two logs could not be read", () => {
    const [w] = sortFailures([flow(3, "no close", null)]).alarms;
    expect(w.changed).toBe(false);
    expect(streakAlarm(w)).toContain("no reason found in its log");
  });

  it("files a run the halt turned red under the dial, not as a fault of its own", () => {
    const sorted = sortFailures([
      flow(5, "refused: work-mode is halt", "refused: work-mode is halt"),
    ]);
    expect(sorted.byDial).toHaveLength(1);
    expect(sorted.alarms).toHaveLength(0);
  });

  it("quotes a log line as code, so it can neither format nor notify", () => {
    expect(quoted("a `b` @someone **x**")).toBe("`a 'b' @someone **x**`");
  });
});
