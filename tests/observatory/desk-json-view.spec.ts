import {
  deskActivityView as deskActivityPage,
  deskView,
} from "../../src/observatory/desk-json-view.js";
import { orderOriginIndex } from "../../src/observatory/order-origin.js";
import type { ParticipantSnapshot } from "../../src/observatory/participant-snapshot.js";
import type { OpenLot, RoundTripLedger } from "../../src/trading/round-trips.js";

/** PR 5 (issue #2287) made `deskActivityView` return a paginated `{activity, nextCursor}` page
 *  rather than a bare array — unwrap `.activity` once here so the existing bare-array assertions
 *  below stay unchanged. */
const deskActivityView = (...args: Parameters<typeof deskActivityPage>) =>
  deskActivityPage(...args).activity;

/** The desk's JSON twin: same figures as the blotter, formatted once, filterable raws alongside. */

const snapshot = (over: Partial<ParticipantSnapshot> = {}): ParticipantSnapshot => ({
  id: "sauron",
  displayName: "Sauron",
  kind: "bot",
  cash: 11_090,
  equity: 100_000,
  positions: [
    { symbol: "AAPL", quantity: 200, avgPrice: 189.2, marketValue: 42_930 },
    { symbol: "NVDA261218C00130000", quantity: 6, avgPrice: 7.85, marketValue: 10_920 },
  ],
  activity: [],
  ...over,
});

