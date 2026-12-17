import type { AlpacaOptionsClient } from "../alpaca/alpaca-options-client.js";
import type { AlpacaTradingClient } from "../alpaca/alpaca-trading-client.js";
import type { ShadowReport } from "../autonomous/authored-shadow-wire.js";
import type { CondScoutSnapshot } from "../autonomous/cond-scout-wire.js";
import type { DecisionFunnel, RetrospectiveRecord } from "../autonomous/decision-db.js";
import type { VerdictRunStart } from "../autonomous/decision-db-verdict-run.js";
import type { CheckWeekRows } from "../autonomous/decision-db-week.js";
import type { DecisionRecord } from "../autonomous/decision-record.js";
import type { HouseRosterReport } from "../autonomous/house-roster-wire.js";
import type { PlaybookFunnelView } from "../autonomous/playbook-funnel.js";
import type { SignalWindows } from "../autonomous/signal-windows.js";
import type { CompanionTurn } from "../companion/companion-chat.js";
import type { GameMasterPilot } from "../companion/game-master-flag.js";
import type { Lesson } from "../domain/campaign-lessons.js";
import type { OrderIntent, PlaybookVerdict } from "../domain/types.js";
import type { AlpacaNewsClient } from "../news/alpaca-news-client.js";
import type { ActivityEventBus } from "../observatory/activity-event.js";
import type { TradeActivityRecord } from "../observatory/activity-store.js";
import type { CapitalFlowReader } from "../observatory/capital-flow-ledger.js";
import type { CeremonyChannel } from "../observatory/ceremony-channel.js";
import type { OrderOriginIndex } from "../observatory/order-origin.js";
import type { ParticipantSnapshot } from "../observatory/participant-snapshot.js";
import type { HeldLedger } from "../observatory/trade-ledger-cache.js";
import type { AlertDeliveryPort, AlertDeliveryStorePort } from "../ports/alert-delivery.js";
import type { AlertDismissalsPort } from "../ports/alert-dismissals.js";
import type { WatchlistPort } from "../ports/watchlist.js";
import type { IvHistoryPort } from "../research/iv-record.js";
import type { SpotCheckPort } from "../research/spot-checks.js";
import type { ExitAtEntry } from "../trading/exit-at-entry-flag.js";
import type { AccountAdmin } from "./account-forms.js";
import type { AlpacaConnect } from "./alpaca-connect-routes.js";
import type { Authenticator } from "./auth/authenticator.js";
import type { AuthoredPlayStore } from "./authored-play-store.js";
import type { BookHealthHistoryPort } from "./book-health-history-store.js";
import type { BookWaitStore } from "./book-wait-store.js";
import type { CampaignQuestionsStore } from "./campaign-questions-store.js";
import type { ClaimDeps } from "./claim-form.js";
import type { CommunityProgressionService } from "./community-progression-service.js";
import type { CompanionMessageLogEntry } from "./companion-message-log.js";
import type { CompanionScreenshotStore } from "./companion-screenshots-store.js";
import type { ControlsDeps } from "./controls-form.js";
import type { CouncilDeps } from "./council-form.js";
import type { CouncilRepliesDeps } from "./council-replies-form.js";
import type { DiscoveryQueueStore } from "./discovery-queue-store.js";
import type { SubmitDraftOrder } from "./draft-trade-service.js";
import type { ExitPlanStore } from "./exit-plan-store.js";
import type { FeedbackRouteDeps } from "./feedback-routes.js";
import type { FilingCommentsDeps } from "./filing-comments-form.js";
import type { FixAnnouncementStore } from "./fix-announcement-store.js";
import type { GithubTokenDeps } from "./github-token.js";
import type { InviteDeps } from "./invite-form.js";
import type { JournalStore } from "./journal-store.js";
import type { ReadMarketClock } from "./market-clock.js";
import type { MemberCampaignStore } from "./member-campaign-store.js";
import type { MemberChainStore } from "./member-chain-store.js";
import type { MemberConvictionStore } from "./member-conviction-store.js";
import type { MemberFollowStore } from "./member-follow-store.js";
import type { MemberVisitStore } from "./member-visits.js";
import type { ObservatoryHub } from "./observatory-hub.js";
import type { OpsStatusDeps } from "./ops-status-routes.js";
import type { BotsStandingRead } from "./ops-status-service.js";
import type { SubmitOptionTrade } from "./option-trade-service.js";
import type { OrderAuditRecord } from "./order-audit-log.js";
import type { ReadOwnerQueue } from "./owner-queue.js";
import type {
  AddParticipantInput,
  AddResult,
  RotateCredentialsInput,
  RotateResult,
} from "./participant-service.js";
import type { PartySeats } from "./party-seats.js";
import type { PlayMilestoneLedger } from "./play-milestone-ledger.js";
import type { PositionReactionsStore } from "./position-reactions-store.js";
import type { PracticeData } from "./practice-puzzle.js";
import type { ProgressionService } from "./progression-service.js";
import type { QuoteStreamPort } from "./quote-stream-hub.js";
import type { SavedPositionsStore } from "./saved-positions-store.js";
import type { SubscriptionStore } from "./subscription-store.js";
import type { TakenQuestStore } from "./taken-quest-store.js";
import type { TargetSplitStore } from "./target-split-store.js";
import type { SubmitDeskTrade } from "./trade-service.js";
import type { WeekPlanService } from "./week-plan.js";
import type { WireRouteDeps } from "./wire-routes.js";

