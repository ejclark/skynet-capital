// Type surface for research-leg-due.mjs: scripts/ is plain ESM with `allowJs` off, so a spec that
// imports from it needs this.

export interface LegAnswer {
  readonly due: boolean;
  readonly reason: string;
  /** Set when a read failed; the answer is then always `due: true` and the line is a warning. */
  readonly failed?: boolean;
}

/** Pure: does this leg still need its session? Throws when either read is not a list. */
export function legDue(input: {
  id: string;
  openPrs: readonly number[];
  dueIds: readonly string[];
}): LegAnswer;

/** The open PRs on `research/<id>`. One REST read. */
export function openResearchPrs(id: string, opts?: { rest?: (path: string) => unknown }): number[];

/** The ids `event-scan --due` lists on a fresh `origin/main`, read in a throwaway worktree. */
export function dueOnFreshMain(opts?: {
  run?: (cmd: string, args: string[], opts?: { cwd?: string }) => string;
}): string[];

/** Impure: the leg's answer; any failure fails open. */
export function legDueNow(
  id: string,
  opts?: { openPrs?: (id: string) => number[]; dueIds?: () => string[] },
): LegAnswer;

export function main(
  argv: readonly string[],
  opts?: {
    look?: (id: string) => LegAnswer;
    log?: (line: string) => void;
    output?: (line: string) => void;
  },
): void;
