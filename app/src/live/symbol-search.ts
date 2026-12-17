/**
 * The Symbol field's tier-2 client model (Phase 0.8b) — a live Alpaca lookup for when the curated
 * directory has no symbol match. Same doctrine as `quote.ts`/`bars.ts`: the client renders what the
 * server said, verbatim. A miss is an empty `hits` array; whether Alpaca's list could be read at
 * all rides beside it in `universe` (`src/alpaca/alpaca-asset-cache.ts`, hand-mirrored here as
 * every `live/*.ts` shape is), so an unreadable list is said, never shown as "no such symbol".
 */

export interface SymbolHit {
  readonly symbol: string;
  readonly name: string;
  /** Alpaca's flag: false = listed, but not open for orders yet. Absent from the curated list. */
  readonly tradable?: boolean;
}

/** How current Alpaca's list behind the hits is. */
export type SymbolUniverse =
  | { readonly state: "fresh"; readonly fetchedAt: string }
  | { readonly state: "stale"; readonly fetchedAt: string; readonly error: string }
  | { readonly state: "unavailable"; readonly error: string };

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw new Error(`GET ${url} → ${res.status}`);
  return (await res.json()) as T;
}

export const fetchSymbolSearch = (
  query: string,
): Promise<{ readonly hits: readonly SymbolHit[]; readonly universe?: SymbolUniverse }> =>
  getJson(`/api/symbols/search?q=${encodeURIComponent(query)}`);
