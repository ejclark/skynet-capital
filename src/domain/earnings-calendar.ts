/**
 * The forward earnings calendar — the data the S2 flat-through-print guard and every date-keyed
 * playbook window read from.
 *
 * WHY A CHECKED-IN TABLE: print dates change rarely, must be reviewable (a wrong date silently
 * corrupts every window keyed to it — see the sweep's pipeline-integrity finding), and the
 * trading path must never fetch the network to decide (offline instruments only). The table is
 * refreshed as part of the research loop; a stale entry ages out safely because past dates are
 * ignored by every query below.
 *
 * DATE POLICY (docs/plans/trade-playbooks.md → decision log, 2026-08-12): an `estimate` may only
 * WIDEN a safety window (S2 goes flat on estimates too — the safe direction); date-keyed ENTRIES
 * require `confirmed`. AVGO's 83–98-day cadence spread is the cautionary tale: an estimated D-5
 * entry can land after the real print.
 *
 * A `confirmed` entry's `source` must cite HOW it was confirmed, one of two classes:
 *   - `IR:` — a hand-verified primary source (a company's own press release / newsroom).
 *   - `CAL:` — an automated cross-reference against a third-party earnings-calendar aggregator
 *     (src/scripts/confirm-print-dates.ts), which itself sources company announcements but is
 *     one hop removed from them. Both are "confirmed" for playbook purposes; the prefix is what
 *     makes an audit able to tell how confident to be without re-deriving it.
 *
 * TWO CLOCKS, ON PURPOSE. The house pre-print windows (S1-NVDA, G1-GOOG, NVDA-CALL-SPREAD) count
 * TRADING SESSIONS (`sessionsUntil`), because their research does: the instrument indexes trading
 * bars, so its D-20 is the 20th session, not the 20th calendar day (#4776 — calendar math had S1
 * opening six sessions late and leaving two late). Weekends and exchange holidays come from
 * `market-calendar.ts`. The safety guards (S2's entry guard, post-print hygiene) and member-authored
 * plays keep calendar days (`daysUntil`): the guards err toward flat that way, and an authored
 * play's form declares days as its unit.
 */

import { nextSession, sessionsBetween } from "./market-calendar.js";
import { marketDayKey } from "./market-day.js";

type PrintDateStatus = "confirmed" | "estimate";

export interface EarningsPrint {
  readonly symbol: string;
  /** The release day D (YYYY-MM-DD, after market close unless noted in `source`). */
  readonly date: string;
  readonly status: PrintDateStatus;
  /** Where the date came from — an IR announcement (confirmed) or cadence reasoning (estimate). */
  readonly source: string;
  /**
   * The honest window around an ESTIMATE, when the research has bounded it (CRWV: cadence says
   * 11-10, aggregators say 11-16 → Nov 9–16). A reader that must avoid the print keys on `start`.
   */
  readonly window?: { readonly start: string; readonly end: string };
  /**
   * The research id this print was first opened under, kept when IR moves the date off the
   * estimate it was keyed to (META: estimated 10-28, IR said 10-21). Without it the event id
   * (`<sym>-<date>-print`) changes with the date and the ledger, its forward tests and the
   * guidance pane's research stop finding each other. Unset means the default id (`printEventId`).
   */
  readonly ledgerId?: string;
}

/** A print's event id — its ledger's slug under `docs/research/events/`. Stable across a date move. */
export const printEventId = (p: Pick<EarningsPrint, "symbol" | "date" | "ledgerId">): string =>
  p.ledgerId ?? `${p.symbol.toLowerCase()}-${p.date}-print`;

