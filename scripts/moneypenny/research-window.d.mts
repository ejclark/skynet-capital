// Type surface for research-window.mjs (#9709) — same arrangement as events.d.mts: scripts/ is plain
// ESM with `allowJs` off, so a spec that imports from it needs this.

import type { WorkMode } from "./work-mode.d.mts";

export const WINDOW_OPENS_UTC_HOUR: number;
export const WINDOW_HOURS: number;
export const DAILY_PASS_AT_NORMAL: number;
export const RESEARCH_JOB_NAME: string;

export interface ResearchPass {
  readonly open: boolean;
  readonly reason: string;
  /** Set when the run-list read failed; the pass is closed and the notice is a warning. */
  readonly failed?: boolean;
}

/** Pure: the window `nowMs` falls in (epoch ms), or null outside it. */
export function windowFor(nowMs: number): { start: number; end: number } | null;

/** Pure: a job list holds a research leg that ran or waits to run (skipped jobs do not count). */
export function hasResearchLeg(
  jobs: readonly { name?: string; conclusion?: string | null }[] | null | undefined,
): boolean;

/** Impure: did any dispatch run of the events workflow since `startIso` start a research leg? */
export function passRanSince(
  startIso: string,
  opts?: { rest?: (path: string) => unknown },
): boolean;

/** Pure: may this tick dispatch research? `ran` is read only inside the window. */
export function researchPass(nowMs: number, ran: (startIso: string) => boolean): ResearchPass;

/** Impure: this tick's pass, announced on stderr. */
export function researchPassNow(opts?: {
  now?: number;
  ran?: (startIso: string) => boolean;
}): ResearchPass;

/** Pure: the pass size for the dial's position — the daily cap at `normal`, the dial's own number
 *  elsewhere, never above `cap`. */
export function dailyPassCap(
  mode: Pick<WorkMode, "position"> | null | undefined,
  cap: number,
): number;
