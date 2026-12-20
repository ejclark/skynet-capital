// Type surface for scripts/moneypenny/decision-callout.mjs (see index.d.mts for why scripts/ ships
// hand-written declarations instead of `allowJs`).
export const ERIC: string;
export const NEEDS_ERIC: string;
export const CALLOUT_GAP_MARKER: string;

export interface CalloutIssue {
  labels?: string[];
  body?: string | null;
}

export function missingDecisionCallout(issue?: CalloutIssue): boolean;

export function shouldPostCalloutGap(
  issue?: CalloutIssue & { comments?: (string | null)[] },
): boolean;

export interface LaneAskDetail {
  options?: { key: string; text: string; predicted?: boolean; confidence?: string }[];
  /** The prediction as written, when no option is flagged: "A (medium)". */
  predicted?: string;
  onSilence?: string;
  unblocks?: string;
  /** The ask's class, written as the `- Class:` sub-line. */
  cls?: string;
  /** What stays broken while he waits, with a date: the `- Cost of waiting:` sub-line (#9714). */
  cost?: string;
}
export const LANE_RECOVERY: string;
export function withLaneAsk(
  body: string | null | undefined,
  ask: string,
  url?: string,
  extra?: LaneAskDetail,
): string;
export function withoutLaneAsk(body: string | null | undefined): string;
export function askFromComments(
  comments?: readonly unknown[],
  opts?: { actor?: string; now?: number },
): { line: string; url?: string } | null;
export function writeIssueBody(
  number: number | string,
  body: string,
  opts?: {
    run?: (cmd: string, args: readonly string[]) => string;
    retry?: <T>(fn: () => T) => T;
  },
): void;
export function calloutGapComment(opts?: { actor?: string }): string;
