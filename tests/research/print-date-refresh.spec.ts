import type { EarningsPrint } from "../../src/domain/earnings-calendar.js";
import { nextPrintFor } from "../../src/observatory/position-event.js";
import {
  type Announcement,
  cadenceFills,
  confirmCandidates,
  fetchEarningsDate,
  parseReportText,
  refreshExitCode,
  rewriteCalendar,
  runConfirm,
  staleSymbols,
} from "../../src/research/print-date-refresh.js";

/**
 * #4479 — the earnings calendar has to stay current on its own, or armed S1-NVDA and G1-GOOG
 * never open a window (both enter only on a `confirmed` print). These pin the refresh's rules:
 * a dead source fails loudly (so does an error inside a 200, and an unchecked playbook symbol), a
 * stalled fetch gives up, an algorithmic guess never confirms, a moved date moves the estimate and
 * is reported as needing IR, every company date not confirmed is said out loud, a past estimate is
 * not re-checked, a confirmation touches only its own row, and a playbook symbol with nothing ahead
 * gets its next print estimated from cadence.
 */

const est = (symbol: string, date: string, extra: Partial<EarningsPrint> = {}): EarningsPrint => ({
  symbol,
  date,
  status: "estimate",
  source: "spec fixture",
  ...extra,
});

const noSleep = async (): Promise<void> => undefined;
const quiet = (): void => undefined;

// Nasdaq's two wordings, as api.nasdaq.com/api/analyst/<SYM>/earnings-date answered 2026-10-19.
const EXPECTED = (date: string): string =>
  `Alphabet Inc. Class C Capital Stock is expected* to report earnings on  ${date} after market close.  The report will be for the fiscal Quarter ending Sep 2026.`;
const ESTIMATED = (date: string): string =>
  `NVIDIA Corporation Common Stock is estimated to report earnings on  ${date}. The upcoming earnings date is derived from an algorithm based on a company's historical reporting dates.`;

const answering =
  (texts: Record<string, string>) =>
  async (symbol: string): Promise<Announcement> =>
    parseReportText(texts[symbol] ?? "");

describe("parseReportText", () => {
  it("reads the expected* wording as the company's date, with its release time", () => {
    expect(parseReportText(EXPECTED("10/28/2026"))).toEqual({
      ok: true,
      date: "2026-10-28",
      confirmed: true,
      time: "after market close",
    });
  });

  it("never reads Zacks' algorithmic estimate as confirmed — the NVDA Nov 18 false positive", () => {
    expect(parseReportText(ESTIMATED("11/18/2026"))).toEqual({
      ok: true,
      date: "2026-11-18",
      confirmed: false,
    });
  });

  it("reads Nasdaq's no-date wording as not announced", () => {
    expect(
      parseReportText(
        "Our vendor, Zacks Investment Research, hasn't provided us with the upcoming earnings report date.",
      ),
    ).toEqual({ ok: true, confirmed: false });
  });

  it("reads empty or unknown wording as a failure, never as not announced", () => {
    expect(parseReportText("")).toEqual({ ok: false, confirmed: false });
    expect(parseReportText("Earnings will be released in due course.")).toEqual({
      ok: false,
      confirmed: false,
    });
  });
});

