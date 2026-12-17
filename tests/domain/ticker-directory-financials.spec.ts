import { FINANCIALS } from "../../src/domain/ticker-directory/financials.js";
import { searchTickers, TICKER_DIRECTORY } from "../../src/domain/ticker-directory/index.js";

const bySymbol = (symbol: string) => FINANCIALS.find((e) => e.symbol === symbol);

describe("the financials slice of the ticker directory", () => {
  describe("when every row is read", () => {
    it("lists a real slice, not an empty placeholder", () => {
      expect(FINANCIALS.length).toBeGreaterThan(0);
    });

    it("labels each row with the Financials sector", () => {
      for (const entry of FINANCIALS) {
        expect(entry.sector).toBe("Financials");
      }
    });

    it("keeps symbols as upper-case tickers a member could type into the symbol field", () => {
      for (const entry of FINANCIALS) {
        expect(entry.symbol).toMatch(/^[A-Z]{1,5}$/);
      }
    });

    it("gives each row a trimmed, non-empty company name", () => {
      for (const entry of FINANCIALS) {
        expect(entry.name).not.toBe("");
        expect(entry.name).toBe(entry.name.trim());
      }
    });

    it("lists no symbol twice", () => {
      const symbols = FINANCIALS.map((e) => e.symbol);
      expect(new Set(symbols).size).toBe(symbols.length);
    });
  });

  describe("when a member looks for the well-known names", () => {
    it.each([
      ["JPM", "JPMorgan Chase"],
      ["GS", "Goldman Sachs"],
      ["V", "Visa"],
      ["MA", "Mastercard"],
      ["PYPL", "PayPal"],
      ["BLK", "BlackRock"],
      ["COIN", "Coinbase"],
    ])("finds %s as %s", (symbol, name) => {
      expect(bySymbol(symbol)?.name).toBe(name);
    });

    it("covers the big banks", () => {
      for (const symbol of ["JPM", "BAC", "WFC", "C", "GS", "MS"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });

    it("covers card networks, insurers and exchanges as well as banks", () => {
      for (const symbol of ["V", "MA", "AXP", "AIG", "MET", "TRV", "ICE", "CME"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });
  });

  describe("when the slice is combined into the full directory", () => {
    it("keeps every row, in its listed order, as one contiguous run", () => {
      const first = TICKER_DIRECTORY.findIndex((e) => e.symbol === FINANCIALS[0]?.symbol);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(TICKER_DIRECTORY.slice(first, first + FINANCIALS.length)).toEqual(FINANCIALS);
    });

    it("shares no symbol with another sector's slice", () => {
      const own = new Set(FINANCIALS.map((e) => e.symbol));
      const others = TICKER_DIRECTORY.filter((e) => e.sector !== "Financials");
      expect(others.filter((e) => own.has(e.symbol))).toEqual([]);
    });

    it("surfaces a financials name at the top when a member types its exact symbol", () => {
      expect(searchTickers("JPM")[0]).toEqual(bySymbol("JPM"));
    });

    it("surfaces a financials name when a member types part of its company name", () => {
      const symbols = searchTickers("goldman").map((e) => e.symbol);
      expect(symbols).toContain("GS");
    });
  });
});
