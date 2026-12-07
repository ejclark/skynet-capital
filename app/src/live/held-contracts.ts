import { parseOccSymbol } from "../../../src/trading/option-symbols";
import type { DeskPosition } from "./desk";
import { held } from "./quantity";

/**
 * WHAT THE BOOK HOLDS ON ONE CHAIN (#7669) — the one read both chains share, so a held contract
 * offers a close wherever a member meets it, never only on the positions list.
 *
 * Before this, the ticket's inline chain marked a held strike with a bare "C"/"P" and nothing to
 * tap, and a tap on a held long call's bid preset a SELL TO OPEN ticket (rung 202, a covered call)
 * against the very contract the member wanted out of. Closing lived only on Trade → Orders. These
 * helpers name the holding (count, side) and decide when a chain tap is really a close, so the
 * chain can hand the member to the existing close row (`option-positions.tsx`, through the
 * `?manage=` hand-off) instead. They never place or review anything: the close row's own review
 * step stays, and a close is never one tap.
 */

/** One option contract the book holds, as a chain row sees it. */
export interface HeldContract {
  /** The OCC symbol, which the close row is keyed by. */
  readonly occ: string;
  readonly type: "call" | "put";
  readonly strike: number;
  /** How many contracts; 0 when the server's count can't be read (the close then sizes itself). */
  readonly count: number;
  /** Sold to open (a negative count), not bought. */
  readonly short: boolean;
}

/** The book's contracts on ONE chain (same underlying, same expiration), keyed by strike. Stock
 *  positions and contracts on another underlying or expiration never match a row this chain shows. */
export function heldOnChain(
  positions: readonly Pick<DeskPosition, "symbol" | "isOption" | "quantity">[],
  underlying: string,
  expiration: string,
): ReadonlyMap<number, readonly HeldContract[]> {
  const byStrike = new Map<number, HeldContract[]>();
  const want = underlying.trim().toUpperCase();
  for (const position of positions) {
    if (!position.isOption) continue;
    const parts = parseOccSymbol(position.symbol);
    if (!parts || parts.underlying !== want || parts.expiration !== expiration) continue;
    const size = held(position.quantity ?? "");
    const contract: HeldContract = {
      occ: position.symbol,
      type: parts.type,
      strike: parts.strike,
      count: size.count,
      short: size.short,
    };
    byStrike.set(parts.strike, [...(byStrike.get(parts.strike) ?? []), contract]);
  }
  return byStrike;
}

/** The strike cell's letter: "C", "P", or "C/P" for a call and a put on the same strike. */
export function heldLetter(contracts: readonly HeldContract[]): string {
  const call = contracts.some((c) => c.type === "call");
  const put = contracts.some((c) => c.type === "put");
  return call && put ? "C/P" : call ? "C" : "P";
}

/** The held contract a chain PRICE tap would trade against, if any. A bid is what a buyer pays you,
 *  so tapping it sells: on a contract held long that sale closes it. An ask is what a seller
 *  charges, so tapping it buys: on a contract held short that buy closes it. Either is a close,
 *  never a second opening, so the chain hands it to the close row. A bare strike tap names no side
 *  and closes nothing. */
export function closingTap(
  heldAt: readonly HeldContract[] | undefined,
  type: "call" | "put",
  price: "bid" | "ask" | undefined,
): HeldContract | undefined {
  if (!heldAt || price === undefined) return undefined;
  return heldAt.find((c) => c.type === type && c.short === (price === "ask"));
}

/** "Close your 2 NVDA $180 calls" — the close button's accessible name, count first. */
export function closeLabel(contract: HeldContract, underlying: string): string {
  const many = contract.count !== 1;
  const what = `${underlying.trim().toUpperCase()} $${String(contract.strike)} ${contract.type}${many ? "s" : ""}`;
  const verb = contract.short ? "Buy back" : "Close";
  return contract.count > 0
    ? `${verb} your ${String(contract.count)} ${what}`
    : `${verb} your ${what}`;
}
