/**
 * Boot-time access control for the dashboard server: the guest-list/allowlist, Mission Control's
 * switch store, the known-persona roster the switchboard is restricted to, the resolved
 * authenticator (or password fallback), and the owner-link lookup that maps a signed-in email to
 * the account(s) it owns. Pulled out of `serve-dashboard.ts` to keep that file's own complexity
 * budget (`scripts/arch-scan.mjs`'s sibling lint gate) — this is still just wiring, no state of
 * its own beyond the stores it constructs.
 */

import type { Participant } from "../participants/participant.js";
import { createDefaultPersonas } from "../personas/registry.js";
import { createAllowlistStore } from "../server/auth/allowlist-store.js";
import { resolveAuth } from "../server/auth/resolve-auth.js";
import { createAuthoredPlayStore } from "../server/authored-play-store.js";
import { createBookWaitStore } from "../server/book-wait-store.js";
import { createBotControlsStore } from "../server/bot-controls-store.js";
import { createCampaignQuestionsStore } from "../server/campaign-questions-store.js";
import { createCouncilRepliesStore } from "../server/council-replies-store.js";
import { createCouncilStore } from "../server/council-store.js";
import { createDiscoveryQueueStore } from "../server/discovery-queue-store.js";
import { createExitPlanStore } from "../server/exit-plan-store.js";
import { createFilingCommentsStore } from "../server/filing-comments-store.js";
import { createMemberCampaignStore } from "../server/member-campaign-store.js";
import { createMemberChainStore } from "../server/member-chain-store.js";
import { createMemberConvictionStore } from "../server/member-conviction-store.js";
import { createMemberFollowStore } from "../server/member-follow-store.js";
import {
  createOwnerLinkStore,
  ownerEmailFor,
  resolveOwnedParticipantIds,
} from "../server/owner-link-store.js";
import { createPlayMilestoneLedger } from "../server/play-milestone-ledger.js";
import { createPositionReactionsStore } from "../server/position-reactions-store.js";
import { createSavedPositionsStore } from "../server/saved-positions-store.js";
import { createSettingsChangeLog } from "../server/settings-change-log.js";
import { createSubscriptionStore } from "../server/subscription-store.js";
import { createTakenQuestStore } from "../server/taken-quest-store.js";
import { createTargetSplitStore } from "../server/target-split-store.js";

export interface AccessSetup {
  allowlist: ReturnType<typeof createAllowlistStore>;
  botControls: ReturnType<typeof createBotControlsStore>;
  settingsChanges: ReturnType<typeof createSettingsChangeLog>;
  council: ReturnType<typeof createCouncilStore>;
  councilReplies: ReturnType<typeof createCouncilRepliesStore>;
  filingComments: ReturnType<typeof createFilingCommentsStore>;
  subscriptions: ReturnType<typeof createSubscriptionStore>;
  savedPositions: ReturnType<typeof createSavedPositionsStore>;
  targetSplits: ReturnType<typeof createTargetSplitStore>;
  exitPlans: ReturnType<typeof createExitPlanStore>;
  takenQuests: ReturnType<typeof createTakenQuestStore>;
  bookWaits: ReturnType<typeof createBookWaitStore>;
  authoredPlays: ReturnType<typeof createAuthoredPlayStore>;
  memberCampaigns: ReturnType<typeof createMemberCampaignStore>;
  memberChains: ReturnType<typeof createMemberChainStore>;
  memberFollows: ReturnType<typeof createMemberFollowStore>;
  positionReactions: ReturnType<typeof createPositionReactionsStore>;
  discoveryQueue: ReturnType<typeof createDiscoveryQueueStore>;
  campaignQuestions: ReturnType<typeof createCampaignQuestionsStore>;
  memberConvictions: ReturnType<typeof createMemberConvictionStore>;
  playMilestones: ReturnType<typeof createPlayMilestoneLedger>;
  knownPersonaIds: Set<string>;
  auth: ReturnType<typeof resolveAuth>;
  password: string | undefined;
  ownerLinks: ReturnType<typeof createOwnerLinkStore>;
  resolveOwnerIds: (email: string) => string[];
  resolveOwnerId: (email: string) => string | undefined;
  /** The reverse: the email that owns a participant id (stamp first, else the claim link). */
  ownerEmailFor: (participantId: string) => string | undefined;
}

