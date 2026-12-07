import {
  type AccountNetWorthInput,
  accountsNetWorthView,
  type NetWorthWindowKey,
} from "../../src/observatory/networth-json-view.js";

/**
 * The net-worth view's contract (`/api/accounts/networth`): per-account value/day/ROI formatting,
 * "—" for any figure the broker didn't supply, errored accounts excluded from the aggregate, and
 * the all-accounts total as `Σend / Σbase − 1` per window with a `partial` flag when an account is
 * silently excluded — never a shrunken denominator that misstates the book.
 */

/** Narrow an array/index lookup to a defined value — the biome-safe stand-in for `!` in specs. */
function must<T>(value: T | null | undefined, label: string): T {
  if (value === null || value === undefined) throw new Error(`expected ${label} to be defined`);
  return value;
}

const WINDOWS: Record<NetWorthWindowKey, { returnFraction: number; base: number; end: number }> = {
  "7D": { returnFraction: 0.01, base: 100_000, end: 101_000 },
  "1M": { returnFraction: 0.02, base: 100_000, end: 102_000 },
  "3M": { returnFraction: -0.03, base: 100_000, end: 97_000 },
  "1Y": { returnFraction: 0.12, base: 100_000, end: 112_000 },
};

function account(over: Partial<AccountNetWorthInput> & { id: string }): AccountNetWorthInput {
  return {
    name: over.id,
    kind: "human",
    equity: 101_000,
    cash: 50_000,
    positionCount: 3,
    lastEquity: 100_000,
    windows: WINDOWS,
    ...over,
  } as AccountNetWorthInput;
}

