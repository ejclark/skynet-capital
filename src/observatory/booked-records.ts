import { cachedDateTimeFormat } from "../domain/intl-format.js";
import { MARKET_TIMEZONE, marketDayKeyer } from "../domain/market-day.js";
import type { DraftLeg } from "../trading/draft-order.js";
import { draftPreview } from "../trading/draft-order-preview.js";
import { OPTION_MULTIPLIER, parseOccSymbol } from "../trading/option-symbols.js";
import type { RoundTrip, RoundTripLedger } from "../trading/round-trips.js";
import { lifecycleActivityId } from "./option-lifecycle-activity.js";
import { formatSigned, formatSignedPercent, plClass } from "./render-atoms.js";

/**
 * BOOKED-P/L RECORDS (#8285) — each account's biggest win and biggest loss on one close, and its
 * best and worst booking day, derived from the FIFO round-trip ledger and nothing else.
 *
 * Booked, never marked (the owner, 2026-11-24, after a $300k+ equity swing: "market move revolves
 * around the wrong metrics. This should be event based metrics; booked profit/loss"). So the input
 * is only the ledger's closed `trips`: an open lot, an equity sample or a capital flow (#4563) has
 * no way in, and a paper-balance top-up can never set a record.
 *
 * - **A single close is one closing order**, summed across every FIFO lot it closed, with its return
 *   blended on the cost of all of them — the same reading `realizedByOrder` gives the ledger rows.
 *   An expiry or assignment is not a close a member placed, so it never becomes a single-close
 *   record — whether it reached the ledger with no order id or with the lifecycle sweep's
 *   `lifecycle:` one (#9056).
 * - **A booking day** is the sum of every trip's realized result closed that US/Eastern calendar
 *   day, order id or not: the ledger did book it. The day totals add up to the ledger's realized
 *   total exactly — specced.
 * - **A spread closed in one multi-leg order is one close**: the caller hands in each leg order's
 *   parent (`parentOf`), so a winning short leg never stands in for a vertical that lost.
 * - **A spread's return is on what the spread cost, never on its legs' premiums added up** (#9186).
 *   A close mixing bought and written legs is a spread: a debit one is measured on its net debit
 *   (`premiumOut` in `option-book.ts`), a credit one on its max risk at expiry (`draftPreview`'s,
 *   the trade form's own number). Summing the legs counted a written leg's credit as cost: a debit
 *   vertical that tripled its $300 read +85.71% on $700. A credit spread whose max risk cannot be
 *   stated (legs on different expiries, an uncovered call) carries no return rather than a wrong one.
 * - **A ledger that is not the whole history says so** (#9186). When a sale had no buy on record
 *   (`truncated`: shares an assigned put delivered, which the fill ledger does not score yet, or
 *   shares bought before the record starts), its loss is missing from these records, so the view
 *   carries a `note` instead of letting "biggest loss" read as all-time.
 * - **No record without a result.** An account with no winning close shows no win record rather
 *   than a $0 one (a result that rounds to $0 is no result); with no closed trips there is no row.
 * - **A tie keeps the first close that set it** — a record is broken only by a strictly bigger one.
 * - Every figure is formatted here; the browser renders and never re-derives (the observatory
 *   doctrine). Each record carries a word and a sign, never hue alone (`docs/BRAND.md`).
 */

export type BookedRecordKind = "biggest-win" | "biggest-loss" | "best-day" | "worst-day";

export interface BookedRecord {
  readonly kind: BookedRecordKind;
  /** "Biggest win" · "Biggest loss" · "Best day" · "Worst day". */
  readonly label: string;
  /** Signed dollars: "+$900", "−$650". */
  readonly amount: string;
  readonly tone: "pos" | "neg" | "flat";
  /** The US/Eastern calendar day, `YYYY-MM-DD` — the key a "seen" ceremony would store. */
  readonly day: string;
  /** That day for display: "Nov 3, 2026". */
  readonly date: string;
  /** Single close only: its symbol (several joined by " / " for a multi-leg close). */
  readonly symbol?: string;
  /** Single close only: return on the cost of every lot it closed, "+20.00%". */
  readonly returnPct?: string;
  /** The unformatted dollars, for comparing a new record against the stored one. Never displayed. */
  readonly realized: number;
}

