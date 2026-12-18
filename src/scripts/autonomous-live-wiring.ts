/**
 * Boot-time wiring for the live autonomous runner in `run-autonomous.ts`: the Mission Control
 * bootstrap fetch, the enabled-persona roster (hardcore builds applied and announced), and the
 * per-bot construction that gates a persona's mode on its readiness pack before wiring its
 * `AutonomousTrader`. Pulled out to keep that file's own complexity budget
 * (`scripts/arch-scan.mjs`'s sibling lint gate) — everything here is wiring, no state of its own.
 */

import type { AlpacaAccount } from "../alpaca/alpaca-trading-client.js";
import type { AuthoredPlaysWire } from "../autonomous/authored-plays-wire.js";
import type { ShadowOrders } from "../autonomous/authored-shadow-wire.js";
import { AutonomousTrader, type TraderMode } from "../autonomous/autonomous-trader.js";
import {
  type ControlsState,
  effectiveMode as controlsMode,
  EMPTY_CONTROLS,
} from "../autonomous/bot-controls.js";
import { type BotControlsClient, resolveBotControls } from "../autonomous/bot-controls-client.js";
import { type BotsHealthFile, resolveBotsHealthFile } from "../autonomous/bots-health-file.js";
import type { BotsStateDb } from "../autonomous/bots-state-db.js";
import { openBotsStateDb } from "../autonomous/bots-state-db.js";
import { breakerResetListener } from "../autonomous/breaker-reset.js";
import type { ConvictionsWire } from "../autonomous/convictions-wire.js";
import { fleetDayOpenEquity, parseDayOpenEquity } from "../autonomous/day-open-equity.js";
import { type DecisionDb, decisionDbPathFrom, openDecisionDb } from "../autonomous/decision-db.js";
import type { DecisionRecord } from "../autonomous/decision-record.js";
import type { BetaScoutDeps, LiveBot } from "../autonomous/live-cycle.js";
import type { SafetyController } from "../autonomous/safety.js";
import type { SubscriptionsSnapshot } from "../autonomous/subscriptions-wire.js";
import type { Bot } from "../bots/bot.js";
import { SwappableBotBroker } from "../bots/swappable-bot-broker.js";
import { BOTS_UNIVERSE } from "../domain/bots-universe.js";
import { UPCOMING_PRINTS } from "../domain/earnings-calendar.js";
import type { IntradayBarsOf } from "../domain/intraday-bar.js";
import type { OrderSettlement } from "../domain/order-settlement.js";
import type { PlaybookSubscription } from "../domain/types.js";
import type { RiskConfig } from "../engine/guards.js";
import type { ActivityEventBus } from "../observatory/activity-event.js";
import type { Persona } from "../personas/persona.js";
import { applyHardcore, createDefaultPersonas } from "../personas/registry.js";
import { withQuoteUniverse } from "../personas/universe-view.js";
import type { AuthoredRoster } from "../playbooks/authored-play.js";
import { BETA_SCOUT_ID } from "../playbooks/beta-scout.js";
import { CONVICTION_NOT_STATED, isConvictionNotStated } from "../playbooks/conviction-check.js";
import type { ConvictionLookup } from "../playbooks/conviction-store.js";
import { exitPlannedFor } from "../playbooks/exit-plan.js";
import { openCeilingFor, ownerFloorsOf, withBelowBarLabel } from "../playbooks/fit-floor.js";
import type { EnabledPlaybook, PlaybookReads } from "../playbooks/playbook.js";
import { registeredPlaybooks } from "../playbooks/registry.js";
import { type ConvictionGateDeps, withConvictionGate } from "../playbooks/with-conviction-gate.js";
import { withOptionSafety } from "../playbooks/with-option-safety.js";
import { withPlaybooks } from "../playbooks/with-playbooks.js";
import { withTargetObservation } from "../playbooks/with-target-observation.js";
import {
  windDownSubscriptions,
  withUnsubscribedExits,
} from "../playbooks/with-unsubscribed-exits.js";
import type { BrokerPort } from "../ports/broker.js";
import { createSubscriptionStore } from "../server/subscription-store.js";
import {
  mergeRosters,
  pausedRoster,
  subscriptionRoster,
} from "../subscriptions/subscription-roster.js";
import { buildTuning, gateBuild, HARDCORE_COOLDOWN_MS } from "./autonomous-hardcore-live.js";
import {
  guidanceTraderConfig,
  optionReadWarn,
  optionTraderConfig,
  ownedRoster,
  readBootAccounts,
} from "./autonomous-option-wiring.js";
import { botOrderPublisher, logResult } from "./autonomous-sinks.js";

