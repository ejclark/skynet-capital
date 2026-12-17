import {
  daysUntil,
  type EarningsPrint,
  printEventId,
  printSpan,
} from "../domain/earnings-calendar.js";
import { isSession, nextSession } from "../domain/market-calendar.js";

/**
 * Keeping the earnings calendar current (#4479): the pure half of `confirm-print-dates`.
 *
 * S1-NVDA and G1-GOOG enter only on a `confirmed` print, so a stale table silently arms them to do
 * nothing. Two jobs keep it fresh, both writing only the checked-in, reviewed table:
 *   - CONFIRM — ask Nasdaq's earnings-date page about each near estimate and flip it to `confirmed`
 *     (a `CAL:` source) only when it calls the estimate's own date the company's, never Zacks'
 *     algorithmic guess. Two sources agreeing (our cadence and the company's word) is a confirm.
 *   - MOVE — a company date OFF the estimate is a single source against ours, so it is not flipped:
 *     the row's `date` moves to the announced day (what every display shows), it stays an
 *     `estimate` (entries stay closed), its window covers both days (both stay guarded), and its
 *     `ledgerId` keeps the research id it was opened under (#5714). It is then held for an IR read:
 *     a later run that finds the same day does not confirm it on its own.
 *   - NEEDS IR — every company-dated answer the run does not turn into a confirmation (a move, a
 *     held move, a date too far off to be this print, a date already past, a window-end fill dated
 *     back once the source names next quarter: #9199, or moved to the day Nasdaq's earnings-surprise
 *     table says the company reported inside its window, once the date page names none: #9296) is
 *     reported by name and sets the `needs-ir` outcome, so no answer is dropped without a word.
 *   - FILL — a playbook or campaign symbol with no print in the next ~100 days gets its next one
 *     estimated from cadence, on a session (#8252: the edition's census found AVGO and MRVL with
 *     no next row, because only playbook symbols were filled). An estimate only ever WIDENS a safety window and never opens an entry (the date
 *     policy in earnings-calendar.ts), so a rough cadence guess is the safe direction.
 *
 * LOUD FAILURE: a run where every fetch failed checked nothing, and must exit non-zero — reading a
 * blocked source as "nothing new" is how a broken calendar passes for a clean one. So must a run
 * that could not check a playbook symbol (S1-NVDA, G1-GOOG): those are the prints this exists for.
 * An answer the source sent but we could not read (an error inside a 200, wording we do not know)
 * is a failure too, never "not announced".
 *
 * The network, sleep and file I/O are injected so specs pin every rule offline.
 */

/**
 * Nasdaq's per-symbol earnings-date answer, read for the one thing that matters: is the date the
 * company's, or Zacks' guess? Its text says "is expected* to report earnings on MM/DD/YYYY" for a
 * confirmed date and "is estimated to report … derived from an algorithm" for a guess (checked
 * 2026-10-19: META and MSFT read "expected" on their IR dates; NVDA/CRWV/AVGO "estimated"). The
 * by-date calendar the script used to scan lists both kinds identically, so it "confirmed" NVDA's
 * Nov 18 guess — the false positive this reader exists to refuse. A date in wording we do not
 * recognise is a guess; no wording we recognise at all is a failure (`ok: false`).
 */
export interface Announcement {
  /** `false` = the source never answered, which is not the same as "not announced yet". */
  readonly ok: boolean;
  readonly date?: string;
  readonly confirmed: boolean;
  /** "after market close" | "before market open", when the source says. */
  readonly time?: string;
}

export type FetchAnnouncement = (symbol: string) => Promise<Announcement>;

