import type { Side } from "../domain/types.js";
import { AlpacaApiError } from "./alpaca-api-error.js";
import type { AlpacaTradingTransport } from "./trading-transport.js";

export { AlpacaApiError };

/** Alpaca account payload (subset). Numeric fields arrive as strings over the wire. */
export interface AlpacaAccount {
  readonly id: string;
  readonly cash: string;
  readonly portfolio_value: string;
  readonly status: string;
  /** Equity as of the previous trading day's close — the daily-loss breaker's seed source
   *  (`day-open-equity.ts`), independent of any restart during today's session. */
  readonly last_equity?: string;
  /** The human-readable broker account number (`PA…` on paper) — the identifier Alpaca's own
   *  dashboard shows, and the only one a member can match their accounts against by eye. `id`
   *  above is the API's UUID, which appears nowhere they'd recognize. Same payload, no extra
   *  call. Optional because it's a subset type and older recorded fixtures predate it. */
  readonly account_number?: string;
  /** Alpaca's own options approval tier (0 = none, 1 = covered calls/CSPs, 2 = long calls/puts,
   *  3 = spreads). #468 criterion 7 reads this to refuse a play the account isn't approved for —
   *  optional because older recorded fixtures predate options entirely. */
  readonly options_trading_level?: string | number;
  /** What the broker will let this account spend on options right now — a second cash bound the
   *  bots' fresh re-check applies before an option open, beside the book's own arithmetic. */
  readonly options_buying_power?: string;
}

/** Alpaca portfolio-history payload (subset) — `/v2/account/portfolio/history`. Equity and its
 *  already-flow-adjusted cumulative return over the requested window: `profit_loss_pct[i]` is the
 *  account's return (as a fraction, e.g. `0.0123` = 1.23%) from `base_value` to `equity[i]`.
 *  `base_value` is the window-start equity (the previous close when `base_value_asof` is set, else
 *  the first returned point — the honest baseline Alpaca itself measures from, so the windows this
 *  app shows can never disagree with the broker's own chart). Points are left-labeled; arrays align
 *  per index. A `null` in any array marks a span the broker had no value for — skipped, never 0. */
export interface AlpacaPortfolioHistory {
  readonly timestamp: number[];
  readonly equity: (number | null)[];
  readonly profit_loss: (number | null)[];
  readonly profit_loss_pct: (number | null)[];
  readonly base_value: number | null;
}

/** Alpaca position payload (subset). */
export interface AlpacaPosition {
  readonly symbol: string;
  readonly qty: string;
  readonly avg_entry_price: string;
  readonly market_value: string;
  /** Yesterday's closing price — the base the desk's day-change column measures from. */
  readonly lastday_price?: string;
  /** "long" | "short". A short arrives with a positive `qty` on some payloads, so this is the
   *  field that says which way it points. */
  readonly side?: string;
  /** "us_equity" | "us_option" | … */
  readonly asset_class?: string;
}

/** How many orders a recent-orders read returns — the broker window a boot read banks into the
 *  journal, and so the span the capital-flow watch can bridge across a restart (#4563). */
export const RECENT_ORDER_WINDOW = 15;

/** Alpaca order payload (subset). */
export interface AlpacaOrder {
  readonly id: string;
  readonly symbol: string;
  readonly qty: string;
  readonly side: Side;
  readonly status: string;
  /** "market" | "limit" | "stop" | ... — echoed back by the broker as submitted. */
  readonly type?: string;
  readonly limit_price?: string | null;
  readonly stop_price?: string | null;
  /** "day" | "gtc" | "ioc" | … — echoed back by the broker; the desk shows it verbatim (#3407). */
  readonly time_in_force?: string;
  readonly filled_qty?: string;
  readonly filled_avg_price?: string | null;
  readonly submitted_at?: string;
  readonly filled_at?: string | null;
  readonly canceled_at?: string | null;
  /** Id lineage on a replace (#3407 P1 1b): the order this one superseded, and the one that
   *  superseded this — both echoed by the broker, both absent on an order never replaced. */
  readonly replaces?: string | null;
  readonly replaced_by?: string | null;
  /** The id the submitter stamped (the bots stamp every option order — `client-order-id.ts`). */
  readonly client_order_id?: string;
  /** "simple" | "mleg" | … — an `mleg` parent carries no single symbol; its contracts are `legs`. */
  readonly order_class?: string;
  readonly position_intent?: string;
  /** An `mleg` leg's share of the parent quantity. */
  readonly ratio_qty?: string;
  /** Present only on a read with `nested=true` (or a by-client-id read): the parent's legs. */
  readonly legs?: readonly AlpacaOrder[] | null;
}

