import {
  bookedRecords,
  bookingDays,
  PARTIAL_HISTORY_NOTE,
} from "../../src/observatory/booked-records.js";
import { lifecycleOrderId } from "../../src/observatory/option-lifecycle-activity.js";
import type { RoundTrip } from "../../src/trading/round-trips.js";

/** A closed trip with the fields the records read; the rest are filler. */
const trip = (
  closedAt: string,
  realized: number,
  opts: {
    orderId?: string;
    symbol?: string;
    entryPrice?: number;
    quantity?: number;
    short?: boolean;
  } = {},
): RoundTrip => {
  const quantity = opts.quantity ?? 1;
  const entryPrice = opts.entryPrice ?? 1_000;
  return {
    symbol: opts.symbol ?? "AAPL",
    quantity,
    entryPrice,
    exitPrice: entryPrice + realized / quantity,
    openedAt: "2026-11-02T15:00:00.000Z",
    closedAt,
    realized,
    returnPct: (realized / (entryPrice * quantity)) * 100,
    holdMs: 0,
    ...(opts.orderId ? { orderId: opts.orderId } : {}),
    ...(opts.short ? { short: true } : {}),
  };
};

const byKind = (trips: RoundTrip[]) =>
  Object.fromEntries(bookedRecords({ trips }).records.map((r) => [r.kind, r]));

