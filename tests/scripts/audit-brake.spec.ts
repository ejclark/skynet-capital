import { describe, expect, it } from "@rstest/core";
import {
  BRAKE_FIXES,
  brakedFiles,
  heldUntil,
  isHeldBack,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/audit-brake.mjs";
import {
  auditFixes,
  fileAll,
  lintAll,
  MAX_FAST_TRACK,
  main,
  planFilings,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/audit-file.mjs";
// @ts-expect-error plain .mjs script, no declarations
import { pickCandidates } from "../../scripts/flip-due.mjs";

// The brake on fixes of fixes. WHILE a file took 3 audit fixes in the last 7 days, a new audit defect
// in it SHALL be filed in one open issue that waits, with its evidence, instead of starting a build;
// a high-severity one SHALL still build now; and the wait SHALL end by itself within 7 days.

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-10T18:19:00Z");
const HOT = "app/src/live/moneypenny-script.ts";
const at = (iso: string, file = HOT) => ({ file, at: iso });
/** The three fixes the file took before the audit run of 2026-12-10. */
const THREE = [at("2026-12-07T16:53:00Z"), at("2026-12-09T00:09:00Z"), at("2026-12-09T21:16:00Z")];
const UNTIL = "2026-12-14";

type Finding = Record<string, unknown>;
type Item = { title: string; body: string; labels: string[]; findings: unknown[] };
const SAYS = [
  "The label branch returns the wrong verdict for a filing",
  "A leading contraction reads as a member's name",
  "The hedge guard swallows a plain yes",
  "Stop words are matched inside longer tickers",
  "Quoted text counts as the member's own words",
  "An empty reply is read as consent",
  "Plural nouns never reach the plural rule",
];
const defect = (i: number, over: Finding = {}): Finding => ({
  pr: 9200 + i,
  severity: "medium",
  file: HOT,
  line: 200 + i,
  summary: SAYS[i],
  failure_scenario: `scenario ${i}: what the member typed and what came back`,
  trace: `trace ${i}: the call chain`,
  repro: `repro ${i}: the failing assertion`,
  ...over,
});
const result = (confirmed: Finding[]) => ({ confirmed, reviewed: [9200], unreviewed: [] });
const braked = new Map([[HOT, UNTIL]]);
const plan = (confirmed: Finding[], over = {}): Item[] =>
  planFilings(result(confirmed), { braked, ...over });

type Write = { did: string; n?: number; title?: string; body?: string; labels?: string[] };
function recorder(open: unknown[] = []) {
  const writes: Write[] = [];
  const io = {
    open,
    busy: new Set<number>(),
    create: ({ title, body, labels }: Item) => {
      writes.push({ did: "create", title, body, labels });
      return { number: 9400 + writes.length };
    },
    comment: (n: number, body: string) => writes.push({ did: "comment", n, body }),
    revise: (host: { number: number }, next: Item & { urgent: boolean }) => {
      const labels = next.urgent ? ["fast-track"] : [];
      writes.push({ did: "revise", n: host.number, title: next.title, body: next.body, labels });
      return true;
    },
  };
  return { writes, io };
}
const asOpen = ({ title, body, labels }: Item) => ({ number: 9300, title, body, labels });

describe("which files are braked", () => {
  it("is a file with 3 fixes in 7 days, until the third newest is 7 days old", () => {
    expect(BRAKE_FIXES).toBe(3);
    expect([...brakedFiles(THREE, NOW)]).toEqual([[HOT, UNTIL]]);
    expect([...brakedFiles([at("2026-12-04T10:00:00Z"), ...THREE], NOW)]).toEqual([[HOT, UNTIL]]);
  });

  it("is not a file with 2 fixes, nor one whose third fix is over 7 days old", () => {
    expect(brakedFiles(THREE.slice(1), NOW).size).toBe(0);
    expect(brakedFiles([at("2026-12-03T10:00:00Z"), ...THREE.slice(1)], NOW).size).toBe(0);
    const spread = [at(THREE[0]?.at ?? "", "src/a.ts"), ...THREE.slice(1)];
    expect(brakedFiles(spread, NOW).size).toBe(0);
  });

  it("never sets a wait that is already over", () => {
    const today = THREE.map(() => at("2026-12-03T23:00:00Z"));
    expect(brakedFiles(today, NOW).size).toBe(0);
  });

  it("counts an audit issue closed as completed, once, whatever it holds", () => {
    const [one] = planFilings(result([defect(0)]));
    const [shared] = planFilings(result([defect(1), defect(2)]));
    const closed = (item: Item, over = {}) => ({
      ...asOpen(item),
      state: "closed",
      state_reason: "completed",
      closed_at: "2026-12-09T00:09:00Z",
      ...over,
    });
    const rows = [
      closed(one),
      closed(shared),
      closed(one, { state_reason: "not_planned" }),
      closed(one, { state_reason: "duplicate" }),
      closed({ ...one, body: `A person's own bug in \`${HOT}\`` }),
      closed(one, { pull_request: {} }),
    ];
    expect(auditFixes(rows)).toEqual([at("2026-12-09T00:09:00Z"), at("2026-12-09T00:09:00Z")]);
  });
});

describe("a new defect in a braked file", () => {
  it("is filed as one waiting issue that says until when and how to build it sooner", () => {
    const items = plan([defect(0), defect(1), defect(2)]);
    expect(items).toHaveLength(1);
    const [item] = items;
    expect(item?.labels).toEqual(["bug", "feedback"]);
    expect(heldUntil(item?.body)).toBe(UNTIL);
    expect(item?.body).toContain("Add `ready` to build it now");
    expect(item?.body).not.toContain("Not fast-tracked");
    for (const i of [0, 1, 2]) expect(item?.body).toContain(`trace ${i}: the call chain`);
    expect(lintAll(items)).toEqual([]);
  });

  it("holds a lone defect the same way", () => {
    const items = plan([defect(0)]);
    expect(heldUntil(items[0]?.body)).toBe(UNTIL);
    expect(lintAll(items)).toEqual([]);
  });

  it("builds now when any of them is high severity", () => {
    const [item] = plan([defect(0), defect(1, { severity: "high" })]);
    expect(item?.labels).toContain("fast-track");
    expect(heldUntil(item?.body)).toBeNull();
  });

  it("leaves other files alone, and spends none of the fast-track ration", () => {
    const others = Array.from({ length: MAX_FAST_TRACK }, (_, i) =>
      defect(1, { file: `src/trading/f${i}.ts`, summary: `defect ${i} of its own` }),
    );
    const items = plan([defect(0), ...others]);
    expect(items.map((i) => i.labels.includes("fast-track"))).toEqual([
      false,
      ...Array(MAX_FAST_TRACK).fill(true),
    ]);
    expect(items.map((i) => heldUntil(i.body)).filter(Boolean)).toEqual([UNTIL]);
  });
});

describe("the waiting issue", () => {
  it("takes a later run's defects without moving its date", () => {
    const [waiting] = plan([defect(0)]) as [Item];
    const { writes, io } = recorder([asOpen(waiting)]);
    fileAll(planFilings(result([defect(1)]), { braked: new Map([[HOT, "2026-12-16"]]) }), io);
    expect(writes.map((w) => `${w.did} ${w.n}`)).toEqual(["revise 9300", "comment 9300"]);
    expect(heldUntil(writes[0]?.body)).toBe(UNTIL);
    expect(writes[0]?.labels).toEqual([]);
    expect(writes[0]?.body).toContain("trace 1: the call chain");
  });

  it("stops waiting when a high-severity defect joins it, so one build takes them all", () => {
    const [waiting] = plan([defect(0)]) as [Item];
    const { writes, io } = recorder([asOpen(waiting)]);
    fileAll(plan([defect(1, { severity: "high" })]), io);
    expect(writes[0]).toMatchObject({ did: "revise", n: 9300, labels: ["fast-track"] });
    expect(heldUntil(writes[0]?.body)).toBeNull();
    expect(writes[0]?.body).toContain("so it is fast-tracked");
    const [title, body] = [writes[0]?.title ?? "", writes[0]?.body ?? ""];
    expect(lintAll([{ title, body, labels: ["bug", "feedback", "fast-track"] }])).toEqual([]);
  });

  it("stops waiting for a lane-machinery defect too, without fast-track", () => {
    const file = "scripts/moneypenny/relay.mjs";
    const [waiting] = planFilings(result([defect(0, { file })]), {
      braked: new Map([[file, UNTIL]]),
    });
    const { writes, io } = recorder([asOpen(waiting)]);
    fileAll(planFilings(result([defect(1, { file })])), io);
    expect(writes[0]).toMatchObject({ did: "revise", labels: [] });
    expect(heldUntil(writes[0]?.body)).toBeNull();
    expect(writes[0]?.body).toContain("Not fast-tracked");
  });

  it("starts a second one when the first is full, so no defect is dropped", () => {
    const items = plan(SAYS.map((_, i) => defect(i)));
    const { writes, io } = recorder();
    fileAll(items, io);
    expect(writes.map((w) => w.did)).toEqual(["create", "create"]);
    expect(writes.every((w) => heldUntil(w.body) === UNTIL)).toBe(true);
    const all = writes.map((w) => w.body).join("\n");
    for (const i of SAYS.keys()) expect(all).toContain(`trace ${i}: the call chain`);
  });

  it("is left out of the flip's list until its date, then listed", () => {
    const [waiting] = plan([defect(0)]) as [Item];
    const row = { ...asOpen(waiting), state: "open", labels: [{ name: "feedback" }] };
    const other = { ...row, number: 9301, body: "" };
    const ranked = (now: number) => pickCandidates([row, other], { now }).ranked;
    expect(isHeldBack(row, NOW)).toBe(true);
    expect(ranked(NOW)).toEqual([9301]);
    expect(ranked(Date.parse("2026-12-13T23:59:00Z"))).toEqual([9301]);
    expect(ranked(Date.parse("2026-12-14T00:00:00Z"))).toEqual([9300, 9301]);
  });
});

describe("the CLI", () => {
  const run = (fixed: unknown[]) => {
    const { io } = recorder();
    return main(["r.json", "--dry-run"], {
      read: () => JSON.stringify(result([defect(0)])),
      io: { ...io, fixed },
      record: () => "",
      now: NOW,
    });
  };

  it("holds a file on the fixes GitHub lists, and says so in the report", () => {
    expect(run(THREE)).toContain(`would file [bug,feedback] · held until ${UNTIL}`);
    expect(run(THREE.slice(1))).toContain("would file [bug,feedback,fast-track] ");
    expect(run(THREE.map((f) => ({ ...f, at: new Date(NOW - 8 * DAY).toISOString() })))).toContain(
      "fast-track",
    );
  });
});