/** Mission Control boot (Eric, 2026-08-21): one bounded fetch for the boot-applied overrides
 *  (mode/hardcore); the dynamic suspend toggles ride the background poll started in runLive.
 *
 *  The three boot lines are load-bearing OBSERVABILITY, not flavor: "armed — controls fetched"
 *  prints only when the fetch actually RETURNED a parsed state, because scripts/smoke-bots.sh
 *  greps for it as proof the cross-app bridge is reachable. The earlier single "armed" line fired
 *  whenever the env var was merely SET — which made the one silent failure mode this deployment
 *  has (bridge unreachable → fail-open to env-only controls → Eric's suspend toggles quietly stop
 *  arriving) indistinguishable from health. */
export async function bootMissionControl(
  onFetched?: (state: ControlsState) => void,
  // The process's own health stamp on the volume (bots-health-file.ts): the same three verdicts
  // as the log lines below, but readable the instant they're written — what scripts/smoke-bots.sh
  // reads instead of lagging `flyctl logs`. Dark unless SKYNET_BOTS_HEALTH_PATH is set.
  health: BotsHealthFile = resolveBotsHealthFile(process.env),
  // Fires on every poll with the app's decisionsCursor (decision-replication-client.ts's hook) —
  // threaded straight through to resolveBotControls, see that file's own doc for why this is a
  // separate hook from onFetched rather than folded into ControlsState.
  onDecisionsCursor?: (cursor: Readonly<Record<string, number>>) => void,
  // Fires on every poll carrying a well-formed Playbook Store snapshot (subscription-sync.ts's
  // hook) — threaded straight through to resolveBotControls, same shape as the cursor above.
  onSubscriptions?: (snapshot: SubscriptionsSnapshot) => void,
  // Fires on every poll carrying the members' playbooks in a shadow test (authored-shadow-wire.ts) —
  // threaded straight through, same shape as the two above.
  onAuthoredShadow?: (orders: ShadowOrders) => void,
  // Fires on every poll carrying the members' PROMOTED plays (authored-plays-wire.ts) — specs only,
  // ahead of the subscriptions hook on the same poll.
  onAuthoredPlays?: (wire: AuthoredPlaysWire) => void,
  // Fires on every poll carrying the members' handed-over convictions (convictions-wire.ts) —
  // records only, ahead of the subscriptions hook on the same poll.
  onConvictions?: (wire: ConvictionsWire) => void,
): Promise<{
  controls: BotControlsClient;
  bootControls: ControlsState;
  /** Handed back so the caller can stamp what `restoreBotsState` rehydrated — that happens
   *  later in boot, after the roster and the DB exist (`run-autonomous.ts`). */
  health: BotsHealthFile;
}> {
  const controls = resolveBotControls(
    process.env,
    (state) => {
      health.controlsFetched();
      onFetched?.(state);
    },
    onDecisionsCursor,
    onSubscriptions,
    onAuthoredShadow,
    onAuthoredPlays,
    onConvictions,
  );
  // The process's pulse rides every poll from here on (#4220): the boot fetch below carries none,
  // since `vitals()` stays undefined until `boot()` has the bridge verdict.
  controls.reportVitals(() => health.vitals());
  const fetched = await controls.fetchOnce();
  health.boot(controls.enabled);
  if (health.path) console.log(`[health] stamping ${health.path}`);
  if (!controls.enabled) {
    console.log("[controls] bridge unset (SKYNET_INSIGHTS_BRIDGE_URL) — env-only controls");
  } else if (fetched) {
    console.log(
      "[controls] bridge armed — controls fetched; Mission Control suspend toggles apply within ~30s",
    );
  } else {
    console.warn(
      "[controls] bridge configured but UNREACHABLE — env-only controls until the 30s poll succeeds",
    );
  }
  return { controls, bootControls: fetched ?? EMPTY_CONTROLS, health };
}

/**
 * Seed the daily-loss breaker from Alpaca's own day-open equity (`last_equity`) — best-effort,
 * never fatal to boot. The gap this closes: `SafetyController` is constructed fresh on every
 * process boot, so without this a mid-day restart (this app's whole reason to exist, see
 * `fly.bots.toml`) quietly re-anchors the breaker to whatever equity it happens to read first,
 * forgiving the day's drawdown so far. A read failure here simply leaves the baseline unset — the
 * pre-existing first-`recordEquity` fallback in `safety.ts` takes over exactly as it always has;
 * this can only make the correct case (a real day-open number) possible, never the fallback worse.
 * The accounts come from the one boot read (`readBootAccounts`); a bot whose read failed drops the
 * whole seed, never a partial one (`fleetDayOpenEquity`).
 */
