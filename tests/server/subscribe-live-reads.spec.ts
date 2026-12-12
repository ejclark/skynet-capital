import type { AlpacaOptionsClient } from "../../src/alpaca/alpaca-options-client.js";
import type { AlpacaTradingClient } from "../../src/alpaca/alpaca-trading-client.js";
import { subscribeLiveReads } from "../../src/server/subscribe-live-reads.js";

/** Only the methods the reads call; the rest of each client is never touched. */
const optionsClient = (over: Partial<Record<string, unknown>> = {}): AlpacaOptionsClient =>
  ({
    getUnderlyingPrice: async () => 187.5,
    getExpirations: async () => ["2026-12-18", "2027-01-15"],
    getChain: async () => [],
    getContractSnapshots: async () => new Map(),
    ...over,
  }) as unknown as AlpacaOptionsClient;

const tradingClient = (getAccount: () => Promise<unknown>): AlpacaTradingClient =>
  ({ getAccount }) as unknown as AlpacaTradingClient;

describe("subscribeLiveReads", () => {
  describe("when the server has no broker clients for the account", () => {
    it("offers no reads at all, so every live check is skipped rather than failed", () => {
      expect(subscribeLiveReads({}, "human-joe")).toEqual({});
      expect(
        subscribeLiveReads(
          { optionsClientFor: () => undefined, tradingClientFor: () => undefined },
          "human-joe",
        ),
      ).toEqual({});
    });
  });

  describe("when the account has an options client", () => {
    it("reads the feed's last price for a symbol through that account's own client", async () => {
      const asked: string[] = [];
      const reads = subscribeLiveReads(
        {
          optionsClientFor: (id) => {
            asked.push(id);
            return optionsClient({ getUnderlyingPrice: async () => 42.25 });
          },
        },
        "bot-1",
      );
      expect(await reads.price?.("AAPL")).toBe(42.25);
      expect(asked).toEqual(["bot-1"]);
    });

    it("passes through an absent price as undefined", async () => {
      const reads = subscribeLiveReads(
        { optionsClientFor: () => optionsClient({ getUnderlyingPrice: async () => undefined }) },
        "bot-1",
      );
      expect(await reads.price?.("ZZZZ")).toBeUndefined();
    });

    it("offers an option market that reads the listed expirations", async () => {
      const reads = subscribeLiveReads({ optionsClientFor: () => optionsClient() }, "bot-1");
      const market = await reads.optionMarket?.readOptionMarket({
        underlyings: ["AAPL"],
        asOf: "2026-12-14T15:00:00Z",
        skip: new Set(),
        demand: () => ({ chains: [], contracts: [] }),
      });
      expect(market?.listed).toEqual({ AAPL: ["2026-12-18", "2027-01-15"] });
    });

    it("leaves the options-level read out when there is no trading client", () => {
      const reads = subscribeLiveReads({ optionsClientFor: () => optionsClient() }, "bot-1");
      expect(reads.optionsLevel).toBeUndefined();
    });
  });

  describe("when the account has a trading client", () => {
    it("leaves the price and option market out when there is no options client", () => {
      const reads = subscribeLiveReads(
        { tradingClientFor: () => tradingClient(async () => ({ options_trading_level: 2 })) },
        "bot-1",
      );
      expect(reads.price).toBeUndefined();
      expect(reads.optionMarket).toBeUndefined();
      expect(reads.optionsLevel).toBeDefined();
    });

    it.each([
      [2, 2],
      ["3", 3],
      [0, 0],
    ])("reads an options approval level of %j as %j", async (raw, level) => {
      const reads = subscribeLiveReads(
        { tradingClientFor: () => tradingClient(async () => ({ options_trading_level: raw })) },
        "bot-1",
      );
      expect(await reads.optionsLevel?.()).toBe(level);
    });

    it.each([[undefined], [""], ["junk"], [7], [1.5]])(
      "reads an unusable level %j as undefined, never a guessed 0",
      async (raw) => {
        const reads = subscribeLiveReads(
          { tradingClientFor: () => tradingClient(async () => ({ options_trading_level: raw })) },
          "bot-1",
        );
        expect(await reads.optionsLevel?.()).toBeUndefined();
      },
    );

    it("reads the level as undefined when the account read fails", async () => {
      const reads = subscribeLiveReads(
        {
          tradingClientFor: () => tradingClient(() => Promise.reject(new Error("broker down"))),
        },
        "bot-1",
      );
      expect(await reads.optionsLevel?.()).toBeUndefined();
    });
  });

  describe("when the account has both clients", () => {
    it("offers all three reads", () => {
      const reads = subscribeLiveReads(
        {
          optionsClientFor: () => optionsClient(),
          tradingClientFor: () => tradingClient(async () => ({ options_trading_level: 1 })),
        },
        "bot-1",
      );
      expect(Object.keys(reads).sort()).toEqual(["optionMarket", "optionsLevel", "price"]);
    });
  });
});
