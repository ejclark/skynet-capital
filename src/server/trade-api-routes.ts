import type { IncomingMessage, ServerResponse } from "node:http";
import { ladderRefusalFor } from "../domain/ladder-gate.js";
import { ENTRY_ORDER_ID_PATTERN } from "../trading/close-order-id.js";
import { EXIT_AT_ENTRY, exitAtEntryAdmits } from "../trading/exit-at-entry-flag.js";
import {
  normalizeSymbol,
  previewOrder,
  type TicketExit,
  type TicketOrderType,
  type TicketTimeInForce,
} from "../trading/order-ticket.js";
import type { Session } from "./auth/session.js";
import { requesterFor, resolveOwnedIds } from "./dashboard-identity.js";
import type { DashboardServerConfig } from "./dashboard-server-config.js";
import { opaqueMemberId } from "./feedback-issue.js";
import { parseJsonRecord, readJsonPost, sendJson } from "./page-shell.js";
import { questIdOf, settleTakenQuest } from "./quest-taken.js";

/**
 * THE TRADE API — the React shell's pre-trade gate, as two POST endpoints.
 *
 *   POST /api/trade/review  → the pure ticket rules against the hub snapshot (same inputs the
 *                             server-rendered `/trade` review uses). A refused order is a rendered
 *                             explanation, never an error — the gate SHOWS why.
 *   POST /api/trade/submit  → `config.submitTrade`, i.e. the desk execution seam, which re-reads
 *                             the LIVE account and re-runs the same rules before anything reaches
 *                             the broker. The review response is a courtesy; the service is the
 *                             gate (trade-service.ts's own doctrine, unchanged).
 *
 * Identity comes from the session and nowhere else, resolved exactly as `/trade` resolves it; a
 * request body can claim any account and the service still refuses anything that isn't the
 * requester's own. Bodies must be `application/json` — an HTML form cannot produce that
 * content-type cross-origin without a CORS preflight, which closes the classic cookie-carried
 * cross-site POST. Unknown fields are dropped; malformed values are refused with a 400, never
 * coerced into an order.
 */

interface TradeApiBody {
  readonly participantId: string;
  readonly symbol: string;
  readonly quantity: number;
  readonly action: "buy" | "sell";
  readonly orderType?: TicketOrderType;
  readonly limitPrice?: number;
  readonly stopPrice?: number;
  readonly timeInForce?: TicketTimeInForce;
  readonly exit?: TicketExit;
  readonly closesEntryOrderId?: string;
}

const TRADE_BODY_CAP_BYTES = 8_192;

function parsePositivePrice(raw: unknown): number | undefined {
  const value = typeof raw === "number" ? raw : Number.NaN;
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

/** The sentence a session the exit-at-entry setting does not admit gets for a stop-limit or an
 *  exit (#8249). Refused, never dropped: a dropped `exit` would place the entry with no way out. */
export const EXIT_AT_ENTRY_REFUSAL =
  "Stop-limit orders and exits placed with the entry aren't open to this account yet — nothing was placed.";

/** The exit's two prices; undefined when the body carries none; null when `exit` is not an object
 *  (malformed, never dropped). A price that is missing or not positive is left out, and the
 *  ticket refuses it in words. */
function parseExit(raw: unknown): TicketExit | undefined | null {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "object" || Array.isArray(raw)) return null;
  const { takeProfit, stop } = raw as Record<string, unknown>;
  const tp = parsePositivePrice(takeProfit);
  const sl = parsePositivePrice(stop);
  return {
    ...(tp !== undefined ? { takeProfit: tp } : {}),
    ...(sl !== undefined ? { stop: sl } : {}),
  };
}

/** Absent, or a type this route places: stop-limit only for an admitted session. */
function knownOrderType(raw: unknown, exitAtEntry: boolean): boolean {
  if (raw === undefined || raw === "market" || raw === "limit" || raw === "stop") return true;
  return exitAtEntry && raw === "stop_limit";
}

/** A body carrying what only an admitted session may send: a stop-limit, or any `exit` at all. */
function carriesExitAtEntry(body: Record<string, unknown>): boolean {
  // `exit: null` reads as no exit, as an absent field does (main drops it like any unknown field).
  return body.orderType === "stop_limit" || (body.exit !== undefined && body.exit !== null);
}

