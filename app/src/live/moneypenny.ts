import { create } from "zustand";
import {
  ackMoneypennyMessage,
  CompanionStreamError,
  fetchCompanionIndex,
  streamCompanionTurn,
} from "./companion";
import { marketOpenNow } from "./market-session";
import {
  answerFor,
  CONVICTION_CHIPS,
  convictionCardText,
  createConvictionLane,
} from "./moneypenny-conviction";
import { createFilingLane, NEVER_MIND, SUBMIT } from "./moneypenny-filing";
import {
  createFollowupLane,
  FOLLOWUP_CHIPS,
  followupAnswerFor,
  followupCardText,
} from "./moneypenny-followup";
import {
  MINIMIZED_KEY,
  readExpanded,
  readMinimized,
  writeExpanded,
  writeFlag,
} from "./moneypenny-pane";
import {
  createResearchAskLane,
  RESEARCH_ASK_CHIPS,
  researchAnswerFor,
  researchAskCardText,
} from "./moneypenny-research";
import {
  isSceneKey,
  newSceneThread,
  PLAY_SCENE_LABEL,
  SCENE_TITLE,
  sceneTitle,
} from "./moneypenny-scene";
import {
  answerFailed,
  DRAFT_DROPPED,
  draftCard,
  introLines,
  isSetupAnswer,
  MESSAGE_OPS_LINE,
  routeNote,
} from "./moneypenny-script";
import { EMPTY, forgetOthers, keyFor, load, type Persisted, persist } from "./moneypenny-storage";
import { linesOf, type MpThread, withThread } from "./moneypenny-threads";
import type {
  CardFiling,
  CardOutcome,
  MoneypennyState,
  MpMessage,
  MpRole,
} from "./moneypenny-types";
import { isScreenshotId, SCREENSHOTS_STAY_LINE } from "./mp-screenshots";
import { fetchOnboarding, type Onboarding } from "./onboarding";

/**
 * MONEYPENNY'S STORE — the rail's state and the one place that acts (design handoff 2026-09-03
 * §6; P0–P2 of `docs/research/moneypenny-chat-ux.md`, where the reasoning lives). Client state,
 * outside the Query cache like `connection.ts`.
 *
 * Three rules this file enforces: the thread belongs to the MEMBER, not the browser (persistence
 * keyed by their opaque id, bound on every open — `moneypenny-storage.ts`); a drafted filing is
 * SHOWN, parked in memory only, and files on "submit" alone ("never mind" drops it, anything else
 * is a normal message); and a scripted beat never swallows a real question (the setup offer
 * catches only a clear yes or no). General questions go to Moneypenny herself — the companion
 * chat on the coach's key, streamed in (`companion.ts`); the scripted lines are the fallback
 * without a key. Failures are reported in their own words, a dropped stream marked cut off.
 */

/** `bindWaitMs`: how long a question asked from outside the rail waits on the onboarding read
 *  before it is sent anyway (#7165 — a hung read once held a landing-page question for 30 s). */
export const timing = { typingMs: 650, opsMs: 1800, bindWaitMs: 5000 };

/** Where a line lands: the conversation on screen, or always the main one (her intro, the
 *  one-time celebration — beats that belong to the member, never to one row). */
type Conversation = "on-screen" | "main";
const ON_SCREEN: Conversation = "on-screen";

/** The onboarding read did not answer inside `bindWaitMs`. */
const LATE: unique symbol = Symbol("late");

/** The onboarding read could not answer (a non-2xx, a dropped connection) — never a sign-out. */
const READ_FAILED: unique symbol = Symbol("read-failed");

const sleep = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

