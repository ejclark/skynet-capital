import { mkdtempSync, rmSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AlpacaOrder, AlpacaTradingClient } from "../../src/alpaca/alpaca-trading-client.js";
import {
  activitiesFromMessage,
  type TradeUpdateMessage,
} from "../../src/alpaca/trade-updates-stream-events.js";
import type { OptionOrderLeg } from "../../src/autonomous/decision-db-leg-orders.js";
import {
  backfillParticipantActivity,
  reconcileBrokerActivity,
  recoverStreamGap,
} from "../../src/observatory/activity-backfill.js";
import { JsonlActivityStore } from "../../src/observatory/activity-store.js";
import { buildParticipantSnapshot } from "../../src/observatory/participant-snapshot.js";
import type { DashboardServerConfig } from "../../src/server/dashboard-server-config.js";
import { heldActivity } from "../../src/server/held-activity.js";
import { serveNetWorthJson } from "../../src/server/networth-api-routes.js";

/**
 * #9057: a spread closed in ONE multi-leg order is one close on the Accounts page's booked-P/L
 * records, whichever path banked its fill. The live stream tags each leg line with its parent, but
 * a fill banked by the boot reconcile, the gap re-read or the backfill carries no parent, and the
 * per-order fold kept that fuller line — so the records scored the vertical leg by leg: a +$800
 * "biggest win" out of a spread that lost $200.
 *
 * Every line here is written by the real writer, into a real JSONL ledger, read back through the
 * production reader (`heldActivity`), and served by the real route.
 *
 * The spread: a put credit vertical, opened by a stream fill (sell the 500 put @ 8.00, buy the 490
 * put @ 3.00, $500 credit), closed in one order (buy the 500 back @ 18.00, sell the 490 @ 11.00,
 * $700 debit). Net −$200.
 */

const SHORT = "SPY261120P00500000";
const LONG = "SPY261120P00490000";
const OPEN_AT = "2026-11-10T15:00:00.000Z";
const CLOSE_NEW_AT = "2026-11-12T15:00:00.000Z";
const CLOSE_FILL_AT = "2026-11-12T15:00:05.000Z";
const ID = "sauron";

interface Leg {
  readonly id: string;
  readonly symbol: string;
  readonly side: "buy" | "sell";
  readonly price: number;
}
const OPEN_LEGS: readonly Leg[] = [
  { id: "open-short", symbol: SHORT, side: "sell", price: 8 },
  { id: "open-long", symbol: LONG, side: "buy", price: 3 },
];
const CLOSE_LEGS: readonly Leg[] = [
  { id: "close-short", symbol: SHORT, side: "buy", price: 18 },
  { id: "close-long", symbol: LONG, side: "sell", price: 11 },
];

/** One `trade_updates` message for a multi-leg order — the shape `activitiesFromMessage` reads. */
function mlegUpdate(
  parentId: string,
  legs: readonly Leg[],
  event: "new" | "fill",
  at: string,
): TradeUpdateMessage {
  const filled = event === "fill";
  return {
    stream: "trade_updates",
    data: {
      event,
      timestamp: at,
      order: {
        id: parentId,
        order_class: "mleg",
        status: filled ? "filled" : "new",
        legs: legs.map((leg) => ({
          id: leg.id,
          symbol: leg.symbol,
          side: leg.side,
          qty: "1",
          filled_qty: filled ? "1" : "0",
          ...(filled ? { filled_avg_price: leg.price.toFixed(2) } : {}),
          status: filled ? "filled" : "new",
        })),
      },
    },
  };
}

/** The broker's flat order list (`nested=false`, what boot, gap recovery and the backfill read):
 *  each leg as its own order, with nothing naming its parent. */
function flatOrders(legs: readonly Leg[], at: string): AlpacaOrder[] {
  return legs.map(
    (leg) =>
      ({
        id: leg.id,
        symbol: leg.symbol,
        side: leg.side,
        qty: "1",
        filled_qty: "1",
        filled_avg_price: leg.price.toFixed(2),
        status: "filled",
        submitted_at: at,
        filled_at: at,
      }) as AlpacaOrder,
  );
}

function fakeRes(): { res: ServerResponse; body: () => Record<string, unknown> } {
  let text = "";
  const res = {
    writeHead: () => res,
    end: (b?: string) => {
      text = b ?? "";
    },
  } as unknown as ServerResponse;
  return { res, body: () => JSON.parse(text) };
}

