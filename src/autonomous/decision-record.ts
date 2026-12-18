import type { PlaybookObservation } from "../domain/playbook-observation.js";
import type { MarketContext, OrderIntent, OrderResult, PlaybookVerdict } from "../domain/types.js";
import type { GuardRefusal } from "../engine/guards.js";
import type { GuidanceSuggestion } from "./guidance-suggestion.js";

/**
 * The autonomy audit trail (Phase 0 of `docs/AUTONOMY-PLAN.md`). Every autonomous decision cycle —
 * whether it placed an order or merely OBSERVED — produces a `DecisionRecord`: the raw persona
 * intents, what the risk guards did to them, and what happened to each. This is the durable,
 * replayable record the readiness review, the kill-switch/breakers, and the observability view all
 * read from. Nothing about it depends on placing a real order, so the whole trail is exercised in
 * observe mode with no credential.
 */

/** What the trader did with a single guarded intent this cycle. `cooldown-skipped` = not sent this
 *  cycle: the symbol (an option's underlying) was ordered too recently, or an earlier order on it is
 *  still open at the broker — a share buy over an open buy, an option over a working order — or a
 *  share order on it filled while the cycle was deciding. */
type CycleAction = "placed" | "rejected" | "observed" | "cooldown-skipped";

export interface IntentOutcome {
  readonly intent: OrderIntent;
  readonly action: CycleAction;
  /** The broker result — present only when the order was actually submitted (placed/rejected). */
  readonly result?: OrderResult;
}

export interface DecisionRecord {
  /** Epoch ms the cycle was evaluated. */
  readonly at: number;
  readonly personaId: string;
  /** `observe` = decided and logged but placed nothing; `live` = orders were submitted. */
  readonly mode: "observe" | "live";
  /** Straight from `persona.decide` — before any risk clamping. */
  readonly rawIntents: readonly OrderIntent[];
  /** After `applyGuards` — what risk sizing left standing. */
  readonly guardedIntents: readonly OrderIntent[];
  /** Per guarded intent, what happened to it this cycle. */
  readonly outcomes: readonly IntentOutcome[];
  /** Set when the kill switch, an owner suspend or a circuit breaker held the cycle. Kill switch and
   *  suspends decide and place nothing. A breaker holds OPENS only (#6954 slice 3): the cycle ran,
   *  its exits were placed, and the opens it wanted carry the refusal `breaker-halt`. */
  readonly halted?: string;
  /**
   * The market state the persona actually reasoned over this cycle — the critical-path field
   * every signal-decay/MAE-MFE/regime-conditioning analytics measure blocks on
   * (`docs/plans/where-are-we-documenting-*.md`). Every cycle recorded without it is a
   * permanently unrecoverable observation, so this is captured even on a halted or quiet cycle.
   * Optional because records written before this field existed have none — that MUST render as
   * "not captured", never as an empty/synthetic context.
   */
  readonly context?: MarketContext;
  /**
   * Every raw intent the risk guards refused outright this cycle, with which rule fired —
   * `applyGuardsWithVerdicts`'s additive half. `rawIntents.length - guardedIntents.length` always
   * equals this array's length when both are present. Optional for the same backward-compat
   * reason as `context`: a record written before this field existed has none.
   */
  readonly refusals?: readonly GuardRefusal[];
  /**
   * Each playbook consulted this pass and what it concluded (#3687) — what lets a quiet cycle say
   * "S1-NVDA: no window" instead of just "nothing fired". Absent on a halted pass (nothing was
   * consulted), on a persona with no playbooks, and on records written before this existed.
   */
  readonly playbookVerdicts?: readonly PlaybookVerdict[];
  /**
   * What the dark playbooks on this persona would have done, newly or differently from the last
   * pass that said it (#5489) — would-be orders and the late-recovery level, in a type that is not
   * an order. Kept in the decision store beside the verdicts so the observed days can be scored;
   * absent when nothing moved, and never on the wire. Optional for the usual reason: records
   * written before this existed have none.
   */
  readonly playbookObservations?: readonly PlaybookObservation[];
  /**
   * The option writes the persona's position guidance would make this pass, placing nothing
   * (#3798 step 1, #4322) — in a type that is not an order, kept so slice 3 can score each at
   * expiry. Absent when none was due. Optional for the usual reason.
   */
  readonly guidanceSuggestions?: readonly GuidanceSuggestion[];
}

/** A place to persist decision records. Implementations must never throw on the write path. */
export interface AuditStore {
  record(entry: DecisionRecord): Promise<void>;
  list(personaId?: string): Promise<DecisionRecord[]>;
  /** `list` one record at a time, for a reader that must not hold the whole trail (the boot backfill). */
  stream?(personaId?: string): AsyncIterable<DecisionRecord>;
}
