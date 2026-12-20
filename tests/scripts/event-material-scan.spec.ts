import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  INTENT_TRIP_CAP,
  parseLedgerHeader,
  splitIntents,
} from "../../scripts/event-material-decide.mjs";
import { closeFromChart } from "../../scripts/event-material-scan.mjs";

// The deterministic material-change probe (issue #724) — driven through the real CLI entrypoint,
// the house pattern (see deploy-lag.spec.ts): `--explain` takes the full decision state as JSON on
// stdin instead of touching the network or filesystem, so every branch of `decide()` and
// `applyScreen()` (scripts/event-material-decide.mjs) is exercised through argv/stdin, never an
// invented `.d.ts`. Exit code is the verdict: 0 = screen, 1 = material, 2 = a thrown error.
const CADENCE = {
  bands: {
    critical: [
      { minDaysOut: 21, intervalDays: 3 },
      { minDaysOut: 8, intervalDays: 2 },
      { minDaysOut: 0, intervalDays: 1 },
    ],
  },
};

const LEDGER_TEXT = [
  "# Some print — some-id",
  "",
  "**Kind:** earnings · **Date:** 2026-09-11 (confirmed, IR: x) · **Impact:** critical",
  "**Last assessed:** 2026-09-01",
  "",
  "## At a glance",
  "",
  "…",
  "",
  "## Assessment ledger",
  "",
  "| Date | Days out | New info / adjacency findings | Stance change | Next check due |",
  "|---|---|---|---|---|",
  "| 2026-09-01 | D-10 | Initial pulse. | — (stance set) | 2026-09-04 |",
  "",
  "**Rules.** Rows append only.",
  "",
].join("\n");

type Explain = {
  verdict: "screen" | "material";
  reasons: string[];
  readings: {
    symbols: Record<string, number>;
    vix: number | null;
    daysBand: string;
    adjacentIds: string[];
    adjacentStrongIds: string[];
    screenStreak: number;
  };
  intervalDays: number;
  daysOut: number;
  ledgerText?: string;
  cappedIntents: string[];
};

const baseEvent = {
  id: "some-id",
  kind: "earnings",
  date: "2026-09-11",
  impact: "critical",
  symbols: ["NVDA"],
};

const explain = (overrides: Record<string, unknown> = {}): { verdict: number; out: Explain } => {
  const input = {
    event: baseEvent,
    today: "2026-09-04",
    cadence: CADENCE,
    ledger: { lastAssessed: "2026-09-01", probeRef: null },
    market: { symbols: { NVDA: 182.43 }, vix: 15.2 },
    adjacentIds: [],
    ...overrides,
  };
  try {
    const out = execFileSync("node", ["scripts/event-material-scan.mjs", "--explain"], {
      input: JSON.stringify(input),
      encoding: "utf8",
    });
    return { verdict: 0, out: JSON.parse(out) };
  } catch (error) {
    const e = error as { status?: number; stdout?: string };
    return { verdict: e.status ?? -1, out: JSON.parse(e.stdout ?? "{}") };
  }
};

const quietProbeRef = {
  symbols: { NVDA: 182.43 },
  vix: 15.2,
  daysBand: "critical:0+",
  adjacentIds: [],
  screenStreak: 0,
};

