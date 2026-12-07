/**
 * REACTIONS ON A MEMBER'S POSITION (#7820, slice A of its placement call) — one tap from another
 * member, instead of leaving the app to ask them about it. Pure: no node, no I/O, so the server's
 * store and route and the app's row read the same set and the same bounds.
 *
 * Four reactions, each an emoji WITH a word (hue never carries meaning alone, and an emoji alone
 * reads differently across phones and cultures). The words are what a league mate would say:
 *   👏 Nice · 💡 Smart · 🤔 Why? · 👀 Watching
 * None of them is a trade signal or a vote on the market: a reaction moves no order, no bot and no
 * standing. One reaction per member per position; picking another replaces it, picking the same one
 * again takes it back.
 *
 * Inside the invite gate only (CLAUDE.md → *Shared-universe data mixing*): a member sees the counts
 * and their own pick, never who else reacted, in this slice.
 * @category community
 */

export const REACTIONS = [
  { kind: "nice", emoji: "👏", word: "Nice" },
  { kind: "smart", emoji: "💡", word: "Smart" },
  { kind: "why", emoji: "🤔", word: "Why?" },
  { kind: "watching", emoji: "👀", word: "Watching" },
] as const;

export type ReactionKind = (typeof REACTIONS)[number]["kind"];

const KINDS: ReadonlySet<string> = new Set(REACTIONS.map((r) => r.kind));

export function isReactionKind(raw: unknown): raw is ReactionKind {
  return typeof raw === "string" && KINDS.has(raw);
}

/** The longest position symbol a reaction is keyed by: an OCC option symbol is 21 characters. */
export const MAX_REACTION_SYMBOL = 24;
/** The longest account id a reaction is keyed by — a bound on stored keys, not a game rule. */
export const MAX_REACTION_ACCOUNT = 100;

/** A position symbol as the desk spells it: letters, digits, a share-class dot, no spaces. */
const SYMBOL = /^[A-Z0-9.]+$/;

export function isReactionSymbol(raw: unknown): raw is string {
  return (
    typeof raw === "string" &&
    raw.length > 0 &&
    raw.length <= MAX_REACTION_SYMBOL &&
    SYMBOL.test(raw)
  );
}

/** How many of each reaction one position has, and the viewer's own pick when they made one. */
export interface PositionReactionTally {
  readonly counts: Readonly<Partial<Record<ReactionKind, number>>>;
  readonly mine?: ReactionKind;
}

/** One position's reactions, member key → kind, folded into counts and the viewer's own pick. */
export function tallyReactions(
  byMember: Readonly<Record<string, ReactionKind>>,
  viewer: string | undefined,
): PositionReactionTally {
  const counts: Partial<Record<ReactionKind, number>> = {};
  for (const kind of Object.values(byMember)) counts[kind] = (counts[kind] ?? 0) + 1;
  const mine = viewer === undefined ? undefined : byMember[viewer];
  return mine ? { counts, mine } : { counts };
}
