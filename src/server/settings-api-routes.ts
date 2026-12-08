import type { IncomingMessage, ServerResponse } from "node:http";
import { resettableBreaker } from "../alerts/bot-watch.js";
import { ALLOWED_TIMEZONES } from "../participants/allowed-timezones.js";
import type { Session } from "./auth/session.js";
import { botSettingsView, serveBotSettings } from "./bot-settings-route.js";
import { requesterFor, resolveCurrentId, resolveOwnedIds } from "./dashboard-identity.js";
import type { DashboardServerConfig } from "./dashboard-server-config.js";
import { freshStanding, type ProcessHold, processHold } from "./ops-status-service.js";
import { boundedString, parseJsonRecord, readJsonPost, sendJson } from "./page-shell.js";
import { controlsChanges, recordControlsChange } from "./settings-change-log.js";

/**
 * THE SETTINGS API — the React shell's account settings, as three endpoints.
 *
 *   GET  /api/settings          → the accounts the SESSION owns (never anyone else's), each with
 *                                 its stored profile or the honest host-configured marker.
 *   POST /api/settings/profile  → accountAdmin.updateProfile, fed the SAME identity assembly the
 *                                 `/account` form route builds (requester resolution, session-name
 *                                 candidates, auth mode) — the browser supplies none of it.
 *   POST /api/settings/remove   → accountAdmin.removeAccount; the typed display-name confirmation
 *                                 is verified by the SERVICE, never trusted from the client.
 *   POST /api/settings/rotate   → rotateCredentials (8a): replace, never reveal.
 *   POST /api/settings/bot-control → the own-bot switch (9b): ownership-tier, see serveBotControl.
 *   POST /api/settings/breaker-reset → the owner re-arms a tripped breaker (#6954 slice 3b).
 *   POST /api/settings/bot-settings → the bot's hardcore build and forced-pick count, same tier
 *                                 (#4535 slice 3b, `bot-settings-route.ts`).
 *
 * Same posture as trade-api-routes.ts: bodies must be application/json (closes cookie-carried
 * cross-site form posts), strict shape gate (400, never coerce), size-capped (413), identity from
 * the session and nowhere else. Every refusal is the service's own sentence, rendered verbatim.
 */

const SETTINGS_BODY_CAP_BYTES = 4_096;

interface ProfileBody {
  readonly id: string;
  readonly displayName?: string;
  readonly timezone?: string;
}

interface RemoveBody {
  readonly id: string;
  readonly confirmName: string;
}

interface RotateBody {
  readonly id: string;
  readonly apiKey: string;
  readonly apiSecret: string;
}

/** Strict shape gate: exactly the fields a profile edit needs, everything else dropped. */
function parseProfileBody(raw: string): ProfileBody | undefined {
  const body = parseJsonRecord(raw);
  if (!body) return undefined;
  const id = boundedString(body.id, 100);
  if (!id) return undefined;
  const displayName = boundedString(body.displayName, 60);
  // "" clears the timezone (the service's own contract); anything else is a bounded string.
  const timezone =
    body.timezone === ""
      ? ""
      : body.timezone === undefined
        ? undefined
        : boundedString(body.timezone, 40);
  if (body.timezone !== undefined && timezone === undefined) return undefined;
  return {
    id,
    ...(displayName !== undefined ? { displayName } : {}),
    ...(timezone !== undefined ? { timezone } : {}),
  };
}

/** Keys are pasted, never displayed back: the shape gate bounds them and nothing here logs
 *  or echoes a secret — the service verifies against Alpaca before anything is stored. */
function parseRotateBody(raw: string): RotateBody | undefined {
  const body = parseJsonRecord(raw);
  if (!body) return undefined;
  const id = boundedString(body.id, 100);
  const apiKey = boundedString(body.apiKey, 200);
  const apiSecret = boundedString(body.apiSecret, 200);
  return id && apiKey && apiSecret ? { id, apiKey, apiSecret } : undefined;
}

function parseRemoveBody(raw: string): RemoveBody | undefined {
  const body = parseJsonRecord(raw);
  if (!body) return undefined;
  const id = boundedString(body.id, 100);
  const confirmName = boundedString(body.confirmName, 80);
  return id && confirmName ? { id, confirmName } : undefined;
}

