// THE WORK SPIGOT'S READER (#3960 slice 1; the lanes read it from slice 2 on — see work-gate.mjs).
//
// One dial, four positions, carried as exactly one `work-mode:<position>` label on tracking issue
// #4153: `halt` (dispatch nothing), `conserve` (caps drop), `normal` (today's numbers), `surge`
// (raised caps). The per-position numbers live in work-mode.json; the STATE lives on the issue.
// Modeled on the spend breaker (circuit-breaker.mjs) and copying its doctrine outright:
//   - the config file is loaded fail-closed — a missing or malformed file throws, never reads as
//     "no limit";
//   - state is an issue label, never a committed file (#915): a flip takes effect with no PR;
//   - `exec` is injectable, so specs fake `gh` and never touch the network.
//
// Where it DIFFERS from the breaker, deliberately: an unreadable STATE does not throw. The breaker
// guards one lane and refusing is its only safe answer; this dial is read by every lane, and
// #3960 criterion 5 settles the safe answer as "behave as conserve and warn" — throttled, not
// stopped, so a GitHub blip cannot halt the whole repo. A broken CONFIG still throws: without it
// there are no conserve numbers to fall back to, and refusing to dispatch is the honest reading.
//
// DECISIONS (slice 1, recorded so slices 2–3 don't re-litigate them):
//   - Zero, two or more, or an unknown `work-mode:*` label → `conserve` + a warning (criterion 5).
//   - Every non-normal position expires. The expiry is the NEWEST issue comment carrying
//     `until <YYYY-MM-DD>` (case-insensitive, backticks allowed), inclusive through the end of that
//     day in UTC, or `until <YYYY-MM-DDTHH:MMZ>`, which ends at that instant; after that the lanes
//     read `normal` (criterion 4). A timestamp has to be UTC: any other offset is no end date at all.
//   - A surge never reads past the first weekly reset after its end date was written, whatever that
//     date says. A date alone cannot land on the reset: `until 2026-10-27` ran 19 hours into the new
//     week, and only a revert, itself 52 minutes late, ended it. Counted from the comment rather than
//     the label because an ended surge keeps its label until the next push takes it off, and adding a
//     label already on fires no event.
//     The reset is `weeklyResetAnchor` in work-mode.json, one real reset that the rest repeat from at
//     7 days.
//   - That comment counts only if it was written for this setting of the dial: by this repo's
//     people or bots, at or after the label went on (a minute's grace), and not naming another
//     position. Any old date used to win, so a bare `halt` tap read `normal` from a surge's expired
//     date, and a stranger's one-line comment could release a brake (#6470's study, 2026-11-01).
//     When the label went on is read from its `labeled` event or from the set note the tap leaves in
//     a comment, since GitHub can stop listing an issue's events (#9770; `settingSince` below).
//   - A non-normal position with NO expiry comment splits by direction: `halt` stays `halt` — a
//     brake never silently releases — while `conserve`/`surge` read `normal` with a warning, so a
//     forgotten throttle cannot starve the repo and a forgotten surge cannot keep spending.
//   - `normal` ignores comments entirely.
//   - Who may turn the dial (#3960, Eric 2026-09-30, "option C, tightened") is ACTOR_RULES below.
//     Nothing enforces it yet; the lanes call `mayActorSet` in slice 3. It lives here so it is
//     specced once.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isMain } from "../is-main.mjs";
import { trustedComment } from "./gh.mjs";
import { readingFrom } from "./pace-reading.mjs";

const CONFIG_FILE = join(process.cwd(), "work-mode.json");

/** The four positions, in order of how much work they let through. */
export const POSITIONS = ["halt", "conserve", "normal", "surge"];