/**
 * The three print-proximity windows the house already trades on, gathered here so a READER (a
 * view, a report) never has to invent a fourth number to describe them.
 *
 *   - `entryFlatDays`     — the protected window's lead-in: no new entry this many calendar days
 *                           before the print's first possible day (`protected-window.ts`).
 *   - `postPrintFlatDays` — post-print hygiene: a position that somehow survived its print is
 *                           exited within this many days (`playbooks/registry.ts`).
 *   - `deadZoneSessions`  — S1's dead zone, in TRADING SESSIONS: inside this, the pre-print
 *                           positioning bid is over (docs/research/nvda-earnings-cycle.md — D-5→D
 *                           is NVDA's dead week). The other two are calendar days.
 *
 * `entryFlatDays` DRIVES: the protected window (`protected-window.ts`, #4807 slice 5) reads it, and
 * S2, the wheel and the symbol summary all read that window. The other two still MIRROR literals
 * in `playbooks/**` (`POST_PRINT_FLAT_DAYS`, S1's settings), so `tests/domain/earnings-calendar.spec.ts`
 * PINS each value to the behaviour it claims: change a playbook's number without changing this one
 * and the suite goes red.
 *
 * These are TRADING-DISCIPLINE numbers. A display that wants a proximity horizon reads one of
 * them; retuning one to make a badge look better would be changing the discipline, so don't.
 */
export const PRINT_WINDOWS = {
  entryFlatDays: 2,
  postPrintFlatDays: 3,
  deadZoneSessions: 5,
} as const;

/**
 * Seeded from the 2026-08-12 eight-symbol sweep (docs/research/multi-symbol-sweep.md) — all
 * cadence estimates until IR confirms. Replace an entry's status with `confirmed` + the IR
 * source when the date is announced; that flip is what unlocks date-keyed playbook entries.
 */
