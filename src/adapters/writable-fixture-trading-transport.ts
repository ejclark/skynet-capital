import type { AlpacaTradingTransport } from "../alpaca/trading-transport.js";
import type { JsonResponse } from "../http/fetch-json.js";
import { contractMultiplier, isOccSymbol } from "../trading/option-symbols.js";
import { fixtureCalendar, fixtureMarketClock } from "./fixture-market-hours.js";
import type { AccountFixture } from "./fixture-trading-transport.js";

/**
 * An offline Trading API whose WRITES LAND — the paper account a simulated member can actually
 * change (#change-scenarios). `FixtureTradingTransport` answers every POST/DELETE with a benign
 * no-op so the offline path never rejects an order for the wrong reason; that is right for a
 * screenshot, and it makes the one question a change test asks — "did the member's order land,
 * at the side, size and price they meant?" — unanswerable: the order is never seen again.
 *
 * This transport keeps one account's orders, positions and cash in memory and applies Alpaca's
 * own write contract to them, so everything above it (trade service, desk orders view, blotter)
 * reads back exactly what the member did:
 *
 *  - `POST /v2/orders` — a simple order (stock or OCC contract) or an `mleg` parent. A market
 *    order fills at once at the symbol's mark; a limit fills at the mark when marketable, else it
 *    rests (`new`); a stop / stop-limit rests. A buy that costs more than cash answers 403
 *    "insufficient buying power", Alpaca's own refusal, so a guardrail scenario meets a real wall.
 *  - `order_class: "bracket"` (#8249) — the entry plus two exit legs, a take-profit (sell limit) and
 *    a stop (sell stop), each its own row in a flat read and under the entry's `legs` in a nested
 *    one. The legs read `held` until the entry fills, then `new`; one leg filling cancels the
 *    other, and cancelling the entry cancels both. Alpaca's own refusals: no `extended_hours`, and
 *    each exit at least $0.01 on its side of the base price (the limit, or the touch for a market).
 *  - `PATCH /v2/orders/:id` — replace: the old order becomes `replaced`, the new one `replaces` it.
 *  - `DELETE /v2/orders/:id` · `DELETE /v2/orders` — cancel one · cancel every open order (207).
 *  - `DELETE /v2/positions/:symbol` — close at the mark with a filled market order.
 *
 * WHY NOT THE IN-MEMORY BROKER (`in-memory-broker.ts`): that is a `BrokerPort` — domain intents,
 * long-only, stock-only. The server reads Alpaca REST shapes through this seam, so the honest
 * offline twin of a paper account has to speak those shapes, options and replace included.
 *
 * WHY OPT-IN (`SKYNET_OFFLINE_WRITES=apply`, `runtime/data-source.ts`): the crawl and the journeys
 * replay a frozen book and must read the same bytes on every run; a write that lands mid-suite
 * would change what the next spec sees. A change test boots its own server with writes on.
 *
 * Marks: the price an order fills at — the fixture position's own `market_value / (qty ×
 * multiplier)`, overlaid by `marks` (the replay's last price per symbol). A symbol with no mark
 * never fills a market order (it stays `accepted`, as a real order would before the open) — the
 * transport never invents a price. Ids and stamps are deterministic (a counter and `now()`).
 */
export interface WritableFixtureOptions {
  /** Last known price per symbol (stock ticker or OCC contract), per share. */
  readonly marks?: ReadonlyMap<string, number>;
  /** A quoting market (`synthetic-market-transport.ts`): a buy fills at its ask, a sell at its
   *  bid — the in-memory broker's own rule — and the reads this account does not own (option
   *  contracts) fall through to it. Without one, a fill uses the mark on both sides. */
  readonly market?: MarketSource;
  /** Alpaca's `/v2/clock` as of now. Absent, the fixture's clock (default: open). While it says
   *  closed, a market order queues (`accepted`) and a limit rests, filling at no price until the
   *  open — exactly as a paper account answers an order placed in the evening; the first read once
   *  the market is open fills what has become marketable. */
  readonly clock?: () => { is_open: boolean; next_open?: string; next_close?: string };
  /** The market's "now" for `/v2/calendar` and `/v3/clock` (#8248) — the same pinned instant the
   *  `clock` above reads, so all three agree. Absent, `now`. */
  readonly marketNow?: () => Date;
  /** Told of every fill, the moment it lands — the offline twin of Alpaca's `trade_updates`
   *  stream, so the board shows the new position at once instead of on the next 60s sweep. */
  readonly onFill?: (fill: {
    symbol: string;
    side: "buy" | "sell";
    quantity: number;
    price: number;
    at: string;
  }) => void;
  /** The clock stamped on submitted/filled/cancelled — injectable for deterministic tests. */
  readonly now?: () => Date;
  /** Id prefix, so two accounts' orders never share an id in one server. */
  readonly idPrefix?: string;
}

