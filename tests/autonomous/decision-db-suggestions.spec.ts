import { DatabaseSync } from "node:sqlite";
import { openSuggestionTables } from "../../src/autonomous/decision-db-suggestions.js";
import type { GuidanceSuggestion } from "../../src/autonomous/guidance-suggestion.js";

const suggestion = (overrides: Partial<GuidanceSuggestion> = {}): GuidanceSuggestion => ({
  symbol: "SPY",
  lever: "covered-calls",
  contract: { occ: "SPY261023C00090000", type: "call", strike: 90, expiration: "2026-10-23" },
  contracts: 1,
  premium: 1.5,
  spot: 80,
  confidence: "medium",
  reasons: ["You receive $150 now."],
  provesWrong: "If option prices fall below how much the stock actually moves, come back here.",
  atOpen: false,
  asOf: "2026-09-25T18:00:00Z",
  ...overrides,
});

const put = (overrides: Partial<GuidanceSuggestion> = {}) =>
  suggestion({
    symbol: "QQQ",
    lever: "cash-secured-puts",
    contract: { occ: "QQQ261023P00400000", type: "put", strike: 400, expiration: "2026-10-23" },
    ...overrides,
  });

describe("the suggestion tables", () => {
  let db: DatabaseSync;
  beforeEach(() => {
    db = new DatabaseSync(":memory:");
  });
  afterEach(() => {
    db.close();
  });

  describe("when the tables are opened twice on one database", () => {
    it("keeps what was already recorded", () => {
      openSuggestionTables(db).write("banker", 1_000, [suggestion()]);
      const again = openSuggestionTables(db);
      expect(again.list("banker")).toHaveLength(1);
    });
  });

  describe("when nothing has been written", () => {
    it("lists an empty history", () => {
      expect(openSuggestionTables(db).list("banker")).toEqual([]);
    });
  });

  describe("when a suggestion is written", () => {
    it("lists it back whole, with its persona, session and times", () => {
      const tables = openSuggestionTables(db);
      tables.write("banker", 1_000, [suggestion()]);
      expect(tables.list("banker")).toEqual([
        {
          personaId: "banker",
          session: "2026-09-25",
          firstAt: 1_000,
          lastAt: 1_000,
          seen: 1,
          suggestion: suggestion(),
        },
      ]);
    });

    it("files it under the Eastern trading day, not the UTC day", () => {
      const tables = openSuggestionTables(db);
      tables.write("banker", 1_000, [suggestion({ asOf: "2026-09-26T02:00:00Z" })]);
      expect(tables.list("banker").map((r) => r.session)).toEqual(["2026-09-25"]);
    });

    it("keeps each persona's suggestions apart", () => {
      const tables = openSuggestionTables(db);
      tables.write("banker", 1_000, [suggestion()]);
      expect(tables.list("sauron")).toEqual([]);
    });
  });

  describe("when the same contract is said again in the same session", () => {
    it("counts the newer pass, moves last-seen and keeps the first body", () => {
      const tables = openSuggestionTables(db);
      tables.write("banker", 1_000, [suggestion()]);
      tables.write("banker", 2_000, [suggestion({ premium: 1.8 })]);
      const [row, ...rest] = tables.list("banker");
      expect(rest).toEqual([]);
      expect(row?.seen).toBe(2);
      expect(row?.firstAt).toBe(1_000);
      expect(row?.lastAt).toBe(2_000);
      expect(row?.suggestion.premium).toBe(1.5);
    });

    it("counts nothing twice when an older or equal pass is replayed", () => {
      const tables = openSuggestionTables(db);
      tables.write("banker", 2_000, [suggestion()]);
      tables.write("banker", 2_000, [suggestion()]);
      tables.write("banker", 1_000, [suggestion()]);
      const [row] = tables.list("banker");
      expect(row?.seen).toBe(1);
      expect(row?.lastAt).toBe(2_000);
    });
  });

  describe("when the contract is said on a new session", () => {
    it("records a new row on the new prices", () => {
      const tables = openSuggestionTables(db);
      tables.write("banker", 1_000, [suggestion()]);
      tables.write("banker", 3_000, [suggestion({ asOf: "2026-09-28T15:00:00Z", premium: 1.2 })]);
      expect(tables.list("banker").map((r) => [r.session, r.suggestion.premium])).toEqual([
        ["2026-09-25", 1.5],
        ["2026-09-28", 1.2],
      ]);
    });
  });

  describe("when several contracts are written in one pass", () => {
    it("lists them oldest session first, then in the order first said", () => {
      const tables = openSuggestionTables(db);
      tables.write("banker", 5_000, [suggestion({ asOf: "2026-09-28T15:00:00Z" })]);
      tables.write("banker", 4_000, [put(), suggestion()]);
      expect(tables.list("banker").map((r) => [r.session, r.suggestion.symbol])).toEqual([
        ["2026-09-25", "QQQ"],
        ["2026-09-25", "SPY"],
        ["2026-09-28", "SPY"],
      ]);
    });
  });

  describe("when a session floor is given", () => {
    it("lists only that session and later", () => {
      const tables = openSuggestionTables(db);
      tables.write("banker", 1_000, [suggestion()]);
      tables.write("banker", 3_000, [suggestion({ asOf: "2026-09-28T15:00:00Z" })]);
      expect(tables.list("banker", { fromSession: "2026-09-26" }).map((r) => r.session)).toEqual([
        "2026-09-28",
      ]);
      expect(tables.list("banker", { fromSession: "2026-09-25" })).toHaveLength(2);
    });
  });

  describe("when one suggestion cannot be recorded", () => {
    it("never throws and still records the rest", () => {
      const tables = openSuggestionTables(db);
      const unreadable = suggestion();
      (unreadable as { self?: unknown }).self = unreadable; // JSON.stringify throws on a cycle
      expect(() => tables.write("banker", 1_000, [unreadable, put()])).not.toThrow();
      expect(tables.list("banker").map((r) => r.suggestion.symbol)).toEqual(["QQQ"]);
    });
  });

  describe("when a stored body is no longer readable", () => {
    it("skips that row and lists the others", () => {
      const tables = openSuggestionTables(db);
      tables.write("banker", 1_000, [suggestion(), put()]);
      db.exec("UPDATE guidance_suggestions SET body_json = '{not json' WHERE symbol = 'SPY'");
      expect(tables.list("banker").map((r) => r.suggestion.symbol)).toEqual(["QQQ"]);
    });
  });
});