/** What a replace may change — Alpaca allows quantity, price(s) and time in force on a working
 *  limit or stop order; the type and side never change (a different order is a new order). */
export interface ReplaceOrderParams {
  readonly qty?: number;
  readonly limit_price?: number;
  readonly stop_price?: number;
  readonly time_in_force?: "day" | "gtc";
  /** The NEW order's id of our own. Alpaca generates one when it is not sent, which drops a
   *  close's `skc1-` stamp (`trading/close-order-id.ts`); the replace route re-stamps (#9197). */
  readonly client_order_id?: string;
}

export interface PlaceOrderParams {
  readonly symbol: string;
  readonly qty: number;
  readonly side: Side;
  /** Defaults to "market" — every existing caller that omits this keeps today's behavior. */
  readonly type?: "market" | "limit" | "stop" | "stop_limit";
  /** Required when `type` is "limit" or "stop_limit". */
  readonly limit_price?: number;
  /** Required when `type` is "stop" or "stop_limit". */
  readonly stop_price?: number;
  /** A bracket (#8249): the entry plus a take-profit and a stop the broker holds, one order. Sent
   *  only with both legs; omitted, the body is byte-for-byte what it was before. */
  readonly bracket?: {
    readonly takeProfit: number;
    readonly stop: number;
  };
  /** Day or good-till-cancelled. Omit and the client keeps its standing default: market → day,
   *  held (limit/stop) → gtc. The desk passes the member's own choice through (#3407 P1). */
  readonly time_in_force?: "day" | "gtc";
  /** Sent only when given (a desk close naming its buy, `trading/close-order-id.ts`, #5967);
   *  omitted, the body is byte-for-byte what it was before. */
  readonly client_order_id?: string;
}

/** Shared by every Alpaca client wrapper: non-2xx becomes a typed AlpacaApiError. */
export function ensureOk<T>(response: { status: number; body: unknown }): T {
  if (response.status < 200 || response.status >= 300) {
    throw new AlpacaApiError(response.status, response.body);
  }
  return response.body as T;
}

/**
 * Typed wrapper over the Alpaca paper Trading API endpoints we use. All HTTP flows
 * through the injected transport, so this is fully unit-testable with a fake.
 */
export class AlpacaTradingClient {
  private readonly transport: AlpacaTradingTransport;

  constructor(transport: AlpacaTradingTransport) {
    this.transport = transport;
  }

  async getAccount(): Promise<AlpacaAccount> {
    return ensureOk<AlpacaAccount>(await this.transport.get("/v2/account"));
  }

  async getPositions(): Promise<AlpacaPosition[]> {
    return ensureOk<AlpacaPosition[]>(await this.transport.get("/v2/positions"));
  }

  /**
   * Equity + flow-adjusted cumulative return over a window (`/v2/account/portfolio/history`). `period`
   * is Alpaca's `number+unit` form (`"1W"`, `"1M"`, `"3M"`, `"1A"`, …); `timeframe` defaults to `"1D"`
   * — daily resolution is valid for every window this app shows and keeps payloads small, so the
   * four windows the net-worth view needs (7D/1M/3M/1Y) are four cheap calls, each returning the
   * window's own `base_value` → last-`equity` arc (Alpaca's own flow-adjusted return, never a
   * locally differenced guess that a deposit would distort). A non-2xx throws `AlpacaApiError`, same
   * as every other read — the caller swallows it per-account so one unreachable account never blanks
   * the aggregate.
   */
  async getPortfolioHistory(period: string, timeframe = "1D"): Promise<AlpacaPortfolioHistory> {
    const query = new URLSearchParams({ period, timeframe });
    return ensureOk<AlpacaPortfolioHistory>(
      await this.transport.get(`/v2/account/portfolio/history?${query.toString()}`),
    );
  }

