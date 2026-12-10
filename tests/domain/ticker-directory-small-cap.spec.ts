import { searchTickers, TICKER_DIRECTORY } from "../../src/domain/ticker-directory/index.js";
import { SMALL_CAP } from "../../src/domain/ticker-directory/small-cap.js";

const bySymbol = (symbol: string) => SMALL_CAP.find((e) => e.symbol === symbol);

describe("the small-cap slice of the ticker directory", () => {
  describe("when every row is read", () => {
    it("lists a real slice, not an empty placeholder", () => {
      expect(SMALL_CAP.length).toBeGreaterThan(0);
    });

    it("labels each row with the Small cap sector", () => {
      for (const entry of SMALL_CAP) {
        expect(entry.sector).toBe("Small cap");
      }
    });

    it("keeps symbols as upper-case tickers a member could type into the symbol field", () => {
      for (const entry of SMALL_CAP) {
        expect(entry.symbol).toMatch(/^[A-Z]{1,5}$/);
      }
    });

    it("gives each row a trimmed, non-empty company name", () => {
      for (const entry of SMALL_CAP) {
        expect(entry.name).not.toBe("");
        expect(entry.name).toBe(entry.name.trim());
      }
    });

    it("lists no symbol twice", () => {
      const symbols = SMALL_CAP.map((e) => e.symbol);
      expect(new Set(symbols).size).toBe(symbols.length);
    });
  });

  describe("when a member looks for the commonly-searched meme and penny names", () => {
    it.each([
      ["GME", "GameStop"],
      ["AMC", "AMC Entertainment"],
      ["PLUG", "Plug Power"],
      ["RIOT", "Riot Platforms"],
      ["NOK", "Nokia"],
      ["RIVN", "Rivian Automotive"],
      ["SOUN", "SoundHound AI"],
    ])("finds %s as %s", (symbol, name) => {
      expect(bySymbol(symbol)?.name).toBe(name);
    });

    it("covers the crypto-miner, EV and cannabis clusters as well as the meme stocks", () => {
      for (const symbol of ["RIOT", "MARA", "CLSK", "NIO", "LCID", "TLRY", "CGC", "GME", "AMC"]) {
        expect(bySymbol(symbol)).toBeDefined();
      }
    });
  });

  describe("when the slice is combined into the full directory", () => {
    it("keeps every row, in its listed order, as one contiguous run", () => {
      const first = TICKER_DIRECTORY.findIndex((e) => e.symbol === SMALL_CAP[0]?.symbol);
      expect(first).toBeGreaterThanOrEqual(0);
      expect(TICKER_DIRECTORY.slice(first, first + SMALL_CAP.length)).toEqual(SMALL_CAP);
    });

    it("shares no symbol with another sector's slice", () => {
      const own = new Set(SMALL_CAP.map((e) => e.symbol));
      const others = TICKER_DIRECTORY.filter((e) => e.sector !== "Small cap");
      expect(others.filter((e) => own.has(e.symbol))).toEqual([]);
    });

    it("surfaces a small-cap name at the top when a member types its exact symbol", () => {
      expect(searchTickers("GME")[0]).toEqual(bySymbol("GME"));
    });

    it("surfaces a small-cap name when a member types part of its company name", () => {
      const symbols = searchTickers("draftkings").map((e) => e.symbol);
      expect(symbols).toContain("DKNG");
    });

    it("ranks an exact short symbol ahead of looser name matches", () => {
      const results = searchTickers("BB");
      expect(results[0]).toEqual(bySymbol("BB"));
    });
  });
});
