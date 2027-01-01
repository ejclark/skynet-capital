// DIGEST ALARMS — the cautions a digest opens with, each found by a rule. Pure.
//
// Reading the last weeks of hand-written digests, the cautions came from the same few checks every
// time: the dial still on past the end date written for it, a scheduled run failing for days, and a
// failure whose text changed since the last one. Each is a comparison, so each is a rule here. What a
// rule cannot do is say WHY: it names the thing, the number and where to look, and stops there.

const HOUR_MS = 3_600_000;
/** Runs in a row without a success before a workflow is a caution rather than a count. */
export const STREAK = 3;

const hoursSince = (ms, nowMs) => Math.round((nowMs - ms) / HOUR_MS);
const POSITION_END =
  /\b(halt|conserve|surge)\b\W{1,8}until\s+`?(\d{4}-\d{2}-\d{2})(T\d{2}:\d{2}(?::\d{2})?Z)?/i;

/**
 * Pure. The end time the newest trusted comment wrote for this position, in ms, or null. A bare date
 * ends when its UTC day does, as scripts/moneypenny/work-mode.mjs reads it. That reader is not
 * reused on purpose: the caution exists for the day it and the comment disagree (12-20's halt,
 * whose label event GitHub never listed, so the dial read "no end date" for days past it).
 */
export function writtenEnd(position, comments = []) {
  for (const c of [...comments].reverse()) {
    const m = POSITION_END.exec(c?.body ?? "");
    if (m?.[1].toLowerCase() !== position) continue;
    const end = m[3]
      ? Date.parse(`${m[2]}${m[3]}`)
      : Date.parse(`${m[2]}T00:00:00Z`) + 24 * HOUR_MS;
    return Number.isNaN(end) ? null : end;
  }
  return null;
}

/** Pure. `{ position, overdueHours, end }`; `overdueHours` is null unless the dial outlived its end. */
export function dialState({ gate, comments, nowMs }) {
  const end = gate.position === "normal" ? null : writtenEnd(gate.position, comments);
  const late = end !== null && end < nowMs;
  return { position: gate.position, end, overdueHours: late ? hoursSince(end, nowMs) : null };
}

/** Pure. A failure's text with its numbers, ids and dates out, so two days of one fault read alike. */
export const signature = (text) =>
  String(text ?? "")
    .toLowerCase()
    .replace(/[0-9a-f]{7,}|\d+/g, "#")
    .replace(/\s+/g, " ")
    .trim();

const FAILED = new Set(["failure", "timed_out", "startup_failure", "cancelled"]);
const minutesOf = (run) =>
  Math.round((Date.parse(run?.updated_at) - Date.parse(run?.run_started_at)) / 60_000);
/** A run cancelled this soon was replaced by a newer one in its queue; a hung one runs far longer. */
const REPLACED_WITHIN_MIN = 5;

/** Pure. Was this run only replaced by a newer one (`cancel-in-progress`)? */
const isReplaced = (run) => run?.conclusion === "cancelled" && minutesOf(run) < REPLACED_WITHIN_MIN;

/** Pure. Did this run end without a success it owed? */
export const isFailed = (run) => FAILED.has(run?.conclusion) && !isReplaced(run);

/** Pure. How long a cancelled run had been going, or null when its times cannot be read. */
export const stoppedAfter = (run) =>
  Number.isFinite(minutesOf(run)) ? `stopped after ${minutesOf(run)} min` : null;

/** Pure. How many of a workflow's newest finished runs ended without a success. A skipped or
 *  replaced run decided nothing, so it neither extends nor ends the streak. */
export function failStreak(runs = []) {
  const decided = runs.filter((r) => r.conclusion !== "skipped" && !isReplaced(r));
  const ok = decided.findIndex((r) => !isFailed(r));
  return ok < 0 ? decided.length : ok;
}

/** Pure. Did the halt itself turn this run red? Then it is the dial's cost, not its own fault. */
const byDial = (w) => /work-mode is halt/i.test(w.newest?.text ?? "");

/**
 * Pure. Sorts the workflows that failed on main in the window: `alarms` (a streak), `byDial` (red only
 * because the dial is on halt), `counted` (a one-off). Each is `{ name, streak, open, newest,
 * previous }`, where newest/previous are `{ id, at, conclusion, text }`. `changed` is set when both
 * failures were read and their texts differ: the last fix, or the last diagnosis, may not fit.
 */
export function sortFailures(workflows = []) {
  const seen = workflows.map((w) => ({
    ...w,
    changed: Boolean(
      w.newest?.text && w.previous?.text && signature(w.newest.text) !== signature(w.previous.text),
    ),
  }));
  const rest = seen.filter((w) => !byDial(w));
  return {
    byDial: seen.filter(byDial),
    alarms: rest.filter((w) => w.streak >= STREAK),
    counted: rest.filter((w) => w.streak < STREAK),
  };
}

const callout = (kind, title, bullets) =>
  [`> [!${kind}]`, `> **${title}**`, ...bullets.map((b) => `> - ${b}`)].join("\n");

const stamp = (iso) => `${String(iso).slice(0, 10)} ${String(iso).slice(11, 16)}Z`;
/** A log line is quoted as code: it may hold markdown, or an `@name` that would notify someone. */
export const quoted = (text) => `\`${String(text).replace(/`/g, "'").trim()}\``;

/** Pure. The dial's caution, or null. */
export function dialAlarm(dial, { issue, byDial: red = [], research = null }) {
  if (!dial || dial.overdueHours === null) return null;
  const bullets = [
    `The end written on #${issue} is ${stamp(new Date(dial.end).toISOString())}; \`npm run work-gate\` still answers \`${dial.position}\`.`,
    `It does not lift by itself. To restart the lanes, swap the label \`work-mode:${dial.position}\` for \`work-mode:normal\` on #${issue}. If you meant them to stay as they are, nothing is needed.`,
  ];
  if (research) bullets.push(`Waiting behind it: ${research} research events due.`);
  if (red.length)
    bullets.push(`It also turns ${red.map((w) => w.name).join(" and ")} red each time it runs.`);
  return callout(
    "CAUTION",
    `The dial still reads ${dial.position}, ${dial.overdueHours} hours past the end written for it.`,
    bullets,
  );
}

const outcome = (run) =>
  `${stamp(run.at)}, run ${run.id}: ${run.conclusion}${run.text ? `, ${quoted(run.text)}` : ", no reason found in its log"}`;

/** Pure. One workflow's caution. `open` is true when the streak reaches the oldest run read. */
export function streakAlarm(w) {
  const bullets = [`Newest: ${outcome(w.newest)}.`];
  if (w.previous) bullets.push(`Before it: ${outcome(w.previous)}.`);
  if (w.changed)
    bullets.push("The two failed differently, so a fix written for the older one may not fit.");
  bullets.push("It needs a session, not you.");
  return callout(
    "CAUTION",
    `${w.name}: the last ${w.open ? `${w.streak} or more` : w.streak} finished runs on main all failed or were stopped.`,
    bullets,
  );
}