describe("event-material-scan decide()", () => {
  it("has no baseline to diff against on a fresh ledger — material, safe default", () => {
    const { verdict, out } = explain({ ledger: { lastAssessed: "2026-09-01", probeRef: null } });
    expect(verdict).toBe(1);
    expect(out.verdict).toBe("material");
    expect(out.reasons).toEqual(["no-reference-baseline"]);
  });

  it("screens a quiet pulse — nothing tracked moved past its threshold", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
    });
    expect(verdict).toBe(0);
    expect(out.verdict).toBe("screen");
    expect(out.reasons).toEqual([]);
    expect(out.readings.screenStreak).toBe(1);
  });

  it("a price move under the 5% default threshold stays quiet", () => {
    const { out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      market: { symbols: { NVDA: 182.43 * 1.03 }, vix: 15.2 },
    });
    expect(out.verdict).toBe("screen");
  });

  it("a price move at or past the 5% default threshold is material", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      market: { symbols: { NVDA: 182.43 * 1.06 }, vix: 15.2 },
    });
    expect(verdict).toBe(1);
    expect(out.reasons.some((r) => r.startsWith("price-move:NVDA:"))).toBe(true);
  });

  it("a VIX move at or past the 3-point default threshold is material", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      market: { symbols: { NVDA: 182.43 }, vix: 18.3 },
    });
    expect(verdict).toBe(1);
    expect(out.reasons).toContain("vix-regime-change:+3.1pt");
  });

  // #9709: a band crossing is time passing, not a number moving. Only the entry into the event's
  // final band (the pre-event read) still buys a session; any other crossing screens and the row
  // names it.
  it("a crossing into a non-final cadence band screens when the readings are flat (#9709)", () => {
    const { verdict, out } = explain({
      today: "2026-08-25", // D-17 -> the 8-20 band, vs. the probe-ref's recorded 21+ band
      ledger: {
        lastAssessed: "2026-09-01",
        probeRef: { ...quietProbeRef, daysBand: "critical:21+" },
      },
      ledgerText: LEDGER_TEXT,
    });
    expect(verdict).toBe(0);
    expect(out.reasons).toEqual([]);
    expect(out.readings.daysBand).toBe("critical:8+");
    expect(out.ledgerText).toContain("band critical:21+ -> critical:8+");
  });

  it("the entry into the event's final cadence band is still material (#9709)", () => {
    const { verdict, out } = explain({
      today: "2026-09-04", // D-7 -> the 0-7 band, the last one listed
      ledger: {
        lastAssessed: "2026-09-01",
        probeRef: { ...quietProbeRef, daysBand: "critical:8+" },
      },
    });
    expect(verdict).toBe(1);
    expect(out.reasons).toEqual(["days-band-transition:critical:8+->critical:0+"]);
  });

  it("a new STRONG adjacent (confirmed, high/critical) since the last row is material", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      adjacentIds: ["cpi-2026-09-11", "some-estimate-2026-09-10"],
      adjacentStrongIds: ["cpi-2026-09-11"],
    });
    expect(verdict).toBe(1);
    expect(out.reasons).toEqual(["new-adjacent-event:cpi-2026-09-11"]);
  });

  it("weak corridor churn (estimate/low-impact, filtered out upstream) screens instead of buying a session (#2946)", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      adjacentIds: ["some-estimate-2026-09-10", "another-estimate-2026-09-12"],
      adjacentStrongIds: [],
    });
    expect(verdict).toBe(0);
    expect(out.verdict).toBe("screen");
    expect(out.reasons).toEqual([]);
  });

  it("a legacy probe-ref (no adjacentStrongIds) diffs against its old all-id list — a truly new strong entrance still trips", () => {
    const { verdict, out } = explain({
      ledger: {
        lastAssessed: "2026-09-01",
        probeRef: { ...quietProbeRef, adjacentIds: ["old-confirmed-2026-09-10"] },
      },
      adjacentIds: ["old-confirmed-2026-09-10", "fomc-2026-09-16"],
      adjacentStrongIds: ["old-confirmed-2026-09-10", "fomc-2026-09-16"],
    });
    expect(verdict).toBe(1);
    expect(out.reasons).toEqual(["new-adjacent-event:fomc-2026-09-16"]);
  });

  it("a caller that omits adjacentStrongIds falls back to the pre-filter behavior (every adjacent can trip)", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      adjacentIds: ["cpi-2026-09-11"],
    });
    expect(verdict).toBe(1);
    expect(out.reasons).toContain("new-adjacent-event:cpi-2026-09-11");
  });

  // #9709: the staleness ceiling is recorded, not paid for. A 3rd quiet pulse screens, and the
  // row names the streak so the coast stays visible to the next real session.
  it("a 3rd consecutive quiet pulse screens and names the streak in the row (#9709)", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: { ...quietProbeRef, screenStreak: 2 } },
      ledgerText: LEDGER_TEXT,
    });
    expect(verdict).toBe(0);
    expect(out.reasons).not.toContain("staleness-ceiling");
    expect(out.readings.screenStreak).toBe(3);
    expect(out.ledgerText).toContain("3 screens in a row (recorded;");
  });

  it("a material verdict resets the streak to 0 for the next pulse", () => {
    const { out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: { ...quietProbeRef, screenStreak: 2 } },
      market: { symbols: { NVDA: 182.43 }, vix: 19.2 },
    });
    expect(out.verdict).toBe("material");
    expect(out.readings.screenStreak).toBe(0);
  });

  it("an unanswered conviction proposal is material on an otherwise quiet pulse (#5482)", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      pendingProposals: ["ai-dip-2026-10/P6"],
    });
    expect(verdict).toBe(1);
    expect(out.reasons).toEqual(["conviction-proposal:ai-dip-2026-10/P6"]);
  });

  it("a declared intent no ledger row cites is material on an otherwise quiet pulse", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      pendingIntents: ["some-study"],
    });
    expect(verdict).toBe(1);
    expect(out.reasons).toEqual(["declared-intent:some-study"]);
    expect(out.cappedIntents).toEqual([]);
  });

  it("a capped intent does not trip, and the screen row says it stopped and why", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      ledgerText: LEDGER_TEXT,
      cappedIntents: ["some-study"],
    });
    expect(verdict).toBe(0);
    expect(out.reasons).toEqual([]);
    expect(out.cappedIntents).toEqual(["some-study"]);
    const row = (out.ledgerText ?? "").split("\n").find((l) => l.includes("Deterministic screen"));
    expect(row).toContain("`some-study`");
    expect(row).toContain(`${INTENT_TRIP_CAP} sessions`);
  });
});

