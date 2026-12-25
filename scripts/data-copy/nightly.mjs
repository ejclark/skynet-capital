// One night's copy: make it, prove it opens, then store it.
//
// Thirty-one slots, one per day of the month, each overwritten a month later. So nothing here ever
// deletes, and if the job stops, the last month of copies stays where it is.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readCopy, writeCopy } from "./archive.mjs";

/** 08:00 UTC is 2 or 3 AM in Chicago: after the trading day, before the next. */
export const COPY_HOUR_UTC = 8;

/** The stored name for a day of the month: `dashboard/day-07.skycopy`. */
export const slotFor = (day) => `dashboard/day-${day.slice(-2)}.skycopy`;

/**
 * Make tonight's copy if it is due and not already stored. Storage is what remembers, so a restart
 * after a deploy neither repeats a copy nor forgets one. Returns what was stored, or why nothing was.
 */
export async function copyIfDue({ root, passphrase, store, now = new Date() }) {
  const day = now.toISOString().slice(0, 10);
  if (now.getUTCHours() < COPY_HOUR_UTC) return { day, skipped: "too early" };
  if ((await store.dayOf(slotFor(day))) === day) return { day, skipped: "already stored" };
  const scratch = await mkdtemp(join(tmpdir(), "nightly-copy-"));
  try {
    const file = join(scratch, "copy");
    const made = await writeCopy({ root, out: file, passphrase, made: now });
    await readCopy({ file, passphrase }); // a copy that doesn't open never replaces one that does
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    await store.put(slotFor(day), file, { sha256: hash.digest("hex"), day });
    return { day, stored: { ...made, storedBytes: (await stat(file)).size } };
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
