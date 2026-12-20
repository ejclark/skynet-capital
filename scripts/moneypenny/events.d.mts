// Type surface for events.mjs — same arrangement as code-lines.d.mts and plan-closure-scan.d.mts:
// the scripts/ tree is plain ESM with `allowJs` off, so a spec that imports from it needs this
// rather than a repo-wide loosening. Only the exports a spec consumes are declared.

import type { WorkMode } from "./work-mode.d.mts";

/** One row of `event-scan.mjs --due`, narrowed to the fields dispatch ordering actually reads. */
export interface DueEvent {
  readonly id: string;
  readonly impact: string;
  readonly daysUntil: number;
  readonly reason: string;
  /** event-scan.mjs's stuck-due clock (#8782): the first day of the current DUE streak, and its
   *  length in days, today included. Absent on rows from an older scan. */
  readonly dueSince?: string;
  readonly dueDays?: number;
  readonly [key: string]: unknown;
}

/**
 * The dispatch ceiling from research-dispatch-budget.json (#2946). Throws on a missing or
 * non-positive-integer `maxPerTick` — this gate fails closed, because an uncapped research batch
 * is the failure it exists to prevent.
 */
export function loadDispatchCap(file?: string): number;

/**
 * Pure: the research ceiling for the position the work spigot's dial is on (#3960 slice 2).
 * `normal` reads the budget file, so today's behavior is unchanged; every other position reads its
 * own `researchPerTick`. A mode with no usable number is 0, never unlimited.
 */
export function researchCapFor(mode: WorkMode | null | undefined, budgetCap?: number): number;

/**
 * Impure: read the daily research pass (#9709) and the dial, and return this tick's ceiling — 0
 * outside the window or once the day's pass ran, else the dial's number, held to the daily cap at
 * `normal`. Announces the position and any override of the budget file's number on stderr.
 */
export function researchCapNow(
  readMode?: () => WorkMode,
  budgetCap?: number,
  readPass?: () => { readonly open: boolean },
): number;

/**
 * Which due events actually get researched this run: drop anything whose `research/<id>` branch
 * already has an open PR, rank the rest (close-outs and first coverage by slack; pulses by campaign
 * relevance — a row's `campaigns`, #6949 criterion 5 — then impact, then proximity), and return at
 * most `cap` of them. The remainder is deferred, not dropped, and reported on stderr.
 */
export const STUCK_DUE_DAYS: number;
export function stuckDueWarnings(
  dueEvents?: readonly DueEvent[],
  dispatched?: readonly DueEvent[],
  inFlight?: ReadonlySet<string>,
  eligible?: readonly DueEvent[],
  cap?: number,
): string[];
export function dueForResearch<T extends DueEvent>(
  dueEvents?: readonly T[],
  openPrHeads?: readonly string[],
  cap?: number,
): T[];

/**
 * The push sweep's whole intent list: receipt issues for never-assessed events, the receipt and
 * shipped closes, the dropped-remainder relay, then the assignment lane — which is filtered against
 * the closes this same tick already decided, so a shipped-but-still-labelled issue is never asked
 * about and closed in one run (#3818 slice 5).
 */
export function routeSweep(deps?: Record<string, unknown>): Record<string, unknown>[];