describe("deskView", () => {
  it("formats the blotter figures and tiles with the page's own helpers", () => {
    const view = deskView(snapshot());
    expect(view).toMatchObject({ id: "sauron", name: "Sauron", kind: "bot" });
    expect(view.tiles.openPositions).toBe(2);
    expect(view.tiles.cash).toBe("$11,090");
    // Sorted by market value: AAPL first.
    expect(view.positions[0]).toMatchObject({ symbol: "AAPL", isOption: false, value: "$42,930" });
    expect(view.positions[1]?.isOption).toBe(true);
    expect(view.positions[1]?.display).not.toBe("NVDA261218C00130000");
  });

  it("carries no detail line for a stock position — the qty column already says it", () => {
    const view = deskView(snapshot());
    expect(view.positions[0]).toMatchObject({ symbol: "AAPL", detail: "" });
  });

  it("carries the contract count as detail for an option position", () => {
    const view = deskView(snapshot());
    expect(view.positions[1]).toMatchObject({ detail: "6 ct" });
  });

  it("carries the raw P/L for client-side filtering, signed formatting for display", () => {
    const view = deskView(snapshot());
    const aapl = view.positions[0];
    expect(aapl?.totalPlRaw).toBeCloseTo(42_930 - 200 * 189.2, 5);
    expect(aapl?.totalPl.startsWith("+") || aapl?.totalPl.startsWith("-")).toBe(true);
  });

  // #5059 (Eric's row spec, #5037): a sold option's return is measured against the premium it
  // collected, as a broker's statement prints it. Over a negative cost basis it read "—", so the
  // phone card's second line had a total and no return. The profile world's put: $255 in, $550
  // to buy back.
  it("measures a sold option's return against the premium collected", () => {
    const view = deskView(
      snapshot({
        positions: [
          { symbol: "CRWV261106P00080000", quantity: -1, avgPrice: 255, marketValue: -550 },
        ],
      }),
    );
    expect(view.positions[0]).toMatchObject({
      totalPl: "−$295",
      totalTone: "neg",
      returnPct: "\u2212116%",
    });
  });

  // Past ±100% the hundredths are noise, and on the phone card they push the size line onto a
  // second row (#5059). Under it they stay: "+3.63%".
  it("rounds a return past 100% to the whole percent", () => {
    const view = deskView(
      snapshot({
        positions: [
          { symbol: "AMD261120C00180000", quantity: 2, avgPrice: 200, marketValue: 1_024 },
        ],
      }),
    );
    expect(view.positions[0]?.returnPct).toBe("+156%");
  });

  // #5709 slice 3: a call bought with the house's exit plan carries it — the take-profit bid per
  // share (2× the per-contract cost ÷ 100) and the time stop 45 days before expiry. A call bought
  // without it, or a held put, carries none.
  it("puts a carried exit plan on the held call, and on nothing else", () => {
    const call = "AMD261120C00180000";
    const put = "CRWV261106P00080000";
    const view = deskView(
      snapshot({
        positions: [
          { symbol: call, quantity: 2, avgPrice: 400, marketValue: 1_024 },
          { symbol: put, quantity: 1, avgPrice: 255, marketValue: 300 },
        ],
      }),
      undefined,
      [],
      undefined,
      new Set(),
      new Set([call, put]),
    );
    const byId = new Map(view.positions.map((p) => [p.symbol, p]));
    expect(byId.get(call)?.exitPlan).toEqual({ takeProfit: 8, timeStop: "2026-10-06" });
    expect(byId.get(put)?.exitPlan).toBeUndefined();
    expect(deskView(snapshot()).positions.every((p) => p.exitPlan === undefined)).toBe(true);
  });

  it("keeps a bought position's return against what it cost", () => {
    const view = deskView(snapshot());
    expect(view.positions[0]?.returnPct).toBe(
      `+${((42_930 / (200 * 189.2) - 1) * 100).toFixed(2)}%`,
    );
  });

  it("reads a position with no cost basis as having no return, never a made-up one", () => {
    const view = deskView(
      snapshot({ positions: [{ symbol: "AAPL", quantity: 10, avgPrice: 0, marketValue: 2_300 }] }),
    );
    expect(view.positions[0]?.returnPct).toBe("—");
  });

  it("keeps an errored account honest — zeros stay absent, the error rides along", () => {
    const view = deskView(snapshot({ positions: [], error: "account unreachable" }));
    expect(view.error).toBe("account unreachable");
    expect(view.positions).toEqual([]);
  });

  it("renders no lots at all with no ledger — today's aggregate-only row, unchanged", () => {
    const view = deskView(snapshot());
    expect(view.positions[0]?.lots).toBeUndefined();
  });

  it("carries an empty considerations list when nothing is at risk and no catalog is given", () => {
    const view = deskView(snapshot());
    expect(view.considerations).toEqual([]);
  });

  it("folds a matching play into considerations when the catalog is threaded in", () => {
    const view = deskView(snapshot(), undefined, [
      {
        id: "aapl-earnings",
        symbol: "AAPL",
        symbols: ["AAPL"],
        description: "Long into the print.",
        enter: "D-20",
        exitTakeProfit: "none",
        exitCutLosses: "D-5",
        hold: "flat",
        evidence: "internal study",
        window: "D-20 to D-6",
        size: { conservative: 0.02, standard: 0.05, aggressive: 0.1 },
        traits: [],
        metrics: [],
      },
    ]);
    expect(view.considerations).toEqual([
      expect.objectContaining({ kind: "opportunity", symbol: "AAPL" }),
    ]);
  });
});

