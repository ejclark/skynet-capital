import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { useState } from "react";
import {
  type PositionReactionTally,
  REACTIONS,
  type ReactionKind,
} from "../../../src/domain/position-reactions";
import {
  type AccountReactions,
  afterPick,
  fetchReactions,
  react,
  reactionsKey,
} from "../live/position-reactions";

/**
 * A POSITION'S REACTIONS, IN ITS OPENED ROW (#7820 slice A; the placement call is on the issue).
 * On a league mate's position, four chips — 👏 Nice · 💡 Smart · 🤔 Why? · 👀 Watching — each one
 * tap: pick, switch, or tap your pick again to take it back. On your own position, the same four
 * as counts only: what the league said, so a "Why?" reaches the member it asks.
 *
 * Two forms, one per place a position is drawn. The desktop table's OPENED ROW carries the full
 * form above. A PHONE CARD (`position-cards.tsx`, which opens Trade rather than a row) carries the
 * compact one, curated for 390px: the counts said so far, and one "React" button that opens the
 * four chips under it and folds them away after a pick. On your own card, the counts alone, and
 * nothing at all until someone has reacted.
 *
 * Every chip is an emoji, a word and a number; the member's own pick also gets a ✓ and a heavier
 * edge, never a tint alone (BRAND.md → Accessibility). Members only: with no session the route is
 * absent and nothing is drawn. A reaction moves no order, no bot and no standing.
 * @category community
 */

const count = (tally: PositionReactionTally | undefined, kind: ReactionKind) =>
  tally?.counts[kind] ?? 0;

/** What the league said so far, as read-only counts; the viewer's own pick keeps its ✓. */
function Tallies({ tally }: { readonly tally: PositionReactionTally | undefined }): ReactElement {
  const said = REACTIONS.filter((r) => count(tally, r.kind) > 0);
  if (said.length === 0) return <p className="pos-react-none">No reactions from the league yet.</p>;
  return (
    <ul className="pos-react-list" aria-label="Reactions from the league">
      {said.map((r) => (
        <li key={r.kind} className="pos-react-chip is-count">
          {tally?.mine === r.kind ? <span aria-hidden="true">✓ </span> : null}
          <span aria-hidden="true">{r.emoji}</span> {r.word}{" "}
          <span className="num">{count(tally, r.kind)}</span>
        </li>
      ))}
    </ul>
  );
}

/** The four chips: pick, switch, or tap your own pick again to take it back. */
function Chips({
  tally,
  busy,
  onPick,
}: {
  readonly tally: PositionReactionTally | undefined;
  readonly busy: boolean;
  readonly onPick: (kind: ReactionKind | null) => void;
}): ReactElement {
  return (
    <ul className="pos-react-list">
      {REACTIONS.map((r) => {
        const mine = tally?.mine === r.kind;
        const n = count(tally, r.kind);
        return (
          <li key={r.kind}>
            <button
              type="button"
              className={mine ? "pos-react-chip is-mine" : "pos-react-chip"}
              aria-pressed={mine}
              aria-label={`${r.word} — ${String(n)} ${n === 1 ? "reaction" : "reactions"}`}
              disabled={busy}
              onClick={() => onPick(mine ? null : r.kind)}
            >
              {mine ? <span aria-hidden="true">✓ </span> : null}
              <span aria-hidden="true">{r.emoji}</span> {r.word}
              {n > 0 ? <span className="num"> {n}</span> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function PositionReactions({
  deskId,
  symbol,
  display,
  own,
  compact = false,
}: {
  readonly deskId: string;
  readonly symbol: string;
  /** The position's readable name, for the chips' spoken labels. */
  readonly display: string;
  /** The viewer owns this account: counts only, no chips (reacting to your own trade says nothing). */
  readonly own: boolean;
  /** The phone card's form: counts plus one "React" button that opens the chips. */
  readonly compact?: boolean;
}): ReactElement | null {
  const [picking, setPicking] = useState(false);
  const client = useQueryClient();
  const key = reactionsKey(deskId);
  const query = useQuery({ queryKey: key, queryFn: () => fetchReactions(deskId) });
  const pick = useMutation({
    mutationFn: (kind: ReactionKind | null) => react(deskId, symbol, kind),
    onMutate: (kind) => {
      const before = client.getQueryData<AccountReactions | undefined>(key);
      if (before)
        client.setQueryData<AccountReactions>(key, {
          ...before,
          [symbol]: afterPick(before[symbol], kind),
        });
    },
    onSettled: () => client.invalidateQueries({ queryKey: key }),
  });
  const all = query.data;
  // No session (the route is absent) or a failed read: nothing to say, so nothing is drawn.
  if (!all) return null;
  const tally = all[symbol];
  const refused = pick.data && !pick.data.ok ? pick.data.error : undefined;
  const anySaid = REACTIONS.some((r) => count(tally, r.kind) > 0);
  // Your own card says nothing until someone has reacted: no empty line on every phone card.
  if (compact && own && !anySaid) return null;
  const chips = (
    <Chips
      tally={tally}
      busy={pick.isPending}
      onPick={(kind) => {
        pick.mutate(kind);
        setPicking(false);
      }}
    />
  );
  return (
    <section
      className={compact ? "pos-react is-compact" : "pos-react"}
      aria-label={`Reactions to ${display}`}
    >
      {compact ? null : (
        <h4 className="pos-open-title">{own ? "The league's reactions" : "React"}</h4>
      )}
      {own ? (
        <Tallies tally={tally} />
      ) : compact ? (
        <>
          <div className="pos-react-bar">
            {/* open, the chips carry the counts: the read-only row would say them twice */}
            {anySaid && !picking ? <Tallies tally={tally} /> : null}
            <button
              type="button"
              className="pos-react-open"
              aria-expanded={picking}
              onClick={() => setPicking(!picking)}
            >
              {tally?.mine ? "Change reaction" : "React"}{" "}
              <span aria-hidden="true">{picking ? "⌃" : "⌄"}</span>
            </button>
          </div>
          {picking ? chips : null}
        </>
      ) : (
        chips
      )}
      {refused || pick.isError ? (
        <p className="lot-why" role="status">
          {refused ?? "That reaction didn't save. Try again in a moment."}
        </p>
      ) : null}
    </section>
  );
}
