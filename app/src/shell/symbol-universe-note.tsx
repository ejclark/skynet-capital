import type { ReactElement } from "react";
import type { SymbolHit, SymbolUniverse } from "../live/symbol-search";

/**
 * WHAT THE SYMBOL FIELD SAYS ABOUT ALPACA'S LIVE LIST (the ANT bug, 2026-12) — the two sentences a
 * new listing needs, split out of `symbol-field.tsx` to keep that file to its one job:
 *
 *  - a listed symbol Alpaca hasn't opened for orders yet is marked in WORDS on its row and under
 *    the field (never colour alone — a standing reader is red/green colourblind);
 *  - a live list that couldn't be read (a 401 from bad keys) or didn't refresh is said, with
 *    Alpaca's reason, instead of an empty list reading exactly like "no such symbol".
 */

/** The row suffix for a listed-but-not-yet-tradable symbol. */
export const NOT_TRADABLE_YET = "listed, not tradable yet";

/** Whether the curated list already answers by SYMBOL (exact or prefix). A company-name match
 *  alone doesn't count: "ANT" matching Palantir must still ask Alpaca's list for ANT itself. */
export function hasSymbolMatch(hits: readonly { symbol: string }[], query: string): boolean {
  const upper = query.trim().toUpperCase();
  return upper !== "" && hits.some((h) => h.symbol.toUpperCase().startsWith(upper));
}

/** One suggestion row's text: "SYM - Name", plus the not-tradable words when Alpaca says so. */
export function symbolRowLabel(entry: SymbolHit): string {
  const base = `${entry.symbol} - ${entry.name}`;
  return entry.tradable === false ? `${base} · ${NOT_TRADABLE_YET}` : base;
}

function universeSentence(universe: SymbolUniverse | undefined): string | undefined {
  if (universe?.state === "unavailable") {
    return `Couldn't reach Alpaca's live symbol list (${universe.error}) — new listings won't show here until it's back. Typing the full symbol still works.`;
  }
  if (universe?.state === "stale") {
    const asOf = new Date(universe.fetchedAt).toLocaleString();
    return `Alpaca's live symbol list didn't refresh (${universe.error}) — showing it as of ${asOf}, so the newest listings may be missing.`;
  }
  return undefined;
}

/** The note under the field, or nothing when there is nothing to say. */
export function SymbolUniverseNote({
  universe,
  hits,
  value,
}: {
  readonly universe: SymbolUniverse | undefined;
  readonly hits: readonly SymbolHit[];
  readonly value: string;
}): ReactElement | null {
  const typed = value.trim().toUpperCase();
  const pending = hits.find((h) => h.tradable === false && h.symbol.toUpperCase() === typed);
  const sentences = [
    pending
      ? `${pending.symbol} is listed on Alpaca but not open for trading yet — an order will be refused until it is.`
      : undefined,
    universeSentence(universe),
  ].filter((s): s is string => s !== undefined);
  if (sentences.length === 0) return null;
  return (
    <p className="symbol-note" role="status">
      {sentences.join(" ")}
    </p>
  );
}