/** Slice 1 of #3186 — the positions accordion's lot breakdown. */
describe("deskView allocation (#3689 slice 5)", () => {
  it("splits the money into shares, options and cash, adding to 100%", () => {
    const { allocation } = deskView(snapshot());
    // 42,930 shares + 10,920 options + 11,090 cash = 64,940.
    expect(allocation).toMatchObject({
      shares: "$42,930",
      options: "$10,920",
      cash: "$11,090",
      cashShare: "17.1%",
      shareCount: 200,
    });
    expect(allocation.sharesPct + allocation.optionsPct + allocation.cashPct).toBeCloseTo(100, 10);
  });

  it("leaves a short out of the bar rather than drawing a negative slice", () => {
    const { allocation } = deskView(
      snapshot({
        positions: [
          { symbol: "AAPL", quantity: 100, avgPrice: 100, marketValue: 10_000 },
          { symbol: "TSLA", quantity: -10, avgPrice: 400, marketValue: -4_000 },
        ],
        cash: 10_000,
      }),
    );
    expect(allocation.sharesPct).toBeCloseTo(50, 10);
    // The short still counts toward exposure: 100 − 10 shares.
    expect(allocation.shareCount).toBe(90);
  });

  // #4964: the map scales each weight by `sharesPct + optionsPct`, so weights must share the
  // bar's long-only base. Over net invested, the stock below read 1,000% beside a -900 sold put.
  it("weighs each position against what's held, so a sold option can't inflate the rest", () => {
    const view = deskView(
      snapshot({
        positions: [
          { symbol: "AAPL", quantity: 10, avgPrice: 100, marketValue: 1_000 },
          { symbol: "TSLA261017P00400000", quantity: -1, avgPrice: 9, marketValue: -900 },
        ],
        cash: 9_000,
      }),
    );
    const [aapl, put] = view.positions;
    expect(aapl?.weightPct).toBeCloseTo(100, 10);
    expect(put?.weightPct).toBe(0);
    // Stock's share of the whole account, as the map computes it: 1,000 of 10,000.
    const investedShare = view.allocation.sharesPct + view.allocation.optionsPct;
    expect(((aapl?.weightPct ?? 0) / 100) * investedShare).toBeCloseTo(10, 10);
  });
});

