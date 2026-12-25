// IS THIS LEG STILL WORTH A SESSION? One free look, taken inside each `build-events` matrix leg of
// moneypenny-events.yml, before the Claude session starts.
//
// WHY. "Due" is decided when a tick lists its legs; the session starts later, and other ticks'
// legs move in that gap. The prompt has Claude run `event-scan.mjs --due` itself and stop when its
// event is gone, so the answer was always one paid session away, and a session that missed the race
// wrote the same pulse twice. Measured on the 446 finished sessions of 2026-12-06..20: 150 started
// while a `research/<id>` PR for their own event was already open, every one of those PRs under 2h
// old. They cost $94 of the lane's $333 (imputed, not a charge), and 49 of them went on to open a
// second PR for the event (#9183).
//
// WHAT #9709 CHANGED. Research now goes out in one pass a day (research-window.mjs), so ticks no
// longer race each other at `normal` and this should rarely say no. It is the net for what that
// window does not hold: a re-run, two ticks inside one minute, or the pass being reverted.
//
// THE TWO LOOKS, in #6251's order: the open PR first, then the due list on a fresh `main`. A PR
// that merges between them is in the tree, and one still open is in the first answer. The tree is a
// throwaway worktree, so the checkout the session will use is never moved.
//
// FAILS OPEN, unlike the window and the ceiling. Those gate spend. This gates a session that has
// passed them, and research must still be collected, so a read that breaks runs the session, said
// as a `::warning::`. Only a clear "no" stops one.
//
//   node scripts/moneypenny/research-leg-due.mjs <event-id>
//       # prints one line; writes `due=true|false` to $GITHUB_OUTPUT. Always exits 0.
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isMain } from "../is-main.mjs";
import { ghRest, sh, withRetry } from "./gh.mjs";

/**
 * Pure: does this leg still need its session? `openPrs` are the numbers of the open PRs on
 * `research/<id>`; `dueIds` is what `event-scan --due` lists on a fresh main. Throws on a due list
 * that is not a list, so the caller fails open instead of reading "broken" as "nothing due".
 */
export function legDue({ id, openPrs, dueIds }) {
  if (!(Array.isArray(openPrs) && Array.isArray(dueIds)))
    throw new Error("the open-PR read or the due list did not come back as a list");
  if (openPrs.length)
    return { due: false, reason: `#${openPrs[0]} is already open for it, so no session runs` };
  if (!dueIds.includes(id))
    return { due: false, reason: "main no longer lists it as due, so no session runs" };
  return { due: true, reason: "still due, and no open PR holds it" };
}

/** The open PRs on this repo's own `research/<id>` branch. One REST read. */
export function openResearchPrs(id, { rest = ghRest } = {}) {
  const owner = (process.env.GITHUB_REPOSITORY ?? "ejclark/skynet-capital").split("/")[0];
  const head = encodeURIComponent(`${owner}:research/${id}`);
  const prs = withRetry(() => rest(`pulls?state=open&head=${head}`));
  return prs.map((p) => p.number);
}

/** The ids `event-scan --due` lists on `origin/main` as it is now, read in a throwaway worktree. */
export function dueOnFreshMain({ run = sh } = {}) {
  run("git", ["fetch", "--quiet", "origin", "main"]);
  const parent = mkdtempSync(join(tmpdir(), "research-leg-"));
  const tree = join(parent, "main");
  try {
    run("git", ["worktree", "add", "--quiet", "--detach", tree, "FETCH_HEAD"]);
    const out = run("node", ["scripts/event-scan.mjs", "--due"], { cwd: tree });
    return JSON.parse(out).map((e) => e.id);
  } finally {
    rmSync(parent, { recursive: true, force: true });
    run("git", ["worktree", "prune"]);
  }
}

/** Impure: the leg's answer. Any failure is `due: true` with `failed` set (see the header). */
export function legDueNow(
  id,
  { openPrs = (e) => openResearchPrs(e), dueIds = () => dueOnFreshMain() } = {},
) {
  try {
    const open = openPrs(id);
    // An open PR already answers it, so the fetch and the scan are skipped.
    return legDue({ id, openPrs: open, dueIds: open.length ? [] : dueIds() });
  } catch (err) {
    const why = String(err?.message ?? err).slice(0, 200);
    return { due: true, failed: true, reason: `could not check (${why}), so the session runs` };
  }
}

/** The CLI. No id is a wiring bug, and it fails open like every other broken read. */
export function main(
  [id],
  {
    look = legDueNow,
    log = (line) => console.log(line),
    output = (line) =>
      process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${line}\n`),
  } = {},
) {
  const answer = id ? look(id) : { due: true, failed: true, reason: "no event id was passed" };
  log(`::${answer.failed ? "warning" : "notice"}::research leg ${id ?? "?"}: ${answer.reason}.`);
  output(`due=${answer.due}`);
}

if (isMain(import.meta.url)) main(process.argv.slice(2));
