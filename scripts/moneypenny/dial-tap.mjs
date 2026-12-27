// ONE TAP ON THE DIAL (#6470). A person on a phone adds one `work-mode:*` label to #4153 and is done.
//
// WHAT WAS STOPPING. A tap alone could not work. The other position's label stayed on, and two labels
// read as `conserve` whatever was tapped. Nothing wrote an end date either, and a `conserve` or `surge`
// with none reads `normal` with a warning. So the phone control took two labels' worth of care and a
// typed comment with a date in it, and a surge's end date cannot land on the weekly reset at all.
//
// WHAT A TAP DOES NOW, on the `labeled` event, under the App token the label event already runs with
// (the same "ride the router, not the workflow" call wake.mjs records):
//   - clears the other dial labels, so exactly one remains;
//   - for `conserve` and his own `surge`, writes one footed comment with the end time at the next
//     weekly reset, unless this setting already carries one (a session's /surge writes its own from
//     get_usage). `halt` never gets one: a brake does not release itself. `normal` has nothing to end.
//
// WHY SURGE IS THE EXCEPTION. A surge with no end date reads `normal`, and that is the only thing that
// stops a session or lane label from going live, since surge is his alone (ACTOR_RULES). A comment
// under the App token counts as trusted, so writing it for any surge label would switch on what the
// rule forbids. So it is written only when the label event's actor is his login and the event carries
// no app, and for anyone else's surge this file writes nothing at all: the label keeps reading as it
// reads today. The limit of that check, stated plainly: a session running `gh` under his own login
// shows the same actor and no app (10-15's conserve did), so GitHub cannot tell that session from his
// thumb. The rule still rests on /surge running only on his words. A phone tap's event has never been
// observed, so the notice below prints its actor and app; if his first tap reads as refused, that
// line says why, and the failure is a surge that did not start, never one that did.
//
// A tap that a newer tap has already overtaken does nothing: GitHub runs each label's event on its
// own, and two runs each clearing "the others" would leave no label at all.
//
// WHEN GITHUB STOPS LISTING THE ISSUE'S EVENTS (#9770). After 2026-12-07 #4153 listed no new event at
// all, so every tap read "not listed yet" and did nothing, and the reader could not date a setting.
// Now every tap that writes leaves a set note (`setNote`, work-mode.mjs) in its comment, `halt` and
// `normal` included, and the reader dates the setting from it. When this tap's own event is not
// listed, or the newest listed one is older than the tap could be (`SET_NOTE_LAG_MS`), the tap reads
// its actor from the webhook's sender instead: a bot sender counts as an app. A sender cannot show an
// app a session's write came through, so a surge read that way gets its note and no end time: a phone
// tap's surge does not start, and /surge's own end date does. It is overtaken once its label is off. The race this leaves: two taps whose
// runs both read before either writes can clear each other, and no label reads as conserve, failing
// closed with a warning.

import { sh } from "./gh.mjs";
import { FOOTER } from "./labels.mjs";
import {
  isoUntil,
  jsonLines,
  loadWorkModeConfig,
  mayActorSet,
  nextWeeklyReset,
  POSITIONS,
  readWorkMode,
  SET_NOTE_LAG_MS,
  setNote,
  writtenEndDate,
} from "./work-mode.mjs";

const NEEDS_END_DATE = new Set(["conserve", "surge"]);

/** Pure: one intent when a dial label goes on. A label coming off, or any other label, is nothing. */
export function routeDial(ctx) {
  if (ctx?.eventName !== "issues" || ctx?.action !== "labeled") return [];
  const label = ctx?.payload?.label?.name;
  const issueNumber = ctx?.payload?.issue?.number;
  if (!(issueNumber && label?.startsWith("work-mode:"))) return [];
  const sender = ctx?.payload?.sender;
  if (!sender?.login) return [{ kind: "route-dial", issueNumber, label }];
  // Who tapped, for when GitHub does not list the event (#9770). A bot sender is an app's write.
  const app = sender.type === "Bot" ? sender.login : null;
  return [{ kind: "route-dial", issueNumber, label, actor: sender.login, app }];
}

/** The comment a tap leaves. The position sits beside the time, so the reader takes it for this
 *  position and no other, and nothing else in it may say the word the reader looks for. */