describe("deskView lots", () => {
  const ledgerWith = (open: OpenLot[]): RoundTripLedger => ({
    trips: [],
    open,
    unpricedFills: 0,
    unmatchedSellQuantity: 0,
    writtenQuantity: 0,
    truncated: false,
  });

  it("splits a position into lots that sum exactly back to the parent row", () => {
    // 100 @ $180.00 + 100 @ $198.40 = $37,840.00, the same as avgPrice(189.2) × qty(200).
    const ledger = ledgerWith([
      { symbol: "AAPL", quantity: 100, price: 180, at: "2026-09-10T14:00:00Z" },
      { symbol: "AAPL", quantity: 100, price: 198.4, at: "2026-09-15T14:00:00Z" },
    ]);
    const view = deskView(snapshot(), ledger);
    const aapl = view.positions[0];
    expect(aapl?.lots).toHaveLength(2);
    const lots = aapl?.lots ?? [];

    const sumOf = (field: "quantity" | "costBasis" | "value" | "dayPl" | "totalPl") =>
      lots.reduce((sum, lot) => sum + Number(lot[field].replace(/[^0-9.-]/g, "")), 0);

    expect(sumOf("quantity")).toBe(200);
    expect(sumOf("costBasis")).toBeCloseTo(200 * 189.2, 0);
    expect(sumOf("value")).toBeCloseTo(42_930, 0);
    expect(sumOf("dayPl")).toBeCloseTo(Number(aapl?.dayPl.replace(/[^0-9.-]/g, "")), 0);
    expect(sumOf("totalPl")).toBeCloseTo(aapl?.totalPlRaw ?? Number.NaN, 0);
  });

  // #6169: the row's basis is Alpaca's `avg_entry_price` (same-day buys averaged, compressed FIFO
  // overnight); the buys keep their own fill prices and a sell relieves the oldest first. Buy 56 @
  // $210 and 22 @ $213, sell 22: Alpaca holds 56 @ $210.846… = $11,807; the buys hold 34 @ $210 +
  // 22 @ $213 = $11,826. Overnight the day's buys compress to one lot at that same average before
  // the sell, so it lands on the same figures.
  describe("partition against the row, with and without a partial sell", () => {
    const avg = (56 * 210 + 22 * 213) / 78;
    const afterSell = (at: string) => ({
      position: snapshot({
        positions: [{ symbol: "AAPL", quantity: 56, avgPrice: avg, marketValue: 56 * 215 }],
      }),
      open: [
        { symbol: "AAPL", quantity: 34, price: 210, at },
        { symbol: "AAPL", quantity: 22, price: 213, at },
      ],
    });
    const fixtures = [
      {
        name: "no sell",
        position: snapshot(),
        open: [
          { symbol: "AAPL", quantity: 100, price: 180, at: "2026-09-10T14:00:00Z" },
          { symbol: "AAPL", quantity: 100, price: 198.4, at: "2026-09-15T14:00:00Z" },
        ],
        gap: 0,
      },
      {
        name: "a same-day partial sell",
        ...afterSell("2026-10-26T14:00:00Z"),
        gap: 11_826 - 56 * avg,
      },
      {
        name: "an overnight partial sell",
        ...afterSell("2026-10-23T14:00:00Z"),
        gap: 11_826 - 56 * avg,
      },
    ];
    const raw = (text: string) => Number(text.replace(/−/g, "-").replace(/[^0-9.-]/g, ""));

    for (const { name, position, open, gap } of fixtures) {
      it(`sums the buys to the row, cost basis off by basisGap — ${name}`, () => {
        const row = deskView(position, ledgerWith(open)).positions[0];
        const lots = row?.lots ?? [];
        const sumOf = (field: "quantity" | "costBasis" | "value" | "totalPl") =>
          lots.reduce((sum, lot) => sum + raw(lot[field]), 0);

        expect(row?.basisGap).toBeCloseTo(gap, 6);
        expect(sumOf("quantity")).toBe(raw(row?.quantity ?? ""));
        expect(sumOf("value")).toBeCloseTo(raw(row?.value ?? ""), 0);
        // Whole-dollar display: each lot rounds on its own, so allow a dollar per lot.
        expect(
          Math.abs(sumOf("costBasis") - (raw(row?.costBasis ?? "") + gap)),
        ).toBeLessThanOrEqual(lots.length);
        expect(
          Math.abs(sumOf("totalPl") - ((row?.totalPlRaw ?? Number.NaN) - gap)),
        ).toBeLessThanOrEqual(lots.length);
      });
    }

    it("says the gap in words — both figures, the signed difference, and why", () => {
      const { position, open } = afterSell("2026-10-26T14:00:00Z");
      const row = deskView(position, ledgerWith(open)).positions[0];
      expect(row?.basisNote).toBe(
        "Alpaca averages these 56 shares at $210.85 ($11,807); each buy below keeps its own price " +
          "($11,826), so the buys' P/L totals −$19 against the row's. Sold + held P/L is the same " +
          "either way.",
      );
      // The row keeps Alpaca's figures.
      expect(row?.costBasis).toBe("$11,807");
    });

    it("adds no line when the gap rounds under a dollar", () => {
      const row = deskView(snapshot(), ledgerWith(fixtures[0]?.open ?? [])).positions[0];
      expect(row?.basisNote).toBeUndefined();
    });
  });

  it("shows only whole-dollar cost basis on a lot, never cents", () => {
    const ledger = ledgerWith([
      { symbol: "AAPL", quantity: 200, price: 189.2, at: "2026-09-10T14:00:00Z" },
    ]);
    const view = deskView(snapshot(), ledger);
    expect(view.positions[0]?.lots?.[0]?.costBasis).not.toMatch(/\.\d\d$/);
  });

  it("omits lots when the reconstructed quantity doesn't cover the whole position", () => {
    // Only 150 of AAPL's 200 shares are visible — a truncated window, not a full breakdown.
    const ledger = ledgerWith([
      { symbol: "AAPL", quantity: 150, price: 189.2, at: "2026-09-10T14:00:00Z" },
    ]);
    expect(deskView(snapshot(), ledger).positions[0]?.lots).toBeUndefined();
  });

  it("omits lots for a written/short position — inverted P&L isn't rendered here", () => {
    const ledger = ledgerWith([
      { symbol: "AAPL", quantity: 200, price: 189.2, at: "2026-09-10T14:00:00Z", short: true },
    ]);
    expect(deskView(snapshot(), ledger).positions[0]?.lots).toBeUndefined();
  });

  // #5091: a cut-off fill window can leave only buys on the ledger under a position that is now
  // short. Their sizes match the short's in absolute terms, but they are not its buys — listed,
  // each would offer "Close this buy", a sell that adds to the short.
  it("omits lots when buys sum to a short position's size — the sign has to match too", () => {
    const short = snapshot({
      positions: [{ symbol: "TSLA", quantity: -100, avgPrice: 400, marketValue: -40_000 }],
    });
    const ledger = ledgerWith([
      { symbol: "TSLA", quantity: 100, price: 380, at: "2026-09-10T14:00:00Z" },
    ]);
    expect(deskView(short, ledger).positions[0]?.lots).toBeUndefined();
  });

  it("omits lots for a symbol the ledger never opened", () => {
    expect(deskView(snapshot(), ledgerWith([])).positions[0]?.lots).toBeUndefined();
  });
});