/** Strict shape gate: exactly the fields an order needs, verified, everything else dropped.
 *  `stop_limit` and `exit` parse only when `exitAtEntry` admits the session (the caller refuses
 *  them otherwise, before this runs). */
function parseTradeBody(raw: string, exitAtEntry = false): TradeApiBody | undefined {
  const body = parseJsonRecord(raw);
  if (!body) return undefined;
  const participantId = body.participantId;
  const symbol = body.symbol;
  const quantity = body.quantity;
  const action = body.action;
  if (typeof participantId !== "string" || participantId.length === 0 || participantId.length > 100)
    return undefined;
  if (typeof symbol !== "string" || symbol.length === 0 || symbol.length > 12) return undefined;
  if (typeof quantity !== "number" || !Number.isFinite(quantity)) return undefined;
  if (action !== "buy" && action !== "sell") return undefined;
  // An order type this route does not know is REFUSED, never dropped: dropping it left the
  // default, so a client that sent a type the server had not learned yet (a stop-limit, a
  // trailing stop) would have submitted an immediate MARKET order in its place — a protective
  // exit turned into a sale at whatever the market paid (change-scenarios census, 2026-11-16).
  if (!knownOrderType(body.orderType, exitAtEntry)) return undefined;
  const exit = exitAtEntry ? parseExit(body.exit) : undefined;
  if (exit === null) return undefined;
  const orderType = body.orderType as TicketOrderType | undefined;
  const limitPrice = parsePositivePrice(body.limitPrice);
  const stopPrice = parsePositivePrice(body.stopPrice);
  // Anything but the two named values is dropped, never coerced — the preview then shows the
  // default it will send, so a stray value can't silently become a different order.
  const timeInForce =
    body.timeInForce === "day" || body.timeInForce === "gtc" ? body.timeInForce : undefined;
  // The buy a sell closes (#5967): a broker order id or nothing. A malformed one is dropped, not
  // refused — the sale is still the sale the member reviewed; it just pairs oldest-first.
  const closesEntryOrderId =
    action === "sell" &&
    typeof body.closesEntryOrderId === "string" &&
    ENTRY_ORDER_ID_PATTERN.test(body.closesEntryOrderId)
      ? body.closesEntryOrderId
      : undefined;
  return {
    participantId,
    symbol,
    quantity,
    action,
    ...(orderType ? { orderType } : {}),
    ...(limitPrice !== undefined ? { limitPrice } : {}),
    ...(stopPrice !== undefined ? { stopPrice } : {}),
    ...(timeInForce ? { timeInForce } : {}),
    ...(exit ? { exit } : {}),
    ...(closesEntryOrderId ? { closesEntryOrderId } : {}),
  };
}

/** Read + gate one POST body, with the quest it was drafted from (#7028 slice 6) kept apart from
 *  the order itself. Returns undefined after answering the response itself. */
async function readTradeBody(
  req: IncomingMessage,
  res: ServerResponse,
  exitAtEntry: boolean,
): Promise<{ readonly body: TradeApiBody; readonly questId?: string } | undefined> {
  const raw = await readJsonPost(req, res, TRADE_BODY_CAP_BYTES);
  if (raw === undefined) return undefined;
  const record = parseJsonRecord(raw);
  if (!exitAtEntry && record && carriesExitAtEntry(record)) {
    sendJson(res, 400, { error: EXIT_AT_ENTRY_REFUSAL, refusals: [EXIT_AT_ENTRY_REFUSAL] });
    return undefined;
  }
  const body = parseTradeBody(raw, exitAtEntry);
  if (!body) {
    sendJson(res, 400, { error: "malformed order body" });
    return undefined;
  }
  const questId = questIdOf(raw);
  return { body, ...(questId ? { questId } : {}) };
}

/**
 * The two ladder-level refusals a stock ticket can hit, resolved together since both need the
 * same progression view — asked of the one ladder gate (`domain/ladder-gate.ts`) every order path
 * shares. The feedback gate (#1119) is buy-only and wins when both hold, so the per-rung lock is
 * skipped then — never two refusal sentences for one order.
 *
 *   - **Feedback gate**: training wheels on, no feedback filed yet — every BUY refused, a sell
 *     stays an exit and is never gated (restricting how someone leaves a position would be a
 *     safety bug).
 *   - **Per-rung ladder lock** (2026-09-06 fix, #1671): buy = 101, sell = 102, same doctrine as
 *     the options ticket. 102 was exempt from the feedback gate above only; it was never meant to
 *     be exempt from THIS lock, and wasn't in the domain rules (`unlockedCodes`) either — only the
 *     client and this route forgot to ask.
 */
