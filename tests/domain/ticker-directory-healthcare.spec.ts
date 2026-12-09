import { HEALTHCARE } from "../../src/domain/ticker-directory/healthcare.js";
import { searchTickers, TICKER_DIRECTORY } from "../../src/domain/ticker-directory/index.js";

const bySymbol = (symbol: string) => HEALTHCARE.find((e) => e.symbol === symbol);

describe("the healthcare slice of the ticker directory", () => {
  describe("when every row is read", () => {
    it("lists a real slice, not an empty placeholder", () => {
      expect(HEALTHCARE.length).toBeGreaterThan(0);
    });

    it("labels each row with the Healthcare sector", () => {
      for (const entry of HEALTHCARE) {
        expect(entry.sector).toBe("Healthcare");
      }
    });

    it("keeps symbols as upper-case tickers a member could type into the symbol field", () => {
      for (const entry of HEALTHCARE) {
        expect(entry.symbol).toMatch(/^[A-Z]{1,5}$/);
      }
    });

    it("gives each row a trimmed, non-empty company name", () => {
      for (const entry of HEALTHCARE) {
        expect(entry.name).not.toBe("");
        expect(entry.name).toBe(entry.name.trim());
      }
    });

    it("lists no symbol twice", () => {
      const symbols = HEALTHCARE.map((e) => e.symbol);
      expect(new Set(symbols).size).toBe(symbols.length);
    });
  });

  describe("when a member looks for the well-known names", () => {
    it.each([
      ["UNH", "UnitedHealth Group"],
      ["JNJ", "Johnson & Johnson"],
      ["LLY", "Eli Lilly"],
      ["PFE", "Pfizer"],
      ["MRNA", "Moderna"],
      ["ISRG", "Intuitive Surgical"],
      ["A", "Agilent Technologies"],
    ])("finds %s as %s", (symbol, name) => {
      expect(bySymbol(symbol)?.name).toBe(name);
    });

    it("covers big pharma", () => {
      for (const symbol of ["JNJ", "LLY", "ABBV", "MRK", "PFE", "BMY", "AMGN", "GILD"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });

    it("covers managed care and med-tech as well as drug makers", () => {
      for (const symbol of ["UNH", "CVS", "CI", "ELV", "HUM", "MDT", "SYK", "BSX", "DXCM"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });
  });

  describe("when the slice is combined into the full directory", () => {
    it("keeps every row, in its listed order, as one contiguous run", () => {
      const first = TICKER_DIRECTORY.findIndex((e) => e.symbol === HEALTHCARE[0]?.symbol);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(TICKER_DIRECTORY.slice(first, first + HEALTHCARE.length)).toEqual(HEALTHCARE);
    });

    it("shares no symbol with another sector's slice", () => {
      const own = new Set(HEALTHCARE.map((e) => e.symbol));
      const others = TICKER_DIRECTORY.filter((e) => e.sector !== "Healthcare");
      expect(others.filter((e) => own.has(e.symbol))).toEqual([]);
    });

    it("surfaces a healthcare name at the top when a member types its exact symbol", () => {
      expect(searchTickers("UNH")[0]).toEqual(bySymbol("UNH"));
    });

    it("surfaces a healthcare name when a member types part of its company name", () => {
      const symbols = searchTickers("moderna").map((e) => e.symbol);
      expect(symbols).toContain("MRNA");
    });
  });
});
