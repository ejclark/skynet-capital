import type { IncomingMessage, ServerResponse } from "node:http";
import { communityMilestone } from "../domain/community.js";
import { type ProblemFix, parseProblemMatch } from "../domain/known-problems.js";
import { APP_VERSION } from "./auth/app-version.js";
import type { Session } from "./auth/session.js";
import type { DashboardServerConfig } from "./dashboard-server-config.js";
import { toSpec } from "./feedback-coach.js";
import { kindFromForm } from "./feedback-form-input.js";
import { parseImages } from "./feedback-images.js";
import { opaqueMemberId } from "./feedback-issue.js";
import { recordFilingSafely } from "./feedback-log.js";
import { feedbackThrottled } from "./feedback-routes.js";
import type { FeedbackInput } from "./feedback-service.js";
import { knownProblemFixes } from "./known-problem-fixes.js";
import { boundedString, parseJsonRecord, readJsonPost, sendJson } from "./page-shell.js";

/** Community-track milestone celebration ids, mirroring `/api/learn/claim`'s bounded shape. */
function parseCommunityAckIds(raw: string): readonly string[] | undefined {
  const body = parseJsonRecord(raw);
  if (!(body && Array.isArray(body.ack))) return undefined;
  const ids = body.ack;
  const bounded = (v: unknown): v is string =>
    typeof v === "string" && v.length > 0 && v.length <= 100;
  return ids.length > 0 && ids.length <= 20 && ids.every(bounded) ? ids : undefined;
}

/**
 * THE FEEDBACK API — `/feedback`'s JSON twin, three endpoints:
 *
 *   GET  /api/feedback          → what's wired (submit/coach/followup) and the member's own
 *                                 filing history with live status badges — resolved through
 *                                 `opaqueMemberId(session.email)`, never a client-named member.
 *   POST /api/feedback          → submitFeedback, through the form route's exact authorities:
 *                                 `kindFromForm` (a missing kind is refused, never guessed —
 *                                 #645), `toSpec` re-normalizing a coach draft, `parseImages`
 *                                 bounding the screenshots, and the SHARED per-member throttle.
 *   POST /api/feedback/followup → a comment on an issue the member already filed — ownership
 *                                 checked against their own logged filings, never the posted
 *                                 number.
 *
 * The coach and the markdown preview stay on their existing endpoints (`/feedback/coach`,
 * `/feedback/preview`) — they were JSON from birth and both doors share them. Neither the coach
 * nor the preview ever posts anything anywhere; only the member's explicit Send does.
 */

/** Screenshots ride the same POST as base64 — the legacy form's exact allowance. */
const SUBMIT_CAP_BYTES = 8_000_000;
/** The longest follow-up, in characters — the textarea in feedback-recent.tsx carries the same. */
const FOLLOWUP_MAX_CHARS = 8_000;
/** UTF-8 bytes (#6075): an 8,000-character follow-up can be up to 24,000 bytes plus its JSON. */
const FOLLOWUP_CAP_BYTES = 40_000;

/** The fix as the Feedback section shows it: the problem and the screen to try it on. Which fix
 *  event it was (#9041) is the announcement record's key, not something the page reads. */
function fixedForPage(fix: ProblemFix | undefined): Omit<ProblemFix, "event"> | undefined {
  if (!fix) return undefined;
  const { event: _event, ...shown } = fix;
  return shown;
}