export function seedDailyLossBaseline(
  accounts: ReadonlyMap<string, AlpacaAccount | undefined>,
  safety: SafetyController,
): void {
  // The read already cannot throw (`readBootAccounts`); this catch keeps the parse and the seed
  // just as non-fatal, so a malformed payload never stops every bot at boot.
  try {
    const perBotEquity = [...accounts.values()].map((a) => (a ? parseDayOpenEquity(a) : null));
    const seed = fleetDayOpenEquity(perBotEquity);
    if (seed === null) {
      console.warn(
        "[safety] day-open equity unavailable — daily-loss baseline falls back to the first equity reading this process sees",
      );
      return;
    }
    safety.seedBaseline(seed);
    console.log(`[safety] daily-loss baseline seeded from day-open equity: $${seed.toFixed(2)}`);
  } catch (error) {
    console.warn("[safety] day-open equity seed failed (non-fatal):", error);
  }
}

/**
 * The owner's "reset breaker" (#6954 slice 3b), wired to this process: on a poll carrying a newer
 * reset stamp, read the bots' accounts, then re-arm the breakers and seed the day-open baseline in
 * one step (`breaker-reset.ts`). With no day-open equity to seed — a bot's read failed — it refuses
 * and tries again on the next poll, because re-arming without the seed would anchor the daily-loss
 * baseline to today's lower mark and quietly forgive the loss. Never touches the kill switch.
 */
export function wireBreakerReset(
  bots: readonly Bot[],
  safety: SafetyController,
  options: {
    readonly bootedAt?: Date;
    readonly log?: (line: string) => void;
    readonly read?: () => Promise<ReadonlyMap<string, AlpacaAccount | undefined>>;
  } = {},
): (state: ControlsState) => void {
  return breakerResetListener({
    read: options.read ?? (() => readBootAccounts(bots)),
    rearm: (accounts) => {
      const seed = fleetDayOpenEquity(
        [...(accounts?.values() ?? [])].map((a) => (a ? parseDayOpenEquity(a) : null)),
      );
      if (seed === null) throw new Error("day-open equity unreadable, so the loss cannot be kept");
      safety.reset();
      safety.seedBaseline(seed);
      console.log(
        `[safety] daily-loss baseline re-seeded from day-open equity: $${seed.toFixed(2)}`,
      );
    },
    bootedAt: options.bootedAt ?? new Date(),
    log: options.log ?? ((line) => console.log(line)),
  });
}

/**
 * Opens the bots-state DB (momentum/sentiment/cooldown durability, `docs/plans/trade-insights-loop.md`
 * slice 4) when `SKYNET_BOTS_DB_PATH` is set — dark by default, exactly like `SKYNET_AUDIT_DIR`.
 * Best-effort, same posture as `seedDailyLossBaseline`: a missing/corrupt DB file must never fail
 * boot, it just leaves durability off for this run (today's cold-start behavior, unchanged).
 */
export function seedBotsState(env: NodeJS.ProcessEnv): BotsStateDb | undefined {
  const path = env.SKYNET_BOTS_DB_PATH;
  if (!path) return undefined;
  try {
    const db = openBotsStateDb(path);
    console.log(`[bots-state] durable momentum/sentiment/cooldown storage armed: ${path}`);
    return db;
  } catch (error) {
    console.warn("[bots-state] open failed (non-fatal) — falling back to cold-start state:", error);
    return undefined;
  }
}

/**
 * Opens the queryable decision store (`docs/plans/where-are-we-documenting-*.md` PR 3 / issue
 * #2287) on a path DERIVED from `SKYNET_BOTS_DB_PATH` — a sibling `decisions.db` in the same
 * directory, never a new env var (declaring one with its own relative-path fallback would trip
 * the blocking `tests/arch/volume-persistence.spec.ts` gate, which scans for exactly that shape).
 * Dark exactly when bots-state durability is dark; best-effort, same posture as `seedBotsState` —
 * a missing/corrupt file must never fail boot.
 */
export function seedDecisionDb(env: NodeJS.ProcessEnv): DecisionDb | undefined {
  const botsStatePath = env.SKYNET_BOTS_DB_PATH;
  if (!botsStatePath) return undefined;
  try {
    const path = decisionDbPathFrom(botsStatePath);
    const db = openDecisionDb(path);
    console.log(`[decision-db] queryable decision store armed: ${path}`);
    return db;
  } catch (error) {
    console.warn(
      "[decision-db] open failed (non-fatal) — falling back to JSONL-audit-only behavior:",
      error,
    );
    return undefined;
  }
}

