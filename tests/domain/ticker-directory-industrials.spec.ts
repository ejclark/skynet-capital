import { searchTickers, TICKER_DIRECTORY } from "../../src/domain/ticker-directory/index.js";
import { INDUSTRIALS } from "../../src/domain/ticker-directory/industrials.js";

const bySymbol = (symbol: string) => INDUSTRIALS.find((e) => e.symbol === symbol);

describe("the industrials slice of the ticker directory", () => {
  describe("when every row is read", () => {
    it("lists a real slice, not an empty placeholder", () => {
      expect(INDUSTRIALS.length).toBeGreaterThan(0);
    });

    it("labels each row with the Industrials sector", () => {
      for (const entry of INDUSTRIALS) {
        expect(entry.sector).toBe("Industrials");
      }
    });

    it("keeps symbols as upper-case tickers a member could type into the symbol field", () => {
      for (const entry of INDUSTRIALS) {
        expect(entry.symbol).toMatch(/^[A-Z]{1,5}$/);
      }
    });

    it("gives each row a trimmed, non-empty company name", () => {
      for (const entry of INDUSTRIALS) {
        expect(entry.name).not.toBe("");
        expect(entry.name).toBe(entry.name.trim());
      }
    });

    it("lists no symbol twice", () => {
      const symbols = INDUSTRIALS.map((e) => e.symbol);
      expect(new Set(symbols).size).toBe(symbols.length);
    });
  });

  describe("when a member looks for the well-known names", () => {
    it.each([
      ["CAT", "Caterpillar"],
      ["BA", "Boeing"],
      ["UPS", "United Parcel Service"],
      ["LMT", "Lockheed Martin"],
      ["GE", "GE Aerospace"],
      ["FDX", "FedEx"],
      ["UNP", "Union Pacific"],
    ])("finds %s as %s", (symbol, name) => {
      expect(bySymbol(symbol)?.name).toBe(name);
    });

    it("covers the aerospace and defense primes", () => {
      for (const symbol of ["BA", "RTX", "LMT", "NOC", "GD", "LHX", "TDG"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });

    it("covers freight, rail and waste haulers as well as machinery", () => {
      for (const symbol of ["UPS", "FDX", "UNP", "CSX", "NSC", "ODFL", "WM", "RSG", "CAT", "DE"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });
  });

  describe("when the slice is combined into the full directory", () => {
    it("keeps every row, in its listed order, as one contiguous run", () => {
      const first = TICKER_DIRECTORY.findIndex((e) => e.symbol === INDUSTRIALS[0]?.symbol);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(TICKER_DIRECTORY.slice(first, first + INDUSTRIALS.length)).toEqual(INDUSTRIALS);
    });

    it("shares no symbol with another sector's slice", () => {
      const own = new Set(INDUSTRIALS.map((e) => e.symbol));
      const others = TICKER_DIRECTORY.filter((e) => e.sector !== "Industrials");
      expect(others.filter((e) => own.has(e.symbol))).toEqual([]);
    });

    it("surfaces an industrials name at the top when a member types its exact symbol", () => {
      expect(searchTickers("CAT")[0]).toEqual(bySymbol("CAT"));
    });

    it("surfaces an industrials name when a member types part of its company name", () => {
      const symbols = searchTickers("lockheed").map((e) => e.symbol);
      expect(symbols).toContain("LMT");
    });
  });
});