describe("runConfirm", () => {
  it("reports the source unreachable when every fetch fails, and that run exits non-zero", async () => {
    const result = await runConfirm(
      [est("GOOG", "2026-10-28"), est("AAPL", "2026-10-29")],
      "2026-10-19",
      async () => ({ ok: false, confirmed: false }),
    );

    expect(result.outcome).toBe("unreachable");
    expect(result.attempts).toBe(2);
    expect(refreshExitCode(result)).not.toBe(0);
  });

  it("names a symbol it could not check, and a playbook symbol unchecked is not a clean pass", async () => {
    const result = await runConfirm(
      [est("GOOG", "2026-10-28"), est("AAPL", "2026-10-29")],
      "2026-10-19",
      async (symbol) =>
        symbol === "GOOG"
          ? { ok: false, confirmed: false }
          : parseReportText(ESTIMATED("10/29/2026")),
    );

    expect(result.outcome).toBe("none");
    expect(result.failed).toEqual(["GOOG"]);
    expect(refreshExitCode(result, ["NVDA", "GOOG"])).toBe(3);
    expect(refreshExitCode(result, ["NVDA"])).toBe(0);
  });

  it("confirms an estimate the source calls the company's date, citing the CAL: source and time", async () => {
    const result = await runConfirm(
      [est("GOOG", "2026-10-28")],
      "2026-10-19",
      answering({ GOOG: EXPECTED("10/28/2026") }),
    );

    expect(result.outcome).toBe("found");
    expect(refreshExitCode(result)).toBe(0);
    expect(result.updates).toEqual([
      {
        from: est("GOOG", "2026-10-28"),
        to: {
          symbol: "GOOG",
          date: "2026-10-28",
          status: "confirmed",
          source:
            'CAL: Nasdaq earnings date (api.nasdaq.com/api/analyst/GOOG/earnings-date) says "expected", Zacks\' confirmed-date wording, checked 2026-10-19 — after market close',
        },
      },
    ]);
  });

  it("leaves an algorithmic estimate an estimate, however close the print", async () => {
    const result = await runConfirm(
      [est("NVDA", "2026-11-18")],
      "2026-10-19",
      answering({ NVDA: ESTIMATED("11/18/2026") }),
    );

    expect(result.outcome).toBe("none");
    expect(result.updates).toEqual([]);
  });

  it("moves an estimate to the company's date, keeping both days guarded and its ledger id, and says it needs IR", async () => {
    const result = await runConfirm(
      [est("AAPL", "2026-10-29")],
      "2026-10-19",
      answering({ AAPL: EXPECTED("11/02/2026") }),
    );

    const moved: EarningsPrint = {
      symbol: "AAPL",
      date: "2026-11-02",
      status: "estimate",
      source:
        "spec fixture · CAL: Nasdaq calls 2026-11-02 the company's date (checked 2026-10-19) — a move off 2026-10-29, so held as an estimate until an IR read",
      window: { start: "2026-10-29", end: "2026-11-02" },
      ledgerId: "aapl-2026-10-29-print",
    };
    expect(result.updates).toEqual([{ from: est("AAPL", "2026-10-29"), to: moved }]);
    expect(result.needsIr).toEqual([
      { print: est("AAPL", "2026-10-29"), said: "2026-11-02", why: "moved" },
    ]);
    expect(result.outcome).toBe("needs-ir");
    expect(refreshExitCode(result)).toBe(0);
  });

  it("moves a date that lands inside the estimate's window too — NVDA to the 25th is never dropped", async () => {
    const nvda = est("NVDA", "2026-11-18", { window: { start: "2026-11-17", end: "2026-11-25" } });
    const result = await runConfirm(
      [nvda],
      "2026-10-27",
      answering({ NVDA: EXPECTED("11/25/2026") }),
    );

    expect(result.updates[0]?.to).toMatchObject({
      date: "2026-11-25",
      status: "estimate",
      window: { start: "2026-11-17", end: "2026-11-25" },
      ledgerId: "nvda-2026-11-18-print",
    });
    expect(result.needsIr.map((n) => n.why)).toEqual(["moved"]);
  });

  it("holds a moved estimate for IR when a later run finds the same day, and reports it every time", async () => {
    const moved = est("AAPL", "2026-11-02", {
      source:
        "8-K cadence · CAL: Nasdaq calls 2026-11-02 the company's date (checked 2026-10-19) — a move off 2026-10-29, so held as an estimate until an IR read",
      window: { start: "2026-10-29", end: "2026-11-02" },
      ledgerId: "aapl-2026-10-29-print",
    });
    const result = await runConfirm(
      [moved],
      "2026-10-20",
      answering({ AAPL: EXPECTED("11/02/2026") }),
    );

    expect(result.updates).toEqual([]);
    expect(result.needsIr).toEqual([{ print: moved, said: "2026-11-02", why: "held" }]);
    expect(result.outcome).toBe("needs-ir");
  });

  it("keeps a row's ledgerId through a confirmation", async () => {
    const result = await runConfirm(
      [est("MSFT", "2026-10-28", { ledgerId: "msft-2026-10-27-print" })],
      "2026-10-19",
      answering({ MSFT: EXPECTED("10/28/2026") }),
    );

    expect(result.updates[0]?.to).toMatchObject({
      status: "confirmed",
      ledgerId: "msft-2026-10-27-print",
    });
  });

  it("does not pin a confirmed date from another quarter onto this estimate, but says so", async () => {
    const result = await runConfirm(
      [est("NVDA", "2026-11-18")],
      "2026-10-19",
      answering({ NVDA: EXPECTED("02/24/2027") }),
    );

    expect(result.updates).toEqual([]);
    expect(result.needsIr).toEqual([
      { print: est("NVDA", "2026-11-18"), said: "2027-02-24", why: "far" },
    ]);
    expect(result.outcome).toBe("needs-ir");
  });
});