const endComment = (position, reset, actor, label) =>
  `${position} until ${isoUntil(reset)}\n\nSet by one tap on the dial by ${actor}. It ends at the next weekly reset (\`weeklyResetAnchor\` in work-mode.json). Tap \`work-mode:normal\` to end it sooner.\n\n${setNote(label)}\n\n${FOOTER}`;

/** The comment a tap that writes no end time leaves: its set note, so the reader can date the setting
 *  without the label event (#9770). Nothing in it may say the word the reader takes for an end date. */
const noteComment = (label, actor) =>
  `**\`${label}\` went on the dial** (one tap by ${actor}).\n\nThis comment dates the setting, so an end date written from here on counts for it.\n\n${setNote(label)}\n\n${FOOTER}`;

/** The tap as GitHub lists it, or null when the list cannot be trusted for this tap: no event for its
 *  label, or (given `now`) none recent enough to be this tap rather than an older setting. */
function listedTap(dialEvents, label, now) {
  const own = dialEvents.filter((e) => e.label === label);
  const newestOwn = own.reduce(
    (a, e) => (a && Date.parse(a.createdAt) > Date.parse(e.createdAt) ? a : e),
    null,
  );
  if (!newestOwn) return null;
  if (now !== undefined && now - Date.parse(newestOwn.createdAt) > SET_NOTE_LAG_MS) return null;
  return newestOwn;
}

/**
 * Pure: what one tap should write. `events` are the issue's `labeled` events
 * `{ label, createdAt, actor, app }`, oldest first; `labels` are the issue's labels now; `sender` is
 * the webhook's `{ actor, app }`, read only when the event is not listed; `now` is when the tap runs.
 * Returns `{ remove, comment, why }`; `remove` empty and `comment` null means write nothing.
 */
export function planDialTap({
  label,
  labels = [],
  events = [],
  comments = [],
  config,
  sender,
  now,
}) {
  const nothing = (why) => ({ remove: [], comment: null, why });
  const { labelPrefix } = config;
  const position = label.slice(labelPrefix.length);
  if (!POSITIONS.includes(position)) return nothing(`${label} is not a position`);

  const dialEvents = events.filter((e) => e.label?.startsWith(labelPrefix));
  const listed = listedTap(dialEvents, label, now);
  let who;
  if (listed) {
    const newest = dialEvents.reduce(
      (a, e) => (Date.parse(a.createdAt) > Date.parse(e.createdAt) ? a : e),
      listed,
    );
    if (newest.label !== label) return nothing(`${newest.label} is the newer tap`);
    who = { actor: listed.actor, app: listed.app ?? null, at: Date.parse(listed.createdAt) };
  } else if (sender?.actor && now !== undefined) {
    if (!labels.includes(label)) return nothing(`${label} is already off: a newer tap overtook it`);
    who = { actor: sender.actor, app: sender.app ?? null, at: now, fromSender: true };
  } else {
    // GitHub lists a label event a moment after it fires; with none, nobody can say who tapped.
    return nothing("the label event is not listed yet");
  }

  if (position === "surge" && !(mayActorSet("surge", who.actor) && !who.app))
    return nothing(`surge by ${who.actor} (app ${who.app ?? "none"}): only his own tap ends`);

  const remove = labels.filter((l) => l.startsWith(labelPrefix) && l !== label);
  const note = noteComment(label, who.actor);
  if (!NEEDS_END_DATE.has(position)) return { remove, comment: note, why: `set to ${position}` };
  // The sender shows no app a session's write came through, so a phone tap's surge does not start
  // here; a session's own end date still counts once the note dates the setting.
  if (position === "surge" && who.fromSender)
    return {
      remove,
      comment: note,
      why: "surge with no listed event: its end time is left to /surge",
    };
  // Read as the reader will once this tap's note lands, so a date written just before still counts.
  const mine = {
    body: setNote(label),
    createdAt: new Date(who.at).toISOString(),
    user: { type: "Bot" },
  };
  if (writtenEndDate({ position, comments: [...comments, mine], events, config }))
    return { remove, comment: note, why: `${position} already carries an end date` };
  const reset = nextWeeklyReset(config.weeklyResetAnchor, who.at);
  return {
    remove,
    comment: endComment(position, reset, who.actor, label),
    why: `${position} until ${isoUntil(reset)}`,
  };
}

