import type { AlpacaOrder } from "../../src/alpaca/alpaca-trading-client.js";
import { unrollOrderLegs } from "../../src/alpaca/order-legs.js";

/**
 * #8991: a nested order read, unrolled into the orders the ledger journals. A multi-leg spread's
 * legs name their parent, as the live stream's lines do; a bracket's legs do not, so a take-profit
 * is never folded into the entry it protects.
 */

const AT = "2026-11-12T15:00:05.000Z";

const order = (over: Partial<AlpacaOrder> & { id: string }): AlpacaOrder =>
  ({
    symbol: "SPY",
    side: "buy",
    qty: "1",
    filled_qty: "1",
    status: "filled",
    submitted_at: AT,
    filled_at: AT,
    ...over,
  }) as AlpacaOrder;

const shape = (rows: ReturnType<typeof unrollOrderLegs>) =>
  rows.map((r) => [r.order.id, r.parentOrderId ?? null]);

describe("unrollOrderLegs", () => {
  it("replaces a spread with its legs, each naming the spread", () => {
    const spread = order({
      id: "close-spread",
      symbol: "",
      order_class: "mleg",
      legs: [
        order({ id: "close-short", symbol: "SPY261120P00500000" }),
        order({ id: "close-long", symbol: "SPY261120P00490000", side: "sell" }),
      ],
    });
    expect(shape(unrollOrderLegs([spread]))).toEqual([
      ["close-short", "close-spread"],
      ["close-long", "close-spread"],
    ]);
  });

  it("keeps a bracket entry and lists its legs after it, untagged", () => {
    const bracket = order({
      id: "entry",
      order_class: "bracket",
      legs: [order({ id: "take-profit", side: "sell", status: "new", filled_at: null })],
    });
    expect(shape(unrollOrderLegs([bracket, order({ id: "plain" })]))).toEqual([
      ["entry", null],
      ["take-profit", null],
      ["plain", null],
    ]);
  });

  it("keeps a spread the read returned without its legs, as the flat list did", () => {
    const bare = order({ id: "spread", symbol: "", order_class: "mleg" });
    expect(shape(unrollOrderLegs([bare]))).toEqual([["spread", null]]);
  });

  it("stamps a leg with no time of its own with its spread's", () => {
    const spread = order({
      id: "spread",
      symbol: "",
      order_class: "mleg",
      legs: [order({ id: "leg", submitted_at: undefined, filled_at: null })],
    });
    const [leg] = unrollOrderLegs([spread]);
    expect(leg?.order).toMatchObject({ id: "leg", submitted_at: AT, filled_at: AT });
  });
});
