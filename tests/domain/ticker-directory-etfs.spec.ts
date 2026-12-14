import { ETFS } from "../../src/domain/ticker-directory/etfs.js";
import { searchTickers, TICKER_DIRECTORY } from "../../src/domain/ticker-directory/index.js";

const bySymbol = (symbol: string) => ETFS.find((e) => e.symbol === symbol);

describe("the ETFs slice of the ticker directory", () => {
  describe("when every row is read", () => {
    it("lists a real slice, not an empty placeholder", () => {
      expect(ETFS.length).toBeGreaterThan(0);
    });

    it("labels each row with the ETF sector", () => {
      for (const entry of ETFS) {
        expect(entry.sector).toBe("ETF");
      }
    });

    it("keeps symbols as upper-case tickers a member could type into the symbol field", () => {
      for (const entry of ETFS) {
        expect(entry.symbol).toMatch(/^[A-Z]{1,5}$/);
      }
    });

    it("gives each row a trimmed, non-empty fund name", () => {
      for (const entry of ETFS) {
        expect(entry.name).not.toBe("");
        expect(entry.name).toBe(entry.name.trim());
      }
    });

    it("lists no symbol twice", () => {
      const symbols = ETFS.map((e) => e.symbol);
      expect(new Set(symbols).size).toBe(symbols.length);
    });
  });

  describe("when a member looks for the well-known funds", () => {
    it.each([
      ["SPY", "SPDR S&P 500 ETF"],
      ["QQQ", "Invesco QQQ Trust (Nasdaq-100)"],
      ["IWM", "iShares Russell 2000 ETF"],
      ["GLD", "SPDR Gold Shares"],
      ["TLT", "iShares 20+ Year Treasury Bond ETF"],
    ])("finds %s as %s", (symbol, name) => {
      expect(bySymbol(symbol)?.name).toBe(name);
    });

    it("covers the broad-market index funds", () => {
      for (const symbol of ["SPY", "QQQ", "IWM", "DIA", "VTI", "VOO"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });

    it("covers all eleven Select Sector SPDR funds", () => {
      const sectorFunds = [
        "XLK",
        "XLF",
        "XLE",
        "XLV",
        "XLY",
        "XLP",
        "XLI",
        "XLU",
        "XLB",
        "XLRE",
        "XLC",
      ];
      for (const symbol of sectorFunds) {
        expect(bySymbol(symbol)?.name).toContain("Select Sector SPDR");
      }
    });

    it("covers commodity, bond and international funds as well as equity indexes", () => {
      for (const symbol of ["GLD", "SLV", "USO", "TLT", "HYG", "EWJ", "EEM"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });
  });

  describe("when the slice is combined into the full directory", () => {
    it("keeps every row, in its listed order, as one contiguous run", () => {
      const first = TICKER_DIRECTORY.findIndex((e) => e.symbol === ETFS[0]?.symbol);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(TICKER_DIRECTORY.slice(first, first + ETFS.length)).toEqual(ETFS);
    });

    it("shares no symbol with another sector's slice", () => {
      const own = new Set(ETFS.map((e) => e.symbol));
      const others = TICKER_DIRECTORY.filter((e) => e.sector !== "ETF");
      expect(others.filter((e) => own.has(e.symbol))).toEqual([]);
    });

    it("surfaces an ETF at the top when a member types its exact symbol", () => {
      expect(searchTickers("SPY")[0]).toEqual(bySymbol("SPY"));
    });

    it("surfaces an ETF when a member types part of its fund name", () => {
      const symbols = searchTickers("semiconductor").map((e) => e.symbol);
      expect(symbols).toEqual(expect.arrayContaining(["SMH", "SOXX"]));
    });

    it("surfaces the gold fund when a member types the commodity instead of a ticker", () => {
      const symbols = searchTickers("gold", 20).map((e) => e.symbol);
      expect(symbols).toContain("GLD");
    });
  });
});
