import type { Portfolio } from "../domain/types.js";
import { accountStake } from "../options/account-stake.js";
import { headlineRow } from "../options/position-guidance-ladder.js";
import type {
  Confidence,
  GuidanceStake,
  PositionGuidance,
} from "../options/position-guidance-types.js";
import { buildOccSymbol, OPTION_MULTIPLIER, parseOccSymbol } from "../trading/option-symbols.js";

/**
 * THE BANKER SUGGESTS, PLACING NOTHING (#3798 slice 2, #4322) — step 1 of the earned-steps ladder.
 *
 * A bot that holds 100+ shares of a name in its book runs the members' position-guidance engine on
 * its own paper account (goal: income), and every covered-call or cash-secured-put lever the engine
 * calls WRITE becomes a `GuidanceSuggestion`: the contract, the premium, the engine's reasons and
 * the line that would prove it wrong. That suggestion is a sentence about the tape, deliberately
 * NOT an `OrderIntent` — no `quantity`, no order `type`, no `option` leg the trader could submit —
 * the same posture `playbook-observation.ts` set for dark playbooks (#5489). The plan's falsifier
 * is "any option `OrderIntent` leaves the Banker before step 3 is granted"; nothing in this file or
 * the code that builds it can produce one.
 *
 * Kept so slice 3 can score each suggestion at expiry (premium kept, shares called away, or a loss
 * against holding) — the record the step-3 grant is decided from.
 */

/** Covered calls need 100 shares per contract; under that the bot has nothing to suggest on. */
export const SUGGEST_MIN_SHARES = 100;

/** The two levers a suggestion can come from — the share lever is the persona's own `decide`. */
type SuggestionLever = "covered-calls" | "cash-secured-puts";

/** One contract the engine would sell, in words a person or a scorer reads. Not an order. */
export interface GuidanceSuggestion {
  readonly symbol: string;
  readonly lever: SuggestionLever;
  /** The contract named: OCC symbol plus its parts, so a scorer needs no parser. */
  readonly contract: {
    readonly occ: string;
    readonly type: "call" | "put";
    readonly strike: number;
    readonly expiration: string;
  };
  /** Always 1 — the engine's own default; a suggestion never offers the whole position. */
  readonly contracts: number;
  /** The bid, per share: what a seller actually receives. Dollars per contract = × 100. */
  readonly premium: number;
  /** The stock's price the engine read, so a scorer can say what holding alone did. */
  readonly spot: number;
  readonly confidence: Confidence;
  /** The engine's reasons, most important first (at most three), in its own words. */
  readonly reasons: readonly string[];
  /** The dated observation that would prove this call wrong. */
  readonly provesWrong: string;
  /** The date the next decision is due, and why. */
  readonly until?: { readonly date: string; readonly why: string };
  /** The market was closed: a plan for the next open, never an instruction for now. */
  readonly atOpen: boolean;
  /** ISO-8601 time of the market read the engine priced from. */
  readonly asOf: string;
}

/** Cash already securing the account's short puts — any underlying — is not cash a new put can use. */
function putCollateral(portfolio: Portfolio): number {
  let held = 0;
  for (const p of portfolio.positions) {
    const parts = parseOccSymbol(p.symbol);
    if (parts?.type === "put" && p.quantity < 0)
      held += parts.strike * OPTION_MULTIPLIER * -p.quantity;
  }
  return held;
}

/**
 * The stake one name in the bot's own account makes, goal income — or undefined under 100 shares
 * (the plan's EARS: the engine runs only WHEN it holds 100+ shares of the name). Built from the
 * account the broker reported, never from a typed-in or stored stake, so it cannot be forged: the
 * account facts come from `accountStake`, the same reader the members' quests use (calls already
 * sold count as lots spoken for), and the cash a put could use is what the short puts leave free.
 */
export function stakeFor(portfolio: Portfolio, symbol: string): GuidanceStake | undefined {
  const account = accountStake(portfolio.positions, symbol, new Map());
  if ((account.shares ?? 0) < SUGGEST_MIN_SHARES) return undefined;
  const portfolioValue = portfolio.positions.reduce(
    (sum, p) => sum + (p.marketValue ?? p.quantity * p.avgPrice),
    portfolio.cash,
  );
  return {
    ...account,
    cash: Math.max(0, portfolio.cash - putCollateral(portfolio)),
    goal: "income",
    ...(portfolioValue > 0 ? { portfolioValue } : {}),
  };
}

/**
 * Every actionable option lever in one guidance read, as suggestions. Actionable = the engine
 * called it WRITE (pulse-demoted calls already read WAIT); the contract is the engine's own
 * headline row for that lever — the row its WRITE sentence names. Pure.
 */
export function suggestionsFrom(guidance: PositionGuidance): GuidanceSuggestion[] {
  const out: GuidanceSuggestion[] = [];
  for (const call of guidance.calls) {
    if (call.lever === "shares" || call.call !== "WRITE") continue;
    const lever = call.lever;
    const row = headlineRow(guidance.ladder.filter((r) => r.lever === lever));
    if (!row) continue;
    const type = lever === "covered-calls" ? "call" : "put";
    out.push({
      symbol: guidance.symbol,
      lever,
      contract: {
        occ: buildOccSymbol({
          underlying: guidance.symbol,
          expiration: row.expiration,
          type,
          strike: row.strike,
        }),
        type,
        strike: row.strike,
        expiration: row.expiration,
      },
      contracts: row.contracts,
      premium: row.bid,
      spot: guidance.spot,
      confidence: call.confidence,
      reasons: call.reasons.map((r) => r.text),
      provesWrong: call.provesWrong,
      ...(call.until ? { until: call.until } : {}),
      atOpen: call.atOpen,
      asOf: guidance.asOf,
    });
  }
  return out;
}

/** One line for the bots' log: "would sell 1 SPY260116C00600000 for $3.10 (medium)". */
export function suggestionLine(s: GuidanceSuggestion): string {
  return `would sell ${s.contracts} ${s.contract.occ} for $${s.premium.toFixed(2)} (${s.confidence})${s.atOpen ? " at the open" : ""} — places nothing`;
}
