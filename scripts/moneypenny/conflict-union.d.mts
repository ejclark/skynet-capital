export interface Hunk {
  ours: string[];
  base: string[];
  theirs: string[];
}
export type Union =
  | { text: string; hunks: number; reason?: undefined }
  | { reason: string; text?: undefined };

export function parseDiff3(text: string): { clean?: string[]; hunk?: Hunk }[];
export function keepsAll(base: string[], side: string[]): boolean;
export function repeated(hunk: Hunk): string | null;
export function unionOf(
  sides: { ours: string; base: string; theirs: string },
  opts?: { proseOnly?: boolean; proseMin?: number },
): Union;
