// Type surface for dial-tap.mjs — same arrangement as work-mode.d.mts.
import type { Exec, WorkModeConfig } from "./work-mode.mjs";

export interface DialIntent {
  readonly kind: "route-dial";
  readonly issueNumber: number;
  readonly label: string;
  /** The webhook's sender, read when GitHub does not list the label event (#9770). */
  readonly actor?: string;
  /** The sender's login when it is a bot (an app's write), else null. */
  readonly app?: string | null;
}

export interface LabelEvent {
  readonly label: string;
  readonly createdAt: string;
  readonly actor?: string;
  readonly app?: string | null;
}

export interface DialComment {
  readonly body?: string;
  readonly createdAt?: string;
  readonly author_association?: string;
  readonly user?: { type?: string };
}

export function routeDial(ctx: {
  eventName?: string;
  action?: string;
  payload?: {
    label?: { name?: string };
    issue?: { number?: number };
    sender?: { login?: string; type?: string };
  };
}): DialIntent[];

export function planDialTap(opts: {
  label: string;
  labels?: readonly string[];
  events?: readonly LabelEvent[];
  comments?: readonly DialComment[];
  config: WorkModeConfig;
  sender?: { actor?: string; app?: string | null };
  now?: number;
}): { remove: string[]; comment: string | null; why: string };

export function executeDialTap(
  intent: DialIntent,
  deps?: { exec?: Exec; config?: WorkModeConfig; now?: number },
): string;

export function executeDialTidy(
  intent: {
    readonly kind: "tidy-ended-dial";
    readonly issueNumber: number;
    readonly label: string;
  },
  deps?: { exec?: Exec; config?: WorkModeConfig; now?: number },
): string;
