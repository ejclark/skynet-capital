import type { AlpacaOrder } from "../../src/alpaca/alpaca-trading-client.js";
import { activityFromMessage } from "../../src/alpaca/trade-updates-stream-events.js";
import { clientOrderIdPrefix } from "../../src/autonomous/client-order-id.js";
import { recordFromOrder } from "../../src/observatory/activity-store.js";
import { deskLedger, fillsFrom } from "../../src/observatory/desk-data.js";
import type { ActivityView } from "../../src/observatory/participant-snapshot.js";
import { closeClientOrderId, closesEntryOrderIdOf } from "../../src/trading/close-order-id.js";

/**
 * #5967 slice 1 — a close remembers which buy it closes. The desk stamps the buy's broker order id
 * into the close's `client_order_id`; every read of the order hands it back; `fillsFrom` turns it
 * into `closesEntryOrderId`, and the ledger books the sale against that buy.
 */

const BUY_ID = "61e69015-8549-4bfd-b9c3-01e75843f47d";

describe("the close's client order id", () => {
  it("round-trips the buy's id, so the ledger reads back the buy the member picked", () => {
    const stamped = closeClientOrderId(BUY_ID, Date.UTC(2026, 11, 7, 15, 30));
    expect(stamped).toMatch(/^skc1-/);
    expect(stamped?.length).toBeLessThanOrEqual(128);
    expect(stamped).toMatch(/^[A-Za-z0-9._:-]{1,128}$/);
    expect(closesEntryOrderIdOf(stamped)).toBe(BUY_ID);
  });

  it("gives two closes of the same buy two ids — Alpaca refuses a reused one", () => {
    const first = closeClientOrderId(BUY_ID, 1_765_000_000_000);
    const second = closeClientOrderId(BUY_ID, 1_765_000_000_001);
    expect(first).not.toBe(second);
    expect(closesEntryOrderIdOf(second)).toBe(BUY_ID);
  });

  it("refuses an id outside the broker's alphabet rather than stamping it", () => {
    expect(closeClientOrderId("not an id!", 1)).toBeUndefined();
    expect(closeClientOrderId("", 1)).toBeUndefined();
    expect(closeClientOrderId("x".repeat(65), 1)).toBeUndefined();
  });

  it("names no buy for a bot's id, an unstamped order, or nothing", () => {
    expect(closesEntryOrderIdOf("sk1-sauron-NVDA-abc123-0")).toBeUndefined();
    expect(closesEntryOrderIdOf(`${BUY_ID}-client`)).toBeUndefined();
    expect(closesEntryOrderIdOf("skc1-")).toBeUndefined();
    expect(closesEntryOrderIdOf(undefined)).toBeUndefined();
  });

  it("can't be mistaken for a bot's prefix, so a bot's boot sweep never cancels a member's close", () => {
    const stamped = closeClientOrderId(BUY_ID, 1) ?? "";
    expect(stamped.startsWith("sk1-")).toBe(false);
    expect(stamped.startsWith(clientOrderIdPrefix("skc1"))).toBe(false);
  });
});

describe("every read of the order carries the stamp", () => {
  const stamped = closeClientOrderId(BUY_ID, 1_765_000_000_000) ?? "";

  it("the live trade_updates stream journals it", () => {
    const record = activityFromMessage(
      {
        stream: "trade_updates",
        data: {
          event: "fill",
          timestamp: "2026-12-07T15:30:00Z",
          order: {
            id: "sell-1",
            symbol: "NVDA",
            side: "sell",
            qty: "22",
            status: "filled",
            filled_qty: "22",
            filled_avg_price: "213",
            client_order_id: stamped,
          },
        },
      },
      "ann",
    );
    expect(record?.clientOrderId).toBe(stamped);
  });

  it("a backfill or broker-window order journals it", () => {
    const order: AlpacaOrder = {
      id: "sell-1",
      symbol: "NVDA",
      qty: "22",
      side: "sell",
      status: "filled",
      filled_qty: "22",
      filled_avg_price: "213",
      filled_at: "2026-12-07T15:30:00Z",
      client_order_id: stamped,
    };
    expect(recordFromOrder(order, "ann", "backfill")?.clientOrderId).toBe(stamped);
  });

  it("an order the desk never stamped journals no id at all", () => {
    const order: AlpacaOrder = {
      id: "sell-2",
      symbol: "NVDA",
      qty: "1",
      side: "sell",
      status: "filled",
      filled_qty: "1",
      filled_at: "2026-12-07T15:30:00Z",
    };
    expect(recordFromOrder(order, "ann", "backfill")).not.toHaveProperty("clientOrderId");
  });
});

describe("the ledger books a stamped close against the chosen buy", () => {
  const row = (over: Partial<ActivityView> & Pick<ActivityView, "orderId" | "side" | "at">) => ({
    symbol: "NVDA",
    quantity: 10,
    filledQuantity: 10,
    price: 100,
    status: "filled",
    ...over,
  });
  const buys: ActivityView[] = [
    row({ orderId: "buy-a", side: "buy", at: "2026-12-07T14:20:00Z", price: 100 }),
    row({ orderId: "buy-b", side: "buy", at: "2026-12-07T14:25:00Z", price: 101 }),
    row({ orderId: "buy-c", side: "buy", at: "2026-12-07T14:28:00Z", price: 102 }),
  ];

  it("WHEN the close names the newest buy, the two older buys stay whole", () => {
    const close = row({
      orderId: "sell-1",
      side: "sell",
      at: "2026-12-07T15:00:00Z",
      price: 110,
      clientOrderId: closeClientOrderId("buy-c", 1_765_000_000_000),
    });
    expect(fillsFrom([close])[0]?.closesEntryOrderId).toBe("buy-c");
    const ledger = deskLedger({ id: "ann", activity: [...buys, close] });
    expect(ledger.trips).toHaveLength(1);
    expect(ledger.trips[0]).toMatchObject({ entryOrderId: "buy-c", closedChosenBuy: true });
    expect(ledger.open.map((lot) => [lot.entryOrderId, lot.quantity])).toEqual([
      ["buy-a", 10],
      ["buy-b", 10],
    ]);
  });

  it("WHEN the close names no buy (a bot's order, the trade form), it pairs oldest-first as before", () => {
    const close = row({
      orderId: "sell-1",
      side: "sell",
      at: "2026-12-07T15:00:00Z",
      clientOrderId: "sk1-sauron-NVDA-abc-0",
    });
    expect(fillsFrom([close])[0]).not.toHaveProperty("closesEntryOrderId");
    const ledger = deskLedger({ id: "ann", activity: [...buys, close] });
    expect(ledger.trips[0]?.entryOrderId).toBe("buy-a");
    expect(ledger.trips[0]).not.toHaveProperty("closedChosenBuy");
  });

  it("IF the named buy is no longer open, the close pairs oldest-first and says the choice missed", () => {
    const close = row({
      orderId: "sell-1",
      side: "sell",
      at: "2026-12-07T15:00:00Z",
      clientOrderId: closeClientOrderId("buy-gone", 1_765_000_000_000),
    });
    const ledger = deskLedger({ id: "ann", activity: [...buys, close] });
    expect(ledger.trips[0]).toMatchObject({ entryOrderId: "buy-a", closedChosenBuy: false });
  });
});
