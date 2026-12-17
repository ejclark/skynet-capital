/**
 * REACTIONS ON POSITIONS, CLIENT SIDE (#7820 slice A). The wire shape is the server's
 * (`src/server/position-reactions-routes.ts`):
 *   GET  /api/position-reactions?account=<id> → { reactions: { [symbol]: PositionReactionTally } }
 *   POST /api/position-reactions { account, symbol, kind | null } → { ok: true } | { ok: false, error }
 * Members only: with no session the route is a 404, and the row draws no reactions at all.
 */
import type { PositionReactionTally, ReactionKind } from "../../../src/domain/position-reactions";
import { postJson } from "./post";

export type AccountReactions = Readonly<Record<string, PositionReactionTally>>;

export const reactionsKey = (account: string) => ["position-reactions", account] as const;

/** One account's reacted positions, or undefined when the route isn't there (no session). */
export async function fetchReactions(account: string): Promise<AccountReactions | undefined> {
  const res = await fetch(`/api/position-reactions?account=${encodeURIComponent(account)}`, {
    credentials: "same-origin",
  });
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error(`position reactions ${res.status}`);
  return ((await res.json()) as { reactions?: AccountReactions }).reactions ?? {};
}

export const react = (
  account: string,
  symbol: string,
  kind: ReactionKind | null,
): Promise<{ readonly ok: boolean; readonly error?: string }> =>
  postJson("/api/position-reactions", { account, symbol, kind });

/** The tally after the viewer picks `kind` (or takes theirs back with null), drawn before the
 *  server answers so the tap shows at once; the refetch after settles it either way. */
export function afterPick(
  tally: PositionReactionTally | undefined,
  kind: ReactionKind | null,
): PositionReactionTally {
  const counts: Partial<Record<ReactionKind, number>> = { ...(tally?.counts ?? {}) };
  const was = tally?.mine;
  if (was) counts[was] = Math.max(0, (counts[was] ?? 0) - 1);
  if (kind) counts[kind] = (counts[kind] ?? 0) + 1;
  return kind ? { counts, mine: kind } : { counts };
}
