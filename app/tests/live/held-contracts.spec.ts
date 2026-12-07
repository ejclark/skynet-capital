import {
  closeLabel,
  closingTap,
  type HeldContract,
  heldLetter,
  heldOnChain,
} from "../../src/live/held-contracts";

/** What the book holds on one chain, and when a chain tap is really a close (#7669). */

/** Both held contracts at the 180 strike, as typed values (no non-null assertions). */
function both(): readonly [HeldContract, HeldContract] {
  const [c, p] = heldOnChain([call, shortPut], "NVDA", "2026-09-18").get(180) ?? [];
  if (!(c && p)) throw new Error("fixture: both contracts should be held at 180");
  return [c, p];
}

const call = { symbol: "NVDA260918C00180000", isOption: true, quantity: "2" };
const shortPut = { symbol: "NVDA260918P00180000", isOption: true, quantity: "-1" };

describe("heldOnChain", () => {
  it("keys the book's contracts on this underlying and expiration by strike", () => {
    const held = heldOnChain([call, shortPut], "nvda", "2026-09-18");
    expect(held.get(180)).toEqual([
      { occ: call.symbol, type: "call", strike: 180, count: 2, short: false },
      { occ: shortPut.symbol, type: "put", strike: 180, count: 1, short: true },
    ]);
  });

  it("skips stock, another underlying and another expiration", () => {
    const held = heldOnChain(
      [
        { symbol: "NVDA", isOption: false, quantity: "10" },
        { symbol: "MSFT260918C00180000", isOption: true, quantity: "1" },
        { symbol: "NVDA261016C00180000", isOption: true, quantity: "1" },
      ],
      "NVDA",
      "2026-09-18",
    );
    expect(held.size).toBe(0);
  });

  it("reads an unreadable count as 0, never as a holding of some other size", () => {
    const held = heldOnChain([{ ...call, quantity: "n/a" }], "NVDA", "2026-09-18");
    expect(held.get(180)?.[0]?.count).toBe(0);
  });
});

describe("heldLetter", () => {
  it("names the side, and both for a call and a put on one strike", () => {
    const [c, p] = both();
    expect(heldLetter([c])).toBe("C");
    expect(heldLetter([p])).toBe("P");
    expect(heldLetter([c, p])).toBe("C/P");
  });
});

describe("closingTap", () => {
  const at = heldOnChain([call, shortPut], "NVDA", "2026-09-18").get(180);

  it("a bid on a contract held long closes it", () => {
    expect(closingTap(at, "call", "bid")?.occ).toBe(call.symbol);
  });

  it("an ask on a contract held short buys it back", () => {
    expect(closingTap(at, "put", "ask")?.occ).toBe(shortPut.symbol);
  });

  it("an ask on a long, a bid on a short, a bare strike or nothing held is no close", () => {
    expect(closingTap(at, "call", "ask")).toBeUndefined();
    expect(closingTap(at, "put", "bid")).toBeUndefined();
    expect(closingTap(at, "call", undefined)).toBeUndefined();
    expect(closingTap(undefined, "call", "bid")).toBeUndefined();
  });
});

describe("closeLabel", () => {
  it("says the verb, the count and the contract", () => {
    const [c, p] = both();
    expect(closeLabel(c, "nvda")).toBe("Close your 2 NVDA $180 calls");
    expect(closeLabel(p, "NVDA")).toBe("Buy back your 1 NVDA $180 put");
  });
});
