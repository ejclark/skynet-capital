import type { ChatConvictionDraft, CompanionDraft, ResearchAskDraft } from "./companion";
import type { FollowupDraft } from "./moneypenny-followup";
import { plainReply } from "./moneypenny-markdown";
import type { Persisted } from "./moneypenny-storage";
import type { MpThread } from "./moneypenny-threads";

/**
 * MONEYPENNY'S STORE SHAPE — the lines she and the member trade, and the state the rail reads
 * (`moneypenny.ts` builds the store; this is only its vocabulary, moved out unchanged).
 */

export type MpRole = "user" | "mp" | "sys" | "draft";

/** Where a drafted filing's card stands (#8673): drafted and not sent yet, tapped but still being
 *  readied (the index reads and the coach's shaping pass, #9163), on its way (the POST to GitHub
 *  has gone out and not been answered, #8992), filed as issue #N, or dropped. `preparing` and
 *  `sending` read the same on screen ("Filing now"); they differ only in what a reload makes of
 *  them. A card saved `preparing` was never posted, so it loads as `draft` ("Not filed"); one saved
 *  `sending` loads as `sent`: it left, and nothing on this device knows whether it landed. Stamped
 *  on the card's own line, so the conversation that made a filing keeps its answer, across reloads
 *  too (the line is persisted; the parked draft never is). */
export type CardFiling =
  | { readonly state: "draft" }
  | { readonly state: "preparing" }
  | { readonly state: "sending" }
  | { readonly state: "sent" }
  | { readonly state: "filed"; readonly number: number; readonly url?: string }
  | { readonly state: "dropped" };

/** Where a view, follow-up or research card stands once the member's tap landed (#9059): done
 *  (saved, handed over, posted, asked) or dropped (set aside, refused), in words the card's foot
 *  shows in place of its "nothing is … until you tap" line. Persisted on the card's line, like
 *  `CardFiling`, so a reload keeps it. A failed post that parks the card again stamps nothing. */
export interface CardOutcome {
  readonly state: "done" | "dropped";
  readonly words: string;
}

export interface MpMessage {
  readonly role: MpRole;
  readonly text: string;
  /** When it landed — the rail draws a day break where this crosses midnight. */
  readonly at?: number;
  /** The side thread it belongs to, by its row's key (#7167 criterion 11); none = the main one. */
  readonly thread?: string;
  /** Ids of the screenshots a member attached to this line (#6007) — ids only, never bytes, so the
   *  saved conversation stays small; the picture is read back by id (`mp-screenshots.ts`). */
  readonly screenshots?: readonly string[];
  /** On a filing's card only: where that filing stands (#8673). Absent on every other line. */
  readonly filing?: CardFiling;
  /** On a view, follow-up or research card only: what its tap did (#9059). */
  readonly outcome?: CardOutcome;
}

/** Plain-text rendering of the thread — the copy-to-clipboard affordance the rail offers before a
 *  member wipes it with a fresh conversation (NN/g's baseline chatbot guideline: chat content
 *  should be savable, not only discardable). Her own lines and system lines already carry their
 *  speaker inline ("Moneypenny · ", "sauron·ops · "); only a member's own line needs one added, so
 *  a pasted transcript reads the same as the rail itself, never doubled. Her links paste as the
 *  words she linked (`[open Trade](/trade)` → "open Trade"), the way the rail shows them. */
export function formatTranscript(messages: readonly MpMessage[]): string {
  return messages
    .map((m) =>
      m.role === "user"
        ? `You: ${m.text}${m.screenshots?.length ? ` [${m.screenshots.length} screenshot${m.screenshots.length === 1 ? "" : "s"} attached]` : ""}`
        : plainReply(m.text),
    )
    .join("\n\n");
}