/** Nasdaq's wording when Zacks has no date at all — the one honest "not announced". */
const NO_DATE = /ha(?:s not|sn't) provided us with the upcoming earnings report date/;

/**
 * Read Nasdaq's `reportText` into an announcement. Only the "expected*" wording confirms; text that
 * neither carries a date nor says there is none is unread, so `ok: false` — a change in Nasdaq's
 * wording must stop the run loudly, not quietly stop every confirmation.
 */
export function parseReportText(text: string): Announcement {
  const confirmed = text.match(
    /is expected\* to report earnings on\s+(\d{2})\/(\d{2})\/(\d{4})\s*(after market close|before market open)?/,
  );
  if (confirmed && !/derived from an algorithm/.test(text)) {
    const [, mm, dd, yyyy, time] = confirmed;
    return { ok: true, date: `${yyyy}-${mm}-${dd}`, confirmed: true, ...(time ? { time } : {}) };
  }
  const guess = text.match(/to report earnings on\s+(\d{2})\/(\d{2})\/(\d{4})/);
  if (guess) return { ok: true, date: `${guess[3]}-${guess[1]}-${guess[2]}`, confirmed: false };
  return NO_DATE.test(text) ? { ok: true, confirmed: false } : { ok: false, confirmed: false };
}

/**
 * The days a company has already reported, from Nasdaq's earnings-surprise table (#9296). Once a
 * company reports, the earnings-date page above stops naming the print: it answers no date, or
 * Zacks' next-quarter guess (MRVL and AVGO both read "no date" on 2026-12-10, after their 12-01 and
 * 12-09 prints). The surprise table still lists each past quarter's `dateReported`, a print that
 * happened, never a guess. `ok: false` = the source never answered, not "nothing reported".
 */
export interface Reported {
  readonly ok: boolean;
  readonly dates: readonly string[];
}

export type FetchReported = (symbol: string) => Promise<Reported>;

/** The table's `dateReported` cells ("12/1/2026") as ISO days; a cell in any other shape is skipped. */
export function parseSurpriseTable(rows: readonly { dateReported?: unknown }[]): string[] {
  const dates: string[] = [];
  for (const row of rows) {
    const m =
      typeof row.dateReported === "string" &&
      row.dateReported.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) dates.push(`${m[3]}-${m[1]?.padStart(2, "0")}-${m[2]?.padStart(2, "0")}`);
  }
  return dates;
}

/** A confirmation: the row as it is on file, and what it becomes. */
export interface PrintUpdate {
  readonly from: EarningsPrint;
  readonly to: EarningsPrint;
}

/** A company-dated answer the run did not turn into a confirmation — it waits for an IR read. */
export interface NeedsIr {
  readonly print: EarningsPrint;
  /** The day the source calls the company's. */
  readonly said: string;
  /**
   * `moved` — this run moved the row to it; `held` — the row already moved there once, so one
   * source is not enough to confirm it; `far` — too far off the estimate to be the same print;
   * `past` — the day has gone while the estimate's window has not; `behind` — a fill dated on its
   * window's last day, the source naming next quarter, so it was dated back on its cadence day (#9199);
   * `reported` — such a fill the source gave no company date for, moved to the day the earnings-surprise
   * table says the company reported inside its window (#9296).
   */
  readonly why: "moved" | "held" | "far" | "past" | "behind" | "reported";
}

export interface ConfirmResult {
  /**
   * Most urgent first: `unreachable` — every fetch failed; `needs-ir` — the source gave a company
   * date the run did not confirm; `found` — confirmations only; `none` — checked, nothing to do.
   */
  readonly outcome: "unreachable" | "needs-ir" | "found" | "none";
  readonly attempts: number;
  readonly failures: number;
  /** The symbols whose fetch failed or could not be read, by name. */
  readonly failed: readonly string[];
  readonly updates: readonly PrintUpdate[];
  readonly needsIr: readonly NeedsIr[];
  readonly checked: readonly EarningsPrint[];
}

/** Mega-cap IR rarely announces a call more than ~4–5 weeks out; checking further is a near-certain miss. */
const CONFIRM_LOOKAHEAD_DAYS = 35;
/** A confirmed date this far off the estimate is the same quarter moved (META moved 7); a quarter is 91. */
const SAME_PRINT_DAYS = 14;
/** EARS 1: a playbook symbol with nothing on file this far ahead gets a cadence estimate. */
const FILL_LOOKAHEAD_DAYS = 100;
/** One quarter, in whole weeks, so the estimate keeps the print's weekday. */
const CADENCE_DAYS = 91;
/** The fill's honest window: a week early, two late — Q4 prints tend to land later than a quarter on. */
const FILL_WINDOW = { before: 7, after: 14 } as const;
/** A cadence fill this close to a row already on file is that row, not a missing print. */
const FILL_DEDUPE_DAYS = 21;
/** A fetch that has not answered in this long is a failure, not a wait (the 2026-10-02 run sat ~3 minutes). */
const FETCH_TIMEOUT_MS = 15_000;

