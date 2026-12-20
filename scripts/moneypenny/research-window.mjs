// THE DAILY RESEARCH PASS (#9709 slice 1, filed by Eric 2026-12-19 as a one-week test: "research
// only what can change a call").
//
// WHAT IT REPLACED. Every merge to main was a research tick, and each tick could dispatch up to the
// dial's per-tick ceiling (6 at `normal`). In the week of 2026-12-14 research was 148 of 177 merged
// PRs; the Dec 18 digest counted 30 research PRs that day, 13 of them "stance holds" and none a
// stance change. Each one paid for a Sonnet session, a full pipeline run and a dashboard deploy.
//
// WHAT IT DOES. Research now goes out in ONE pass a day, in a window that opens after the US close:
//   - The window opens at 21:00Z and runs WINDOW_HOURS. A tick outside it dispatches nothing.
//   - The first tick inside it that dispatches a research leg is the day's pass. Every later tick in
//     the same window dispatches nothing, so the day's sessions are at most one pass's size.
//   - At `normal`, a pass is at most DAILY_PASS_AT_NORMAL sessions. Everything else rolls forward in
//     the same priority order the per-tick cap already used (events.mjs `compareDispatchPriority`).
//
// WHY 8 HOURS, NOT 3. The window is "after the close", not "before midnight". If no tick lands
// before 00:00Z (a quiet evening), the first one before 05:00Z still runs that day's pass, and
// clock-wake.mjs's quiet-hours dispatch supplies a tick when nothing merges. A three-hour window
// would skip that day's pass, and a skipped day is exactly the falsifier this test names ("a kill
// or stance change lands a day or more later than the old lane would have caught it").
//
// WHY THE DAILY CAP IS A NUMBER HERE and not in work-mode.json / research-dispatch-budget.json:
// both of those are envelope-protected (raising a cap is the spend class). This number can only
// LOWER their ceiling — `researchCapNow` takes the smaller of the two — so a lane that edits it can
// tighten research but never widen it. The other positions keep their own numbers: `conserve` 2,
// `halt` 0, and `surge` its own (surge is Eric's alone, and its point is spending quota).
//
// HOW "THE DAY'S PASS RAN" IS READ. The pass leaves one durable trace the instant it dispatches: a
// `research due events (…)` matrix job in a `workflow_dispatch` run of moneypenny-events.yml. A git
// read (research commits on main) lags by a whole session, about 20 to 40 minutes, and every tick in
// that gap would dispatch again. The run list does not lag. Both halves of one tick (the push run,
// then the `scan` run it dispatches) read it before their legs exist, so the pair agrees.
// Two ticks racing inside the same minute can each dispatch before either one's legs show up. That
// is the same overlap #5130 already accepts, and the per-event concurrency group keeps it to one
// leg per event at a time.
//
// A FAILED READ DISPATCHES NOTHING, said as a `::warning::`. This gates spend, and "could not tell
// whether today's pass ran" must never read as "it did not" — the loud-failure doctrine of
// loadDispatchCap next door.
import { ghRest } from "./gh.mjs";

/** The window opens at this UTC hour: 16:00 New York in winter, an hour after the close in summer. */
export const WINDOW_OPENS_UTC_HOUR = 21;
/** How long the window stays open (21:00Z to 05:00Z). See the header for why it is this long. */
export const WINDOW_HOURS = 8;
/** At most this many research sessions in a day's pass at `normal` (#9709). */
export const DAILY_PASS_AT_NORMAL = 5;
/** The matrix job's name in moneypenny-events.yml (`build-events`); a leg reads `<this> (<id>, …)`. */
export const RESEARCH_JOB_NAME = "research due events";
/** The workflow whose dispatch runs carry the legs. Same file wake.mjs dispatches. */
const EVENTS_WORKFLOW = "moneypenny-events.yml";
/** One page of the run list. More dispatch runs than this in one window is a read we refuse. */
const MAX_RUNS = 100;

const HOUR_MS = 3_600_000;

/**
 * Pure: the window `nowMs` falls in, as `{ start, end }` epoch ms, or null when it is outside. A
 * tick at 02:00Z belongs to the window that opened at 21:00Z the evening before.
 * @param {number} nowMs
 */