// #9199: a fill born past-dated (#8987) is dated on its window's last day, a display date cadence
// never chose. MRVL's 08-27 print stepped to 11-27, so on 12-07 the fill read "Earnings Dec 11
// (estimated)" though MRVL had reported on 12-01, and the confirm half held every company answer
// (`past`, `far`) without correcting it: the row kept calling a print that happened still to come.
describe("runConfirm on a fill dated on its window's last day (#9199)", () => {
  const base: EarningsPrint = { ...est("MRVL", "2026-08-27"), status: "confirmed" };
  const [fill] = cadenceFills([base], ["MRVL"], "2026-12-07");
  if (!fill) throw new Error("expected a fill");

  it("is the MRVL fill the audit traced: dated 12-11, its window 11-20..12-11", () => {
    expect(fill).toMatchObject({
      date: "2026-12-11",
      status: "estimate",
      window: { start: "2026-11-20", end: "2026-12-11" },
    });
  });

  it("moves it to a company date already past inside its window: the print happened there", async () => {
    const result = await runConfirm(
      [base, fill],
      "2026-12-08",
      answering({ MRVL: EXPECTED("12/01/2026") }),
    );

    const corrected = result.updates.find((u) => u.from.date === "2026-12-11");
    expect(corrected?.to).toMatchObject({
      date: "2026-12-01",
      status: "estimate",
      window: { start: "2026-11-20", end: "2026-12-11" },
      ledgerId: "mrvl-2026-12-11-print",
    });
    expect(result.needsIr.map((n) => n.why)).toEqual(["moved"]);
    if (!corrected) throw new Error("expected a correction");
    expect(nextPrintFor("MRVL", "2026-12-08T15:00:00Z", [corrected.to]).label).not.toBe(
      "Earnings Dec 11 (estimated)",
    );
  });

  it("dates it back on its cadence day when the company names next quarter: its print is behind us", async () => {
    const result = await runConfirm(
      [base, fill],
      "2026-12-08",
      answering({ MRVL: EXPECTED("03/02/2027") }),
    );

    const corrected = result.updates.find((u) => u.from.date === "2026-12-11");
    expect(corrected?.to).toEqual({
      symbol: "MRVL",
      date: "2026-11-27",
      status: "estimate",
      source: `${fill.source} · CAL: Nasdaq calls 2027-03-02 the company's date (checked 2026-12-08) — the next quarter's, so the print this window held is behind us: dated back on its cadence day 2026-11-27, window kept, until an IR read`,
      window: { start: "2026-11-20", end: "2026-12-11" },
      ledgerId: "mrvl-2026-12-11-print",
    });
    expect(result.needsIr).toEqual([{ print: fill, said: "2027-03-02", why: "behind" }]);
    expect(result.outcome).toBe("needs-ir");
  });

  it("then chains the next quarter from the company's word, never re-asking the same run", async () => {
    const result = await runConfirm(
      [base, fill],
      "2026-12-08",
      answering({ MRVL: EXPECTED("03/02/2027") }),
    );
    const corrected = result.updates[0]?.to;
    if (!corrected) throw new Error("expected a correction");
    // The window still guards entries until 12-11; the day after, the next fill steps from 11-27.
    expect(cadenceFills([base, corrected], ["MRVL"], "2026-12-11")).toEqual([]);
    expect(cadenceFills([base, corrected], ["MRVL"], "2026-12-12")[0]?.window).toEqual({
      start: "2027-02-19",
      end: "2027-03-12",
    });
  });

  it("still holds a past company date before its window opened: that is not this print", async () => {
    const result = await runConfirm(
      [base, fill],
      "2026-12-08",
      answering({ MRVL: EXPECTED("11/10/2026") }),
    );
    expect(result.updates).toEqual([]);
    expect(result.needsIr.map((n) => n.why)).toEqual(["past"]);
  });
});

describe("confirmCandidates", () => {
  it("checks only estimates still ahead and inside the lookahead — never a past one", () => {
    const prints: EarningsPrint[] = [
      est("AVGO", "2026-09-02"),
      est("GOOG", "2026-10-28"),
      est("NVDA", "2027-02-24"),
      { ...est("MSFT", "2026-10-28"), status: "confirmed" },
    ];

    expect(confirmCandidates(prints, "2026-10-19").map((p) => p.symbol)).toEqual(["GOOG"]);
  });
});