export const useMoneypenny = create<MoneypennyState>((set, get, api) => {
  const save = (patch: Partial<Persisted>) => {
    set(patch);
    const s = get();
    persist(s.member ?? "anon", {
      messages: s.messages,
      introDone: s.introDone,
      flow: s.flow,
      flowIn: s.flowIn,
      note: s.note,
      coach: s.coach,
      kind: s.kind,
      threads: s.threads,
    });
  };
  /** A scripted beat (the setup offer, the filing question) waits in the conversation that started
   *  it, and only that one answers or ends it (#9525: a row's filing question was saved store-wide,
   *  so the main conversation's next line was filed as its answer, and the row's own was not). A
   *  beat started here takes the one slot; "idle" from a conversation that does not own the beat
   *  leaves it waiting, with the filing's note and coach rounds beside it. */
  const saveBeat = (patch: Partial<Persisted>) => {
    if (patch.flow === undefined) return save(patch);
    const here = get().thread?.key;
    if (patch.flow === "idle" && get().flowIn !== here) {
      const { flow: _flow, note: _note, coach: _coach, ...rest } = patch;
      return save(rest);
    }
    save({ ...patch, flowIn: here });
  };
  /** The beat the conversation on screen is waiting on: its own, else none. */
  const beatHere = () => (get().flowIn === get().thread?.key ? get().flow : "idle");
  /** Lines land in the conversation on screen: the side thread the rail shows, else the main one.
   *  A thread is remembered by name the first time a line lands in it, whoever's thread it was
   *  bound under (a question asked before the member was known keeps its row). */
  const append = (
    role: MpRole,
    texts: readonly string[],
    to: Conversation = ON_SCREEN,
    screenshots: readonly string[] = [],
  ) => {
    const { threads } = get();
    const thread = to === ON_SCREEN ? get().thread : undefined;
    const key = thread?.key;
    save({
      messages: [
        ...get().messages,
        ...texts.map((text) => ({
          role,
          text,
          at: Date.now(),
          ...(key ? { thread: key } : {}),
          ...(screenshots.length > 0 ? { screenshots } : {}),
        })),
      ],
      ...(thread && !threads.some((t) => t.key === thread.key)
        ? { threads: withThread(threads, thread) }
        : {}),
    });
  };

  /** The live chat's switch and its disclosure — cached only once a read succeeds. */
  const companionOn = async (): Promise<boolean> => {
    const known = get().companionEnabled;
    if (known !== undefined) return known;
    try {
      const index = await fetchCompanionIndex();
      set({
        companionEnabled: index.enabled,
        disclosure: index.disclosure,
        gameMaster: index.gameMaster === true,
      });
      return index.enabled;
    } catch {
      return false;
    }
  };

  /** Bind the thread to `ob`'s member and refresh the facts the intro and chips read. `carry` is
   *  the lines a question added before its member was known (an `ask` that stopped waiting): on a
   *  member switch they move into that member's thread instead of staying behind in `anon`'s.
   *
   *  A read that could not answer (`READ_FAILED`: a 5xx, a dropped connection) is not a sign-out —
   *  the server answers a signed-out session 200 without `viewerId` — so it changes nothing: the
   *  member, their open thread and their saved blob all stay (#7307, where one 503 deleted a
   *  member's chat for good). A store not yet bound shows `anon`'s thread meanwhile, as before,
   *  but forgets no one: the next read that answers decides whose chat this device keeps. */
  /** Whether the server already holds this member's hello — the ladder gate's evidence. Read from
   *  each bind and set by the first ack that lands, so only the ack that actually lifts the gate
   *  bumps `gateSeq` (#9168): later messages refresh nothing, and a failed ack refreshes nothing. */
  let gateRecorded = false;
  const applyBind = (
    read: Onboarding | typeof READ_FAILED,
    carry: readonly MpMessage[] = [],
  ): Onboarding | undefined => {
    if (read === READ_FAILED) {
      if (get().member === undefined) set({ ...load("anon"), member: "anon" });
      return undefined;
    }
    const ob = read;
    const member = ob.viewerId ?? "anon";
    const was = get().member;
    if (was !== member) {
      // A thread open under another member is not this one's (no row of theirs to show it on);
      // an unbound store's open thread is the question being carried, so it stays.
      if (was !== undefined && was !== "anon") set({ thread: undefined });
      forgetOthers(member);
      const thread = load(member);
      set({
        ...thread,
        member,
        draft: undefined,
        conviction: undefined,
        followup: undefined,
        researchAsk: undefined,
      });
      // An unbound store saves under "anon", so loading "anon" already holds the carried lines.
      if (carry.length > 0 && (was ?? "anon") !== member) {
        // A side thread the carried question was asked in moves with it, by name.
        const side = get().thread;
        save({
          messages: [...thread.messages, ...carry],
          ...(side ? { threads: withThread(thread.threads, side) } : {}),
        });
      }
    }
    const messaged = ob.steps.some((s) => s.id === "first-message" && s.done);
    gateRecorded = messaged;
    set({
      connected: ob.account !== undefined,
      firstTradeDone: ob.steps.some((s) => s.id === "first-trade" && s.done),
      messaged,
    });
    return ob;
  };
  const readOnboarding = () => fetchOnboarding().catch((): typeof READ_FAILED => READ_FAILED);
  const bind = async (): Promise<Onboarding | undefined> => applyBind(await readOnboarding());

  /** `hydrate`'s one read in flight, shared by every row that mounts while it is out. */
  let hydrating: Promise<void> | undefined;
  /** Untouched: never bound, and no turn started — a question asked meanwhile binds on its own
   *  path (`sendPending`), carrying its lines, which a bare load here would overwrite. */
  const untouched = () => {
    const s = get();
    return (
      s.member === undefined &&
      s.pending === undefined &&
      !s.typing &&
      !s.streaming &&
      s.messages.length === 0
    );
  };

  /** A known thread's title and place follow its row (a story re-cut under the same id); one never
   *  asked about stays unknown until its first line lands (`append`). */
  /** A scene thread takes its event's name from her first reply in it (`moneypenny-scene.ts`). */
  const nameScene = (key: string | undefined, reply: string) => {
    const open = get().thread;
    if (!(open && isSceneKey(key)) || open.key !== key || open.title !== SCENE_TITLE) return;
    const named = { ...open, title: sceneTitle(reply) };
    set({ thread: named });
    renamed(named);
  };

  const renamed = (thread: MpThread) => {
    const known = get().threads.find((t) => t.key === thread.key);
    if (known && (known.title !== thread.title || known.path !== thread.path))
      save({ threads: get().threads.map((t) => (t.key === thread.key ? thread : t)) });
  };

  /** Resolves once no turn is under way (an intro or a reply still landing). */
  const idle = () =>
    new Promise<void>((ok) => {
      const free = () => !(get().typing || get().streaming);
      if (free()) return ok();
      const off = api.subscribe(() => {
        if (!free()) return;
        off();
        ok();
      });
    });

  /** `ask`'s second half: bind (waiting at most `bindWaitMs`), then send the question for real.
   *  If the read was late, the question goes out under the member already known, and the read's
   *  answer is applied after the turn — carrying the question and her reply with it. */
  const sendPending = async (note: string) => {
    const reading = readOnboarding();
    const first = await Promise.race([
      reading,
      sleep(timing.bindWaitMs).then((): typeof LATE => LATE),
    ]);
    if (first !== LATE) applyBind(first);
    await idle();
    if (get().pending !== note) return; // a new conversation dropped it
    const from = get().messages.length;
    set({ pending: undefined });
    await get().send(note);
    if (first === LATE) applyBind(await reading, get().messages.slice(from));
  };

  /** Her lines, after the typing beat. */
  const say = async (lines: readonly string[], to: Conversation = ON_SCREEN) => {
    set({ typing: true });
    await sleep(timing.typingMs);
    set({ typing: false });
    append("mp", lines, to);
  };

  /** Her intro, once per member — a re-greeting mid-thread, the whole thing on a fresh one. */
  const playIntro = async (ob: Onboarding | undefined) => {
    const intro = introLines({
      connected: ob?.account !== undefined,
      firstTradeDone: ob?.steps.some((s) => s.id === "first-trade" && s.done) ?? false,
      marketOpen: ob?.marketOpen ?? marketOpenNow(),
      returning: get().messages.length > 0,
    });
    // Her intro is the main conversation's, wherever the rail is: so is the setup offer it may end on.
    save({ introDone: true, flow: intro.flow, flowIn: undefined });
    await say(intro.lines, "main");
  };

  /** The thread as the companion sees it — her lines without the display prefix, system lines
   *  and draft cards left out, the member's latest note last. */
  const transcript = () =>
    linesOf(get().messages, get().thread?.key)
      .filter((m) => m.role === "user" || m.role === "mp")
      .slice(-10)
      .map((m) =>
        m.role === "user"
          ? {
              role: "user" as const,
              content: m.text,
              // Ids only; the saved line is checked again, since browser storage is the member's own.
              ...(m.screenshots?.some(isScreenshotId)
                ? { screenshots: m.screenshots.filter(isScreenshotId) }
                : {}),
            }
          : { role: "assistant" as const, content: m.text.replace(/^Moneypenny · /, "") },
      );

  /** A live answer, streamed into one growing line. A draft she hands off renders as a card and
   *  parks; failures are reported in their own words, a dropped stream marked cut off. A decline
   *  after partial text drops that line (#6214) — the start of an answer she then refused to give
   *  is not an answer — and shows the decline the way the nothing-streamed path does. */
  const chat = async () => {
    set({ typing: true, streaming: true });
    let text = "";
    let index = -1;
    // The thread the question was asked in, held for the whole answer.
    const key = get().thread?.key;
    const show = () => {
      const line = {
        role: "mp" as const,
        text: `Moneypenny · ${text}`,
        at: Date.now(),
        ...(key ? { thread: key } : {}),
      };
      const messages = get().messages;
      if (index < 0) {
        index = messages.length;
        set({ typing: false, messages: [...messages, line] });
      } else {
        set({ messages: messages.map((m, i) => (i === index ? line : m)) });
      }
    };
    let failure: string | undefined;
    let refused = false;
    try {
      await streamCompanionTurn(
        transcript(),
        (delta) => {
          text += delta;
          show();
        },
        (draft) => {
          set({
            draft,
            kind: draft.kind,
            conviction: undefined,
            followup: undefined,
            researchAsk: undefined,
            parkedIn: key,
          });
          append("draft", [draftCard(draft)]);
          stampCard(get().messages.length - 1, { state: "draft" });
          // A filing lands on the public repo, outside the invite gate: it carries words only
          // (#6007 criterion 10), and a member who attached a picture is told so.
          if (linesOf(get().messages, key).some((m) => m.screenshots?.length))
            append("sys", [SCREENSHOTS_STAY_LINE]);
        },
        (conviction) => {
          set({
            conviction,
            draft: undefined,
            followup: undefined,
            researchAsk: undefined,
            parkedIn: key,
          });
          append("draft", [convictionCardText(conviction)]);
        },
        (followup) => {
          set({
            followup,
            draft: undefined,
            conviction: undefined,
            researchAsk: undefined,
            parkedIn: key,
          });
          append("draft", [followupCardText(followup)]);
        },
        (researchAsk) => {
          set({
            researchAsk,
            draft: undefined,
            conviction: undefined,
            followup: undefined,
            parkedIn: key,
          });
          append("draft", [researchAskCardText(researchAsk)]);
        },
        // Every turn in a scene thread is a scene turn; any other thread or the main one never is.
        isSceneKey(key) ? "game-master" : undefined,
      );
    } catch (err) {
      failure = err instanceof Error ? err.message : String(err);
      refused = err instanceof CompanionStreamError && err.refused;
    }
    set({ typing: false, streaming: false });
    if (refused && index >= 0) {
      set({ messages: get().messages.filter((_, i) => i !== index) });
      index = -1;
    }
    if (index < 0) {
      await say([answerFailed(failure)]);
      return;
    }
    if (failure) {
      text = `${text} — cut off`;
      show();
    }
    nameScene(key, text);
    save({});
  };

  /** The newest filing card still waiting in conversation `key` (a thread's key, or the main one). */
  const draftCardAt = (key: string | undefined): number =>
    get().messages.findLastIndex(
      (m) => m.role === "draft" && m.filing?.state === "draft" && m.thread === key,
    );

  /** Say where a filing's card stands, on the card's own line (#8673). The card's words stay as
   *  drafted (#8920: her transcript reads them); the rail hides the consent line under a stamp. */
  const stampCard = (at: number, filing: CardFiling) => {
    const messages = get().messages;
    if (messages[at]?.role !== "draft") return;
    save({ messages: messages.map((m, i) => (i === at ? { ...m, filing } : m)) });
  };

  /** The newest card waiting in conversation `key`, any kind: the one a parked tap acts on. */
  const parkedCardAt = (key: string | undefined): number =>
    get().messages.findLastIndex((m) => m.role === "draft" && m.thread === key);

  /** A tap landed (#9059): stamp what it did on the card's own line, and let go of the tapped
   *  button in the same write, so the card never shows "working…" above its answer. */
  const settled = (outcome: CardOutcome) => {
    const at = parkedCardAt(get().parkedIn);
    const messages = get().messages;
    set({ tapped: undefined });
    if (messages[at]?.role !== "draft") return;
    save({ messages: messages.map((m, i) => (i === at ? { ...m, outcome } : m)) });
  };

  /** The member tapped (or typed) a parked card's exit: keep that button on the card, pressed and
   *  busy, until the request lands (#9059, the filer's own ask on #7541). Set in the same write that
   *  unparks the card, so there is no tick where the card has no buttons and no busy mark. */
  const tap = (label: string | undefined) =>
    label ? { tapped: { label, thread: get().parkedIn } } : {};
  const labelOf = <A>(
    chips: readonly { readonly label: string; readonly msg: string }[],
    of: (msg: string) => A | undefined,
    answer: A,
  ) => chips.find((c) => of(c.msg) === answer)?.label;

  /** The filing lane — the only thing here that ever files (`moneypenny-filing.ts`). */
  const lane = createFilingLane({
    kind: () => get().kind,
    coach: () => get().coach,
    note: () => get().note,
    save: saveBeat,
    say,
    system: (line) => append("sys", [line]),
    // The card on its way says "Filed as #N" the moment GitHub answers, before her line about it
    // lands, so the screen and the saved thread never hold her "filed" line under an unfiled card
    // (#8992). The scripted path has no card on its way, and stamps nothing.
    // The card readied by the tap is saved as on its way only now, as the POST leaves (#9163): a
    // page closed during the index reads or the coach's shaping pass posted nothing, and reloads as
    // "Not filed". Found by state, like `filed`, so the scripted path stamps nothing.
    posting: () => {
      const at = get().messages.findLastIndex(
        (m) => m.role === "draft" && m.filing?.state === "preparing",
      );
      stampCard(at, { state: "sending" });
    },
    filed: (number, url) => {
      const at = get().messages.findLastIndex(
        (m) => m.role === "draft" && m.filing?.state === "sending",
      );
      stampCard(at, { state: "filed", number, ...(url ? { url } : {}) });
      set({ filedSeq: get().filedSeq + 1, draft: undefined });
    },
    beat: () => sleep(timing.opsMs),
  });

  /** The view lane — the only thing here that saves or hands over a view (`moneypenny-conviction.ts`). */
  const views = createConvictionLane({
    say,
    saved: () => set({ convictionSeq: get().convictionSeq + 1 }),
    settled,
  });

  /** The follow-up lane — the only thing here that posts a follow-up (`moneypenny-followup.ts`). */
  const followups = createFollowupLane({ say, settled });

  /** A parked follow-up's exits: "Post the follow-up" or "Not now", exactly. Busy while the post
   *  runs, like a view's tap; a failed or refused post parks the card again for another tap. */
  const answeredFollowup = async (note: string): Promise<boolean> => {
    const { followup, parkedIn } = get();
    const answer = followup ? followupAnswerFor(note) : undefined;
    if (!(followup && answer)) return false;
    set({
      followup: undefined,
      streaming: true,
      ...tap(labelOf(FOLLOWUP_CHIPS, followupAnswerFor, answer)),
    });
    try {
      if (!(await followups.act(answer, followup))) set({ followup, parkedIn });
    } finally {
      set({ streaming: false, tapped: undefined });
    }
    return true;
  };

  /** The research lane — the only thing here that puts a question on the research list
   *  (`moneypenny-research.ts`). */
  const research = createResearchAskLane({ say, settled });

  /** A parked research question's exits: "Ask the research desk" or "Not now", exactly. Busy while
   *  the post runs, like a view's tap; a failed post parks the card again for another tap. */
  const answeredResearch = async (note: string): Promise<boolean> => {
    const { researchAsk, parkedIn } = get();
    const asked = researchAsk ? researchAnswerFor(note) : undefined;
    if (!(researchAsk && asked)) return false;
    set({
      researchAsk: undefined,
      streaming: true,
      ...tap(labelOf(RESEARCH_ASK_CHIPS, researchAnswerFor, asked)),
    });
    try {
      const done = await research.act(asked, researchAsk);
      if (!done) set({ researchAsk, parkedIn });
    } finally {
      set({ streaming: false, tapped: undefined });
    }
    return true;
  };

  /** A parked card's exits. A view: one of its three exact answers acts on it. A follow-up:
   *  "Post the follow-up" or "Not now", exactly. A research question: "Ask the research desk" or
   *  "Not now", exactly; a failed post parks either again. A filing draft:
   *  "submit" files it, "never mind" drops it. Anything else leaves either parked and is a normal
   *  message (false). */
  const answeredParked = async (note: string): Promise<boolean> => {
    const { conviction, draft, parkedIn, thread } = get();
    if (parkedIn !== thread?.key) return false;
    const answer = conviction ? answerFor(note) : undefined;
    if (conviction && answer) {
      // Busy while the save and hand-over run, so the composer and chips wait and her answer
      // never lands inside another turn.
      set({
        conviction: undefined,
        streaming: true,
        ...tap(labelOf(CONVICTION_CHIPS, answerFor, answer)),
      });
      try {
        await views.act(answer, conviction);
      } finally {
        set({ streaming: false, tapped: undefined });
      }
      return true;
    }
    // After the view's branch, never before it: a parked view's tap marks the rail busy in the same
    // tick it lands (the cards are exclusive — drafting one clears the others). So only the parked
    // card's handler is awaited: an extra await ahead of it would push its busy mark a tick late.
    if (await (get().followup ? answeredFollowup(note) : answeredResearch(note))) return true;
    if (draft && SUBMIT.test(note)) {
      // Unpark and go busy in the same tick, BEFORE the filing's awaits (the coach's shaping pass
      // and the GitHub call take seconds): a second "submit" in that window used to find the draft
      // still parked and file it again — one tap filed #7494–#7497, four copies in one second
      // (2026-11-12). A failed filing parks the same draft again, so "submit" still retries it.
      // The card says "Filing now" in that same tick (#8992), never "Not filed" over a tap in
      // flight; the lane's `filed` stamps it filed, and a failure gives it back its draft state.
      // The tap stamps `preparing`, not `sending` (#9163): the lane's `posting` makes it `sending`
      // only as the POST leaves, so a page closed before that reloads as "Not filed", not "Sent".
      const before = get().filedSeq;
      const at = draftCardAt(parkedIn);
      set({ draft: undefined, streaming: true });
      stampCard(at, { state: "preparing" });
      try {
        await lane.sendDraft(draft);
      } finally {
        set({ streaming: false });
        if (get().filedSeq === before) {
          stampCard(at, { state: "draft" });
          set({ draft });
        }
      }
      return true;
    }
    if (draft && NEVER_MIND.test(note)) {
      stampCard(draftCardAt(parkedIn), { state: "dropped" });
      set({ draft: undefined });
      saveBeat({ flow: "idle" });
      await say([DRAFT_DROPPED]);
      return true;
    }
    return false;
  };

  return {
    ...EMPTY,
    expanded: readExpanded(),
    minimized: readMinimized(),
    focusSeq: 0,
    typing: false,
    streaming: false,
    filedSeq: 0,
    gateSeq: 0,
    convictionSeq: 0,

    wake: async (opts) => {
      void companionOn();
      const ob = await bind();
      if (opts?.intro && !get().introDone) await playIntro(ob);
    },
    collapse: () => {
      set({ expanded: false });
      writeExpanded(false);
    },
    leavePage: () => {
      // A new page or window: a side thread hands the dock back to the main conversation — unless
      // an answer is still landing in it, which it is left to finish.
      const s = get();
      const busy = s.typing || s.streaming || s.pending !== undefined;
      if (!busy) set({ thread: undefined });
    },
    openThread: (thread) => {
      // Never mid-answer: her reply lands in the thread it was asked in, so the view waits for it.
      if (get().typing || get().streaming || get().pending !== undefined) return;
      set({ thread });
      renamed(thread);
      void companionOn();
      void bind();
    },
    closeThread: () => {
      if (get().typing || get().streaming || get().pending !== undefined) return;
      set({ thread: undefined });
    },
    startScene: () => {
      const path = typeof location === "undefined" ? "/" : location.pathname;
      return get().ask(PLAY_SCENE_LABEL, newSceneThread(Date.now(), path));
    },
    toggleExpanded: () => {
      const expanded = !get().expanded;
      set({ expanded, minimized: false });
      writeExpanded(expanded);
      writeFlag(MINIMIZED_KEY, false);
      if (expanded) void get().wake({ intro: true });
    },
    minimize: () => {
      set({ expanded: false, minimized: true });
      writeExpanded(false);
      writeFlag(MINIMIZED_KEY, true);
    },
    restore: () => {
      if (!get().minimized) return;
      set({ minimized: false });
      writeFlag(MINIMIZED_KEY, false);
    },
    hydrate: () => {
      // The dock mounts on every page and reads whether the chat is switched on for its box.
      void companionOn();
      if (!untouched()) return Promise.resolve();
      hydrating ??= fetchOnboarding()
        .then((ob) => {
          if (ob.viewerId !== undefined && untouched()) applyBind(ob);
        })
        .catch(() => undefined)
        .finally(() => {
          hydrating = undefined;
        });
      return hydrating;
    },
    newConversation: async () => {
      get().reset();
      const ob = await bind();
      await playIntro(ob);
    },

    ask: (text, thread) => {
      const note = text.trim();
      const s = get();
      if (!note || s.typing || s.streaming || s.pending !== undefined) return false;
      // The dock is always on screen, so asking shows the question there and opens nothing. A row's
      // ask names its thread; an ask without one (a quick question) is the main conversation's.
      set({ pending: note, thread });
      if (thread) renamed(thread);
      void companionOn();
      void sendPending(note);
      return true;
    },

    send: async (text, screenshots = []) => {
      const note = text.trim();
      if (!note || get().typing || get().streaming || get().pending !== undefined) return false;
      append("user", [note], ON_SCREEN, screenshots);
      // The ladder gate's whole bar: a real message, said once, regardless of how it routes —
      // ack the server (it records the evidence) and celebrate locally the first time this
      // member's own onboarding hasn't already marked it done. The ack that lifts the gate bumps
      // `gateSeq`, so the screens reading the gate (the practice pick, onboarding, the ladder)
      // refresh at once instead of on the next tab switch (#9168).
      void ackMoneypennyMessage().then((recorded) => {
        if (!recorded || gateRecorded) return;
        gateRecorded = true;
        set({ gateSeq: get().gateSeq + 1 });
      });
      if (!get().messaged) {
        set({ messaged: true });
        append("sys", [MESSAGE_OPS_LINE], "main");
      }
      if (await answeredParked(note)) return true;
      // A line answers only the beat waiting in its own conversation (#9525): a row's question is
      // never the answer to the main conversation's setup offer or feedback prompt, and a line in
      // the main conversation never answers the filing question a row's ask opened.
      let flow = beatHere();
      // The setup offer waits on a yes or a no — a real question typed instead is just a question.
      if (flow === "setup" && !isSetupAnswer(note)) {
        saveBeat({ flow: "idle" });
        flow = "idle";
      }
      // With the live chat on, everything that isn't a scripted beat goes to Moneypenny herself.
      if (flow !== "setup" && flow !== "fb2" && (await companionOn())) {
        // This conversation's beat ends here; another conversation's is left waiting.
        saveBeat({ flow: "idle" });
        await chat();
        return true;
      }
      await lane.scripted(routeNote(note, flow));
      return true;
    },

    reset: () => {
      gateRecorded = false;
      try {
        localStorage.removeItem(keyFor(get().member ?? "anon"));
      } catch {
        // nothing stored
      }
      set({
        ...EMPTY,
        draft: undefined,
        conviction: undefined,
        followup: undefined,
        researchAsk: undefined,
        pending: undefined,
        thread: undefined,
        parkedIn: undefined,
        tapped: undefined,
        typing: false,
        streaming: false,
        companionEnabled: undefined,
        disclosure: undefined,
        gameMaster: undefined,
      });
    },
  };
});

/** Open the rail with her intro — the entry points other than the ✦ toggle all use this. */
export const meetMoneypenny = (): Promise<void> => {
  // "Talk to Moneypenny" from a page (onboarding, the ladder, feedback): her conversation opens over
  // the dock and the box takes focus, so the member can answer her at once.
  const mp = useMoneypenny.getState();
  useMoneypenny.setState({ focusSeq: mp.focusSeq + 1 });
  return mp.wake({ intro: true });
};
