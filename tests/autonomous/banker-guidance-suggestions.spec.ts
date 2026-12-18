import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { InMemoryBroker } from "../../src/adapters/in-memory-broker.js";
import { AutonomousTrader } from "../../src/autonomous/autonomous-trader.js";
import { type DecisionDb, openDecisionDb } from "../../src/autonomous/decision-db.js";
import type { DecisionRecord } from "../../src/autonomous/decision-record.js";
import { createGuidanceSuggester } from "../../src/autonomous/guidance-suggester.js";
import {
  type GuidanceSuggestion,
  stakeFor,
  suggestionLine,
  suggestionsFrom,
} from "../../src/autonomous/guidance-suggestion.js";
import type { MarketContext, OrderIntent, Portfolio } from "../../src/domain/types.js";
import { positionGuidance } from "../../src/options/position-guidance.js";
import type { GuidanceMarket } from "../../src/options/position-guidance-types.js";
import { BankerPersona } from "../../src/personas/banker.js";
import { guidanceTraderConfig } from "../../src/scripts/autonomous-option-wiring.js";
import { inputs } from "../options/position-guidance-fixture.js";

/**
 * #3798 slice 2 (#4322) — the Banker suggests covered calls and cash-secured puts from its own
 * paper account, and places nothing.
 *
 * Done when: WHEN the Banker's cycle runs AND it holds 100+ shares of a name in its book, the system
 * SHALL record an observed decision for each actionable row, AND SHALL submit no option order.
 * Falsifier: any option `OrderIntent` leaves the Banker before step 3 is granted.
 */

/** The fixture's CRWV world, minus the stake — what `readGuidanceMarket` hands back. */
function market(symbol = "CRWV"): GuidanceMarket {
  const { stake: _stake, ...rest } = inputs();
  return { ...rest, symbol };
}

const book = (positions: Portfolio["positions"], cash = 40_000): Portfolio => ({
  cash,
  positions,
});

describe("the stake a bot's own account makes", () => {
  it("is nothing under 100 shares — the engine runs only on a name it holds 100+ of", () => {
    expect(
      stakeFor(book([{ symbol: "CRWV", quantity: 99, avgPrice: 70 }]), "CRWV"),
    ).toBeUndefined();
    expect(stakeFor(book([]), "CRWV")).toBeUndefined();
  });

  it("is goal income, with its shares, cost, cash and whole-account value", () => {
    const stake = stakeFor(
      book([
        { symbol: "CRWV", quantity: 400, avgPrice: 70 },
        { symbol: "SPY", quantity: 10, avgPrice: 500, marketValue: 5_100 },
      ]),
      "CRWV",
    );
    expect(stake).toEqual({
      shares: 400,
      costBasis: 70,
      cash: 40_000,
      goal: "income",
      portfolioValue: 40_000 + 400 * 70 + 5_100,
    });
  });

  it("counts short calls already open on the name as lots spoken for", () => {
    const stake = stakeFor(
      book([
        { symbol: "CRWV", quantity: 400, avgPrice: 70 },
        { symbol: "CRWV261120C00100000", quantity: -2, avgPrice: 3 },
        { symbol: "CRWV261120P00060000", quantity: -1, avgPrice: 2 },
      ]),
      "CRWV",
    );
    expect(stake?.callsSold).toBe(2);
  });
});

