/**
 * THE DOCK'S REMEMBERED POSTURE — the pane's size and whether it is folded away, kept per browser
 * in `localStorage` (best-effort; `moneypenny.ts` reads them at store creation and writes on change).
 */

/** Where the pane's size is remembered: a per-browser convenience, never state that must persist. */
export const EXPANDED_KEY = "mp-dock-expanded";
export function readExpanded(): boolean {
  try {
    return globalThis.localStorage?.getItem(EXPANDED_KEY) === "1";
  } catch {
    return false;
  }
}
export function writeExpanded(on: boolean): void {
  writeFlag(EXPANDED_KEY, on);
}
/** Where "minimized" is remembered (#7933) — the same per-browser convenience as the size. */
export const MINIMIZED_KEY = "mp-dock-minimized";
export function readMinimized(): boolean {
  try {
    // never both: a remembered expanded pane wins over a stale minimized flag
    return !readExpanded() && globalThis.localStorage?.getItem(MINIMIZED_KEY) === "1";
  } catch {
    return false;
  }
}
export function writeFlag(key: string, on: boolean): void {
  try {
    globalThis.localStorage?.setItem(key, on ? "1" : "0");
  } catch {
    // a private window or blocked storage: the size simply is not remembered
  }
}