const sauron = {
  id: ID,
  displayName: "Sauron",
  kind: "bot" as const,
  cash: 100_000,
  equity: 100_000,
  positions: [],
};

const quietClient = {
  getAccount: async () => ({
    id: "x",
    cash: "100000",
    portfolio_value: "100000",
    status: "ACTIVE",
  }),
  getPortfolioHistoryByRange: async () => undefined,
  getPortfolioHistory: async () => undefined,
} as unknown as AlpacaTradingClient;

interface RecordRow {
  readonly kind: string;
  readonly amount: string;
  readonly symbol?: string;
  readonly returnPct?: string;
}

async function servedRecords(
  store: JsonlActivityStore,
  over: Partial<DashboardServerConfig> = {},
): Promise<string[]> {
  const { res, body } = fakeRes();
  const config = {
    hub: { getState: () => ({ generatedAt: "t", participants: [sauron], collisions: [] }) },
    auth: { providerIds: ["google"] },
    resolveOwnerIds: () => [ID],
    tradingClientFor: () => quietClient,
    readTradeActivity: heldActivity(store),
    ...over,
  } as unknown as DashboardServerConfig;
  await serveNetWorthJson(res, config, { email: "eric@example.com" } as never);
  const [row] = body().accounts as { records?: RecordRow[] }[];
  return (row?.records ?? []).map((r) =>
    [r.kind, r.amount, r.symbol, r.returnPct].filter(Boolean).join(" · "),
  );
}

/** What every path must serve: one −$200 close, never a winning leg — measured on the spread's
 *  $500 max risk (a $10-wide put vertical that took in $500), never on both legs' premiums (#9186). */
const ONE_SPREAD_LOSS = [
  `biggest-loss · −$200 · ${SHORT} / ${LONG} · −40.00%`,
  "worst-day · −$200",
];

describe("booked-P/L records on a spread closed in one order (#9057)", () => {
  let dir: string;
  let store: JsonlActivityStore;

  const journal = async (message: TradeUpdateMessage) => {
    for (const line of activitiesFromMessage(message, ID)) await store.record(line);
  };
  /** The open filled live, and the close's `new` update journaled live with its parent. */
  const openAndCloseNewByStream = async () => {
    await journal(mlegUpdate("open-spread", OPEN_LEGS, "fill", OPEN_AT));
    await journal(mlegUpdate("close-spread", CLOSE_LEGS, "new", CLOSE_NEW_AT));
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "networth-spread-"));
    store = new JsonlActivityStore(dir);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("scores the spread once when every line came off the live stream (the control)", async () => {
    await openAndCloseNewByStream();
    await journal(mlegUpdate("close-spread", CLOSE_LEGS, "fill", CLOSE_FILL_AT));
    expect(await servedRecords(store)).toEqual(ONE_SPREAD_LOSS);
  });

  it("scores it once when the close's fill was banked by the boot reconcile", async () => {
    await openAndCloseNewByStream();
    const activity = flatOrders(CLOSE_LEGS, CLOSE_FILL_AT).map((o) => ({
      orderId: o.id,
      symbol: o.symbol,
      side: o.side,
      quantity: 1,
      filledQuantity: 1,
      price: Number(o.filled_avg_price),
      status: "filled",
      at: CLOSE_FILL_AT,
    }));
    expect(await reconcileBrokerActivity(store, [{ id: ID, activity }])).toBe(2);
    expect(await servedRecords(store)).toEqual(ONE_SPREAD_LOSS);
  });

  it("scores it once when the close's fill was banked by the gap re-read", async () => {
    await openAndCloseNewByStream();
    const gap = await recoverStreamGap({
      participantId: ID,
      store,
      listOrders: async () => flatOrders(CLOSE_LEGS, CLOSE_FILL_AT),
      droppedAt: CLOSE_NEW_AT,
    });
    expect(gap.appended).toBe(2);
    expect(await servedRecords(store)).toEqual(ONE_SPREAD_LOSS);
  });

  it("scores a backfilled bot spread once, through the decision store's leg table", async () => {
    const backfill = await backfillParticipantActivity({
      participantId: ID,
      store,
      listOrders: async () => [
        ...flatOrders(CLOSE_LEGS, CLOSE_FILL_AT),
        ...flatOrders(OPEN_LEGS, OPEN_AT),
      ],
    });
    expect(backfill.appended).toBe(4);
    const legs = new Map<string, OptionOrderLeg>(
      [
        ...OPEN_LEGS.map((leg) => ["open-spread", leg] as const),
        ...CLOSE_LEGS.map((leg) => ["close-spread", leg] as const),
      ].map(([parentOrderId, leg]) => [
        leg.id,
        { legOrderId: leg.id, parentOrderId, occSymbol: leg.symbol, side: leg.side, ratio: 1 },
      ]),
    );
    expect(await servedRecords(store, { findSpreadLeg: (id) => legs.get(id) })).toEqual(
      ONE_SPREAD_LOSS,
    );
  });

  it("joins a leg only to the contract the decision placed: a mismatched leg row is not lineage", async () => {
    await journal(mlegUpdate("open-spread", OPEN_LEGS, "fill", OPEN_AT));
    await backfillParticipantActivity({
      participantId: ID,
      store,
      listOrders: async () => flatOrders(CLOSE_LEGS, CLOSE_FILL_AT),
    });
    // The leg table names the other contract for each closing order — so neither joins.
    const crossed = (id: string): OptionOrderLeg | undefined =>
      id === "close-short"
        ? { legOrderId: id, parentOrderId: "close-spread", occSymbol: LONG, side: "buy", ratio: 1 }
        : undefined;
    expect(await servedRecords(store, { findSpreadLeg: crossed })).toContain(
      `biggest-win · +$800 · ${LONG} · +266.67%`,
    );
  });
});