/** The enabled personas with hardcore builds applied and announced — shared by both runners. */
export function resolveRoster(
  enabled: ReadonlySet<string>,
  controls: ControlsState = EMPTY_CONTROLS,
): ReturnType<typeof applyHardcore> {
  const roster = applyHardcore(
    createDefaultPersonas().filter((p) => enabled.has(p.id)),
    process.env,
    controls,
  );
  logHardcore(roster);
  return roster;
}

/** Announce the hardcore roster at boot — armed loudly, unknown ids refused, dark silently. */
function logHardcore(roster: ReturnType<typeof applyHardcore>): void {
  for (const bad of roster.rejected) {
    console.error(
      `[hardcore] REFUSED unknown id "${bad}" in SKYNET_HARDCORE_BOTS — no hardcore build exists for it`,
    );
  }
  if (roster.hardcore.size > 0) {
    console.log(
      `[hardcore] armed: ${[...roster.hardcore].join(", ")} — research mode (loosened extremes, tranche scale-in/out, momentum scalps, ${HARDCORE_COOLDOWN_MS / 1000}s cooldown, E1 waived per-intent, S2 + breakers intact)`,
    );
  }
}

/** The beta scout's config, or `undefined` when no bot account exists yet. Built disarmed too
 *  (`maxPicks` 0): it then picks nothing, but still sells the picks it holds on the next trading
 *  day, so switching the forced picks off never strands one (review of #4642 slice 10). The count
 *  may be a function, read at every scan, so the owner's setting applies live (#4535 slice 2b).
 *  `subscriptions` reads its host bot's subscriptions as they stand now (a Store change swaps them
 *  in place), so its picks open only while that bot is subscribed to it (#4642 slice 10). */
export function buildScoutDeps(
  betaForcingMaxPicks: number | (() => number),
  scoutBroker: BrokerPort | undefined,
  opts: {
    universe: readonly string[];
    managedSymbols: ReadonlySet<string>;
    risk: RiskConfig;
    mode: TraderMode;
    watchOnly?: () => boolean;
    subscriptions: () => readonly PlaybookSubscription[];
    realizedPlForPlaybook?: (playbookId: string) => number;
    hostId?: string;
    settlementOf?: (orderId: string) => OrderSettlement | undefined;
    signalledOn?: (session: string, staged: boolean) => readonly string[];
  },
): BetaScoutDeps | undefined {
  if (!scoutBroker) {
    return undefined;
  }
  const maxPicks =
    typeof betaForcingMaxPicks === "function"
      ? () => Math.max(0, betaForcingMaxPicks())
      : Math.max(0, betaForcingMaxPicks);
  return { maxPicks, broker: scoutBroker, ...opts };
}

/** One bot's resolved roster: the house roster plus its own subscriptions layered on top. */
export interface BotRoster {
  readonly bot: Bot;
  readonly subscriptions: readonly PlaybookSubscription[];
  readonly enabled: readonly EnabledPlaybook[];
  /** The conviction records this bot's pointers resolve against (#5482 slice 6c): the seeded ones
   *  plus its members' handed-over views. Absent, the build's seeded store. Carried on the roster
   *  so the narrowing it was built with and the check `tradingRoster` gates on read the same set. */
  readonly convictionOf?: ConvictionLookup;
}

/**
 * Per-account playbook subscriptions: each bot runs the house roster PLUS whatever
 * it has personally subscribed to, with its own capital sub-allocation — a subscription
 * overrides the house roster's entry for the same playbook id (its own mode/capital wins), never
 * a second conflicting entry for the same symbol. A bot with no subscriptions is byte-identical
 * to the pre-subscription roster. Pulled out for the same reason as `buildLiveBot` — keeps
 * `runLive`'s own complexity budget.
 */
export function buildBotRosters(
  bots: readonly Bot[],
  playbookRoster: { readonly enabled: readonly EnabledPlaybook[] },
  env: NodeJS.ProcessEnv,
  // Each bot's own promoted plays (#5457 slice 3), when the app has reported any.
  authoredFor?: (accountId: string) => AuthoredRoster,
  // Each bot's conviction records (#5482 slice 6c), when the app has reported any.
  convictionsFor?: (accountId: string) => ConvictionLookup,
): BotRoster[] {
  const subscriptionsByAccount = createSubscriptionStore(env).load();
  return bots.map((bot) =>
    resolveBotRoster(
      bot,
      playbookRoster.enabled,
      subscriptionsByAccount[bot.persona.id] ?? [],
      authoredFor?.(bot.persona.id),
      convictionsFor?.(bot.persona.id),
    ),
  );
}