describe("a guidance read, as suggestions", () => {
  it("names the contract, the premium, the engine's reasons and its proves-it-wrong line", () => {
    const guidance = positionGuidance(inputs());
    const cc = guidance.calls[1];
    expect(cc.call).toBe("WRITE");

    const [first] = suggestionsFrom(guidance).filter((s) => s.lever === "covered-calls");
    expect(first).toBeDefined();
    const s = first as GuidanceSuggestion;
    const row = guidance.ladder.find(
      (r) =>
        r.lever === "covered-calls" &&
        r.strike === s.contract.strike &&
        r.expiration === s.contract.expiration,
    );
    expect(row).toBeDefined();
    expect(s).toMatchObject({
      symbol: "CRWV",
      contract: { type: "call" },
      contracts: 1,
      premium: row?.bid,
      confidence: cc.confidence,
      reasons: cc.reasons.map((r) => r.text),
      provesWrong: cc.provesWrong,
    });
    expect(s.contract.occ).toMatch(/^CRWV\d{6}C\d{8}$/);
    expect(s.reasons.some((r) => r.includes(`$${s.contract.strike}`))).toBe(true);
    expect(suggestionLine(s)).toContain("places nothing");
  });

  it("suggests nothing when no option lever is a WRITE", () => {
    const guidance = positionGuidance(inputs({ realizedVol: 2 })); // premium cheap: WAIT
    expect(guidance.calls.slice(1).every((c) => c.call !== "WRITE")).toBe(true);
    expect(suggestionsFrom(guidance)).toEqual([]);
  });
});

describe("the suggester reads on the bot's own clients, sparingly", () => {
  const holding = book([{ symbol: "CRWV", quantity: 400, avgPrice: 70 }]);

  it("reads only book names held 100+, at most once per interval, and suggests what the engine writes", async () => {
    let now = 0;
    const reads: string[] = [];
    const suggest = createGuidanceSuggester({
      book: ["CRWV", "SPY"],
      read: (symbol) => {
        reads.push(symbol);
        return Promise.resolve(market(symbol));
      },
      intervalMs: 60_000,
      now: () => now,
    });

    const first = await suggest(holding);
    expect(reads).toEqual(["CRWV"]); // SPY is in the book but not held
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((s) => s.symbol === "CRWV")).toBe(true);

    now = 30_000;
    expect(await suggest(holding)).toEqual([]);
    expect(reads).toEqual(["CRWV"]);

    now = 60_000;
    await suggest(holding);
    expect(reads).toEqual(["CRWV", "CRWV"]);
  });

  it("a miss or a throw suggests nothing for that name and the pass goes on", async () => {
    const errors: string[] = [];
    const suggest = createGuidanceSuggester({
      book: ["CRWV", "MSFT", "AAPL"],
      read: (symbol) => {
        if (symbol === "CRWV") return Promise.reject(new Error("boom"));
        if (symbol === "MSFT") return Promise.resolve({ reason: "failed", note: "no quote" });
        return Promise.resolve(market(symbol));
      },
      onError: (symbol) => errors.push(symbol),
    });
    const found = await suggest(
      book([
        { symbol: "CRWV", quantity: 100, avgPrice: 70 },
        { symbol: "MSFT", quantity: 100, avgPrice: 70 },
        { symbol: "AAPL", quantity: 100, avgPrice: 70 },
      ]),
    );
    expect(errors).toEqual(["CRWV"]);
    expect(found.every((s) => s.symbol === "AAPL")).toBe(true);
  });
});

