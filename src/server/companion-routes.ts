import type { IncomingMessage, ServerResponse } from "node:http";
import type { CompanionMessage } from "../companion/companion-chat.js";
import { MAX_FIXED_ANNOUNCED, memberContext } from "../companion/companion-context.js";
import { describeHolding } from "../companion/companion-holding.js";
import {
  COMPANION_MODEL_CALLS_MAX,
  COMPANION_THROTTLE_MAX,
  COMPANION_THROTTLE_WINDOW_MS,
} from "../companion/companion-limits.js";
import { describeOnScreen, parsePageKeys } from "../companion/companion-on-screen.js";
import { describePage, pagePath, pageSymbol } from "../companion/companion-page.js";
import { COMPANION_DISCLOSURE, FIRST_TRADE_TOUR } from "../companion/companion-system-prompt.js";
import { GAME_MASTER_PILOT, gameMasterAdmits } from "../companion/game-master-flag.js";
import { editions, editionView } from "../domain/edition.js";
import { marketHoursLine } from "../domain/market-clock.js";
import type { Session } from "./auth/session.js";
import { companionConvictionsFor } from "./companion-convictions-port.js";
import { companionFollowupFor } from "./companion-followup-port.js";
import { recordFirstMessageSafely } from "./companion-message-log.js";
import { SCREENSHOTS_PATH, serveCompanionScreenshots } from "./companion-screenshot-routes.js";
import { SCREENSHOT_ID } from "./companion-screenshots-store.js";
import { resolveCurrentId } from "./dashboard-identity.js";
import type { DashboardServerConfig } from "./dashboard-server-config.js";
import { opaqueMemberId } from "./feedback-issue.js";
import { type Announced, announcementKey, filingsAnnounced } from "./fix-announcement-store.js";
import { knownProblemFixes } from "./known-problem-fixes.js";
import { readClockFor } from "./market-clock.js";
import { onboardingView } from "./onboarding-api-routes.js";
import { describeOwnerQueue, type OwnerQueue, type ReadOwnerQueue } from "./owner-queue.js";
import { parseJsonRecord, readJsonPost, sendJson } from "./page-shell.js";
import { openSseStream, sseFrame } from "./sse.js";

/**
 * THE COMPANION'S HTTP SURFACE — three endpoints (plus the chat screenshot pair, served from
 * `companion-screenshot-routes.ts` behind the same session check, #6007), all gated on the SAME `Session` every
 * other member-only route checks upstream (`gateRequest` in `dashboard-auth-gate.ts`, wired by
 * the caller before this file ever runs):
 *
 *   GET  /api/companion       → { enabled, gameMaster } — whether `ANTHROPIC_API_KEY` is set, so
 *                                the client can render "not switched on yet" instead of a dead
 *                                input box, and whether this session may play a scene (#8191).
 *   POST /api/companion/chat  → the turn, streamed back over SSE (`delta`/`done`/`error` events).
 *   POST /api/companion/ack   → records the ladder gate's own evidence: a real message reached
 *                                the rail. Deliberately independent of `/chat` — a message can be
 *                                routed to a scripted reply, or straight into a feedback draft,
 *                                without ever calling the model, and it should still count.
 *
 * THE AUTH INVARIANT THIS FILE ENFORCES: `!session` returns `false` — the route doesn't exist —
 * for BOTH endpoints, before anything else runs. `dashboard-server.ts` reaches this file only
 * after `gateRequest`, which already 302s/401s an unauthenticated visitor before a `session`
 * value even exists to check; this second check is the belt for the legacy shared-password mode,
 * where `gateRequest` can return `{handled:false, session: undefined}` for a visitor who is
 * merely past `?key=`, not a signed-in member. The companion's tools resolve a member's OWN desk
 * (`resolveOwnerId`), so "authed member" is the bar here, not "any request that reached this far."
 */

const CHAT_BODY_CAP_BYTES = 200_000;

// Companion-specific burst throttle — a conversation is several turns, so looser than a one-shot
// submission cap. Same shape as the feedback coach's (`feedback-coach.ts`'s `coachThrottled`).
const hits = new Map<string, number[]>();
function throttled(
  key: string,
  now = Date.now(),
  windowMs = COMPANION_THROTTLE_WINDOW_MS,
  max = COMPANION_THROTTLE_MAX,
): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  return false;
}

// The model-call budget (red-team A6): every billed call — tool round or the streamed reply —
// counts here, in the same window as the request throttle, so a turn's 4 calls cost 4.
const modelCalls = new Map<string, number[]>();
function modelCallAllowed(
  key: string,
  now = Date.now(),
  windowMs = COMPANION_THROTTLE_WINDOW_MS,
  max = COMPANION_MODEL_CALLS_MAX,
): boolean {
  const recent = (modelCalls.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    modelCalls.set(key, recent);
    return false;
  }
  recent.push(now);
  modelCalls.set(key, recent);
  return true;
}