export interface BookedRecordsView {
  /** In display order: win, loss, best day, worst day — each present only when earned. */
  readonly records: readonly BookedRecord[];
  /** Present only when the ledger is not the whole history (`truncated`): says what is missing,
   *  so the records never claim to be all-time when a sale's loss could not be scored. */
  readonly note?: string;
}

/** What the records say when a sale had no buy on record. Plain words, no coined name. */
export const PARTIAL_HISTORY_NOTE =
  "Some shares were sold with no purchase on record (from an assigned option, or bought before this record starts), so their profit or loss is not in these records.";

/** One US/Eastern day's booked result. */
export interface BookingDay {
  readonly day: string;
  readonly realized: number;
}

interface Close {
  readonly realized: number;
  /** What the close's return is measured on; undefined when no honest figure exists. */
  readonly basis: number | undefined;
  readonly closedAt: string;
  readonly symbols: readonly string[];
}

const LABEL: Record<BookedRecordKind, string> = {
  "biggest-win": "Biggest win",
  "biggest-loss": "Biggest loss",
  "best-day": "Best day",
  "worst-day": "Worst day",
};

/** Every trip's realized result summed by the US/Eastern day it closed, oldest day first. */
export function bookingDays(
  trips: readonly RoundTrip[],
  timezone: string = MARKET_TIMEZONE,
): BookingDay[] {
  const dayOf = marketDayKeyer(timezone);
  const totals = new Map<string, number>();
  for (const t of trips) {
    const day = dayOf(t.closedAt);
    totals.set(day, (totals.get(day) ?? 0) + t.realized);
  }
  return [...totals]
    .map(([day, realized]) => ({ day, realized }))
    .sort((a, b) => a.day.localeCompare(b.day));
}

/** Trips grouped by closing order, in ledger order. A trip no member's order closed is left out:
 *  one with no order id, or one the lifecycle sweep journaled under its `lifecycle:<activity id>`
 *  (`lifecycleOrderId`) — every expiry and assignment in the durable ledger carries one (#9056).
 *  A leg of a multi-leg order groups under its parent (`parentOf`), so a spread close is one close. */
function closesOf(trips: readonly RoundTrip[], parentOf?: ReadonlyMap<string, string>): Close[] {
  const byOrder = new Map<string, RoundTrip[]>();
  for (const t of trips) {
    if (!t.orderId || lifecycleActivityId(t.orderId) !== undefined) continue;
    const key = parentOf?.get(t.orderId) ?? t.orderId;
    const group = byOrder.get(key);
    if (group) group.push(t);
    else byOrder.set(key, [t]);
  }
  return [...byOrder.values()].map((group) => ({
    realized: group.reduce((sum, t) => sum + t.realized, 0),
    basis: costOf(group),
    closedAt: group.reduce((at, t) => (t.closedAt > at ? t.closedAt : at), ""),
    symbols: [...new Set(group.map((t) => t.symbol))],
  }));
}

/** Dollars a trip's lot was opened at: paid for a bought lot, received for a written one. */
const opened = (t: RoundTrip): number => t.entryPrice * t.quantity;

/**
 * What one close's return is measured on. Lots all one way (bought, or all written): their opening
 * dollars, the same blend `realizedByOrder` gives the ledger rows. Bought and written legs together
 * are a spread: its net debit when it cost money, its max risk when it took in a credit.
 */
function costOf(group: readonly RoundTrip[]): number | undefined {
  const written = group.some((t) => t.short);
  const bought = group.some((t) => !t.short);
  if (!(written && bought)) return group.reduce((sum, t) => sum + opened(t), 0);
  const netDebit = group.reduce((sum, t) => sum + (t.short ? -1 : 1) * opened(t), 0);
  return netDebit > 0 ? netDebit : creditMaxRisk(group);
}

/** A credit spread's max loss at expiry, from the trade form's own payoff math; undefined when the
 *  legs are not all options on one underlying and expiry, or the risk is unlimited or nil. */
