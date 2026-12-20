// Type surface for feedback-guard.mjs — the scripts/ tree is plain ESM with `allowJs` off, so a
// spec that imports from it needs this rather than a repo-wide tsconfig loosening for one file
// (see scripts/moneypenny/index.d.mts, the pattern this mirrors).
import type { StallDiagnosis } from "./stall-diagnosis.mjs";

export interface GuardIssue {
  state?: string;
  labels?: Array<{ name?: string }>;
  comments?: Array<{ body?: string; createdAt?: string; author?: { login?: string } }>;
  commentCount?: number;
  /** #3959 slice 1: on a reply-resumed run, the timestamp silence is measured from. */
  since?: string;
}
export interface GuardResult {
  visible: boolean;
  handedOff?: boolean;
  /** #3959 slice 1: the build ended on `needs-info`, so the caller releases its lease. */
  waitingOnMember?: boolean;
  /** #9091: a stall the lane retries — no ask; `ready` stays on and the sweep builds it after the lease. */
  retry?: boolean;
  /** #9714 slice 3: on a repeat stall, the diagnosed cause (stall-diagnosis.mjs). */
  cause?: StallDiagnosis["cause"];
}

/** Did this build leave something a member (or Eric) could actually see? */
export function visibleOutcome(issue?: GuardIssue, hasMatchingPR?: boolean): boolean;
/** Did this build hand its remainder to an interactive session? (#1357) */
export function interactiveHandoff(issue?: GuardIssue): boolean;
/** #9091: the run URLs of this guard's earlier stall comments on the issue, oldest first. */
export function priorStallRuns(comments?: GuardIssue["comments"]): string[];
/** #9091: the baseline signal 3 counts from — the newest stall comment when later than `since`. */
export function silenceSince(comments?: GuardIssue["comments"], since?: string): string | undefined;
/** The comment this guard posts when it catches a silent stall; `earlier` empty = a first stall. */
export function stallGuardComment(
  issueNumber: number,
  runUrl?: string,
  earlier?: string[],
  diagnosis?: StallDiagnosis | null,
): string;
/** Read what happened to this issue after a build attempt; comment if silent; a repeat stall is diagnosed, then retried or labelled needs-session (#9714). */
export function guardFeedbackOutcome(
  issueNumber: number | string,
  runUrl?: string,
  since?: string,
  opts?: {
    run?: (cmd: string, args: readonly string[]) => string;
    ensure?: (label: unknown) => unknown;
    /** The session's claude-execution-output.json text; "" when the build step never ran. */
    execution?: () => string;
  },
): GuardResult;
