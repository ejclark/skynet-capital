// Type surface for scripts/moneypenny/silence-default.mjs (see index.d.mts).
import type { LedgerRow, ReplyComment } from "./answer-readback.mjs";
import type { AskItem } from "./ask-parse.mjs";

export const SILENCE_MARKER: string;

export interface SilenceFacts {
  spokeLast?: boolean;
  applied?: boolean;
}
export interface SilencePick {
  item: number;
  key: string;
}
export type SilenceVerdict =
  | { applies: true; picks: SilencePick[]; date: number }
  | { applies: false; why: string };
export interface SilenceIssue {
  number: number;
  title?: string;
  body?: string | null;
  state?: string;
  labels?: (string | { name?: string })[];
  pull_request?: unknown;
}
export interface SilenceIntent {
  kind: "silence-eric";
  number: number;
  title?: string;
  criterion: 1;
  why: string;
  said: string;
  body: string;
  ready: boolean;
}

export function silenceFacts(comments?: readonly ReplyComment[]): Required<SilenceFacts>;
export function silenceDefault(
  issue: SilenceIssue | null | undefined,
  opts?: { now?: number; facts?: SilenceFacts },
): SilenceVerdict | null;
export function silenceRows(input: {
  number: number;
  title?: string;
  items: AskItem[];
  picks: SilencePick[];
  date: number;
  now?: number;
}): LedgerRow[];
export function silenceComment(input: {
  items: AskItem[];
  picks: SilencePick[];
  date: number;
  rows: LedgerRow[];
}): string;
export function silenceIntent(
  issue: SilenceIssue,
  found: { picks: SilencePick[]; date: number },
  now?: number,
): SilenceIntent;
export function executeSilence(
  intent: { number: number; body?: string; said?: string; ready?: boolean },
  deps?: {
    run?: (cmd: string, args: readonly string[]) => string;
    retry?: <T>(fn: () => T) => T;
    read?: (path: string) => SilenceIssue | null;
    rest?: (path: string) => ReplyComment[];
    now?: number;
  },
): string;
