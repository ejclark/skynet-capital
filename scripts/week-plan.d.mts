// Type surface for scripts/week-plan.mjs (see moneypenny/index.d.mts for why scripts/ ships
// hand-written declarations instead of `allowJs`).

export type WeekPick = "first" | "week" | "later";

/** One rank.mjs row, the fields the proposal reads. */
export interface RankRow {
  number: number;
  title: string;
  cls: string;
  why: string;
  hand: boolean;
  kind: string;
  ready: boolean;
  readyHours: number | null;
  splitFirst: boolean;
  remainder: boolean;
}

export interface OpenIssue {
  number: number;
  title: string;
  labels?: ({ name: string } | string)[];
  created_at: string;
  pull_request?: unknown;
}

export interface WeekPlan {
  week: string;
  startsAt: string;
  endsAt: string;
  generatedAt: string;
  sha: string | null;
  lastWeek: { edition: string; headline: string } | null;
  calls: { number: number; title: string; days: number }[];
  callsTotal: number;
  queue: { total: number; ready: number };
  items: {
    number: number;
    title: string;
    kind: string;
    cls: string;
    ready: boolean;
    readyDays: number | null;
    why: string;
    suggestion: WeekPick;
    reason: string;
  }[];
}

export const READY_CARDS: number;
export const UNREADY_CARDS: number;
export const CALLS_SHOWN: number;
export function weekStart(nowMs: number, anchorIso: string): Date;
export function newsletterHeadline(
  name: string,
  text: string | null | undefined,
): { edition: string; headline: string } | null;
export function suggestionOf(row: Pick<RankRow, "cls" | "ready">): WeekPick;
export function buildWeekPlan(input: {
  rows: RankRow[];
  open: OpenIssue[];
  newsletter: { edition: string; headline: string } | null;
  nowMs: number;
  anchorIso: string;
  sha?: string | null;
}): WeekPlan;
export function main(args: string[], opts?: { root?: string; nowMs?: number }): WeekPlan;