/** What a fill reads from a market — the quote, plus the reads this account does not own. */
export interface MarketSource {
  quote(symbol: string): { bid: number; ask: number } | undefined;
  get(path: string): Promise<JsonResponse>;
}

interface Order {
  id: string;
  client_order_id: string;
  symbol: string;
  qty: string;
  side: "buy" | "sell";
  type: string;
  time_in_force: string;
  status: string;
  limit_price: string | null;
  stop_price: string | null;
  filled_qty: string;
  filled_avg_price: string | null;
  submitted_at: string;
  filled_at: string | null;
  canceled_at: string | null;
  replaces: string | null;
  replaced_by: string | null;
  order_class: string;
  position_intent?: string;
  asset_class: string;
  legs: Order[] | null;
  ratio_qty?: string;
}

interface Position {
  symbol: string;
  qty: string;
  avg_entry_price: string;
  market_value: string;
  side: "long" | "short";
  asset_class: string;
  lastday_price?: string;
  [key: string]: unknown;
}

/** Alpaca's open statuses — the ones a cancel or replace may still touch. */
const OPEN = new Set(["new", "accepted", "pending_new", "partially_filled", "held"]);
const ORDER_TYPES = new Set(["market", "limit", "stop", "stop_limit"]);

export class WritableFixtureTradingTransport implements AlpacaTradingTransport {
  private readonly account: Record<string, unknown>;
  private cash: number;
  private readonly positions: Position[];
  private readonly orders: Order[];
  private readonly clock: unknown;
  private readonly marks = new Map<string, number>();
  private readonly now: () => Date;
  private readonly idPrefix: string;
  private readonly market: MarketSource | undefined;
  private readonly onFill: WritableFixtureOptions["onFill"];
  private readonly liveClock: WritableFixtureOptions["clock"];
  private readonly marketNow: () => Date;
  private seq = 0;
  /** A bracket leg's id → its entry's, so a fill or cancel reaches the sibling and the parent. */
  private readonly legParent = new Map<string, Order>();

  constructor(fixture: AccountFixture, options: WritableFixtureOptions = {}) {
    this.account = { ...(fixture.account as Record<string, unknown>) };
    this.cash = num(this.account.cash);
    this.positions = asArray(fixture.positions).map((p) => normalisePosition(p));
    this.orders = asArray(fixture.orders).map((o) => ({ ...(o as Order) }));
    this.clock = fixture.clock ?? { is_open: true };
    this.now = options.now ?? (() => new Date());
    this.idPrefix = options.idPrefix ?? "paper";
    this.market = options.market;
    this.onFill = options.onFill;
    this.liveClock = options.clock;
    this.marketNow = options.marketNow ?? this.now;
    for (const p of this.positions) {
      const qty = num(p.qty);
      if (qty !== 0)
        this.marks.set(p.symbol, Math.abs(num(p.market_value) / (qty * mult(p.symbol))));
    }
    for (const [symbol, price] of options.marks ?? []) this.marks.set(symbol, price);
  }

  /** Move a symbol's mark (the replay's tick) — marks every held position to it as well. */
  mark(symbol: string, price: number): void {
    this.marks.set(symbol, price);
    const p = this.positions.find((x) => x.symbol === symbol);
    if (p) p.market_value = money(num(p.qty) * price * mult(symbol));
  }