/**
 * Resolve the guest list, Mission Control store, authenticator, and owner-link lookup for one
 * boot. `liveRoster` is read lazily on every owner-lookup call (not cached here) so a
 * runtime-added or rotated account is covered the moment it lands, exactly like the caller's own
 * live merge.
 */
export function setupAccess(
  env: NodeJS.ProcessEnv,
  liveRoster: () => readonly Participant[],
): AccessSetup {
  // The guest list lives on the mounted volume, encrypted at rest, and is unioned with the env
  // allowlist inside resolveAuth. Built here so the /invite route and the authenticator read the
  // exact same store — two sources of truth for who may sign in is the bug worth designing out.
  const allowlist = createAllowlistStore(env, (m) => console.error(m));
  // Mission Control state, on the volume beside the other member data (SKYNET_CONTROLS_FILE →
  // /data/bot-controls.json in prod). Plain JSON — switches, not secrets.
  const botControls = createBotControlsStore(env, (m) => console.error(m));
  // Every change to a bot's own settings, who made it, before and after (#4535 slice 3b) — a
  // sibling of bot-controls.json, same posture.
  const settingsChanges = createSettingsChangeLog(env, (m) => console.error(m));
  // The Sunday Council's weekly thesis lines (issue #2224 shape 1) — a sibling file next to
  // bot-controls.json, no new env var, no fly.toml change (envelope-protected).
  const council = createCouncilStore(env, (m) => console.error(m));
  // Replies under each weekly Council line (#5097) — its sibling, same file posture, in-app only.
  const councilReplies = createCouncilRepliesStore(env, (m) => console.error(m));
  // Comments on another member's filing (issue #2224 shape 3) — the council's sibling, same file
  // posture; kept in the app so they never reach the GitHub thread a build reads.
  const filingComments = createFilingCommentsStore(env, (m) => console.error(m));
  // Playbook Store subscriptions (issue #885), on the volume beside the other member data
  // (SKYNET_SUBSCRIPTIONS_FILE → /data/playbook-subscriptions.json in prod). Plain JSON — an
  // account's own playbook picks and capital sub-allocations, not a secret.
  // Members' convictions (#5482 slice 6a) — a member's stated views, a sibling file too. The
  // subscriptions store reads the ones handed over, so a write never drops a pointer at one (6c).
  const memberConvictions = createMemberConvictionStore(env, (m) => console.error(m));
  const subscriptions = createSubscriptionStore(
    env,
    (m) => console.error(m),
    () => memberConvictions.pointers(),
  );
  // Saved positions (#3968) — a member's own typed-in, real-money-elsewhere positions, on the
  // volume beside the other member data (SKYNET_SAVED_POSITIONS_FILE → /data/saved-positions.json
  // in prod). Plain JSON — the same tier as a playbook subscription's capital allocation.
  const savedPositions = createSavedPositionsStore(env, (m) => console.error(m));
  // Target splits (#4607) — a member's wanted shares/options/cash split, a sibling of the
  // saved-positions file (no new env var). Three percents and a tolerance per member.
  const targetSplits = createTargetSplitStore(env, (m) => console.error(m));
  // Exit plans carried at purchase (#5709 slice 3) — a contract symbol and a timestamp per held
  // call, a sibling of the subscriptions file (no new env var).
  const exitPlans = createExitPlanStore(env, (m) => console.error(m));
  // Quests members took (#7028 slice 6) — a quest id, an order id and the rate it carried, a
  // sibling of the subscriptions file (no new env var).
  const takenQuests = createTakenQuestStore(env, (m) => console.error(m));
  // Waits on a book (#4608) — the day the question reopens and the member's reason, one per
  // account, a sibling of the subscriptions file (no new env var).
  const bookWaits = createBookWaitStore(env, (m) => console.error(m));
  // Authored plays (#5457) — a member's draft playbooks, a sibling of the subscriptions file on the
  // same volume (no new env var). Plain JSON: a name, a ticker, a thesis and some numbers.
  const authoredPlays = createAuthoredPlayStore(env, (m) => console.error(m));
  // Members' own campaigns (#6949 slice 3a) — private to their author, a sibling of the same file.
  const memberCampaigns = createMemberCampaignStore(env, (m) => console.error(m));
  // Members' own chains (#6959 slice 3b) — shadow only, a sibling of the same file.
  const memberChains = createMemberChainStore(env, (m) => console.error(m));
  // The bots a member follows on the Bots screen (#8254) — a pin, a sibling of the same file.
  const memberFollows = createMemberFollowStore(env, (m) => console.error(m));
  // Members' reactions on each other's positions (#7820) — counts only, a sibling of the same file.
  const positionReactions = createPositionReactionsStore(env, (m) => console.error(m));
  // Questions waiting for the research lane (#6952 slice 2b), another sibling file; appending starts nothing.
  const discoveryQueue = createDiscoveryQueueStore(env, (m) => console.error(m));
  const campaignQuestions = createCampaignQuestionsStore(env, (m) => console.error(m));
  // What happened to those plays (#5457 slice 5) — the Activity feed's playbook rows, beside them.
  const playMilestones = createPlayMilestoneLedger(env, (m) => console.error(m));
  const knownPersonaIds = new Set(createDefaultPersonas().map((p) => p.id));
  const auth = resolveAuth(env, undefined, allowlist);
  const password = env.SKYNET_DASHBOARD_PASSWORD;
  if (auth) {
    if (auth.allowlistEmpty) {
      console.warn(
        "⚠️  OAuth login is on but the allowlist is empty — nobody can sign in. Set SKYNET_ALLOWED_EMAILS.",
      );
    }
  } else if (!password) {
    console.warn(
      "⚠️  No auth configured and no SKYNET_DASHBOARD_PASSWORD set — the dashboard is OPEN to anyone who can reach it. Fine for localhost; configure OAuth or a password before exposing it publicly.",
    );
  }
  if (!env.SKYNET_STORE_SECRET) {
    console.warn(
      "⚠️  No SKYNET_STORE_SECRET set — self-service onboarding (/add) is DISABLED so credentials are never written unencrypted. Set it to enable onboarding.",
    );
  }

  // Owner links for accounts that carry no `ownerEmail` of their own — every env-declared roster
  // row without a stamp, and anything added before the connect form existed. Plain JSON on
  // the volume beside bot-controls.json: an id and an already-admitted email, no credentials.
  const ownerLinks = createOwnerLinkStore(env, (m) => console.error(m));
  // The owner link: session email -> the account(s) it owns. Never exposed on ParticipantSnapshot.
  // The precedence rule (stamps and links unioned, a stray link can't redirect an already-stamped
  // account) lives in `resolveOwnedParticipantIds` — see that function's doc for the 2026-08-27
  // fix (a member with both a stamped account and a separately linked one used to see only one).
  const resolveOwnerIds = (email: string): string[] =>
    resolveOwnedParticipantIds(liveRoster(), ownerLinks.load().links, email);
  const resolveOwnerId = (email: string): string | undefined => resolveOwnerIds(email)[0];
  const ownerEmailForId = (participantId: string): string | undefined =>
    ownerEmailFor(liveRoster(), ownerLinks.load().links, participantId);

  return {
    allowlist,
    botControls,
    settingsChanges,
    council,
    councilReplies,
    filingComments,
    subscriptions,
    savedPositions,
    targetSplits,
    exitPlans,
    takenQuests,
    bookWaits,
    authoredPlays,
    memberCampaigns,
    memberChains,
    memberFollows,
    positionReactions,
    discoveryQueue,
    campaignQuestions,
    memberConvictions,
    playMilestones,
    knownPersonaIds,
    auth,
    password,
    ownerLinks,
    resolveOwnerIds,
    resolveOwnerId,
    ownerEmailFor: ownerEmailForId,
  };
}