const COMMENTS_JQ =
  ".[] | {body, createdAt: .created_at, author_association, user: {type: .user.type}}";
const EVENTS_JQ =
  '.[] | select(.event == "labeled") | {label: .label.name, createdAt: .created_at, actor: .actor.login, app: .performed_via_github_app.slug}';

/** Reads the issue as it is now, plans, writes. A failed write throws, so `runIntents` reports it. */
export function executeDialTap(
  intent,
  { exec = sh, config = loadWorkModeConfig(), now = Date.now() } = {},
) {
  const { issueNumber, label } = intent;
  if (issueNumber !== config.trackingIssue)
    return `🎚️ ignored ${label} on #${issueNumber}: the dial lives on #${config.trackingIssue}`;
  const path = `repos/{owner}/{repo}/issues/${issueNumber}`;
  const issue = JSON.parse(exec("gh", ["api", path, "--jq", "{labels: [.labels[].name]}"]));
  const list = (suffix, jq) =>
    jsonLines(exec("gh", ["api", "--paginate", `${path}/${suffix}?per_page=100`, "--jq", jq]));
  const events = list("events", EVENTS_JQ);
  const comments = list("comments", COMMENTS_JQ);

  const sender = intent.actor ? { actor: intent.actor, app: intent.app ?? null } : undefined;
  const plan = planDialTap({ label, labels: issue.labels, events, comments, config, sender, now });
  const tap = events.findLast((e) => e.label === label) ?? sender;
  console.log(
    `::notice::dial tap ${label} by ${tap?.actor ?? "unknown"} (app ${tap?.app ?? "none"}): ${plan.why}`,
  );
  for (const name of plan.remove)
    exec("gh", ["api", "-X", "DELETE", `${path}/labels/${encodeURIComponent(name)}`]);
  if (plan.comment)
    exec("gh", ["api", "-X", "POST", `${path}/comments`, "-f", `body=${plan.comment}`]);
  return `🎚️ dial tap ${label} on #${issueNumber} — ${plan.why}`;
}

/** No "until" anywhere in it: the reader takes that word and a date as an end date. */
const tidyComment = (label, reason, normal) =>
  `**\`${label}\` came off the dial and \`work-mode:normal\` went on.** Its end date had passed (${reason}), so every lane already read normal. Left on, the next tap on it would have taken it off, and no label at all reads as conserve.\n\n${setNote(normal)}\n\n${FOOTER}`;

/**
 * Takes an ended label off the dial, the push tick's half of `endedDialTidy`. Reads the issue again
 * first: the audit decided a moment ago, and a brake tapped on since must not lose to that. Normal goes
 * on first because that order heals. If the removal fails, the new label's own event runs a tap, which
 * clears the other one, and this write is not repeated, since two labels carry no `endedLabel`. The
 * comment goes last so a failure before it cannot post it twice.
 */
export function executeDialTidy(
  intent,
  { exec = sh, config = loadWorkModeConfig(), now = Date.now() } = {},
) {
  const { issueNumber, label } = intent;
  if (issueNumber !== config.trackingIssue)
    return `🎚️ left ${label} on #${issueNumber}: the dial lives on #${config.trackingIssue}`;
  const mode = readWorkMode(exec, config, now);
  if (mode.endedLabel !== label)
    return `🎚️ left ${label} on #${issueNumber}: the dial reads ${mode.position} (${mode.reason})`;
  const path = `repos/{owner}/{repo}/issues/${issueNumber}`;
  exec("gh", ["api", "-X", "POST", `${path}/labels`, "-f", `labels[]=${config.labelPrefix}normal`]);
  exec("gh", ["api", "-X", "DELETE", `${path}/labels/${encodeURIComponent(label)}`]);
  exec("gh", [
    "api",
    "-X",
    "POST",
    `${path}/comments`,
    "-f",
    `body=${tidyComment(label, mode.reason, `${config.labelPrefix}normal`)}`,
  ]);
  console.log(`::notice::dial tidied: ${label} → ${config.labelPrefix}normal (${mode.reason})`);
  return `🎚️ tidied the dial on #${issueNumber} — ${label} → ${config.labelPrefix}normal`;
}