  get(path: string): Promise<JsonResponse> {
    this.settleQueued();
    const [route, query] = split(path);
    if (route === "/v2/account") return ok(this.accountBody());
    if (route === "/v2/positions") {
      this.revalue();
      return ok(this.positions.map((p) => ({ ...p })));
    }
    if (route === "/v2/clock") return ok(this.liveClock ? this.liveClock() : this.clock);
    if (route === "/v2/calendar") return ok(fixtureCalendar(query, this.marketNow()));
    if (route === "/v3/clock") return ok(fixtureMarketClock(this.marketNow()));
    if (route === "/v2/orders") return ok(this.listOrders(query));
    if (route === "/v2/orders:by_client_order_id") {
      const found = this.orders.find((o) => o.client_order_id === query.get("client_order_id"));
      return found ? ok(found) : notFound();
    }
    const orderId = under(route, "/v2/orders/");
    if (orderId) {
      const found = this.orders.find((o) => o.id === orderId);
      return found ? ok(found) : notFound();
    }
    const symbol = under(route, "/v2/positions/");
    if (symbol) {
      const found = this.positions.find((p) => p.symbol === decodeURIComponent(symbol));
      return found ? ok(found) : notFound();
    }
    return this.market ? this.market.get(path) : notFound();
  }

  post(path: string, body: unknown): Promise<JsonResponse> {
    const [route] = split(path);
    if (route !== "/v2/orders") return notFound();
    const input = (body ?? {}) as Record<string, unknown>;
    const refusal = this.refuse(input);
    if (refusal) return refusal;
    const order = this.place(input);
    return ok(order);
  }

  patch(path: string, body: unknown): Promise<JsonResponse> {
    const id = under(split(path)[0], "/v2/orders/");
    const old = id ? this.orders.find((o) => o.id === id) : undefined;
    if (!old) return notFound();
    if (!OPEN.has(old.status)) return unprocessable(`order is ${old.status}, not open`);
    // A spread is replaced by cancelling it and placing a new one; re-placing its parent as a simple
    // order would land an order with no symbol (code review, change-scenarios PR).
    if (old.order_class === "mleg")
      return unprocessable("a multi-leg order cannot be replaced; cancel it and place a new one");
    // A bracket is one order with linked legs; re-placing a piece as a simple order would cut the
    // link that cancels one exit when the other fills. Not modelled: cancel and place anew.
    if (old.order_class === "bracket")
      return unprocessable(
        "a bracket order cannot be replaced here; cancel it and place a new one",
      );
    const change = (body ?? {}) as Record<string, unknown>;
    if (Object.keys(change).length === 0) return unprocessable("nothing to replace");
    const successor = {
      symbol: old.symbol,
      side: old.side,
      type: old.type,
      qty: change.qty ?? old.qty,
      time_in_force: change.time_in_force ?? old.time_in_force,
      limit_price: change.limit_price ?? old.limit_price ?? undefined,
      stop_price: change.stop_price ?? old.stop_price ?? undefined,
      position_intent: old.position_intent,
      // Alpaca's PATCH: "Automatically generated if not sent" — never inherited from the old order.
      client_order_id: change.client_order_id,
    };
    // The same walls a fresh order meets — a replace that grows a buy past cash is refused, as POST is.
    const refusal = this.refuse(successor);
    if (refusal) return refusal;
    const stamp = this.stamp();
    const next = this.place(successor);
    next.replaces = old.id;
    old.status = "replaced";
    old.replaced_by = next.id;
    old.canceled_at = stamp;
    return ok(next);
  }

  delete(path: string): Promise<JsonResponse> {
    const [route] = split(path);
    if (route === "/v2/orders") {
      const open = this.orders.filter((o) => OPEN.has(o.status));
      for (const o of open) if (OPEN.has(o.status)) this.cancel(o);
      return Promise.resolve({ status: 207, body: open.map((o) => ({ id: o.id, status: 200 })) });
    }
    const orderId = under(route, "/v2/orders/");
    if (orderId) {
      const found = this.orders.find((o) => o.id === orderId);
      if (!found) return notFound();
      if (!OPEN.has(found.status)) return unprocessable(`order is ${found.status}, not open`);
      this.cancel(found);
      return Promise.resolve({ status: 204, body: null });
    }
    const symbol = under(route, "/v2/positions/");
    if (symbol) {
      const held = this.positions.find((p) => p.symbol === decodeURIComponent(symbol));
      if (!held) return notFound();
      const qty = num(held.qty);
      const close = {
        symbol: held.symbol,
        qty: Math.abs(qty),
        side: qty > 0 ? "sell" : "buy",
        type: "market",
      };
      // Shares a bracket's exits hold can't be closed out from under them (#8249).
      return this.refuseReserved(close, Math.abs(qty)) ?? ok(this.place(close));
    }
    return notFound();
  }

