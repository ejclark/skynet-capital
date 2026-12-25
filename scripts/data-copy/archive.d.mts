export interface CopySummary {
  made: string;
  files: number;
  bytes: number;
}
export function filesUnder(root: string): Promise<string[]>;
export function writeCopy(options: {
  root: string;
  out: string;
  passphrase: string;
  made?: Date;
}): Promise<CopySummary>;
export function readCopy(options: {
  file: string;
  passphrase: string;
  out?: string;
}): Promise<CopySummary>;
