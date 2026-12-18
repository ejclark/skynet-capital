import type { Portfolio } from "../domain/types.js";
import { positionGuidance } from "../options/position-guidance.js";
import type { GuidanceMarket } from "../options/position-guidance-types.js";
import { type GuidanceSuggestion, stakeFor, suggestionsFrom } from "./guidance-suggestion.js";

/**
 * The I/O half of the Banker's step-1 suggestions (#3798 slice 2): for each name in the bot's book
 * it holds 100+ shares of, read the market on the bot's OWN clients (the wiring binds
 * `readGuidanceMarket`, the read the member route runs), run the guidance engine on a stake built
 * from its own account, and hand back what the engine would sell. It reads; it never submits — it
 * has no broker to submit with.
 *
 * OFF THE CYCLE'S PATH. The live cycle evaluates bots one after another, so a market read awaited
 * inside one bot's `evaluate` would make every bot after it trade late on the cycle's quotes, and a
 * hung read would stall the fleet, exits included. So `take` never waits: it starts a background
 * pass when none is running and hands back whatever an earlier pass finished. A suggestion
 * therefore rides the decision record of the cycle AFTER its read; its own `asOf` says when the
 * engine priced it. Each read is cut off after `readTimeoutMs`, so a hung source frees the next
 * pass instead of silencing the Banker for good.
 *
 * Cost posture: one market read is a quote, the listed expirations, bars, 8-Ks and up to ~26 chain
 * pages, so each name is read at most once per `intervalMs` (default 30 minutes), one after another
 * rather than all at once. A name whose read fails or finds nothing is skipped this time and its
 * clock still starts — a broken read is not retried every 15 seconds. A read taken with the market
 * closed suggests nothing: step 3, when granted, trades in session, and an out-of-hours price is
 * not one the Banker could have sold at.
 */

export const DEFAULT_SUGGEST_INTERVAL_MS = 30 * 60_000;
const DEFAULT_READ_TIMEOUT_MS = 60_000;

/** A read that found nothing honest to advise on (anything without a `chain`). */
type MarketMiss = { readonly reason: string };

export interface GuidanceSuggesterOptions {
  /** The names the bot underwrites; it suggests on nothing else. */
  readonly book: readonly string[];
  /** One name's market read on the bot's own clients: the engine's inputs minus the stake, or a miss. */
  readonly read: (symbol: string) => Promise<GuidanceMarket | MarketMiss>;
  readonly intervalMs?: number;
  readonly readTimeoutMs?: number;
  /** Epoch ms; injectable for specs. */
  readonly now?: () => number;
  /** Said when one name's read throws or times out. The pass goes on with the rest. */
  readonly onError?: (symbol: string, error: unknown) => void;
}

export interface GuidanceSuggester {
  /** Never waits: starts a pass on `portfolio` when none is running, and returns (and clears) what
   *  earlier passes finished. Often empty. */
  take(portfolio: Portfolio): readonly GuidanceSuggestion[];
  /** Resolves when the running pass (if any) has finished — for specs and orderly shutdown. */
  idle(): Promise<void>;
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no answer in ${ms}ms`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export function createGuidanceSuggester(options: GuidanceSuggesterOptions): GuidanceSuggester {
  const interval = options.intervalMs ?? DEFAULT_SUGGEST_INTERVAL_MS;
  const readTimeout = options.readTimeoutMs ?? DEFAULT_READ_TIMEOUT_MS;
  const clock = options.now ?? Date.now;
  const lastReadAt = new Map<string, number>();
  let ready: GuidanceSuggestion[] = [];
  let running: Promise<void> | undefined;

  /** The book names due a read on this portfolio, their clocks started now. */
  function due(portfolio: Portfolio): string[] {
    const now = clock();
    return options.book.filter((symbol) => {
      if (!stakeFor(portfolio, symbol)) return false;
      const last = lastReadAt.get(symbol);
      if (last !== undefined && now - last < interval) return false;
      lastReadAt.set(symbol, now);
      return true;
    });
  }

  async function suggestOne(symbol: string, portfolio: Portfolio): Promise<void> {
    const stake = stakeFor(portfolio, symbol);
    if (!stake) return;
    try {
      const market = await withTimeout(options.read(symbol), readTimeout);
      if (!("chain" in market && market.sessionOpen)) return;
      ready.push(...suggestionsFrom(positionGuidance({ ...market, stake })));
    } catch (error) {
      options.onError?.(symbol, error);
    }
  }

  async function pass(symbols: readonly string[], portfolio: Portfolio): Promise<void> {
    for (const symbol of symbols) await suggestOne(symbol, portfolio);
  }

  return {
    take(portfolio) {
      if (!running) {
        const symbols = due(portfolio);
        if (symbols.length > 0) {
          running = pass(symbols, portfolio).finally(() => {
            running = undefined;
          });
        }
      }
      const out = ready;
      ready = [];
      return out;
    },
    idle: () => running ?? Promise.resolve(),
  };
}