/** Never model- or client-trusted beyond shape: role must be one of the two literals, content a
 *  string. Length/round bounds are enforced downstream in `companion-chat.ts`. A user turn may
 *  carry screenshot ids (#6007): kept only when they are well-formed ids (the cap of three per
 *  message and the store lookup are `companion-screenshots.ts`'s), never bytes. */
function parseMessages(body: Record<string, unknown> | undefined): CompanionMessage[] {
  const raw = body?.messages;
  if (!Array.isArray(raw)) return [];
  const parsed: CompanionMessage[] = [];
  for (const m of raw as unknown[]) {
    if (!m || typeof m !== "object") continue;
    const { role, content, screenshots } = m as Record<string, unknown>;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") continue;
    const ids =
      role === "user" && Array.isArray(screenshots)
        ? screenshots.filter((id): id is string => typeof id === "string" && SCREENSHOT_ID.test(id))
        : [];
    parsed.push(ids.length > 0 ? { role, content, screenshots: ids } : { role, content });
  }
  return parsed;
}

/** Whether this session may play a game-master scene (#8191): the committed pilot setting and the
 *  server's own owner check, never anything in the request. */
function gameMasterFor(config: DashboardServerConfig, session: Session): boolean {
  const owner = config.isOwnerEmail?.(session.email) === true;
  return gameMasterAdmits(config.gameMasterPilot ?? GAME_MASTER_PILOT, { owner });
}

/** `{ enabled }` plus the two client-facing constants a chat UI needs verbatim rather than
 *  duplicating: the standing disclosure footer, and the guided first-trade tour's steps; and
 *  `gameMaster`, whether the dock offers this session a scene (#8191). */
function serveCompanionIndex(
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session,
): void {
  sendJson(res, 200, {
    enabled: Boolean(config.companion),
    disclosure: COMPANION_DISCLOSURE,
    firstTradeTour: FIRST_TRADE_TOUR,
    gameMaster: Boolean(config.companion) && gameMasterFor(config, session),
  });
}

/** The member's live context for this turn — the same reads the Onboarding and Feedback pages
 *  make, folded into a few lines for the volatile half of the prompt — and the shipped fixes this
 *  turn tells her to announce, for the route to record once the reply completes (#8078). Any read
 *  failing degrades to "no context" rather than failing the turn: she answers from the cached help
 *  desk instead. */
async function memberContextFor(
  config: DashboardServerConfig,
  session: Session,
  page?: string,
  holding?: string,
  onScreen?: string,
): Promise<{ readonly text: string; readonly announcing: readonly string[] } | undefined> {
  try {
    // The owner desk (the Moneypenny operator plan): only the server's own owner check turns it
    // on — nothing in the request or the prompt can — and a slow or failed read drops the line,
    // never the turn.
    const owner = config.isOwnerEmail?.(session.email) === true;
    const [onboarding, filings, ownerQueue, clock] = await Promise.all([
      onboardingView(config, session),
      config.readFeedback ? config.readFeedback(opaqueMemberId(session.email)) : [],
      owner && config.readOwnerQueue ? ownerQueueWithin(config.readOwnerQueue) : undefined,
      readClockFor(config),
    ]);
    // "Try it" (#8005 slice 7): a matched filing whose known problem was fixed since they asked.
    const fixes = await knownProblemFixes(filings, config.fetchBuiltPlans);
    const allFixed = filings.flatMap((f) => {
      const fix = fixes.get(f.issueNumber);
      return fix ? [{ issueNumber: f.issueNumber, title: f.title, ...fix }] : [];
    });
    // "Once" is a server record, not the transcript (#8078): the client resends ten lines of one
    // thread, so her own announcement ages out and a new thread never had it. Announced fixes
    // stay as a fact; the rest are announced at most two per reply, so a third gets its turn.
    // "Once" is per fix, not per filing (#9041): the record names the plan and its close time, so
    // a plan reopened and closed built again is told again. A plan GitHub cannot read is not
    // built (`plan-fix-built.ts`), so an outage announces nothing rather than everything.
    const told = allFixed.length > 0 ? announcedFor(config, session) : new Set<Announced>();
    const keyOf = (f: { issueNumber: number; event: string }) =>
      announcementKey(f.issueNumber, f.event);
    // A bare number is the record from before #9041: pin it to the fix current now, once.
    const pinned = allFixed.filter((f) => !told.has(keyOf(f)) && told.has(f.issueNumber));
    recordAnnounced(config, session, pinned.map(keyOf));
    // A ledger row marked fixed is the ledger catching up with a fix, not a new one: told about
    // any fix for that filing is told. Only a plan's new close is news.
    const toldFilings = filingsAnnounced(told);
    const isTold = (f: (typeof allFixed)[number]) =>
      told.has(keyOf(f)) ||
      told.has(f.issueNumber) ||
      (f.event.startsWith("row ") && toldFilings.has(f.issueNumber));
    const fixed = allFixed.filter((f) => !isTold(f)).slice(0, MAX_FIXED_ANNOUNCED);
    const announcedFixed = allFixed.filter(isTold);
    const text = memberContext({
      now: new Date(),
      onboarding,
      filings: [...filings]
        .sort((a, b) => b.filedAt.localeCompare(a.filedAt))
        .map((f) => ({ issueNumber: f.issueNumber, title: f.title, filedAt: f.filedAt })),
      // Open/closed and the day's real close from the broker's calendar (#8248), never a fixed 4:00.
      marketOpen: clock.isOpen,
      marketLine: marketHoursLine(clock),
      ...(page ? { page } : {}),
      ...(holding ? { holding } : {}),
      ...(onScreen ? { onScreen } : {}),
      ...(ownerQueue ? { ownerDesk: describeOwnerQueue(ownerQueue) } : {}),
      ...(fixed.length > 0 ? { fixed } : {}),
      ...(announcedFixed.length > 0 ? { announcedFixed } : {}),
    });
    return { text, announcing: fixed.map(keyOf) };
  } catch {
    return undefined;
  }
}

