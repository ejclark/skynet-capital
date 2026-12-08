import { CONVICTION_CHIPS } from "./moneypenny-conviction";
import { SUBMIT } from "./moneypenny-filing";
import { FOLLOWUP_CHIPS } from "./moneypenny-followup";
import { linkPieces, pivotOf } from "./moneypenny-links";
import { RESEARCH_ASK_CHIPS } from "./moneypenny-research";
import { PLAY_SCENE, sceneChoiceMoves } from "./moneypenny-scene";
import { type Chip, chipsFor, FILING_ASK, type Flow, isAnswerFailed } from "./moneypenny-script";
import type { MpMessage } from "./moneypenny-types";

/**
 * HER MOVES AND HER LATEST LINE, AS DATA (#7487 slice 2, the dock). The rail worked these out
 * inside its component; the dock under the stage needs them on every page, so they live here and
 * the dock only draws them. Two rules from the handoff shape it:
 *
 * - **Choices are never drawn inside a message.** Every choice she offers is a move: a canned
 *   question, a parked card's exits, and the pivot ("Show just these N on the page"), which the rail
 *   drew under her answer.
 * - **Her places are also moves.** Her links are live in the dock's conversation pane (2026-11-13),
 *   but the first one or two places she names also become 44px moves: a thumb-sized way there
 *   when the link sits mid-sentence on a phone.
 *
 * Precedence is the rail's, unchanged: nothing while a turn is under way; a parked card's own exits
 * (in the conversation it was drafted in); else, on the main conversation at rest, the canned moves
 * for where the member is, plus "Play a scene" when the server offers scenes. A side thread shows
 * a parked card's exits, else its way out; a scene thread puts its three choices ahead of that.
 */

/** A move: a canned message sent as the member's own, or a page address the member goes to. */
export type Move =
  | { readonly kind: "say"; readonly label: string; readonly msg: string }
  | { readonly kind: "go"; readonly label: string; readonly href: string }
  /** Leave a side thread for the main conversation — every thread's way out. */
  | { readonly kind: "main"; readonly label: string }
  /** Start a fresh game-master scene in its own side thread (#8191, `moneypenny-scene.ts`). */
  | { readonly kind: "scene"; readonly label: string };

/** A side thread's way out: the dock otherwise offers nothing that leads back. */
export const BACK_TO_MAIN: Move = { kind: "main", label: "Back to the main conversation" };

export interface MoveState {
  readonly busy: boolean;
  readonly inThread: boolean;
  readonly flow: Flow;
  /** Which parked card answers in the conversation on screen, if any. */
  readonly parked: {
    readonly draft: boolean;
    readonly view: boolean;
    readonly followup: boolean;
    readonly research: boolean;
  };
  readonly connected: boolean;
  readonly firstTradeDone: boolean;
  /** Her latest line on screen, for the pivot it may offer. */
  readonly latest: MpMessage | undefined;
  /** The server lets this session play a scene (`GET /api/companion` → `gameMaster`, #8191). */
  readonly gameMaster?: boolean;
  /** The side thread on screen is a scene: its choices become moves. */
  readonly inScene?: boolean;
  /** The issue the member filed a moment ago in this conversation (`justFiled`), when she can draft
   *  a follow-up on it: the filing moves then name what each does (#8674). */
  readonly justFiled?: number;
  /** The member asked to file and no card has landed yet (`inFiling`): the canned moves wait. */
  readonly filing?: boolean;
}

const say = (c: Chip): Move => ({ kind: "say", label: c.label, msg: c.msg });

/** The member's moves right now, best first. */
export function movesFor(s: MoveState): readonly Move[] {
  if (s.busy) return [];
  const { parked } = s;
  const exits = parked.view
    ? CONVICTION_CHIPS
    : parked.followup
      ? FOLLOWUP_CHIPS
      : parked.research
        ? RESEARCH_ASK_CHIPS
        : undefined;
  if (exits) return exits.map(say);
  if (parked.draft)
    return chipsFor({ draft: true, connected: false, firstTradeDone: false }).map(say);
  // A scene's three choices, when her latest line offers them, then the way out (#8191 AC 13).
  if (s.inThread)
    return s.inScene && s.latest?.role === "mp"
      ? [...sceneChoiceMoves(s.latest.text), BACK_TO_MAIN]
      : [BACK_TO_MAIN];
  // A scripted feedback beat, or a filing under way with her live (#7668): "How am I doing?" and
  // "File feedback" are not moves of a filing already started, so the row stays empty until her card.
  if (s.flow !== "idle" || s.filing) return [];
  const pivot = s.latest?.role === "mp" ? pivotOf(s.latest.text) : undefined;
  // The first one or two places she names also become moves, a thumb-sized way there beside the
  // link in her text. A pivot already covers the rows it names, so it wins.
  const places: Move[] =
    s.latest?.role === "mp" && !pivot
      ? linkPieces(s.latest.text)
          .flatMap((p) => (p.kind === "place" ? [p] : []))
          .slice(0, 2)
          .map((p) => ({ kind: "go", label: `Open ${p.text}`, href: p.path }))
      : [];
  const canned = chipsFor({
    draft: false,
    connected: s.connected,
    firstTradeDone: s.firstTradeDone,
    ...(s.justFiled !== undefined ? { justFiled: s.justFiled } : {}),
  })
    .map(say)
    // One more move on the main conversation at rest, when the server offers scenes (#8191).
    .concat(s.gameMaster ? [PLAY_SCENE] : []);
  if (places.length > 0) return [...places, ...canned];
  return pivot
    ? [
        {
          kind: "go",
          label: `Show just these ${String(pivot.count)} on the page`,
          href: pivot.href,
        },
        ...canned,
      ]
    : canned;
}

