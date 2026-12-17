import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useRouterState } from "@tanstack/react-router";
import type { PointerEvent, ReactElement } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { myConvictionsKey } from "../live/member-convictions";
import { useMoneypenny } from "../live/moneypenny";
import {
  filingHeldUntil,
  justFiled,
  latestLine,
  type Move,
  movesFor,
} from "../live/moneypenny-moves";
import { isSceneKey } from "../live/moneypenny-scene";
import { linesOf } from "../live/moneypenny-threads";
import { formatTranscript, type MpMessage } from "../live/moneypenny-types";
import { stampTagged } from "../live/page-keys";
import { taggedKeys, taggedLine, usePromptTags } from "../live/prompt-tags";
import { cardIndex, ParkedCard } from "./mp-card";
import { DockBox } from "./mp-composer";
import { goToPlace, Message } from "./mp-message";
import { useRewind } from "./mp-rewind";
import { ThreadBar, ThreadIndex } from "./rail-threads";
import { useRenderAt } from "./use-render-at";

/**
 * MONEYPENNY'S DOCK (#7487 slice 2; the handoff's "Moneypenny is a dock at the bottom that drives the
 * page without covering it"). One bar across the bottom of every page, in the page's flow, so it
 * never hides the last row of a page (D1 on #7487). Top to bottom:
 *
 *   1. THE CONVERSATION — always in the dock, never a sheet over it (Eric, 2026-11-13: "i have to
 *      scroll up through the history to read the beginning of the response most all of the time…
 *      Consolidate the chat and history windows. The ability to expand/collapse window size is
 *      enough"). Compact by default; expanded on the member's ask, remembered per browser; and on a
 *      phone, minimized to its header so the page shows (#7933: Hide, or a swipe down the header).
 *      When her
 *      answer lands, the pane shows its FIRST line, not its last: the list anchors the top of her
 *      newest reply and stays there while it streams, so reading starts where she starts.
 *   2. YOUR MOVES — her current choices as 44px buttons (`live/moneypenny-moves.ts`). A parked
 *      card's own exits are the one exception: they sit on the card itself, so it is never a
 *      question which card "Submit" acts on (#7614, `mp-card.tsx`).
 *   3. THE BOX — one line, Enter sends, attach a screenshot beside it (`mp-composer.tsx`, D5). It
 *      never changes width or position.
 *
 * This replaces the two-line "latest line" and the History sheet it opened: the line repeated the
 * start of her answer, and the sheet opened at its end, so the start was never on screen.
 *
 * Side effects carried over from the rail: after a filing it invalidates the queries that carry the
 * feedback gate, after a view is saved from her card it invalidates the member's convictions, and on
 * mount it wakes the store (binds the member) so her moves read the member's own facts.
 * @category feedback
 */

const dayOf = (at: number | undefined) => (at ? new Date(at).toDateString() : undefined);

/** The queries that read the ladder gate: the ladder (`learn`), the trade form and the practice
 *  pick (`plays`, #1119's shared cache), and onboarding's "Meet Moneypenny" step. */
const GATE_KEYS = ["learn", "plays", "onboarding"] as const;

/** Where a new reply's first line should sit: its entry's top, less a breath of the list's padding. */
export const anchorTop = (entryTop: number): number => Math.max(0, entryTop - 8);

/** How far a finger travels on the header before it counts as a swipe, not a tap (#7933). */
export const SWIPE_PX = 32;

/** A vertical swipe on the header, as a step between sizes: down folds the pane one step (expanded →
 *  compact → minimized), up opens it one step. Anything shorter than SWIPE_PX is a tap. */
export function swipeStep(dy: number): "down" | "up" | undefined {
  if (dy >= SWIPE_PX) return "down";
  if (dy <= -SWIPE_PX) return "up";
  return undefined;
}

type PaneSize = "minimized" | "compact" | "expanded";

interface SizeActions {
  /** Compact ↔ expanded. */
  readonly onToggle: () => void;
  /** Fold to the header only (#7933). */
  readonly onMinimize: () => void;
  /** Minimized → compact. */
  readonly onRestore: () => void;
}

