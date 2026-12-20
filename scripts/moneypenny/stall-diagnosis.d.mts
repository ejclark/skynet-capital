// Type surface for stall-diagnosis.mjs (#9714 slice 3): the scripts/ tree is plain ESM with
// `allowJs` off, so a spec that imports from it needs this (the feedback-guard.d.mts pattern).
export interface StallDiagnosis {
  cause: "not-run" | "limit" | "turns" | "error" | "quiet";
  why: string;
  evidence: string[];
  words: string;
  act: "retry" | "session";
}
export const EXECUTION_FILE: string;
/** The session's output text from the job's temp dir, or "" when it is missing. */
export function readExecutionOutput(dir?: string): string;
/** Why a feedback build went silent, and whether the lane retries or hands it to a session. */
export function diagnoseStall(text: string, opts?: { earlier?: number }): StallDiagnosis;
/** The diagnosis as comment lines. */
export function diagnosisLines(d: StallDiagnosis, issueNumber: number): string[];