/**
 * #8991: the same spread when it is a member's own, so the decision store holds no leg table to
 * join through. Opened and closed while the dashboard was down, the legs reach the ledger only
 * through the boot reconcile, the gap re-read or the backfill. Those now read the broker's order
 * list nested, where each multi-leg order carries its legs, and journal each leg with its parent —
 * the tag the live stream writes.
 */
describe("a member's spread banked only from broker reads (#8991)", () => {
  let dir: string;
  let store: JsonlActivityStore;

  /** One multi-leg order as a nested read returns it: no symbol of its own, its legs beneath. */
  const nestedSpread = (parentId: string, legs: readonly Leg[], at: string): AlpacaOrder =>
    ({
      id: parentId,
      symbol: "",
      side: "",
      qty: "1",
      filled_qty: "1",
      status: "filled",
      order_class: "mleg",
      submitted_at: at,
      filled_at: at,
      legs: flatOrders(legs, at),
    }) as unknown as AlpacaOrder;

  /** The broker, faithfully: nested only when asked, flat otherwise. Newest first. */
  const broker = async (params: { nested?: boolean } = {}): Promise<AlpacaOrder[]> =>
    params.nested
      ? [
          nestedSpread("close-spread", CLOSE_LEGS, CLOSE_FILL_AT),
          nestedSpread("open-spread", OPEN_LEGS, OPEN_AT),
        ]
      : [...flatOrders(CLOSE_LEGS, CLOSE_FILL_AT), ...flatOrders(OPEN_LEGS, OPEN_AT)];

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "networth-member-spread-"));
    store = new JsonlActivityStore(dir);
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("scores it once when the boot reconcile banked both orders", async () => {
    const client = {
      getAccount: async () => ({
        id: "x",
        cash: "1000",
        portfolio_value: "1000",
        status: "ACTIVE",
      }),
      getPositions: async () => [],
      getRecentOrders: () => broker({ nested: true }),
      listOrders: broker,
    } as unknown as AlpacaTradingClient;
    const snapshot = await buildParticipantSnapshot(
      {
        id: ID,
        displayName: "Sauron",
        kind: "human",
        credentials: { apiKey: "k", apiSecret: "s" },
      },
      client,
    );
    expect(await reconcileBrokerActivity(store, [snapshot])).toBe(4);
    expect(await servedRecords(store)).toEqual(ONE_SPREAD_LOSS);
  });

  it("scores it once when the backfill banked both orders", async () => {
    const backfill = await backfillParticipantActivity({
      participantId: ID,
      store,
      listOrders: broker,
    });
    expect(backfill.appended).toBe(4);
    expect(await servedRecords(store)).toEqual(ONE_SPREAD_LOSS);
  });

  it("scores it once when the gap re-read banked the close", async () => {
    await backfillParticipantActivity({
      participantId: ID,
      store,
      listOrders: async (params) => (await broker(params)).slice(-1),
    });
    const gap = await recoverStreamGap({
      participantId: ID,
      store,
      listOrders: async (params) => (await broker(params)).slice(0, 1),
      droppedAt: CLOSE_NEW_AT,
    });
    expect(gap.appended).toBe(2);
    expect(await servedRecords(store)).toEqual(ONE_SPREAD_LOSS);
  });
});
