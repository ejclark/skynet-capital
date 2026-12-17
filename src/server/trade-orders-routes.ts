import type { IncomingMessage, ServerResponse } from "node:http";
import { AlpacaApiError } from "../alpaca/alpaca-api-error.js";
import type { AlpacaOrder } from "../alpaca/alpaca-trading-client.js";
import { closeClientOrderId, closesEntryOrderIdOf } from "../trading/close-order-id.js";
import { resolveOwnedIds } from "./dashboard-identity.js";
import type { DashboardServerConfig } from "./dashboard-server-config.js";
import { deskOrdersView } from "./desk-orders-view.js";
import {
  orderActionRefusal,
  replaceRefusal,
  reviewReadOrderChange,
} from "./order-change-review.js";
import { parseJsonRecord, readJsonPost, requireGet, sendJson } from "./page-shell.js";

/**
 * THE ORDER LIFECYCLE API (#3407, P1 slice 1) — the two calls a working order needs after the
 * ticket has sent it, missing from the shell until now (the study's audit: a Limit was offered
 * with no way to see or cancel it; `cancelOrder` had zero callers).
 *
 *   GET  /api/trade/orders?participantId=…  → `{ available, asOf, working, recent }` straight off
 *                                             the broker (`desk-orders-view.ts`). Alpaca is the
 *                                             store of record for a pending order.
 *   POST /api/trade/cancel  { participantId, orderId }
 *                                           → `{ ok:true, orderId }` once the broker accepted
 *                                             the cancel, else `{ ok:false, refusals }` — a
 *                                             rendered explanation, never an error, same as the
 *                                             ticket.
 *
 * Identity is the session's and nowhere else. The list is checked the way every read route on a
 * member's own credentials checks it (`equity-curve-routes.ts`): the target must be in the
 * session's owned set, or the account does not exist as far as this caller is concerned. Cancel
 * and replace WRITE, so they pass submit's own gate instead, in submit's sentences — trading
 * switched on, and the account the session's own (`orderActionRefusal`); a replace is then
 * re-checked against the live account like a fresh order (`order-change-review.ts`). The client is the
 * OWN account's (`config.tradingClientFor`), so a cancel can only ever reach an order that
 * account placed — the broker scopes order ids per account. A cancel writes the same per-order
 * audit line a submit does, tagged `intent: "cancel"`, so "who cancelled this" is answerable
 * from the same trail as "who placed it" (`order-audit-log.ts`).
 *
 *   POST /api/trade/replace { participantId, orderId, quantity?, limitPrice?, stopPrice?,
 *                             timeInForce? }
 *                                           → `{ ok:true, orderId: <new>, replaces: <old>,
 *                                             status }` once the broker replaced it (P1 1b).
 *                                             Alpaca issues a NEW id on a replace and marks the
 *                                             old one `replaced`; the audit line for the new id
 *                                             carries `replaces`, so the ledger keeps the
 *                                             lineage the UI needs to say "this is that order,
 *                                             changed" rather than two unrelated rows. A quest
 *                                             taken as the old order moves to the new id
 *                                             (`taken-quest-store.ts`), so it is still scored.
 */

const CANCEL_BODY_CAP_BYTES = 2_048;
/** Enough history for `recent` to show a full day's settled orders behind the working ones. */
const ORDERS_FETCH_LIMIT = 100;

interface CancelBody {
  readonly participantId: string;
  readonly orderId: string;
}

function parseCancelBody(raw: string): CancelBody | undefined {
  const body = parseJsonRecord(raw);
  if (!body) return undefined;
  const { participantId, orderId } = body;
  if (typeof participantId !== "string" || participantId.length === 0 || participantId.length > 100)
    return undefined;
  if (typeof orderId !== "string" || orderId.length === 0 || orderId.length > 100) return undefined;
  return { participantId, orderId };
}

interface ReplaceBody {
  readonly participantId: string;
  readonly orderId: string;
  readonly quantity?: number;
  readonly limitPrice?: number;
  readonly stopPrice?: number;
  readonly timeInForce?: "day" | "gtc";
}

const posNumber = (raw: unknown): number | undefined =>
  typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : undefined;

/** Strict: every field is optional, a present field must be well-formed (a string "5" is not a
 *  quantity), and at least one change must be present — an empty replace is a malformed ask,
 *  not a no-op the broker gets to reject. */
