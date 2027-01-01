// AUDIT BRAKE — stops the bots fixing their own fixes. Pure.
//
// The post-merge audit reads every merged PR, a bot's fix included, files what it finds, and each
// issue starts a build whose PR is audited in turn. Of the 90 audit bugs built 2026-12-06..20, 66 were
// found in a PR that was itself an automated fix, in chains up to 7 deep, most of them on
// app/src/live/moneypenny-script.ts.
//
// THE RULE. A file that took BRAKE_FIXES audit fixes in the last BRAKE_DAYS days is braked: a new
// audit defect in it is still filed, in full, but its issue waits (no `fast-track`, and
// scripts/flip-due.mjs leaves it out) so the defects gather for one build. A high-severity defect is
// never held (scripts/audit-file.mjs), and takes whatever is waiting on that file along with it.
//
// THE WAIT ENDS BY ITSELF. It is a date in the issue's own body, set once: the day the third newest
// fix turns BRAKE_DAYS old. Joining never moves it, so no defect waits longer than that. After it, the
// issue is an ordinary Backlog bug the flip may ready. `ready` or `fast-track` by hand ends it sooner.

/** This many audit fixes to one file... */
export const BRAKE_FIXES = 3;
/** ...within this many days, and its next defects wait. */
const BRAKE_DAYS = 7;
export const BRAKE_MS = BRAKE_DAYS * 86_400_000;

/** The bullet a waiting issue carries. The date in it is the whole state: nothing else says "held". */
const HELD_LINE = /^- Held until (\d{4}-\d{2}-\d{2}): .*$/m;
export const holdLine = (until) =>
  `- Held until ${until}: ${BRAKE_FIXES} audit fixes hit this file in ${BRAKE_DAYS} days. Add \`ready\` to build it now.`;

/** Pure. The day a body says its issue waits until (`YYYY-MM-DD`), or null. */
export const heldUntil = (body) => HELD_LINE.exec(String(body ?? ""))?.[1] ?? null;

/** Pure. `body` with its wait taken off, `line` in its place. */
export const withoutHold = (body, line) => body.replace(HELD_LINE, () => line);

/** Pure. Is this issue still waiting? From the start of its date (UTC) it is not. */
export function isHeldBack(issue, now = Date.now()) {
  const until = heldUntil(issue?.body);
  return until !== null && now < Date.parse(until);
}

/** Pure. `fixed` ([{file, at}], one per audit fix) → the braked files, each with its wait's end. */
export function brakedFiles(fixed, now = Date.now()) {
  const times = new Map();
  for (const { file, at } of fixed) {
    const t = Date.parse(at);
    if (t > now - BRAKE_MS) times.set(file, [...(times.get(file) ?? []), t]);
  }
  const braked = new Map();
  for (const [file, all] of times) {
    const third = all.sort((a, b) => b - a)[BRAKE_FIXES - 1];
    if (third === undefined) continue;
    const until = new Date(third + BRAKE_MS).toISOString().slice(0, 10);
    if (now < Date.parse(until)) braked.set(file, until);
  }
  return braked;
}
