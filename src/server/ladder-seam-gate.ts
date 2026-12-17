import { type LadderAsk, type LadderView, ladderRefusalFor } from "../domain/ladder-gate.js";
import type { SubmitDraftOrder } from "./draft-trade-service.js";
import type { SubmitOptionTrade } from "./option-trade-service.js";
import type { SubmitDeskTrade } from "./trade-service.js";

/**
 * THE LADDER AT THE EXECUTION SEAMS — wraps the three seams that actually reach the broker
 * (shares, options, multi-leg; bound in the protected `account-identity-gate.ts`) so each one asks
 * the ladder (`domain/ladder-gate.ts`) before it sends. The routes already ask before review; this
 * is the second, load-bearing ask: whatever calls a seam meets the same refusal, so neither the UI
 * nor a route is ever the only enforcement. Wired once at the boot (`serve-dashboard.ts`), and
 * `tests/arch/ladder-seam-wiring.spec.ts` fails the build if a seam is handed out unwrapped.
 *
 * Order of checks: an exit passes untouched (never gated, never even reads the ladder); another
 * account's order is left to the seam's own identity check ("You can only trade your own
 * account.") — reading that account's ladder would only leak it; then the account's own ladder.
 * A ladder read that fails refuses — fail closed, because the seam is the last stop before the
 * broker and an unread ladder is not an open one.
 */

export interface DeskSeams {
  readonly submit: SubmitDeskTrade;
  readonly submitOption: SubmitOptionTrade;
  readonly submitDraft: SubmitDraftOrder;
}

export interface LadderSeamDeps {
  /** The account's ladder — `ProgressionService.view`, which resolves the owner's message-gate key
   *  from the account id itself (`dashboard-companion.ts`'s `logKeyFor`). */
  readonly view: (participantId: string) => Promise<LadderView>;
  readonly now?: () => Date;
}

/** Said when the ladder can't be read — the order is refused rather than sent unchecked. */
export const LADDER_UNREAD_REFUSAL =
  "Couldn't read your trading ladder just now, so this order couldn't be checked. Nothing was sent.";

async function refusalFor(
  participantId: string,
  requesterId: string | undefined,
  ask: LadderAsk,
  deps: LadderSeamDeps,
): Promise<string | undefined> {
  if (ask.kind === "exit") return undefined;
  if (!requesterId || requesterId !== participantId) return undefined;
  try {
    return ladderRefusalFor(ask, await deps.view(participantId), deps.now?.() ?? new Date());
  } catch {
    return LADDER_UNREAD_REFUSAL;
  }
}

const refused = (reason: string) => ({ ok: false as const, refusals: [reason] });

/** The desk's three seams, each gated by the account's ladder before it can reach the broker. */
export function gateDeskSeams(desk: DeskSeams, deps: LadderSeamDeps): DeskSeams {
  return {
    async submit(request, requesterId) {
      const ask: LadderAsk = { kind: "shares", action: request.action };
      const reason = await refusalFor(request.participantId, requesterId, ask, deps);
      return reason ? refused(reason) : desk.submit(request, requesterId);
    },
    async submitOption(request, requesterId) {
      const ask: LadderAsk =
        request.kind === "open"
          ? { kind: "option-open", code: request.code, expiration: request.expiration }
          : { kind: "exit" };
      const reason = await refusalFor(request.participantId, requesterId, ask, deps);
      return reason ? refused(reason) : desk.submitOption(request, requesterId);
    },
    async submitDraft(request, requesterId) {
      const expirations = request.draft.legs.map((leg) => leg.expiration);
      const ask: LadderAsk = { kind: "multi-leg", expirations };
      const reason = await refusalFor(request.participantId, requesterId, ask, deps);
      return reason ? refused(reason) : desk.submitDraft(request, requesterId);
    },
  };
}