  /**
   * The same endpoint as `getPortfolioHistory`, addressed by an explicit date range instead of
   * Alpaca's `period` token — for YTD/ALL (#3186 slice 2), which aren't `period` tokens Alpaca
   * accepts. `dateStart`/`dateEnd` are `YYYY-MM-DD`; `dateEnd` is optional (Alpaca defaults it to
   * today).
   */
  async getPortfolioHistoryByRange(
    dateStart: string,
    dateEnd?: string,
    timeframe = "1D",
  ): Promise<AlpacaPortfolioHistory> {
    const query = new URLSearchParams({
      date_start: dateStart,
      timeframe,
      ...(dateEnd ? { date_end: dateEnd } : {}),
    });
    return ensureOk<AlpacaPortfolioHistory>(
      await this.transport.get(`/v2/account/portfolio/history?${query.toString()}`),
    );
  }

  /** Most-recent orders (any status), newest first — the account's transaction history. Read
   *  nested, so a multi-leg order arrives with its legs beneath it and a reader can tell which
   *  legs were one spread (`unrollOrderLegs`, #8991); the flat list names no parent. */
  getRecentOrders(limit = RECENT_ORDER_WINDOW): Promise<AlpacaOrder[]> {
    return this.listOrders({ limit, nested: true });
  }

  /**
   * One page of order history, newest first. `until` (an ISO timestamp, exclusive, matched on
   * submission time) is the pagination cursor: pass the previous page's oldest `submitted_at` to
   * walk arbitrarily far back — Alpaca caps `limit` at 500 per request but keeps the full record.
   * `status` defaults to "all" (today's behavior); pass "open" for the Open Orders panel — Alpaca
   * is the store of record for a pending order, so there is nothing else to maintain here.
   */
  async listOrders(
    params: {
      limit?: number;
      until?: string;
      status?: "open" | "closed" | "all";
      /** Roll an `mleg` order's legs up under its parent. Off by default (every existing caller's
       *  flat list); the bots' no-stacking fence turns it on so a resting spread is seen whole. */
      nested?: boolean;
    } = {},
  ): Promise<AlpacaOrder[]> {
    const query = new URLSearchParams({
      status: params.status ?? "all",
      limit: String(params.limit ?? 15),
      direction: "desc",
      nested: params.nested ? "true" : "false",
      ...(params.until ? { until: params.until } : {}),
    });
    return ensureOk<AlpacaOrder[]>(await this.transport.get(`/v2/orders?${query.toString()}`));
  }

  /** One order by id, with whatever fill data Alpaca has for it right now — the read
   *  `AlpacaBrokerAdapter.submit()`'s post-fill poll uses to learn the real `filled_avg_price`/
   *  `filled_qty` a market order's initial "accepted" response doesn't yet carry. An unknown id
   *  throws `AlpacaApiError`, same as any other non-2xx response. `nested` rolls an `mleg`
   *  order's legs (and their per-leg fills) up under it; off by default, so the path every
   *  existing caller reads is unchanged. */
  async getOrder(id: string, params: { nested?: boolean } = {}): Promise<AlpacaOrder> {
    const query = params.nested ? "?nested=true" : "";
    return ensureOk<AlpacaOrder>(await this.transport.get(`/v2/orders/${id}${query}`));
  }

  /** The order a submitter stamped with `clientOrderId`, legs included — how a bot finds out
   *  whether a POST whose answer it never saw actually landed. Alpaca answers 404 for an id it has
   *  never seen, which is the honest "no such order" and comes back as `undefined`; any other
   *  failure throws `AlpacaApiError` like every other read. */
  async getOrderByClientOrderId(clientOrderId: string): Promise<AlpacaOrder | undefined> {
    const query = new URLSearchParams({ client_order_id: clientOrderId });
    const response = await this.transport.get(`/v2/orders:by_client_order_id?${query.toString()}`);
    if (response.status === 404) return undefined;
    return ensureOk<AlpacaOrder>(response);
  }

  /** Cancels a still-open order. Alpaca returns 204 on success; a filled/already-canceled order
   *  (or an unknown id) throws `AlpacaApiError`, same as any other non-2xx response. */
  async cancelOrder(id: string): Promise<void> {
    const response = await this.transport.delete(`/v2/orders/${id}`);
    if (response.status < 200 || response.status >= 300) {
      throw new AlpacaApiError(response.status, response.body);
    }
  }