/**
 * One bot's roster for a given subscription set. THE single definition, called both at boot (via
 * `buildBotRosters` above, off the local file) and on every live subscription swap (issue #3595,
 * off the snapshot the `/controls` poll carries) — a second copy is exactly how a swapped roster
 * would drift from what a restart would have produced. An option playbook then claims its
 * underlyings from every other playbook in the roster, and a persona's own rules (SAURON) yield
 * every symbol another playbook trades (`option-ownership.ts`).
 */
export function resolveBotRoster(
  bot: Bot,
  houseEnabled: readonly EnabledPlaybook[],
  subscriptions: readonly PlaybookSubscription[],
  // This bot's own compiled authored plays (`authoredRoster`, #809), so a `U-*` subscription runs
  // and pauses exactly like a house one (#4450 slice 3). Only a subscription on the account the
  // roster was compiled for resolves one (`subscriptionRoster`). Nothing persists a spec yet, so
  // both callers pass none and every `U-*` subscription is refused below, as before.
  authored?: AuthoredRoster,
  // The records this bot's conviction pointers resolve against (#5482 slice 6c); the build's
  // seeded store when absent. A pointer it cannot resolve runs its pair exits-only (`steeredBy`).
  convictionOf?: ConvictionLookup,
): BotRoster {
  const acctRoster = subscriptionRoster(subscriptions, authored, convictionOf);
  for (const bad of acctRoster.rejected) {
    console.error(
      `[playbooks] ${bot.persona.id} is subscribed to unknown playbook "${bad}" — refused`,
    );
  }
  // An author whose play is dark deserves to know which field did it (`authoredRoster`).
  for (const bad of authored?.rejected ?? []) {
    console.error(
      `[playbooks] ${bot.persona.id}'s authored play "${bad.slug}" is out of bounds — ${bad.problems.map((p) => `${p.field} ${p.problem}`).join("; ")}`,
    );
  }
  // A conviction narrows the pairs it steers (#5482 slice 4): the fences say so, and a narrowing
  // that would widen a bound is refused whole, the pair running exits-only.
  for (const line of acctRoster.steered) {
    console.log(`[playbooks] ${bot.persona.id} conviction narrows ${line}`);
  }
  for (const line of acctRoster.steeringRefused) {
    console.error(`[playbooks] ${bot.persona.id} conviction REFUSED, exits only — ${line}`);
  }
  if (acctRoster.enabled.length > 0) {
    console.log(
      `[playbooks] ${bot.persona.id} subscribed: ${acctRoster.enabled.map((e) => `${e.playbook.id}:${e.mode}`).join(", ")}`,
    );
  }
  // Paused: opens nothing new (a covered call excepted); its names and exits are unchanged.
  const paused = pausedRoster(subscriptions, authored);
  if (paused.length > 0) {
    console.log(
      `[playbooks] ${bot.persona.id} paused (opens nothing new): ${paused.map((e) => e.playbook.id).join(", ")}`,
    );
  }
  // Criterion 11 (#4469): a pair the house never marked ✓ keeps trading without a stated conviction,
  // and says so — a label, never a stop.
  const unstated = subscriptions.filter(isConvictionNotStated);
  if (unstated.length > 0) {
    console.log(
      `[playbooks] ${bot.persona.id} runs ${unstated.map((s) => s.playbookId).join(", ")} — ${CONVICTION_NOT_STATED}; still trading`,
    );
  }
  // An env-roster playbook with no subscription opens nothing (#4642 slice 10): it takes the shape a
  // paused one has — exits only, its names kept, no verdict — so the roll call never calls it armed,
  // expiry hygiene buys back a short it would otherwise hold into assignment, and it emits no open
  // only to have the guards refuse it. Said once per roster, so it never reads as a quiet market.
  const held = new Set(subscriptions.map((s) => s.playbookId));
  const ungranted = houseEnabled.filter((e) => !held.has(e.playbook.id));
  if (ungranted.length > 0) {
    console.warn(
      `[playbooks] ${bot.persona.id} is not subscribed to ${ungranted.map((e) => e.playbook.id).join(", ")} (named in SKYNET_PLAYBOOKS) — they open nothing on it, exits still run; subscribe in the Store`,
    );
  }
  const house = houseEnabled.map((e) =>
    held.has(e.playbook.id) ? e : { ...e, exitsOnly: true as const },
  );
  const merged = mergeRosters(house, [...acctRoster.enabled, ...paused]);
  return {
    bot,
    subscriptions,
    enabled: ownedRoster(bot.persona.id, merged),
    ...(convictionOf ? { convictionOf } : {}),
  };
}