describe("splitIntents: an active intent is material until a session cites it, within a cap", () => {
  const intent = { slug: "some-study", stated: "2026-11-01" };
  const ledger = (...rows: string[]) => [LEDGER_TEXT.trimEnd(), ...rows].join("\n");
  const session = (date: string, note = "A pulse.") =>
    `| ${date} | D-9 | ${note} | — | 2026-12-01 |`;
  const screen = (date: string, note = "") =>
    `| ${date} | D-9 | **Deterministic screen (no Claude session).** Readings${note}. | — | 2026-12-01 |`;
  const split = (...rows: string[]) => splitIntents([intent], ledger(...rows));

  it("is pending with no session since it was stated", () => {
    expect(split()).toEqual({ pending: ["some-study"], capped: [] });
  });

  it("drops out as soon as a session row cites the slug, as a whole token", () => {
    const cited = session("2026-11-03", "Per declared intent some-study, ran the re-check.");
    expect(split(cited)).toEqual({ pending: [], capped: [] });
    const longer = session("2026-11-03", "Per declared intent some-study-2.");
    expect(split(longer).pending).toEqual(["some-study"]);
  });

  it("keeps tripping after one uncited session and stops at the cap", () => {
    expect(INTENT_TRIP_CAP).toBe(2);
    const one = [session("2026-11-03")];
    expect(split(...one)).toEqual({ pending: ["some-study"], capped: [] });
    const two = [...one, session("2026-11-05")];
    expect(split(...two)).toEqual({ pending: [], capped: ["some-study"] });
  });

  it("does not count sessions from on or before the day it was stated: they could not have read it", () => {
    const before = [session("2026-10-30"), session("2026-11-01")];
    expect(split(...before)).toEqual({ pending: ["some-study"], capped: [] });
  });

  it("does not count screens, and a screen naming the slug is never a citation", () => {
    const screens = [screen("2026-11-03"), screen("2026-11-05", " `some-study` no longer trips")];
    expect(split(...screens)).toEqual({ pending: ["some-study"], capped: [] });
  });

  it("does not count a dated row outside the assessment ledger, before or after it", () => {
    const dated = ["| 2026-11-03 | a dated fact |", "| 2026-11-04 | another |"];
    const above = LEDGER_TEXT.replace(
      "## At a glance",
      ["## At a glance", "", ...dated].join("\n"),
    );
    expect(splitIntents([intent], above)).toEqual({ pending: ["some-study"], capped: [] });
    const below = ledger("", "## Outcome", "", "| Date | Move |", "|---|---|", ...dated);
    expect(splitIntents([intent], below)).toEqual({ pending: ["some-study"], capped: [] });
  });
});