/**
 * The issue the member filed a moment ago in this conversation (#8674): the newest filing card is
 * stamped filed, and the member has said nothing since but the tap that filed it. Their next own
 * words end the moment, and the usual moves come back.
 *
 * Only words after the tap count (#9064). Between the card and the tap the member may say anything
 * ("send it", "looks good", a question about the draft): none of it files since #7935, she answers
 * in text and the card waits. So the walk back gives up on a line that is not "submit" only until it
 * has passed the tap; past it, the member's lines are the ones said before the filing.
 */
export function justFiled(messages: readonly MpMessage[]): number | undefined {
  let tapped = false;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role === "user") {
      if (SUBMIT.test(m.text.trim())) tapped = true;
      else if (!tapped) return undefined;
    }
    if (m?.role === "draft") return m.filing?.state === "filed" ? m.filing.number : undefined;
  }
  return undefined;
}

/** How many of the member's own lines a filing with her may run to before the usual moves come
 *  back without a card: the ask, then her questions (the coach asks one or two). Past it the
 *  conversation has moved on, and a row left empty for good would strand the member. */
const FILING_TURNS = 3;

/** How long an ask to file holds the row (#9003). The conversation is saved per member, so without
 *  an age limit a member who taps "File feedback" and leaves finds the row empty days later, on
 *  every page. A filing with her runs a few minutes; past this the member has walked away. */
export const FILING_WINDOW_MS = 30 * 60 * 1000;

/**
 * The member is filing with her right now (#7668): one of their last `FILING_TURNS` lines asked to
 * file (`FILING_ASK`) within `FILING_WINDOW_MS`, no card has landed since, and none of her lines
 * since that ask is a failed answer (#9003: a throttle, a dropped connection or an error frame means
 * the filing never started, and the retry should stay one tap). Any of her lines, not only her
 * newest (#9072): once the member asks something else, or she says "hi again." on expand, the
 * failure is no longer her latest line, and the filing it stopped has still not started. Asking
 * again starts a fresh hold, since the scan stops at the newest ask. The scripted path says the same
 * with its `fb` flow; the live chat keeps no flow, so the conversation itself is read. A line with
 * no `at` cannot show it is recent, so it holds nothing.
 */
export function inFiling(messages: readonly MpMessage[], now: number = Date.now()): boolean {
  const until = filingHeldUntil(messages);
  return until !== undefined && now < until;
}

/**
 * When the ask to file that holds the row stops holding it: the ask's `at` plus `FILING_WINDOW_MS`,
 * or undefined when no ask holds it whatever the time (no ask in reach, a card since, a failed
 * answer since, or an ask with no `at`). `inFiling` is this compared with the clock, and nothing in
 * the conversation changes when the clock crosses it, so a screen that shows the hold schedules its
 * own re-read at this time (#9194: a tab left open kept the row empty past the limit).
 */
export function filingHeldUntil(messages: readonly MpMessage[]): number | undefined {
  let turns = 0;
  let failedSince = false;
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role === "draft") return undefined;
    if (m?.role === "mp" && isAnswerFailed(m.text)) failedSince = true;
    if (m?.role !== "user") continue;
    if (FILING_ASK.test(m.text.trim())) {
      if (failedSince || m.at === undefined) return undefined;
      return m.at + FILING_WINDOW_MS;
    }
    turns += 1;
    if (turns >= FILING_TURNS) return undefined;
  }
  return undefined;
}

/** Her voice in the dock: her own lines, a drafted card, a system note — never the member's. */
const HERS = new Set<MpMessage["role"]>(["mp", "draft", "sys"]);

/** The last line she (or the system) said in the conversation on screen. */
export function latestLine(messages: readonly MpMessage[]): MpMessage | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m && HERS.has(m.role)) return m;
  }
  return undefined;
}
