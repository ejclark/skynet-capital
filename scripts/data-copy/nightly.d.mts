// Type surface for what src/ and the spec import: scripts/ is plain ESM with `allowJs` off.
export interface CopyStore {
  put(name: string, file: string, meta: { sha256: string; day: string }): Promise<void>;
  dayOf(name: string): Promise<string | undefined>;
}
export interface CopyResult {
  day: string;
  skipped?: string;
  stored?: { made: string; files: number; bytes: number; storedBytes: number };
}
export const COPY_HOUR_UTC: number;
export function slotFor(day: string): string;
export function copyIfDue(options: {
  root: string;
  passphrase: string;
  store: CopyStore;
  now?: Date;
}): Promise<CopyResult>;