/** The per-position numbers every position must carry — one per lane the dial throttles:
 *  `inFlightCap` the build lanes (admission.mjs), `researchPerTick` the event-research lane
 *  (events.mjs `dueForResearch`), `governorDispatches` the athletes one `/governor` cycle may
 *  launch, `grindWidth` the items one `/grind` run may fan out over (.claude/workflows/grind.js),
 *  `continuationsPerDay` the slices one ready plan may continue into on its own within 24h
 *  (continuation.mjs, #3818 criterion 9 — `halt` stops continuation dead, `conserve` allows one),
 *  `startedPlanCap` the started-but-idle plans (the board's Waiting column) that may stand before
 *  the plan lanes stop starting fresh ones (admission.mjs, #4393 criterion 6).
 *  A lane added later adds its key HERE rather than inventing its own file, which is the
 *  whole point of the spigot: one dial, not four. Every position must carry every key, so adding
 *  one is a loud edit to work-mode.json rather than a silent default. */
const CAP_KEYS = [
  "inFlightCap",
  "researchPerTick",
  "governorDispatches",
  "grindWidth",
  "continuationsPerDay",
  "startedPlanCap",
];

const refuse = (file, what) => {
  throw new Error(
    `moneypenny: ${file} ${what} Refusing to run with no work-mode caps — see #3960.`,
  );
};

/** Every position must carry every cap as a non-negative integer. */
function readCaps(file, positions) {
  const caps = {};
  for (const pos of POSITIONS) {
    caps[pos] = {};
    for (const key of CAP_KEYS) {
      const n = positions[pos]?.[key];
      if (!(Number.isInteger(n) && n >= 0))
        refuse(
          file,
          `positions.${pos}.${key} must be a non-negative integer, got ${JSON.stringify(n)}.`,
        );
      caps[pos][key] = n;
    }
  }
  return caps;
}

/** halt is zero, and no position lets more through than the one above it. */
function checkOrdering(file, caps) {
  for (const key of CAP_KEYS) {
    if (caps.halt[key] !== 0) refuse(file, `positions.halt.${key} must be 0 — halt means halt.`);
    for (let i = 1; i < POSITIONS.length; i++) {
      const [lo, hi] = [POSITIONS[i - 1], POSITIONS[i]];
      if (caps[lo][key] > caps[hi][key])
        refuse(
          file,
          `positions.${lo}.${key} (${caps[lo][key]}) exceeds ${hi}'s (${caps[hi][key]}).`,
        );
    }
  }
}

/** Fail-closed read of work-mode.json, same doctrine as loadBreakerConfig: a missing or malformed
 *  file must never read as "no spigot". Also refuses numbers that contradict the positions' own
 *  meaning — a `halt` that dispatches, or a `conserve` looser than `normal` — because a typo there
 *  would silently turn the brake into an accelerator. */
export function loadWorkModeConfig(file = CONFIG_FILE) {
  if (!existsSync(file))
    throw new Error(
      `moneypenny: work-mode config missing at ${file}. Refusing to run with no work-mode caps — ` +
        "see #3960. Restore the file rather than removing the spigot.",
    );
  let cfg;
  try {
    cfg = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    refuse(file, "is not valid JSON.");
  }
  const { trackingIssue, labelPrefix, positions, weeklyResetAnchor } = cfg ?? {};
  if (!(Number.isInteger(trackingIssue) && trackingIssue > 0))
    refuse(file, `trackingIssue must be a positive integer, got ${JSON.stringify(trackingIssue)}.`);
  if (!(typeof labelPrefix === "string" && labelPrefix.length > 0))
    refuse(file, `labelPrefix must be a non-empty string, got ${JSON.stringify(labelPrefix)}.`);
  if (!(positions && typeof positions === "object"))
    refuse(file, "positions must be an object keyed by halt/conserve/normal/surge.");
  if (Number.isNaN(Date.parse(weeklyResetAnchor ?? "")))
    refuse(file, `weeklyResetAnchor must be a time, got ${JSON.stringify(weeklyResetAnchor)}.`);
  const caps = readCaps(file, positions);
  checkOrdering(file, caps);
  return { trackingIssue, labelPrefix, positions: caps, weeklyResetAnchor };
}