const shift = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const at = (today: string): string => `${today}T00:00:00Z`;

/** The move note a run appends to a row's source — stripped before a second move appends its own. */
const MOVE_NOTE = " · CAL: Nasdaq calls ";

/**
 * An estimate this automation already moved (its source carries the move note). One source moved
 * it, so that source agreeing with itself the next day is not a confirmation. A move made by hand
 * from research is not caught here: there our research and the source agree, which is a confirm.
 */
const movedByRun = (p: EarningsPrint): boolean => p.source.includes(MOVE_NOTE);

/** The note a fill born past-dated carries, naming the cadence date it was moved off (#8987). */
const PASSED_NOTE = / put it on (\d{4}-\d{2}-\d{2}), already past with its window open/;

/**
 * The day the next quarter's cadence steps from (#9083). A fill born past-dated (#8987) is dated on
 * its window's LAST day, a display date its source says cadence never chose ("put it on <day>").
 * Stepping from that date shifted AVGO's next quarter 14 days late: 12-16 + 13 weeks = 03-17, its
 * window 03-10..03-31, leaving a real print near 03-03 outside the S2 guard and the option
 * blackout. So such a row chains from the cadence date it recorded; every other row from its date,
 * a row the confirm half moved included (its date is then the company's word, not a display date).
 * Not "confirmed rows only": AVGO's 09-02 is an `estimate` too (a company PR, its IR fetch
 * blocked), and skipping it would leave AVGO with no base at all.
 */
const cadenceAnchor = (p: EarningsPrint): string => bornPast(p) ?? p.date;

/** A fill born past-dated and not yet moved: the cadence date it was moved off, else undefined. */
const bornPast = (p: EarningsPrint): string | undefined =>
  p.status === "estimate" && !movedByRun(p) ? p.source.match(PASSED_NOTE)?.[1] : undefined;

/** The estimates worth checking today: still ahead (window included) and inside the lookahead. */
export function confirmCandidates(
  prints: readonly EarningsPrint[],
  today: string,
  lookaheadDays: number = CONFIRM_LOOKAHEAD_DAYS,
): EarningsPrint[] {
  return prints.filter(
    (p) =>
      p.status === "estimate" &&
      daysUntil(at(today), printSpan(p).end) >= 0 &&
      daysUntil(at(today), p.date) <= lookaheadDays,
  );
}

/**
 * Ask the source about each candidate's symbol (once per symbol). An estimate it calls the
 * company's on the estimate's own date is confirmed; a company date anywhere else is a move or a
 * refusal, and either way it lands in `needsIr` so the run says so.
 */
