import { closesEntryOrderIdOf } from "../trading/close-order-id.js";
import { LIFECYCLE_STATUS } from "../trading/option-lifecycle.js";
import { contractMultiplier } from "../trading/option-symbols.js";
import type { TicketContext } from "../trading/order-ticket.js";
import type { PlaybookTagsByOrder } from "../trading/playbook-attribution.js";
import {
  matchRoundTrips,
  type RoundTrip,
  type RoundTripLedger,
  type TradeFill,
} from "../trading/round-trips.js";
import { escapeHtml } from "../ui/escape-html.js";
import {
  collapseActivity,
  recordsFromActivity,
  type TradeActivityRecord,
} from "./activity-store.js";
import type { ActivityView, ParticipantSnapshot } from "./participant-snapshot.js";
import { formatSignedPercent } from "./render-atoms.js";

/**
 * The adapter between the observatory's account snapshot and the pure trading layer. It exists so
 * `src/trading/*` stays free of any view type (fills in, trips out) and the views stay free of any
 * matching logic — the seam that lets the FIFO matcher be tested on fixtures with no broker shape
 * anywhere near it.
 */

/**
 * Only FILLED shares are trades. A submitted, cancelled, or rejected order is not history.
 *
 * Option fills arrive as a PER-SHARE premium against a contract count, so the premium is scaled to
 * per-contract dollars here — the same scaling `positionsFrom` applies to every per-share broker
 * price. Scaling the price rather than the quantity keeps `quantity` reading as contracts (what
 * the blotter says) while `realized`, `basis` and `returnPct` all come out in real dollars.
 * Without it a closed option trade reported 1/100th of its true P/L, and the positions tab and the
 * history tab contradicted each other about the same trade.
 */
/**
 * Lifecycle statuses that must never enter the FIFO round-trip matcher at all,
 * regardless of side/quantity: `OPEXC` (exercise converts a long option's value into stock — a
 * $0 close would misreport a value transfer as a wipeout) and `OPTRD` (a real settlement trade,
 * but this app hasn't confirmed its wire shape against a live account — see
 * `option-lifecycle.ts`'s module doc). Both still show up in the raw order-activity ledger with
 * their plain-language status; they simply carry no round-trip P/L.
 */
const LIFECYCLE_INFO_ONLY: ReadonlySet<string> = new Set([
  LIFECYCLE_STATUS.OPEXC,
  LIFECYCLE_STATUS.OPTRD,
]);

/**
 * Lifecycle statuses that DO close a leg: `OPEXP` (expired worthless) and
 * `OPASN` (assigned) both synthesize an honest $0 close. Marked `synthetic`, which makes them
 * directionless in the matcher — they close a bought lot or a WRITTEN one — and a safe
 * no-op when nothing is open, rather than a double-counted unmatched sell.
 */
const LIFECYCLE_SYNTHETIC_CLOSE: ReadonlySet<string> = new Set([
  LIFECYCLE_STATUS.OPEXP,
  LIFECYCLE_STATUS.OPASN,
]);

/**
 * `playbookTags` is optional and additive (#885) — a caller that has an autonomous audit trail
 * handy (`playbook-attribution.ts`'s `indexPlaybookTags`) can attach playbook attribution onto
 * each fill by its order id; a caller with none (or a row with no `orderId` at all, e.g. a
 * lifecycle-synthesized close) gets fills exactly as before. `orderId` itself never rides onto the
 * returned `TradeFill` — it exists on the broker row only long enough to look the tag up.
 */
export function fillsFrom(
  activity: readonly ActivityView[] | undefined,
  playbookTags?: PlaybookTagsByOrder,
): TradeFill[] {
  return (activity ?? [])
    .filter(
      (row) =>
        row.filledQuantity > 0 &&
        (row.side === "buy" || row.side === "sell") &&
        !LIFECYCLE_INFO_ONLY.has(row.status),
    )
    .map((row) => {
      const scale = contractMultiplier(row.symbol);
      const tag = row.orderId ? playbookTags?.get(row.orderId) : undefined;
      // A desk close stamped the buy it closes into its client order id (#5967); the matcher
      // books the sale against that buy first. Any other id (a bot's, none) names nothing.
      const closes = closesEntryOrderIdOf(row.clientOrderId);
      return {
        symbol: row.symbol,
        side: row.side as "buy" | "sell",
        quantity: row.filledQuantity,
        ...(row.price !== undefined ? { price: row.price * scale } : {}),
        at: row.at,
        ...(LIFECYCLE_SYNTHETIC_CLOSE.has(row.status) ? { synthetic: true } : {}),
        ...(row.status === LIFECYCLE_STATUS.OPASN ? { assigned: true } : {}),
        ...(tag?.playbookId ? { playbookId: tag.playbookId } : {}),
        ...(tag?.playbookMode ? { playbookMode: tag.playbookMode } : {}),
        ...(tag?.initiator ? { initiator: tag.initiator } : {}),
        ...(row.orderId ? { orderId: row.orderId } : {}),
        ...(closes ? { closesEntryOrderId: closes } : {}),
      };
    });
}

/**
 * The one activity feed a desk view should read: the durable trade ledger merged with the broker's
 * recent-order window, folded to one row per order. With no durable records the broker window
 * passes through untouched (exactly the pre-ledger behavior), so a deployment without the
 * activity store loses nothing — it just stays bounded by the broker's window.
 */
function mergedDeskActivity(
  snapshot: Pick<ParticipantSnapshot, "id" | "activity">,
  durable?: readonly TradeActivityRecord[],
): readonly ActivityView[] {
  if (!durable || durable.length === 0) return snapshot.activity ?? [];
  return collapseActivity([...durable, ...recordsFromActivity(snapshot.activity, snapshot.id)]);
}

