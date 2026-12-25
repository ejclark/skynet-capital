import type { ResearchSuccessor } from "./research-pr-sweep.mjs";

export interface MergedFile {
  path: string;
  mode: string;
  text: string;
}
export type Superseded = {
  kind: "superseded";
  eventId: string;
  prAssessed: string;
  mainAssessed: string;
};
export type Decision =
  | { kind: "clean" }
  | Superseded
  | { kind: "union"; tree: string; files: MergedFile[] }
  | { kind: "session"; reason: string };
type Sides = { head: string; main: string };
type Stages = Partial<Record<1 | 2 | 3, { mode: string; oid: string }>>;
type Pr = {
  draft?: boolean;
  user?: { type?: string } | null;
  body?: string | null;
  labels?: { name?: string }[];
  base?: { ref?: string; repo?: { full_name?: string } };
  head?: { ref?: string; repo?: { full_name?: string } | null };
};

/** Does a workflow script compile? It is never run. */
export function parses(source: string): boolean;
/** The newest pulse a session logged between two readings of one ledger; a screen's row is not one. */
export function newPulse(before: string | null, after: string | null): string | null;
export function refusalFor(
  path: string,
  stages: Stages,
  protectedRules: ReadonlyArray<{ pattern: string; why: string }>,
): string | null;
export function decideConflict(opts: { cwd: string; branch: string } & Sides): Decision;
export function commitUnion(
  opts: { cwd: string; branch: string; tree: string; files: MergedFile[] } & Sides,
): string;
export const COMMENTS: {
  clean: () => string;
  union: (d: { files: { path: string }[]; sha: string }) => string;
  superseded: (d: Omit<Superseded, "kind"> & { successor: ResearchSuccessor | null }) => string;
};
export function outOfScope(pr: Pr): string | null;
export function conflictFirst(
  number: number,
  opts?: {
    dryRun?: boolean;
    rest?: (path: string) => unknown;
    run?: (cmd: string, args: string[]) => string;
    decide?: (opts: { cwd: string; branch: string } & Sides) => Decision;
    sides?: (number: number, run: (cmd: string, args: string[]) => string) => Sides;
    merge?: typeof commitUnion;
  },
): { session: boolean; line: string };