describe("accountsNetWorthView", () => {
  it("formats one account's value, day move, cash, and four ROI windows", () => {
    const view = accountsNetWorthView("t", [account({ id: "human-eric" })]);
    const a = must(view.accounts[0], "accounts[0]");
    expect(a.value).toBe("$101,000");
    expect(a.dayChange).toBe("+$1,000 · +1.00%");
    expect(a.dayTone).toBe("pos");
    expect(a.cash).toBe("$50,000");
    expect(a.windows.map((w) => w.value)).toEqual(["+1.00%", "+2.00%", "\u22123.00%", "+12.00%"]);
    expect(a.windows.every((w) => w.known)).toBe(true);
  });

  // Eric, 2026-11-13: "$757,918 ready to use" while the broker allowed $42,999 for options.
  it("names what can actually be spent as ready, apart from cash, when buying power is below it", () => {
    const view = accountsNetWorthView("t", [
      account({ id: "e", equity: 958_530, cash: 757_918, optionsBuyingPower: 42_999 }),
      account({ id: "f", equity: 100_000, cash: 50_000, optionsBuyingPower: 50_000 }),
      account({ id: "g", equity: 100_000, cash: 50_000 }),
    ]);
    const [e, f, g] = view.accounts;
    expect(e?.ready).toBe("$42,999");
    expect(e?.cash).toBe("$757,918");
    // Nothing held back, or nothing reported: no second figure, cash reads as before.
    expect(f?.ready).toBeUndefined();
    expect(g?.ready).toBeUndefined();
  });

  it("renders '—' for a window the broker did not report, without flipping the tone", () => {
    const view = accountsNetWorthView("t", [
      account({ id: "a", windows: { ...WINDOWS, "1Y": {} } }),
    ]);
    const y = must(
      must(view.accounts[0], "accounts[0]").windows.find((w) => w.label === "1Y"),
      "1Y window",
    );
    expect(y.value).toBe("—");
    expect(y.known).toBe(false);
    expect(y.tone).toBe("flat");
  });

  it("renders the whole row as '—' and excludes the account from the total when it errored", () => {
    const view = accountsNetWorthView("t", [
      account({ id: "good", equity: 100_000, cash: 40_000, positionCount: 1, lastEquity: 99_000 }),
      account({ id: "bad", error: "broker unreachable" }),
    ]);
    const bad = must(
      view.accounts.find((a) => a.id === "bad"),
      "bad account",
    );
    expect(bad.value).toBe("—");
    expect(bad.dayChange).toBe("—");
    expect(bad.windows.every((w) => !w.known)).toBe(true);
    // The total reflects ONLY the good account.
    expect(view.total?.value).toBe("$100,000");
    expect(view.total?.cash).toBe("$40,000");
  });

  it("aggregates value, cash, and positions across accounts", () => {
    const view = accountsNetWorthView("t", [
      account({ id: "a", equity: 100_000, cash: 40_000, positionCount: 2 }),
      account({ id: "b", equity: 200_000, cash: 60_000, positionCount: 5 }),
    ]);
    expect(view.total?.value).toBe("$300,000");
    expect(view.total?.cash).toBe("$100,000");
    expect(view.total?.positionCount).toBe(7);
  });

  it("knows the day move only when EVERY live account knows its previous close", () => {
    const bothKnown = accountsNetWorthView("t", [
      account({ id: "a", equity: 100_000, lastEquity: 99_000 }),
      account({ id: "b", equity: 200_000, lastEquity: 198_000 }),
    ]);
    expect(bothKnown.total?.dayKnown).toBe(true);
    expect(bothKnown.total?.dayChange).toBe("+$3,000 · +1.01%");

    const oneMissing = accountsNetWorthView("t", [
      account({ id: "a", equity: 100_000, lastEquity: 99_000 }),
      account({ id: "b", equity: 200_000, lastEquity: undefined }),
    ]);
    expect(oneMissing.total?.dayKnown).toBe(false);
    expect(oneMissing.total?.dayChange).toBe("—");
  });

  it("lifts a window's flow-adjusted return to the book level as Σend / Σbase − 1", () => {
    const view = accountsNetWorthView("t", [
      account({
        id: "a",
        equity: 101_000,
        windows: { ...WINDOWS, "7D": { returnFraction: 0.01, base: 100_000, end: 101_000 } },
      }),
      account({
        id: "b",
        equity: 205_000,
        windows: { ...WINDOWS, "7D": { returnFraction: 0.025, base: 200_000, end: 205_000 } },
      }),
    ]);
    const w7 = must(
      must(view.total, "total").windows.find((w) => w.label === "7D"),
      "7D window",
    );
    // (101000 + 205000) / (100000 + 200000) − 1 = 306000/300000 − 1 = 0.02 → +2.00%
    expect(w7.value).toBe("+2.00%");
    expect(w7.partial).toBeUndefined();
  });

  it("marks a window partial and aggregates over the reporting subset when an account lacks it", () => {
    const view = accountsNetWorthView("t", [
      account({
        id: "a",
        windows: { ...WINDOWS, "1Y": { returnFraction: 0.1, base: 100_000, end: 110_000 } },
      }),
      account({ id: "b", windows: { ...WINDOWS, "1Y": {} } }),
    ]);
    const y = must(
      must(view.total, "total").windows.find((w) => w.label === "1Y"),
      "1Y window",
    );
    expect(y.value).toBe("+10.00%");
    expect(y.partial).toBe(true);
  });

  it("returns a null total when every owned account errored", () => {
    const view = accountsNetWorthView("t", [account({ id: "a", error: "down" })]);
    expect(view.total).toBeNull();
  });

  it("renders booked P/L (realized, not the mark on what's held) when the account reports it", () => {
    const view = accountsNetWorthView("t", [account({ id: "a", realizedPl: 1_234 })]);
    const a = must(view.accounts[0], "accounts[0]");
    expect(a.bookedPl).toBe("+$1,234");
    expect(a.bookedTone).toBe("pos");
    expect(a.bookedKnown).toBe(true);
  });

  it("reads booked P/L honestly as '—' when the account hasn't reported one yet — never a false $0", () => {
    const view = accountsNetWorthView("t", [account({ id: "a" })]);
    const a = must(view.accounts[0], "accounts[0]");
    expect(a.bookedPl).toBe("—");
    expect(a.bookedTone).toBe("flat");
    expect(a.bookedKnown).toBe(false);
  });

  it("sums booked P/L across the book only once EVERY live account knows its own", () => {
    const bothKnown = accountsNetWorthView("t", [
      account({ id: "a", realizedPl: 500 }),
      account({ id: "b", realizedPl: -200 }),
    ]);
    expect(bothKnown.total?.bookedKnown).toBe(true);
    expect(bothKnown.total?.bookedPl).toBe("+$300");
    expect(bothKnown.total?.bookedTone).toBe("pos");

    const oneMissing = accountsNetWorthView("t", [
      account({ id: "a", realizedPl: 500 }),
      account({ id: "b" }),
    ]);
    expect(oneMissing.total?.bookedKnown).toBe(false);
    expect(oneMissing.total?.bookedPl).toBe("—");
  });
});

