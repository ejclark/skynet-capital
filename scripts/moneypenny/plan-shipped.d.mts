// Type surface for plan-shipped.mjs — same arrangement as plan-close.d.mts: the scripts/ tree is
// plain ESM with `allowJs` off, so a TypeScript importer needs this.

/** A REST timeline row, as far as the rule reads one: a `cross-referenced` PR or a `commented`. */
export interface TimelineRow {
  readonly event?: unknown;
  readonly body?: unknown;
  readonly author_association?: unknown;
  readonly user?: { login?: unknown } | null;
  readonly source?: {
    issue?: {
      number?: number;
      body?: string | null;
      repository?: { full_name?: string } | null;
      repository_url?: string;
      pull_request?: { merged_at?: string | null };
    };
  };
}

export interface ShippedRecord {
  /** Sub-issues closed `completed`. */
  readonly builtSlices?: number;
  /** Merged PRs that say they are a slice of the plan. */
  readonly slicePrs?: readonly number[];
  /** The trusted state block's done-slice labels. */
  readonly doneSlices?: readonly string[];
}

export const TRUSTED_BOTS: Set<string>;
export function trustedAuthor(comment: unknown): boolean;
export function countBuiltSlices(subIssues?: readonly unknown[] | null): number;
export function mergedSlicePrs(timeline: readonly TimelineRow[] | undefined, n: number): number[];
export function trustedDoneSlices(comments?: readonly TimelineRow[] | null): string[];
export function planShipped(record?: ShippedRecord | null): boolean;
