export interface FlyctlAsset {
  name: string;
  sha256: string;
  url: string;
}

export type FetchLike = (
  url: string,
  init?: { redirect?: "follow" },
) => Promise<{ ok: boolean; status: number; arrayBuffer(): Promise<ArrayBuffer> }>;

export const FLYCTL_VERSION: string;
export const ASSETS: Record<string, { name: string; sha256: string }>;
export const INSTALL_DIR: string;
export const RETRY_WAITS_MS: number[];

export function assetFor(platform: string, arch: string, version?: string): FlyctlAsset;
export function isPinnedVersion(output: unknown, version?: string): boolean;
export function isRetryable(failure: { kind: string; status?: number }): boolean;
export function download(
  asset: FlyctlAsset,
  deps: {
    fetchImpl?: FetchLike;
    sleep: (ms: number) => Promise<void>;
    waits?: number[];
    log: (line: string) => void;
  },
): Promise<Buffer>;
export function install(options: {
  dir: string;
  platform?: string;
  arch?: string;
  asset?: FlyctlAsset;
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  waits?: number[];
  log?: (line: string) => void;
}): Promise<{ source: "cache" | "download" }>;