function creditMaxRisk(group: readonly RoundTrip[]): number | undefined {
  const legs: DraftLeg[] = [];
  for (const [i, t] of group.entries()) {
    const parts = parseOccSymbol(t.symbol);
    if (!parts) return undefined;
    legs.push({
      id: String(i),
      underlying: parts.underlying,
      optionType: parts.type,
      strike: parts.strike,
      expiration: parts.expiration,
      action: t.short ? "sell" : "buy",
      contracts: t.quantity,
      limitPrice: t.entryPrice / OPTION_MULTIPLIER,
    });
  }
  const [first] = legs;
  if (
    !first ||
    legs.some((l) => l.underlying !== first.underlying || l.expiration !== first.expiration)
  ) {
    return undefined;
  }
  const { maxLoss } = draftPreview({ phase: "empty", legs, refusals: [], nextLegId: legs.length });
  return typeof maxLoss === "number" && maxLoss > 0 ? maxLoss : undefined;
}

/** The first item strictly beating every later one in `better`'s sense, among those `qualifies`. */
function pick<T>(
  items: readonly T[],
  qualifies: (t: T) => boolean,
  better: (a: T, b: T) => boolean,
): T | undefined {
  let best: T | undefined;
  for (const item of items) {
    if (!qualifies(item)) continue;
    if (!best || better(item, best)) best = item;
  }
  return best;
}

/** "2026-11-03" → "Nov 3, 2026". The key is already a calendar day, so it is read as UTC. */
function displayDate(day: string): string {
  return cachedDateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00.000Z`));
}

function closeRecord(
  kind: BookedRecordKind,
  close: Close,
  dayOf: (iso: string) => string,
): BookedRecord {
  const day = dayOf(close.closedAt);
  return {
    kind,
    label: LABEL[kind],
    amount: formatSigned(close.realized),
    tone: plClass(close.realized),
    day,
    date: displayDate(day),
    symbol: close.symbols.join(" / "),
    ...(close.basis === undefined
      ? {}
      : {
          returnPct: formatSignedPercent(
            close.basis > 0 ? (close.realized / close.basis) * 100 : 0,
          ),
        }),
    realized: close.realized,
  };
}

function dayRecord(kind: BookedRecordKind, d: BookingDay): BookedRecord {
  return {
    kind,
    label: LABEL[kind],
    amount: formatSigned(d.realized),
    tone: plClass(d.realized),
    day: d.day,
    date: displayDate(d.day),
    realized: d.realized,
  };
}

/** The four booked-P/L records for one account, from its closed round trips only, with a note
 *  when the ledger says it is not the whole history (`truncated`). */
export function bookedRecords(
  ledger: Pick<RoundTripLedger, "trips"> & Partial<Pick<RoundTripLedger, "truncated">>,
  opts: { readonly parentOf?: ReadonlyMap<string, string>; readonly timezone?: string } = {},
): BookedRecordsView {
  const timezone = opts.timezone ?? MARKET_TIMEZONE;
  const dayOf = marketDayKeyer(timezone);
  const closes = closesOf(ledger.trips, opts.parentOf);
  const days = bookingDays(ledger.trips, timezone);
  const win = pick(
    closes,
    (c) => Math.round(c.realized) > 0,
    (a, b) => a.realized > b.realized,
  );
  const loss = pick(
    closes,
    (c) => Math.round(c.realized) < 0,
    (a, b) => a.realized < b.realized,
  );
  const best = pick(
    days,
    (d) => Math.round(d.realized) > 0,
    (a, b) => a.realized > b.realized,
  );
  const worst = pick(
    days,
    (d) => Math.round(d.realized) < 0,
    (a, b) => a.realized < b.realized,
  );
  const records: BookedRecord[] = [];
  if (win) records.push(closeRecord("biggest-win", win, dayOf));
  if (loss) records.push(closeRecord("biggest-loss", loss, dayOf));
  if (best) records.push(dayRecord("best-day", best));
  if (worst) records.push(dayRecord("worst-day", worst));
  return ledger.truncated ? { records, note: PARTIAL_HISTORY_NOTE } : { records };
}