  /** Replaces a working order (Alpaca `PATCH /v2/orders/{id}`): the broker cancels the old id
   *  and answers with the NEW order, whose `replaces` names the old one. Only the fields given
   *  change. A filled/cancelled order, or an empty change, throws `AlpacaApiError` like any
   *  other non-2xx; a transport without `patch` throws before touching the network. */
  async replaceOrder(id: string, params: ReplaceOrderParams): Promise<AlpacaOrder> {
    if (!this.transport.patch) {
      throw new Error("this trading transport cannot replace orders (no PATCH)");
    }
    const body = {
      ...(params.qty !== undefined ? { qty: params.qty } : {}),
      ...(params.limit_price !== undefined ? { limit_price: params.limit_price } : {}),
      ...(params.stop_price !== undefined ? { stop_price: params.stop_price } : {}),
      ...(params.time_in_force !== undefined ? { time_in_force: params.time_in_force } : {}),
      ...(params.client_order_id ? { client_order_id: params.client_order_id } : {}),
    };
    return ensureOk<AlpacaOrder>(await this.transport.patch(`/v2/orders/${id}`, body));
  }

  /** Market clock — whether the market is currently open. */
  async isMarketOpen(): Promise<boolean> {
    return (await this.getClock()).isOpen;
  }

  /**
   * The full market clock: open now, plus Alpaca's own `next_open` / `next_close` (ISO, ET
   * offset). `nextOpen` is the ONLY honest source for "when does the next session start" — it
   * carries exchange holidays (Labor Day 2026-09-07 → next open Tuesday 2026-09-08), which a
   * weekday calculation silently gets wrong (docs/LESSONS.md, 2026-09-04).
   */
  async getClock(): Promise<{ isOpen: boolean; nextOpen?: string; nextClose?: string }> {
    const clock = ensureOk<{ is_open?: boolean; next_open?: string; next_close?: string }>(
      await this.transport.get("/v2/clock"),
    );
    return {
      isOpen: clock.is_open === true,
      ...(typeof clock.next_open === "string" ? { nextOpen: clock.next_open } : {}),
      ...(typeof clock.next_close === "string" ? { nextClose: clock.next_close } : {}),
    };
  }

  /**
   * The exchange calendar `[start, end]` (`YYYY-MM-DD`): one row per session with its real open and
   * close on New York's wall clock — holidays absent, a half day closing "13:00" (#8248). Returned
   * raw: `calendarDays` in `src/domain/market-clock.ts` is the one parser, and it refuses a body
   * that isn't the shape rather than half-reading it.
   */
  async getCalendar(start: string, end: string): Promise<unknown> {
    const query = new URLSearchParams({ start, end });
    return ensureOk<unknown>(await this.transport.get(`/v2/calendar?${query.toString()}`));
  }

  /** NYSE's multi-market clock (`/v3/clock`): today's phase, when it ends, and the next open and
   *  close. Raw, for `brokerClock` in `src/domain/market-clock.ts` to parse (#8248). */
  async getMarketClock(): Promise<unknown> {
    return ensureOk<unknown>(await this.transport.get("/v3/clock?markets=NYSE"));
  }

  async placeOrder(params: PlaceOrderParams): Promise<AlpacaOrder> {
    const type = params.type ?? "market";
    const response = await this.transport.post("/v2/orders", {
      symbol: params.symbol,
      qty: params.qty,
      side: params.side,
      type,
      // A held (limit/stop) order must outlive the trading day it was placed on — a stop-loss
      // that silently expired overnight wouldn't be protecting anything. Market orders keep the
      // existing "day" behavior unchanged.
      time_in_force: params.time_in_force ?? (type === "market" ? "day" : "gtc"),
      ...(params.limit_price !== undefined ? { limit_price: params.limit_price } : {}),
      ...(params.stop_price !== undefined ? { stop_price: params.stop_price } : {}),
      ...(params.client_order_id ? { client_order_id: params.client_order_id } : {}),
      // Alpaca's bracket shape: one order, two child legs it holds until the entry fills. Never
      // `extended_hours` — a bracket is refused outside regular hours, and its exits act only in them.
      ...(params.bracket
        ? {
            order_class: "bracket",
            take_profit: { limit_price: params.bracket.takeProfit },
            stop_loss: { stop_price: params.bracket.stop },
          }
        : {}),
    });
    return ensureOk<AlpacaOrder>(response);
  }
}