  // --- internals -----------------------------------------------------------------------------

  /** Mark every held position to the quoting market's mid, so value and P/L read as of now. */
  private revalue(): void {
    if (!this.market) return;
    for (const p of this.positions) {
      const q = this.market.quote(p.symbol);
      if (q) p.market_value = money(num(p.qty) * ((q.bid + q.ask) / 2) * mult(p.symbol));
    }
  }

  private accountBody(): Record<string, unknown> {
    this.revalue();
    const held = this.positions.reduce((sum, p) => sum + num(p.market_value), 0);
    return { ...this.account, cash: money(this.cash), portfolio_value: money(this.cash + held) };
  }

  private listOrders(query: URLSearchParams): Order[] {
    const status = query.get("status") ?? "open";
    const limit = Number(query.get("limit") ?? 50);
    const nested = query.get("nested") === "true";
    // Nested, a bracket's legs ride under their entry, and an entry with a working exit is still
    // open (Alpaca lists it so); flat, every leg is a row of its own.
    const open = (o: Order): boolean =>
      OPEN.has(o.status) || (nested && (o.legs ?? []).some((l) => OPEN.has(l.status)));
    const rows = this.orders
      .filter((o) => status === "all" || (status === "open") === open(o))
      .sort((a, b) => (b.submitted_at ?? "").localeCompare(a.submitted_at ?? ""));
    const listed = nested ? rows.filter((o) => !this.legParent.has(o.id)) : rows;
    const page = listed.slice(0, Number.isFinite(limit) && limit > 0 ? limit : 50);
    return nested ? page : page.map((o) => ({ ...o, legs: null }));
  }

  /** Alpaca's own refusals, in its own words — the walls a guardrail scenario must meet. */
  private refuse(input: Record<string, unknown>): Promise<JsonResponse> | undefined {
    const type = String(input.type ?? "market");
    if (!ORDER_TYPES.has(type)) return unprocessable(`invalid order type ${type}`);
    const qty = num(input.qty);
    if (!(qty > 0)) return unprocessable("qty must be > 0");
    if (input.order_class === "mleg") {
      if (!Array.isArray(input.legs) || input.legs.length < 2)
        return unprocessable("mleg needs 2+ legs");
      return undefined;
    }
    if (input.side !== "buy" && input.side !== "sell")
      return unprocessable("side must be buy or sell");
    if (typeof input.symbol !== "string" || input.symbol === "")
      return unprocessable("symbol is required");
    if ((type === "limit" || type === "stop_limit") && !(num(input.limit_price) > 0)) {
      return unprocessable("limit_price is required for a limit order");
    }
    if ((type === "stop" || type === "stop_limit") && !(num(input.stop_price) > 0)) {
      return unprocessable("stop_price is required for a stop order");
    }
    if (input.side === "buy" && this.opensLong(input.symbol, qty)) {
      const price =
        type === "limit" || type === "stop_limit"
          ? num(input.limit_price)
          : this.quote(input.symbol)?.ask;
      const cost = (price ?? 0) * qty * mult(input.symbol);
      if (cost > this.cash + 1e-6) {
        return Promise.resolve({
          status: 403,
          body: { code: 40310000, message: "insufficient buying power" },
        });
      }
    }
    return this.refuseLinked(input, type, qty);
  }

  /** The two walls a bracket adds (#8249): its own shape, and the shares its exits hold. */
  private refuseLinked(
    input: Record<string, unknown>,
    type: string,
    qty: number,
  ): Promise<JsonResponse> | undefined {
    return this.refuseBracket(input, type) ?? this.refuseReserved(input, qty);
  }

  /** Shares a bracket's working exits hold (Alpaca's `held_for_orders`): its entry's quantity,
   *  once per bracket — the take-profit and the stop cover the same shares, one-cancels-other. */
  private reserved(symbol: string): number {
    const entries = new Set<Order>();
    for (const [id, entry] of this.legParent) {
      const leg = this.orders.find((o) => o.id === id);
      if (entry.symbol === symbol && leg && OPEN.has(leg.status)) entries.add(entry);
    }
    return [...entries].reduce((sum, e) => sum + num(e.qty), 0);
  }