/** Which size action one swipe step takes from `size`; undefined at either end. */
function stepAction(size: PaneSize, step: "down" | "up", a: SizeActions): (() => void) | undefined {
  if (step === "down")
    return { expanded: a.onToggle, compact: a.onMinimize, minimized: undefined }[size];
  return { minimized: a.onRestore, compact: a.onToggle, expanded: undefined }[size];
}

/** The header's size controls, each a word and a chevron, never a tint alone (#7933): minimized
 *  offers Show; compact offers Hide and Expand; expanded offers Collapse back to compact. */
function SizeButtons({
  size,
  onToggle,
  onMinimize,
  onRestore,
}: SizeActions & { readonly size: PaneSize }): ReactElement {
  if (size === "minimized")
    return (
      <button
        type="button"
        className="mp-convo-act mp-convo-size"
        aria-expanded={false}
        onClick={onRestore}
      >
        Show <span aria-hidden="true">⌃</span>
      </button>
    );
  const expanded = size === "expanded";
  return (
    <>
      {expanded ? null : (
        <button type="button" className="mp-convo-act" onClick={onMinimize}>
          Hide <span aria-hidden="true">⌄</span>
        </button>
      )}
      <button
        type="button"
        className="mp-convo-act mp-convo-size"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        {expanded ? "Collapse" : "Expand"} <span aria-hidden="true">{expanded ? "⌄" : "⌃"}</span>
      </button>
    </>
  );
}

/** THE SWIPE (#7933): the header is the pane's handle, the way a phone's bottom sheet is. A tap on
 *  one of its buttons stays a tap; a drag past SWIPE_PX moves one size. */
function useSizeSwipe(size: PaneSize, actions: SizeActions) {
  const from = useRef<number | undefined>(undefined);
  return {
    onPointerDown: (e: PointerEvent) => {
      from.current = e.clientY;
    },
    onPointerUp: (e: PointerEvent) => {
      const start = from.current;
      from.current = undefined;
      const step = start === undefined ? undefined : swipeStep(e.clientY - start);
      if (step) stepAction(size, step, actions)?.();
    },
    onPointerCancel: () => {
      from.current = undefined;
    },
  };
}