export const UPCOMING_PRINTS: readonly EarningsPrint[] = [
  {
    symbol: "NVDA",
    date: "2026-08-26",
    status: "confirmed",
    source:
      "IR: nvidianews.nvidia.com call notice — results ~1:20pm PT Aug 26 (after the 4pm ET close)",
  },
  {
    // Q3 FY27. Held as an 11-18 estimate (EDGAR Q3 cadence) until the call notice posted 10-28
    // named Tue 11-17; the ledger id keeps the 11-18 slug the research opened it under (#6773).
    symbol: "NVDA",
    date: "2026-11-17",
    status: "confirmed",
    source:
      'IR: nvidianews.nvidia.com "NVIDIA Sets Conference Call for Third-Quarter Financial Results" (2026-10-28) — call Tue Nov 17 2pm PT (5pm ET, after the close); read first-hand 2026-11-03',
    ledgerId: "nvda-2026-11-18-print",
  },
  {
    symbol: "MRVL",
    date: "2026-08-27",
    status: "confirmed",
    source: "IR: investor.marvell.com PR 2026-08-03 — Thu Aug 27 1:45pm PT call (post-close)",
  },
  {
    symbol: "AVGO",
    date: "2026-09-02",
    status: "estimate",
    source: "NEWS: Broadcom PR 2026-08-03 — Wed Sep 2 AMC; IR fetch blocked 2026-08-17",
  },
  {
    // Confirmed 2026-10-18 from the research lane's first-hand IR reads (#4479 is the automation).
    symbol: "MSFT",
    date: "2026-10-28",
    status: "confirmed",
    source:
      "IR: Microsoft press release 2026-10-07 — FY27 Q1 results after the close Wed Oct 28, webcast 2:30pm PT; IR upcoming-events page read direct 2026-10-13",
    ledgerId: "msft-2026-10-27-print",
  },
  {
    symbol: "GOOG",
    date: "2026-10-28",
    status: "confirmed",
    source:
      'CAL: Nasdaq earnings date (api.nasdaq.com/api/analyst/GOOG/earnings-date) says "expected", Zacks\' confirmed-date wording, checked 2026-10-19 — after market close',
  },
  {
    symbol: "META",
    date: "2026-10-21",
    status: "confirmed",
    source:
      'IR: investor.atmeta.com "Meta to Announce Third Quarter 2026 Results" (2026-10-12) — after the close Wed Oct 21, call 1:30pm PT; read first-hand 2026-10-15',
    ledgerId: "meta-2026-10-28-print",
  },
  {
    symbol: "AMZN",
    date: "2026-10-29",
    status: "confirmed",
    source:
      'IR: press.aboutamazon.com "Amazon.com to Webcast Third Quarter 2026 Financial Results Conference Call" (2026-10-15) — call Thu Oct 29 2:00pm PT; read first-hand 2026-10-17',
  },
  {
    symbol: "AAPL",
    date: "2026-11-02",
    status: "estimate",
    source:
      "8-K cadence · CAL: Nasdaq calls 2026-11-02 the company's date (checked 2026-10-19) — a move off 2026-10-29, so held as an estimate until an IR read",
    window: { start: "2026-10-29", end: "2026-11-02" },
    ledgerId: "aapl-2026-10-29-print",
  },
  {
    symbol: "CRWV",
    date: "2026-11-10",
    status: "estimate",
    source: "8-K cadence off 2026-08-11 midday print",
    window: { start: "2026-11-09", end: "2026-11-16" },
  },
  {
    // Q4 FY27, by the same cadence: Q4 has filed 2025-02-26 and 2026-02-25 (EDGAR Item 2.02).
    symbol: "NVDA",
    date: "2027-02-24",
    status: "estimate",
    source: "EST: EDGAR Item 2.02 Q4 cadence (2025-02-26, 2026-02-25)",
    window: { start: "2027-02-17", end: "2027-03-03" },
  },
  {
    // Q4 2026. CRWV's one Q4 filed 2026-02-26; its quarters have drifted a week either way
    // (Q1 2025-05-14 vs 2026-05-07), so the window is two weeks wide. Without a next row on file,
    // nothing after the November print could be shown to clear a print (#4642 slice 5).
    symbol: "CRWV",
    date: "2027-02-25",
    status: "estimate",
    source: "EST: 8-K cadence (Q4 filed 2026-02-26; Q1 drifted 2025-05-14 → 2026-05-07)",
    window: { start: "2027-02-18", end: "2027-03-05" },
  },
  {
    symbol: "MU",
    date: "2026-09-30",
    status: "confirmed",
    source:
      'IR: investors.micron.com press release "Micron Technology to Report Fiscal Fourth Quarter Results on September 30, 2026", dateline Aug 26 2026, names Wed Sep 30 2:30pm MT = 16:30 ET AMC, fetched 2026-09-05',
  },
  {
    // Q1 FY27. Micron's first quarter has filed on the third Wednesday of December three years
    // running (EDGAR Item 2.02), which is 12-16 this year; its Q4 slipped a week (09-23 → 09-30),
    // so the window runs to the Wednesday after. No IR notice yet as of 2026-11-03 (#6773).
    symbol: "MU",
    date: "2026-12-17",
    status: "estimate",
    source:
      "EST: EDGAR Item 2.02 Q1 cadence (2023-12-20, 2024-12-18, 2025-12-17); Nasdaq shows the same day as Zacks' algorithmic guess, not a company date (checked 2026-11-03) · CAL: Nasdaq calls 2026-12-17 the company's date (checked 2026-12-14) — a move off 2026-12-16, so held as an estimate until an IR read",
    window: { start: "2026-12-14", end: "2026-12-23" },
    ledgerId: "mu-2026-12-16-print",
  },
  {
    // Q3 2026. NBIS files results on a 6-K, not an 8-K (docs/research/intraday-dip-bounce-2026-10.md).
    symbol: "NBIS",
    date: "2026-11-12",
    status: "confirmed",
    source:
      'IR: nebius.com/newsroom "Nebius Group announces date of third quarter 2026 results and conference call" (2026-10-30) — results Thu Nov 12 BEFORE market open, call 8:00am ET; read first-hand 2026-11-03',
  },
  {
    symbol: "GOOG",
    date: "2027-01-27",
    status: "estimate",
    source:
      "EST: auto cadence — 13 weeks after the 2026-10-28 print (confirm-print-dates, 2026-12-07); unconfirmed",
    window: { start: "2027-01-20", end: "2027-02-10" },
  },
  {
    // Written 2026-12-07 dated 12-02, already past, by the fill rule #8987 fixed; the research lane
    // closed that id out as VOID (avgo-2026-12-02-print), so this row takes a fresh id on purpose.
    // Broadcom's own release listing names Wed Dec 9 too (read 2026-12-07; its IR page 403s).
    symbol: "AVGO",
    date: "2026-12-09",
    status: "confirmed",
    source:
      'CAL: Nasdaq earnings date (api.nasdaq.com/api/analyst/AVGO/earnings-date) says "expected", Zacks\' confirmed-date wording, checked 2026-12-07 — after market close',
  },
  {
    // Written 2026-12-07 as an 11-27 estimate by the fill rule #8987 fixed; MRVL had reported 12-01.
    symbol: "MRVL",
    date: "2026-12-01",
    status: "confirmed",
    source:
      "CAL: Nasdaq earnings-surprise table — fiscal quarter ending Oct 2026 reported 12/1/2026 (read 2026-12-07)",
  },
  {
    symbol: "NBIS",
    date: "2027-02-11",
    status: "estimate",
    source:
      "EST: auto cadence — 13 weeks after the 2026-11-12 print (confirm-print-dates, 2026-12-07); unconfirmed",
    window: { start: "2027-02-04", end: "2027-02-25" },
  },
  {
    symbol: "MSFT",
    date: "2027-01-27",
    status: "estimate",
    source:
      "EST: auto cadence — 13 weeks after the 2026-10-28 print (confirm-print-dates, 2026-12-07); unconfirmed",
    window: { start: "2027-01-20", end: "2027-02-10" },
  },
  {
    symbol: "AMZN",
    date: "2027-01-28",
    status: "estimate",
    source:
      "EST: auto cadence — 13 weeks after the 2026-10-29 print (confirm-print-dates, 2026-12-07); unconfirmed",
    window: { start: "2027-01-21", end: "2027-02-11" },
  },
  {
    symbol: "META",
    date: "2027-01-20",
    status: "estimate",
    source:
      "EST: auto cadence — 13 weeks after the 2026-10-21 print (confirm-print-dates, 2026-12-07); unconfirmed",
    window: { start: "2027-01-13", end: "2027-02-03" },
  },
  {
    symbol: "MRVL",
    date: "2027-03-02",
    status: "estimate",
    source:
      "EST: auto cadence — 13 weeks after the 2026-12-01 print (confirm-print-dates, 2026-12-07); unconfirmed",
    window: { start: "2027-02-23", end: "2027-03-16" },
  },
  {
    symbol: "AVGO",
    date: "2027-03-10",
    status: "estimate",
    source:
      "EST: auto cadence — 13 weeks after the 2026-12-09 print (confirm-print-dates, 2026-12-14); unconfirmed",
    window: { start: "2027-03-03", end: "2027-03-24" },
  },
  {
    symbol: "MU",
    date: "2027-03-18",
    status: "estimate",
    source:
      "EST: auto cadence — 13 weeks after the 2026-12-17 print (confirm-print-dates, 2026-12-24); unconfirmed",
    window: { start: "2027-03-11", end: "2027-04-01" },
  },
];

