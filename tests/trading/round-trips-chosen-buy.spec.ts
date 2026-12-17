/**
 * A sell that names the buy it closes (#5967) — the ledger rule, ahead of any screen using it.
 *
 * EARS (from the issue):
 *  1. WHEN a sell names an open buy, the ledger SHALL reduce that buy's quantity and no other.
 *  2. WHEN a sell names no buy, the ledger SHALL pair it oldest-buy-first exactly as before.
 *  3. IF the named buy is no longer open, THEN the sell SHALL pair oldest-buy-first and the
 *     ledger SHALL say the chosen buy was missed, so a row can say so.
 *  4. Honest P/L (#5967 comment, check 4d): whichever buy a sale is booked against, realized P/L
 *     minus the cost of what is still held equals sell proceeds minus buy cost. Only the split
 *     between sold and held moves; the total never does.
 */
import {
  matchRoundTrips,
  type RoundTripLedger,
  type TradeFill,
  totalRealized,
} from "../../src/trading/round-trips.js";

const buy = (orderId: string, quantity: number, price: number, at: string): TradeFill => ({
  symbol: "NVDA",
  side: "buy",
  quantity,
  price,
  at,
  orderId,
});

/** Three buys of NVDA on one day: 56 @ $210, 22 @ $213, 10 @ $215. */
const THREE_BUYS: readonly TradeFill[] = [
  buy("b1", 56, 210, "2026-10-22T14:25:00.000Z"),
  buy("b2", 22, 213, "2026-10-22T14:28:00.000Z"),
  buy("b3", 10, 215, "2026-10-22T14:31:00.000Z"),
];

const sell = (quantity: number, closes?: string): TradeFill => ({
  symbol: "NVDA",
  side: "sell",
  quantity,
  price: 220,
  at: "2026-10-22T15:00:00.000Z",
  orderId: "s1",
  ...(closes ? { closesEntryOrderId: closes } : {}),
});

const held = (ledger: RoundTripLedger): Record<string, number> =>
  Object.fromEntries(ledger.open.map((lot) => [lot.entryOrderId ?? "?", lot.quantity]));

/** Realized P/L minus the cost of what is still held. Must equal proceeds − cost every way. */
const netOf = (ledger: RoundTripLedger): number =>
  totalRealized(ledger.trips) - ledger.open.reduce((sum, lot) => sum + lot.quantity * lot.price, 0);

describe("a sell that names its buy (#5967)", () => {
  it("closing the newest of three buys leaves the two older buys whole", () => {
    const ledger = matchRoundTrips([...THREE_BUYS, sell(10, "b3")]);
    expect(held(ledger)).toEqual({ b1: 56, b2: 22 });
    expect(ledger.trips).toHaveLength(1);
    expect(ledger.trips[0]).toMatchObject({ entryOrderId: "b3", entryPrice: 215, quantity: 10 });
    expect(ledger.trips[0]?.closedChosenBuy).toBe(true);
  });

  it("closing part of a middle buy shrinks that buy and no other", () => {
    const ledger = matchRoundTrips([...THREE_BUYS, sell(12, "b2")]);
    expect(held(ledger)).toEqual({ b1: 56, b2: 10, b3: 10 });
  });

  it("selling more than the named buy holds takes the rest from the oldest buy", () => {
    const ledger = matchRoundTrips([...THREE_BUYS, sell(15, "b3")]);
    expect(held(ledger)).toEqual({ b1: 51, b2: 22 });
    expect(ledger.trips.map((t) => [t.entryOrderId, t.quantity, t.closedChosenBuy])).toEqual([
      ["b3", 10, true],
      ["b1", 5, false],
    ]);
  });

  it("a sell that names no buy pairs oldest first, exactly as before, and claims no choice", () => {
    const ledger = matchRoundTrips([...THREE_BUYS, sell(10)]);
    expect(held(ledger)).toEqual({ b1: 46, b2: 22, b3: 10 });
    expect(ledger.trips[0]?.entryOrderId).toBe("b1");
    expect(ledger.trips[0]).not.toHaveProperty("closedChosenBuy");
  });

  it("a sell naming a buy that is already closed pairs oldest first and says the choice missed", () => {
    const ledger = matchRoundTrips([
      ...THREE_BUYS,
      sell(10, "b3"),
      { ...sell(5, "b3"), orderId: "s2", at: "2026-10-22T15:05:00.000Z" },
    ]);
    expect(held(ledger)).toEqual({ b1: 51, b2: 22 });
    const second = ledger.trips.filter((t) => t.orderId === "s2");
    expect(second).toEqual([
      expect.objectContaining({ entryOrderId: "b1", closedChosenBuy: false }),
    ]);
  });

  it("a sell naming a buy this history never saw pairs oldest first and says the choice missed", () => {
    const ledger = matchRoundTrips([...THREE_BUYS, sell(10, "nope")]);
    expect(held(ledger)).toEqual({ b1: 46, b2: 22, b3: 10 });
    expect(ledger.trips[0]?.closedChosenBuy).toBe(false);
  });

  it("keeps P/L honest: sold + held nets the same whichever buy the sale is booked against", () => {
    const proceeds = 10 * 220;
    const cost = 56 * 210 + 22 * 213 + 10 * 215;
    const oldestFirst = matchRoundTrips([...THREE_BUYS, sell(10)]);
    const chosen = matchRoundTrips([...THREE_BUYS, sell(10, "b3")]);
    expect(netOf(oldestFirst)).toBeCloseTo(proceeds - cost, 6);
    expect(netOf(chosen)).toBeCloseTo(proceeds - cost, 6);
    // Only the split moves: the chosen (dearer) buy realizes less now and leaves cheaper shares held.
    expect(totalRealized(chosen.trips)).toBeCloseTo(10 * (220 - 215), 6);
    expect(totalRealized(oldestFirst.trips)).toBeCloseTo(10 * (220 - 210), 6);
  });

  it("never lets a named buy on another stock steer this one", () => {
    const ledger = matchRoundTrips([
      ...THREE_BUYS,
      { ...buy("a1", 5, 100, "2026-10-22T14:00:00.000Z"), symbol: "AAPL" },
      sell(10, "a1"),
    ]);
    expect(held(ledger)).toEqual({ b1: 46, b2: 22, b3: 10, a1: 5 });
    expect(ledger.trips[0]?.closedChosenBuy).toBe(false);
  });

  it("buying back a written option can name the write it closes", () => {
    const occ = "NVDA261120P00200000";
    const write = (orderId: string, at: string, price: number): TradeFill => ({
      symbol: occ,
      side: "sell",
      quantity: 1,
      price,
      at,
      orderId,
    });
    const ledger = matchRoundTrips([
      write("w1", "2026-10-22T14:00:00.000Z", 400),
      write("w2", "2026-10-22T14:10:00.000Z", 450),
      {
        symbol: occ,
        side: "buy",
        quantity: 1,
        price: 100,
        at: "2026-10-22T15:00:00.000Z",
        orderId: "c1",
        closesEntryOrderId: "w2",
      },
    ]);
    expect(ledger.open.map((lot) => lot.entryOrderId)).toEqual(["w1"]);
    expect(ledger.trips[0]).toMatchObject({ entryOrderId: "w2", realized: 350, short: true });
  });
});