  /** A sell of shares a bracket's exits hold is refused, in Alpaca's words, as a paper account
   *  refuses it — never filled into a short the exit would then deepen. */
  private refuseReserved(
    input: Record<string, unknown>,
    qty: number,
  ): Promise<JsonResponse> | undefined {
    if (input.side !== "sell" || typeof input.symbol !== "string") return undefined;
    const reserved = this.reserved(input.symbol);
    if (reserved === 0) return undefined;
    const held = num(this.positions.find((p) => p.symbol === input.symbol)?.qty);
    const available = Math.max(0, held - reserved);
    return qty > available ? insufficientQty(qty, available) : undefined;
  }

  /** Alpaca's bracket walls (none for any other order class): a market or limit entry, no extended hours, and each exit at least a
   *  cent on its side of the base price (the limit, else the touch the entry would meet). */
  private refuseBracket(
    input: Record<string, unknown>,
    type: string,
  ): Promise<JsonResponse> | undefined {
    if (input.order_class !== "bracket") return undefined;
    if (input.extended_hours === true)
      return unprocessable("bracket orders are not allowed in extended hours");
    if (type !== "limit" && type !== "market")
      return unprocessable("bracket orders must be market or limit orders");
    const tp = num((input.take_profit as Record<string, unknown> | undefined)?.limit_price);
    const sl = num((input.stop_loss as Record<string, unknown> | undefined)?.stop_price);
    if (!(tp > 0)) return unprocessable("take_profit.limit_price is required");
    if (!(sl > 0)) return unprocessable("stop_loss.stop_price is required");
    const touch = this.quote(String(input.symbol));
    const base =
      type === "limit" ? num(input.limit_price) : input.side === "buy" ? touch?.ask : touch?.bid;
    return base === undefined ? undefined : offsetRefusal(input.side === "buy", base, tp, sl);
  }

  /** A buy adds to (or opens) a long — a buy that covers a short spends nothing new to check. */
  private opensLong(symbol: string, qty: number): boolean {
    const held = this.positions.find((p) => p.symbol === symbol);
    return !held || num(held.qty) >= 0 || qty > Math.abs(num(held.qty));
  }

  private place(input: Record<string, unknown>): Order {
    this.seq += 1;
    const stamp = this.stamp();
    const id = `${this.idPrefix}-${this.seq}`;
    const isLeg = input.order_class === "mleg";
    const symbol = isLeg ? "" : String(input.symbol);
    const type = String(input.type ?? "market");
    const order: Order = {
      id,
      client_order_id:
        typeof input.client_order_id === "string" ? input.client_order_id : `${id}-client`,
      symbol,
      qty: String(num(input.qty)),
      side: (input.side as "buy" | "sell") ?? "buy",
      type,
      time_in_force: String(input.time_in_force ?? (type === "market" ? "day" : "gtc")),
      status: "new",
      limit_price: input.limit_price !== undefined ? String(num(input.limit_price)) : null,
      stop_price: input.stop_price !== undefined ? String(num(input.stop_price)) : null,
      filled_qty: "0",
      filled_avg_price: null,
      submitted_at: stamp,
      filled_at: null,
      canceled_at: null,
      replaces: null,
      replaced_by: null,
      order_class: isLeg ? "mleg" : "simple",
      asset_class: isLeg || isOccSymbol(symbol) ? "us_option" : "us_equity",
      legs: null,
      ...(typeof input.position_intent === "string"
        ? { position_intent: input.position_intent }
        : {}),
    };
    if (isLeg) {
      order.legs = (input.legs as Record<string, unknown>[]).map((leg, i) => ({
        ...order,
        id: `${id}-leg${i + 1}`,
        client_order_id: `${id}-leg${i + 1}-client`,
        symbol: String(leg.symbol),
        side: leg.side as "buy" | "sell",
        ratio_qty: String(leg.ratio_qty ?? 1),
        order_class: "mleg",
        legs: null,
        ...(typeof leg.position_intent === "string"
          ? { position_intent: leg.position_intent }
          : {}),
      }));
    }
    this.orders.push(order);
    if (input.order_class === "bracket") this.attachExits(order, input);
    if (!isLeg) this.tryFill(order);
    return order;
  }

