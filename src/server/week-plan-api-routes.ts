import type { IncomingMessage, ServerResponse } from "node:http";
import { DAY_MS } from "../domain/time.js";
import type { Session } from "./auth/session.js";
import type { DashboardServerConfig } from "./dashboard-server-config.js";
import { parseJsonRecord, readJsonPost, sendJson } from "./page-shell.js";
import { WEEK_PICKS, type WeekLock, type WeekPick, type WeekPlan } from "./week-plan.js";

/**
 * THE WEEKLY PLANNING PAGE'S ENDPOINT (/app/week, plan #8677) — owner-only, both verbs:
 *
 *   GET  /api/week-plan → the newest proposal, this week's lock-in record if any, and whether a
 *                         lock-in can write here (`canLock`: the GitHub token is set).
 *   POST /api/week-plan → { week, picks: { "<issue>": "first"|"week"|"later" }, note, quietUntil }
 *                         applies the picks as label moves and posts the record (week-plan.ts).
 *
 * WHO: the server's owner check (`config.isOwnerEmail`, the env allowlist) on the signed-in
 * session, never anything in the request. A member gets 403, a visitor 401. With no auth configured
 * (offline/dev) the page reads but never locks: a write fails closed without an owner to check.
 * Same JSON posture as every settings write: application/json only, size-capped, a strict shape
 * gate, and only the plan's own issue numbers survive it.
 */

const WEEK_BODY_CAP_BYTES = 16_384;
const NOTE_MAX = 2_000;

type Gate = { ok: true } | { ok: false; status: number; error: string };

function ownerGate(config: DashboardServerConfig, session: Session | undefined): Gate {
  if (!config.auth) return { ok: true };
  if (!session) return { ok: false, status: 401, error: "Sign in first." };
  const isOwner = config.isOwnerEmail;
  if (!isOwner?.(session.email.toLowerCase()))
    return { ok: false, status: 403, error: "The weekly plan is the league owner's page." };
  return { ok: true };
}

/** The picks, keeping only the plan's issue numbers; undefined when a value is not a known pick. */
function parsePicks(raw: unknown, plan: WeekPlan): Record<string, WeekPick> | undefined {
  if (raw === undefined) return {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return undefined;
  const listed = new Set(plan.items.map((i) => String(i.number)));
  const picks: Record<string, WeekPick> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!listed.has(key)) continue;
    if (!WEEK_PICKS.includes(value as WeekPick)) return undefined;
    picks[key] = value as WeekPick;
  }
  return picks;
}

/** A calendar day inside the planned week or the one after it; null when absent. */
function parseQuietUntil(raw: unknown, plan: WeekPlan): string | null | undefined {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const at = Date.parse(`${raw}T00:00:00Z`);
  const inRange =
    Number.isFinite(at) &&
    at >= Date.parse(plan.startsAt) - DAY_MS &&
    at <= Date.parse(plan.endsAt) + 7 * DAY_MS;
  return inRange ? raw : undefined;
}

/** The strict shape gate: the plan's week, known picks on its own cards, a bounded note. */
export function parseWeekLock(raw: string, plan: WeekPlan): WeekLock | undefined {
  const body = parseJsonRecord(raw);
  if (!body || body.week !== plan.week) return undefined;
  const picks = parsePicks(body.picks, plan);
  const note = body.note ?? "";
  const quietUntil = parseQuietUntil(body.quietUntil, plan);
  if (!picks || typeof note !== "string" || note.length > NOTE_MAX || quietUntil === undefined)
    return undefined;
  return { week: plan.week, picks, note, quietUntil };
}

/** Handle `/api/week-plan`. Returns true when the request was answered. */
export async function serveWeekPlanApi(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<boolean> {
  if (path !== "/api/week-plan") return false;
  const gate = ownerGate(config, session);
  if (!gate.ok) {
    sendJson(res, gate.status, { error: gate.error });
    return true;
  }
  const service = config.weekPlan;
  const plan = service?.readPlan();
  if (!(service && plan)) {
    sendJson(res, 404, { error: "No week has been planned yet." });
    return true;
  }

  if ((req.method ?? "GET") === "GET") {
    const record = service.readRecord ? await service.readRecord(plan.week) : null;
    sendJson(res, 200, {
      plan,
      record: record ?? null,
      recordUnread: record === undefined,
      canLock: Boolean(service.lock),
    });
    return true;
  }

  // A write fails closed: with no auth configured there is no owner to check, so nothing locks.
  if (!config.auth) {
    sendJson(res, 403, { error: "Locking in needs sign-in, which this server doesn't have." });
    return true;
  }
  const raw = await readJsonPost(req, res, WEEK_BODY_CAP_BYTES);
  if (raw === undefined) return true;
  if (!service.lock) {
    sendJson(res, 503, { error: "Locking in isn't wired on this server (no GitHub token)." });
    return true;
  }
  const lock = parseWeekLock(raw, plan);
  if (!lock) {
    sendJson(res, 400, { error: "That plan didn't read right. Reload the page and try again." });
    return true;
  }
  const result = await service.lock(plan, lock);
  sendJson(res, result.ok ? 200 : 502, result);
  return true;
}