/** The two subscription-sensitive halves of a bot's trader config. */
export interface TradingRoster {
  /** The base persona with this roster's playbooks composed on (`withPlaybooks`), wrapped in expiry
   *  hygiene (`withOptionSafety`). */
  readonly persona: Persona;
  /** The risk config the guards read — capital allocations and symbol filters ride here. */
  readonly risk: RiskConfig;
}

/**
 * What one bot trades under, for a resolved roster. Like `resolveBotRoster`, ONE definition shared
 * by boot (`buildLiveBot` below) and by the live swap (`AutonomousTrader.swapRoster`), so a
 * subscription change applied without a restart produces byte-for-byte what a restart would.
 *
 * Only a subscribed playbook opens a position (#4642 slice 10): the guards refuse any open whose
 * playbook this bot holds no enabled subscription to (`subscribedOnly`), and every exit still runs.
 *
 * The forced daily pick (`BETA-SCOUT`) is placed by the live cycle, never by this roster, so it
 * stays off it — except on the one bot the scout runs on while it is armed (`runsScout`), where it
 * rides along for its verdict alone (it decides nothing here) so the roll call can say it is on.
 */
export function tradingRoster(
  full: BotRoster,
  baseRisk: RiskConfig,
  realizedPlForPlaybook?: (playbookId: string) => number,
  {
    runsScout = false,
    ledgerOf,
    intradayBars,
    placedBy,
    reads,
  }: {
    /** The names this bot has placed orders on under a playbook (`decision-db`) — what shows an
     *  unsubscribed playbook still owns an open position, so its exits keep running (#5609). */
    readonly placedBy?: (playbookId: string) => ReadonlySet<string>;
    readonly runsScout?: boolean;
    /** The 5-minute bars a dark playbook records its would-be orders from (#5489) — absent when no
     *  feed is wired, and the playbook then records its verdict and nothing more. */
    readonly intradayBars?: IntradayBarsOf;
    /** What a `decide` playbook reads beyond the context — the daily high, its own memory (#6340).
     *  Absent reads leave a play that needs them buying nothing. */
    readonly reads?: PlaybookReads;
    /** Each pair's history on this bot, for the conviction check — absent when the store is dark. */
    readonly ledgerOf?: ConvictionGateDeps["ledgerOf"];
  } = {},
): TradingRoster {
  const roster = runsScout
    ? full
    : { ...full, enabled: full.enabled.filter((e) => e.playbook.id !== BETA_SCOUT_ID) };
  // One ceiling for the guards and the label (#6954 slice 5): the house floor, or the owner's
  // smaller one off this bot's subscription (slice 5c), so the words name the size applied.
  const ceiling = openCeilingFor(undefined, ownerFloorsOf(roster.subscriptions));
  return {
    // Readiness is assessed on the BASE persona (its certified judgment); playbooks compose on
    // top as date-keyed plays with their own evidence trail, dark until SKYNET_PLAYBOOKS or a
    // Playbook Store subscription names them.
    // `console` is the live runtime's log sink: an opted-in playbook's mixed-signals readings
    // (#3194 step 5b-i) land beside the `[playbooks]`/`[gate]` lines. Observe-only — the sink
    // never feeds back into a decision. Expiry hygiene wraps it all, so a contract on the account is
    // looked after even with no option playbook subscribed (`with-option-safety.ts`). The base persona
    // sees only the ten names, whatever else the stream carries for a playbook (#4777) — on every
    // bot, a bot with no playbook included.
    // The below-bar label sits outermost, switched on here beside the guards' `openCeiling` below,
    // so a labelled order always had the floor behind it (#6954 slice 5).
    persona: withBelowBarLabel(
      withUnsubscribedExits(
        (enabled) =>
          withOptionSafety(
            // A failed conviction check (#4469 criterion 12) stops new entries but never the expiry
            // hygiene around it, so the gate sits between the two.
            withTargetObservation(
              withConvictionGate(
                withPlaybooks(
                  withQuoteUniverse(roster.bot.persona, BOTS_UNIVERSE),
                  enabled,
                  UPCOMING_PRINTS,
                  [],
                  console,
                  (line) => console.warn(`[playbooks] ${roster.bot.persona.id}: ${line}`),
                  intradayBars,
                  reads,
                ),
                {
                  subscriptions: roster.subscriptions,
                  ...(ledgerOf ? { ledgerOf } : {}),
                  ...(roster.convictionOf ? { convictionOf: roster.convictionOf } : {}),
                  log: (line) => console.warn(`[playbooks] ${roster.bot.persona.id}: ${line}`),
                },
              ),
              // OBSERVE-ONLY (#5483 slice 3): reads each play's book against its target and logs; the
              // intents come back untouched. Hygiene still wraps it all.
              {
                accountId: roster.bot.persona.id,
                subscriptions: roster.subscriptions,
                enabled: enabled,
                log: console,
              },
            ),
            enabled,
            UPCOMING_PRINTS,
          ),
        {
          candidates: registeredPlaybooks(),
          enabled: roster.enabled,
          ...(placedBy ? { placedBy } : {}),
          log: (line) => console.warn(`[playbooks] ${roster.bot.persona.id}: ${line}`),
        },
      ),
      ceiling,
    ),
    risk: {
      ...baseRisk,
      subscriptions: [
        ...roster.subscriptions,
        ...windDownSubscriptions(
          roster.bot.persona.id,
          { candidates: registeredPlaybooks(), enabled: roster.enabled },
          roster.subscriptions,
        ),
      ],
      playbookSymbols: new Map(roster.enabled.map((e) => [e.playbook.id, e.playbook.symbols])),
      ...(realizedPlForPlaybook ? { realizedPlForPlaybook } : {}),
      subscribedOnly: true,
      // No open without an exit plan (#6954 slice 4): the roster's own entries first, as this bot
      // runs them, then the house roster for a wind-down subscription's exits-only playbook.
      exitPlanned: exitPlannedFor([
        ...roster.enabled.map((e) => e.playbook),
        ...registeredPlaybooks(),
      ]),
      // A pair below its playbook's evidence bar opens at the smaller floor size (#6954 slice 5).
      openCeiling: ceiling,
    },
  };
}

