import {
  isReactionKind,
  isReactionSymbol,
  MAX_REACTION_ACCOUNT,
  type PositionReactionTally,
  type ReactionKind,
  tallyReactions,
} from "../domain/position-reactions.js";
import { JsonFileStore } from "../storage/json-file-store.js";
import { isRecord } from "../storage/parse-guards.js";
import { siblingPath } from "../storage/sibling-path.js";

/**
 * MEMBERS' REACTIONS ON POSITIONS (#7820 slice A) — account → symbol → member key → reaction.
 *
 * Same shape as `member-follow-store.ts`: plain JSON on the volume, atomic tmp+rename writes, total
 * reads, keyed by `opaqueMemberId(email)`, so the file never names a member. It holds no credential
 * and no order: no trading path, bot runtime or standing reads it (the route is its one reader).
 *
 * Keyed by the position's symbol on its account, so a reaction stays with the symbol after the
 * position closes and shows again if the same symbol is bought again. The row only draws reactions
 * for positions still held, so a closed one can't be taken back: the caps count held positions
 * only, and a full account drops closed positions' reactions first (#9062). When the account's
 * holdings are unknown (the broker read failed), every stored reaction counts, so a broker hiccup
 * can never wipe anything.
 */

export type PositionReactionsState = Readonly<
  Record<string, Readonly<Record<string, Readonly<Record<string, ReactionKind>>>>>
>;

const EMPTY: PositionReactionsState = {};

/** Bounds on stored keys, not game rules: symbols per account, members per position. */
export const MAX_REACTION_SYMBOLS_PER_ACCOUNT = 300;
export const MAX_REACTORS_PER_POSITION = 200;
/** How many of one account's positions one member may hold a reaction on: one member alone can't
 *  fill the account's bound with made-up symbols and lock everyone else out (red-team, #7820). */
export const MAX_REACTIONS_PER_MEMBER_PER_ACCOUNT = 25;

export function parsePositionReactionsState(raw: unknown): PositionReactionsState | undefined {
  if (!isRecord(raw)) return undefined;
  const state: Record<string, Record<string, Record<string, ReactionKind>>> = {};
  for (const [account, symbols] of Object.entries(raw)) {
    if (account.length === 0 || account.length > MAX_REACTION_ACCOUNT || !isRecord(symbols))
      continue;
    const kept: Record<string, Record<string, ReactionKind>> = {};
    for (const [symbol, members] of Object.entries(symbols).slice(
      0,
      MAX_REACTION_SYMBOLS_PER_ACCOUNT,
    )) {
      if (!(isReactionSymbol(symbol) && isRecord(members))) continue;
      const picks = Object.entries(members)
        .filter((e): e is [string, ReactionKind] => isReactionKind(e[1]))
        .slice(0, MAX_REACTORS_PER_POSITION);
      if (picks.length > 0) kept[symbol] = Object.fromEntries(picks);
    }
    if (Object.keys(kept).length > 0) state[account] = kept;
  }
  return state;
}

export class PositionReactionsStore {
  private readonly file: JsonFileStore<PositionReactionsState>;

  constructor(path: string, onReadError?: (message: string) => void) {
    this.file = new JsonFileStore({
      path,
      parse: (raw) => parsePositionReactionsState(raw),
      empty: EMPTY,
      label: "position-reactions",
      ...(onReadError ? { onReadError } : {}),
    });
  }

  /** Every reacted position on one account, as counts plus the viewer's own pick. */
  tallies(account: string, viewer: string): Readonly<Record<string, PositionReactionTally>> {
    const symbols = this.file.load()[account] ?? {};
    return Object.fromEntries(
      Object.entries(symbols).map(([symbol, byMember]) => [
        symbol,
        tallyReactions(byMember, viewer),
      ]),
    );
  }

  /** Set the member's reaction on one position, or take it back with `undefined`. Writing what is
   *  already stored writes nothing; a position or account at its bound refuses a NEW reactor.
   *  `held` is the account's current holdings when known: only those count toward the caps, and a
   *  full account makes room by dropping closed positions' reactions, oldest first (#9062). */
  react(
    account: string,
    symbol: string,
    member: string,
    kind: ReactionKind | undefined,
    held?: ReadonlySet<string>,
  ): { readonly ok: boolean; readonly reason?: string } {
    const state = this.file.load();
    let symbols = state[account] ?? {};
    const members = symbols[symbol] ?? {};
    if (members[member] === kind) return { ok: true };
    if (kind === undefined) {
      const { [member]: _gone, ...rest } = members;
      this.file.write(put(state, account, symbol, rest));
      return { ok: true };
    }
    const counts = (s: string) => held === undefined || held.has(s);
    const mineHere = Object.entries(symbols).filter(
      ([s, m]) => m[member] !== undefined && counts(s),
    ).length;
    if (members[member] === undefined && mineHere >= MAX_REACTIONS_PER_MEMBER_PER_ACCOUNT)
      return {
        ok: false,
        reason: `You can react to ${String(MAX_REACTIONS_PER_MEMBER_PER_ACCOUNT)} positions on one account; take one back first.`,
      };
    if (symbols[symbol] === undefined && held !== undefined)
      symbols = withRoom(symbols, held, symbol);
    if (
      symbols[symbol] === undefined &&
      Object.keys(symbols).length >= MAX_REACTION_SYMBOLS_PER_ACCOUNT
    )
      return { ok: false, reason: "This account has too many reacted positions to add one." };
    if (members[member] === undefined && Object.keys(members).length >= MAX_REACTORS_PER_POSITION)
      return { ok: false, reason: "This position has too many reactions to add one." };
    const pruned = symbols === state[account] ? state : { ...state, [account]: symbols };
    this.file.write(put(pruned, account, symbol, { ...members, [member]: kind }));
    return { ok: true };
  }
}

/** The account's reactions with enough closed positions dropped, oldest first, to fit one more
 *  symbol under the bound; unchanged when there is room already or nothing closed to drop. */
function withRoom(
  symbols: Readonly<Record<string, Readonly<Record<string, ReactionKind>>>>,
  held: ReadonlySet<string>,
  adding: string,
): Readonly<Record<string, Readonly<Record<string, ReactionKind>>>> {
  let over = Object.keys(symbols).length - MAX_REACTION_SYMBOLS_PER_ACCOUNT + 1;
  if (over <= 0) return symbols;
  const kept = { ...symbols };
  for (const s of Object.keys(symbols)) {
    if (over <= 0) break;
    if (held.has(s) || s === adding) continue;
    delete kept[s];
    over--;
  }
  return kept;
}

/** The state with one position's reactions replaced; an emptied position or account leaves. */
function put(
  state: PositionReactionsState,
  account: string,
  symbol: string,
  members: Readonly<Record<string, ReactionKind>>,
): PositionReactionsState {
  const symbols = { ...(state[account] ?? {}) };
  if (Object.keys(members).length > 0) symbols[symbol] = members;
  else delete symbols[symbol];
  const next = { ...state };
  if (Object.keys(symbols).length > 0) next[account] = symbols;
  else delete next[account];
  return next;
}

/** The file beside the subscriptions file, like the follows: no new env var, no envelope edit. */
export function positionReactionsFilePath(env: NodeJS.ProcessEnv): string {
  return siblingPath(
    env.SKYNET_SUBSCRIPTIONS_FILE ?? "data/playbook-subscriptions.json",
    "position-reactions.json",
  );
}

export function createPositionReactionsStore(
  env: NodeJS.ProcessEnv,
  onReadError?: (message: string) => void,
): PositionReactionsStore {
  return new PositionReactionsStore(positionReactionsFilePath(env), onReadError);
}