const UNTIL =
  /(?:\b(halt|conserve|surge|normal)\b[\s*`_:–—-]*)?\buntil\s+`?(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z)?(?!T)`?/i;

/** When the position ends, in UTC ms, plus the position named right beside the date, if any — or null
 *  when the text carries no real date. A bare date ends at the first instant AFTER its day; a
 *  timestamp ends at itself (`atTime`). Round-tripped through Date.UTC so `2026-02-31` is rejected
 *  rather than rolled into March. */
function expiryEnd(body) {
  const m = UNTIL.exec(body ?? "");
  if (!m) return null;
  const [y, mo, d] = [Number(m[2]), Number(m[3]) - 1, Number(m[4])];
  const start = new Date(Date.UTC(y, mo, d));
  if (start.getUTCFullYear() !== y || start.getUTCMonth() !== mo || start.getUTCDate() !== d)
    return null;
  const date = `${m[2]}-${m[3]}-${m[4]}`;
  const named = m[1]?.toLowerCase() ?? null;
  if (!m[5]) return { until: date, endMs: Date.UTC(y, mo, d + 1), named, atTime: false };
  const endMs = Date.parse(`${date}${m[5].toUpperCase()}`);
  return Number.isNaN(endMs)
    ? null
    : { until: `${date}${m[5].toUpperCase()}`, endMs, named, atTime: true };
}

const WEEK_MS = 7 * 24 * 3_600_000;

/** Pure: the first weekly reset strictly after `at` (ms), from one known reset. */
export function nextWeeklyReset(anchor, at) {
  const first = Date.parse(anchor);
  return first + Math.ceil((at - first + 1) / WEEK_MS) * WEEK_MS;
}

/** A reset time as the dial writes it: UTC, to the second, nothing a person has to convert. */
export const isoUntil = (ms) => new Date(ms).toISOString().replace(".000Z", "Z");

/** A session posts the end date and sets the label within a second or so, in either order
 *  (2026-10-26: comment one second first). Too small fails safe: `halt` holds, the others read
 *  `normal` with a warning, and a later comment still counts. */
const END_DATE_GRACE_MS = 60_000;

/** When this label last went on, in ms, or null if no event says so. */
function labelledAt(events, dialLabel) {
  const times = (events ?? [])
    .filter((e) => e?.label === dialLabel)
    .map((e) => Date.parse(e?.createdAt ?? ""))
    .filter((t) => !Number.isNaN(t));
  return times.length > 0 ? Math.max(...times) : null;
}

// THE TAP'S SET NOTE (#9770). GitHub stopped listing #4153's events after 2026-12-07 (REST stopped at
// 306 rows and GraphQL's timeline at 310, so it looks like a per-issue cap that the title sync's
// renames used up). After that a setting had no `labeled` event, and a halt set on 12-20 to end 12-22
// held until a session swapped it by hand on 12-27. Comments still record, so every tap leaves this
// hidden line in its comment (dial-tap.mjs), and the comment's own time dates the setting. Only a
// trusted comment counts as a note, for the same reason an end date does.
const SET_NOTE = /<!--\s*dial-set:\s*(\S+?)\s*-->/;

/** The hidden line a tap's comment carries, naming the label that went on. */
export const setNote = (dialLabel) => `<!-- dial-set: ${dialLabel} -->`;

/** The tap runs a while after the label goes on: the workflow queues and starts first. An end date a
 *  session posts just before its label still counts for that setting. The event's tighter grace wins
 *  when the event is listed. */
export const SET_NOTE_LAG_MS = 10 * 60_000;

/** Every trusted set note, oldest first, as `{ label, at }`. */
function setNotes(comments) {
  return (comments ?? [])
    .filter(trustedComment)
    .map((c) => ({ label: SET_NOTE.exec(c?.body ?? "")?.[1], at: Date.parse(c?.createdAt ?? "") }))
    .filter((n) => n.label && !Number.isNaN(n.at))
    .sort((a, b) => a.at - b.at);
}

/**
 * The earliest time an end date can be written and still count for this setting, in ms, or null when
 * nothing dates the setting. There are two sources, and the later bound wins:
 *   - the label's newest `labeled` event, less a minute's grace, unless a newer note names another
 *     label: that means the label went back on after the note, and GitHub did not list the event;
 *   - the newest set note, when it names this label, less the tap's lag, and never before the note
 *     of the setting before it.
 * The case left open: two changes in a row that leave no note (a label set with the job token starts
 * no workflow) can still date a halt from an older note for the same label.
 */
function settingSince(events, comments, dialLabel) {
  const notes = setNotes(comments);
  const newest = notes.at(-1) ?? null;
  const eventAt = labelledAt(events, dialLabel);
  const bounds = [];
  if (eventAt !== null && !(newest && newest.label !== dialLabel && newest.at > eventAt))
    bounds.push(eventAt - END_DATE_GRACE_MS);
  if (newest?.label === dialLabel) {
    const before = notes.findLast((n) => n.label !== dialLabel && n.at < newest.at);
    bounds.push(Math.max(newest.at - SET_NOTE_LAG_MS, before ? before.at + 1 : -Infinity));
  }
  return bounds.length > 0 ? Math.max(...bounds) : null;
}

/** The newest end date written for this setting of the dial (see the header), or null. */
function newestExpiry(comments, position, since) {
  if (since === null) return null;
  const candidates = (comments ?? [])
    .map((c) => ({ c, at: Date.parse(c?.createdAt ?? "") }))
    .filter(({ c, at }) => at >= since && trustedComment(c))
    .sort((a, b) => a.at - b.at);
  for (let k = candidates.length - 1; k >= 0; k--) {
    const hit = expiryEnd(candidates[k].c.body);
    if (hit && (hit.named === null || hit.named === position))
      return { ...hit, writtenAt: candidates[k].at };
  }
  return null;
}

/** The end date already written for this setting of the dial, if any. Lets a tap's route tell a
 *  session that wrote its own end date from a bare tap, by the same rule the lanes read with. */
export function writtenEndDate({ position, comments, events, config }) {
  const dialLabel = `${config.labelPrefix}${position}`;
  return newestExpiry(comments, position, settingSince(events, comments, dialLabel));
}

/** A surge's end, held to the first reset after it was written (see the header). */
function surgeEnd(expiry, config) {
  const reset = nextWeeklyReset(config.weeklyResetAnchor, expiry.writtenAt);
  if (expiry.endMs <= reset) return expiry;
  return { ...expiry, until: isoUntil(reset), endMs: reset, atTime: true };
}

const nameOf = (l) => (typeof l === "string" ? l : l?.name);

const dialLabels = (labels, labelPrefix) =>
  (labels ?? []).map(nameOf).filter((n) => n?.startsWith(labelPrefix));

/**
 * Pure: turn an issue's labels, comments and label events into the position every lane should act on.
 * Returns `{ position, until, caps, reason, warning? }` — `until` is the ISO date the position
 * holds through (null for `normal` and an unexpiring `halt`), `caps` the numbers from the config.
 */
export function resolveWorkMode({
  labels = [],
  comments = [],
  events = [],
  now = Date.now(),
  config,
}) {
  const { labelPrefix, positions } = config;
  const settle = (position, reason, extra = {}) => ({
    position,
    until: null,
    caps: { ...positions[position] },
    reason,
    ...extra,
  });

  const dial = dialLabels(labels, labelPrefix);
  if (dial.length !== 1) {
    const what = dial.length === 0 ? "no" : `${dial.length} (${dial.join(", ")})`;
    const warning = `work-mode: ${what} ${labelPrefix}* labels on the tracking issue — acting as conserve until exactly one is set`;
    // `ambiguous`: the labels read fine and still name no one position, as during a flip. A reader
    // that would act on the position beyond throttling (the spend brake) must not take it as a word.
    return settle("conserve", "fail-closed: the dial is not set to exactly one position", {
      warning,
      ambiguous: true,
    });
  }
  const position = dial[0].slice(labelPrefix.length);
  if (!POSITIONS.includes(position)) {
    const warning = `work-mode: unknown position "${dial[0]}" — acting as conserve`;
    return settle("conserve", "fail-closed: unknown position", { warning, ambiguous: true });
  }
  if (position === "normal") return settle("normal", "set to normal");

  const since = settingSince(events, comments, dial[0]);
  const written = newestExpiry(comments, position, since);
  const expiry = written && position === "surge" ? surgeEnd(written, config) : written;
  if (!expiry) {
    // Said out loud, because the brake holds either way: an undated halt held silently for five
    // days past its end date, and only a digest noticed (#9770).
    if (position === "halt" && since === null)
      return settle("halt", "halted, and nothing dates the setting, so no end date is read", {
        warning: `work-mode: nothing dates ${dial[0]} (no label event and no tap note), so its end dates are not read — take the label off and put it back on to date it`,
      });
    if (position === "halt")
      return settle("halt", "halted with no expiry — stays halted until changed");
    const warning = `work-mode: ${position} has no "until <date or time>" comment — acting as normal`;
    return settle("normal", `${position} carries no expiry, so it is treated as expired`, {
      warning,
    });
  }
  if (now >= expiry.endMs)
    return settle(
      "normal",
      expiry.atTime
        ? `${position} expired at ${expiry.until}`
        : `${position} expired at the end of ${expiry.until} (UTC)`,
      // The one state whose label may be taken off for it (work-mode-title.mjs). A position with no
      // end date also reads normal, but its date may be a second behind its label.
      { endedLabel: dial[0], endedAtMs: expiry.endMs },
    );
  return { ...settle(position, `set to ${position} until ${expiry.until}`), until: expiry.until };
}

/** `gh api --jq '.[] | …'` prints one JSON object per line, across every page. */
export const jsonLines = (out) =>
  String(out ?? "")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));

/** Real `gh` by default; injectable so specs never hit the network (same shape as the breaker's). */
function defaultExec(cmd, args, opts) {
  return execFileSync(cmd, args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, ...opts });
}

const PAGE = 100;
const MAX_PAGES = 20;

/** Every page of a REST list, one JSON object per row, paged by `&page=N` rather than `gh api
 *  --paginate`. `--paginate` follows GitHub's `Link` header, which names the repo by numeric id
 *  (`repositories/<id>/…`), and the cloud session proxy refuses that path with a 403: #4153's label
 *  events passed 100 rows, so every cloud session read a surge dial as unreadable and fell back to
 *  conserve, refusing a 6-issue clear-path run mid-surge (2026-11-17). The jq projects every row
 *  (no `select`), so a short page means the last page. Past MAX_PAGES it throws rather than return
 *  a truncated list, and the caller's fail-closed branch turns that into conserve plus a warning. */
function everyPage(exec, path, jq) {
  const rows = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const batch = jsonLines(
      exec("gh", ["api", `${path}?per_page=${PAGE}&page=${page}`, "--jq", jq]),
    );
    rows.push(...batch);
    if (batch.length < PAGE) return rows;
  }
  throw new Error(`${path} still had more after ${MAX_PAGES} pages`);
}

/** Impure: REST reads of the tracking issue, then `resolveWorkMode`. REST, not `gh issue view`: that
 *  is GraphQL, which a Claude Code cloud session is refused with a 403 — so every cloud session read
 *  the dial as unreadable and fell back to conserve whatever the label said (2026-10-18). Every lane
 *  reads this and the dial sits at `normal` most of the time, so `normal` costs the one call; only
 *  a position that can carry an end date reads the comments and label events, one JSON object per
 *  line across every page. Never throws on a read failure — an unreadable dial is `conserve` plus a
 *  warning (criterion 5). A broken CONFIG does throw, from `loadWorkModeConfig`, per the header. */
export function readWorkMode(exec = defaultExec, config = loadWorkModeConfig(), now = Date.now()) {
  let issue;
  try {
    const path = `repos/{owner}/{repo}/issues/${config.trackingIssue}`;
    issue = JSON.parse(
      exec("gh", ["api", path, "--jq", "{title, body, labels: [.labels[] | {name}]}"]),
    );
    if (!issue || typeof issue !== "object") throw new Error("not a JSON object");
    const dial = dialLabels(issue.labels, config.labelPrefix);
    if (dial.length === 1 && dial[0] !== `${config.labelPrefix}normal`) {
      issue.comments = everyPage(
        exec,
        `${path}/comments`,
        ".[] | {body, createdAt: .created_at, author_association, user: {type: .user.type}}",
      );
      issue.events = everyPage(
        exec,
        `${path}/events`,
        ".[] | {event, label: .label.name, createdAt: .created_at}",
      ).filter((e) => e.event === "labeled");
    }
  } catch (err) {
    return {
      position: "conserve",
      until: null,
      caps: { ...config.positions.conserve },
      reason: "fail-closed: the tracking issue could not be read",
      // The one state where the position is a FALLBACK rather than a reading of the dial, marked
      // explicitly rather than inferred from `warning` (#3960 slice 4): `resolveWorkMode` also
      // warns on states it read perfectly well — a forgotten `until` comment, two dial labels — and
      // a consumer that needs "did we actually read it?" must not confuse the two. The title sync
      // is that consumer (work-mode-title.mjs): it writes the position the lanes act on, but never
      // from a fallback.
      unreadable: true,
      warning: `work-mode: could not read issue #${config.trackingIssue} (${err.message}) — acting as conserve`,
    };
  }
  return {
    ...resolveWorkMode({
      labels: issue.labels,
      comments: issue.comments,
      events: issue.events,
      now,
      config,
    }),
    title: issue.title,
    reading: readingFrom(issue.body),
  };
}