describe("booked-P/L records (#8285)", () => {
  describe("given an account with no closed trades", () => {
    it("shows no record row — no zero, no placeholder", () => {
      expect(bookedRecords({ trips: [] }).records).toEqual([]);
    });
  });

  describe("given one closing order that closed several FIFO lots", () => {
    const trips = [
      trip("2026-11-03T15:00:00.000Z", 300, { orderId: "o1", entryPrice: 100, quantity: 10 }),
      trip("2026-11-03T15:00:00.000Z", 200, { orderId: "o1", entryPrice: 150, quantity: 10 }),
      trip("2026-11-04T15:00:00.000Z", 400, { orderId: "o2", entryPrice: 100, quantity: 10 }),
    ];

    it("scores the close as one record, summed across the lots it closed", () => {
      const win = byKind(trips)["biggest-win"];
      expect(win?.realized).toBe(500);
      expect(win?.amount).toBe("+$500");
    });

    it("measures its return on the cost of every lot it closed", () => {
      // 500 booked on 1,000 + 1,500 of cost.
      expect(byKind(trips)["biggest-win"]?.returnPct).toBe("+20.00%");
    });

    it("names the symbol and the US/Eastern date of the close", () => {
      const win = byKind(trips)["biggest-win"];
      expect(win?.symbol).toBe("AAPL");
      expect(win?.day).toBe("2026-11-03");
      expect(win?.date).toBe("Nov 3, 2026");
    });
  });

  describe("given wins and losses on different days", () => {
    const trips = [
      trip("2026-11-03T15:00:00.000Z", 900, { orderId: "a" }),
      trip("2026-11-03T16:00:00.000Z", -200, { orderId: "b" }),
      trip("2026-11-04T15:00:00.000Z", -650, { orderId: "c", symbol: "SPY" }),
      trip("2026-11-05T15:00:00.000Z", 100, { orderId: "d" }),
    ];

    it("keeps all four records, each with a word and a sign, never hue alone", () => {
      const r = byKind(trips);
      expect(r["biggest-win"]).toMatchObject({
        label: "Biggest win",
        amount: "+$900",
        tone: "pos",
      });
      expect(r["biggest-loss"]).toMatchObject({
        label: "Biggest loss",
        amount: "−$650",
        tone: "neg",
        symbol: "SPY",
      });
      expect(r["best-day"]).toMatchObject({
        label: "Best day",
        amount: "+$700",
        day: "2026-11-03",
      });
      expect(r["worst-day"]).toMatchObject({ label: "Worst day", amount: "−$650" });
    });

    it("a day record carries no symbol or return — it is many closes", () => {
      const day = byKind(trips)["best-day"];
      expect(day?.symbol).toBeUndefined();
      expect(day?.returnPct).toBeUndefined();
    });
  });

  describe("given only winning closes", () => {
    it("shows no loss and no worst day, rather than a $0 loss", () => {
      const r = byKind([trip("2026-11-03T15:00:00.000Z", 50, { orderId: "a" })]);
      expect(Object.keys(r).sort()).toEqual(["best-day", "biggest-win"]);
    });
  });

  describe("given an expiry trip the broker reported without an order id", () => {
    const trips = [
      trip("2026-11-06T21:00:00.000Z", -1_200, { symbol: "SPY261106P00500000" }),
      trip("2026-11-06T15:00:00.000Z", 300, { orderId: "a" }),
    ];

    it("is not a single close, so it never becomes the biggest loss", () => {
      expect(byKind(trips)["biggest-loss"]).toBeUndefined();
    });

    it("still counts toward its day, because the ledger gave it a realized result", () => {
      expect(byKind(trips)["worst-day"]?.realized).toBe(-900);
    });
  });

  // #9056: the durable ledger's lifecycle writer stamps every expiry and assignment with a
  // `lifecycle:<activity id>` order id, so the trip reaching here HAS an order id. It is still not
  // a close a member placed.
  describe("given an expiry the lifecycle sweep journaled with its namespaced order id", () => {
    it("is not a single close, so a put that expired worthless is no biggest loss", () => {
      const trips = [
        trip("2026-11-06T21:00:00.000Z", -1_200, {
          orderId: lifecycleOrderId("20261106000000000::11111111-2222-3333-4444-555555555555"),
          symbol: "SPY261106P00500000",
        }),
      ];
      const r = byKind(trips);
      expect(r["biggest-loss"]).toBeUndefined();
      expect(r["worst-day"]?.amount).toBe("−$1,200");
    });

    it("scores a credit vertical left to expire as its day, never leg by leg", () => {
      const trips = [
        trip("2026-11-06T21:00:00.000Z", 800, {
          orderId: lifecycleOrderId("20261106000000000::short"),
          symbol: "SPY261106P00500000",
        }),
        trip("2026-11-06T21:00:00.000Z", -300, {
          orderId: lifecycleOrderId("20261106000000000::long"),
          symbol: "SPY261106P00490000",
        }),
      ];
      const r = byKind(trips);
      expect(r["biggest-win"]).toBeUndefined();
      expect(r["biggest-loss"]).toBeUndefined();
      expect(r["best-day"]?.amount).toBe("+$500");
    });
  });

  describe("given a spread closed in one multi-leg order", () => {
    const trips = [
      trip("2026-11-05T15:00:00.000Z", 800, { orderId: "leg-short", symbol: "SPY261120P00500000" }),
      trip("2026-11-05T15:00:00.000Z", -1_000, {
        orderId: "leg-long",
        symbol: "SPY261120P00490000",
      }),
    ];
    const parentOf = new Map([
      ["leg-short", "spread-1"],
      ["leg-long", "spread-1"],
    ]);

    it("scores the spread as one close, so a winning leg never reads as a win", () => {
      const r = Object.fromEntries(
        bookedRecords({ trips }, { parentOf }).records.map((x) => [x.kind, x]),
      );
      expect(r["biggest-win"]).toBeUndefined();
      expect(r["biggest-loss"]?.amount).toBe("−$200");
      expect(r["biggest-loss"]?.symbol).toBe("SPY261120P00500000 / SPY261120P00490000");
    });
  });

  // #9186: a spread's return is on what the spread cost, never on its legs' premiums added up.
  // Trip prices are per contract (the ledger scales by 100), so 500 is a $5.00 premium.
  describe("given a debit vertical closed in one order", () => {
    // Buy the 600 call @ 5.00, sell the 610 call @ 2.00: a $300 net debit. Closed for +$600.
    const trips = [
      trip("2026-11-05T15:00:00.000Z", 800, {
        orderId: "leg-long",
        symbol: "SPY261120C00600000",
        entryPrice: 500,
      }),
      trip("2026-11-05T15:00:00.000Z", -200, {
        orderId: "leg-short",
        symbol: "SPY261120C00610000",
        entryPrice: 200,
        short: true,
      }),
    ];
    const parentOf = new Map([
      ["leg-long", "spread-1"],
      ["leg-short", "spread-1"],
    ]);

    it("measures its return on the $300 net debit, never the $700 of both legs' premiums", () => {
      const [win] = bookedRecords({ trips }, { parentOf }).records;
      expect(win).toMatchObject({ kind: "biggest-win", amount: "+$600", returnPct: "+200.00%" });
    });
  });

  describe("given a credit vertical closed in one order", () => {
    // Sell the 500 put @ 8.00, buy the 490 put @ 3.00: a $500 credit on a $10-wide spread, so
    // $500 of max risk. Closed for −$200.
    const legs = (longSymbol: string) => [
      trip("2026-11-12T15:00:00.000Z", -1_000, {
        orderId: "leg-short",
        symbol: "SPY261120P00500000",
        entryPrice: 800,
        short: true,
      }),
      trip("2026-11-12T15:00:00.000Z", 800, {
        orderId: "leg-long",
        symbol: longSymbol,
        entryPrice: 300,
      }),
    ];
    const parentOf = new Map([
      ["leg-short", "spread-1"],
      ["leg-long", "spread-1"],
    ]);

    it("measures its return on the spread's $500 max risk", () => {
      const [loss] = bookedRecords({ trips: legs("SPY261120P00490000") }, { parentOf }).records;
      expect(loss).toMatchObject({ kind: "biggest-loss", amount: "−$200", returnPct: "−40.00%" });
    });

    it("carries no return when its legs expire on different days, so no max risk can be stated", () => {
      const [loss] = bookedRecords({ trips: legs("SPY261218P00490000") }, { parentOf }).records;
      expect(loss?.amount).toBe("−$200");
      expect(loss?.returnPct).toBeUndefined();
    });
  });

  describe("given a written put closed alone", () => {
    it("still measures it on the premium, as the ledger rows do", () => {
      const [win] = bookedRecords({
        trips: [
          trip("2026-11-12T15:00:00.000Z", 300, {
            orderId: "btc",
            symbol: "SPY261120P00500000",
            entryPrice: 400,
            short: true,
          }),
        ],
      }).records;
      expect(win?.returnPct).toBe("+75.00%");
    });
  });

  // #9186: a sale with no buy on record (shares an assigned put delivered) is outside FIFO, so its
  // loss never reaches these records. They must not claim to be all-time.
  describe("given a ledger that is not the whole history", () => {
    const trips = [trip("2026-11-03T15:00:00.000Z", 300, { orderId: "a" })];

    it("says what is missing instead of claiming all-time", () => {
      expect(bookedRecords({ trips, truncated: true }).note).toBe(PARTIAL_HISTORY_NOTE);
    });

    it("carries no note when every sale matched a buy", () => {
      expect(bookedRecords({ trips, truncated: false }).note).toBeUndefined();
    });
  });

  describe("given a close that rounds to $0", () => {
    it("is no result, so it sets no record", () => {
      expect(
        bookedRecords({ trips: [trip("2026-11-03T15:00:00.000Z", 0.4, { orderId: "a" })] }).records,
      ).toEqual([]);
    });
  });

  describe("booking days are US/Eastern calendar days", () => {
    it("puts a close at 01:00 UTC on the previous Eastern day", () => {
      const days = bookingDays([trip("2026-11-04T01:00:00.000Z", 10)]);
      expect(days.map((d) => d.day)).toEqual(["2026-11-03"]);
    });
  });

  describe("booked P/L sums to the closed lots", () => {
    it("the day totals add up to every trip's realized result, to the cent", () => {
      const trips = [
        trip("2026-11-03T15:00:00.000Z", 123.45, { orderId: "a" }),
        trip("2026-11-03T19:59:00.000Z", -23.4, { orderId: "a" }),
        trip("2026-11-04T15:00:00.000Z", 999.99),
        trip("2026-11-07T15:00:00.000Z", -500.01, { orderId: "z" }),
      ];
      const days = bookingDays(trips);
      const booked = days.reduce((sum, d) => sum + d.realized, 0);
      const lots = trips.reduce((sum, t) => sum + t.realized, 0);
      expect(booked).toBeCloseTo(lots, 9);
    });
  });

  describe("a tie keeps the first close that set the record", () => {
    it("is broken only by a strictly bigger result", () => {
      const r = byKind([
        trip("2026-11-03T15:00:00.000Z", 400, { orderId: "first", symbol: "MSFT" }),
        trip("2026-11-04T15:00:00.000Z", 400, { orderId: "second", symbol: "NVDA" }),
      ]);
      expect(r["biggest-win"]?.symbol).toBe("MSFT");
    });
  });
});
