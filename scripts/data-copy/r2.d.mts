import type { CopyStore } from "./nightly.mjs";

export interface CopyConfig {
  account: string;
  bucket: string;
  keyId: string;
  keySecret: string;
  passphrase: string;
}
export function copyConfig(
  env: Readonly<Record<string, string | undefined>>,
): { config: CopyConfig; reason?: undefined } | { config?: undefined; reason: string };
export function authorization(request: {
  method: string;
  url: URL;
  headers: Record<string, string>;
  keyId: string;
  keySecret: string;
  region: string;
  service: string;
}): string;
export function r2(
  config: CopyConfig,
  seams?: { fetch?: typeof fetch; now?: () => Date },
): CopyStore & { get(name: string, file: string): Promise<void> };
