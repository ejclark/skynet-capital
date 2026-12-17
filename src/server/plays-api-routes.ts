import type { IncomingMessage, ServerResponse } from "node:http";
import { LADDER_GATE_NOTE, ladderLockedReason, ladderNeighbor } from "../domain/progression.js";
import { TRADE_TYPES } from "../domain/trade-types.js";
import type { Session } from "./auth/session.js";
import { resolveCurrentId } from "./dashboard-identity.js";
import type { DashboardServerConfig } from "./dashboard-server-config.js";
import { opaqueMemberId } from "./feedback-issue.js";
import { parseJsonRecord, readJsonPost, requireGet, sendJson } from "./page-shell.js";
import { type ParticipantProgression, playLocked } from "./progression-service.js";
import { exitAtEntryFor } from "./trade-api-routes.js";

/**
 * THE TICKET'S CATALOG AND LADDER — what the shell's trade page needs to know
 * before any order is drafted:
 *
 *   GET  /api/trade/plays  → the six trade types (`trade-types.ts`, verbatim: real broker term,
 *                            tldr, gloss) plus the VIEWER'S ladder — wheels on/off, each play's
 *                            locked state, and for a locked rung the one that opens it
 *                            (`ladderNeighbor`), so the locked panel can name the path.
 *   POST /api/trade/wheels → the training-wheels preference, the legacy `/trade` toggle's JSON
 *                            twin. Writes the SESSION'S own record only — the body carries a
 *                            boolean and names nobody. Refuses a flip to `false` while any rung
 *                            is still unearned (#1671 decision 1: no self-serve early exit) —
 *                            turning wheels on is always allowed.
 *
 * Locked/wheels resolution is exactly the legacy ticket's (`viewerProgression` + `playLocked`):
 * no progression service, or no linked desk, behaves as wheels-off — nothing restricted.
 */

const WHEELS_BODY_CAP_BYTES = 1_024;

async function servePlays(
  res: ServerResponse,
  config: DashboardServerConfig,
  requesterId: string | undefined,
  requesterOpaqueId: string | undefined,
  exitAtEntry: boolean,
): Promise<void> {
  const progression =
    requesterId && config.progression
      ? await config.progression.view(requesterId, requesterOpaqueId)
      : undefined;
  // The feedback gate (#1119): while it holds, every unearned rung is locked for ONE reason, so
  // the per-rung "opens after the rung below" is withheld — it would name the wrong remedy.
  const gate = progression?.ladderGate;
  sendJson(res, 200, {
    linked: requesterId !== undefined,
    wheels: progression?.wheels ?? false,
    ...(gate ? { gate: { reason: gate, note: LADDER_GATE_NOTE } } : {}),
    ...(progression?.nextUp ? { nextUp: progression.nextUp } : {}),
    // The exit-at-entry setting (#8249), as the trade API will judge this session: the stock form
    // offers Stop-Limit and "Add an exit" only when this says so. Present only when admitted, so a
    // session the setting doesn't reach reads the same answer as before it existed.
    ...(exitAtEntry ? { exitAtEntry: true } : {}),
    plays: TRADE_TYPES.map((t) => {
      const locked = playLocked(t.code, progression);
      const prev = locked && !gate ? ladderNeighbor(t.code, -1) : undefined;
      return {
        code: t.code,
        id: t.id,
        name: t.name,
        tldr: t.tldr,
        kind: t.kind,
        side: t.side,
        ...(t.optionType ? { optionType: t.optionType } : {}),
        gloss: t.gloss,
        locked,
        // Earned = a real fill proved it (`progression.ts`'s doctrine) — the milestone rail's ✓
        // (#1461). No progression (no service, no linked desk) earns nothing, honestly.
        earned: progression?.earnedByCode?.has(t.code) ?? false,
        ...(prev ? { opensAfter: { code: prev.code, name: prev.name } } : {}),
        // The exact reason the server refuses this rung with (#469) — the ticket shows the same
        // sentence it would get back on submit, so the path out is always named. A sell (102) is
        // an exit the message gate never holds (`trade-api-routes.ts`), so its reason is the rung's.
        ...(locked
          ? { lockedReason: ladderLockedReason(t.code, Boolean(gate) && t.code !== "102") }
          : {}),
      };
    }),
  });
}