export interface MoneypennyState extends Persisted {
  /** The conversation pane's size (Eric, 2026-11-13: "Consolidate the chat and history windows. The
   *  ability to expand/collapse window size is enough"): the conversation is always in the dock,
   *  compact by default, expanded on the member's ask. A taste setting, so it survives navigation
   *  and reloads (`localStorage`, best-effort); a link of hers collapses it so her page shows. */
  readonly expanded: boolean;
  /** The pane folded away to its header, so a phone shows the page (#7933, Eric: "the chat window
   *  occupies ~50% of the viewport… no way to dismiss or minimize it without leaving the page").
   *  Only the header and the box stay; never true while `expanded`. Remembered like `expanded`; the
   *  member's own send or ask, a ✎ tag, or "Talk to Moneypenny" shows the pane again. */
  readonly minimized: boolean;
  /** Bumps when something outside the dock asks for its box (`meetMoneypenny`) — the dock focuses it. */
  readonly focusSeq: number;
  /** Her typing beat — the indicator before a line lands. */
  readonly typing: boolean;
  /** A live answer is arriving — the composer waits (a send now would collide with the stream). */
  readonly streaming: boolean;
  /** The member this thread belongs to — undefined until the first bind. */
  readonly member?: string;
  /** Whether the live chat is switched on — cached once a read succeeds, never on a failure. */
  readonly companionEnabled?: boolean;
  /** The standing disclosure the companion is told the UI renders. */
  readonly disclosure?: string;
  /** Whether the server offers this session a game-master scene (#8191) — cached with the switch. */
  readonly gameMaster?: boolean;
  /** Facts the chips read: the member's onboarding state, refreshed on every open. */
  readonly connected?: boolean;
  readonly firstTradeDone?: boolean;
  /** Whether the ladder gate is already lifted — refreshed on every open, never persisted (same
   *  as `connected`/`firstTradeDone`), so a fresh device still shows the celebration once. */
  readonly messaged?: boolean;
  /** A filing she drafted, parked until the member says submit — in memory only, never persisted. */
  readonly draft?: CompanionDraft;
  /** A view she drafted (#5482 criterion 9), parked until the member taps one of its three exits —
   *  in memory only, never persisted, like `draft`. */
  readonly conviction?: ChatConvictionDraft;
  /** A follow-up she drafted on the member's own filing (#7286 slice 8), parked until the member
   *  taps "Post the follow-up" or "Not now" — in memory only, never persisted, like `draft`. */
  readonly followup?: FollowupDraft;
  /** A research question she drafted, parked until the member taps "Ask the research desk" or
   *  "Not now" — in memory only, never persisted, like `draft` and `conviction`. */
  readonly researchAsk?: ResearchAskDraft;
  /** Bumps on every saved view — the rail refreshes the Playbooks screen's list on it. */
  readonly convictionSeq: number;
  /** A question asked from outside the rail (`ask`), shown at once with her typing line while the
   *  thread is still being bound to its member — in memory only, never persisted (#7165). */
  readonly pending?: string;
  /** Bumps on every successful filing — the rail invalidates the gate-bearing queries on it. */
  readonly filedSeq: number;
  /** Bumps when a hello's ack lifts the ladder gate (#9168) — the rail invalidates the same
   *  gate-bearing queries a filing does, so the screens stop saying the gate holds. */
  readonly gateSeq: number;
  /** The side thread the rail is showing (`moneypenny-threads.ts`); undefined = the main
   *  conversation. In memory only: the rail always reopens on the main one after a reload. */
  readonly thread?: MpThread;
  /** The conversation a parked card (`draft`, `conviction`, `researchAsk`) was drafted in — its thread's key, or
   *  undefined for the main one. Its exits answer only there, so a "submit" typed elsewhere never
   *  files a card the member cannot see. */
  readonly parkedIn?: string;
  /** The button a member just tapped on a parked card, while its request runs (#9059): the card
   *  keeps that one button, pressed and busy, so the tap visibly went through. In memory only. */
  readonly tapped?: { readonly label: string; readonly thread: string | undefined };
  /** Show `thread` in the dock and its History — the row's "Continue in the chat". */
  readonly openThread: (thread: MpThread) => void;
  /** Back to the main conversation. */
  readonly closeThread: () => void;
  /** Open a fresh game-master scene thread and ask for its first scene (#8191). False mid-turn. */
  readonly startScene: () => boolean;
  /** Wake the dock: switch the chat on and bind the member, so her moves read the member's own
   *  facts; with `intro`, play her intro script once per member (the `introDone` flag). */
  readonly wake: (opts?: { readonly intro?: boolean }) => Promise<void>;
  /** Back to the compact pane (Escape, a link of hers). */
  readonly collapse: () => void;
  /** The member moved to another page or window: leave a side thread for the main conversation
   *  when no answer is under way. The pane keeps its size: that is the member's taste. */
  readonly leavePage: () => void;
  /** Compact ↔ expanded, remembered for this browser. Expanding also un-minimizes. */
  readonly toggleExpanded: () => void;
  /** Fold the pane to its header (from either size), remembered for this browser. */
  readonly minimize: () => void;
  /** Back from minimized to the compact pane; a no-op when it is not minimized. */
  readonly restore: () => void;
  /** Load the member's saved conversation, so a row's thread shows on page load (#7308) and the
   *  dock's moves read the member's facts; also checks the chat is switched on. Binds only a store nothing else has touched yet, and only to a member the
   *  read named: a failed read must never bind "anon", which would forget the member's own blob. */
  readonly hydrate: () => Promise<void>;
  /** Forget this thread and start over — she introduces herself again. */
  readonly newConversation: () => Promise<void>;
  /** The member's turn — a typed message or a chip's canned one. False when not accepted (a
   *  reply is still arriving), so the composer keeps the text. */
  readonly send: (text: string, screenshots?: readonly string[]) => Promise<boolean>;
  /** A question from outside the dock (a quick question, a row's ask): show it at once in the
   *  dock, then send it once the thread is bound — or after `bindWaitMs`, whichever comes first.
   *  True when accepted, false when a turn is still under way (the caller keeps the text). With
   *  `thread`, the question opens (or continues) that row's side thread instead of the main one. */
  readonly ask: (text: string, thread?: MpThread) => boolean;
  /** Forget everything for this member — for specs and the new-conversation control. */
  readonly reset: () => void;
}
