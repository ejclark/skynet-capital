import { describe, expect, it } from "@rstest/core";
import {
  mainEpisodes,
  parseCommitLog,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/agent-meter/failure-to-fix.mjs";
import { at, capsule, commit, log, MIN, run, window } from "../support/failure-to-fix-fixtures.js";

describe("main CI: one red streak is one failure", () => {
  const closes = parseCommitLog(
    log(commit("fix(deploy): boot the bots (#900)", "Closes #50", "2026-10-10T12:30:00Z")),
  );
  const none = parseCommitLog("");

  it("reads failure, filing, fix and the first green run across one streak", () => {
    const [ep, ...rest] = mainEpisodes(
      [
        run(1, "2026-10-10T09:00:00Z", "success"),
        run(2, "2026-10-10T10:00:00Z", "failure", "2026-10-10T10:20:00Z"),
        run(3, "2026-10-10T11:00:00Z", "failure", "2026-10-10T11:20:00Z"),
        run(4, "2026-10-10T12:31:00Z", "success", "2026-10-10T13:00:00Z"),
        run(5, "2026-10-10T14:00:00Z", "success"),
      ],
      [capsule(50, "2026-10-10T10:25:00Z", 2, "2026-10-10T12:30:05Z")],
      closes,
      window,
    );
    expect(rest).toEqual([]);
    expect(ep).toMatchObject({
      id: "run 2",
      name: "release · deploy bots › smoke",
      runs: 2,
      capsule: 50,
      fix: 900,
      lagMs: 5 * MIN,
      filedToFixMs: 125 * MIN,
      toVerifiedMs: 160 * MIN,
    });
  });

  it("orders by when the run was created, so an older commit finishing late cannot end a streak", () => {
    const eps = mainEpisodes(
      [
        run(10, "2026-10-10T10:00:00Z", "failure", "2026-10-10T10:20:00Z"),
        run(9, "2026-10-10T09:00:00Z", "success", "2026-10-10T10:30:00Z"),
        run(11, "2026-10-10T11:00:00Z", "success", "2026-10-10T11:20:00Z"),
      ],
      [],
      none,
      window,
    );
    expect(eps).toHaveLength(1);
    expect(eps[0].toVerifiedMs).toBe(60 * MIN);
  });

  it("reads unknown, never zero, for a streak nobody filed", () => {
    const [ep] = mainEpisodes(
      [
        run(2, "2026-10-10T10:00:00Z", "success"),
        run(3, "2026-10-10T11:00:00Z", "failure", "2026-10-10T11:10:00Z"),
        run(4, "2026-10-10T12:00:00Z", "success", "2026-10-10T12:10:00Z"),
      ],
      [],
      none,
      window,
    );
    expect(ep.capsule).toBeNull();
    expect(ep.lagMs).toBeNull();
    expect(ep.filedToFixMs).toBeNull();
    expect(ep.toVerifiedMs).toBe(60 * MIN);
  });

  it("still times the capsule's fix when the streak went green first, and says it did", () => {
    const [ep] = mainEpisodes(
      [
        run(2, "2026-10-10T08:00:00Z", "success"),
        run(3, "2026-10-10T09:00:00Z", "failure", "2026-10-10T09:10:00Z"),
        run(4, "2026-10-10T10:00:00Z", "success", "2026-10-10T10:10:00Z"),
      ],
      [capsule(50, "2026-10-10T09:15:00Z", 3)],
      closes,
      window,
    );
    expect(ep).toMatchObject({ capsule: 50, fix: 900, greenBeforeFix: true });
    expect(ep.filedToFixMs).toBe(195 * MIN);
    expect(ep.toVerifiedMs).toBe(60 * MIN);
  });

  it("reads a streak as red on a timeout, which the repair lane never files", () => {
    const [ep] = mainEpisodes(
      [
        run(2, "2026-10-10T08:00:00Z", "success"),
        run(3, "2026-10-10T09:00:00Z", "timed_out", "2026-10-10T09:10:00Z"),
        run(4, "2026-10-10T10:00:00Z", "success", "2026-10-10T10:10:00Z"),
      ],
      [],
      none,
      window,
    );
    expect(ep.toVerifiedMs).toBe(60 * MIN);
    expect(ep.lagMs).toBeNull();
  });

  it("does not read a later run's capsule about another fault as this streak's filing", () => {
    // The bots outage: #5955 open since 10-22, and run 41121443220 late in the streak filed #6406
    // about an unread job list. Read as the filing, that was a 5.7-day detection lag.
    const [ep] = mainEpisodes(
      [
        run(2, "2026-10-25T01:00:00Z", "success"),
        run(3, "2026-10-25T02:00:00Z", "failure", "2026-10-25T02:23:00Z"),
        run(4, "2026-10-30T20:00:00Z", "failure", "2026-10-30T20:20:00Z"),
        run(5, "2026-11-01T05:00:00Z", "success", "2026-11-01T05:22:00Z"),
      ],
      [
        capsule(5955, "2026-10-22T17:31:00Z", 1, "2026-11-01T09:10:00Z"),
        capsule(
          6406,
          "2026-10-30T20:21:00Z",
          4,
          "2026-10-30T20:39:00Z",
          "[ci] Pipeline — (the failed job could not be read)",
        ),
      ],
      none,
      { sinceMs: window.sinceMs, untilMs: at("2026-11-02T00:00:00Z") },
    );
    expect(ep).toMatchObject({ capsule: 5955, recurrence: true, lagMs: null });
  });

  it("falls back to any run the capsule names when the failing job could not be read", () => {
    const [ep] = mainEpisodes(
      [
        run(2, "2026-10-10T08:00:00Z", "success"),
        { ...run(3, "2026-10-10T09:00:00Z", "failure", "2026-10-10T09:10:00Z"), failedJobs: null },
        { ...run(4, "2026-10-10T10:00:00Z", "failure", "2026-10-10T10:10:00Z"), failedJobs: null },
      ],
      [capsule(50, "2026-10-10T10:15:00Z", 4)],
      none,
      window,
    );
    expect(ep).toMatchObject({ capsule: 50, name: "unknown (job not read)", lagMs: 65 * MIN });
  });

  it("treats a streak under a capsule already open as a recurrence with no new filing time", () => {
    const [ep] = mainEpisodes(
      [
        run(2, "2026-10-10T08:00:00Z", "success"),
        run(3, "2026-10-10T09:00:00Z", "failure", "2026-10-10T09:10:00Z"),
        run(4, "2026-10-10T13:00:00Z", "success", "2026-10-10T13:10:00Z"),
      ],
      [capsule(50, "2026-10-09T09:15:00Z", 1, "2026-10-10T12:30:05Z")],
      closes,
      window,
    );
    expect(ep).toMatchObject({ capsule: 50, recurrence: true, fix: 900, lagMs: null });
    expect(ep.filedToFixMs).toBeNull();
  });

  it("does not link a capsule for another job", () => {
    const [ep] = mainEpisodes(
      [
        run(2, "2026-10-10T08:00:00Z", "success"),
        run(3, "2026-10-10T09:00:00Z", "failure", "2026-10-10T09:10:00Z"),
      ],
      [capsule(50, "2026-10-10T09:15:00Z", 1, null, "[ci] Pipeline — verify")],
      none,
      window,
    );
    expect(ep.capsule).toBeNull();
  });

  it("leaves verified unknown while main is still red", () => {
    const [ep] = mainEpisodes(
      [
        run(2, "2026-10-10T08:00:00Z", "success"),
        run(3, "2026-10-10T09:00:00Z", "failure", "2026-10-10T09:10:00Z"),
      ],
      [],
      none,
      window,
    );
    expect(ep.toVerifiedMs).toBeNull();
    expect(ep.stillRed).toBe(true);
    // Unknown to the stage, but it has been red since 09:10 at least, which the ledger keeps (#6691).
    expect(ep.toVerifiedFloorMs).toBe(window.untilMs - at("2026-10-10T09:10:00Z"));
  });

  it("does not time a streak whose first failure came before the window opened", () => {
    const [ep] = mainEpisodes(
      [
        run(3, "2026-10-10T09:00:00Z", "failure", "2026-10-10T09:10:00Z"),
        run(4, "2026-10-10T10:00:00Z", "success", "2026-10-10T10:10:00Z"),
      ],
      [],
      none,
      window,
    );
    expect(ep.startedBeforeWindow).toBe(true);
    expect(ep.toVerifiedMs).toBeNull();
    expect(ep.toVerifiedFloorMs).toBe(60 * MIN);
  });

  it("floors a streak begun before the window at the window's opening, not its first run's end", () => {
    const [ep] = mainEpisodes(
      [
        run(2, "2026-09-30T23:00:00Z", "success"),
        run(3, "2026-09-30T23:30:00Z", "failure", "2026-09-30T23:40:00Z"),
        run(4, "2026-10-01T01:00:00Z", "failure", "2026-10-01T01:10:00Z"),
        run(5, "2026-10-01T02:00:00Z", "success", "2026-10-01T02:10:00Z"),
      ],
      [],
      none,
      window,
    );
    expect(ep.startedBeforeWindow).toBe(true);
    expect(ep.toVerifiedFloorMs).toBe(130 * MIN);
  });

  it("gives a timed streak no floor: its span is the reading", () => {
    const [ep] = mainEpisodes(
      [
        run(2, "2026-10-10T08:00:00Z", "success"),
        run(3, "2026-10-10T09:00:00Z", "failure", "2026-10-10T09:10:00Z"),
        run(4, "2026-10-10T10:00:00Z", "success", "2026-10-10T10:10:00Z"),
      ],
      [],
      none,
      window,
    );
    expect(ep.toVerifiedMs).toBe(60 * MIN);
    expect(ep.toVerifiedFloorMs).toBeNull();
  });

  it("skips cancelled runs, which say nothing about main", () => {
    const eps = mainEpisodes(
      [
        run(1, "2026-10-10T08:00:00Z", "success"),
        run(2, "2026-10-10T09:00:00Z", "failure"),
        run(3, "2026-10-10T10:00:00Z", "cancelled"),
        run(4, "2026-10-10T11:00:00Z", "failure"),
      ],
      [],
      none,
      window,
    );
    expect(eps).toHaveLength(1);
    expect(eps[0].runs).toBe(2);
  });
});