export function windowFor(nowMs) {
  const d = new Date(nowMs);
  const opensToday = Date.UTC(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate(),
    WINDOW_OPENS_UTC_HOUR,
  );
  const start = nowMs >= opensToday ? opensToday : opensToday - 24 * HOUR_MS;
  const end = start + WINDOW_HOURS * HOUR_MS;
  return nowMs >= start && nowMs < end ? { start, end } : null;
}

/** Pure: true when a run's job list holds a research leg that actually ran or is waiting to run. A
 *  `build-events` job skipped for an empty due list shows up under the same name, so it does not
 *  count. */
export function hasResearchLeg(jobs) {
  return (jobs ?? []).some(
    (j) => String(j?.name ?? "").startsWith(RESEARCH_JOB_NAME) && j?.conclusion !== "skipped",
  );
}

/**
 * Impure: has any `workflow_dispatch` run of the events workflow created since `startIso` started a
 * research leg? Oldest first, stopping at the first hit, because the day's pass is usually among the
 * first dispatches of the window. That keeps the common read to a few calls. Throws on a failed read;
 * `researchPassNow` turns that into a closed pass.
 * @param {string} startIso
 */
export function passRanSince(startIso, { rest = ghRest } = {}) {
  const page = rest(
    `actions/workflows/${EVENTS_WORKFLOW}/runs?event=workflow_dispatch&created=${encodeURIComponent(`>=${startIso}`)}&per_page=${MAX_RUNS}`,
  );
  const runs = page?.workflow_runs;
  if (!Array.isArray(runs)) throw new Error("the run list did not come back as a list");
  if ((page.total_count ?? runs.length) > MAX_RUNS)
    throw new Error(
      `more than ${MAX_RUNS} dispatch runs since ${startIso}; refusing a partial read`,
    );
  // REST lists newest first.
  for (const run of [...runs].reverse()) {
    const jobs = rest(`actions/runs/${run.id}/jobs?per_page=100`)?.jobs;
    if (!Array.isArray(jobs)) throw new Error(`run ${run.id}'s jobs did not come back as a list`);
    if (hasResearchLeg(jobs)) return true;
  }
  return false;
}

/**
 * Pure: may this tick dispatch research? `{ open, reason }`. `ran` is only consulted inside the
 * window, so a tick outside it never pays for the read.
 * @param {number} nowMs
 * @param {(startIso: string) => boolean} ran
 */
export function researchPass(nowMs, ran) {
  const w = windowFor(nowMs);
  if (!w)
    return {
      open: false,
      reason:
        `outside the daily research window (${WINDOW_OPENS_UTC_HOUR}:00Z for ${WINDOW_HOURS}h, ` +
        "#9709); due events wait for the next pass",
    };
  const startIso = new Date(w.start).toISOString().replace(/\.\d{3}Z$/, "Z");
  let already;
  try {
    already = ran(startIso);
  } catch (err) {
    return {
      open: false,
      failed: true,
      reason: `could not tell whether the pass since ${startIso} already ran (${String(err?.message ?? err).slice(0, 200)}), so nothing dispatches this tick`,
    };
  }
  return already
    ? {
        open: false,
        reason: `the daily research pass already ran in the window that opened ${startIso} (#9709)`,
      }
    : { open: true, reason: `the daily research pass (window opened ${startIso}, #9709)` };
}

/** Impure: this tick's pass, announced on stderr (stdout carries the matrix JSON). */
export function researchPassNow({ now = Date.now(), ran = (iso) => passRanSince(iso) } = {}) {
  const pass = researchPass(now, ran);
  console.error(`${pass.failed ? "::warning::" : "::notice::"}research window — ${pass.reason}.`);
  return pass;
}

/** Pure: the pass size for the dial's position — the daily cap at `normal`, the dial's own number
 *  everywhere else (see the header). Never larger than `cap`. */
export function dailyPassCap(mode, cap) {
  return mode?.position === "normal" ? Math.min(cap, DAILY_PASS_AT_NORMAL) : cap;
}