/**
 * `FeedbackRouteDeps` and `WireRouteDeps` (each surface's own dependency list) are inherited
 * rather than repeated here — this config object IS what `serveFeedbackRoute`/`serveWireRoute`
 * receive as their deps, so duplicating those fields would drift the definitions apart with no
 * way to catch it.
 */
export interface DashboardServerConfig extends FeedbackRouteDeps, WireRouteDeps {
  readonly hub: ObservatoryHub;
  /** Where an operational line lands — the shell's error beacon today (#4618). The composition
   *  root passes stdout; omitted (specs), lines go to `process.emitWarning`. */
  readonly logLine?: (line: string) => void;
  /**
   * Derived ceremony transitions (`ceremony-channel.ts`). When wired, each one rides the board's
   * seq-numbered patch stream as a fire-once cue, so a celebration can never be delivered twice —
   * not on a reconnect, not on a replay. Omit (offline/tests) and the board simply carries no cues.
   */
  readonly ceremonies?: CeremonyChannel;
  /**
   * The capital-flow ledger (#4563): a recorded paper-balance top-up or reset marks its standings
   * row and its equity curve, and a new one asks open boards to re-read. Omit (tests) and no row
   * or curve carries a mark.
   */
  readonly capitalFlows?: CapitalFlowReader;
  /**
   * Who sits at the party's table (#8253): a member's first filled paper order, read from our own
   * journal. Omit (tests, offline) and nobody is seated — the table shows open seats only.
   */
  readonly partySeats?: PartySeats;
  /**
   * Legacy shared-password gate. Used only when `auth` is not configured (localhost/offline).
   * When set, every request must carry ?key=<password>.
   */
  readonly password?: string;
  /**
   * Per-user OAuth login. When present it supersedes `password`: unauthenticated requests are
   * redirected to `/login`, and identity comes from a signed session cookie (no ?key= in URLs).
   */
  readonly auth?: Authenticator;
  /**
   * The origin members reach the server at (`SKYNET_PUBLIC_URL`), used for OAuth's redirect
   * address. Omit to derive it from each request's own proto and host.
   */
  readonly publicUrl?: string;
  /**
   * Self-service onboarding handler. When provided, `GET /add` serves a form and `POST /add`
   * registers a new account. Omit to disable the feature (e.g. offline mode).
   */
  readonly addParticipant?: (input: AddParticipantInput) => Promise<AddResult>;
  /**
   * Connect with Alpaca (#8250): the OAuth account link the Onboarding chapter offers in place of
   * a key paste. Present only when the app's secrets are set and its authorize URL asks for a
   * paper account (`alpaca-connect-wiring.ts`); omit and the chapter keeps the key-paste guide.
   */
  readonly alpacaConnect?: AlpacaConnect;
  /** The newcomer puzzle's bars, on a house data login (#8250, `practice-puzzle.ts`). Omit and
   *  the puzzle answers an honest note instead. */
  readonly practiceData?: PracticeData;
  /**
   * Self-service credential rotation. When provided, `GET /rotate` serves a compact form and
   * `POST /rotate` swaps an EXISTING account's key/secret in place — the sanctioned path for
   * "I regenerated my Alpaca key," so it never has to be pasted into the wrong slot elsewhere.
   * Omit to disable (e.g. offline mode).
   */
  readonly rotateCredentials?: (input: RotateCredentialsInput) => Promise<RotateResult>;
  /**
   * Day-2 account management (`/account`): profile edits and removal. Omit to disable
   * (offline mode, or no store secret). Authorization rules live in account-service.ts.
   */
  readonly accountAdmin?: AccountAdmin;
  /**
   * `GET/POST /invite` — the owner's guest list. Omit to disable (offline mode, or no auth).
   * Owners are the env-configured identities; everyone they invite lands in the volume-backed
   * allowlist store and may sign in but not invite (see `invite-form.ts`).
   */
  readonly invite?: InviteDeps;
  /**
   * `GET/POST /claim` — the owner's account-link table: attach an account that is already on the
   * board, but carries no owner, to a member's sign-in. Omit to disable (offline mode, or no
   * auth). Owner-gated inside the handler itself, exactly like `/invite`.
   */
  readonly claim?: ClaimDeps;
  /**
   * `GET/POST /api/admin/github-token` — the owner rotates the app's GitHub token (the one
   * Moneypenny files with) from Settings instead of a host secret. Omit to disable (offline mode,
   * or no auth). Owner-gated inside the handler; the token is never returned.
   */
  readonly githubToken?: GithubTokenDeps;
  /**
   * `GET/POST /u/:id?tab=settings` — Mission Control, the owner's switchboard for the autonomous
   * fleet, served as an account's Settings tab. Omit to disable (offline mode, or no auth).
   * Owner-gated inside the handler itself. The old `/controls` URL redirects here.
   */
  readonly controls?: ControlsDeps;
  /**
   * `GET /ops-status` — the owner's read-only bots/deploy health panel. Omit to disable (offline
   * mode, or no auth) — no separate URL then exists, same as `/invite`/`/claim`. Owner-gated
   * inside the handler itself, exactly like every other owner-only page.
   */
  readonly opsStatus?: OpsStatusDeps;
  /** Re-reads this account from the broker before its desk renders, so the screen shows what Alpaca
   *  holds rather than only what the fill stream delivered. Rate-limited and failure-swallowing
   *  in `createBrokerSync`; omit (offline/tests) and the desk renders live memory as before. */
  readonly refreshParticipant?: (participantId: string) => Promise<void>;
  /**
   * Reads a bot's autonomous decision audit trail for the individual view's decisions panel
   * (Phase 2.1). Omit to show the honest "not recorded yet" seam. Keyed by participant id, which for
   * a bot equals its persona id.
   */
  readonly readDecisions?: (
    participantId: string,
    page?: { readonly before?: number; readonly limit?: number },
  ) => Promise<readonly DecisionRecord[]>;
  /** The book-health history (#5493 slice 5): when wired, the owner's findings carry how long they
   *  have stood and whether they are easing or worsening. Omit and a finding says nothing of its age. */
  readonly healthHistory?: BookHealthHistoryPort;
  /** One bot's week of checks, grouped answers and placed trades (#5073 slice 2,
   *  `decision-db-week.ts`) — the Playbooks strip and lanes. Omit, or return undefined, to leave
   *  the heartbeat's `week` off: no strip is better than one drawing gaps nobody recorded. */
  readonly readCheckWeek?: (participantId: string) => CheckWeekRows | undefined;
  /** When the run of a playbook's verdict holding at the pass `startAt` began (#4953,
   *  `decision-db-verdict-run.ts`) — the Playbooks cards' exact "since". Omit and "since" reaches
   *  only as far back as the passes `readDecisions` returned, said as "at least since". */
  readonly readVerdictRunStart?: (
    participantId: string,
    startAt: number,
    verdict: PlaybookVerdict,
  ) => VerdictRunStart | undefined;
  /** Each house playbook's funnel over the last ten sessions (#4450 slice 5a, `playbook-funnel.ts`)
   *  — R&D → Playbooks' house metrics. Omit and the performance read carries `funnel: null`, so a
   *  card says nothing rather than ten sessions of zeros nobody recorded. */
  readonly readPlaybookFunnel?: () => PlaybookFunnelView;
  /**
   * The exact broker-order-id join into the decision store (PR 6, issue #2287) — an indexed,
   * synchronous lookup (unlike `readDecisions`'s per-persona list), so the wire route can attach
   * "why did that trade fire" to a row without knowing which persona (or which persona's BROKER —
   * beta-scout submits on another persona's account) produced it. Omit to leave wire rows with no
   * reasoning attached — never a fabricated one.
   */
  readonly findByOrderId?: (
    orderId: string,
  ) => { readonly record: DecisionRecord; readonly intent: OrderIntent } | undefined;
  /** The playbook that placed a bot's order, off the same join but remembered for the process
   *  (`rememberPlaybooks`, #8397): Activity's chip list asks about every order in the ledger on
   *  every member's read. Omit and the desk routes ask `findByOrderId` afresh on each request. */
  readonly playbookOfOrder?: (orderId: string) => string | undefined;
  /** Which other personas trade on an account — the order-id join kept per account, advanced by
   *  only the ledger lines appended since and asked again only when the decision store gains a row
   *  it can match (`account-personas-fold.ts`, #4619). Omit and the Decisions tab shows the
   *  account's own decisions alone. */
  readonly readAccountPersonas?: (accountId: string) => Promise<readonly string[]>;
  /**
   * The decision funnel (measure #2, PR 7b, issue #2287) for the `/decisions` panel: cycles → raw
   * → survived guards → placed → filled → closed, plus refusals by reason — the operations read on
   * whether the bot is even firing. Omit to leave the panel with no funnel section, same dark-when-
   * unset posture as `findByOrderId`.
   */
  readonly funnelFor?: (participantId: string) => DecisionFunnel;
  /**
   * Every closed position the retrospective writer has recorded (measure #5, PR 7c, issue #2287)
   * — feeds the expectancy-with-a-CI computation on the `/decisions` panel. Omit to leave that
   * section absent, same dark-when-unset posture as `funnelFor`.
   */
  readonly listRetrospectives?: (participantId: string) => readonly RetrospectiveRecord[];
  /**
   * COND-SCOUT's latest ledger snapshot (#3651 slice 7a), replicated whole on every bots poll —
   * feeds `/api/desk/:id/probes`. Omit and that panel reports itself unavailable.
   */
  readonly readCondScout?: () => CondScoutSnapshot | undefined;
  /**
   * The bots' latest report on the members' playbooks in a shadow test (#5457 slice 2), replicated
   * whole on every bots poll — memory only. Feeds each draft row's status line and would-be trades
   * on `/api/authored-plays`. Omit and a row reads "no report yet".
   */
  readonly readAuthoredShadow?: () => ShadowReport | undefined;
  /**
   * The bots app's own playbook setting (`SKYNET_PLAYBOOKS`) and the bots it runs on, as its latest
   * `/controls` poll reported it (#4650) — memory only. Lets the roll call say a playbook it names
   * without a subscription runs exits only. Omit, or no report yet, and no line claims it.
   */
  readonly readHouseRoster?: () => HouseRosterReport | undefined;
  /** How many price ticks and news stories the bots' momentum and sentiment read (#5327) — named
   *  by the Thesis tab's drawn play. Omit and it names neither count. */
  readonly signalWindows?: SignalWindows;
  /**
   * Reads a participant's durable trade-activity ledger (`activity-store.ts`) for the history and
   * analysis tabs. Omit to leave those views bounded by the broker's recent-order window — they
   * stay honest about it via the backfill caveat. Every reader folds the lines to the latest per
   * order before it uses them, so the composition root binds a held fold of the ledger
   * (`held-activity.ts`, #4619) rather than a whole `list()`: the lines come back already collapsed.
   */
  readonly readTradeActivity?: (participantId: string) => Promise<readonly TradeActivityRecord[]>;
  /** What Pulse and the blotter take from the ledger — weekly bars, trade stats, open lots — held
   *  while the participant's ledger and broker window are unchanged (`trade-ledger-cache.ts`,
   *  #4619). Omit and both build it from `readTradeActivity` on every request. */
  readonly readHeldLedger?: (snapshot: ParticipantSnapshot) => Promise<HeldLedger>;
  /**
   * A participant's order-origin evidence (`order-origin.ts`), so the record views can say WHO
   * placed each order, not just how the ledger learned about it (#782). Built from the per-order
   * audit (`order-audit-log.ts`) by a fold that reads only the lines appended since its last read
   * (`held-activity.ts`, #4619). Omit and every row classifies `unknown` — no marker, exactly
   * today's rendering.
   */
  readonly readOrderOrigins?: (
    participantId: string,
    kind: "human" | "bot",
  ) => Promise<OrderOriginIndex>;
  /** Appends one audit line — the cancel route's write to the same trail the desk seam writes
   *  on submit (#3407 P1). Omit and a cancel still reaches the broker, unrecorded here. */
  readonly recordOrderAudit?: (entry: OrderAuditRecord) => Promise<void>;
  /**
   * Per-participant progression derived from the fill + audit ledgers — drives the Milestones
   * page and (with training wheels on) the desk's trade-type gate. Omit and `/learn` renders
   * a browsable journey at zero while the desk behaves as wheels-off.
   */
  readonly progression?: ProgressionService;
  /**
   * The community track's progression — the feedback-given milestone, derived from the
   * feedback log, never the trade ladder. Omit and `/feedback` shows the count with no fanfare.
   */
  readonly communityProgression?: CommunityProgressionService;
  /**
   * Member-initiated trading from the desk (`/trade`). On whenever OAuth is configured (Eric's
   * ruling, 2026-08-21, #466: no separate switch) — with it off, the desk still renders its
   * ticket, visibly disabled and honest about why.
   */
  readonly tradingEnabled?: boolean;
  /** The execution seam (`trade-service.ts`). Absent = no order path is wired at all. */
  readonly submitTrade?: SubmitDeskTrade;
  /** The options execution seam (`option-trade-service.ts`), behind the same switch. */
  readonly submitOptionTrade?: SubmitOptionTrade;
  /** The multi-leg execution seam (`draft-trade-service.ts`, #3407 P3). Absent = a reviewed
   *  draft is honestly "not sent" — the route says so in those words. */
  readonly submitDraftOrder?: SubmitDraftOrder;
  /** The live fan-out half of the activity bus (`desk-events-route.ts`, #3407 P4) — a desk's
   *  own order lifecycle as a stream. Absent = the route says so and the shell polls. */
  readonly activityEvents?: Pick<ActivityEventBus, "subscribe">;
  /** The same ledger, read back — the order-watch alerts derive from one account's events
   *  (#3407 P4 slice 2). Separate from `activityEvents` so a live-only fake still type-checks. */
  readonly activityLog?: Pick<ActivityEventBus, "list">;
  /** Options data (chains/spot) via a participant's own credentials, for the /trade ticket. */
  readonly optionsClientFor?: (participantId: string) => AlpacaOptionsClient | undefined;
  /** News on held names via a participant's own credentials (`held-news-route.ts`, #8203) —
   *  never the bots' shared key. Absent = the route says the session isn't linked. */
  readonly newsClientFor?: (participantId: string) => AlpacaNewsClient | undefined;
  /** The underlying quote, pushed instead of polled (`quote-stream-route.ts`, #3407 P4) — one
   *  market-data socket per member, on that member's own credential. Absent = the route says so
   *  and the quote keeps its 15-second poll. */
  readonly quoteStream?: QuoteStreamPort;
  /** Where a member's alert dismissals are kept (#3407 P4 slice 1; the #586 port). Absent: the
   *  alerts route still lists, and says dismissals are off. */
  readonly alertDismissals?: AlertDismissalsPort;
  /** Where a member's alert-delivery choice and sent-ledger live (#3407 P4 slice 3). Absent: the
   *  delivery route still answers, and says this deployment keeps no delivery settings. */
  readonly alertDeliveryStore?: AlertDeliveryStorePort;
  /** The transport that carries an alert off this machine — the one half that needs Eric's
   *  credential. Absent: delivery reads as unconfigured IN WORDS, never a silent drop. */
  readonly alertDelivery?: AlertDeliveryPort;
  /** Run one delivery pass for this account now — the fill-watch route calls it after a tap, so an
   *  order that ended a moment before still gets its one email (#8251). Absent: no transport. */
  readonly alertDeliveryNudge?: (participantId: string) => void;
  /** Where a member's watchlist is kept (`watchlist-route.ts`, #4332). Absent: the route says the
   *  list isn't stored on this deployment rather than accepting names into memory. */
  readonly watchlist?: WatchlistPort;
  /** The IV clock's daily at-the-money IV history (#3729) — the position guidance reads IV rank off
   *  it. Absent (clock off): richness falls back to implied ÷ realized, capped at medium. */
  readonly ivHistory?: IvHistoryPort;
  /** One line per fresh guidance read: how often spot and option prices disagree (#3729). Absent:
   *  not counted, and /api/trade/guidance/spot-checks says the count is off. */
  readonly spotChecks?: SpotCheckPort;
  /** Stock order data (Open Orders panel, order cancel) via a participant's own credentials. */
  readonly tradingClientFor?: (participantId: string) => AlpacaTradingClient | undefined;
  /**
   * Resolve the signed-in session's email to the participant it owns (`Participant.ownerEmail`)
   * — the ONLY link a session may trade or self-manage through. Reads the roster + store
   * directly; `ParticipantSnapshot` deliberately omits `ownerEmail` so it's never handed to a
   * browser. Omit when OAuth isn't configured.
   */
  readonly resolveOwnerId?: (email: string) => string | undefined;
  /**
   * Every participant id the session's email owns — the Portfolio index (`/u`) lists these.
   * Same ownership link as `resolveOwnerId`, plural; omit to fall back to that single id.
   */
  readonly resolveOwnerIds?: (email: string) => readonly string[];
  /**
   * True when this email is on the env owner allowlist. Widens the `/rotate` account picker
   * (`dashboard-identity.ts`'s `rotatableAccountOptions`) to every roster account for an owner —
   * matching `participant-service.ts`'s `refuseRotation`, which already lets an owner rotate any
   * host-configured account regardless of `ownerEmail`. Never widens `/account`'s edit/remove
   * picker, whose authorization has no such bypass. Omit when OAuth isn't configured.
   */
  readonly isOwnerEmail?: (email: string) => boolean;
  /** The game-master pilot's setting (#8191) — specs only. Absent, the committed
   *  `GAME_MASTER_PILOT` in `companion/game-master-flag.ts` is the setting; boot never sets this. */
  readonly gameMasterPilot?: GameMasterPilot;
  /** The exit-at-entry setting (#8249). Absent, the committed `EXIT_AT_ENTRY` in
   *  `trading/exit-at-entry-flag.ts` is the setting; the boot sets it only from
   *  `exitAtEntrySetting`, which reads an override on the offline writes boot alone. */
  readonly exitAtEntry?: ExitAtEntry;
  /** What waits on the owner's decision or merge (`owner-queue.ts`); read into Moneypenny's turn
   *  only when `isOwnerEmail` passes for the session. Omit when the feedback token is unset. */
  readonly readOwnerQueue?: ReadOwnerQueue;
  /** The owner's weekly planning page (`week-plan.ts`, /app/week): the committed proposal, and
   *  with the feedback token its lock-in record and label writes. Owner-only at the route. */
  readonly weekPlan?: WeekPlanService;
  /**
   * Every host-configured (env-roster) participant id, for the same picker. An owner's OWN
   * account is a roster row too — without this, an owner whose `SKYNET_HUMAN_<ID>_EMAIL` was
   * never set (or points elsewhere) resolves to zero or the wrong owned accounts and the picker
   * never shows the one account they most need (2026-08-27: reported live — the field resolved to
   * an owned bot instead of the reporter's own account, and locked, with no way to pick another).
   */
  readonly rosterIds?: () => ReadonlySet<string>;
  /**
   * The companion chat turn — `undefined` (inert) until `ANTHROPIC_API_KEY` is set, the
   * exact same env var and gate `coachFeedback` uses. `/api/companion*` answers "not switched on
   * yet" honestly when this is absent, same doctrine as every other optional AI-backed lane.
   */
  readonly companion?: CompanionTurn;
  /**
   * The ladder-gate's own evidence (`companion-message-log.ts`) — reads for the member's own
   * opaque id. Used directly by `/api/companion/ack` to check "already recorded" before writing;
   * the progression service reads the same store through its own (participant-id-aware) binding.
   */
  readonly readMessages?: (opaqueMemberId: string) => Promise<readonly CompanionMessageLogEntry[]>;
  /** Record one real message as ladder-gate evidence — called once, on the first message a member
   *  ever sends the rail (`/api/companion/ack`), regardless of how it's routed. */
  readonly recordMessage?: (opaqueMemberId: string) => Promise<void>;
  /** Screenshots attached in Moneypenny's chat (#6007, `companion-screenshots-store.ts`): any
   *  signed-in member may open one by id, never a visitor. Omit and `/api/companion/screenshots*`
   *  does not exist (offline wiring). */
  readonly companionScreenshots?: CompanionScreenshotStore;
  /** Which shipped fixes Moneypenny has already announced to each member (#8078,
   *  `fix-announcement-store.ts`), so "told once" holds across threads, devices and long chats.
   *  Omit (offline wiring) and she falls back to the transcript, which forgets within ten lines. */
  readonly fixAnnouncements?: FixAnnouncementStore;
  /** The day each signed-in member last loaded the shell, and the screens they landed on (#8169,
   *  `member-visits.ts`). Omit (offline wiring) and nothing is recorded. */
  readonly memberVisits?: MemberVisitStore;
  /** A member's private experience and trade notes from the wish journal (#8190,
   *  `journal-store.ts`). Omit (offline wiring) and `/api/journal` saves no notes; wishes still
   *  file through `submitFeedback`. */
  readonly journal?: JournalStore;
  /**
   * The Playbook Store (issue #885) — an account's own playbook subscriptions and capital
   * sub-allocations. Omit to disable (offline mode) — the catalog still browses, just with no
   * subscribe/unsubscribe action wired.
   */
  readonly subscriptions?: SubscriptionStore;
  /**
   * THE SAVED POSITIONS STORE (#3968) — a member's own typed-in, real-money-elsewhere positions,
   * the encapsulated guidance testbed at `/saved-positions`. Omit to disable (offline mode) — the
   * section still renders, with saves/loads answering "not wired in this deployment."
   */
  readonly savedPositions?: SavedPositionsStore;
  /**
   * A MEMBER'S TARGET SPLIT (#4607) — shares, options and cash as the member wants them, plus one
   * tolerance, set on Settings and carried across devices. Omit to disable (offline mode): the
   * section says it isn't wired and the money row renders as it always has.
   */
  readonly targetSplits?: TargetSplitStore;
  /**
   * THE EXIT PLANS MEMBERS CARRIED (#5709 slice 3) — the house's long-call plan, recorded against a
   * contract when a member taps Carry in the options ticket's review step. Omit to disable (offline
   * mode): the review still shows the plan, and the receipt says it was not saved.
   */
  readonly exitPlans?: ExitPlanStore;
  /**
   * THE QUESTS MEMBERS TOOK (#7028 slice 6) — an accepted order a quest drafted, recorded with the
   * base rate the quest carried, for `GET /api/quests/taken` to score. Omit to disable (offline
   * mode): orders place as ever, and the scores answer empty.
   */
  readonly takenQuests?: TakenQuestStore;
  /**
   * THE WAITS MEMBERS SET ON THEIR BOOKS (#4608) — one per account: the day the question reopens
   * and the member's reason. Omit to disable (offline mode): reads answer no wait, and a set answers
   * "not wired in this deployment." A wait places and cancels nothing.
   */
  readonly bookWaits?: BookWaitStore;
  /**
   * THE AUTHORED PLAYS STORE (#5457 slice 1) — the drafts a member writes on R&D → Playbooks. Omit to
   * disable (offline mode): the list answers empty and a save answers "not wired in this deployment."
   * Nothing in it reaches a bot; a draft is not on any roster.
   */
  readonly authoredPlays?: AuthoredPlayStore;
  /**
   * MEMBERS' OWN CAMPAIGNS (#6949 slices 3a, 6) — the campaigns a member crafts from the form, the
   * party's once saved unless the author holds one back as a draft. Omit to disable (offline mode):
   * the list answers empty and a save answers "not wired in this deployment."
   */
  readonly memberCampaigns?: MemberCampaignStore;
  /**
   * MEMBERS' OWN CHAINS (#6959 slice 3b) — the playbook chains a member draws, private to their
   * author and shadow only: nothing reads this store to trade. Omit to disable (offline mode): the
   * list answers empty and a save answers "not wired in this deployment."
   */
  readonly memberChains?: MemberChainStore;
  /**
   * The bots a member follows on the Bots screen (#8254) — a pin keyed by `opaqueMemberId`, read by
   * the bots API alone: it orders the list and opens nothing. Omit to disable (offline mode): the
   * list answers with no follows and a follow answers "not wired in this deployment."
   */
  readonly memberFollows?: MemberFollowStore;
  /**
   * Members' reactions on each other's positions (#7820 slice A) — keyed by `opaqueMemberId`, read
   * by its own route alone: no order, bot or standing reads it. Omit to disable (offline mode): the
   * row's tallies answer empty and a reaction answers "not wired in this deployment."
   */
  readonly positionReactions?: PositionReactionsStore;
  /** What the bots process last reported on its `/controls` poll — the house mode and each bot's
   *  gate verdict — plus this app's Mission Control holds, for the Bots screen's standing words
   *  (#8254). Omit and every standing reads "not reported", never guessed. */
  readonly readBotsStanding?: () => BotsStandingRead;
  /**
   * Whether the house has a ledger on a symbol, for a campaign's research ask. Omit to read the
   * research shelf on each save (`shelfResearched`); specs pass a fixed answer.
   */
  readonly campaignShelf?: (symbol: string) => boolean;
  /** Whether the lane wrote this ask up on the research shelf; specs pass a fixture (#7034 slice 3b). */
  readonly campaignShelfAnswered?: (ask: {
    readonly kind: "sector" | "market" | "name";
    readonly subject: string;
    readonly campaign?: string;
  }) => boolean;
  /**
   * THE DISCOVERY QUEUE (#6952 slice 2b) — questions about things no campaign covers, waiting for
   * the research lane. Omit to disable (offline mode): an ask answers "not wired in this
   * deployment" and a campaign save queues nothing. Appending to it starts no research.
   */
  readonly discoveryQueue?: DiscoveryQueueStore;
  /** Asks the lane takes per pass, for the "roughly when". Omit to read `work-mode.json`. */
  readonly discoveryPerPass?: number;
  /**
   * WHAT THE PARTY ASKED (#6949 slice 6) — every question asked inside a campaign, with who asked
   * by display name. Omit to disable (offline mode): asks still queue, and a campaign's question
   * list answers empty.
   */
  readonly campaignQuestions?: CampaignQuestionsStore;
  /** The findings that answer one ask in a house campaign. Omit to read the checked-in lesson records. */
  readonly campaignFindings?: (campaign: string, askId: string) => readonly Lesson[];
  /**
   * MEMBERS' CONVICTIONS (#5482 slice 6a) — the views a member states and keeps as drafts. Omit to
   * disable (offline mode): the list answers empty and a save answers "not wired in this
   * deployment." A draft steers nothing: no bot and no subscription reads this store.
   */
  readonly memberConvictions?: MemberConvictionStore;
  /**
   * THE AUTHORED-PLAY MILESTONE LEDGER (#5457 slice 5) — what the authored-plays routes write when a
   * test starts, passes, a play is promoted or paused. Omit and those events simply aren't posted.
   * The feed reads it through `readPlayMilestones` (signed-in members only).
   */
  readonly playMilestones?: PlayMilestoneLedger;
  /** Injectable clock — the option gate's zero-DTE check (#1671) reads "today" through this so
   *  tests control it; omit and the wall clock (`new Date()`) is used. */
  readonly now?: () => Date;
  /** `/api/edition`'s clock — "today" for picking the edition and cutting its passed dates. Pinned
   *  only on an offline e2e boot (`SKYNET_EDITION_NOW`, src/scripts/offline-clocks.ts, #7901); omit
   *  and the wall clock is used. */
  readonly editionNow?: () => Date;
  /** The R&D shelf's clock — `/api/research`'s as-of, which picks each symbol chip's next event.
   *  Pinned only on an offline e2e boot (`SKYNET_FIXED_NOW`, the browser's own frozen instant, so
   *  the chips and the calendar header read one today, #8483); omit and the wall clock is used. */
  readonly researchNow?: () => Date;
  /** Market hours from Alpaca's calendar and clock, shared and cached (`market-clock.ts`, #8248).
   *  Absent: the checked-in table answers, and says so (`source: "table"`). */
  readonly readMarketClock?: ReadMarketClock;
  /**
   * `GET/POST /api/council` — the Sunday Council's weekly thesis line (issue #2224 shape 1). Omit
   * to disable (offline mode) — the shell renders the honest "not switched on yet" state instead
   * of the composer.
   */
  readonly council?: CouncilDeps;
  /**
   * `GET/POST /api/feedback/comments` — comments on another member's filing, kept in the app and
   * never posted to GitHub (issue #2224 shape 3). Omit to disable — the Feedback pulse then shows
   * its cards with no comment fold.
   */
  readonly filingComments?: FilingCommentsDeps;
  /**
   * `GET/POST /api/council/replies` — replies under each weekly Council line (#5097, #2224 option
   * A), kept in the app. Omit to disable — the Council then shows its lines with no reply fold.
   */
  readonly councilReplies?: CouncilRepliesDeps;
}
