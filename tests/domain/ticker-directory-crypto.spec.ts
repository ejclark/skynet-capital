import { CRYPTO } from "../../src/domain/ticker-directory/crypto.js";
import { searchTickers, TICKER_DIRECTORY } from "../../src/domain/ticker-directory/index.js";

const bySymbol = (symbol: string) => CRYPTO.find((e) => e.symbol === symbol);

describe("the crypto slice of the ticker directory", () => {
  describe("when every row is read", () => {
    it("lists a real slice, not an empty placeholder", () => {
      expect(CRYPTO.length).toBeGreaterThan(0);
    });

    it("labels each row with the Crypto sector", () => {
      for (const entry of CRYPTO) {
        expect(entry.sector).toBe("Crypto");
      }
    });

    it("writes each symbol as an upper-case BASE/USD pair, the shape Alpaca lists", () => {
      for (const entry of CRYPTO) {
        expect(entry.symbol).toMatch(/^[A-Z0-9]{2,6}\/USD$/);
      }
    });

    it("gives each row a trimmed, non-empty asset name", () => {
      for (const entry of CRYPTO) {
        expect(entry.name).not.toBe("");
        expect(entry.name).toBe(entry.name.trim());
      }
    });

    it("lists no symbol twice", () => {
      const symbols = CRYPTO.map((e) => e.symbol);
      expect(new Set(symbols).size).toBe(symbols.length);
    });
  });

  describe("when a member looks for the well-known coins", () => {
    it.each([
      ["BTC/USD", "Bitcoin"],
      ["ETH/USD", "Ethereum"],
      ["SOL/USD", "Solana"],
      ["DOGE/USD", "Dogecoin"],
      ["USDC/USD", "USD Coin"],
    ])("finds %s as %s", (symbol, name) => {
      expect(bySymbol(symbol)?.name).toBe(name);
    });
  });

  describe("when the slice is combined into the full directory", () => {
    it("keeps every row, in its listed order, as one contiguous run", () => {
      const first = TICKER_DIRECTORY.findIndex((e) => e.symbol === CRYPTO[0]?.symbol);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(TICKER_DIRECTORY.slice(first, first + CRYPTO.length)).toEqual(CRYPTO);
    });

    it("shares no symbol with another sector's slice", () => {
      const own = new Set(CRYPTO.map((e) => e.symbol));
      const others = TICKER_DIRECTORY.filter((e) => e.sector !== "Crypto");
      expect(others.filter((e) => own.has(e.symbol))).toEqual([]);
    });

    it("surfaces a pair at the top when a member types its exact symbol", () => {
      expect(searchTickers("ETH/USD")[0]).toEqual(bySymbol("ETH/USD"));
    });

    it("surfaces a pair when a member types just the base ticker", () => {
      expect(searchTickers("SOL")[0]).toEqual(bySymbol("SOL/USD"));
    });

    it("surfaces a pair when a member types the coin's name instead of its ticker", () => {
      const symbols = searchTickers("dogecoin").map((e) => e.symbol);
      expect(symbols).toContain("DOGE/USD");
    });

    it("lists Bitcoin ahead of Bitcoin Cash when a member types bitcoin in lower case", () => {
      const symbols = searchTickers("bitcoin").map((e) => e.symbol);
      expect(symbols.indexOf("BTC/USD")).toBeGreaterThanOrEqual(0);
      expect(symbols.indexOf("BTC/USD")).toBeLessThan(symbols.indexOf("BCH/USD"));
    });
  });
});
