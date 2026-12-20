// Type surface for the parts of labels.mjs a spec imports directly — same arrangement as
// index.d.mts: the scripts/ tree is plain ESM with `allowJs` off. Only what a spec needs is declared.

/** The attribution line every lane comment ends with. */
export const FOOTER: string;
/** The issue a claim-lease slug names (`feedback-12` / `plan-12` → 12), or null (#3960). */
export function issueNumberFromSlug(slug: unknown): number | null;
/** Put `in-progress` on or take it off an issue; best-effort, false on a failed write (#3960). */
export function setInProgress(number: number | null | undefined, add: boolean): boolean;
/** #8314: `session-held` on or off over REST — the one label write a cloud session has. */
export function setSessionHeld(number: number | null | undefined, add: boolean): boolean;
export function setLabelRest(
  number: number | null | undefined,
  name: string,
  add: boolean,
): boolean;

type PullLabel = string | { name?: string };
/** The issue shapes the pull rule reads: a REST row, an event payload's issue, or gh JSON. */
export interface PullableIssue {
  number?: number;
  state?: string;
  labels?: readonly PullLabel[];
  /** GitHub's dependency summary; `blocked_by` counts OPEN blockers. Absent reads as unblocked. */
  issue_dependencies_summary?: { blocked_by?: number };
}
/** `interactive: true` only from a live session's pull — it may take a `needs-session` issue (#5236). */
export interface PullOptions {
  interactive?: boolean;
  /** Issue → the open platter PR whose body closes it (#6191); refused when present. */
  boardedOn?: ReadonlyMap<number, number>;
}
/** Why an automated puller may not start this issue (first failing rule), or null (#4393). */
export function notPullableReason(
  issue: PullableIssue | null | undefined,
  opts?: PullOptions,
): string | null;
/** Does an answer that clears an ask also put `ready` on (#7939 slice 2, #9714 slice 2)? */
export function readiesFor(
  issue: PullableIssue | null | undefined,
  answer: { kind: string } | null | undefined,
): boolean;
/** `notPullableReason`'s rule with the reason coded, for the board's "Waiting on" field (#6871). */
export type NotPullableCode =
  | "no-issue"
  | "closed"
  | "no-ready"
  | "parked"
  | "in-progress"
  | "needs-session"
  | "platter"
  | "blocked";
export function notPullable(
  issue: PullableIssue | null | undefined,
  opts?: PullOptions,
): { code: NotPullableCode; text: string } | null;
/** Why issue `n` may not be pulled because an open platter closes it, or null (#6191). */
export function boardedReason(
  n: number | undefined,
  boardedOn?: ReadonlyMap<number, number>,
): string | null;
/** The board's Ready column: open, `ready`, buildable, not `in-progress`, no open blocker (#4393). */
export function pullable(issue: PullableIssue | null | undefined, opts?: PullOptions): boolean;
/** The labels that each say "this waits on someone" — nothing builds an issue carrying one. */
export const PARKING_LABELS: readonly string[];

/** A registered label: `managed` ones are applied by a lane; the rest are only named here. */
export interface LabelSpec {
  name: string;
  color: string;
  description: string;
  managed?: boolean;
}
export const LABELS: Record<string, LabelSpec>;
/** The labels this file applies and therefore provisions on GitHub. */
export const MANAGED_LABELS: readonly LabelSpec[];
/** `P0`–`P3`, in lane order. */
export const PRIORITY_LABELS: string[];
/** Every label name the repo speaks — what `issue-lint` and the seat registry validate against. */
export const LABEL_NAMES: readonly string[];