export async function runConfirm(
  prints: readonly EarningsPrint[],
  today: string,
  fetchSymbol: FetchAnnouncement,
  fetchReported?: FetchReported,
): Promise<ConfirmResult> {
  const checked = confirmCandidates(prints, today);
  const memo = new Map<string, Announcement>();
  const ask = async (symbol: string): Promise<Announcement> => {
    const known = memo.get(symbol) ?? (await fetchSymbol(symbol));
    memo.set(symbol, known);
    return known;
  };
  const reportedMemo = new Map<string, Reported>();
  const askReported = async (symbol: string, read: FetchReported): Promise<Reported> => {
    const known = reportedMemo.get(symbol) ?? (await read(symbol));
    reportedMemo.set(symbol, known);
    return known;
  };

  const updates: PrintUpdate[] = [];
  const needsIr: NeedsIr[] = [];
  for (const print of checked) {
    const said = await ask(print.symbol);
    const span = printSpan(print);
    // A WINDOW-END FILL THE SOURCE NAMES NO COMPANY DATE FOR (#9296). After a company reports,
    // the earnings-date page answers no date or Zacks' next-quarter guess, never "expected*", so
    // the #9199 correction below never saw MRVL's real 12-11 row. The surprise table's reported
    // day inside the window is this print: move there, window kept, as the in-window move does.
    // No report inside the window yet means the print may still be ahead: the row is left alone.
    const cadence = bornPast(print);
    if (said.ok && !said.confirmed && cadence && fetchReported) {
      const reported = await askReported(print.symbol, fetchReported);
      const day = reported.dates
        .filter((d) => d >= span.start && d <= span.end && d <= today)
        .sort()
        .at(-1);
      if (day) {
        updates.push({
          from: print,
          to: {
            symbol: print.symbol,
            date: day,
            status: "estimate",
            source: `${print.source}${MOVE_NOTE}${day} the day the company reported (earnings-surprise table, api.nasdaq.com/api/company/${print.symbol}/earnings-surprise, checked ${today}) — inside this window, so moved there as an estimate, window kept, until an IR read`,
            window: span,
            ledgerId: printEventId(print),
          },
        });
        needsIr.push({ print, said: day, why: "reported" });
      }
      continue;
    }
    if (!(said.ok && said.confirmed && said.date)) continue;
    const hold = (why: NeedsIr["why"]): void => {
      needsIr.push({ print, said: said.date as string, why });
    };
    // A FILL BORN PAST-DATED (#9199) carries a display date, its window's last day, that cadence
    // never chose, so the `past` and `far` rules below, measured from that date, refuse the two
    // answers that settle it. MRVL, 12-08: the 12-11 fill held both Nasdaq's 12-01 (past) and its
    // 03-02 (far), and the row kept calling a print that happened on 12-01 still to come.
    //   - a company date inside the window, past or not, is this print: the move below takes it;
    //   - one past the window by more than a same-print miss is next quarter's, so this window's
    //     print is behind us: date it back on its cadence day (the reading before #8987, true here),
    //     keeping the window so S2 and the option blackout guard exactly as long as before.
    const inWindow = said.date >= span.start && said.date <= span.end;
    if (cadence && !inWindow && daysUntil(at(print.date), said.date) > SAME_PRINT_DAYS) {
      updates.push({
        from: print,
        to: {
          symbol: print.symbol,
          date: cadence,
          status: "estimate",
          source: `${print.source}${MOVE_NOTE}${said.date} the company's date (checked ${today}) — the next quarter's, so the print this window held is behind us: dated back on its cadence day ${cadence}, window kept, until an IR read`,
          window: span,
          ledgerId: printEventId(print),
        },
      });
      hold("behind");
      continue;
    }
    const thisPrint = cadence !== undefined && inWindow;
    if (!thisPrint && daysUntil(at(today), said.date) < 0) {
      hold("past");
      continue;
    }
    if (!thisPrint && Math.abs(daysUntil(at(print.date), said.date)) > SAME_PRINT_DAYS) {
      hold("far");
      continue;
    }
    if (said.date === print.date) {
      if (movedByRun(print)) {
        hold("held");
        continue;
      }
      updates.push({
        from: print,
        to: {
          symbol: print.symbol,
          date: print.date,
          status: "confirmed",
          source: `CAL: Nasdaq earnings date (api.nasdaq.com/api/analyst/${print.symbol}/earnings-date) says "expected", Zacks' confirmed-date wording, checked ${today}${said.time ? ` — ${said.time}` : ""}`,
          ...(print.ledgerId ? { ledgerId: print.ledgerId } : {}),
        },
      });
      continue;
    }
    updates.push({
      from: print,
      to: {
        symbol: print.symbol,
        date: said.date,
        status: "estimate",
        source: `${print.source.split(MOVE_NOTE)[0]}${MOVE_NOTE}${said.date} the company's date (checked ${today}) — a move off ${print.date}, so held as an estimate until an IR read`,
        window: {
          start: said.date < span.start ? said.date : span.start,
          end: said.date > span.end ? said.date : span.end,
        },
        ledgerId: printEventId(print),
      },
    });
    hold("moved");
  }

  const attempts = memo.size;
  const unanswered = [...memo.entries()].filter(([, a]) => !a.ok).map(([symbol]) => symbol);
  // A window-end fill whose surprise table could not be read went unchecked too (#9296): named, so
  // a blocked table never passes for "not reported yet".
  const tableUnread = [...reportedMemo.entries()]
    .filter(([, r]) => !r.ok)
    .map(([symbol]) => symbol);
  const failed = [...new Set([...unanswered, ...tableUnread])];
  const failures = failed.length;
  const outcome =
    attempts > 0 && unanswered.length === attempts
      ? "unreachable"
      : needsIr.length > 0
        ? "needs-ir"
        : updates.length > 0
          ? "found"
          : "none";
  return { outcome, attempts, failures, failed, updates, needsIr, checked };
}

