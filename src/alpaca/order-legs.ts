import type { AlpacaOrder } from "./alpaca-trading-client.js";

/**
 * A nested order read, flattened back into the orders the ledger journals — each multi-leg leg
 * naming the order it belongs to (#8991).
 *
 * The broker's flat order list (`nested=false`) returns a spread's legs as separate orders with
 * nothing linking them, so a spread banked from a read (the boot reconcile, the stream-gap re-read,
 * the backfill) was scored leg by leg: a +$800 "biggest win" out of a spread that lost $200. A
 * nested read (`nested=true`) rolls the legs up under their parent instead; this unrolls them again
 * with `parentOrderId` set — the same tag `activitiesFromMessage` writes off the live stream, so
 * every path journals a spread one way.
 *
 * - An `mleg` parent with legs becomes its legs only. The parent has no contract of its own (its
 *   symbol is `""`), which is why the stream journals it the same way.
 * - Any other order with legs (a bracket, OTO or OCO entry) stays, and its legs follow it UNTAGGED:
 *   a take-profit is its own close, never folded into the entry it protects.
 * - A leg with no timestamp of its own takes its parent's, as the stream stamps every leg with the
 *   update's one timestamp; a line that cannot be placed in time is never journaled.
 */
export interface LedgerOrder {
  readonly order: AlpacaOrder;
  /** The multi-leg order this one is a leg of; absent on every other order. */
  readonly parentOrderId?: string;
}

export function unrollOrderLegs(orders: readonly AlpacaOrder[]): LedgerOrder[] {
  const unrolled: LedgerOrder[] = [];
  for (const order of orders) {
    const legs = order.legs ?? [];
    const spread = order.order_class === "mleg" && legs.length > 0;
    if (!spread) unrolled.push({ order });
    for (const leg of legs) {
      const timed =
        leg.filled_at || leg.submitted_at
          ? leg
          : { ...leg, submitted_at: order.submitted_at, filled_at: order.filled_at };
      unrolled.push(spread ? { order: timed, parentOrderId: order.id } : { order: timed });
    }
  }
  return unrolled;
}