describe("event-material-scan applyScreen()", () => {
  it("bumps Last assessed, inserts a probe-ref block, and appends a row worded as a screen, never an assessment", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      ledgerText: LEDGER_TEXT,
    });
    expect(verdict).toBe(0);
    const text = out.ledgerText ?? "";
    expect(text).toContain("**Last assessed:** 2026-09-04");
    expect(text).toContain("<!-- probe-ref:");
    expect(text).toContain("**Deterministic screen (no Claude session).**");
    expect(text).toContain("— (screen; no assessment made)");
    expect(text).not.toMatch(/\|\s*—\s*\(screen[^)]*\).*assessment made\)[\s\S]*no change/i);
    // The original row survives untouched — append-only.
    expect(text).toContain("| 2026-09-01 | D-10 | Initial pulse. | — (stance set) | 2026-09-04 |");
  });

  it("names new corridor entries in the screen row — recorded, never assessed (#2946)", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      adjacentIds: ["some-estimate-2026-09-10", "another-estimate-2026-09-12"],
      adjacentStrongIds: [],
      ledgerText: LEDGER_TEXT,
    });
    expect(verdict).toBe(0);
    const text = out.ledgerText ?? "";
    expect(text).toContain("**Deterministic screen (no Claude session).**");
    expect(text).toContain(
      "new in corridor since last pulse: `another-estimate-2026-09-12`, `some-estimate-2026-09-10` (recorded, not assessed)",
    );
    // and the fresh readings carry both lists forward for the next pulse's diff
    expect(text).toContain('"adjacentStrongIds":[]');
  });

  it("appends a fresh probe-ref block rather than rewriting the existing one — the git-conflict fix (2026-09-19)", () => {
    const withRef = LEDGER_TEXT.replace(
      "**Last assessed:** 2026-09-01",
      `**Last assessed:** 2026-09-01\n<!-- probe-ref: ${JSON.stringify(quietProbeRef)} -->`,
    );
    const { out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      ledgerText: withRef,
    });
    const text = out.ledgerText ?? "";
    // Two blocks now coexist — the original header's and the freshly appended one. Nothing
    // upstream is ever rewritten, which is what lets two concurrent screens for the same event
    // merge in git as disjoint additions instead of colliding on the same line.
    const matches = text.match(/<!-- probe-ref:/g) ?? [];
    expect(matches).toHaveLength(2);
    expect(text.indexOf("**Last assessed:** 2026-09-01")).toBeLessThan(
      text.lastIndexOf("**Last assessed:** 2026-09-04"),
    );
    // The fresh pair lands at the true end of the file, after the ledger table and its trailer.
    expect(text.trimEnd().endsWith(`<!-- probe-ref: ${JSON.stringify(quietProbeRef)} -->`)).toBe(
      false,
    ); // sanity: it's a FRESH block (today's readings), not the stale one echoed back
  });

  it("never applies a screen edit on a material verdict — the field is simply absent", () => {
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: null },
      ledgerText: LEDGER_TEXT,
    });
    expect(verdict).toBe(1);
    expect(out.ledgerText).toBeUndefined();
  });

  it("fails loud on a ledger missing the Assessment ledger table, rather than silently skip the row", () => {
    const broken = LEDGER_TEXT.replace("## Assessment ledger", "## Something else");
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-01", probeRef: quietProbeRef },
      ledgerText: broken,
    });
    expect(verdict).toBe(2);
    expect((out as unknown as { error?: string }).error).toContain("Assessment ledger");
  });
});

describe("event-material-scan parseLedgerHeader() — last occurrence wins", () => {
  it("reads the only header when a doc has never been screened since creation", () => {
    expect(parseLedgerHeader(LEDGER_TEXT)).toEqual({ lastAssessed: "2026-09-01", probeRef: null });
  });

  it("prefers a trailing appended pair over the original header", () => {
    const withOriginal = LEDGER_TEXT.replace(
      "**Last assessed:** 2026-09-01",
      `**Last assessed:** 2026-09-01\n<!-- probe-ref: ${JSON.stringify(quietProbeRef)} -->`,
    );
    const freshRef = { ...quietProbeRef, vix: 17.1 };
    const appended = `${withOriginal.trimEnd()}\n\n**Last assessed:** 2026-09-08\n<!-- probe-ref: ${JSON.stringify(freshRef)} -->\n`;
    expect(parseLedgerHeader(appended)).toEqual({ lastAssessed: "2026-09-08", probeRef: freshRef });
  });

  it("takes the latest of three stacked pairs, not the first or a middle one", () => {
    const three =
      `${LEDGER_TEXT.trimEnd()}\n\n**Last assessed:** 2026-09-04\n<!-- probe-ref: {"vix":1} -->\n` +
      `\n**Last assessed:** 2026-09-11\n<!-- probe-ref: {"vix":2} -->\n` +
      `\n**Last assessed:** 2026-09-18\n<!-- probe-ref: {"vix":3} -->\n`;
    expect(parseLedgerHeader(three)).toEqual({ lastAssessed: "2026-09-18", probeRef: { vix: 3 } });
  });

  it("names a malformed probe-ref block instead of reading it as a ledger that never had one", () => {
    const corrupt = `${LEDGER_TEXT.trimEnd()}\n\n**Last assessed:** 2026-09-04\n<!-- probe-ref: {"vix":} -->\n`;
    expect(parseLedgerHeader(corrupt)).toEqual({
      lastAssessed: "2026-09-04",
      probeRef: null,
      probeRefMalformed: true,
    });
    const { verdict, out } = explain({
      ledger: { lastAssessed: "2026-09-04", probeRef: null, probeRefMalformed: true },
    });
    expect(verdict).toBe(1);
    expect(out.reasons).toEqual(["malformed-reference-baseline"]);
  });
});

