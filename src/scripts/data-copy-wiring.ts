import { copyIfDue } from "../../scripts/data-copy/nightly.mjs";
import { copyConfig, r2 } from "../../scripts/data-copy/r2.mjs";
import type { DataSource } from "../runtime/data-source.js";
import { dataRoot } from "../runtime/volume-guard.js";

const HOURLY_MS = 60 * 60_000;

/**
 * The nightly off-machine copy of the data disk (`scripts/data-copy/`), or one line saying why it is
 * off. Off until all five SKYNET_DATA_COPY_* secrets are set, and always off on offline fixtures. It
 * looks once an hour, so a failed night is retried an hour later rather than a day later.
 */
export function startDataCopy(
  env: Readonly<Record<string, string | undefined>>,
  mode: DataSource["mode"],
): (() => void) | undefined {
  const { config, reason } = copyConfig(env);
  if (mode !== "live" || !config) {
    console.log(`[data-copy] off — ${mode === "live" ? reason : "offline data source"}`);
    return undefined;
  }
  console.log("[data-copy] on — nightly, encrypted, 31 days kept");
  const store = r2(config);
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const { day, stored } = await copyIfDue({
        root: dataRoot(env),
        passphrase: config.passphrase,
        store,
      });
      if (stored) {
        const { files, bytes, storedBytes } = stored;
        console.log(`[data-copy] ${day}: ${files} files, ${bytes} bytes, stored as ${storedBytes}`);
      }
    } catch (e) {
      console.error("[data-copy] FAILED, retrying in an hour:", e instanceof Error ? e.message : e);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), HOURLY_MS);
  timer.unref();
  return () => clearInterval(timer);
}
