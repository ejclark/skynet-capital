/**
 * How a close remembers which buy it closes (#5967 slice 1). The broker has no field for "this sell
 * was for that buy", so the desk stamps the buy's opening order id into the close order's Alpaca
 * `client_order_id`, and every read of that order (the live `trade_updates` stream, a backfill, the
 * recent-order window) hands it back. `fillsFrom` reads it out again as
 * `TradeFill.closesEntryOrderId`, and the matcher books the sale against that buy first.
 *
 *   skc1-<the buy's broker order id>-<epoch ms base 36>
 *
 * The time suffix is there because Alpaca refuses a second order under a `client_order_id` the
 * account has used: a member closing part of a buy twice needs two ids. `skc1-` cannot be mistaken
 * for a bot's `sk1-<persona>-` prefix (`autonomous/client-order-id.ts`), so a bot's boot sweep never
 * cancels a member's close. The whole id stays inside `CLIENT_ORDER_ID_PATTERN` (≤128, `[A-Za-z0-9._:-]`).
 */

const PREFIX = "skc1-";

/** A broker order id this file will carry: Alpaca's are UUIDs; anything outside this alphabet or
 *  length is refused, so the stamped id always fits the broker's pattern. */
export const ENTRY_ORDER_ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/;

const STAMP = /^skc1-([A-Za-z0-9-]{1,64})-([0-9a-z]{1,12})$/;

/** The `client_order_id` a close naming `entryOrderId` is sent with; undefined for an id the
 *  pattern refuses (the close then names no buy, and pairs oldest-first). */
export function closeClientOrderId(entryOrderId: string, atMs: number): string | undefined {
  if (!ENTRY_ORDER_ID_PATTERN.test(entryOrderId)) return undefined;
  return `${PREFIX}${entryOrderId}-${Math.max(0, Math.floor(atMs)).toString(36)}`;
}

/** The buy a close's `client_order_id` names, or undefined when it names none (a bot's id, an
 *  order the desk did not stamp, an id from before #5967). */
export function closesEntryOrderIdOf(clientOrderId: string | undefined): string | undefined {
  if (!clientOrderId?.startsWith(PREFIX)) return undefined;
  return STAMP.exec(clientOrderId)?.[1];
}