/** ET wall-clock "HH:MM" for an ISO timestamp — the whole market day is anchored on ET. */
export const etTimeOf = (iso: string): string =>
  new Date(iso).toLocaleTimeString("sv-SE", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
  });

/** UTC date-only (YYYY-MM-DD) of an ISO timestamp. */
const dateOf = (iso: string): string => iso.slice(0, 10);

/** Whole calendar days from `asOfIso`'s UTC date to `date` (negative = past). */
export function daysUntil(asOfIso: string, date: string): number {
  const ms = Date.parse(`${date}T00:00:00Z`) - Date.parse(`${dateOf(asOfIso)}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/**
 * Trading sessions from `asOfIso`'s ET market day to `date`: 0 on `date` itself, 20 on the session
 * the research calls D-20. A weekend or holiday reads as the session before it — Saturday after
 * D-20 is still D-20 — which is how NVDA-CALL-SPREAD's date comparisons place it too.
 */
export function sessionsUntil(asOfIso: string, date: string): number {
  return sessionsBetween(marketDayKey(asOfIso), date);
}

/** The symbol's next upcoming print (today counts as upcoming — the print is after the close). */
export function nextPrint(
  symbol: string,
  asOfIso: string,
  prints: readonly EarningsPrint[] = UPCOMING_PRINTS,
): EarningsPrint | undefined {
  return prints
    .filter((p) => p.symbol === symbol && daysUntil(asOfIso, p.date) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

/**
 * The print that already happened within the last `daysBack` calendar days (yesterday or
 * earlier — day D itself still counts as upcoming). The post-print hygiene question: a playbook
 * position that somehow survived its print must be exited, not silently carried.
 */
export function recentPrint(
  symbol: string,
  asOfIso: string,
  daysBack: number,
  prints: readonly EarningsPrint[] = UPCOMING_PRINTS,
): EarningsPrint | undefined {
  return prints.find((p) => {
    if (p.symbol !== symbol) {
      return false;
    }
    const days = daysUntil(asOfIso, p.date);
    return days < 0 && days >= -daysBack;
  });
}

/**
 * The days a print could plausibly land on: an estimate's researched `window` when it has one,
 * else its one date. The SAFETY reading of a row — the date policy says an estimate may only
 * widen a safety window, and its window is exactly that widening.
 */
export function printSpan(print: EarningsPrint): { readonly start: string; readonly end: string } {
  return print.status === "estimate" && print.window
    ? print.window
    : { start: print.date, end: print.date };
}

/**
 * The symbol's next print that may still be AHEAD — an estimate stays live until its whole window
 * has passed, not just its point date. This is the safety question ("could the print still be in
 * front of me?"); `nextPrint` stays the display question ("which date do we show?"). Before
 * #4646 the S2 guard asked the display question, so a bot buying CRWV on 11-12 — after the
 * 11-10 estimate, inside its 11-09..11-16 window — was not protected at all.
 */
export function nextPrintRisk(
  symbol: string,
  asOfIso: string,
  prints: readonly EarningsPrint[] = UPCOMING_PRINTS,
): EarningsPrint | undefined {
  return prints
    .filter((p) => p.symbol === symbol && daysUntil(asOfIso, printSpan(p).end) >= 0)
    .sort((a, b) => printSpan(a).start.localeCompare(printSpan(b).start))[0];
}

/**
 * The print an option on `symbol` expiring `expiration` may live through, or undefined: the next
 * print still possibly ahead whose FIRST plausible day falls on or before the expiration (same-day
 * counts, the release comes after the close). The chain's per-expiry ⚡ reads this, not
 * `nextPrint`, because a cadence fill whose date passed is dated on its window's LAST day (#8987):
 * keyed on that date, an expiry inside the window (AVGO's 12-11 against 11-25..12-16) lost its
 * mark while the print could still land before it (#9083). An estimate only ever widens.
 */
export function printBeforeExpiry(
  symbol: string,
  expiration: string,
  asOfIso: string,
  prints: readonly EarningsPrint[] = UPCOMING_PRINTS,
): EarningsPrint | undefined {
  const risk = nextPrintRisk(symbol, asOfIso, prints);
  return risk && printSpan(risk).start <= expiration ? risk : undefined;
}

/** The days an option on `print.symbol` must not be open across — see `optionPrintBlackout`. */
export interface PrintBlackout {
  readonly start: string;
  readonly end: string;
  readonly print: EarningsPrint;
}

/**
 * The earliest print blackout still live for `symbol`: `[printSpan.start, nextSession(printSpan.end)]`
 * — an estimate's whole window counts, plus the session AFTER it, because a print after the close
 * moves the stock on the next session (CRWV: window 11-09..11-16, blackout through 11-17). Computed
 * over every one of the symbol's rows, not `nextPrintRisk`, which would drop a print on that extra
 * session itself. "Today" is the ET market day. `undefined` = no print on file, so no expiry can be
 * shown to clear one: an option open refuses (`option-print-unknown`).
 */
export function optionPrintBlackout(
  symbol: string,
  asOfIso: string,
  prints: readonly EarningsPrint[] = UPCOMING_PRINTS,
): PrintBlackout | undefined {
  const today = marketDayKey(asOfIso);
  return prints
    .filter((p) => p.symbol === symbol)
    .map((p) => {
      const span = printSpan(p);
      return { start: span.start, end: nextSession(span.end), print: p };
    })
    .filter((b) => b.end >= today)
    .sort((a, b) => a.start.localeCompare(b.start))[0];
}
