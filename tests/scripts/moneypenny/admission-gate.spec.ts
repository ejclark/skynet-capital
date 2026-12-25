import {
  admitBuild,
  gateAdmission,
  isDuplicateQueueNote,
  nextAdmissible,
  QUEUE_MARKER,
  queueNote,
  readInFlight,
  recheckPullable,
  surfaceOf,
} from "../../../scripts/moneypenny/admission.mjs";
import { claimFeedback } from "../../../scripts/moneypenny/index.mjs";
import { capsule, issue, mode } from "../../support/admission-fixtures.js";

// THE ADMISSION GATE (#3960 criteria 1, 2, 7). Between "ready" and "a build session starts":
// halt refuses everything, conserve refuses all but fast-track, the in-flight cap refuses all but
// fast-track (and a second fast-track card while one is in flight, #6871), and the same-surface
// fence refuses everything — fast-track included. Pure specs,
// then the impure `gateAdmission` with every read injected (no `gh`, no network). The started-plan
// cap lives in admission-plan-cap.spec.ts and the retry sweep in admission-sweep.spec.ts.

describe("surfaceOf — the capsule's Surface cell", () => {
  it("reads and normalises the cell (lowercase, trimmed, markdown stripped)", () => {
    expect(surfaceOf(capsule("  The `/app/accounts` **Rail**  "))).toBe("the /app/accounts rail");
  });

  it("reduces a markdown link to its text", () => {
    expect(surfaceOf(capsule("[Research lens](https://x.test/y)"))).toBe("research lens");
  });

  it.each([
    ["no spaces", "|**Surface**|Trade form|", "trade form"],
    ["wide spaces", "|   **Surface**   |   Trade   form   |", "trade form"],
    ["no bold", "| Surface | Trade form |", "trade form"],
    ["no closing pipe", "| **Surface** | Trade form", "trade form"],
  ])("tolerates odd spacing — %s", (_, row, want) => {
    expect(surfaceOf(`| | |\n|---|---|\n${row}\n`)).toBe(want);
  });

  it.each([
    ["one line", "`app/src/live/x.ts:264`", "app/src/live/x.ts"],
    ["a range", "`src/a.ts:26-31`", "src/a.ts"],
    ["line and column", "`scripts/ship.sh:12:3`", "scripts/ship.sh"],
    ["two files", "`src/a.ts:26` · `src/b.mjs:9`", "src/a.ts · src/b.mjs"],
  ])("drops a file's line number — %s", (_, cell, want) => {
    expect(surfaceOf(capsule(cell))).toBe(want);
  });

  it("keeps a number that is not a line in a file", () => {
    expect(surfaceOf(capsule("preview on localhost:3000"))).toBe("preview on localhost:3000");
    expect(surfaceOf(capsule("the 16:9 frame"))).toBe("the 16:9 frame");
  });

  it("is null with no table, no Surface row, or an empty/placeholder cell", () => {
    expect(surfaceOf("just prose")).toBeNull();
    expect(surfaceOf(undefined)).toBeNull();
    expect(surfaceOf("| **Status** | ready |\n| **Size** | ~1 PR |")).toBeNull();
    expect(surfaceOf(capsule(""))).toBeNull();
    expect(surfaceOf(capsule("—"))).toBeNull();
    expect(surfaceOf(capsule("n/a"))).toBeNull();
  });

  it("does not mistake prose mentioning 'surface' for the row", () => {
    expect(surfaceOf("The surface | is shiny")).toBeNull();
  });
});