function Conversation({
  messages,
  waiting,
  busy,
  pending,
  size,
  onToggle,
  onMinimize,
  onRestore,
  card,
}: {
  readonly messages: readonly MpMessage[];
  readonly waiting: boolean;
  readonly busy: boolean;
  readonly pending: string | undefined;
  readonly size: PaneSize;
  readonly onToggle: SizeActions["onToggle"];
  readonly onMinimize: SizeActions["onMinimize"];
  readonly onRestore: SizeActions["onRestore"];
  /** The parked card's index in `messages` and its exits, drawn on the card (#7614); `tapped`, the
   *  exit whose request is running (#9059). */
  readonly card: {
    readonly at: number;
    readonly moves: readonly Move[];
    readonly run: (m: Move) => void;
    readonly tapped?: string;
  };
}): ReactElement {
  const thread = useMoneypenny((s) => s.thread);
  const disclosure = useMoneypenny((s) => s.disclosure);
  const newConversation = useMoneypenny((s) => s.newConversation);
  const [copied, setCopied] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  // 0, so the first render anchors too: a page load opens on the start of her latest reply
  const seen = useRef(0);
  const sizeWas = useRef(size);
  const moved = useRef(0);
  const last = messages.at(-1);
  const expanded = size === "expanded";
  const minimized = size === "minimized";
  const swipe = useSizeSwipe(size, { onToggle, onMinimize, onRestore });

  // WHERE THE LIST SITS (Eric, 2026-11-13). A new reply of hers: its first line goes to the top of
  // the pane, and it stays put while the reply streams in, so the member reads from the start
  // rather than scrolling back up to find it. Their own line and her typing beat: the end, so they
  // see what they sent. Anything else (her moves returning, a stream growing) leaves the list where
  // the member has it (#5182).
  // biome-ignore lint/correctness/useExhaustiveDependencies: these ARE the trigger
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const grew = messages.length > seen.current;
    seen.current = messages.length;
    // a size change re-anchors too: the list's height moved under the member's reading position
    const resized = sizeWas.current !== size;
    sizeWas.current = size;
    // each write that actually moves the list is counted: the rewind forgets its place on one (#9180)
    const moveTo = (top: number) => {
      const was = el.scrollTop;
      el.scrollTop = top;
      if (Math.abs(el.scrollTop - was) > 2) moved.current += 1;
    };
    if ((grew || resized) && last?.role === "mp") {
      const entries = el.querySelectorAll<HTMLElement>(".mp-entry");
      const newest = entries[messages.length - 1];
      if (newest) moveTo(anchorTop(newest.offsetTop));
      atEnd.current = false;
      return;
    }
    // the member just sent, or she is typing: their own line and her beat are at the end
    if (waiting || pending !== undefined) moveTo(el.scrollHeight);
    else if (grew && atEnd.current) moveTo(el.scrollHeight);
  }, [messages.length, waiting, pending, size]);
  // ↑ Earlier and the way back (#7542, `mp-rewind.ts`); declared after the anchor, so it measures
  // the list where the anchor just put it, and forgets the member's place only when the anchor moved it.
  const rewind = useRewind(list, thread?.key ?? "", moved);
  const onScroll = () => {
    const el = list.current;
    // a couple of px of slack: fractional layouts rarely land the end on an exact zero
    if (el) atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 2;
    rewind.onScroll();
  };

  // Best-effort: a clipboard failure costs nothing but the "Copied" confirmation.
  const copy = () => {
    void navigator.clipboard
      .writeText(formatTranscript(messages))
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => undefined);
  };

  return (
    <section className="mp-convo" data-size={size} aria-label="Conversation with Moneypenny">
      {/* a swipe is a shortcut only: every size also has its own button */}
      <header className="mp-convo-head" {...swipe}>
        <span className="mp-dock-disc" aria-hidden="true">
          ✦
        </span>
        <span className="mp-convo-title">
          {thread
            ? `Thread · ${String(messages.length)} turns`
            : `Moneypenny · ${String(messages.length)} turns`}
        </span>
        {minimized ? null : (
          <button
            type="button"
            className="mp-convo-act mp-convo-earlier"
            disabled={!rewind.canEarlier}
            onClick={rewind.earlier}
            aria-keyshortcuts="Alt+ArrowUp"
          >
            <span aria-hidden="true">↑</span>
            <span className="mp-convo-word"> Earlier</span>
          </button>
        )}
        {expanded ? (
          <>
            <button
              type="button"
              className="mp-convo-act"
              disabled={messages.length === 0}
              onClick={copy}
            >
              {copied ? "Copied" : "Copy"}
            </button>
            <button
              type="button"
              className="mp-convo-act"
              // It forgets every conversation, threads included, so it is offered on the main one only.
              disabled={busy || thread !== undefined}
              onClick={() => void newConversation()}
            >
              New conversation
            </button>
          </>
        ) : null}
        <SizeButtons
          size={size}
          onToggle={onToggle}
          onMinimize={onMinimize}
          onRestore={onRestore}
        />
      </header>
      {minimized ? null : thread ? (
        <ThreadBar thread={thread} disabled={busy} />
      ) : expanded ? (
        <ThreadIndex disabled={busy} />
      ) : null}
      <div
        className="mp-list"
        ref={list}
        aria-live="polite"
        onScroll={onScroll}
        hidden={minimized}
        // focus lands here when ↑ Earlier and the way back are both gone, so Alt+↑/↓ still reach (#9180)
        tabIndex={-1}
      >
        {messages.length === 0 && pending === undefined && !waiting ? (
          <p className="mp-convo-empty">
            Ask me anything about the market, your account or this page.
          </p>
        ) : null}
        {messages.map((m, i) => {
          const day = dayOf(m.at);
          const prev = i > 0 ? dayOf(messages[i - 1]?.at) : undefined;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: an append-only conversation — position is identity
            <div key={i} className="mp-entry">
              {day && prev && day !== prev ? <div className="mp-daybreak num">{day}</div> : null}
              {m.role === "draft" && i === card.at ? (
                <ParkedCard m={m} moves={card.moves} onMove={card.run} tapped={card.tapped} />
              ) : (
                <Message m={m} />
              )}
            </div>
          );
        })}
        {pending !== undefined ? (
          <div className="mp-entry">
            <Message m={{ role: "user", text: pending }} />
          </div>
        ) : null}
        {waiting ? <div className="mp-typing num">Moneypenny · typing ···</div> : null}
        {rewind.marked ? (
          <button
            type="button"
            className="mp-rewind-back"
            onClick={rewind.back}
            aria-keyshortcuts="Alt+ArrowDown"
          >
            <span aria-hidden="true">↓ </span>Back to where you were
          </button>
        ) : null}
      </div>
      {disclosure && expanded ? <p className="mp-disclosure">{disclosure}</p> : null}
    </section>
  );
}