function parseReplaceBody(raw: string): ReplaceBody | undefined {
  const body = parseJsonRecord(raw);
  if (!body) return undefined;
  const { participantId, orderId, quantity, limitPrice, stopPrice, timeInForce } = body;
  if (typeof participantId !== "string" || participantId.length === 0 || participantId.length > 100)
    return undefined;
  if (typeof orderId !== "string" || orderId.length === 0 || orderId.length > 100) return undefined;
  if (quantity !== undefined && !(Number.isInteger(quantity) && posNumber(quantity)))
    return undefined;
  if (limitPrice !== undefined && posNumber(limitPrice) === undefined) return undefined;
  if (stopPrice !== undefined && posNumber(stopPrice) === undefined) return undefined;
  if (timeInForce !== undefined && timeInForce !== "day" && timeInForce !== "gtc") return undefined;
  if ([quantity, limitPrice, stopPrice, timeInForce].every((v) => v === undefined))
    return undefined;
  return {
    participantId,
    orderId,
    ...(quantity !== undefined ? { quantity: quantity as number } : {}),
    ...(limitPrice !== undefined ? { limitPrice: limitPrice as number } : {}),
    ...(stopPrice !== undefined ? { stopPrice: stopPrice as number } : {}),
    ...(timeInForce !== undefined ? { timeInForce } : {}),
  };
}

/** Only the broker's own sentence is the member's to act on; anything else collapses to a fixed
 *  line so no transport internals reach the page (the same rule `desk-gate.ts` applies). */
function cancelRefusal(error: unknown): string {
  if (error instanceof AlpacaApiError) {
    const reason = (error.body as { message?: unknown } | null)?.message;
    if (error.status === 404) return "That order isn't on the broker any more.";
    if (error.status === 422) {
      return `The broker couldn't cancel this order${
        typeof reason === "string" && reason.length > 0
          ? `: ${reason}`
          : " — it may already be filled."
      }`;
    }
    return typeof reason === "string" && reason.length > 0
      ? `The broker refused the cancel: ${reason}`
      : "The broker refused the cancel.";
  }
  return "Couldn't reach the broker to cancel this order. Try again shortly.";
}

function ownsAccount(
  id: string,
  config: DashboardServerConfig,
  session: Parameters<typeof resolveOwnedIds>[0],
): boolean {
  if (!config.auth) return true;
  return resolveOwnedIds(session, config).includes(id);
}

async function serveOrdersList(
  res: ServerResponse,
  url: string,
  config: DashboardServerConfig,
  session: Parameters<typeof resolveOwnedIds>[0],
): Promise<void> {
  const id = new URL(url, "http://localhost").searchParams.get("participantId") ?? "";
  if (!(id && ownsAccount(id, config, session))) {
    sendJson(res, 404, { error: "no such account" });
    return;
  }
  const client = config.tradingClientFor?.(id);
  if (!client) {
    // The same honest absence the chain route renders: no linked credentials, no list — never an
    // empty list that reads as "nothing working".
    sendJson(res, 200, { available: false, reason: "unlinked", working: [], recent: [] });
    return;
  }
  try {
    const orders = await client.listOrders({ status: "all", limit: ORDERS_FETCH_LIMIT });
    sendJson(res, 200, {
      available: true,
      asOf: new Date().toISOString(),
      ...deskOrdersView(orders),
    });
  } catch {
    sendJson(res, 200, { available: false, reason: "unreachable", working: [], recent: [] });
  }
}

async function serveCancel(
  req: IncomingMessage,
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Parameters<typeof resolveOwnedIds>[0],
): Promise<void> {
  const raw = await readJsonPost(req, res, CANCEL_BODY_CAP_BYTES);
  if (raw === undefined) return;
  const body = parseCancelBody(raw);
  if (!body) {
    sendJson(res, 400, { error: "malformed cancel body" });
    return;
  }
  const gate = orderActionRefusal(body.participantId, config, session);
  if (gate) {
    sendJson(res, 200, { ok: false, refusals: [gate] });
    return;
  }
  const client = config.tradingClientFor?.(body.participantId);
  if (!client) {
    sendJson(res, 200, {
      ok: false,
      refusals: ["This session isn't linked to a trading account, so there is nothing to cancel."],
    });
    return;
  }
  try {
    await client.cancelOrder(body.orderId);
  } catch (error) {
    sendJson(res, 200, { ok: false, refusals: [cancelRefusal(error)] });
    return;
  }
  await config.recordOrderAudit?.({
    participantId: body.participantId,
    ...(session?.email ? { ownerEmail: session.email } : {}),
    orderId: body.orderId,
    at: new Date().toISOString(),
    intent: "cancel",
  });
  sendJson(res, 200, { ok: true, orderId: body.orderId });
}

