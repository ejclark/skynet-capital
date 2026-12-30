// Type surface for slot-wait.mjs — same arrangement as research-window.d.mts.

export const LEG_LOOKBACK_DAYS: number;

export interface ResearchLeg {
  readonly id: string;
  readonly reason: string;
  /** Epoch ms the leg's run was created. */
  readonly at: number;
  readonly done: boolean;
}

export interface QuietReceipt {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly quietDays: number;
  readonly createdAt: string;
}

export function parseLeg(name: string | null | undefined): { id: string; reason: string } | null;

/** Pure: is this receipt only waiting for a slot in the daily pass? */
export function isWaitingForSlot(
  receipt: Pick<QuietReceipt, "id" | "createdAt">,
  legs: readonly ResearchLeg[],
  nowMs: number,
  staleAfterDays?: number,
): boolean;

/** Impure: every research leg since `sinceMs`. Throws on a failed or partial read. */
export function legsSince(
  sinceMs: number,
  opts?: { rest?: (path: string) => unknown },
): ResearchLeg[];

/** Impure: the receipts the stall audit should still judge. */
export function withoutSlotWaits<T extends QuietReceipt>(
  receipts: readonly T[],
  nowMs: number,
  opts?: {
    alreadyFlagged?: readonly number[];
    staleAfterDays?: number;
    readLegs?: (sinceMs: number) => ResearchLeg[];
    log?: (line: string) => void;
  },
): T[];
