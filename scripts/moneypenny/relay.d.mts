// Type surface for relay.mjs — same arrangement as burst-alarm.d.mts: the scripts/ tree is plain
// ESM with `allowJs` off, so a spec that imports from it needs this.

export interface ClosedWithRemainder {
  readonly number: number;
  readonly title?: string;
  readonly labels?: readonly (string | { name?: string })[];
  readonly closedAt?: string | null;
  readonly stateReason?: string | null;
  readonly state?: string;
  /** REST timeline rows, trimmed — present only when `gatherRelayDeps` read them. */
  readonly timeline?: readonly TimelineRow[];
}

export interface TimelineRow {
  readonly event?: string;
  readonly created_at?: string;
  readonly body?: string;
  /** A comment's author, kept so `shippedCloseCites` reads only a trusted one (#9020). */
  readonly author_association?: string;
  readonly user?: { readonly type?: string };
  readonly source?: {
    readonly issue?: {
      readonly number: number;
      readonly body?: string | null;
      readonly pull_request?: { readonly merged_at?: string | null };
    };
  };
}

export interface RelayIntent {
  readonly kind: "relay-remainder";
  readonly source: number;
  readonly sourceTitle?: string;
  readonly title: string;
  readonly labels: string[];
  readonly clearLabels: string[];
  readonly body: string;
  readonly sourceComment: string;
}

/** #6888: the closing PR built the remainder, so the label comes off instead of being relayed.
 *  #9020: or the closing comment said it already shipped — then `builtBy` is null. */
export interface ClearBuiltIntent {
  readonly kind: "relay-clear-built";
  readonly source: number;
  readonly builtBy: number | null;
  /** What shipped it, as written: `#6012`, or the closing comment's `#8129` / commit sha. */
  readonly cited: string;
  readonly clearLabels: string[];
  readonly sourceComment: string;
}

export const REMAINDER_LABELS: string[];
export const RELAY_KINDS: ReadonlySet<string>;
export const RELAY_FROM: string;
export const RELAY_CAP: number;
export const CLOSE_WINDOW_MS: number;

export function relayTitle(number: number, title?: string): string;
export function remainderLabels(labels?: readonly (string | { name?: string })[]): string[];
export function relayLabels(labels?: readonly (string | { name?: string })[]): string[];
export function notRelayableReason(
  issue: ClosedWithRemainder | null | undefined,
  opts?: { relayFrom?: string; backfill?: boolean },
): string | null;
export function finalSliceBy(issue: ClosedWithRemainder | null | undefined): number | null;
export function shippedCloseCites(issue: ClosedWithRemainder | null | undefined): string | null;
export function routeRelay(deps?: {
  closedWithRemainder?: readonly ClosedWithRemainder[];
  openIssueTitles?: readonly string[];
  relayFrom?: string;
  relayCap?: number;
  backfill?: boolean;
}): (RelayIntent | ClearBuiltIntent)[];
export function relayBody(issue: ClosedWithRemainder): string;
export function sourceCommentBody(issue: ClosedWithRemainder): string;
export function builtCommentBody(issue: ClosedWithRemainder, builtBy: number): string;
export function shippedCloseCommentBody(issue: ClosedWithRemainder, cited: string): string;
export function gatherRelayDeps(opts?: {
  read?: (path: string) => readonly Record<string, unknown>[];
  labels?: readonly string[];
  /** The backoff between retries of a GitHub 5xx — a spec passes a no-op. */
  sleep?: (ms: number) => void;
  relayFrom?: string;
  backfill?: boolean;
}): ClosedWithRemainder[];
export function executeRelay(
  intent: RelayIntent | ClearBuiltIntent,
  opts?: {
    run?: (cmd: string, args: readonly string[]) => string;
    ensure?: (label: { name: string }) => void;
    /** Re-reads the source issue under the lease — a spec passes a fake. */
    read?: (path: string) => { labels?: readonly (string | { name?: string })[] } | null;
    /** `withAskLease`'s lease; the router passes it, the by-hand CLI does not. */
    lease?: {
      claim: (slug: string) => { claimed: boolean; reason?: string };
      release: (slug: string) => void;
    } | null;
  },
): string;