/** A participant's closed-trade ledger — over the full durable record when one is supplied,
 *  else whatever fill window the snapshot holds. `playbookTags` (#885) is optional and additive —
 *  see `fillsFrom`. */
export function deskLedger(
  snapshot: Pick<ParticipantSnapshot, "id" | "activity">,
  durable?: readonly TradeActivityRecord[],
  playbookTags?: PlaybookTagsByOrder,
): RoundTripLedger {
  return matchRoundTrips(fillsFrom(mergedDeskActivity(snapshot, durable), playbookTags));
}

/**
 * Build a per-order realized-P/L map from a round-trip ledger, for joining onto activity rows.
 * A single closing order can trigger multiple round-trips (a sell that closes several FIFO lots),
 * so realized is summed and returnPct is blended as `Σrealized / Σbasis × 100` — the one number
 * that honestly reads "this close earned $X on $Y of cost." Trips without an `orderId` (lifecycle
 * closes that were never a real broker order) are excluded — they have no activity row to enrich.
 */
export function realizedByOrder(
  ledger: RoundTripLedger,
): ReadonlyMap<string, { readonly realized: number; readonly returnPct: number }> {
  const map = new Map<string, { realized: number; basis: number }>();
  for (const trip of ledger.trips) {
    if (!trip.orderId) continue;
    const existing = map.get(trip.orderId);
    const basis = trip.entryPrice * trip.quantity;
    if (existing) {
      existing.realized += trip.realized;
      existing.basis += basis;
    } else {
      map.set(trip.orderId, { realized: trip.realized, basis });
    }
  }
  const result = new Map<string, { readonly realized: number; readonly returnPct: number }>();
  for (const [orderId, { realized, basis }] of map) {
    result.set(orderId, {
      realized,
      returnPct: basis > 0 ? (realized / basis) * 100 : 0,
    });
  }
  return result;
}

/** What the round-trip matcher knows about how a ledger's orders pair up (#5317): the ledger shows
 *  a sale with the buy it closed, and a buy later sold as closed rather than open. */
export interface RoundTripLinks {
  /** A closing order's id → the trips it closed, the newest opening first. */
  readonly closes: ReadonlyMap<string, readonly RoundTrip[]>;
  /** An opening order's id → when its last lot closed. Only for an order with nothing still open:
   *  a buy partly sold is still open. */
  readonly closedOn: ReadonlyMap<string, string>;
}

/** The matcher's pairing, keyed by order id for the activity rows to read. A trip with no closing
 *  order id (an expiry the broker reported without one) still counts toward `closedOn`. */
export function roundTripLinks(ledger: RoundTripLedger): RoundTripLinks {
  const closes = new Map<string, RoundTrip[]>();
  const closedOn = new Map<string, string>();
  for (const trip of ledger.trips) {
    if (trip.orderId) {
      const list = closes.get(trip.orderId);
      if (list) list.push(trip);
      else closes.set(trip.orderId, [trip]);
    }
    const entry = trip.entryOrderId;
    if (entry && (closedOn.get(entry) ?? "") < trip.closedAt) closedOn.set(entry, trip.closedAt);
  }
  for (const lot of ledger.open) if (lot.entryOrderId) closedOn.delete(lot.entryOrderId);
  for (const list of closes.values()) list.sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  return { closes, closedOn };
}

/** The account state an order ticket is reviewed against. */
export function ticketContext(
  snapshot: ParticipantSnapshot,
  options: { tradingEnabled: boolean; isSelf: boolean; marketOpen?: boolean },
): TicketContext {
  return {
    cash: snapshot.cash,
    ...(snapshot.optionsBuyingPower !== undefined
      ? { optionsBuyingPower: snapshot.optionsBuyingPower }
      : {}),
    positions: snapshot.positions,
    // UNREAD IS NOT EMPTY (#8399): a failed broker read degrades to $0 cash, no positions and
    // `error` set; the error rides along so the option review says the read failed instead.
    ...(snapshot.error ? { accountUnread: true as const } : {}),
    tradingEnabled: options.tradingEnabled,
    isSelf: options.isSelf,
    ...(options.marketOpen !== undefined ? { marketOpen: options.marketOpen } : {}),
  };
}

/**
 * A per-share price, to the cent. Deliberately NOT the house `formatCurrency`, which rounds to
 * whole dollars: rounding is right for an equity total and wrong for a fill price — "$32" for a
 * $31.50 entry is a number the trader can't reconcile against their broker statement.
 */
export function formatPrice(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$${Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * A ratio rendered to two decimals, or an em-dash when the stat is unmeasurable. The rendering half
 * of the "null is not zero" invariant: a stat with no data must never reach the screen as `0.00`.
 */
export function formatRatio(value: number | null, suffix = ""): string {
  return value === null ? "—" : `${value.toFixed(2)}${suffix}`;
}

/** A percentage that renders "—" when unmeasurable rather than a confident 0%. Signed, it is
 *  `formatSignedPercent`'s text (a real minus, a flat move unsigned, #8925). */
export function formatPctOrDash(value: number | null, signed = false): string {
  if (value === null) return "—";
  return signed ? formatSignedPercent(value) : `${value.toFixed(2)}%`;
}

/** One label/value line on a review screen — shared by the share and option review views. */
export function reviewLine(label: string, value: string, cls?: string): string {
  return `<div class="review-line"><span>${escapeHtml(label)}</span><span${
    cls ? ` class="${cls}"` : ""
  }>${escapeHtml(value)}</span></div>`;
}
