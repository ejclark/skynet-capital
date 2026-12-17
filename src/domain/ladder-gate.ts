import { isSameMarketDay } from "./market-day.js";
import { type LADDER_GATE_MILESTONE, ladderRefusal, lockedOnLadder } from "./progression.js";
import type { TradeTypeCode } from "./trade-types.js";

/**
 * THE ONE LADDER GATE — the single question every order path asks before anything reaches the
 * broker: "with this member's unlocked classes, may this order go?" The share, option and
 * multi-leg routes ask it before review; the execution seams behind them (`ladder-seam-gate.ts`)
 * ask it again on submit. One function, so the refusal a ticket shows and the refusal the seam
 * enforces can never drift (the same reason `ladderLockedReason` is the one locked-rung sentence).
 *
 * Keyed on the ORDER TYPE, never the screen: an ask names what the order does (buy shares, open a
 * 302, a two-leg spread), and the rung it needs is read from that. Transacting is proven by a fill
 * alone (`progression.ts`'s `deriveEarned`) — a working, rejected or cancelled order earns nothing,
 * so it unlocks nothing here either.
 *
 * Exits are never gated: closing an option (`kind: "exit"`) passes untouched, and a share sale is
 * exempt from the onboarding gate (only the per-rung 102 lock applies, #1671). Restricting how
 * someone leaves a position would be a safety bug, not a lesson.
 */

/** What an order asks of the ladder — derived from the order itself, never from a client claim. */
export type LadderAsk =
  | { readonly kind: "shares"; readonly action: "buy" | "sell" }
  | { readonly kind: "option-open"; readonly code: TradeTypeCode; readonly expiration: string }
  | { readonly kind: "multi-leg"; readonly expirations: readonly string[] }
  | { readonly kind: "exit" };

/** The slice of a member's progression the gate reads — `ParticipantProgression` satisfies it. */
export interface LadderView {
  readonly wheels: boolean;
  readonly unlocked: ReadonlySet<TradeTypeCode>;
  /** Present while the onboarding gate holds: wheels on and nothing said to Moneypenny yet. */
  readonly ladderGate?: typeof LADDER_GATE_MILESTONE;
}

/** The zero-DTE sentence (#1671): a same-day expiration is course 501, independent of the play's
 *  own rung — a member can have 301 wide open and still be shut out of an order expiring today. */
function zeroDteRefusal(): string {
  return `This order expires today — a zero-DTE trade. ${ladderRefusal("501", false)}`;
}

/** The play's own rung first, then 501 for a same-day expiration — so a locked 301 expiring today
 *  names 301, and clearing it still leaves the zero-DTE refusal to clear next. */
function optionRefusal(
  code: TradeTypeCode,
  expirations: readonly string[],
  view: LadderView | undefined,
  now: Date,
): string | undefined {
  if (lockedOnLadder(code, view)) return ladderRefusal(code, Boolean(view?.ladderGate));
  const today = now.toISOString();
  if (expirations.some((e) => isSameMarketDay(today, e)) && lockedOnLadder("501", view)) {
    return zeroDteRefusal();
  }
  return undefined;
}

/**
 * A share sale is an exit, so the onboarding gate never applies to it — only 102's own rung does
 * (#1671), and 102 opens off a filled 101 by ladder order. While the gate holds, `unlocked` is
 * only what is already earned, so the rung is read as the ladder would open it without the gate:
 * a filled 101 (or 102) lets the sale go. Read naively, the gate's shrunk set refused the sale of
 * shares a member had bought — the safety bug the gate's own doc rules out.
 */
function saleRefusal(view: LadderView | undefined): string | undefined {
  if (!view?.ladderGate) {
    return lockedOnLadder("102", view) ? ladderRefusal("102", false) : undefined;
  }
  return view.unlocked.has("101") || view.unlocked.has("102")
    ? undefined
    : ladderRefusal("102", false);
}

/**
 * Why the ladder refuses this order, or undefined when it may go. No view (offline wiring) or
 * wheels off restricts nothing — the same absence-means-unrestricted rule `lockedOnLadder` keeps.
 */
export function ladderRefusalFor(
  ask: LadderAsk,
  view: LadderView | undefined,
  now: Date,
): string | undefined {
  switch (ask.kind) {
    case "exit":
      return undefined;
    case "shares": {
      if (ask.action === "sell") return saleRefusal(view);
      // The onboarding gate (#1119) is buy-only and wins when both hold — one sentence per order.
      if (view?.ladderGate) return ladderRefusal("101", true);
      return lockedOnLadder("101", view) ? ladderRefusal("101", false) : undefined;
    }
    case "option-open":
      return optionRefusal(ask.code, [ask.expiration], view, now);
    case "multi-leg":
      return optionRefusal("401", ask.expirations, view, now);
  }
}