async function serveIndex(
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<void> {
  const recent =
    config.readFeedback && session?.email
      ? await config.readFeedback(opaqueMemberId(session.email))
      : [];
  const statuses =
    config.fetchFeedbackStatus && recent.length
      ? await config.fetchFeedbackStatus(recent.map((e) => e.issueNumber))
      : undefined;
  // A filing matched to a known problem is fixed when that problem's fix ships (#8005 slice 7):
  // the row says so here, with the screen to try it on.
  const fixes = await knownProblemFixes(recent, config.fetchBuiltPlans);
  // The community milestone track — same identity, same "never trust the client" posture
  // as everything else on this route: the view is derived server-side from the same log.
  const community =
    config.communityProgression && session?.email
      ? await config.communityProgression.view(opaqueMemberId(session.email))
      : undefined;
  sendJson(res, 200, {
    enabled: Boolean(config.submitFeedback),
    coachEnabled: Boolean(config.coachFeedback),
    followupEnabled: Boolean(config.submitFollowup && config.readFeedback),
    // The version a shipped filing is confirmed live in — read once, the same way the login
    // page already shows it (`authenticator.ts`), not a per-issue lookup: this server IS a
    // deployment of that version, so any filing marked `shipped` right now is confirmed live
    // in it (#429's "stamped with the release version" — see feedback-recent.tsx for the
    // celebratory treatment this feeds).
    appVersion: APP_VERSION,
    // Already-durable — `feedback-log.ts` records every filing; this is just its length,
    // never a separate counter that could drift from that record.
    feedbackCount: community?.feedbackCount ?? recent.length,
    celebrating: (community?.celebrating ?? []).map((m) => ({
      milestoneId: m.milestoneId,
      title: communityMilestone(m.milestoneId)?.title ?? m.milestoneId,
      issueNumber: m.issueNumber,
    })),
    recent: recent.map((e) => ({
      issueNumber: e.issueNumber,
      title: e.title,
      kind: e.kind,
      filedAt: e.filedAt,
      url: e.url,
      // A wish from the journal (#8190), for the Journal section (its next slice) to mark "Wish".
      ...(e.source ? { source: e.source } : {}),
      ...(statuses?.get(e.issueNumber) ? { status: statuses.get(e.issueNumber) } : {}),
      ...(fixes.get(e.issueNumber) ? { fixed: fixedForPage(fixes.get(e.issueNumber)) } : {}),
    })),
  });
}

/** The JSON body → FeedbackInput, through the form's exact authorities: bounded fields, the
 *  session's identity (never the body's), `toSpec` re-normalizing a coach draft, `parseImages`
 *  bounding the screenshots. */
function assembleInput(
  body: Record<string, unknown>,
  kind: FeedbackInput["kind"],
  session: Session | undefined,
): FeedbackInput {
  const area = boundedString(body.area, 60);
  const images = typeof body.images === "string" ? parseImages(body.images) : [];
  const match = parseProblemMatch(body.match);
  return {
    kind,
    title: boundedString(body.title, 200) ?? "",
    details: boundedString(body.details, 20_000) ?? "",
    ...(area ? { area } : {}),
    ...(session?.email ? { submitterEmail: session.email } : {}),
    ...(session?.name ? { submitterName: session.name } : {}),
    ...(body.spec !== undefined ? { spec: toSpec(body.spec) } : {}),
    ...(images.length ? { images } : {}),
    ...(match ? { match } : {}),
  };
}

/** The submission, from JSON — same fields, same authorities, same refusals as the form POST. */
async function serveSubmit(
  req: IncomingMessage,
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<void> {
  const raw = await readJsonPost(req, res, SUBMIT_CAP_BYTES);
  if (raw === undefined) return;
  if (!config.submitFeedback) {
    sendJson(res, 200, {
      ok: false,
      error: "Feedback isn't switched on in this deployment yet, so your note wasn't sent.",
    });
    return;
  }
  if (session && feedbackThrottled(session.email)) {
    sendJson(res, 429, {
      ok: false,
      error: "You've sent a bunch just now — give it a few minutes and try again.",
    });
    return;
  }
  const body = parseJsonRecord(raw);
  const kind = body ? kindFromForm(typeof body.kind === "string" ? body.kind : null) : undefined;
  if (!(body && kind)) {
    sendJson(res, 400, {
      ok: false,
      error:
        "Pick what kind of feedback this is — bug, feature, or enhancement — and send it again.",
    });
    return;
  }
  const input = assembleInput(body, kind, session);
  const result = await config.submitFeedback(input);
  if (result.ok) {
    await recordFilingSafely(
      config.recordFeedback,
      input,
      session?.email ? opaqueMemberId(session.email) : undefined,
      result,
    );
  }
  sendJson(res, result.ok ? 200 : 502, result);
}

/** A follow-up on the member's OWN filing — the legacy route's ownership rule verbatim. */
async function serveFollowup(
  req: IncomingMessage,
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<void> {
  const raw = await readJsonPost(req, res, FOLLOWUP_CAP_BYTES);
  if (raw === undefined) return;
  if (!(config.submitFollowup && config.readFeedback && session)) {
    sendJson(res, 200, { ok: false, error: "Following up isn't switched on yet." });
    return;
  }
  if (feedbackThrottled(session.email)) {
    sendJson(res, 429, {
      ok: false,
      error: "You've sent a bunch just now — give it a few minutes and try again.",
    });
    return;
  }
  const body = parseJsonRecord(raw);
  const issueNumber = body && typeof body.issueNumber === "number" ? body.issueNumber : Number.NaN;
  // Over-long is refused by name before the `?? ""` fallback — otherwise it collapses to "" and
  // the member hears "Add a few words", the opposite of what happened (#6291).
  if (typeof body?.details === "string" && body.details.length > FOLLOWUP_MAX_CHARS) {
    sendJson(res, 200, {
      ok: false,
      error: `Keep a follow-up to ${FOLLOWUP_MAX_CHARS.toLocaleString("en-US")} characters.`,
    });
    return;
  }
  const details = body ? (boundedString(body.details, FOLLOWUP_MAX_CHARS) ?? "") : "";
  const owned = await config.readFeedback(opaqueMemberId(session.email));
  if (!(Number.isInteger(issueNumber) && owned.some((e) => e.issueNumber === issueNumber))) {
    sendJson(res, 200, { ok: false, error: "That doesn't look like one of your own filings." });
    return;
  }
  const result = await config.submitFollowup({
    issueNumber,
    body: details,
    submitterEmail: session.email,
    ...(session.name ? { submitterName: session.name } : {}),
  });
  sendJson(res, result.ok ? 200 : 502, result);
}

/** POST /api/feedback/claim → the community track's `acknowledge`, the exact twin of
 *  `/api/learn/claim`: banks the one-time celebration, filtered against the real track. */
async function serveCommunityClaim(
  req: IncomingMessage,
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<void> {
  const raw = await readJsonPost(req, res, 1_024);
  if (raw === undefined) return;
  if (!(config.communityProgression && session?.email)) {
    sendJson(res, 200, { ok: false, error: "The community track isn't wired in this deployment." });
    return;
  }
  const ids = parseCommunityAckIds(raw);
  if (!ids) {
    sendJson(res, 400, { error: "malformed claim body" });
    return;
  }
  await config.communityProgression.acknowledge(opaqueMemberId(session.email), ids);
  sendJson(res, 200, { ok: true });
}

/** Handle `/api/feedback*`. Returns true when the request was answered. */
export async function serveFeedbackApi(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<boolean> {
  if (path === "/api/feedback" && (req.method ?? "GET") === "GET") {
    await serveIndex(res, config, session);
    return true;
  }
  if (path === "/api/feedback") {
    await serveSubmit(req, res, config, session);
    return true;
  }
  if (path === "/api/feedback/followup") {
    await serveFollowup(req, res, config, session);
    return true;
  }
  if (path === "/api/feedback/claim") {
    await serveCommunityClaim(req, res, config, session);
    return true;
  }
  return false;
}