async function serveSettingsIndex(
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<void> {
  const authConfigured = Boolean(config.auth);
  const adminWired = Boolean(config.accountAdmin);
  const ownedIds = authConfigured ? resolveOwnedIds(session, config) : [];
  const board = config.hub.getState().participants;
  const roster = config.rosterIds?.() ?? new Set<string>();
  // The own-bot switch state — present exactly when this is a bot the session
  // owns AND bot controls are wired; the fleet-wide hold is stated so a halted bot never reads
  // as trading (docs/BRAND.md: never let a flourish imply something false).
  const fleet = config.controls?.store.load();
  const breakers = await heldByBreaker(config, ownedIds);
  // Aged by the bridge's stale age (#9166): a bots process that stopped polling says nothing now.
  const standing = freshStanding(config.readBotsStanding?.(), config.now?.() ?? new Date());
  const accounts = ownedIds.map((id) => {
    const found = board.find((p) => p.id === id);
    const profile = config.accountAdmin?.profileFor(id);
    const kind = found?.kind ?? "human";
    // The house mode or readiness gate holding this bot to watching (#9018): only the bots process
    // knows either, so without this the menu read "Trading" over a bot that places nothing. With
    // nothing reported (no poll yet since a restart, a poll gone stale, or no bots wire) the row says so
    // instead of claiming the bot is clear (#9084), as the Bots screen does.
    const hold: ProcessHold | null =
      kind !== "bot"
        ? null
        : standing
          ? processHold(
              standing.processMode,
              standing.verdicts?.find((v) => v.id === id),
            )
          : { kind: "unreported" };
    return {
      id,
      name: found?.displayName ?? id,
      kind,
      hostConfigured: roster.has(id),
      profile: profile ?? null,
      ...(kind === "bot" && fleet ? { suspended: fleet.bots[id]?.suspended === true } : {}),
      // Present only while the bot's newest pass was halted by a breaker an owner can reset.
      ...(breakers.has(id)
        ? { breaker: breakers.get(id)?.name, rearming: breakers.get(id)?.rearming }
        : {}),
      ...(hold?.kind === "held" ? { watching: hold.words } : {}),
      ...(hold?.kind === "unreported" ? { standingUnreported: true } : {}),
      // The bot's own settings and their change log (#4535 slice 3b), same tier as the switch.
      ...(kind === "bot" && fleet ? { settings: botSettingsView(config, id, session?.email) } : {}),
    };
  });
  sendJson(res, 200, {
    authConfigured,
    adminWired,
    accounts,
    // Disclosed only when the session owns a bot the hold would actually halt — the fleet's
    // state stays owner-tier for everyone else (/api/controls answers them {owner:false}).
    fleetSuspended: accounts.some((a) => a.kind === "bot") && fleet?.allSuspended === true,
    timezones: ALLOWED_TIMEZONES,
  });
}

/** A breaker holding one bot's newest pass, in words, and whether an owner already pressed reset
 *  after that pass — the bots have been told, and the next pass is what proves it. */
interface BreakerHold {
  readonly name: string;
  readonly rearming: boolean;
}

/** The breaker holding each owned bot's newest pass — only those. A failed read leaves a bot out
 *  (the card then offers no reset) rather than failing the settings page. */
async function heldByBreaker(
  config: DashboardServerConfig,
  ownedIds: readonly string[],
): Promise<Map<string, BreakerHold>> {
  const held = new Map<string, BreakerHold>();
  const readDecisions = config.readDecisions;
  if (!readDecisions) return held;
  const resetAt = Date.parse(config.controls?.store.load().breakerResetAt ?? "");
  await Promise.all(
    ownedIds.map(async (id) => {
      try {
        const [newest] = await readDecisions(id, { limit: 1 });
        const name = resettableBreaker(newest?.halted);
        if (name && newest) held.set(id, { name, rearming: resetAt >= newest.at });
      } catch {
        /* the page still loads; the reset button just is not offered */
      }
    }),
  );
  return held;
}

/** POST /api/settings/breaker-reset — an owner re-arms the tripped breakers (#6954 slice 3b). The
 *  bots hear the stamp on their next ~30s poll. Ownership is the only gate (#928); it never touches
 *  the kill switch or a suspend, and it is a no-op unless this bot's newest pass was halted by a
 *  breaker, so a stray press cannot re-arm anything that is not held. */
async function serveBreakerReset(
  req: IncomingMessage,
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<void> {
  const raw = await readJsonPost(req, res, SETTINGS_BODY_CAP_BYTES);
  if (raw === undefined) return;
  const body = parseJsonRecord(raw);
  const id = body ? boundedString(body.id, 100) : undefined;
  if (!id) {
    sendJson(res, 400, { error: "malformed breaker-reset body" });
    return;
  }
  const ownedIds = config.auth ? resolveOwnedIds(session, config) : [];
  const isBot = config.hub.getState().participants.some((p) => p.id === id && p.kind === "bot");
  if (!(config.controls && isBot && ownedIds.includes(id))) {
    sendJson(res, 200, { ok: false, error: "You can only reset the breaker on your own bot." });
    return;
  }
  const hold = (await heldByBreaker(config, [id])).get(id);
  if (!hold) {
    sendJson(res, 200, { ok: false, error: "No breaker is holding this bot right now." });
    return;
  }
  if (hold.rearming) {
    sendJson(res, 200, {
      ok: false,
      error: "Already reset — the bots re-arm within about 30 seconds, and the next pass confirms.",
    });
    return;
  }
  const editor = session?.email ?? "unknown";
  const at = config.now?.() ?? new Date();
  const { store, changes } = config.controls;
  const before = store.stampBreakerReset(editor, at);
  recordControlsChange(
    changes,
    id,
    [
      {
        at: at.toISOString(),
        setting: "breakerReset",
        before: before.breakerResetAt ?? null,
        after: at.toISOString(),
        proposedBy: editor,
        approvedBy: editor,
      },
    ],
    () => store.restoreBreakerReset(before, editor, at),
  );
  sendJson(res, 200, { ok: true });
}

/** POST /api/settings/bot-control — flip the session's OWN bot. The rule is
 *  `/account/bot-control`'s exactly: the session must resolve to this bot — ownership, NOT the
 *  env-allowlist (that fleet-wide authority is Mission Control's, `/api/controls`). */
async function serveBotControl(
  req: IncomingMessage,
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<void> {
  const raw = await readJsonPost(req, res, SETTINGS_BODY_CAP_BYTES);
  if (raw === undefined) return;
  const body = parseJsonRecord(raw);
  const id = body ? boundedString(body.id, 100) : undefined;
  const action = body ? boundedString(body.action, 20) : undefined;
  if (!id || (action !== "suspend" && action !== "resume")) {
    sendJson(res, 400, { error: "malformed bot-control body" });
    return;
  }
  const ownedIds = config.auth ? resolveOwnedIds(session, config) : [];
  if (!(config.controls && ownedIds.includes(id))) {
    sendJson(res, 200, { ok: false, error: "You can only control your own bot." });
    return;
  }
  const suspended = action === "suspend";
  const editor = session?.email ?? "unknown";
  const at = config.now?.() ?? new Date();
  const prev = config.controls.store.load().bots[id] ?? {};
  config.controls.store.setBot(id, { suspended }, editor, at);
  const { store, changes } = config.controls;
  recordControlsChange(changes, id, controlsChanges(prev, { ...prev, suspended }, editor, at), () =>
    store.setBot(id, { suspended: prev.suspended === true }, editor, at),
  );
  sendJson(res, 200, { ok: true, suspended });
}

/** The rotate write, split out for the complexity gate — the /rotate route's exact requester
 *  assembly: the session's resolved id and email, both absent exactly when OAuth isn't
 *  configured. The browser supplies neither, and no secret is ever logged or echoed. */
async function serveRotate(
  req: IncomingMessage,
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<void> {
  const raw = await readJsonPost(req, res, SETTINGS_BODY_CAP_BYTES);
  if (raw === undefined) return;
  if (!config.rotateCredentials) {
    sendJson(res, 200, { ok: false, error: "Credential rotation isn't wired in this deployment." });
    return;
  }
  const body = parseRotateBody(raw);
  if (!body) {
    sendJson(res, 400, { error: "malformed rotate body" });
    return;
  }
  const requesterId = config.auth ? resolveCurrentId(session, config.resolveOwnerId) : undefined;
  sendJson(
    res,
    200,
    await config.rotateCredentials({
      ...body,
      ...(requesterId !== undefined ? { requesterId } : {}),
      ...(config.auth && session ? { requesterEmail: session.email } : {}),
    }),
  );
}

/** Handle `/api/settings*`. Returns true when the request was answered. */
export async function serveSettingsApi(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<boolean> {
  if (path === "/api/settings") {
    await serveSettingsIndex(res, config, session);
    return true;
  }
  if (path === "/api/settings/rotate") {
    await serveRotate(req, res, config, session);
    return true;
  }
  if (path === "/api/settings/bot-control") {
    await serveBotControl(req, res, config, session);
    return true;
  }
  if (path === "/api/settings/breaker-reset") {
    await serveBreakerReset(req, res, config, session);
    return true;
  }
  if (path === "/api/settings/bot-settings") {
    await serveBotSettings(req, res, config, session);
    return true;
  }
  if (path !== "/api/settings/profile" && path !== "/api/settings/remove") return false;

  const raw = await readJsonPost(req, res, SETTINGS_BODY_CAP_BYTES);
  if (raw === undefined) return true;
  if (!config.accountAdmin) {
    sendJson(res, 200, { ok: false, error: "Account management isn't wired in this deployment." });
    return true;
  }
  const authConfigured = Boolean(config.auth);
  const ownedIds = authConfigured ? resolveOwnedIds(session, config) : [];

  if (path === "/api/settings/profile") {
    const body = parseProfileBody(raw);
    if (!body) {
      sendJson(res, 400, { error: "malformed profile body" });
      return true;
    }
    const requesterId = requesterFor(body.id, ownedIds, config.hub.getState().participants);
    sendJson(
      res,
      200,
      await config.accountAdmin.updateProfile({
        ...body,
        ...(requesterId !== undefined ? { requesterId } : {}),
        ...(session ? { requesterEmail: session.email } : {}),
        authConfigured,
      }),
    );
    return true;
  }

  const body = parseRemoveBody(raw);
  if (!body) {
    sendJson(res, 400, { error: "malformed remove body" });
    return true;
  }
  const requesterId = requesterFor(body.id, ownedIds, config.hub.getState().participants);
  sendJson(
    res,
    200,
    await config.accountAdmin.removeAccount({
      ...body,
      ...(requesterId !== undefined ? { requesterId } : {}),
      ...(session ? { requesterEmail: session.email } : {}),
      authConfigured,
    }),
  );
  return true;
}