/**
 * Why a flip to wheels-OFF is refused, or undefined when nothing is left for the wheels to guard.
 * The test is "every rung earned", read off the earned set itself — never "no `nextUp`", which is
 * also absent while the onboarding gate holds (nothing is next until the member says hello). That
 * reading let a gated member switch the whole ladder off with one POST (the 2026-12 bypass).
 * Wheels already off has nothing to protect, so the no-op flip stays allowed.
 */
function earlyExitRefusal(
  progression: Pick<ParticipantProgression, "wheels" | "ladderGate" | "nextUp" | "earnedByCode">,
): string | undefined {
  if (!progression.wheels) return undefined;
  const unearned = TRADE_TYPES.find((t) => !progression.earnedByCode.has(t.code));
  if (!unearned) return undefined;
  if (progression.ladderGate) {
    return `Training wheels come off on their own once every rung is filled. ${LADDER_GATE_NOTE} No self-serve early exit.`;
  }
  const next = TRADE_TYPES.find((t) => t.code === progression.nextUp) ?? unearned;
  return `Training wheels come off on their own — fill ${next.code} (${next.name}) and they open. No self-serve early exit.`;
}

async function serveWheels(
  req: IncomingMessage,
  res: ServerResponse,
  config: DashboardServerConfig,
  requesterId: string | undefined,
): Promise<void> {
  const raw = await readJsonPost(req, res, WHEELS_BODY_CAP_BYTES);
  if (raw === undefined) return;
  const body = parseJsonRecord(raw);
  if (!body || typeof body.wheels !== "boolean") {
    sendJson(res, 400, { error: "malformed wheels body" });
    return;
  }
  if (!config.progression) {
    sendJson(res, 200, { ok: false, error: "The journey isn't wired in this deployment." });
    return;
  }
  if (!requesterId) {
    sendJson(res, 200, {
      ok: false,
      error: "This session isn't linked to a desk yet — the training wheels ride your own account.",
    });
    return;
  }
  // #1671 decision 1 (B): the locked panel's self-serve "turn the wheels off" button is gone —
  // this is now the only remaining door, and it refuses the same way. Wheels come off on their
  // own once the ladder is fully earned, or by the seeding rule for an account with fill history
  // (`progression-service.ts`, unaffected — it never calls this endpoint). Turning wheels ON is
  // always allowed; it only ever adds a restriction.
  if (body.wheels === false) {
    const progression = await config.progression.view(requesterId, undefined);
    const refusal = earlyExitRefusal(progression);
    if (refusal) {
      sendJson(res, 200, { ok: false, error: refusal });
      return;
    }
  }
  await config.progression.setWheels(requesterId, body.wheels);
  sendJson(res, 200, { ok: true, wheels: body.wheels });
}

/** Handle `/api/trade/plays` and `/api/trade/wheels`. Returns true when answered. */
export async function servePlaysApi(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<boolean> {
  if (path !== "/api/trade/plays" && path !== "/api/trade/wheels") return false;
  // The session's own journey — the same resolution every trade surface uses.
  const requesterId = config.auth ? resolveCurrentId(session, config.resolveOwnerId) : undefined;
  if (path === "/api/trade/plays") {
    const requesterOpaqueId = session ? opaqueMemberId(session.email) : undefined;
    if (requireGet(req, res))
      await servePlays(
        res,
        config,
        requesterId,
        requesterOpaqueId,
        exitAtEntryFor(config, session),
      );
    return true;
  }
  await serveWheels(req, res, config, requesterId);
  return true;
}