/** What she has already announced to this member; an unreadable record reads as nothing told,
 *  which costs one more announcement, never the turn. */
function announcedFor(config: DashboardServerConfig, session: Session): ReadonlySet<Announced> {
  try {
    return config.fixAnnouncements?.announced(opaqueMemberId(session.email)) ?? new Set();
  } catch {
    return new Set();
  }
}

/** Record the fixes a delivered reply was told to announce (`announcementKey`s). Never throws
 *  into the stream. */
function recordAnnounced(
  config: DashboardServerConfig,
  session: Session,
  announcing: readonly string[],
): void {
  if (announcing.length === 0) return;
  try {
    config.fixAnnouncements?.record(opaqueMemberId(session.email), announcing);
  } catch {
    // A failed write costs one more announcement next turn, never this reply.
  }
}

const OWNER_QUEUE_WAIT_MS = 1_500;

/** The owner queue, or `undefined` if it fails or has not answered in a second and a half — the
 *  turn never waits on GitHub longer than that. The timer is cleared so it never holds the loop. */
async function ownerQueueWithin(read: ReadOwnerQueue): Promise<OwnerQueue | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((ok) => {
    timer = setTimeout(() => ok(undefined), OWNER_QUEUE_WAIT_MS);
  });
  try {
    return await Promise.race([read().catch(() => undefined), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** Campaign's items, by key (#7167 slice 1): only asked from `/campaign`, where the news and the
 *  calendar have lived since #8267 made `/` the home screen (#8315), and only the keys the
 *  server's own edition holds (`companion-on-screen.ts`). A failed edition read adds nothing. */
function landingOnScreen(page: unknown, keys: unknown): string | undefined {
  if (pagePath(page) !== "/campaign") return undefined;
  const parsed = parsePageKeys(keys);
  if (!parsed) return undefined;
  try {
    return describeOnScreen(parsed, editionView(editions(), new Date(), () => undefined).edition);
  } catch {
    return undefined;
  }
}

async function serveChat(
  req: IncomingMessage,
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session,
): Promise<void> {
  if (!config.companion) {
    sendJson(res, 200, { ok: false, error: "The companion isn't switched on yet." });
    return;
  }
  if (throttled(session.email)) {
    sendJson(res, 429, { ok: false, error: "Lots of chatting just now — give it a few minutes." });
    return;
  }
  const raw = await readJsonPost(req, res, CHAT_BODY_CAP_BYTES);
  if (raw === undefined) return; // readJsonPost already answered (405/415/413)
  const body = parseJsonRecord(raw);
  const messages = parseMessages(body);
  if (messages.length === 0) {
    sendJson(res, 400, { ok: false, error: "say something first" });
    return;
  }
  // The session's OWN linked desk, resolved server-side exactly like every trade surface
  // (`plays-api-routes.ts`) — never a client-supplied id, so a tool call can never be pointed at
  // another member's account.
  const participantId = resolveCurrentId(session, config.resolveOwnerId);
  // The page they asked from (#2224 shape 2), mapped onto fixed words — the raw path never
  // reaches the prompt (`companion-page.ts`).
  // …and, when that page names a symbol, what they hold on it — read from the same desk snapshot
  // her `get_my_positions` tool reads, for the session's own participant only (slice 2).
  const desk = participantId
    ? config.hub.getState().participants.find((p) => p.id === participantId)
    : undefined;
  const holding = describeHolding(pageSymbol(body?.page), desk);
  const onScreen = landingOnScreen(body?.page, body?.keys);
  const member = await memberContextFor(
    config,
    session,
    describePage(body?.page),
    holding,
    onScreen,
  );

  // A scene turn (#8191) only when the pilot setting admits this session; an unadmitted `mode`
  // is ignored, never an error, so the turn runs as an ordinary one.
  const gameMaster = body?.mode === "game-master" && gameMasterFor(config, session);

  const screenshotStore = config.companionScreenshots;
  openSseStream(res);
  let seq = 0;
  // The announcement is the reply the member received, not the turn the server finished (#8211):
  // a reload or a closed tab mid-turn drops the connection while the model keeps going, and
  // recording that undelivered reply would silence the one announcement for good. So it counts
  // only when she wrote reply text and the member's connection was still open when she finished.
  let wroteReply = false;
  let memberLeft = false;
  res.once("close", () => {
    memberLeft = true;
  });
  const stillConnected = () => !(memberLeft || res.destroyed || res.writableEnded);
  await config.companion(
    {
      messages,
      ...(participantId ? { participantId } : {}),
      ...(member ? { context: member.text } : {}),
      ...(gameMaster ? { gameMaster: true } : {}),
      convictions: companionConvictionsFor(config, session),
      // Any signed-in member's screenshot loads by id, whoever attached it (Eric, 2026-11-10).
      ...(screenshotStore ? { loadScreenshot: (id: string) => screenshotStore.load(id) } : {}),
      // A drafted follow-up on the member's own filing — their tap there is what posts it (#7286).
      followup: companionFollowupFor(config, session, (draft) => {
        res.write(sseFrame(JSON.stringify(draft), "followup", seq++));
      }),
    },
    {
      onText: (chunk) => {
        if (chunk.trim() !== "" && stillConnected()) wroteReply = true;
        res.write(sseFrame(JSON.stringify({ text: chunk }), "delta", seq++));
      },
      onDone: () => {
        // The reply that carried the announce line is the announcement: record it (#8078), once
        // it had text and reached a member still connected (#8211).
        if (wroteReply && stillConnected()) {
          recordAnnounced(config, session, member?.announcing ?? []);
        }
        res.write(sseFrame("{}", "done", seq++));
        res.end();
      },
      // `refused` rides the frame only when set (#6214) — the rail drops a declined partial line.
      onError: (message, detail) => {
        const frame = detail?.refused ? { error: message, refused: true } : { error: message };
        res.write(sseFrame(JSON.stringify(frame), "error", seq++));
        res.end();
      },
      // A drafted filing for the rail to hold — the member's reply there is what files it.
      onHandoff: (draft) => {
        res.write(sseFrame(JSON.stringify(draft), "handoff", seq++));
      },
      // A drafted view's card (#5482 criterion 9) — the member's tap there is what saves it.
      onConvictionDraft: (drafted) => {
        res.write(sseFrame(JSON.stringify(drafted), "conviction", seq++));
      },
      // A drafted research question — the member's tap there is what puts it on the research list.
      onResearchAskDraft: (draft) => {
        res.write(sseFrame(JSON.stringify(draft), "research-ask", seq++));
      },
      budget: () => modelCallAllowed(session.email),
    },
  );
}

/** Record that a real message reached the rail — independent of whether it triggered a live
 *  reply, so a scripted-only conversation still opens the ladder. Never checks `config.companion`:
 *  usage of the feature, not of the live model, is the bar. */
async function serveMessageAck(
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session,
): Promise<void> {
  await recordFirstMessageSafely(config, opaqueMemberId(session.email));
  sendJson(res, 200, { ok: true });
}

/** Handle `/api/companion*`. Returns `false` (route doesn't exist) for anyone without a signed-in
 *  `Session` — see the file header for why that's the bar, not merely "past the auth gate." */
export async function serveCompanionApi(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<boolean> {
  const screenshots = path === SCREENSHOTS_PATH || path.startsWith(`${SCREENSHOTS_PATH}/`);
  if (
    !screenshots &&
    path !== "/api/companion" &&
    path !== "/api/companion/chat" &&
    path !== "/api/companion/ack"
  )
    return false;
  if (!session) return false;
  if (screenshots) {
    const store = config.companionScreenshots;
    const member = opaqueMemberId(session.email);
    return serveCompanionScreenshots(req, res, path, store, member, config.logLine);
  }
  if (path === "/api/companion" && (req.method ?? "GET") === "GET") {
    serveCompanionIndex(res, config, session);
    return true;
  }
  if (path === "/api/companion/chat") {
    await serveChat(req, res, config, session);
    return true;
  }
  if (path === "/api/companion/ack" && (req.method ?? "GET") === "POST") {
    await serveMessageAck(res, config, session);
    return true;
  }
  return false;
}