// The price read itself (issue #1386). Imported directly rather than driven through the CLI — the
// price read is the one half `--explain` cannot reach (it is upstream of the decision state, behind
// a fetch), so it gets the other house arrangement instead: a hand-written `.d.mts` beside the
// script, exactly as envelope-scan/plan-closure-scan do. Reconstructed from the payload recorded on 2026-09-05: MU's
// 09-04 daily bar carried `close: null` while the same payload's meta already held that session's
// official print, and the old backward scan returned Wednesday's $958.16 as if it were Friday's
// $1,016.59 — a +6.10% session read as ~2.6%, under the 5% materiality threshold, silently.
const ET_OFFSET = -14_400; // EDT, the payload's own `meta.gmtoffset` in September
const sessionOpen = (month: number, day: number) => Date.UTC(2026, month - 1, day, 13, 30) / 1000; // 09:30 ET
const SESSION_LENGTH = 23_401; // 09:30 -> 16:00:01 ET, when Yahoo stamps the closing print
const MU_CLOSE_0904 = sessionOpen(9, 4) + SESSION_LENGTH;

const muChart = (
  overrides: { close?: (number | null)[]; meta?: Record<string, unknown> } = {},
): unknown => ({
  chart: {
    result: [
      {
        meta: {
          gmtoffset: ET_OFFSET,
          exchangeTimezoneName: "America/New_York",
          regularMarketPrice: 1016.59,
          regularMarketTime: MU_CLOSE_0904,
          ...overrides.meta,
        },
        timestamp: (
          [
            [8, 31],
            [9, 1],
            [9, 2],
            [9, 3],
            [9, 4],
          ] as const
        ).map(([month, day]) => sessionOpen(month, day)),
        indicators: {
          quote: [{ close: overrides.close ?? [958.73, 933.44, 956.08, 958.16, null] }],
        },
      },
    ],
  },
});

describe("event-material-scan closeFromChart()", () => {
  it("reads the latest bar's own close when the session has consolidated", () => {
    const read = closeFromChart(
      muChart({ close: [958.73, 933.44, 956.08, 958.16, 1016.59] }),
      "MU",
    );
    expect(read).toEqual({ price: 1016.59, asOf: "2026-09-04", source: "bar-close" });
  });

  it("takes the session's print from meta when its latest bar has no close yet", () => {
    const read = closeFromChart(muChart(), "MU");
    expect(read.price).toBe(1016.59);
    expect(read.asOf).toBe("2026-09-04");
    expect(read.source).toBe("meta.regularMarketPrice");
  });

  it("never falls back to an earlier day's close on a null latest bar — the 2026-09-04 defect", () => {
    expect(closeFromChart(muChart(), "MU").price).not.toBe(958.16);
  });

  it("throws rather than return an older close when meta's print predates the latest bar", () => {
    const staleMeta = muChart({ meta: { regularMarketTime: sessionOpen(9, 3) + SESSION_LENGTH } });
    expect(() => closeFromChart(staleMeta, "MU")).toThrow(/latest bar \(2026-09-04\) has no close/);
  });

  it("throws when a null latest bar has no usable meta price at all", () => {
    const noMeta = muChart({ meta: { regularMarketPrice: undefined } });
    expect(() => closeFromChart(noMeta, "MU")).toThrow(/has no close/);
  });

  it("throws on a payload carrying no bars, rather than returning nothing quietly", () => {
    expect(() => closeFromChart({ chart: { result: [] } }, "MU")).toThrow(/no usable daily bars/);
  });

  it("rounds a meta print to cents, as the bar path already did", () => {
    const read = closeFromChart(muChart({ meta: { regularMarketPrice: 1016.5949 } }), "MU");
    expect(read.price).toBe(1016.59);
  });
});