/** A flatten that could not close a position says which, once per distinct set per bot — it re-runs
 *  every cycle, and a line every 15s would bury the one that matters. */
const flattenGapsSaid = new Map<string, string>();
function flattenGapWarn(personaId: string, unflattened: readonly string[]): void {
  const key = [...unflattened].sort().join(",");
  if (key === "") {
    flattenGapsSaid.delete(personaId); // the gap closed: a return of the same set is news again
    return;
  }
  if (flattenGapsSaid.get(personaId) === key) return;
  flattenGapsSaid.set(personaId, key);
  console.warn(
    `[risk-ladder] ${personaId}: flatten cannot close ${key} (an option or a short) — it needs a person`,
  );
}

/** READINESS GATE + wiring for one live bot: a not-ready persona is pinned to `observe` (watched,
 *  placing nothing) no matter what `SKYNET_AUTONOMOUS_MODE` says. Pulled out of `runLive` to keep
 *  its own branching off that function's complexity budget (`scripts/arch-scan.mjs`'s sibling
 *  lint gate) — it has no state of its own, so it's still just wiring, not a `LiveCycleRunner`. */
export function buildLiveBot(
  bot: Bot,
  opts: {
    mode: TraderMode;
    /** What this bot trades under at boot — `tradingRoster` above. The live subscription swap
     *  (issue #3595) replaces exactly this pair via `AutonomousTrader.swapRoster`. */
    trading: TradingRoster;
    /** STOP EVERYTHING: the kill switch and the owner's all-bots suspend (this bot's own suspend
     *  composes below). Places nothing, exits included. */
    blockedReason: () => string | null;
    /** STOP OPENING: the breakers (#6954 slice 3) — opens refused, exits kept. */
    openBlockedReason: () => string | null;
    safety: SafetyController;
    onDecision: (r: DecisionRecord) => void;
    /** Ids running their hardcore research-mode build — own readiness pack, faster cooldown. */
    hardcore: ReadonlySet<string>;
    /** Mission Control: the polled suspend, stop-opening and watch-only checks, plus the boot
     *  snapshot (read only to say a watch-only bot at boot). */
    controls: BotControlsClient;
    bootControls: ControlsState;
    /** Durable cooldown storage (slice 4) — omit to run cold-start, exactly as before this existed. */
    botsStateDb?: BotsStateDb;
    /** The bots app's local event bus (#1211 slice 2) — omit (no durable dir configured) to run
     *  exactly as before this existed: no publish attempted, nothing to fail. */
    activityBus?: ActivityEventBus;
    /** What an order this bot left `working` became once the broker ended it (#4650) — omit and
     *  late fills stay with the broker's own ledger, as before. */
    onSettled?: (settlement: OrderSettlement) => void;
  },
): LiveBot {
  const hardcore = opts.hardcore.has(bot.persona.id);
  // The readiness gate runs against the house mode; the owner's "watch only" narrows it at every
  // cycle (#6954 slice 5b), so clearing it hands the bot back without a restart.
  if (controlsMode(opts.bootControls, bot.persona.id, opts.mode) !== opts.mode) {
    console.log(
      `[controls] ${bot.persona.name}: watch only at boot (owner setting, read every cycle)`,
    );
  }
  // The verdict also rides the `/controls` poll this bot's process is already making — the
  // ops-status panel's credential-free "which personas are gated, and why" (#666 slice 3).
  const tuning = buildTuning(
    gateBuild(bot.persona, hardcore, opts.mode, opts.controls.reportPersonaGate),
    hardcore,
  );
  // Swappable, not the plain factory: lets a future credential rotation swap the Alpaca
  // client this bot trades with in place, without restarting the process (and therefore
  // without losing any bot's in-memory momentum/sentiment/cooldown state).
  const broker = new SwappableBotBroker(bot, {
    ...(opts.activityBus
      ? { onSubmitted: botOrderPublisher(bot.persona.id, opts.activityBus) }
      : {}),
    onOptionReadError: optionReadWarn(bot.persona.id),
    ...(opts.onSettled ? { onSettled: opts.onSettled } : {}),
  });
  return {
    personaName: bot.persona.name,
    broker,
    trader: new AutonomousTrader({
      persona: opts.trading.persona,
      broker,
      ...optionTraderConfig(broker),
      // The Banker's position-guidance suggestions (#3798 step 1) — recorded, never placed. Keyed
      // on the bot's own persona, not the roster's wrapper, which may not carry the field.
      ...guidanceTraderConfig(bot.persona, broker),
      risk: opts.trading.risk,
      // The mode the gate allows, and (hardcore) 90s between orders in a symbol instead of 5m.
      mode: tuning.mode,
      ...(tuning.cooldownMs !== undefined ? { cooldownMs: tuning.cooldownMs } : {}),
      // Durable cooldowns (slice 4): restored at construction, persisted on every order — dark
      // (both no-ops) unless SKYNET_BOTS_DB_PATH is set.
      ...(opts.botsStateDb
        ? {
            initialCooldowns: opts.botsStateDb.loadCooldowns(bot.persona.id),
            onCooldownSet: (symbol: string, at: number) =>
              opts.botsStateDb?.saveCooldown(bot.persona.id, symbol, at),
          }
        : {}),
      // Per-bot suspend (Mission Control, polled) composes with the kill switch/breakers: either
      // blocks the cycle, and the decision record carries the owner's reason verbatim.
      blockedReason: () => opts.controls.suspendedReason(bot.persona.id) ?? opts.blockedReason(),
      openBlockedReason: opts.openBlockedReason,
      // The owner's "stop opening, keep exits" and "watch only" (Settings card, polled — #6954
      // slice 5b): each read every cycle, each only ever narrows what the bot does.
      ownerHoldsOpens: () => opts.controls.opensHeldReason(bot.persona.id),
      watchOnly: () => opts.controls.watchOnly(bot.persona.id),
      // The ladder's rung rides every cycle's guards; its bottom rung closes this bot's shares book
      // (`safety` was built `actor: "bot"`; a member's never is). No reading yet leaves both off.
      riskTier: () => opts.safety.riskReading()?.tier,
      forceFlatten: () =>
        opts.safety.flattenRequired()
          ? `risk ladder: drawdown ${((opts.safety.riskReading()?.drawdownPct ?? 0) * 100).toFixed(1)}% — closing the book`
          : null,
      onFlattenGap: flattenGapWarn,
      onResult: (r) => {
        opts.safety.recordOrder();
        logResult(r);
      },
      onDecision: (r) => {
        if (r.halted) console.warn(`[HALTED] ${r.personaId}: ${r.halted} — no new positions`);
        opts.onDecision(r);
      },
      onObservationError: (personaId, error) =>
        console.warn(
          `[observe] ${personaId}: a dark playbook's reading failed, none recorded:`,
          error,
        ),
    }),
  };
}