describe("deskActivityView", () => {
  const line = (over: Record<string, unknown>) => ({
    orderId: "ord-1",
    participantId: "sauron",
    symbol: "NVDA",
    side: "buy" as const,
    quantity: 100,
    filledQuantity: 0,
    status: "new",
    at: "2026-08-28T14:00:00Z",
    source: "stream" as const,
    ...over,
  });

  it("collapses journal lines to the latest state per order, newest first, provenance kept", () => {
    const view = deskActivityView([
      line({}),
      line({ filledQuantity: 100, status: "filled", price: 176.1, at: "2026-08-28T14:00:05Z" }),
      line({
        orderId: "ord-0",
        symbol: "AAPL",
        side: "sell",
        at: "2026-08-27T10:00:00Z",
        source: "backfill",
        filledQuantity: 40,
        status: "filled",
        price: 145.2,
      }),
    ]);
    expect(view).toHaveLength(2);
    expect(view[0]).toMatchObject({ orderId: "ord-1", status: "filled", price: "$176.10" });
    expect(view[1]).toMatchObject({ orderId: "ord-0", backfilled: true });
  });

  it("renders a missing price as an em dash, never a fabricated number", () => {
    expect(deskActivityView([line({})])[0]?.price).toBe("—");
  });

  it("says who placed each order once audit evidence is handed in", () => {
    const origins = orderOriginIndex(
      [{ participantId: "sauron", orderId: "ord-1", at: "2026-08-28T13:00:00Z" }],
      "human",
    );
    const view = deskActivityView(
      [line({}), line({ orderId: "ord-2", at: "2026-08-28T15:00:00Z" })],
      origins,
    );
    expect(view.find((e) => e.orderId === "ord-1")?.origin).toBe("desk");
    expect(view.find((e) => e.orderId === "ord-2")?.origin).toBe("alpaca-direct");
  });

  it("defaults every row to unknown with no evidence — knowledge and authorship stay separate", () => {
    // `source: "broker"` says the reconcile learned the row; it says nothing about who placed it.
    expect(deskActivityView([line({ source: "broker" })])[0]?.origin).toBe("unknown");
  });

  describe("pagination (PR 5, issue #2287)", () => {
    const lines = Array.from({ length: 5 }, (_, i) =>
      line({ orderId: `ord-${i}`, at: `2026-08-28T14:0${i}:00Z` }),
    );

    it("clamps limit to [1, 100] and omits nextCursor when the page isn't full", () => {
      const page = deskActivityPage(lines, undefined, { limit: 1_000 });
      expect(page.activity).toHaveLength(5);
      expect(page).not.toHaveProperty("nextCursor");
    });

    it("pages with an exclusive before cursor, newest first", () => {
      const first = deskActivityPage(lines, undefined, { limit: 2 });
      expect(first.activity.map((e) => e.orderId)).toEqual(["ord-4", "ord-3"]);
      expect(first.nextCursor).toBe("2026-08-28T14:03:00Z|ord-3"); // time|id (#4802)

      const next = deskActivityPage(lines, undefined, { limit: 2, before: first.nextCursor });
      expect(next.activity.map((e) => e.orderId)).toEqual(["ord-2", "ord-1"]);
    });
  });
});