/**
 * EARS 3: a run that checked nothing must never read as a clean pass (exit 2), and nor may one that
 * could not check a `watched` symbol — a playbook's own print (exit 3). `needs-ir` exits 0: the
 * calendar is as safe as one source can make it, and the outcome line says what waits on a read.
 */
export const refreshExitCode = (
  result: Pick<ConfirmResult, "outcome" | "failed">,
  watched: readonly string[] = [],
): number => {
  if (result.outcome === "unreachable") return 2;
  return result.failed.some((symbol) => watched.includes(symbol)) ? 3 : 0;
};

export interface FetchDeps {
  readonly fetch: (url: string, init?: RequestInit) => Promise<Response>;
  readonly sleep: (ms: number) => Promise<void>;
  readonly timeoutMs?: number;
  readonly log: (line: string) => void;
}

/**
 * One Nasdaq API answer's `data`, or `undefined` once every attempt failed. The endpoints want
 * browser-like headers, are flaky under bursts (a run of ~8 rapid calls drew a 503), and can stall a
 * connection without answering — so every attempt carries a timeout and failures retry with backoff.
 * `what` names the read in the log ("MRVL", "MRVL earnings-surprise").
 */
async function nasdaqData(url: string, what: string, deps: FetchDeps): Promise<unknown> {
  const { log } = deps;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await deps.fetch(url, {
        signal: AbortSignal.timeout(deps.timeoutMs ?? FETCH_TIMEOUT_MS),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; skynet-capital research)",
          Accept: "application/json, text/plain, */*",
          Origin: "https://www.nasdaq.com",
          Referer: "https://www.nasdaq.com/",
        },
      });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const body = (await res.json()) as {
        data?: unknown;
        status?: { rCode?: number; bCodeMessage?: unknown } | null;
      };
      // Nasdaq reports its errors as HTTP 200 with `data: null` and the code in `status.rCode`
      // ("Symbol not exists" is rCode 400) — an error, never an empty answer.
      const rCode = body.status?.rCode;
      if (!body.data || (rCode !== undefined && rCode !== 200))
        throw new Error(
          `answered 200 with rCode ${rCode} ${JSON.stringify(body.status?.bCodeMessage ?? null)}`,
        );
      await deps.sleep(300); // polite between successful calls too
      return body.data;
    } catch (error) {
      log(`[confirm-print-dates] ${what} attempt ${attempt} failed: ${error}`);
      if (attempt < 3) await deps.sleep(attempt * 1000);
    }
  }
  log(`[confirm-print-dates] ${what}: giving up after 3 attempts.`);
  return undefined;
}

/** Nasdaq's earnings-date answer for one symbol; a persistent failure is `ok: false`. */
export async function fetchEarningsDate(symbol: string, deps: FetchDeps): Promise<Announcement> {
  const data = (await nasdaqData(
    `https://api.nasdaq.com/api/analyst/${symbol}/earnings-date`,
    symbol,
    deps,
  )) as { reportText?: string | null } | undefined;
  if (!data) return { ok: false, confirmed: false };
  const said = parseReportText(data.reportText ?? "");
  if (!said.ok)
    deps.log(
      `[confirm-print-dates] ${symbol}: reportText not in any wording we read — "${(data.reportText ?? "").slice(0, 160)}"`,
    );
  return said;
}

/**
 * The days one symbol reported, from Nasdaq's earnings-surprise table (#9296). A table with no rows
 * array is not one we can read: `ok: false`, never "nothing reported".
 */
export async function fetchReportedDates(symbol: string, deps: FetchDeps): Promise<Reported> {
  const data = (await nasdaqData(
    `https://api.nasdaq.com/api/company/${symbol}/earnings-surprise`,
    `${symbol} earnings-surprise`,
    deps,
  )) as { earningsSurpriseTable?: { rows?: unknown } | null } | undefined;
  const rows = data?.earningsSurpriseTable?.rows;
  if (!Array.isArray(rows)) {
    if (data)
      deps.log(`[confirm-print-dates] ${symbol}: earnings-surprise table has no rows we read.`);
    return { ok: false, dates: [] };
  }
  return { ok: true, dates: parseSurpriseTable(rows) };
}

