import type { AlpacaOptionsClient } from "../alpaca/alpaca-options-client.js";
import type { AlpacaTradingClient } from "../alpaca/alpaca-trading-client.js";
import { positionsFrom } from "../observatory/broker-positions.js";
import { closeClientOrderId } from "../trading/close-order-id.js";
import {
  normalizeSymbol,
  previewOrder,
  type TicketAction,
  type TicketExit,
  type TicketOrderType,
  type TicketPreview,
  type TicketTimeInForce,
} from "../trading/order-ticket.js";
import type { VerifyAccess } from "./account-identity-gate.js";
import { marketOpen, readReview, submitAndAudit } from "./desk-gate.js";
import type { OrderAuditRecord } from "./order-audit-log.js";

/**
 * THE DESK EXECUTION SEAM — where a member-initiated order actually reaches the broker. Open:
 * this file never holds a raw broker-client factory, only a `VerifyAccess` closure bound
 * in `account-identity-gate.ts` (protected) — the identity check that closure enforces is not
 * this file's concern to get right, only to call.
 *
 * Everything here is a re-check of something the browser already showed, and that is the point:
 * **the review screen is a courtesy, the service is the gate.** A form post can claim any symbol,
 * any quantity, any account. So this layer re-reads the live account, re-runs the same pure
 * `previewOrder` rules against fresh numbers, and only then submits — a stale mark or a position
 * that moved between review and confirm gets caught here rather than being sent.
 *
 * The one non-tunable rule left in this file: **no shorting, no fractional shares, no spending
 * cash you don't have** — inherited whole from `trading/order-ticket.ts`, so the desk and the
 * bots obey the same limits. "Your own account only" lives one file over now.
 */

interface DeskTradeRequest {
  /** The account to trade. Must equal the requester's own resolved id (enforced by `VerifyAccess`). */
  readonly participantId: string;
  readonly symbol: string;
  readonly quantity: number;
  readonly action: TicketAction;
  readonly orderType?: TicketOrderType;
  readonly limitPrice?: number;
  readonly stopPrice?: number;
  readonly timeInForce?: TicketTimeInForce;
  /** A take-profit and stop sent with the entry as one bracket (#8249) — the route admits it only
   *  for a session the setting allows; this seam re-reviews it like every other field. */
  readonly exit?: TicketExit;
  /** On a sell: the opening order id of the buy the member chose to close (#5967). Stamped into
   *  the order's `client_order_id` so the ledger books the sale against that buy; the broker sells
   *  the same shares either way. Ignored on a buy. */
  readonly closesEntryOrderId?: string;
}

export type DeskTradeResult =
  | {
      readonly ok: true;
      readonly orderId: string;
      readonly status: string;
      readonly symbol: string;
      /** The broker's own echo of what it was told (#3407 P1) — absent only on a transport
       *  double that doesn't echo it. */
      readonly timeInForce?: string;
      /** A bracket's take-profit and stop as the broker echoed them (#8249). */
      readonly exits?: { readonly takeProfit: number; readonly stop: number };
    }
  | { readonly ok: false; readonly refusals: string[] };

export interface TradeServiceDeps {
  /** The bound identity gate — the only way this service can reach a broker client. */
  readonly verifyAccess: VerifyAccess;
  /** Appends the per-order audit line after a successful broker submit. Optional so
   *  offline/test wiring can omit it. */
  readonly recordAudit?: (entry: OrderAuditRecord) => Promise<void>;
  readonly now?: () => Date;
}

export type SubmitDeskTrade = (
  request: DeskTradeRequest,
  requesterId: string | undefined,
) => Promise<DeskTradeResult>;

/** Re-read the account and re-run the ticket rules against live numbers. */
async function reviewLive(
  client: AlpacaTradingClient,
  request: DeskTradeRequest,
  quotes?: Pick<AlpacaOptionsClient, "getUnderlyingPrice">,
): Promise<TicketPreview> {
  // The latest trade price prices a symbol the account doesn't hold (#5173), exactly as the review
  // did — without it a first buy bigger than cash passed this re-check. Fail-soft: no price, no
  // estimate, the same warning the review showed.
  const [account, positions, open, quotePrice] = await Promise.all([
    client.getAccount(),
    client.getPositions(),
    marketOpen(client),
    quotes?.getUnderlyingPrice(normalizeSymbol(request.symbol)).catch(() => undefined),
  ]);
  return previewOrder(
    {
      symbol: request.symbol,
      quantity: request.quantity,
      action: request.action,
      ...(request.orderType ? { orderType: request.orderType } : {}),
      ...(request.limitPrice !== undefined ? { limitPrice: request.limitPrice } : {}),
      ...(request.stopPrice !== undefined ? { stopPrice: request.stopPrice } : {}),
      ...(request.timeInForce ? { timeInForce: request.timeInForce } : {}),
      ...(request.exit ? { exit: request.exit } : {}),
    },
    {
      cash: Number(account.cash),
      positions: positionsFrom(positions),
      tradingEnabled: true,
      isSelf: true,
      ...(open !== undefined ? { marketOpen: open } : {}),
      ...(quotePrice !== undefined ? { quotePrice } : {}),
    },
  );
}

export function createTradeService(deps: TradeServiceDeps): SubmitDeskTrade {
  return async (request, requesterId) => {
    const access = deps.verifyAccess(request.participantId, requesterId);
    if (!("participant" in access)) {
      return access;
    }
    const reviewed = await readReview(() =>
      reviewLive(access.client, request, access.optionsClient),
    );
    if ("refusals" in reviewed) {
      return { ok: false, refusals: reviewed.refusals };
    }
    const preview: TicketPreview = reviewed.preview;
    if (!preview.ok) {
      return { ok: false, refusals: preview.refusals };
    }
    const clientOrderId =
      request.action === "sell" && request.closesEntryOrderId
        ? closeClientOrderId(request.closesEntryOrderId, (deps.now?.() ?? new Date()).getTime())
        : undefined;

    return submitAndAudit(
      () =>
        access.client.placeOrder({
          symbol: normalizeSymbol(request.symbol),
          qty: request.quantity,
          side: request.action,
          ...(preview.orderType !== "market" ? { type: preview.orderType } : {}),
          ...(preview.limitPrice !== undefined ? { limit_price: preview.limitPrice } : {}),
          ...(preview.stopPrice !== undefined ? { stop_price: preview.stopPrice } : {}),
          time_in_force: preview.timeInForce,
          // Built from the re-reviewed preview, never the request: what reaches the broker is what
          // passed the rules against live numbers.
          ...(preview.exit
            ? { bracket: { takeProfit: preview.exit.takeProfit, stop: preview.exit.stop } }
            : {}),
          ...(clientOrderId ? { client_order_id: clientOrderId } : {}),
        }),
      access.participant,
      deps,
      {
        code: request.action === "buy" ? "101" : "102",
        intent: request.action === "buy" ? "open" : "close",
        side: request.action,
      },
    );
  };
}