describe("admitBuild — the pure gate", () => {
  const me = issue(10, "trade form");
  const urgent = issue(10, "trade form", ["fast-track"]);

  it("admits under normal with room and no shared surface", () => {
    expect(
      admitBuild({ issue: me, inFlight: [issue(1, "research lens")], mode: mode("normal") }),
    ).toEqual({ admit: true, reason: "admitted" });
  });

  it("halt refuses — even fast-track", () => {
    expect(admitBuild({ issue: me, inFlight: [], mode: mode("halt", 0) })).toEqual({
      admit: false,
      reason: "work-mode is halt",
    });
    expect(admitBuild({ issue: urgent, inFlight: [], mode: mode("halt", 0) }).admit).toBe(false);
  });

  it("conserve refuses without fast-track, admits with it", () => {
    expect(admitBuild({ issue: me, inFlight: [], mode: mode("conserve", 1) })).toEqual({
      admit: false,
      reason: "queued: conserve mode",
    });
    expect(admitBuild({ issue: urgent, inFlight: [], mode: mode("conserve", 1) })).toEqual({
      admit: true,
      reason: "admitted (fast-track, conserve)",
    });
  });

  it("refuses at the in-flight cap, naming the count", () => {
    const busy = [issue(1, "a"), issue(2, "b"), issue(3, "c")];
    expect(admitBuild({ issue: me, inFlight: busy, mode: mode("normal") })).toEqual({
      admit: false,
      reason: "queued: 3 of 3 in flight",
    });
  });

  it("does not count the issue itself as in flight", () => {
    const busy = [issue(1, "a"), issue(2, "b"), issue(10, "trade form")];
    expect(admitBuild({ issue: me, inFlight: busy, mode: mode("normal") }).admit).toBe(true);
  });

  it("fast-track skips the cap", () => {
    const busy = [issue(1, "a"), issue(2, "b"), issue(3, "c")];
    expect(admitBuild({ issue: urgent, inFlight: busy, mode: mode("normal") }).admit).toBe(true);
  });

  // #6871 §12(b): while a fast-track build is in flight, a second fast-track card over the cap waits.
  it("refuses a second fast-track card over the cap while one is in flight, naming it", () => {
    const busy = [issue(1, "a"), issue(2, "b", ["fast-track"]), issue(3, "c")];
    expect(admitBuild({ issue: urgent, inFlight: busy, mode: mode("normal") })).toEqual({
      admit: false,
      reason: "queued: 3 of 3 in flight, and fast-track #2 is already building",
      queuedBehind: 2,
    });
  });

  it("admits a second fast-track card under the cap — no exception is needed there", () => {
    const busy = [issue(2, "b", ["fast-track"])];
    expect(admitBuild({ issue: urgent, inFlight: busy, mode: mode("normal") }).admit).toBe(true);
  });

  it("does not count the card itself as the fast-track already building", () => {
    const busy = [issue(1, "a"), issue(2, "b"), issue(3, "c"), urgent];
    expect(admitBuild({ issue: urgent, inFlight: busy, mode: mode("normal") }).admit).toBe(true);
  });

  it("under conserve, a fast-track card goes one over a seat a hand session holds, never two", () => {
    expect(
      admitBuild({ issue: urgent, inFlight: [issue(1, "a")], mode: mode("conserve", 1) }).admit,
    ).toBe(true);
    const held = [issue(1, "a", ["fast-track"])];
    expect(admitBuild({ issue: urgent, inFlight: held, mode: mode("conserve", 1) }).admit).toBe(
      false,
    );
  });

  it("the sweep picks a fast-track card over a full cap only while no fast-track builds", () => {
    const ready = [issue(20, "x", ["ready", "fast-track"])];
    const full = [issue(1, "a"), issue(2, "b"), issue(3, "c")];
    expect(nextAdmissible(ready, full, mode("normal"))?.number).toBe(20);
    const urgentBusy = [issue(1, "a"), issue(2, "b", ["fast-track"]), issue(3, "c")];
    expect(nextAdmissible(ready, urgentBusy, mode("normal"))).toBeNull();
  });

  it("surge's bigger cap lets a fourth build through", () => {
    const busy = [issue(1, "a"), issue(2, "b"), issue(3, "c")];
    expect(admitBuild({ issue: me, inFlight: busy, mode: mode("surge", 6) }).admit).toBe(true);
  });

  it("the surface fence refuses a second build on the same surface, naming the blocker", () => {
    expect(
      admitBuild({ issue: me, inFlight: [issue(7, "  Trade Form ")], mode: mode("normal") }),
    ).toEqual({
      admit: false,
      reason: "queued behind #7 (same surface: trade form)",
      queuedBehind: 7,
    });
  });

  it("fast-track does NOT bypass the surface fence", () => {
    const verdict = admitBuild({
      issue: urgent,
      inFlight: [issue(7, "trade form")],
      mode: mode("normal"),
    });
    expect(verdict.admit).toBe(false);
    expect(verdict.queuedBehind).toBe(7);
  });

  it("no Surface on either side never fences", () => {
    expect(
      admitBuild({ issue: issue(10, null), inFlight: [issue(7, null)], mode: mode("normal") })
        .admit,
    ).toBe(true);
  });
});

