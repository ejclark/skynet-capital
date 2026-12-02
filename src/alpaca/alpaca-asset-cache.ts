import type { AssetListRead } from "./alpaca-options-client.js";

export interface AssetHit {
  readonly symbol: string;
  readonly name: string;
  /** Alpaca's own flag: false = listed, but not open for orders yet (a new listing, say). */
  readonly tradable: boolean;
}

/**
 * How current the list behind the hits is — sent with every answer so the Symbol field can say
 * when it's working from nothing or from an old read, instead of an empty list reading as "no such
 * symbol" (the ANT bug: a 401 was cached as a fresh empty list for six hours, silently).
 */
export type AssetUniverse =
  | { readonly state: "fresh"; readonly fetchedAt: string }
  | { readonly state: "stale"; readonly fetchedAt: string; readonly error: string }
  | { readonly state: "unavailable"; readonly error: string };

export interface AssetSearch {
  readonly hits: AssetHit[];
  readonly universe: AssetUniverse;
}

/** Refresh cadence for a good list — the universe barely moves day to day, so six hours keeps it
 *  fresh without hammering `/v2/assets` (~10k rows) on every miss. */
const TTL_MS = 21_600_000;

/** After a failed read, the next attempt waits this long — short, so fixed keys show within a
 *  minute, but never a re-fetch per keystroke while Alpaca keeps refusing. */
const RETRY_MS = 60_000;

/** Same tiered ranking as `ticker-directory/index.ts`'s `tierOf` — a deliberate small duplication
 *  (two call sites, not worth a shared abstraction yet per this repo's own convention). Lower is
 *  better; -1 means no match. */
function tierOf(hit: AssetHit, upperQuery: string, lowerQuery: string): number {
  const symbolUpper = hit.symbol.toUpperCase();
  if (symbolUpper === upperQuery) return 0;
  if (symbolUpper.startsWith(upperQuery)) return 1;
  const nameLower = hit.name.toLowerCase();
  if (nameLower.split(/\s+/).some((word) => word.startsWith(lowerQuery))) return 2;
  if (nameLower.includes(lowerQuery)) return 3;
  return -1;
}

/** The last GOOD list — shared, since the universe is the same for everyone — never replaced by
 *  a failure. */
let good: { data: AssetHit[]; fetchedAt: number } | undefined;
/** Failures since that list, per requester: each read goes through the requester's OWN linked
 *  keys, so one member's revoked keys must neither block another's read nor be shown to them. Any
 *  good read clears them all — the list it brings is everyone's. */
const failures = new Map<string, { error: string; at: number }>();
/** The read in progress, shared by every search that finds the list due meanwhile. */
let inflight: Promise<void> | undefined;

function due(t: number, key: string): boolean {
  const failure = failures.get(key);
  if (failure && t - failure.at < RETRY_MS) return false;
  return !good || t - good.fetchedAt >= TTL_MS;
}

async function refresh(
  fetchAssets: () => Promise<AssetListRead>,
  t: number,
  key: string,
  report: (message: string) => void,
): Promise<void> {
  let read: AssetListRead;
  try {
    read = await fetchAssets();
  } catch (error) {
    read = { ok: false, reason: `the request failed: ${String(error)}` };
  }
  if (read.ok) {
    good = {
      data: read.rows.map((row) => ({
        symbol: row.symbol,
        name: row.name?.trim() || row.symbol,
        tradable: row.tradable,
      })),
      fetchedAt: t,
    };
    failures.clear();
    return;
  }
  failures.set(key, { error: read.reason, at: t });
  report(
    `[assets] Alpaca's asset list could not be read (${read.reason}) — ${
      good ? `serving the list from ${new Date(good.fetchedAt).toISOString()}` : "no list to serve"
    }; retrying in ${RETRY_MS / 1000}s`,
  );
}

function universeFor(key: string): AssetUniverse {
  const failure = failures.get(key);
  if (!good) return { state: "unavailable", error: failure?.error ?? "not read yet" };
  const fetchedAt = new Date(good.fetchedAt).toISOString();
  return failure
    ? { state: "stale", fetchedAt, error: failure.error }
    : { state: "fresh", fetchedAt };
}

export interface AssetSearchOptions {
  readonly limit?: number;
  readonly now?: () => number;
  /** Where a failed read is reported — the server log. */
  readonly report?: (message: string) => void;
  /** Whose keys `fetchAssets` reads with (the requester's id) — a failure is theirs alone. */
  readonly key?: string;
}

/**
 * Rank Alpaca's live asset list against a query, the Symbol field's tier-2 lookup. Fetched and
 * cached at module scope (NOT per-requester — the asset universe isn't participant-specific),
 * refreshed lazily when due, one read at a time. A failed read never replaces the last good list
 * and is never cached as one: it is reported (the server log), retried after a minute, and named
 * in the requester's `universe` so the field can say so. Never throws.
 */
export async function assetSearch(
  fetchAssets: () => Promise<AssetListRead>,
  query: string,
  options: AssetSearchOptions = {},
): Promise<AssetSearch> {
  const { limit = 8, now = Date.now, report = () => undefined, key = "" } = options;
  const trimmed = query.trim();
  if (trimmed === "") return { hits: [], universe: universeFor(key) };

  const t = now();
  if (!inflight && due(t, key)) {
    inflight = refresh(fetchAssets, t, key, report).finally(() => {
      inflight = undefined;
    });
  }
  if (inflight) await inflight;

  const upperQuery = trimmed.toUpperCase();
  const lowerQuery = trimmed.toLowerCase();
  const tiers: AssetHit[][] = [[], [], [], []];
  for (const hit of good?.data ?? []) {
    const tier = tierOf(hit, upperQuery, lowerQuery);
    if (tier >= 0) tiers[tier]?.push(hit);
  }
  return { hits: tiers.flat().slice(0, limit), universe: universeFor(key) };
}
