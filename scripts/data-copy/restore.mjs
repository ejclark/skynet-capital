#!/usr/bin/env node
// Bring a copy back, or just prove it would come back.
//
//   node scripts/data-copy/restore.mjs --day 25                    download that day's copy and check it
//   node scripts/data-copy/restore.mjs --day 25 --out ./restored   the same, and write the files there
//   node scripts/data-copy/restore.mjs --file x.skycopy [--out …]  a copy already downloaded by hand
//
// Needs Node and SKYNET_DATA_COPY_PASSPHRASE; `--day` needs the four storage settings too. It only
// ever writes a new folder. It never touches the live disk: docs/DEPLOY.md has that part.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { readCopy } from "./archive.mjs";
import { slotFor } from "./nightly.mjs";
import { copyConfig, r2 } from "./r2.mjs";

const { values } = parseArgs({
  options: { day: { type: "string" }, file: { type: "string" }, out: { type: "string" } },
});
const scratch = await mkdtemp(join(tmpdir(), "restore-copy-"));
try {
  let { file } = values;
  if (!file) {
    if (!/^\d{1,2}$/.test(values.day ?? "")) throw new Error("say which: --day 25 or --file x");
    const { config, reason } = copyConfig(process.env);
    if (!config) throw new Error(`storage is ${reason}`);
    file = join(scratch, "copy");
    await r2(config).get(slotFor(values.day.padStart(2, "0")), file);
  }
  const passphrase = process.env.SKYNET_DATA_COPY_PASSPHRASE;
  if (!passphrase) throw new Error("SKYNET_DATA_COPY_PASSPHRASE is not set");
  const { made, files, bytes } = await readCopy({ file, passphrase, out: values.out });
  console.log(`good copy from ${made}: ${files} files, ${bytes} bytes, every one matches`);
  if (values.out) console.log(`restored into ${values.out}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await rm(scratch, { recursive: true, force: true });
}
