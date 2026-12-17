// Type surface for plan-close.mjs — same arrangement as relay.d.mts: the scripts/ tree is plain ESM
// with `allowJs` off, so a spec that imports from it needs this.

type LabelLike = string | { name?: string };

export interface PlanIssue {
  readonly number: number;
  readonly title?: string;
  readonly body?: string | null;
  readonly labels?: readonly LabelLike[];
  readonly sub_issues_summary?: { total?: number; completed?: number };
  readonly heldNoted?: boolean;
  /** How many sub-issues closed `completed` — set by `gatherPlanCloseDeps` on a closable plan. */
  readonly builtSlices?: number;
  /** Merged PRs that say they are a slice of this plan — read only when `builtSlices` is 0 (#9082). */
  readonly slicePrs?: readonly number[];
  /** The state block's done-slice labels — read only when `builtSlices` is 0 and no slice PR shows. */
  readonly doneSlices?: readonly string[];
}

export interface TimelineRowLike {
  readonly event?: string;
  readonly source?: {
    issue?: {
      number?: number;
      body?: string | null;
      pull_request?: { merged_at?: string | null };
    };
  };
}

export interface CommentLike {
  readonly user?: { login?: string };
  readonly author_association?: string;
  readonly body?: string;
}

export type PlanCloseReason = "completed" | "not_planned";

export interface SubIssueLike {
  readonly state?: string;
  readonly state_reason?: string | null;
}

export type PlanCloseVerdict =
  | { action: "skip"; why: string }
  | { action: "close"; why: string[]; reason: PlanCloseReason }
  | { action: "hold"; why: string[]; unchecked: string[] };

export interface PlanCloseIntent {
  readonly kind: "close-plan" | "hold-plan-close";
  readonly issueNumber: number;
  readonly title?: string;
  readonly reason?: PlanCloseReason;
  readonly body: string;
}

export const HELD_MARKER: string;
export const HOLD_LABELS: string[];
export const PLAN_CLOSE_CAP: number;

export function uncheckedCriteria(body?: string | null): string[];
export function planCloseVerdict(issue: PlanIssue | null | undefined): PlanCloseVerdict;
export function routePlanClose(deps?: {
  openPlans?: readonly PlanIssue[];
  planCloseCap?: number;
}): PlanCloseIntent[];
export function heldAlreadyNoted(
  comments?: readonly { user?: { login?: string }; body?: string }[],
): boolean;
export function countBuiltSlices(subIssues?: readonly SubIssueLike[]): number;
export function mergedSlicePrs(
  timeline: readonly TimelineRowLike[] | undefined,
  n: number,
): number[];
export function gatherPlanCloseDeps(
  open?: readonly PlanIssue[],
  opts?: {
    readComments?: (number: number) => readonly CommentLike[];
    readSubIssues?: (number: number) => readonly SubIssueLike[];
    readTimeline?: (number: number) => readonly TimelineRowLike[];
  },
): PlanIssue[];
export function executePlanClose(
  intent: PlanCloseIntent,
  opts?: { run?: (cmd: string, args: string[]) => string },
): string;