describe("fetchEarningsDate", () => {
  it("gives up on a fetch that never answers instead of hanging the run", async () => {
    const stalled = (_url: string, init?: RequestInit): Promise<Response> =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      });

    const said = await fetchEarningsDate("GOOG", {
      fetch: stalled,
      sleep: noSleep,
      timeoutMs: 5,
      log: quiet,
    });

    expect(said).toEqual({ ok: false, confirmed: false });
  });

  it("reads the answer's reportText", async () => {
    const said = await fetchEarningsDate("GOOG", {
      fetch: async () => Response.json({ data: { reportText: EXPECTED("10/28/2026") } }),
      sleep: noSleep,
      log: quiet,
    });

    expect(said).toMatchObject({ ok: true, date: "2026-10-28", confirmed: true });
  });

  it("reads Nasdaq's error-inside-a-200 as a failure, not an answer", async () => {
    // api.nasdaq.com/api/analyst/ZZZZQ/earnings-date, as it answered 2026-10-19
    const errorShaped = {
      data: null,
      message: null,
      status: {
        rCode: 400,
        bCodeMessage: [{ code: 1001, errorMessage: "Symbol not exists." }],
        developerMessage: null,
      },
    };
    const said = await fetchEarningsDate("ZZZZQ", {
      fetch: async () => Response.json(errorShaped),
      sleep: noSleep,
      log: quiet,
    });

    expect(said).toEqual({ ok: false, confirmed: false });
    const run = await runConfirm([est("GOOG", "2026-10-28")], "2026-10-19", async () => said);
    expect(run.outcome).toBe("unreachable");
    expect(refreshExitCode(run)).toBe(2);
  });
});