describe("the Banker's cycle records suggestions and submits no option order", () => {
  const context: MarketContext = {
    asOf: "2026-09-25T18:00:00Z",
    quotes: { SPY: { symbol: "SPY", bid: 80, ask: 80, last: 80, asOf: "t" } },
    momentum: { SPY: 0.5 }, // loud tape: the Banker opens nothing
  };

  async function bankerBroker(): Promise<{ broker: InMemoryBroker; submitted: OrderIntent[] }> {
    const broker = new InMemoryBroker(1_000_000, [
      { symbol: "SPY", bid: 80, ask: 80, last: 80, asOf: "t" },
    ]);
    await broker.submit({
      symbol: "SPY",
      side: "buy",
      quantity: 300,
      type: "market",
      reason: "seed",
    });
    await broker.submit({
      symbol: "SPY",
      side: "buy",
      quantity: 100,
      type: "market",
      reason: "seed",
    });
    const submitted: OrderIntent[] = [];
    const submit = broker.submit.bind(broker);
    broker.submit = (order) => {
      submitted.push(order);
      return submit(order);
    };
    return { broker, submitted };
  }

  it("live mode: an actionable row is recorded on the decision, and nothing option-shaped is submitted", async () => {
    const { broker, submitted } = await bankerBroker();
    const banker = new BankerPersona();
    const records: DecisionRecord[] = [];
    const trader = new AutonomousTrader({
      persona: banker,
      broker,
      mode: "live",
      suggest: createGuidanceSuggester({
        book: banker.guidanceBook,
        read: async (symbol) => market(symbol),
      }),
      onDecision: (r) => records.push(r),
    });

    await trader.evaluate(context);

    const suggestions = records[0]?.guidanceSuggestions ?? [];
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.every((s) => s.symbol === "SPY" && s.contracts === 1)).toBe(true);
    expect(submitted.filter((o) => o.option !== undefined)).toEqual([]);
    const intents = [...(records[0]?.rawIntents ?? []), ...(records[0]?.guardedIntents ?? [])];
    expect(intents.filter((i) => i.option !== undefined)).toEqual([]);
  });

  it("a suggester that throws costs the record its suggestions and the cycle nothing", async () => {
    const { broker } = await bankerBroker();
    const records: DecisionRecord[] = [];
    const errors: string[] = [];
    const trader = new AutonomousTrader({
      persona: new BankerPersona(),
      broker,
      suggest: () => Promise.reject(new Error("boom")),
      onSuggestionError: (id) => errors.push(id),
      onDecision: (r) => records.push(r),
    });

    await trader.evaluate(context);

    expect(records).toHaveLength(1);
    expect(records[0]?.guidanceSuggestions).toBeUndefined();
    expect(errors).toEqual(["banker"]);
  });

  it("the Banker's suggestion book is its own book, and only a persona that names one is wired", () => {
    const banker = new BankerPersona();
    expect(banker.guidanceBook).toEqual(["SPY", "VOO", "QQQ", "MSFT", "AAPL", "GLD"]);
    const readClients = () => {
      throw new Error("never read at wiring time");
    };
    expect(
      guidanceTraderConfig(banker, { readClients }, { eightKs: async () => undefined }).suggest,
    ).toBeTypeOf("function");
    const other = { id: "other", name: "Other", thesis: "t", decide: () => [] };
    expect(guidanceTraderConfig(other, { readClients })).toEqual({});
  });
});

describe("the decision store keeps what the Banker would have sold", () => {
  let dir: string;
  let db: DecisionDb;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "decision-db-suggestions-"));
    db = openDecisionDb(join(dir, "decisions.db"));
  });
  afterEach(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const suggestion = (overrides: Partial<GuidanceSuggestion> = {}): GuidanceSuggestion => ({
    symbol: "SPY",
    lever: "covered-calls",
    contract: { occ: "SPY261023C00090000", type: "call", strike: 90, expiration: "2026-10-23" },
    contracts: 1,
    premium: 1.5,
    spot: 80,
    confidence: "medium",
    reasons: ["You receive $150 now."],
    provesWrong: "If option prices fall below how much the stock actually moves → come back here.",
    atOpen: false,
    asOf: "2026-09-25T18:00:00Z",
    ...overrides,
  });
  const decision = (at: number, guidanceSuggestions: readonly GuidanceSuggestion[]) =>
    ({
      at,
      personaId: "banker",
      mode: "observe",
      rawIntents: [],
      guardedIntents: [],
      outcomes: [],
      guidanceSuggestions,
    }) satisfies DecisionRecord;

  it("one row per contract per session: a re-say counts, the first premium stays", () => {
    db.record(decision(1_000, [suggestion()]));
    db.record(decision(2_000, [suggestion({ premium: 1.8 })]));
    db.record(decision(3_000, [suggestion({ asOf: "2026-09-28T15:00:00Z", premium: 1.2 })]));

    const rows = db.guidanceSuggestions("banker");
    expect(rows.map((r) => [r.session, r.firstAt, r.lastAt, r.seen, r.suggestion.premium])).toEqual(
      [
        ["2026-09-25", 1_000, 2_000, 2, 1.5],
        ["2026-09-28", 3_000, 3_000, 1, 1.2],
      ],
    );
    expect(db.guidanceSuggestions("banker", { fromSession: "2026-09-26" })).toHaveLength(1);
    expect(db.guidanceSuggestions("sauron")).toEqual([]);
  });
});