  /** The bracket's two exit legs, `held` until the entry fills: a take-profit (limit) and a stop,
   *  each on the opposite side, same size and time in force. */
  private attachExits(entry: Order, input: Record<string, unknown>): void {
    entry.order_class = "bracket";
    const side = entry.side === "buy" ? "sell" : "buy";
    const leg = (suffix: string, type: "limit" | "stop", price: string): Order => ({
      ...entry,
      id: `${entry.id}-${suffix}`,
      client_order_id: `${entry.id}-${suffix}-client`,
      side,
      type,
      status: "held",
      limit_price: type === "limit" ? price : null,
      stop_price: type === "stop" ? price : null,
      legs: null,
    });
    const tp = String(num((input.take_profit as Record<string, unknown>).limit_price));
    const sl = String(num((input.stop_loss as Record<string, unknown>).stop_price));
    entry.legs = [leg("tp", "limit", tp), leg("sl", "stop", sl)];
    for (const l of entry.legs) {
      this.legParent.set(l.id, entry);
      this.orders.push(l);
    }
  }

  /** Orders queued while the market was shut fill on the first read after it opens — the paper
   *  account's own behaviour at 9:30 (code review: a long-running world never filled them). */
  private settleQueued(): void {
    if (this.liveClock && !this.liveClock().is_open) return;
    for (const o of this.orders) {
      if ((o.status === "accepted" || o.status === "new") && o.order_class !== "mleg")
        this.tryFill(o);
    }
  }

  /** The market a fill meets: the quoting market's bid/ask, else the mark on both sides. */
  private quote(symbol: string): { bid: number; ask: number } | undefined {
    const quoted = this.market?.quote(symbol);
    if (quoted) return quoted;
    const mark = this.marks.get(symbol);
    return mark === undefined ? undefined : { bid: mark, ask: mark };
  }

  /** Fill at the touch when the order is marketable — never at an invented price. */
  private tryFill(order: Order): void {
    const quote = this.quote(order.symbol);
    const open = this.liveClock
      ? this.liveClock().is_open
      : (this.clock as { is_open?: boolean })?.is_open !== false;
    if (quote === undefined || !open) {
      if (order.type === "market") order.status = "accepted";
      return;
    }
    const mark = order.side === "buy" ? quote.ask : quote.bid;
    const limit = order.limit_price === null ? undefined : num(order.limit_price);
    const marketable =
      order.type === "market" ||
      (order.type === "limit" &&
        limit !== undefined &&
        (order.side === "buy" ? limit >= mark : limit <= mark)) ||
      this.stopLegTriggered(order, mark);
    if (!marketable) return;
    const qty = num(order.qty);
    order.status = "filled";
    order.filled_qty = String(qty);
    order.filled_avg_price = String(mark);
    const at = this.fillStamp(order);
    order.filled_at = at;
    this.apply(order.symbol, order.side === "buy" ? qty : -qty, mark);
    this.onFill?.({ symbol: order.symbol, side: order.side, quantity: qty, price: mark, at });
    this.afterBracketFill(order);
  }

  /** When a fill lands: an order filling on placement carries its submit stamp (as before); a
   *  bracket's exit fills on a later read, so it carries that read's clock, never the entry's. */
  private fillStamp(order: Order): string {
    return this.legParent.has(order.id) ? this.stamp() : order.submitted_at;
  }

  /** A bracket's stop leg triggers when the touch reaches it and sells at the market. Only the
   *  leg: a simple stop keeps resting exactly as before (#8249 changes no existing order's path). */
  private stopLegTriggered(order: Order, mark: number): boolean {
    if (order.type !== "stop" || !this.legParent.has(order.id)) return false;
    const stop = num(order.stop_price);
    return order.side === "sell" ? mark <= stop : mark >= stop;
  }

  /** The entry filled: its exits go live. An exit filled: its sibling is cancelled (one-cancels-other). */
  private afterBracketFill(order: Order): void {
    if (order.order_class !== "bracket") return;
    const parent = this.legParent.get(order.id);
    if (!parent) {
      for (const leg of order.legs ?? []) if (leg.status === "held") leg.status = "new";
      return;
    }
    for (const sibling of parent.legs ?? []) {
      if (sibling !== order && OPEN.has(sibling.status)) this.cancel(sibling);
    }
  }

