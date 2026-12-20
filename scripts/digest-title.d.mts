// Type surface for scripts/digest-title.mjs (see moneypenny/index.d.mts for why scripts/ ships
// hand-written declarations instead of `allowJs`).

/** The title's length limit (#9713). */
export const TITLE_MAX: number;
/** The numbered items under `## Needs you`, as plain words. */
export function needsYouItems(text: string): string[];
/** The first bullet under `## Headlines` (the week-so-far line skipped), as plain words, or null. */
export function topHeadline(text: string): string | null;
/** "nothing needs you" · "1 ask needs you" · "N asks need you". */
export function asksPhrase(count: number): string;
/** `docs(digest): MM-DD, <asks>, <top headline>`, within TITLE_MAX. `date` is YYYY-MM-DD. */
export function digestTitle(text: string, date: string): string;
/** The PR body's first line: the Needs-you count with the first ask. */
export function digestLead(text: string): string;
/** A digest PR's title and first body line against the generated ones; `[]` when both match. */
export function checkDigestPr(input: {
  title: string;
  body: string;
  text: string;
  date: string;
}): string[];
