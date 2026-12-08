import type { IncomingMessage, ServerResponse } from "node:http";
import {
  isReactionKind,
  isReactionSymbol,
  MAX_REACTION_ACCOUNT,
} from "../domain/position-reactions.js";
import type { Session } from "./auth/session.js";
import { resolveOwnedIds } from "./dashboard-identity.js";
import type { DashboardServerConfig } from "./dashboard-server-config.js";
import { opaqueMemberId } from "./feedback-issue.js";
import { boundedString, parseJsonRecord, readJsonPost, sendJson } from "./page-shell.js";

/**
 * REACTIONS ON POSITIONS (#7820 slice A) — a member's one tap on another member's position.
 *
 *   GET  /api/position-reactions?account=<id>
 *        → { reactions: { [symbol]: { counts: { nice?, smart?, why?, watching? }, mine? } } }
 *   POST /api/position-reactions { account, symbol, kind }   kind: a reaction, or null to take it back
 *        → { ok: true } | { ok: false, error } | 400 when the account or the reaction isn't one
 *
 * Members only, both ways: reactions are league data, served inside the invite gate and never past
 * it, so with no session the route doesn't exist (`false`), the member APIs' invariant. The viewer
 * sees counts and their own pick, never who reacted (`src/domain/position-reactions.ts`).
 */

const REACTION_BODY_CAP_BYTES = 512;
const PATH = "/api/position-reactions";

/** The accounts a reaction may name: the league's own, never an id a request makes up. */
function isAccount(config: DashboardServerConfig, id: string): boolean {
  return config.hub.getState().participants.some((p) => p.id === id);
}

/** The symbols the account holds now, from the desk's last broker read; undefined when that read
 *  failed, so the store keeps counting every reaction rather than dropping any on a hiccup (#9062). */
function heldSymbols(config: DashboardServerConfig, id: string): ReadonlySet<string> | undefined {
  const desk = config.hub.getState().participants.find((p) => p.id === id);
  if (!desk || desk.error !== undefined) return undefined;
  return new Set(desk.positions.map((p) => p.symbol));
}

/** Handle `/api/position-reactions`. Returns true when answered, false when the route doesn't apply. */
export async function servePositionReactionsApi(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<boolean> {
  if (path !== PATH || !session) return false;
  const member = opaqueMemberId(session.email);
  const store = config.positionReactions;
  if ((req.method ?? "GET") === "GET") {
    res.setHeader("cache-control", "no-store");
    const params = new URL(req.url ?? "/", "http://localhost").searchParams;
    const account = boundedString(params.get("account"), MAX_REACTION_ACCOUNT);
    if (!(account && isAccount(config, account))) {
      sendJson(res, 400, { error: "not a league account" });
      return true;
    }
    sendJson(res, 200, { reactions: store ? store.tallies(account, member) : {} });
    return true;
  }
  const raw = await readJsonPost(req, res, REACTION_BODY_CAP_BYTES);
  if (raw === undefined) return true;
  const body = parseJsonRecord(raw);
  const account = boundedString(body?.account, MAX_REACTION_ACCOUNT);
  const symbol = body?.symbol;
  const kind = body?.kind;
  if (!(account && isAccount(config, account) && isReactionSymbol(symbol))) {
    sendJson(res, 400, { error: "not a league position" });
    return true;
  }
  // Your own position shows counts only: reacting to your own trade says nothing to anyone, and the
  // client's rule is held here too, so a direct POST can't pad your own tally (red-team, #7820).
  if (resolveOwnedIds(session, config).includes(account)) {
    sendJson(res, 400, { error: "you can't react to your own position" });
    return true;
  }
  if (!(kind === null || isReactionKind(kind))) {
    sendJson(res, 400, { error: "not a reaction" });
    return true;
  }
  if (!store) {
    sendJson(res, 200, { ok: false, error: "Reactions aren't wired in this deployment." });
    return true;
  }
  const done = store.react(
    account,
    symbol,
    member,
    kind ?? undefined,
    heldSymbols(config, account),
  );
  sendJson(res, 200, done.ok ? { ok: true } : { ok: false, error: done.reason });
  return true;
}