export function MoneypennyDock(): ReactElement {
  const all = useMoneypenny((s) => s.messages);
  const thread = useMoneypenny((s) => s.thread);
  const messages = linesOf(all, thread?.key);
  const typing = useMoneypenny((s) => s.typing);
  const streaming = useMoneypenny((s) => s.streaming);
  const pending = useMoneypenny((s) => s.pending);
  // The scripted beat the conversation on screen waits on: one another conversation started is
  // not this one's to answer (#9525).
  const flow = useMoneypenny((s) => (s.flowIn === s.thread?.key ? s.flow : "idle"));
  const expanded = useMoneypenny((s) => s.expanded);
  const parkedHere = useMoneypenny((s) => s.parkedIn === s.thread?.key);
  const draft = useMoneypenny((s) => parkedHere && s.draft !== undefined);
  const view = useMoneypenny((s) => parkedHere && s.conviction !== undefined);
  const followup = useMoneypenny((s) => parkedHere && s.followup !== undefined);
  const research = useMoneypenny((s) => parkedHere && s.researchAsk !== undefined);
  // The exit a member just tapped, while its request runs: it stays on the card (#9059).
  const tapped = useMoneypenny((s) =>
    s.tapped !== undefined && s.tapped.thread === s.thread?.key ? s.tapped.label : undefined,
  );
  const connected = useMoneypenny((s) => s.connected === true);
  const firstTradeDone = useMoneypenny((s) => s.firstTradeDone === true);
  const companionEnabled = useMoneypenny((s) => s.companionEnabled === true);
  const filedSeq = useMoneypenny((s) => s.filedSeq);
  const gateSeq = useMoneypenny((s) => s.gateSeq);
  const convictionSeq = useMoneypenny((s) => s.convictionSeq);
  const focusSeq = useMoneypenny((s) => s.focusSeq);
  const send = useMoneypenny((s) => s.send);
  const tags = usePromptTags((s) => s.tags);
  const tagSeq = usePromptTags((s) => s.seq);
  const dropTag = usePromptTags((s) => s.drop);
  const clearTags = usePromptTags((s) => s.clear);
  // What the last ✎ did, said aloud: focus lands in the box, whose name stays "Message Moneypenny".
  const [tagNews, setTagNews] = useState("");
  const hydrate = useMoneypenny((s) => s.hydrate);
  const toggleExpanded = useMoneypenny((s) => s.toggleExpanded);
  const minimized = useMoneypenny((s) => s.minimized && !s.expanded);
  const minimize = useMoneypenny((s) => s.minimize);
  const restore = useMoneypenny((s) => s.restore);
  const collapse = useMoneypenny((s) => s.collapse);
  const leavePage = useMoneypenny((s) => s.leavePage);
  const closeThread = useMoneypenny((s) => s.closeThread);
  const startScene = useMoneypenny((s) => s.startScene);
  const gameMaster = useMoneypenny((s) => s.gameMaster === true);
  const router = useRouter();
  const href = useRouterState({ select: (s) => s.location.href });
  const queryClient = useQueryClient();
  const box = useRef<HTMLInputElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const waiting = typing || pending !== undefined;
  const busy = waiting || streaming;
  const latest = latestLine(messages);
  // Only the live chat can draft a follow-up on a filing; the scripted path would file a new issue.
  // And only for a member with a linked account: the server hands draft_followup to no one else
  // (DESKLESS_TOOLS in src/companion/companion-tools.ts), so without one "Add to issue #N" could
  // only draft a second, new issue (#9063).
  const filedNow = companionEnabled && connected ? justFiled(messages) : undefined;
  // `inFiling` read against the clock here, since the hold ends on the clock, not on a store change:
  // `useRenderAt` re-renders the dock when it does (#9194).
  const heldUntil = thread === undefined ? filingHeldUntil(messages) : undefined;
  useRenderAt(heldUntil);
  const moves = movesFor({
    busy,
    inThread: thread !== undefined,
    flow,
    parked: { draft, view, followup, research },
    connected,
    firstTradeDone,
    latest,
    gameMaster,
    inScene: isSceneKey(thread?.key),
    ...(filedNow !== undefined ? { justFiled: filedNow } : {}),
    filing: heldUntil !== undefined && Date.now() < heldUntil,
  });
  // A parked card's exits go on the card; the row keeps everything else (#7614).
  const parkedCard = draft || view || followup || research;
  const cardAt = parkedCard || tapped !== undefined ? cardIndex(messages) : -1;
  const rowMoves = cardAt >= 0 ? [] : moves;

  // On every page from the first: load the member so her moves read their own facts. `hydrate`, not
  // `wake`: it binds only a store nothing else has touched and never binds "anon" on a failed read,
  // so a question already on its way (#7165) and a row's saved thread (#7308) are never lost to it.
  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  // Every navigation — a new page, a new window (`?w=`), a link of hers — hands a side thread back
  // to the main conversation. The pane keeps its size.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `href` IS the trigger
  useEffect(() => {
    leavePage();
  }, [href]);

  // The dock's height, published as --dock-h, so what else sticks to the bottom of the window (the
  // compare pick bar, the deep-dive panel) stands above it instead of under it.
  useEffect(() => {
    const el = dock.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty("--dock-h", `${String(el.offsetHeight)}px`);
    publish();
    const watch = new ResizeObserver(publish);
    watch.observe(el);
    return () => {
      watch.disconnect();
      root.style.removeProperty("--dock-h");
    };
  }, []);

  // A minimized pane shows again when the member reaches for her (#7933): their own send or an ask
  // from a page (her answer must land where they can read it), "Talk to Moneypenny", or a ✎ tag. Her
  // own unprompted lines never reopen it — hiding her is the member's call.
  useEffect(() => {
    if (waiting) restore();
  }, [waiting, restore]);

  // "Talk to Moneypenny" from a page: the box takes focus (`meetMoneypenny`).
  // biome-ignore lint/correctness/useExhaustiveDependencies: `focusSeq` IS the trigger
  useEffect(() => {
    if (focusSeq === 0) return;
    restore();
    box.current?.focus();
  }, [focusSeq]);

  // ✎ on a window or a row: the box takes focus with that subject tagged above it (#7487 slice 3).
  // biome-ignore lint/correctness/useExhaustiveDependencies: `tagSeq` IS the trigger; tags are read as of it
  useEffect(() => {
    if (tagSeq === 0) return;
    restore();
    box.current?.focus();
    const newest = tags.at(-1);
    if (newest) setTagNews(`Tagged ${newest.label}, ${String(tags.length)} of 3`);
  }, [tagSeq]);

  /** The member's message with its ✎ tags: the subjects in words at the start of their line, and
   *  the calendar ones as keys her request carries for the server's check. They clear once it lands. */
  const sendTagged = async (text: string, screenshots?: readonly string[]): Promise<boolean> => {
    // A parked card or a scripted question waits on an exact answer ("submit", "never mind", "yes"),
    // so while one does, the line goes as typed and the tags wait for the next message.
    const exact = draft || view || followup || research || flow !== "idle";
    if (tags.length === 0 || exact) return send(text, screenshots);
    stampTagged(taggedKeys(tags));
    // `send` resolves once her answer is in, so whatever the request did not read is spent here:
    // a stamp never rides a later, unrelated question.
    const accepted = await send(taggedLine(tags, text), screenshots).finally(() => stampTagged([]));
    if (accepted) clearTags();
    return accepted;
  };

  useEffect(() => {
    if (filedSeq === 0) return;
    for (const key of ["feedback", ...GATE_KEYS])
      void queryClient.invalidateQueries({ queryKey: [key] });
  }, [filedSeq, queryClient]);

  // A hello that lifts the ladder gate refreshes every screen that reads it, the practice pick's
  // primary action included, without waiting on a tab switch (#9168).
  useEffect(() => {
    if (gateSeq === 0) return;
    for (const key of GATE_KEYS) void queryClient.invalidateQueries({ queryKey: [key] });
  }, [gateSeq, queryClient]);

  // A view saved from her card shows on R&D → Playbooks without a reload.
  useEffect(() => {
    if (convictionSeq === 0) return;
    void queryClient.invalidateQueries({ queryKey: myConvictionsKey });
  }, [convictionSeq, queryClient]);

  const run = (m: Move) => {
    if (m.kind === "say") {
      void send(m.msg);
      return;
    }
    if (m.kind === "main") {
      closeThread();
      return;
    }
    if (m.kind === "scene") {
      startScene();
      return;
    }
    goToPlace(router, m.href);
  };

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape only; every action here has its own control
    <div
      className="mp-dock"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        // Escape drops an expanded pane to compact first; when compact, it drops every ✎ tag.
        if (expanded) {
          e.stopPropagation();
          collapse();
        } else if (tags.length > 0) {
          e.stopPropagation();
          clearTags();
          box.current?.focus();
          setTagNews("Tags cleared");
        }
      }}
      ref={dock}
    >
      <aside className="mp-dock-inner" aria-label="Moneypenny">
        <Conversation
          messages={messages}
          waiting={waiting}
          busy={busy}
          pending={pending}
          size={expanded ? "expanded" : minimized ? "minimized" : "compact"}
          onToggle={toggleExpanded}
          onMinimize={minimize}
          onRestore={restore}
          card={{ at: cardAt, moves: cardAt >= 0 && !tapped ? moves : [], run, tapped }}
        />
        <p className="visually-hidden" aria-live="polite">
          {tagNews}
        </p>
        {/* minimized keeps only the header and the box: her moves wait with the pane (#7933) */}
        {!minimized && (rowMoves.length > 0 || tags.length > 0) ? (
          <ul
            className={isSceneKey(thread?.key) ? "mp-moves is-scene" : "mp-moves"}
            aria-label="Your moves"
          >
            {/* The tags lead the row, then her moves; the box below never moves for either. */}
            {tags.map((t) => (
              <li key={`tag:${t.label}`} className="mp-tag">
                <span className="mp-tag-label" title={t.label}>
                  <span aria-hidden="true">✎ </span>
                  {t.label}
                </span>
                <button
                  type="button"
                  className="mp-tag-x"
                  aria-label={`Remove the tag ${t.label}`}
                  onClick={() => {
                    dropTag(t.label);
                    // its own chip leaves with it, so focus goes back to the box, not to <body>
                    box.current?.focus();
                    setTagNews(`Removed ${t.label}`);
                  }}
                >
                  ×
                </button>
              </li>
            ))}
            {rowMoves.map((m) => (
              <li key={m.label}>
                <button type="button" className="mp-move" onClick={() => run(m)}>
                  {m.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <DockBox
          ref={box}
          placeholder={
            tags.length > 0
              ? "Ask about what you tagged"
              : thread
                ? `Reply in the thread on ${thread.title}`
                : "Ask, or say where to go"
          }
          busy={busy}
          attachable={companionEnabled && (thread !== undefined || flow === "idle")}
          send={sendTagged}
        />
      </aside>
    </div>
  );
}