/**
 * EARS 1: for each playbook or campaign symbol with no print in the next `lookaheadDays`, the next
 * estimate — 13 weeks on from its latest row on or before today (from the cadence date it recorded,
 * for a fill dated on its window's last day: `cadenceAnchor`, #9083), stepped on while its window is
 * wholly past (the table went stale), and moved to the next session when it lands on a closed day (#8252). A
 * cadence date already past with its window open is dated on the window's last day instead, so no
 * fill is ever written dated behind today (#8987). Skipped when
 * that estimate sits on top of a row already on file further out, or when the symbol has no row to
 * step from (a fund never reports).
 */
export function cadenceFills(
  prints: readonly EarningsPrint[],
  symbols: readonly string[],
  today: string,
  lookaheadDays: number = FILL_LOOKAHEAD_DAYS,
): EarningsPrint[] {
  const fills: EarningsPrint[] = [];
  for (const symbol of [...new Set(symbols)]) {
    const rows = prints.filter((p) => p.symbol === symbol);
    const covered = rows.some((p) => {
      const span = printSpan(p);
      return (
        daysUntil(at(today), span.end) >= 0 && daysUntil(at(today), span.start) <= lookaheadDays
      );
    });
    const base = rows
      .filter((p) => daysUntil(at(today), p.date) <= 0)
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    if (covered || !base) continue;
    const anchor = cadenceAnchor(base);

    let cadence = shift(anchor, CADENCE_DAYS);
    // Step on past only while the estimate's whole window is behind today: a date just gone by with
    // its window still open may not have printed yet (AVGO, 2026-12-07: stepping by the date alone
    // jumped 12-02 to 03-03 and dropped the ~Dec 10 print from its option blackout).
    while (daysUntil(at(today), shift(cadence, FILL_WINDOW.after)) < 0)
      cadence = shift(cadence, CADENCE_DAYS);
    // A company reports on a session: 13 weeks from MRVL's 08-27 lands on Thanksgiving (#8252).
    if (!isSession(cadence)) cadence = nextSession(cadence);
    const window = {
      start: shift(cadence, -FILL_WINDOW.before),
      end: shift(cadence, FILL_WINDOW.after),
    };
    // NEVER BORN PAST-DATED (#8987). A cadence date already behind today, its window still open, is
    // a print the table does not know happened. Every reader keyed on `date` would take it as one
    // that did: event-scan dispatched a close-out of AVGO's 12-02 the day the row was written, and
    // `nextPrint` showed "No earnings date on file" two days before the real 12-09. So the row is
    // dated on the window's last day, the one date that stays ahead for as long as the window is
    // open: the date-keyed readers then agree with the window-keyed guards (S2, the option
    // blackout) about when the print is behind us. The window still starts where cadence put it,
    // so the safety reading is unchanged; the confirm half moves the date once the company names it.
    const passed = daysUntil(at(today), cadence) < 0;
    let date = passed ? window.end : cadence;
    if (!isSession(date)) date = nextSession(date);
    const onFile = rows.some((p) => Math.abs(daysUntil(at(p.date), date)) <= FILL_DEDUPE_DAYS);
    if (onFile) continue;

    // Never name a shifted estimate as a print that happened (#9083): say whose cadence date it is.
    const after =
      anchor === base.date
        ? `the ${base.date} print`
        : `${anchor} (the cadence date behind the unconfirmed ${base.date} estimate)`;
    const why = passed
      ? ` put it on ${cadence}, already past with its window open, so dated on the window's last day`
      : "";
    fills.push({
      symbol,
      date,
      status: "estimate",
      source: `EST: auto cadence — 13 weeks after ${after}${why} (confirm-print-dates, ${today}); unconfirmed`,
      window: { start: window.start, end: date > window.end ? date : window.end },
    });
  }
  return fills;
}

/**
 * How long a playbook symbol may sit with nothing ahead of it after its last print (window
 * included) before the calendar counts as stale. The weekday refresh adds the cadence estimate the
 * first run after a print, so a week of nothing means the refresh is broken, not slow (#4479).
 */
export const STALE_GRACE_DAYS = 7;

/** A symbol the calendar has gone stale for: its last print (null = no row at all) and how long ago. */
export interface StaleSymbol {
  readonly symbol: string;
  readonly lastPrint: string | null;
  readonly daysWithoutNext: number | null;
}

/**
 * The freshness rule (#4479): each symbol with no row still ahead (its window counts) whose last
 * print ended more than `graceDays` ago, or that has no row at all. A symbol with any row ahead is
 * fresh whatever its status — an unconfirmed date is the roll call's to show (EARS 4), not this.
 */