describe("nextAdmissible — the retry sweep's pick", () => {
  const dated = (n: number, createdAt: string, labels: string[] = [], surface = `s${n}`) => ({
    ...issue(n, surface, ["ready", ...labels]),
    createdAt,
  });

  it("picks the oldest admissible ready issue within one rank class", () => {
    const ready = [dated(5, "2026-09-29T00:00:00Z"), dated(4, "2026-09-28T00:00:00Z")];
    expect(nextAdmissible(ready, [], mode("normal"))?.number).toBe(4);
  });

  it("skips one fenced by an in-flight surface and takes the next", () => {
    const ready = [
      dated(4, "2026-09-28T00:00:00Z", [], "trade form"),
      dated(5, "2026-09-29T00:00:00Z"),
    ];
    expect(nextAdmissible(ready, [issue(1, "trade form")], mode("normal"))?.number).toBe(5);
  });

  it("skips parked and already-in-progress issues", () => {
    const ready = [
      dated(3, "2026-09-27T00:00:00Z", ["needs-eric"]),
      dated(4, "2026-09-28T00:00:00Z", ["in-progress"]),
      dated(5, "2026-09-29T00:00:00Z"),
    ];
    expect(nextAdmissible(ready, [], mode("normal"))?.number).toBe(5);
  });

  it("puts fast-track first, and under conserve only fast-track is admissible", () => {
    const ready = [
      dated(4, "2026-09-28T00:00:00Z"),
      dated(9, "2026-09-30T00:00:00Z", ["fast-track"]),
    ];
    expect(nextAdmissible(ready, [], mode("normal"))?.number).toBe(9);
    expect(nextAdmissible(ready.slice(0, 1), [], mode("conserve", 1))).toBeNull();
  });

  // The sweep's first live tick (2026-09-30) took #784, a P3 idea, because it was the oldest.
  it("follows npm run rank: a bug before older P2 work, a P3 idea last, a hand P-label wins", () => {
    const ready = [
      dated(784, "2026-08-20T00:00:00Z", ["idea"]),
      dated(900, "2026-09-01T00:00:00Z"),
      dated(950, "2026-09-29T00:00:00Z", ["bug"]),
    ];
    expect(nextAdmissible(ready, [], mode("normal"))?.number).toBe(950);
    expect(nextAdmissible(ready.slice(0, 2), [], mode("normal"))?.number).toBe(900);
    // Eric's P1 on the idea lifts it over the derived P2 — his label always wins.
    const hand = [
      dated(784, "2026-08-20T00:00:00Z", ["idea", "P1"]),
      dated(900, "2026-08-01T00:00:00Z"),
    ];
    expect(nextAdmissible(hand, [], mode("normal"))?.number).toBe(784);
  });

  it("is null at the cap, under halt, or with nothing ready", () => {
    const busy = [issue(1, "a"), issue(2, "b"), issue(3, "c")];
    expect(nextAdmissible([dated(4, "2026-09-28T00:00:00Z")], busy, mode("normal"))).toBeNull();
    expect(nextAdmissible([dated(4, "2026-09-28T00:00:00Z")], [], mode("halt", 0))).toBeNull();
    expect(nextAdmissible([], [], mode("normal"))).toBeNull();
  });
});

describe("the queue note and its dedupe", () => {
  it("carries the marker, the reason, and the lane footer", () => {
    const body = queueNote("queued: 3 of 3 in flight");
    expect(body).toContain(QUEUE_MARKER);
    expect(body).toContain("queued: 3 of 3 in flight");
    expect(body).toContain("Generated by [Claude Code]");
  });

  it("is a duplicate only when this lane's NEWEST note says the same thing", () => {
    const a = { body: queueNote("queued: conserve mode") };
    const b = { body: queueNote("queued: 3 of 3 in flight") };
    const human = { body: "any news?" };
    expect(isDuplicateQueueNote([a, human], "queued: conserve mode")).toBe(true);
    expect(isDuplicateQueueNote([a, b], "queued: conserve mode")).toBe(false);
    expect(isDuplicateQueueNote([human], "queued: conserve mode")).toBe(false);
    expect(isDuplicateQueueNote([], "queued: conserve mode")).toBe(false);
  });
});

describe("readInFlight — the REST read", () => {
  it("asks for open in-progress issues and drops pull requests", () => {
    const seen: string[][] = [];
    const rows = readInFlight((_cmd, args) => {
      seen.push(args);
      return JSON.stringify([
        { number: 1, body: capsule("a"), labels: [{ name: "in-progress" }] },
        { number: 2, body: "", labels: [], pull_request: {} },
      ]);
    });
    expect(seen[0]?.join(" ")).toContain("issues?state=open&labels=in-progress");
    expect(rows.map((r) => r.number)).toEqual([1]);
  });

  it("throws on a non-list answer rather than reading it as 'nothing in flight'", () => {
    expect(() => readInFlight(() => '{"message":"Bad credentials"}')).toThrow();
  });
});