describe("cadenceFills", () => {
  it("estimates the next print 13 weeks on for a playbook symbol with nothing in the next 100 days", () => {
    const fills = cadenceFills([est("GOOG", "2026-10-28")], ["GOOG"], "2026-11-02");

    expect(fills).toEqual([
      {
        symbol: "GOOG",
        date: "2027-01-27",
        status: "estimate",
        source:
          "EST: auto cadence — 13 weeks after the 2026-10-28 print (confirm-print-dates, 2026-11-02); unconfirmed",
        window: { start: "2027-01-20", end: "2027-02-10" },
      },
    ]);
  });

  it("adds nothing while a print is already on file inside the lookahead", () => {
    expect(cadenceFills([est("NVDA", "2026-11-18")], ["NVDA"], "2026-10-19")).toEqual([]);
  });

  it("steps forward past today when the table has gone stale by more than a quarter", () => {
    const [fill] = cadenceFills([est("GOOG", "2026-04-29")], ["GOOG"], "2026-11-12");
    expect(fill?.date).toBe("2027-01-27");
  });

  it("keeps a just-passed estimate's window while it is still open: it may not have printed yet", () => {
    const [fill] = cadenceFills([est("AVGO", "2026-09-02")], ["AVGO"], "2026-12-07");
    expect(fill?.window).toEqual({ start: "2026-11-25", end: "2026-12-16" });
  });

  // #8987: the fill above used to be written dated 12-02, five days before the day it was written.
  // Every reader keyed on `date` took that as a print that happened: event-scan dispatched a
  // close-out of it the same day, and `nextPrint` dropped AVGO to "No earnings date on file" two
  // days before the real 12-09 print.
  it("never writes a fill dated behind today: a passed cadence date is dated on its window's last day", () => {
    const [fill] = cadenceFills([est("AVGO", "2026-09-02")], ["AVGO"], "2026-12-07");
    expect(fill?.date).toBe("2026-12-16");
    expect(fill?.source).toBe(
      "EST: auto cadence — 13 weeks after the 2026-09-02 print put it on 2026-12-02, already past with its window open, so dated on the window's last day (confirm-print-dates, 2026-12-07); unconfirmed",
    );
  });

  it("keeps the fill's date ahead for every day its window is open, so it reads as a print still to come", () => {
    const [fill] = cadenceFills([est("AVGO", "2026-09-02")], ["AVGO"], "2026-12-07");
    if (!fill) throw new Error("expected a fill");
    for (const day of ["2026-12-07", "2026-12-10", "2026-12-16"]) {
      expect(nextPrintFor("AVGO", `${day}T15:00:00Z`, [fill]).label).toBe(
        "Earnings Dec 16 (estimated)",
      );
    }
  });

  // #9083: once the 12-16 fill's day passed, it became the base and pushed the next quarter to
  // 03-17 (window 03-10..03-31), so a real print near 03-03 fell outside S2 and the blackout.
  it("chains the next quarter from the cadence date a window-end fill recorded, never from its shifted date", () => {
    // The weekday refresh, day by day, with Nasdaq never confirming (Zacks' "estimated" only).
    let rows: EarningsPrint[] = [est("AVGO", "2026-09-02")];
    const written: string[] = [];
    for (let d = 7; d <= 17; d++) {
      const today = `2026-12-${String(d).padStart(2, "0")}`;
      const fills = cadenceFills(rows, ["AVGO"], today);
      for (const f of fills) written.push(`${today} ${f.date}`);
      rows = [...rows, ...fills];
    }
    expect(written).toEqual(["2026-12-07 2026-12-16", "2026-12-17 2027-03-03"]);
    const next = rows.at(-1);
    expect(next?.window).toEqual({ start: "2027-02-24", end: "2027-03-17" });
    expect(next?.source).toBe(
      "EST: auto cadence — 13 weeks after 2026-12-02 (the cadence date behind the unconfirmed 2026-12-16 estimate) (confirm-print-dates, 2026-12-17); unconfirmed",
    );
  });

  it("chains from a moved row's own date: the company's word outranks the cadence it was moved off", () => {
    const moved = est("AVGO", "2026-12-10", {
      source:
        "EST: auto cadence — 13 weeks after the 2026-09-02 print put it on 2026-12-02, already past with its window open, so dated on the window's last day (confirm-print-dates, 2026-12-07); unconfirmed · CAL: Nasdaq calls 2026-12-10 the company's date (checked 2026-12-08) — a move off 2026-12-16, so held as an estimate until an IR read",
      window: { start: "2026-11-25", end: "2026-12-16" },
    });
    const [fill] = cadenceFills([moved], ["AVGO"], "2026-12-17");
    expect(fill?.date).toBe("2027-03-11");
  });

  it("moves a window-end date off a holiday and widens the window to cover it", () => {
    // 13 weeks from 09-11 is Fri 12-11; its window ends Christmas Day, so the date moves to Mon 12-28.
    const [fill] = cadenceFills([est("AVGO", "2026-09-11")], ["AVGO"], "2026-12-14");
    expect(fill?.date).toBe("2026-12-28");
    expect(fill?.window).toEqual({ start: "2026-12-04", end: "2026-12-28" });
  });

  it("moves an estimate that lands on a closed day to the next session (#8252: MRVL on Thanksgiving)", () => {
    const [fill] = cadenceFills([est("MRVL", "2026-08-27")], ["MRVL"], "2026-11-24");
    expect(fill?.date).toBe("2026-11-27");
    expect(fill?.window).toEqual({ start: "2026-11-20", end: "2026-12-11" });
  });

  it("fills a campaign's names beside the playbook's, and skips a fund with no row (#8252)", () => {
    const prints = [est("AVGO", "2026-09-02"), est("MRVL", "2026-08-27")];
    const fills = cadenceFills(prints, ["NVDA", "AVGO", "MRVL", "SMH"], "2026-11-24");
    expect(fills.map((f) => `${f.symbol} ${f.date}`)).toEqual([
      "AVGO 2026-12-02",
      "MRVL 2026-11-27",
    ]);
  });
});

describe("staleSymbols (#4479: a stale calendar fails loudly)", () => {
  // EARS: WHILE a playbook symbol has had nothing ahead of it on the calendar for more than
  // STALE_GRACE_DAYS past its last print, the freshness check SHALL name it. The 2026-11 failure:
  // GOOG printed 10-28, the weekday refresh computed its next estimate every day and 403'd on the
  // push, and G1-GOOG sat dark for five weeks with nothing turning red but an unwatched run.
  it("names a symbol whose last print passed more than a week ago with nothing ahead", () => {
    expect(staleSymbols([est("GOOG", "2026-10-28")], ["GOOG"], "2026-12-07")).toEqual([
      { symbol: "GOOG", lastPrint: "2026-10-28", daysWithoutNext: 40 },
    ]);
  });

  it("gives the weekday refresh a week to add the next row before it calls a symbol stale", () => {
    expect(staleSymbols([est("GOOG", "2026-10-28")], ["GOOG"], "2026-11-04")).toEqual([]);
    expect(staleSymbols([est("GOOG", "2026-10-28")], ["GOOG"], "2026-11-05")).toHaveLength(1);
  });

  it("counts from the end of an estimate's window, not its date", () => {
    const wide = est("GOOG", "2026-10-28", { window: { start: "2026-10-21", end: "2026-11-11" } });
    expect(staleSymbols([wide], ["GOOG"], "2026-11-18")).toEqual([]);
    expect(staleSymbols([wide], ["GOOG"], "2026-11-19")).toHaveLength(1);
  });

  it("is fresh while any row is still ahead, estimate or confirmed", () => {
    const prints = [est("NVDA", "2026-11-17", { status: "confirmed" }), est("NVDA", "2027-02-24")];
    expect(staleSymbols(prints, ["NVDA"], "2026-12-07")).toEqual([]);
  });

  it("names a symbol with no row at all: nothing to step a cadence from is the worst kind of stale", () => {
    expect(staleSymbols([], ["NVDA"], "2026-12-07")).toEqual([
      { symbol: "NVDA", lastPrint: null, daysWithoutNext: null },
    ]);
  });
});