describe("idle share (#3689 slice 10)", () => {
  it("says how much of each account, and the book, sits in cash", () => {
    const view = accountsNetWorthView("t", [
      account({ id: "a", equity: 100_000, cash: 33_000 }),
      account({ id: "b", equity: 100_000, cash: 0 }),
    ]);
    expect(view.accounts[0]).toMatchObject({ idle: "33% idle", idlePct: 33 });
    expect(view.accounts[1]).toMatchObject({ idle: "0% idle" });
    expect(view.total).toMatchObject({ idle: "17% idle" });
  });

  // #5100: the head's bar prints both of its parts in dollars — invested is everything that is
  // not cash (the positions at their mark, net of anything sold), so the two add to the total.
  it("says what is invested beside the cash, for each account and the book", () => {
    const view = accountsNetWorthView("t", [
      account({ id: "a", equity: 996_966, cash: 962_800 }),
      account({ id: "b", equity: 100_000, cash: 100_000 }),
    ]);
    expect(view.accounts[0]).toMatchObject({ invested: "$34,166", cash: "$962,800" });
    expect(view.accounts[1]).toMatchObject({ invested: "$0", idlePct: 100 });
    expect(view.total).toMatchObject({ invested: "$34,166" });
  });

  it("adds to the worth it sits under, to the dollar, when the cents round apart", () => {
    // $996,966.40 worth, $962,800.60 cash: the head prints $996,966 and $962,801, so the invested
    // part it prints beside them must be $34,165 — rounding the $34,165.80 difference says $34,166
    // and the two parts would add to a dollar more than the number above them.
    const view = accountsNetWorthView("t", [
      account({ id: "a", equity: 996_966.4, cash: 962_800.6 }),
      account({ id: "b", equity: 100_000.4, cash: -2.5 }),
    ]);
    expect(view.accounts[0]).toMatchObject({
      value: "$996,966",
      cash: "$962,801",
      invested: "$34,165",
    });
    // a negative half rounds up when printed ("-$2"), so the rest is $100,002, not $100,003
    expect(view.accounts[1]).toMatchObject({
      value: "$100,000",
      cash: "-$2",
      invested: "$100,002",
    });
  });

  it("signs a book that is net short — only sold options — rather than calling it nothing", () => {
    // $255 collected for a put that now costs $550 to buy back: the positions are worth −$550
    const view = accountsNetWorthView("t", [account({ id: "a", equity: 99_705, cash: 100_255 })]);
    expect(view.accounts[0]).toMatchObject({ invested: "-$550", idlePct: 100 });
  });

  it("leaves invested out when the value or the cash is unknown, as it does the share", () => {
    const view = accountsNetWorthView("t", [account({ id: "a", cash: undefined })]);
    expect(view.accounts[0]?.invested).toBeUndefined();
    expect(view.accounts[0]?.idlePct).toBeUndefined();
  });
});

describe("windows longer than the account's history (#5211)", () => {
  // History began 9/8; on 10/11 the 1M window reaches back to 9/11 (inside the record) while 3M and
  // 1Y reach past 9/8 — Alpaca answers both with the same since-day-one return.
  const NOW = "2026-10-11T15:00:00.000Z";
  const SAME = { returnFraction: 0.0225, base: 100_000, end: 102_250 };
  const young = {
    ...WINDOWS,
    "1M": { returnFraction: 0.02, base: 100_250, end: 102_250 },
    "3M": SAME,
    "1Y": SAME,
  };
  const bench = { "7D": 0.005, "1M": 0.01, "3M": 0.04, "1Y": 0.15 };

  it("says 'since' the first day for the first window past it and drops the longer ones", () => {
    const view = accountsNetWorthView(
      NOW,
      [account({ id: "a", windows: young, historyStart: "2026-09-08T04:00:00.000Z" })],
      bench,
    );
    const ws = must(view.accounts[0], "accounts[0]").windows;
    expect(ws.map((w) => w.label)).toEqual(["7D", "1M", "Since 9/8"]);
    const since = must(ws[2], "since window");
    expect(since.value).toBe("+2.25%");
    expect(since.note).toBe("the whole record, from 9/8");
    // SPY's 3M return was measured over a quarter the account never had — no comparison
    expect(since.vsBenchmark).toBeUndefined();
    expect(must(ws[1], "1M").vsBenchmark).toBe("+1.0 pts vs S&P");
  });

  it("never shows the same figure under two window labels", () => {
    const view = accountsNetWorthView(NOW, [
      account({ id: "a", windows: young, historyStart: "2026-09-08T04:00:00.000Z" }),
    ]);
    const values = must(view.accounts[0], "accounts[0]").windows.map((w) => w.value);
    expect(new Set(values).size).toBe(values.length);
  });

  it("keeps every window when the history is longer than all of them", () => {
    const view = accountsNetWorthView(NOW, [
      account({ id: "a", historyStart: "2024-01-02T05:00:00.000Z" }),
    ]);
    const ws = must(view.accounts[0], "accounts[0]").windows;
    expect(ws.map((w) => w.label)).toEqual(["7D", "1M", "3M", "1Y"]);
  });

  it("leaves the windows alone when the history start is unknown", () => {
    const view = accountsNetWorthView(NOW, [account({ id: "a", windows: young })]);
    expect(must(view.accounts[0], "accounts[0]").windows).toHaveLength(4);
  });

  it("marks a book window partial when only some accounts are younger than it", () => {
    const view = accountsNetWorthView(NOW, [
      account({ id: "old", historyStart: "2024-01-02T05:00:00.000Z" }),
      account({ id: "new", windows: young, historyStart: "2026-09-08T04:00:00.000Z" }),
    ]);
    const ws = must(view.total, "total").windows;
    expect(ws.map((w) => w.label)).toEqual(["7D", "1M", "3M", "1Y"]);
    expect(ws.map((w) => w.partial === true)).toEqual([false, false, true, true]);
  });

  it("says 'since' the earliest start on the book when every account is younger than a window", () => {
    const view = accountsNetWorthView(NOW, [
      account({ id: "a", windows: young, historyStart: "2026-08-20T04:00:00.000Z" }),
      account({ id: "b", windows: young, historyStart: "2026-09-08T04:00:00.000Z" }),
    ]);
    const ws = must(view.total, "total").windows;
    expect(ws.map((w) => w.label)).toEqual(["7D", "1M", "Since 8/20"]);
    // b's record is shorter than the book's, so the figure covers it only in part
    expect(ws[2]?.partial).toBe(true);
  });
});
