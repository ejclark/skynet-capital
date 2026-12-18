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
 * Cost posture: one market read is a quote, the listed expirations, bars, 8-Ks and up to ~26 chain
 * pages, so each name is read at most once per `intervalMs` (default 30 minutes), names one after
 * another rather than all at once. A name whose read fails or finds nothing is skipped this time,
 * never a failed cycle, and its clock still starts — a broken read is not retried every 15 seconds.
 */

export const DEFAULT_SUGGEST_INTERVAL_MS = 30 * 60_000;

export interface GuidanceSuggesterOptions {
  /** The names the bot underwrites; it suggests on nothing else. */
  readonly book: readonly string[];
  /** One name's market read on the bot's own clients: the engine's inputs minus the stake, or a
   *  miss (anything without a `chain`) that says there is nothing honest to advise on. */
  readonly read: (symbol: string) => Promise<GuidanceMarket | { readonly reason: string }>;
  readonly intervalMs?: number;
  /** Epoch ms; injectable for specs. */
  readonly now?: () => number;
  /** Said when one name's read throws. The pass goes on with the rest. */
  readonly onError?: (symbol: string, error: unknown) => void;
}

/** What a trader calls each cycle: the suggestions due this pass, often none. */
export type GuidanceSuggester = (portfolio: Portfolio) => Promise<readonly GuidanceSuggestion[]>;

export function createGuidanceSuggester(options: GuidanceSuggesterOptions): GuidanceSuggester {
  const interval = options.intervalMs ?? DEFAULT_SUGGEST_INTERVAL_MS;
  const clock = options.now ?? Date.now;
  const lastReadAt = new Map<string, number>();

  return async (portfolio) => {
    const out: GuidanceSuggestion[] = [];
    for (const symbol of options.book) {
      const stake = stakeFor(portfolio, symbol);
      if (!stake) continue;
      const now = clock();
      const last = lastReadAt.get(symbol);
      if (last !== undefined && now - last < interval) continue;
      lastReadAt.set(symbol, now);
      try {
        const market = await options.read(symbol);
        if (!("chain" in market)) continue; // a miss: nothing honest to advise on
        out.push(...suggestionsFrom(positionGuidance({ ...market, stake })));
      } catch (error) {
        options.onError?.(symbol, error);
      }
    }
    return out;
  };
}