export function staleSymbols(
  prints: readonly EarningsPrint[],
  symbols: readonly string[],
  today: string,
  graceDays: number = STALE_GRACE_DAYS,
): StaleSymbol[] {
  const stale: StaleSymbol[] = [];
  for (const symbol of [...new Set(symbols)]) {
    const rows = prints.filter((p) => p.symbol === symbol);
    if (rows.some((p) => daysUntil(at(today), printSpan(p).end) >= 0)) continue;
    const last = rows.sort((a, b) => printSpan(b).end.localeCompare(printSpan(a).end))[0];
    if (!last) {
      stale.push({ symbol, lastPrint: null, daysWithoutNext: null });
      continue;
    }
    const daysWithoutNext = -daysUntil(at(today), printSpan(last).end);
    if (daysWithoutNext > graceDays) stale.push({ symbol, lastPrint: last.date, daysWithoutNext });
  }
  return stale;
}

const ARRAY_MARKER = "export const UPCOMING_PRINTS: readonly EarningsPrint[] = [";

interface EntrySpan {
  readonly start: number;
  readonly end: number; // exclusive
  readonly text: string;
}

/** The `{...}` entries of the array literal, skipping braces inside strings and `//` comments. */
function entrySpans(source: string): { entries: EntrySpan[]; close: number } {
  const open = source.indexOf(ARRAY_MARKER);
  if (open === -1) throw new Error(`could not find "${ARRAY_MARKER}"`);
  const entries: EntrySpan[] = [];
  let depth = 0;
  let entryStart = -1;
  for (let i = open + ARRAY_MARKER.length; i < source.length; i++) {
    const ch = source[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      i++;
      while (i < source.length && source[i] !== ch) i += source[i] === "\\" ? 2 : 1;
    } else if (ch === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") i++;
    } else if (ch === "{") {
      if (depth === 0) entryStart = i;
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0)
        entries.push({ start: entryStart, end: i + 1, text: source.slice(entryStart, i + 1) });
    } else if (ch === "]" && depth === 0) {
      return { entries, close: i };
    }
  }
  throw new Error(`unterminated "${ARRAY_MARKER}"`);
}

const jsonLiteral = (s: string): string => JSON.stringify(s);

/** One row in the file's multi-line style, keeping any `//` comment the row it replaces carried. */
function serialize(p: EarningsPrint, comments: readonly string[] = []): string {
  const lines = [
    ...comments,
    `symbol: ${jsonLiteral(p.symbol)},`,
    `date: ${jsonLiteral(p.date)},`,
    `status: ${jsonLiteral(p.status)},`,
    `source: ${jsonLiteral(p.source)},`,
    ...(p.window
      ? [`window: { start: ${jsonLiteral(p.window.start)}, end: ${jsonLiteral(p.window.end)} },`]
      : []),
    ...(p.ledgerId ? [`ledgerId: ${jsonLiteral(p.ledgerId)},`] : []),
  ];
  return `{\n${lines.map((l) => `    ${l}`).join("\n")}\n  }`;
}

const field = (text: string, name: string): string | undefined =>
  text.match(new RegExp(`\\b${name}:\\s*"([^"]+)"`))?.[1];

/**
 * Rewrite `UPCOMING_PRINTS` in place: each update replaces exactly the row it came from (matched on
 * symbol AND date — NVDA has three rows), fills are appended before the closing bracket, and every
 * other byte of the file is left as it was. Run biome format afterwards for line width.
 */
export function rewriteCalendar(
  source: string,
  updates: readonly PrintUpdate[],
  fills: readonly EarningsPrint[],
): string {
  const { entries, close } = entrySpans(source);
  let out = source;
  if (fills.length > 0) {
    const added = fills.map((f) => `  ${serialize(f)},\n`).join("");
    out = `${out.slice(0, close)}${added}${out.slice(close)}`;
  }
  for (const entry of [...entries].reverse()) {
    const update = updates.find(
      (u) =>
        u.from.symbol === field(entry.text, "symbol") && u.from.date === field(entry.text, "date"),
    );
    if (!update) continue;
    const comments = entry.text
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.startsWith("//"));
    out = `${out.slice(0, entry.start)}${serialize(update.to, comments)}${out.slice(entry.end)}`;
  }
  return out;
}
