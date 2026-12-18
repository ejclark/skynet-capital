import type { PlaybookObservation } from "../domain/playbook-observation.js";
import { heldQuantity } from "../domain/portfolio.js";
import type {
  ListedExpirations,
  MarketContext,
  OptionDemand,
  OrderIntent,
  PlaybookVerdict,
  Portfolio,
} from "../domain/types.js";

/**
 * A trading persona: a named strategy with a point of view.
 *
 * Contract, deliberately narrow so personas stay easy to write and to test:
 *  - `decide` is a PURE function of (context, portfolio). No I/O, no randomness,
 *    no reading the clock. Same inputs → same intents. This is what makes BDD specs
 *    possible: feed a hand-built context, assert on the intents.
 *  - Personas express DIRECTION and CONVICTION. They do NOT enforce risk limits or
 *    check cash — the engine owns that (see engine/guards.ts). A persona may over-ask;
 *    the engine clamps. Keeping risk out of personas means one place to change it.
 */
export interface Persona {
  readonly id: string;
  readonly name: string;
  /** One-line thesis, surfaced in reports and touch-point recaps. */
  readonly thesis: string;
  decide(context: MarketContext, portfolio: Portfolio): OrderIntent[];
  /** What each composed playbook concluded for this context — present only on a persona wrapped
   *  by `withPlaybooks`, so the trader can record verdicts without knowing the playbook layer. */
  playbookVerdicts?(context: MarketContext): readonly PlaybookVerdict[];
  /** What a dark (`observeOnly`) playbook on this persona would have done, as would-be orders in a
   *  type that is not an order (#5489). Present only on a persona composed with one; says each
   *  observation once and again only when it moves, so unlike `decide` it keeps a memory. Never
   *  feeds a decision. */
  playbookObservations?(context: MarketContext): readonly PlaybookObservation[];
  /** The underlyings this persona's option plays trade — whose listed expirations the trader reads.
   *  Present only on a persona composed with an option playbook. */
  readonly optionUnderlyings?: readonly string[];
  /** PURE: the option quotes this cycle needs, once the listed expirations are known. Present only
   *  on a persona whose option plays (or expiry hygiene) may need a quote. */
  optionDemand?(asOfIso: string, portfolio: Portfolio, listed: ListedExpirations): OptionDemand;
  /** The names this persona runs the members' position guidance on, suggesting option writes it
   *  never places (#3798 step 1). Present only on a persona whose thesis names those plays. */
  readonly guidanceBook?: readonly string[];
}

/** Read a symbol's momentum signal, defaulting to flat when absent. */
export function momentumOf(context: MarketContext, symbol: string): number {
  return context.momentum?.[symbol] ?? 0;
}

/** Read a symbol's news sentiment, defaulting to neutral when absent. */
export function sentimentOf(context: MarketContext, symbol: string): number {
  return context.newsSentiment?.[symbol] ?? 0;
}

/** Whole-share quantity a target notional buys at the given price (0 if price invalid). */
export function sharesForNotional(notional: number, price: number): number {
  if (price <= 0) {
    return 0;
  }
  return Math.floor(notional / price);
}

/** The three signals most personas react to per symbol: sentiment, momentum, and current holding. */
export interface SymbolSignals {
  readonly sentiment: number;
  readonly momentum: number;
  readonly held: number;
}

/** Gather sentiment, momentum, and current holding for a symbol in one call — the common inputs
 * shared by every sentiment/momentum-driven persona's per-symbol loop. */
export function signalsOf(
  context: MarketContext,
  portfolio: Portfolio,
  symbol: string,
): SymbolSignals {
  return {
    sentiment: sentimentOf(context, symbol),
    momentum: momentumOf(context, symbol),
    held: heldQuantity(portfolio, symbol),
  };
}