describe("refreshExitCode for a campaign-only name (#8252 criterion 7)", () => {
  it("keeps exit 3 for the playbook's names: an unanswered campaign name is a warning", () => {
    expect(refreshExitCode({ outcome: "found", failed: ["MRVL"] }, ["NVDA", "GOOG"])).toBe(0);
    expect(refreshExitCode({ outcome: "found", failed: ["MRVL", "NVDA"] }, ["NVDA", "GOOG"])).toBe(
      3,
    );
  });
});

describe("rewriteCalendar", () => {
  const file = [
    "export const UPCOMING_PRINTS: readonly EarningsPrint[] = [",
    '  { symbol: "NVDA", date: "2026-08-26", status: "confirmed", source: "IR: a" },',
    "  {",
    "    // Q3 FY27 — a comment the rewrite must keep.",
    '    symbol: "NVDA",',
    '    date: "2026-11-18",',
    '    status: "estimate",',
    '    source: "EST: b",',
    '    window: { start: "2026-11-17", end: "2026-11-25" },',
    "  },",
    '  { symbol: "GOOG", date: "2026-10-28", status: "estimate", source: "8-K cadence" },',
    "];",
    "",
    "export const after = 1;",
    "",
  ].join("\n");

  it("replaces only the confirmed row — not every row that shares its symbol — and keeps its comment", () => {
    const out = rewriteCalendar(
      file,
      [
        {
          from: est("NVDA", "2026-11-18"),
          to: { symbol: "NVDA", date: "2026-11-18", status: "confirmed", source: "CAL: c" },
        },
      ],
      [],
    );

    expect(out).toContain(
      '{ symbol: "NVDA", date: "2026-08-26", status: "confirmed", source: "IR: a" }',
    );
    expect(out).toContain(
      [
        "  {",
        "    // Q3 FY27 — a comment the rewrite must keep.",
        '    symbol: "NVDA",',
        '    date: "2026-11-18",',
        '    status: "confirmed",',
        '    source: "CAL: c",',
        "  },",
      ].join("\n"),
    );
    expect(out).toContain(
      '{ symbol: "GOOG", date: "2026-10-28", status: "estimate", source: "8-K cadence" }',
    );
    expect(out).toContain("export const after = 1;");
  });

  it("appends a cadence fill as a new row with its window, leaving the rest untouched", () => {
    const fill = est("GOOG", "2027-01-27", {
      source: "EST: auto",
      window: { start: "2027-01-20", end: "2027-02-10" },
    });

    const out = rewriteCalendar(file, [], [fill]);

    expect(out).toBe(
      file.replace(
        "\n];",
        [
          "",
          "  {",
          '    symbol: "GOOG",',
          '    date: "2027-01-27",',
          '    status: "estimate",',
          '    source: "EST: auto",',
          '    window: { start: "2027-01-20", end: "2027-02-10" },',
          "  },",
          "];",
        ].join("\n"),
      ),
    );
  });

  it("writes a row's ledgerId back, so a print and its ledger keep finding each other", () => {
    const out = rewriteCalendar(
      file,
      [
        {
          from: est("GOOG", "2026-10-28"),
          to: {
            symbol: "GOOG",
            date: "2026-10-27",
            status: "confirmed",
            source: "CAL: d",
            ledgerId: "goog-2026-10-28-print",
          },
        },
      ],
      [],
    );

    expect(out).toContain('ledgerId: "goog-2026-10-28-print"');
  });
});