  private apply(symbol: string, signedQty: number, price: number): void {
    const m = mult(symbol);
    this.cash -= signedQty * price * m;
    const held = this.positions.find((p) => p.symbol === symbol);
    const before = held ? num(held.qty) : 0;
    const after = before + signedQty;
    if (after === 0) {
      if (held) this.positions.splice(this.positions.indexOf(held), 1);
      return;
    }
    const sameWay = before === 0 || Math.sign(before) === Math.sign(signedQty);
    const flipped = before !== 0 && Math.sign(after) !== Math.sign(before);
    const avg =
      flipped || !held
        ? price
        : sameWay
          ? (Math.abs(before) * num(held.avg_entry_price) + Math.abs(signedQty) * price) /
            Math.abs(after)
          : num(held.avg_entry_price);
    const next: Position = {
      ...(held ?? {}),
      symbol,
      qty: String(after),
      avg_entry_price: String(round(avg, 4)),
      market_value: money(after * price * m),
      side: after > 0 ? "long" : "short",
      asset_class: isOccSymbol(symbol) ? "us_option" : "us_equity",
    };
    if (held) this.positions[this.positions.indexOf(held)] = next;
    else this.positions.push(next);
  }

  private cancel(order: Order): void {
    order.status = "canceled";
    order.canceled_at = this.stamp();
    // Cancelling a bracket's entry cancels its exits too (cancel-all reaches them first or after;
    // either way each is cancelled once).
    if (order.order_class !== "bracket" || this.legParent.has(order.id)) return;
    for (const leg of order.legs ?? []) if (OPEN.has(leg.status)) this.cancel(leg);
  }

  private stamp(): string {
    return this.now().toISOString();
  }
}

function normalisePosition(raw: unknown): Position {
  const p = { ...(raw as Position) };
  const qty = num(p.qty);
  return {
    ...p,
    side: (p.side as "long" | "short") ?? (qty < 0 ? "short" : "long"),
    asset_class: p.asset_class ?? (isOccSymbol(p.symbol) ? "us_option" : "us_equity"),
  };
}

/** Each exit at least a cent on its side of the base: a buy's take-profit above and stop below, a
 *  sell's the other way round — in Alpaca's own words. */
function offsetRefusal(
  buy: boolean,
  base: number,
  tp: number,
  sl: number,
): Promise<JsonResponse> | undefined {
  const up = buy ? 1 : -1;
  if (Math.round((tp - base) * 100) * up < 1)
    return unprocessable(
      `take_profit.limit_price must be ${buy ? ">= base_price +" : "<= base_price -"} 0.01`,
    );
  if (Math.round((base - sl) * 100) * up < 1)
    return unprocessable(
      `stop_loss.stop_price must be ${buy ? "<= base_price -" : ">= base_price +"} 0.01`,
    );
  return undefined;
}

const mult = (symbol: string): number => contractMultiplier(symbol);

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : 0;
}

const round = (n: number, places: number): number => Math.round(n * 10 ** places) / 10 ** places;
const money = (n: number): string => round(n, 2).toFixed(2);

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function split(path: string): [string, URLSearchParams] {
  const at = path.indexOf("?");
  return at < 0
    ? [path, new URLSearchParams()]
    : [path.slice(0, at), new URLSearchParams(path.slice(at + 1))];
}

/** The id after `prefix` when `route` is exactly one segment under it. */
function under(route: string, prefix: string): string | undefined {
  if (!route.startsWith(prefix)) return undefined;
  const rest = route.slice(prefix.length);
  return rest !== "" && !rest.includes("/") ? rest : undefined;
}

const ok = (body: unknown): Promise<JsonResponse> => Promise.resolve({ status: 200, body });
const notFound = (): Promise<JsonResponse> =>
  Promise.resolve({ status: 404, body: { message: "not found" } });
const unprocessable = (message: string): Promise<JsonResponse> =>
  Promise.resolve({ status: 422, body: { code: 42210000, message } });
const insufficientQty = (requested: number, available: number): Promise<JsonResponse> =>
  Promise.resolve({
    status: 403,
    body: {
      code: 40310000,
      message: `insufficient qty available for order (requested: ${requested}, available: ${available})`,
    },
  });