export async function resolveStockRefusal(
  action: "buy" | "sell",
  requesterId: string | undefined,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<string | undefined> {
  const progression =
    requesterId && config.progression
      ? await config.progression.view(
          requesterId,
          session ? opaqueMemberId(session.email) : undefined,
        )
      : undefined;
  return ladderRefusalFor({ kind: "shares", action }, progression, config.now?.() ?? new Date());
}

/** The latest trade price the review costs a first buy at (#5173) — the same source the quote above
 *  the form reads (`quote-route.ts`), through the requester's own client. Fail-soft: no client, no
 *  price or a feed hiccup is no price, and the review says so. */
async function reviewQuote(
  config: DashboardServerConfig,
  requesterId: string | undefined,
  symbol: string,
): Promise<number | undefined> {
  const client =
    requesterId && config.optionsClientFor ? config.optionsClientFor(requesterId) : undefined;
  if (!client) return undefined;
  try {
    return await client.getUnderlyingPrice(normalizeSymbol(symbol));
  } catch {
    return undefined;
  }
}

/** Whether this session may send a stop-limit or an exit (#8249): the boot's setting and the
 *  server's own owner check, never anything in the request. */
export function exitAtEntryFor(
  config: Pick<DashboardServerConfig, "exitAtEntry" | "isOwnerEmail">,
  session: Session | undefined,
): boolean {
  return exitAtEntryAdmits(
    config.exitAtEntry ?? EXIT_AT_ENTRY,
    session ? { owner: config.isOwnerEmail?.(session.email) === true } : undefined,
  );
}

/** Handle `/api/trade/*`. Returns true when the request was answered. */
export async function serveTradeApi(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<boolean> {
  if (path !== "/api/trade/review" && path !== "/api/trade/submit") return false;
  const read = await readTradeBody(req, res, exitAtEntryFor(config, session));
  if (!read) return true;
  const { body } = read;

  // Identity: the session and nowhere else — exactly `/trade`'s resolution. Compared against the
  // full owned set, not just the session's single default account, so a session owning more than
  // one account (e.g. a human account plus a `/claim`-linked bot) can trade any of them, not only
  // whichever one a bare default would land on.
  const ownedIds = config.auth ? resolveOwnedIds(session, config) : [];
  const requesterId = requesterFor(
    body.participantId,
    ownedIds,
    config.hub.getState().participants,
  );
  const refusal = await resolveStockRefusal(body.action, requesterId, config, session);

  if (path === "/api/trade/review") {
    const snapshot = config.hub.getState().participants.find((p) => p.id === body.participantId);
    if (!snapshot) {
      sendJson(res, 404, { error: "no such desk" });
      return true;
    }
    const isSelf = requesterId !== undefined && requesterId === body.participantId;
    const quotePrice = isSelf ? await reviewQuote(config, requesterId, body.symbol) : undefined;
    // UNREAD IS NOT EMPTY (#8335): a failed broker read degrades to a row with $0 cash, no
    // positions and `error` set. Priced against that, a buy reads "more than your cash" and a sell
    // "you don't hold this", so the row's error rides along and the review says the read failed.
    const preview = previewOrder(body, {
      cash: snapshot.cash,
      positions: snapshot.positions,
      ...(snapshot.error ? { accountUnread: true as const } : {}),
      tradingEnabled: Boolean(config.tradingEnabled),
      isSelf,
      ...(quotePrice !== undefined ? { quotePrice } : {}),
    });
    sendJson(res, 200, {
      preview: refusal
        ? { ...preview, ok: false, refusals: [refusal, ...preview.refusals] }
        : preview,
    });
    return true;
  }

  if (refusal) {
    sendJson(res, 200, { ok: false, refusals: [refusal] });
    return true;
  }
  if (!config.submitTrade) {
    sendJson(res, 200, {
      ok: false,
      refusals: ["Trading isn't wired in this deployment — the order reviews and refuses."],
    });
    return true;
  }
  const result = await config.submitTrade(body, requesterId);
  settleTakenQuest(
    read.questId,
    body.participantId,
    { kind: "shares", action: body.action, symbol: normalizeSymbol(body.symbol) },
    result,
    config,
  );
  sendJson(res, 200, result);
  return true;
}