describe("gateAdmission — the impure call, reads injected", () => {
  const me = issue(10, "trade form");
  const setup = (over: Record<string, unknown> = {}) => {
    const posted: [number, string][] = [];
    const lines: string[] = [];
    const deps = {
      readMode: () => ({ ...mode("normal"), until: null, reason: "set to normal" }),
      readInFlight: () => [] as ReturnType<typeof issue>[],
      comments: () => [] as Array<{ body?: string }>,
      comment: (n: number, body: string) => posted.push([n, body]),
      log: (l: string) => lines.push(l),
      ...over,
    };
    return { deps, posted, lines };
  };

  it("admits and posts nothing when there is room", () => {
    const { deps, posted, lines } = setup();
    expect(gateAdmission(me, deps).admit).toBe(true);
    expect(posted).toEqual([]);
    expect(lines).toContain("::notice::work-mode=normal");
  });

  it("refuses at the cap and posts ONE queue note", () => {
    const { deps, posted } = setup({
      readInFlight: () => [issue(1, "a"), issue(2, "b"), issue(3, "c")],
    });
    expect(gateAdmission(me, deps)).toEqual({ admit: false, reason: "queued: 3 of 3 in flight" });
    expect(posted).toHaveLength(1);
    expect(posted[0]?.[0]).toBe(10);
    expect(posted[0]?.[1]).toContain("queued: 3 of 3 in flight");
  });

  it("does not repeat a note the newest lane comment already carries", () => {
    const { deps, posted, lines } = setup({
      readMode: () => ({ ...mode("conserve", 1), until: "2026-10-02", reason: "x" }),
      comments: () => [{ body: queueNote("queued: conserve mode") }],
    });
    expect(gateAdmission(me, deps).admit).toBe(false);
    expect(posted).toEqual([]);
    expect(lines.some((l) => l.includes("not repeating"))).toBe(true);
  });

  it("fails closed, with no note, when the in-flight list cannot be read", () => {
    const { deps, posted } = setup({
      readInFlight: () => {
        throw new Error("HTTP 502");
      },
    });
    expect(gateAdmission(me, deps)).toEqual({
      admit: false,
      reason: "queued: the in-flight list could not be read",
    });
    expect(posted).toEqual([]);
  });

  it("prints the dial's warning when it read one", () => {
    const { deps, lines } = setup({
      readMode: () => ({ ...mode("conserve", 1), until: null, reason: "x", warning: "no dial" }),
    });
    gateAdmission(me, deps);
    expect(lines).toContain("::warning::no dial");
  });

  it("still returns the refusal when posting the note fails", () => {
    const { deps, lines } = setup({
      readMode: () => ({ ...mode("halt", 0), until: null, reason: "x" }),
      comment: () => {
        throw new Error("403");
      },
    });
    expect(gateAdmission(me, deps)).toEqual({ admit: false, reason: "work-mode is halt" });
    expect(lines.some((l) => l.startsWith("::warning::could not post"))).toBe(true);
  });
});

// #5266 — a `ready` label event carries the issue as it stood when the label landed. #5262 and
// #5317 were filed `ready` and linked to their blocker a second later, so the payload said 0
// blockers and the lane claimed both. The claim now asks the pull rule again on a fresh read.
describe("recheckPullable — the fresh re-read before a claim (#5266)", () => {
  const payloadRow = {
    number: 5262,
    state: "open",
    labels: [{ name: "feedback" }, { name: "ready" }],
    issue_dependencies_summary: { blocked_by: 0 },
  };
  const blockedRow = { ...payloadRow, issue_dependencies_summary: { blocked_by: 1 } };

  it("refuses with the blocker reason when the fresh row has an open blocker", () => {
    expect(recheckPullable(payloadRow, () => blockedRow)).toBe(
      "#5262 is blocked by 1 open issue — it starts when they close",
    );
  });

  it("passes when the fresh row agrees with the payload", () => {
    expect(
      recheckPullable(
        payloadRow,
        () => payloadRow,
        () => new Map(),
      ),
    ).toBeNull();
  });

  it("fails closed when the issue cannot be re-read", () => {
    const reason = recheckPullable(payloadRow, () => {
      throw new Error("HTTP 502");
    });
    expect(reason).toBe("queued: #5262 could not be re-read — HTTP 502");
  });

  it("makes claimFeedback refuse a blocked issue whatever the event payload said", () => {
    const reads: string[] = [];
    const result = claimFeedback(
      { payload: { action: "labeled", label: { name: "ready" }, issue: payloadRow } },
      0,
      "abc",
      {
        readIssue: () => blockedRow,
        readMode: () => {
          reads.push("mode");
          return { ...mode("normal"), until: null, reason: "x" };
        },
      },
    );
    expect(result).toEqual({
      claimed: false,
      reason: "#5262 is blocked by 1 open issue — it starts when they close",
    });
    expect(reads).toEqual([]); // refused before the admission gate or the lease
  });
});
