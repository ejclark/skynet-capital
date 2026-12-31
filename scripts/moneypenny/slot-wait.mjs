// IS A QUIET RECEIPT WAITING ITS TURN, OR STUCK? (Eric, 2026-12-29: the repair bot is to stop doing
// queued research.)
//
// Research goes out in one pass a day of at most 5 sessions (research-window.mjs, #9709), so a due
// event can sit for days with nothing wrong. The stall audit read those quiet days as a failure and
// sent an Opus repair session, which found no failure and did the research itself, outside the cap:
// $1.71 on #9773 and $5.46 on #9790, whose own note reads "no failure, only deferral".
//
// WHAT COUNTS AS WAITING. The lane sent someone research lately, and never this event. Every other
// quiet receipt is still flagged:
//   - this event's own leg ran and left no ledger: it failed, however often it is retried;
//   - no leg went out for anyone: the lane itself is down;
//   - a pulse went out while this event's first coverage was owed: first coverage ranks ahead of a
//     pulse (events.mjs `sortKey`), so something other than the queue skipped this one.
//
// READS. Only when a receipt is about to be flagged: one run list, then one job list per dispatch run
// that started inside a research window (15 dispatch runs in the four days to 2026-12-29).
import { ghRest } from "./gh.mjs";
import { RESEARCH_JOB_NAME, windowFor } from "./research-window.mjs";

const DAY_MS = 86_400_000;
/** How far back a receipt's legs are read. A failed event is retried within days, not weeks. */
export const LEG_LOOKBACK_DAYS = 7;
const MAX_RUNS = 100;
/** The due reasons that rank with or ahead of first coverage in a pass (events.mjs `sortKey`). */
const AHEAD_OF_FIRST_COVERAGE = new Set(["event-passed-unscored", "never-assessed"]);

/** Pure: `research due events (<id>, <reason>, …)` as `{ id, reason }`, or null for another job. */
export function parseLeg(name) {
  const text = String(name ?? "");
  if (!text.startsWith(`${RESEARCH_JOB_NAME} (`)) return null;
  const [id, reason = ""] = text
    .slice(RESEARCH_JOB_NAME.length + 2)
    .replace(/\)$/, "")
    .split(",")
    .map((s) => s.trim());
  return id ? { id, reason } : null;
}

/**
 * Pure: is this receipt only waiting for a slot in the daily pass? See the header for the rule.
 * @param {{ id: string, createdAt: string }} receipt
 * @param {{ id: string, reason: string, at: number, done: boolean }[]} legs `at` is the run's start
 * @param {number} nowMs
 */
export function isWaitingForSlot(receipt, legs, nowMs, staleAfterDays = 2) {
  const staleMs = staleAfterDays * DAY_MS;
  const own = legs.filter((l) => l.id === receipt.id);
  if (own.length > 0) {
    if (own.some((l) => !l.done)) return true;
    // Timed from the FIRST try, so a leg that fails every night cannot reset its own clock.
    return nowMs - Math.min(...own.map((l) => l.at)) < staleMs;
  }
  if (!legs.some((l) => nowMs - l.at < staleMs)) return false;
  const since = Date.parse(receipt.createdAt);
  return !legs.some((l) => l.at > since && !AHEAD_OF_FIRST_COVERAGE.has(l.reason));
}

/** Impure: every research leg since `sinceMs`. Throws on a failed or partial read. */
export function legsSince(sinceMs, { rest = ghRest } = {}) {
  const since = new Date(sinceMs).toISOString().replace(/\.\d{3}Z$/, "Z");
  const page = rest(
    `actions/workflows/moneypenny-events.yml/runs?event=workflow_dispatch&created=${encodeURIComponent(`>=${since}`)}&per_page=${MAX_RUNS}`,
  );
  const runs = page?.workflow_runs;
  if (!Array.isArray(runs)) throw new Error("the run list did not come back as a list");
  if ((page.total_count ?? runs.length) > MAX_RUNS)
    throw new Error(`more than ${MAX_RUNS} dispatch runs since ${since}; refusing a partial read`);
  return runs
    .filter((r) => windowFor(Date.parse(r.created_at)))
    .flatMap((r) => {
      const jobs = rest(`actions/runs/${r.id}/jobs?per_page=100`)?.jobs;
      if (!Array.isArray(jobs)) throw new Error(`run ${r.id}'s jobs did not come back as a list`);
      return jobs
        .filter((j) => j.conclusion !== "skipped")
        .map((j) => ({ leg: parseLeg(j.name), done: j.status === "completed" }))
        .filter((j) => j.leg)
        .map((j) => ({ ...j.leg, at: Date.parse(r.created_at), done: j.done }));
    });
}

/**
 * Impure: the receipts the stall audit should still judge, with the waiting ones left out. A failed
 * read drops this tick's quiet receipts with a warning: the next push asks again, and a guess here
 * costs a repair session.
 * @param {{ id: string, number: number, title: string, quietDays: number, createdAt: string }[]} receipts
 */
export function withoutSlotWaits(
  receipts,
  nowMs,
  { alreadyFlagged = [], staleAfterDays = 2, readLegs = legsSince, log = console.error } = {},
) {
  const flagged = new Set(alreadyFlagged);
  const quiet = receipts.filter((r) => r.quietDays >= staleAfterDays && !flagged.has(r.number));
  if (quiet.length === 0) return receipts;
  const drop = new Set();
  try {
    const legs = readLegs(nowMs - LEG_LOOKBACK_DAYS * DAY_MS);
    for (const r of quiet) {
      if (!isWaitingForSlot(r, legs, nowMs, staleAfterDays)) continue;
      drop.add(r.number);
      log(`::notice::stall audit — ${r.id} is waiting for a research slot, not stuck (#9709)`);
    }
  } catch (err) {
    for (const r of quiet) drop.add(r.number);
    log(
      `::warning::stall audit — could not read the research legs (${String(err?.message ?? err).slice(0, 200)}), so ${quiet.length} quiet receipt(s) wait for the next push`,
    );
  }
  return receipts.filter((r) => !drop.has(r.number));
}
