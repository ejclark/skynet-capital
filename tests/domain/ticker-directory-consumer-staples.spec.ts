import { CONSUMER_STAPLES } from "../../src/domain/ticker-directory/consumer-staples.js";
import { searchTickers, TICKER_DIRECTORY } from "../../src/domain/ticker-directory/index.js";

const bySymbol = (symbol: string) => CONSUMER_STAPLES.find((e) => e.symbol === symbol);

describe("the consumer staples slice of the ticker directory", () => {
  describe("when every row is read", () => {
    it("lists a real slice, not an empty placeholder", () => {
      expect(CONSUMER_STAPLES.length).toBeGreaterThan(0);
    });

    it("labels each row with the Consumer Staples sector", () => {
      for (const entry of CONSUMER_STAPLES) {
        expect(entry.sector).toBe("Consumer Staples");
      }
    });

    it("keeps symbols as upper-case tickers a member could type into the symbol field", () => {
      for (const entry of CONSUMER_STAPLES) {
        expect(entry.symbol).toMatch(/^[A-Z]{1,5}$/);
      }
    });

    it("gives each row a trimmed, non-empty company name", () => {
      for (const entry of CONSUMER_STAPLES) {
        expect(entry.name).not.toBe("");
        expect(entry.name).toBe(entry.name.trim());
      }
    });

    it("lists no symbol twice", () => {
      const symbols = CONSUMER_STAPLES.map((e) => e.symbol);
      expect(new Set(symbols).size).toBe(symbols.length);
    });
  });

  describe("when a member looks for the well-known names", () => {
    it.each([
      ["WMT", "Walmart"],
      ["PG", "Procter & Gamble"],
      ["KO", "Coca-Cola"],
      ["PEP", "PepsiCo"],
      ["PM", "Philip Morris International"],
      ["MO", "Altria Group"],
      ["ADM", "Archer-Daniels-Midland"],
    ])("finds %s as %s", (symbol, name) => {
      expect(bySymbol(symbol)?.name).toBe(name);
    });

    it("covers grocers and general-merchandise retailers", () => {
      for (const symbol of ["WMT", "COST", "KR", "TGT", "DG", "DLTR", "SYY"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });

    it("covers household products, food, beverage and tobacco makers", () => {
      for (const symbol of ["PG", "CL", "CLX", "MDLZ", "GIS", "KO", "STZ", "PM", "MO"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });
  });

  describe("when the slice is combined into the full directory", () => {
    it("keeps every row, in its listed order, as one contiguous run", () => {
      const first = TICKER_DIRECTORY.findIndex((e) => e.symbol === CONSUMER_STAPLES[0]?.symbol);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(TICKER_DIRECTORY.slice(first, first + CONSUMER_STAPLES.length)).toEqual(
        CONSUMER_STAPLES,
      );
    });

    it("shares no symbol with another sector's slice", () => {
      const own = new Set(CONSUMER_STAPLES.map((e) => e.symbol));
      const others = TICKER_DIRECTORY.filter((e) => e.sector !== "Consumer Staples");
      expect(others.filter((e) => own.has(e.symbol))).toEqual([]);
    });

    it("surfaces a staples name at the top when a member types its exact symbol", () => {
      expect(searchTickers("KO")[0]).toEqual(bySymbol("KO"));
    });

    it("surfaces a staples name when a member types part of its company name", () => {
      const symbols = searchTickers("altria").map((e) => e.symbol);
      expect(symbols).toContain("MO");
    });
  });
});
