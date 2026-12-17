// Type surface for scripts/moneypenny/projects-readme.mjs — the board's README and short
// description, written by projects-setup.mjs (#6871 slice 6). The scripts/ tree is plain ESM with
// `allowJs` off (see index.d.mts).
export const SHORT_DESCRIPTION: string;

export function projectReadme(): string;

export function readmeEdit(current?: {
  readme?: string | null;
  shortDescription?: string | null;
}): string[] | null;