describe("event-material-scan --screen-due — an unreadable due list is UNKNOWN, never empty", () => {
  it("exits 2 naming stdin when the stream cannot be read, instead of printing an empty stillDue", () => {
    // A directory on fd 0 makes readFileSync(0) throw (EISDIR) — the stand-in for a broken pipe.
    let status = 0;
    let stderr = "";
    let stdout = "";
    try {
      stdout = execFileSync(
        "bash",
        ["-c", "node scripts/event-material-scan.mjs --screen-due < /"],
        {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        },
      );
    } catch (error) {
      const e = error as { status?: number; stderr?: string; stdout?: string };
      status = e.status ?? -1;
      stderr = e.stderr ?? "";
      stdout = e.stdout ?? "";
    }
    expect(status).toBe(2);
    expect(stderr).toContain("cannot read stdin");
    expect(stderr).toContain("UNKNOWN");
    expect(stdout).not.toContain("stillDue");
  });
});

// The whole path a lane walks: the real CLI, a real folder of records, a real ledger on disk. Only
// the price feed is stubbed, by a preloaded module rather than a flag production would carry.
describe("event-material-scan --screen-due reads declared intents", () => {
  const SLUG = "crwv-nvda-prints-2026-11";
  // A symbol no conviction doc proposes against: the real conviction proposals are read from the
  // real folder, and they must not decide these verdicts. intents.spec.ts pins the real event ids.
  const ID = "zzzz-2026-11-10-print";
  const root = mkdtempSync(join(tmpdir(), "screen-due-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const ledgerDir = join(root, "ledgers");
  const eventsDir = join(root, "events");
  // The real record's text, pointed at the fixture event. Any Outcome stripped, so closing the
  // real record later is not a red here.
  const realRecord = readFileSync(`docs/intents/${SLUG}.md`, "utf8")
    .replace(/## Outcome[\s\S]*/, "")
    .replaceAll("crwv-2026-11-10-print", ID);
  mkdirSync(ledgerDir);
  mkdirSync(eventsDir);
  writeFileSync(
    join(root, "calendar.ts"),
    `export const UPCOMING_PRINTS: readonly EarningsPrint[] = [\n  { symbol: "ZZZZ", date: "2026-11-10", status: "confirmed" },\n];\n`,
  );
  writeFileSync(join(root, "cadence.json"), JSON.stringify(CADENCE));
  // The widened pass (#8202) reads from fixtures, never the real main: nothing else is due.
  writeFileSync(join(root, "due.json"), "[]");
  writeFileSync(join(root, "main.log"), "");
  writeFileSync(join(root, "heads.txt"), "");
  const stub = join(root, "stub-fetch.mjs");
  const stamp = Date.parse("2026-10-30T13:30:00Z") / 1000;
  writeFileSync(
    stub,
    `globalThis.fetch = async () => ({ ok: true, json: async () => ({ chart: { result: [{ timestamp: [${stamp}], indicators: { quote: [{ close: [100] }] }, meta: { gmtoffset: 0 } }] } }) });\n`,
  );
  const quiet = JSON.stringify({
    symbols: { ZZZZ: 100 },
    vix: 100,
    daysBand: "critical:8+",
    adjacentIds: [],
    adjacentStrongIds: [],
    screenStreak: 0,
  });
  const ledgerWith = (rows: string[]) =>
    [
      LEDGER_TEXT.replace("# Some print — some-id", `# ZZZZ print — ${ID}`).trimEnd(),
      ...rows,
      "",
      "**Last assessed:** 2026-10-31",
      `<!-- probe-ref: ${quiet} -->`,
      "",
    ].join("\n");

  /** One pulse, with `records` as the whole of docs/intents and `rows` already in the ledger. */
  const pulse = (records: Record<string, string>, rows: string[] = []) => {
    const intentsDir = mkdtempSync(join(root, "intents-"));
    for (const [slug, text] of Object.entries(records)) {
      writeFileSync(join(intentsDir, `${slug}.md`), text);
    }
    const ledgerPath = join(ledgerDir, `${ID}.md`);
    const before = ledgerWith(rows);
    writeFileSync(ledgerPath, before);
    const env: NodeJS.ProcessEnv = { ...process.env, INTENTS_DIR: intentsDir };
    delete env.HTTPS_PROXY;
    delete env.https_proxy;
    const res = spawnSync(
      "node",
      [
        "--import",
        stub,
        "scripts/event-material-scan.mjs",
        "--screen-due",
        "--today=2026-11-02",
        `--ledger-dir=${ledgerDir}`,
        `--events-dir=${eventsDir}`,
        `--calendar-file=${join(root, "calendar.ts")}`,
        `--cadence-file=${join(root, "cadence.json")}`,
        `--due-file=${join(root, "due.json")}`,
        `--main-log-file=${join(root, "main.log")}`,
        `--research-heads-file=${join(root, "heads.txt")}`,
      ],
      { encoding: "utf8", env, input: JSON.stringify([{ id: ID, reason: "interval-elapsed" }]) },
    );
    return {
      status: res.status,
      stderr: res.stderr,
      out: res.status === 0 ? JSON.parse(res.stdout) : null,
      before,
      after: readFileSync(ledgerPath, "utf8"),
    };
  };
  const screenedIds = (run: ReturnType<typeof pulse>) =>
    run.out.screened.map((s: { id: string }) => s.id);

  it("the first pulse after the record lands trips on its slug and writes nothing", () => {
    const run = pulse({ [SLUG]: realRecord });
    expect(run.status).toBe(0);
    expect(run.out.stillDue[0].materialReasons).toEqual([`declared-intent:${SLUG}`]);
    expect(run.out.screened).toEqual([]);
    expect(run.after).toBe(run.before);
  });

  it("the same pulse is quiet with no record: the record is what trips it", () => {
    const run = pulse({});
    expect(run.out.stillDue).toEqual([]);
    expect(screenedIds(run)).toEqual([ID]);
  });

  it("the pulse after a session cites the slug does not re-trip", () => {
    const row = `| 2026-11-02 | D-8 | Per declared intent ${SLUG}, ran its check. | — | 2026-11-04 |`;
    const run = pulse({ [SLUG]: realRecord }, [row]);
    expect(run.out.stillDue).toEqual([]);
    expect(screenedIds(run)).toEqual([ID]);
    expect(run.stderr).not.toContain(SLUG);
  });

  it("stops tripping after two sessions ignored it, and says so in the row, the output and the log", () => {
    const rows = ["2026-11-02", "2026-11-02"].map((d) => `| ${d} | D-8 | A pulse. | — | ${d} |`);
    const run = pulse({ [SLUG]: realRecord }, rows);
    expect(run.out.stillDue).toEqual([]);
    expect(run.out.screened[0].cappedIntents).toEqual([SLUG]);
    expect(run.stderr).toContain(`declared intent ${SLUG}`);
    expect(run.stderr).toContain("no longer trips");
    const row = run.after.split("\n").find((l) => l.includes("Deterministic screen"));
    expect(row).toContain(`\`${SLUG}\``);
    expect(row).toContain("no longer trips");
  });

  it("a lapsed record does not trip", () => {
    const lapsed = realRecord.replace("**Until:** 2026-11-30", "**Until:** 2026-11-01");
    expect(pulse({ [SLUG]: lapsed }).out.stillDue).toEqual([]);
  });

  it("a record naming another event does not trip this one", () => {
    const other = realRecord.replace(`\`${ID}\` · `, "");
    expect(pulse({ [SLUG]: other }).out.stillDue).toEqual([]);
  });

  it("a malformed record fails the run loudly instead of reading as no intent", () => {
    const run = pulse({ [SLUG]: realRecord.replace(" · **Until:** 2026-11-30", "") });
    expect(run.status).toBe(2);
    expect(run.stderr).toContain("Until");
  });

  it("the research protocol tells the lane to read a record and cite it", () => {
    const protocol = readFileSync("docs/process/EVENT-RESEARCH.md", "utf8");
    expect(protocol).toContain("node scripts/intents.mjs --event=<your-event-id>");
    expect(protocol).toContain("`declared-intent:<slug>`");
  });
});