/** Who may turn the dial to each position (#3960, Eric 2026-09-30, "option C, tightened").
 *  `fast-track` is a label on a work issue rather than a position, but its rule is part of the
 *  same decision, so it is specced here too. */
export const ACTOR_RULES = {
  halt: "anyone", // a brake must never wait on one person
  normal: "anyone", // returning to normal is always safe
  "fast-track": "anyone", // lets an urgent bug/CVE build under conserve; never under halt
  conserve: "after-eric-phrase", // docs/COMPUTE.md: conservation is never inferred
  surge: "eric-only", // raising a cap is the spend class
};

/** Pure: may `actor` set `position`? Logins compare case-insensitively, as GitHub's do. */
export function mayActorSet(
  position,
  actor,
  { ericLogin = "ejclark", afterEricPhrase = false } = {},
) {
  const isEric = typeof actor === "string" && actor.toLowerCase() === ericLogin.toLowerCase();
  switch (ACTOR_RULES[position]) {
    case "anyone":
      return true;
    case "after-eric-phrase":
      return isEric || afterEricPhrase === true;
    case "eric-only":
      return isEric;
    default:
      return false;
  }
}

/** The one line every lane prints (#3960 → "Status at a glance"). */
export const noticeLine = (mode) =>
  `::notice::work-mode=${mode.position}${mode.until ? ` (until ${mode.until})` : ""}`;

function main() {
  const mode = readWorkMode();
  console.log(JSON.stringify(mode, null, 2));
  if (mode.warning) console.log(`::warning::${mode.warning}`);
  console.log(noticeLine(mode));
}

if (isMain(import.meta.url)) main();