/**
 * The new order's `client_order_id` when the old one is a close that names its buy (#9197).
 * Alpaca generates a fresh id for a replacement unless one is sent, and a fresh id names no buy,
 * so the sale would book against the oldest lot instead of the one the member chose. The stamp
 * is re-cut with this moment's suffix (the broker refuses an id the account has used); a clock
 * that has not moved past the old suffix steps one millisecond on. Undefined for any other order.
 */
function restampedClose(order: AlpacaOrder, atMs: number): string | undefined {
  const entry = closesEntryOrderIdOf(order.client_order_id);
  if (!entry) return undefined;
  const fresh = closeClientOrderId(entry, atMs);
  return fresh === order.client_order_id ? closeClientOrderId(entry, atMs + 1) : fresh;
}

async function serveReplace(
  req: IncomingMessage,
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Parameters<typeof resolveOwnedIds>[0],
): Promise<void> {
  const raw = await readJsonPost(req, res, CANCEL_BODY_CAP_BYTES);
  if (raw === undefined) return;
  const body = parseReplaceBody(raw);
  if (!body) {
    sendJson(res, 400, { error: "malformed replace body" });
    return;
  }
  const gate = orderActionRefusal(body.participantId, config, session);
  if (gate) {
    sendJson(res, 200, { ok: false, refusals: [gate] });
    return;
  }
  const client = config.tradingClientFor?.(body.participantId);
  if (!client) {
    sendJson(res, 200, {
      ok: false,
      refusals: ["This session isn't linked to a trading account, so there is nothing to change."],
    });
    return;
  }
  let order: AlpacaOrder;
  try {
    order = await client.getOrder(body.orderId);
  } catch (error) {
    sendJson(res, 200, { ok: false, refusals: [replaceRefusal(error)] });
    return;
  }
  // The order as changed must pass what a fresh submit of it would — before the PATCH, not after.
  const refusals = await reviewReadOrderChange(client, order, body, config, session);
  if (refusals.length > 0) {
    sendJson(res, 200, { ok: false, refusals });
    return;
  }
  const clientOrderId = restampedClose(order, (config.now?.() ?? new Date()).getTime());
  let replaced: Awaited<ReturnType<typeof client.replaceOrder>>;
  try {
    replaced = await client.replaceOrder(body.orderId, {
      ...(body.quantity !== undefined ? { qty: body.quantity } : {}),
      ...(body.limitPrice !== undefined ? { limit_price: body.limitPrice } : {}),
      ...(body.stopPrice !== undefined ? { stop_price: body.stopPrice } : {}),
      ...(body.timeInForce !== undefined ? { time_in_force: body.timeInForce } : {}),
      ...(clientOrderId ? { client_order_id: clientOrderId } : {}),
    });
  } catch (error) {
    sendJson(res, 200, { ok: false, refusals: [replaceRefusal(error)] });
    return;
  }
  // The new id gets the audit line; `replaces` is the lineage back to the id the member placed.
  await config.recordOrderAudit?.({
    participantId: body.participantId,
    ...(session?.email ? { ownerEmail: session.email } : {}),
    orderId: replaced.id,
    at: new Date().toISOString(),
    intent: "replace",
    replaces: body.orderId,
    symbol: replaced.symbol,
    side: replaced.side,
  });
  // A quest fired as the old order is scored from the new one's fills (#7309, `quest-score.ts`).
  config.takenQuests?.replace(body.participantId, body.orderId, replaced.id);
  sendJson(res, 200, {
    ok: true,
    orderId: replaced.id,
    replaces: body.orderId,
    status: replaced.status,
  });
}

/** Handle `/api/trade/orders`, `/api/trade/cancel` and `/api/trade/replace`. Returns true when
 *  the request was answered. */
export async function serveTradeOrdersApi(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  config: DashboardServerConfig,
  session: Parameters<typeof resolveOwnedIds>[0],
): Promise<boolean> {
  if (path === "/api/trade/orders") {
    if (requireGet(req, res)) await serveOrdersList(res, req.url ?? "/", config, session);
    return true;
  }
  if (path === "/api/trade/cancel") {
    await serveCancel(req, res, config, session);
    return true;
  }
  if (path === "/api/trade/replace") {
    await serveReplace(req, res, config, session);
    return true;
  }
  return false;
}
