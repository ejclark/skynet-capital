import { CONSUMER_DISCRETIONARY } from "../../src/domain/ticker-directory/consumer-discretionary.js";
import { searchTickers, TICKER_DIRECTORY } from "../../src/domain/ticker-directory/index.js";

const bySymbol = (symbol: string) => CONSUMER_DISCRETIONARY.find((e) => e.symbol === symbol);

describe("the consumer discretionary slice of the ticker directory", () => {
  describe("when every row is read", () => {
    it("lists a real slice, not an empty placeholder", () => {
      expect(CONSUMER_DISCRETIONARY.length).toBeGreaterThan(0);
    });

    it("labels each row with the Consumer Discretionary sector", () => {
      for (const entry of CONSUMER_DISCRETIONARY) {
        expect(entry.sector).toBe("Consumer Discretionary");
      }
    });

    it("keeps symbols as upper-case tickers a member could type into the symbol field", () => {
      for (const entry of CONSUMER_DISCRETIONARY) {
        expect(entry.symbol).toMatch(/^[A-Z]{1,5}$/);
      }
    });

    it("gives each row a trimmed, non-empty company name", () => {
      for (const entry of CONSUMER_DISCRETIONARY) {
        expect(entry.name).not.toBe("");
        expect(entry.name).toBe(entry.name.trim());
      }
    });

    it("lists no symbol twice", () => {
      const symbols = CONSUMER_DISCRETIONARY.map((e) => e.symbol);
      expect(new Set(symbols).size).toBe(symbols.length);
    });
  });

  describe("when a member looks for the well-known names", () => {
    it.each([
      ["AMZN", "Amazon"],
      ["TSLA", "Tesla"],
      ["HD", "Home Depot"],
      ["MCD", "McDonald's"],
      ["NKE", "Nike"],
      ["SBUX", "Starbucks"],
      ["CMG", "Chipotle Mexican Grill"],
      ["F", "Ford Motor"],
    ])("finds %s as %s", (symbol, name) => {
      expect(bySymbol(symbol)?.name).toBe(name);
    });

    it("covers the homebuilders, including KB Home", () => {
      for (const symbol of ["DHI", "LEN", "NVR", "PHM", "KBH"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });

    it("covers automakers, cruise lines and restaurants as well as retailers", () => {
      for (const symbol of ["GM", "F", "TSLA", "RCL", "CCL", "YUM", "DPZ", "HD", "LOW"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });
  });

  describe("when the slice is combined into the full directory", () => {
    it("keeps every row, in its listed order, as one contiguous run", () => {
      const first = TICKER_DIRECTORY.findIndex(
        (e) => e.symbol === CONSUMER_DISCRETIONARY[0]?.symbol,
      );
      expect(first).toBeGreaterThanOrEqual(0);
      expect(TICKER_DIRECTORY.slice(first, first + CONSUMER_DISCRETIONARY.length)).toEqual(
        CONSUMER_DISCRETIONARY,
      );
    });

    it("shares no symbol with another sector's slice", () => {
      const own = new Set(CONSUMER_DISCRETIONARY.map((e) => e.symbol));
      const others = TICKER_DIRECTORY.filter((e) => e.sector !== "Consumer Discretionary");
      expect(others.filter((e) => own.has(e.symbol))).toEqual([]);
    });

    it("surfaces a consumer discretionary name at the top when a member types its exact symbol", () => {
      expect(searchTickers("TSLA")[0]).toEqual(bySymbol("TSLA"));
    });

    it("surfaces a consumer discretionary name when a member types part of its company name", () => {
      const symbols = searchTickers("starbucks").map((e) => e.symbol);
      expect(symbols).toContain("SBUX");
    });
  });
});
