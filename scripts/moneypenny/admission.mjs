// THE ADMISSION GATE (#3960 criteria 1, 2, 7) — the throttle between "this issue is ready" and "a
// build session starts on it". Both claim lanes (`claimFeedback`, `claimPlan` in index.mjs) ask it
// AFTER their ready/parking checks and BEFORE they take a lease, so a refused issue holds no lease,
// never gets `in-progress`, and keeps its `ready` label — a later tick (the retry sweep, wired in
// the workflow) asks again via `nextAdmissible`. The ask and the mark are not atomic, so each lane
// also counts again right after it marks (`recountAfterMark`, #7316): a claim that finds itself past
// the cap takes the mark and the lease back off, and ends exactly as a refusal does.
//
// PURE HALF: `surfaceOf`, `admitBuild`, `nextAdmissible`, `queueNote`, `isDuplicateQueueNote` — no
// network, no clock. IMPURE HALF: `readInFlight` and `gateAdmission`, every read injectable so a
// spec drives them without a fake `gh` (tests/scripts/moneypenny/admission-*.spec.ts).
//
// THE RULES, in the order they are asked (the first refusal wins):
//   1. `halt` refuses everything — even `fast-track`. A brake is a brake (work-mode.mjs ACTOR_RULES:
//      fast-track "lets an urgent bug/CVE build under conserve; never under halt").
//   2. `conserve` refuses anything without `fast-track`.
//   3. The in-flight cap: `mode.caps.inFlightCap` open issues already carrying `in-progress`
//      (this issue excluded) refuses anything without `fast-track` — and a `fast-track` card too
//      while another `fast-track` card is in flight (#6871 call 6: one urgent build over the cap
//      at a time). Under the cap, `fast-track` needs no exception and gets none.
//   4. THE STARTED-PLAN CAP (#4393 criterion 6): when `mode.caps.startedPlanCap` plans already sit
//      in the board's Next part queued column (started, work left a lane can pull, nobody
//      building), a FRESH plan is
//      refused — the next slice of a started plan never is. Stop starting, start finishing.
//      `fast-track` bypasses it, as it does the in-flight cap. Asked only when the caller passes
//      the Next part queued list (`waiting`); a continuation (already started by definition) does not.
//   5. THE SURFACE FENCE (criterion 7): an in-flight issue on the same capsule `Surface` refuses,
//      and `fast-track` does NOT bypass it. Urgency changes how soon a build may start, never
//      whether two builds may race the same files — an urgent fix colliding with a half-built
//      change on the same surface is still a collision, and a merge conflict mid-incident is the
//      worst time to meet one.
//
// FENCE MATCHING IS DELIBERATELY SIMPLE: the Surface cell, markdown stripped, lowercased,
// whitespace-collapsed, a file's line number dropped, compared exactly. Two issues describing one surface in different words do
// not collide (a missed fence costs a merge conflict, which the conflict sweep already catches); a
// looser match would queue unrelated work (a false fence costs throughput, silently). Tighten it
// only with measured misses in hand.
//
// ONE PULL RULE FOR EVERY PULLER (#4393 slice 3). What may be pulled at all is `pullable` in
// labels.mjs (the board's Ready column: open, `ready`, buildable, not `in-progress`); this gate
// decides whether it may start NOW. A live session — the claim lanes ask through `gateAdmission`,
// `/work-issues` through the read-only CLI at the foot of this file:
//   node scripts/moneypenny/admission.mjs --check <n>   # {admit, reason, queuedBehind?}; exit 0 | 3
//   (`--check`, `--next` and `--queue` all step past a plan whose state block names nothing to
//   build, #5707 — so the listing never names a row `--check` refuses, #6279)
//   node scripts/moneypenny/admission.mjs --next        # the sweep's pick, same JSON; exit 0 | 3
//   node scripts/moneypenny/admission.mjs --queue       # the Ready column, in pick order (JSON)
// The CLI never comments and never labels. A session Eric starts by hand is the EXPEDITE class: it
// never asks, and is still counted — its PR names the issue, which derives `in-progress` (#4402).
//
// THE RETRY LIMIT is not a rule above, because it costs a read per pick: it is a hold, asked at the
// pick like #5707's (`retryHold`, `sweepHold`). A build that fails frees its slot, the freed slot
// wakes the sweep, and the sweep picks the same top-ranked issue again: #4621 started every 3 minutes
// for 38 minutes on 2026-10-27 and held the queue behind it the whole time.

import { isMain } from "../is-main.mjs";
import { blocksOf, classOf, kindIndex, kindOf } from "../rank.mjs";
import { ensureGhToken, ghRest, ghRestAll, sh } from "./gh.mjs";
import {
  boardedReason,
  FOOTER,
  LABELS,
  labelNames,
  notPullableReason,
  pullable,
} from "./labels.mjs";
import { nextUnheld, readPickupHold } from "./pickup-hold.mjs";
import { derivePrIssues, platterClosesByIssue } from "./pr-issues.mjs";
import {
  holdsCapSeat,
  isStartedPlan,
  NEXT_QUEUED,
  statusForIssue,
  subIssueCounts,
} from "./projects.mjs";
import {
  mayRetryThroughOutage,
  noteRetryHold,
  startsFrom,
  utcMidnight,
} from "./retry-hold-outage.mjs";
import { noticeLine, readWorkMode } from "./work-mode.mjs";

/** Hidden marker on every queue note, so the dedupe finds this lane's own comments. */
export const QUEUE_MARKER = "<!-- moneypenny:queued -->";

/** Surface cells that name no surface — each would otherwise fence every other issue saying it. */
const NO_SURFACE = new Set(["", "-", "—", "–", "n/a", "na", "none", "tbd", "?"]);

/** `x.ts:264`, `x.ts:264-270`, `x.mjs:12:3`: a line inside a file. Only after a file extension, so
 *  `localhost:3000` and `16:9` stay whole. */
const FILE_LINE = /(\.[a-z][a-z0-9]{0,4}):\d+(?:[-:]\d+)*/g;

const SURFACE_ROW = /^[ \t]*\|[ \t]*\**[ \t]*surface[ \t]*\**[ \t]*\|([^|\n]*)/im;

/**
 * The capsule's `| **Surface** | … |` cell, normalised for the fence: markdown links reduced to
 * their text, backticks and bold stripped, whitespace collapsed, lowercased, line numbers dropped.
 * Null when the body has no Surface row or the cell names nothing (`—`, `n/a`, `tbd`).
 *
 * WHY THE LINE GOES. The post-merge audit writes the cell as `file:line`, so two bugs in one file read
 * as two surfaces and both built at once.
 */
export function surfaceOf(body) {
  const m = SURFACE_ROW.exec(String(body ?? ""));
  if (!m) return null;
  const text = m[1]
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(FILE_LINE, "$1");
  return NO_SURFACE.has(text) ? null : text;
}

const hasLabel = (issue, name) => labelNames(issue?.labels).includes(name);

// ── the started-plan cap (#4393 slice 4) ─────────────────────────────────────────────────────────

/** Is this a plan that has not started yet — the only kind the started-plan cap ever refuses? */
export function isFreshPlan(issue) {
  const labels = labelNames(issue?.labels);
  return (
    labels.includes(LABELS.plan.name) &&
    !isStartedPlan({ labels, subIssues: subIssueCounts(issue) })
  );
}

// `holdsCapSeat` — does a started plan hold one of the cap's seats? — lives in projects.mjs since
// #6871 slice 2, beside the board rule that splits Next part queued from Next part needs approval
// on it; re-exported here for the callers that ask the gate.
export { holdsCapSeat };

/** The parent issue's number from a REST row's `parent_issue_url`, or null. */
export function parentNumberOf(issue) {
  const m = /\/issues\/(\d+)$/.exec(String(issue?.parent_issue_url ?? ""));
  return m ? Number(m[1]) : null;
}

/**
 * The open plans the board shows in **Next part queued** — the same `statusForIssue` the board's
 * columns come from, so the cap and the column a human reads never disagree, and the column's
 * description prints the cap (`dialSentences`, projects.mjs). A plan waiting on a person reads
 * Waiting on a person, and one whose remainder nobody has approved reads Next part needs approval;
 * neither is counted, since no builder can finish them.
 *
 * #6584's parked plan with no callout: `needs-eric` makes it unpullable however the label landed,
 * so no builder can finish it, and whether the ask is worded yet cannot change that — it holds no
 * seat. Since #6871 the board agrees: it reads Backlog until the ask is written, never a next-part
 * column, so this list and the column are one set with no exception.
 */
export function waitingPlans(openPlans = []) {
  return (openPlans ?? []).filter((p) => {
    if (!p) return false;
    const column = statusForIssue({
      number: p.number,
      state: String(p.state ?? "open").toLowerCase(),
      labels: labelNames(p.labels),
      subIssues: subIssueCounts(p),
      openSubIssues: p.openSubIssues,
    });
    return column === NEXT_QUEUED;
  });
}

/**
 * The pure admission decision. `inFlight` is every open issue carrying `in-progress` (this issue
 * is excluded here, so a caller may pass the raw list); `mode` is `readWorkMode()`'s result.
 *
 * @returns {{ admit: boolean, reason: string, queuedBehind?: number }}
 */
export function admitBuild({ issue, inFlight = [], mode, waiting }) {
  const fastTrack = hasLabel(issue, LABELS.fastTrack.name);
  const position = mode?.position;
  if (position === "halt") return { admit: false, reason: "work-mode is halt" };
  if (position === "conserve" && !fastTrack) {
    return { admit: false, reason: "queued: conserve mode" };
  }
  const others = (inFlight ?? []).filter((i) => i && i.number !== issue?.number);
  const cap = mode?.caps?.inFlightCap ?? 0;
  if (others.length >= cap) {
    if (!fastTrack) return { admit: false, reason: `queued: ${others.length} of ${cap} in flight` };
    // One fast-track build over the cap at a time (#6871 §6, call 6): a second urgent card waits
    // for the first, so `fast-track` cannot grow the in-flight count without bound.
    const urgent = others.find((i) => hasLabel(i, LABELS.fastTrack.name));
    if (urgent) {
      return {
        admit: false,
        reason: `queued: ${others.length} of ${cap} in flight, and fast-track #${urgent.number} is already building`,
        queuedBehind: urgent.number,
      };
    }
  }
  const planCap = mode?.caps?.startedPlanCap;
  // A fresh plan whose parent holds a seat IS that parent's remaining work — refusing it refuses
  // the very finishing the cap asks for (#5482 under #5494, 2026-10-18).
  const parent = parentNumberOf(issue);
  const finishing = parent !== null && (waiting ?? []).some((w) => w?.number === parent);
  if (
    Array.isArray(waiting) &&
    Number.isInteger(planCap) &&
    !fastTrack &&
    !finishing &&
    isFreshPlan(issue)
  ) {
    const idle = waiting.filter((i) => i && i.number !== issue?.number);
    if (idle.length >= planCap) {
      return {
        admit: false,
        reason: `queued: ${idle.length} started plans waiting (cap ${planCap}) — finish one before starting a new plan`,
      };
    }
  }
  const surface = surfaceOf(issue?.body);
  const blocker = surface ? others.find((i) => surfaceOf(i.body) === surface) : undefined;
  if (blocker) {
    return {
      admit: false,
      reason: `queued behind #${blocker.number} (same surface: ${surface})`,
      queuedBehind: blocker.number,
    };
  }
  return { admit: true, reason: fastTrack ? `admitted (fast-track, ${position})` : "admitted" };
}

/** The rank class (`P0`–`P3`) `npm run rank` gives an issue, from its labels and the count of open
 *  issues it blocks (`issue_dependencies_summary.blocking`, which the REST row carries). */
const rankOf = (i) => classOf({ labels: labelNames(i.labels), blocks: blocksOf(i) });

/** Where an issue's Kind sits in the lane order (`KINDS`, rank.mjs): 0 pulls first inside a lane. */
const kindRankOf = (i) => kindIndex(kindOf({ labels: labelNames(i.labels), blocks: blocksOf(i) }));

/**
 * THE PULL ORDER: the pullable issues (`pullable`, labels.mjs) in the order a puller takes them —
 * the order the board's lanes show (#6871 §4): class (a hand-set `P0`–`P3` wins; `fast-track` is
 * P0), then Kind (fix first, bug, blocks other work, slows delivery, member asked, improvement,
 * idea), then lowest issue number, which is oldest first. A bug is P1 and sorts first inside it, so
 * it still pulls ahead of standard work and of blockers (Eric, 2026-09-30: bugs found mid-build are
 * the next pull); a `fast-track` card set to a lower lane by hand waits in that lane.
 * Oldest-first alone picked a P3 idea (#784) over P0 work on the sweep's first live tick.
 */
export function pullQueue(readyIssues = [], opts) {
  return (readyIssues ?? []).filter((i) => i && pullable(i, opts)).sort(pullOrder);
}

/** `pullQueue`'s comparator alone, for a list that is not pullable: the recount's in-flight one. */
export function pullOrder(a, b) {
  return (
    rankOf(a).cls.localeCompare(rankOf(b).cls) ||
    kindRankOf(a) - kindRankOf(b) ||
    (a.number ?? 0) - (b.number ?? 0)
  );
}

/**
 * For the retry sweep: the first issue in `pullQueue` order the gate admits, or null. One per
 * call — admitting it changes the in-flight list the next pick sees. `waiting` is `waitingPlans`
 * over the open plans; without it a fresh plan the cap would refuse could top the pick every tick
 * and starve the feedback items queued behind it.
 */
export function nextAdmissible(readyIssues = [], inFlight = [], mode, waiting) {
  return (
    pullQueue(readyIssues).find((issue) => admitBuild({ issue, inFlight, mode, waiting }).admit) ??
    null
  );
}

/**
 * The whole question a puller asks before starting `issue` (#4393 criteria 10–11): is it pullable
 * at all, then would the gate admit it now. Pure; the CLI's `--check` is this plus the reads.
 *
 * @returns {{ admit: boolean, reason: string, queuedBehind?: number }}
 */
export function checkAdmission({ issue, inFlight = [], mode, waiting, interactive = false }) {
  const notPullable = notPullableReason(issue, { interactive });
  if (notPullable) return { admit: false, reason: `not pullable: ${notPullable}` };
  return admitBuild({ issue, inFlight, mode, waiting });
}

// ── the retry limit (#6470) ──────────────────────────────────────────────────────────────────────

/** How many builds the sweep starts on one issue in a UTC day with nothing merged to show for it. */
export const MAX_STARTS_PER_DAY = 3;

/**
 * Why the sweep leaves this issue alone for the rest of the UTC day, or null. Pure over the REST
 * issue events, so the count survives a runner: nothing is written to keep it.
 *
 * A START IS `in-progress` GOING ON. Every claim path writes it, whether the build then dies in 30
 * seconds or runs to the end, and it costs no new label or comment. It is also why a green build
 * that did nothing counts: an issue still `ready` after three goes needs something a fourth will not
 * bring. A merged PR naming the issue says the builds are working, so only the starts after it count
 * (`mergedMs`); a plan shipping slices all day is never refused. An open PR never gets this far:
 * `withoutOpenPr` drops it from the pool first.
 */
export function retryHoldReason({ events = [], mergedMs = null, now }) {
  const starts = startsFrom(events, Math.max(utcMidnight(now), mergedMs ?? 0)).length;
  return starts >= MAX_STARTS_PER_DAY
    ? `${starts} builds started today with nothing merged since, so the sweep tries it again after midnight UTC`
    : null;
}

/** Issue → when a PR naming it last merged, in ms, from the most recently updated closed PRs. */
function mergedAtOf(rows) {
  const merged = new Map();
  for (const pr of rows) {
    const at = Date.parse(pr?.merged_at ?? "");
    if (Number.isNaN(at)) continue;
    for (const n of derivePrIssues({ title: pr.title, body: pr.body, headRef: pr.head?.ref })) {
      merged.set(n, Math.max(merged.get(n) ?? 0, at));
    }
  }
  return merged;
}

/**
 * The live read behind `retryHoldReason`, as a hold for `nextUnheld`. FAIL-OPEN, `readPickupHold`'s
 * doctrine: one more retry is the status quo, and a queue stalled by a read error is worse.
 *
 * WHAT THIS COSTS (#6319, the App's bucket ran out once), each time the queue is read: nothing when
 * no pick is admissible; one call for a healthy pick; for a refused pick one call, plus the merged-PR
 * list once however many are refused. A push tick's peek and the run it dispatches each read the
 * queue once. Only the sweep and `--next` ask. A `ready` label event is someone asking for this build
 * now, and `--check` is a live session, which is not the lane that is retrying. Once a refused pick's
 * last start is an hour old, up to `OUTAGE_PEER_READS` more histories (retry-hold-outage.mjs), which also
 * holds what tells one issue's failing build from a lane outage. `run` writes the note on the issue;
 * only the claim passes it, so a peek and the CLI stay read-only.
 *
 * @returns {(issue: {number: number}, pool?: object[]) => string | null}
 */
export function retryHold({
  now = Date.now(),
  log = console.log,
  readAll = ghRestAll,
  read = ghRest,
  run,
} = {}) {
  let closed;
  let merged;
  const seen = new Map();
  const eventsOf = (n) => {
    if (!seen.has(n)) seen.set(n, readAll(`issues/${n}/events`));
    return seen.get(n);
  };
  return (issue, pool = []) => {
    try {
      const events = eventsOf(issue.number);
      if (!retryHoldReason({ events, now })) return null;
      closed ??= read("pulls?state=closed&sort=updated&direction=desc&per_page=100") ?? [];
      merged ??= mergedAtOf(closed);
      const mergedMs = merged.get(issue.number);
      const reason = retryHoldReason({ events, mergedMs, now });
      if (!reason) return null;
      const peersOf = () => pullQueue(pool);
      const ctx = { issue, events, mergedMs, closed, peersOf, seen, eventsOf, now, log };
      if (mayRetryThroughOutage({ ...ctx, limit: MAX_STARTS_PER_DAY })) return null;
      if (run) noteRetryHold({ issue, reason, now, readAll, run, log });
      return reason;
    } catch (err) {
      log(
        `::warning::#${issue.number}'s build history could not be read — treating it as pullable: ${String(err?.message ?? err).slice(0, 200)}`,
      );
      return null;
    }
  };
}

/** Everything the unattended sweep steps past at the pick: nothing to build, or retried enough. */
export function sweepHold({ now = Date.now(), ...rest } = {}) {
  const retried = retryHold({ now, ...rest });
  return (issue, pool) => readPickupHold(issue, { ...rest, now }) ?? retried(issue, pool);
}

/** The first body line a queue note carries — also the dedupe key. */
const reasonLine = (reason) => `⏸ **Not started yet** — ${reason}.`;

/** The comment a refused issue gets. Carries the lane FOOTER and the hidden marker. */
export function queueNote(reason) {
  return [
    QUEUE_MARKER,
    reasonLine(reason),
    "",
    "This issue keeps `ready`; the lane retries it on a later tick — nothing to do here. " +
      "An urgent bug or CVE can take `fast-track` to skip the queue (one fast-track build over " +
      "the cap at a time; never the halt, never the same-surface fence).",
    "",
    FOOTER,
  ].join("\n");
}

/** Did this lane's newest queue note already say exactly this? (Comments oldest-first, as gh.) */
export function isDuplicateQueueNote(comments = [], reason) {
  const ours = (comments ?? []).filter((c) => String(c?.body ?? "").includes(QUEUE_MARKER));
  const newest = ours[ours.length - 1];
  return Boolean(newest && String(newest.body).includes(reasonLine(reason)));
}

/**
 * Open issues carrying `label`, OLDEST FIRST, over REST (the core bucket — gh.mjs's header). One
 * page of 100: for `in-progress` the cap is single digits, so 100 is far past any legitimate state;
 * for `ready` the sweep wants the oldest, which is exactly what the first ascending page holds.
 * PRs are dropped (the issues endpoint returns them too). A non-list answer throws — never "none".
 */
export function readOpenIssues(label, exec = sh) {
  const rows = JSON.parse(
    exec("gh", [
      "api",
      `repos/{owner}/{repo}/issues?state=open&labels=${label}&sort=created&direction=asc&per_page=100`,
    ]) || "[]",
  );
  if (!Array.isArray(rows)) throw new Error(`the open \`${label}\` read did not return a list`);
  return rows
    .filter((r) => !r.pull_request)
    .map((r) => ({
      number: r.number,
      title: r.title ?? "",
      state: r.state ?? "open",
      body: r.body ?? "",
      labels: r.labels ?? [],
      createdAt: r.created_at,
      issue_dependencies_summary: r.issue_dependencies_summary, // the pull rule's blocker count
      parent_issue_url: r.parent_issue_url, // the cap's "finishing a started plan" exemption
      sub_issues_summary: r.sub_issues_summary, // the started-plan cap's "has it started?"
      user: r.user ? { login: r.user.login } : undefined, // the Blocked rule's callout check
    }));
}

/**
 * Every open `plan` issue, PAGINATED (85 were open on 2026-10-05 — one page of 100 is not enough
 * headroom, and a truncated list would undercount Next part queued and let a fresh plan through).
 * Same row shape as `readOpenIssues`. `ghRestAll` throws rather than hand back half a list.
 */
export function readOpenPlans(readAll = ghRestAll) {
  return readAll(`issues?state=open&labels=${LABELS.plan.name}`)
    .filter((r) => r && !r.pull_request)
    .map((r) => ({
      number: r.number,
      title: r.title ?? "",
      state: r.state ?? "open",
      body: r.body ?? "",
      labels: r.labels ?? [],
      createdAt: r.created_at,
      sub_issues_summary: r.sub_issues_summary,
      parent_issue_url: r.parent_issue_url,
    }))
    .map((plan) => withOpenSubIssues(plan, readAll));
}

/**
 * Attach a started plan's open sub-issues (number + labels) — what `holdsCapSeat` reads. One REST
 * read per started plan with open sub-issues (about ten), none for the rest; a started plan with
 * no open sub-issue gets `[]` for free. A failed read leaves the row un-enriched, which keeps its
 * seat: the cap never loosens on a read it could not make. The board's one-issue sync asks the
 * same question of one plan (projects-sync.mjs, #6871 slice 2).
 */
export function withOpenSubIssues(plan, readAll = ghRestAll) {
  const subIssues = subIssueCounts(plan);
  if (!isStartedPlan({ labels: labelNames(plan.labels), subIssues })) return plan;
  if (subIssues.total - subIssues.completed <= 0) return { ...plan, openSubIssues: [] };
  try {
    const rows = readAll(`issues/${plan.number}/sub_issues`);
    const open = rows.filter((r) => r && String(r.state ?? "open").toLowerCase() === "open");
    return {
      ...plan,
      openSubIssues: open.map((r) => ({ number: r.number, labels: r.labels ?? [] })),
    };
  } catch {
    return plan;
  }
}

/**
 * What the cap needs for one issue: the Next part queued list, and the issue with its own
 * sub-issue counts taken from the plan list when the caller's copy lacks them (an event payload or `gh issue view`
 * JSON may; the REST plan list always carries `sub_issues_summary`). Pure.
 */
export function startedPlanInputs(issue, openPlans = []) {
  const self = (openPlans ?? []).find((p) => p?.number === issue?.number);
  const withCounts =
    self && issue?.sub_issues_summary === undefined
      ? { ...issue, sub_issues_summary: self.sub_issues_summary }
      : issue;
  return { issue: withCounts, waiting: waitingPlans(openPlans) };
}

/** Every open issue carrying `in-progress` — the list the cap and the fence count. */
export const readInFlight = (exec = sh) => readOpenIssues(LABELS.inProgress.name, exec);

/** Oldest-first `{ body }` comments over REST — `gh issue view` is GraphQL, refused in a cloud
 *  session (2026-10-18). `--jq` prints one JSON object per line, across every page. */
const readComments = (n) =>
  sh("gh", [
    "api",
    "--paginate",
    `repos/{owner}/{repo}/issues/${n}/comments?per_page=100`,
    "--jq",
    ".[] | {body, createdAt: .created_at}",
  ])
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));

const postComment = (n, body) => sh("gh", ["issue", "comment", String(n), "--body", body]);

/**
 * The impure call both claim lanes make. Reads the dial and the in-flight list, asks `admitBuild`,
 * and on refusal posts ONE queue note (skipped when the newest one already says the same thing).
 * An unreadable in-flight list refuses without a note — fail closed, and a GitHub blip is not news
 * for the issue's thread. A broken work-mode CONFIG still throws (work-mode.mjs's doctrine).
 *
 * @returns {{ admit: boolean, reason: string, queuedBehind?: number }}
 */
export function gateAdmission(issue, deps = {}) {
  const {
    readMode = () => readWorkMode(),
    readInFlight: inFlightOf = () => readInFlight(),
    readPlans = () => readOpenPlans(),
    started = false,
    comments = readComments,
    comment = postComment,
    log = console.log,
  } = deps;
  const mode = readMode();
  if (mode.warning) log(`::warning::${mode.warning}`);
  log(noticeLine(mode));
  let inFlight;
  try {
    inFlight = inFlightOf();
  } catch (err) {
    const reason = "queued: the in-flight list could not be read";
    log(`::warning::#${issue.number} ${reason} — ${String(err?.message).slice(0, 200)}`);
    return { admit: false, reason };
  }
  let verdict = admitBuild({ issue, inFlight, mode });
  // The started-plan cap reads the open plans only when everything cheaper has admitted and the
  // issue might be a fresh plan: a feedback item, a continuation (`started`), a plan already
  // carrying `next-slice`, or a halt costs no read.
  if (verdict.admit && !started && isFreshPlan(issue)) {
    let gated;
    try {
      gated = startedPlanInputs(issue, readPlans());
    } catch (err) {
      const reason = "queued: the open plans could not be read";
      log(`::warning::#${issue.number} ${reason} — ${String(err?.message).slice(0, 200)}`);
      return { admit: false, reason };
    }
    verdict = admitBuild({ issue: gated.issue, inFlight, mode, waiting: gated.waiting });
  }
  if (verdict.admit) {
    log(`::notice::#${issue.number} ${verdict.reason}`);
    return verdict;
  }
  log(`::notice::not building #${issue.number} — ${verdict.reason}`);
  noteQueued(issue, verdict.reason, { comments, comment, log });
  return verdict;
}

/** ONE queue note per reason: skipped when the newest one already says the same; best-effort. */
function noteQueued(issue, reason, { comments, comment, log }) {
  try {
    if (isDuplicateQueueNote(comments(issue.number), reason)) {
      log(`· #${issue.number} already carries this queue note — not repeating it`);
    } else {
      comment(issue.number, queueNote(reason));
    }
  } catch (err) {
    log(
      `::warning::could not post the queue note on #${issue.number}: ${String(err?.stderr || err?.message).slice(0, 200)}`,
    );
  }
}

// ── the recount after the mark (#7316) ───────────────────────────────────────────────────────────
//
// THE RACE IT CLOSES. `gateAdmission` reads the in-flight list, then the claim marks its issue: a
// check, then an act, with nothing atomic between. On 2026-11-10 a clear-path pass made 22 issues
// ready 2 s apart; each label event ran its own claim, each read the count before the others had
// marked, and 9 builds started against a surge cap of 6. The cap is the spend dial, and raising it
// is Eric's alone. GitHub offers no lock a claim could take, and putting label claims in the
// workflow's `scan` concurrency group edits a protected file, so the fix lives here: MARK, RE-READ,
// WITHDRAW. Every claim marks first, then counts again with itself in the list, and gives its seat
// back if the count shows it past the cap.
//
// WHY SEATS GO BY WHEN EACH MARK LANDED, NOT BY THE PULL ORDER ALONE. A claim that re-read before a
// rival marked saw room and stayed, and it cannot be told to leave later. A rival higher in the
// pull order that ranked itself ahead of it would also stay, and the count would be one over — the
// same check-then-act, moved one step later. So an earlier mark always holds its seat ahead of a
// later one. The pull order decides between marks GitHub stamps in the same second, which is what
// "two issues compete for the last seat" can mean safely: both marked before either could have
// seen the other.
//
// WHY THE WAIT. Two marks in one second are only both visible after that second has ended, so a
// claim that is not alone waits `SETTLE_MS` before the count that decides. A lone claim — nothing
// else in flight on the first re-read — keeps its seat at once, so the common case pays one read
// and no wait (a fresh issue started in 0.45 min before this; the issue's constraint). Its one
// residual: `inFlightCap` same-second rivals all ranked above a claim that saw itself alone. Reading
// each in-flight issue's mark time costs one events read apiece, paid only when the count is over.
//
// FAILS CLOSED, like the gate: an unreadable in-flight list withdraws; another issue's unreadable
// mark time holds its seat ahead of this one; this issue's own unreadable mark time ranks it last.
// A withdrawal is not a start the retry limit counts (`WITHDRAWN_MS`, retry-hold-outage.mjs).

/** How long a claim that is not alone waits after marking, before the count that decides. */
export const SETTLE_MS = 2000;

const sleepMs = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** One issue's label events over REST through `gh` (`readComments`' shape), one object a line. */
const readLabelEvents = (n) =>
  sh("gh", [
    "api",
    "--paginate",
    `repos/{owner}/{repo}/issues/${n}/events?per_page=100`,
    "--jq",
    '.[] | select(.event == "labeled" or .event == "unlabeled") | {event, label, created_at}',
  ])
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));

/** When `in-progress` last went on, in ms, from an issue's events; null when it never did. */
export function markedAtOf(events) {
  const at = (events ?? [])
    .filter((e) => e?.event === "labeled" && e.label?.name === LABELS.inProgress.name)
    .map((e) => Date.parse(e?.created_at ?? ""))
    .filter((ms) => !Number.isNaN(ms));
  return at.length ? Math.max(...at) : null;
}

/**
 * Does `issue` hold a seat among the in-flight issues? Pure. Seat order: the earlier mark first
 * (by the second GitHub stamped it), the pull order between marks in the same second. The first
 * `inFlightCap` are seated; past them, one `fast-track` card with no other `fast-track` ahead of
 * it takes the one seat over the cap (#6871 call 6, `admitBuild`'s rule 3). `markedAt` maps an
 * issue number to its mark in ms; a missing entry ranks first, except this issue's own, which
 * ranks last — both fail closed.
 *
 * @returns {{ seated: boolean, count: number, cap: number, urgent?: number }}
 */
export function seatOf({ issue, inFlight = [], mode, markedAt = new Map() }) {
  const cap = mode?.caps?.inFlightCap ?? 0;
  const list = [issue, ...(inFlight ?? []).filter((i) => i && i.number !== issue.number)];
  if (list.length <= cap) return { seated: true, count: list.length, cap };
  const secondOf = (i) => {
    const ms = markedAt.get(i.number);
    if (ms == null) return i.number === issue.number ? Infinity : -Infinity;
    return Math.floor(ms / 1000);
  };
  const order = [...list].sort((a, b) => secondOf(a) - secondOf(b) || pullOrder(a, b));
  let urgent;
  for (const [index, i] of order.entries()) {
    const fastTrack = hasLabel(i, LABELS.fastTrack.name);
    const seated = index < cap || (fastTrack && urgent === undefined);
    if (i.number === issue.number) return { seated, count: list.length, cap, urgent };
    if (fastTrack) urgent ??= i.number;
  }
  return { seated: false, count: list.length, cap, urgent }; // unreachable: `issue` is in `list`
}

/**
 * The impure recount every claim lane runs right after it marks `issue` in progress, and before it
 * hands the build its number. Same deps as `gateAdmission`, plus `readEvents` (an issue's events,
 * for its mark time) and `settle` (the wait). On a withdrawal it posts the same deduped queue note
 * a refusal gets; taking the mark and the lease back off is the caller's, since only it holds them.
 *
 * @returns {{ keep: boolean, reason: string }}
 */
export function recountAfterMark(issue, deps = {}) {
  const {
    readMode = () => readWorkMode(),
    readInFlight: inFlightOf = () => readInFlight(),
    readEvents = readLabelEvents,
    settle = sleepMs,
    comments = readComments,
    comment = postComment,
    log = console.log,
  } = deps;
  const withdraw = (reason) => {
    log(`::notice::withdrawing #${issue.number} — ${reason}`);
    noteQueued(issue, reason, { comments, comment, log });
    return { keep: false, reason };
  };
  const recount = () => {
    try {
      return { inFlight: inFlightOf() };
    } catch (err) {
      log(
        `::warning::#${issue.number} in-flight re-read failed — ${String(err?.message).slice(0, 200)}`,
      );
      return { failed: true };
    }
  };
  const unread = "queued: the in-flight list could not be re-read";
  const first = recount();
  if (first.failed) return withdraw(unread);
  if (!first.inFlight.some((i) => i && i.number !== issue.number)) {
    return { keep: true, reason: "the only build in flight" };
  }
  settle(SETTLE_MS);
  const second = recount();
  if (second.failed) return withdraw(unread);
  const mode = readMode();
  const quick = seatOf({ issue, inFlight: second.inFlight, mode });
  if (quick.count <= quick.cap) {
    return { keep: true, reason: `${quick.count} of ${quick.cap} in flight` };
  }
  const markedAt = new Map();
  for (const i of [issue, ...second.inFlight]) {
    if (!i || markedAt.has(i.number)) continue;
    try {
      markedAt.set(i.number, markedAtOf(readEvents(i.number)));
    } catch (err) {
      log(
        `::warning::#${i.number}'s mark time could not be read — ${String(err?.message).slice(0, 200)}`,
      );
      markedAt.set(i.number, null);
    }
  }
  const seat = seatOf({ issue, inFlight: second.inFlight, mode, markedAt });
  if (seat.seated) {
    log(
      `::notice::#${issue.number} keeps its seat — ${seat.count} marked against a cap of ${seat.cap}`,
    );
    return { keep: true, reason: `seated (${seat.count} marked, cap ${seat.cap})` };
  }
  const urgent =
    hasLabel(issue, LABELS.fastTrack.name) && seat.urgent !== undefined
      ? `, and fast-track #${seat.urgent} is already building`
      : "";
  return withdraw(`queued: ${seat.count - 1} of ${seat.cap} in flight${urgent}`);
}

/**
 * THE FRESH RE-READ (#5266). A `ready` label event carries the issue as it stood the instant the
 * label landed; a blocked-by link added a second later is not in it, so #5262 and #5317 were both
 * claimed while blocked. A claim asks the one pull rule again over a fresh REST row before
 * admission. An unreadable row refuses — fail closed, as the in-flight read does; the retry sweep
 * reads fresh rows and tries again on a later tick.
 *
 * @returns {string | null} why the issue may not be pulled now, or null when it may
 */
export function recheckPullable(issue, read = readIssue, boarded = readBoarded) {
  let fresh;
  try {
    fresh = read(issue.number);
  } catch (err) {
    return `queued: #${issue.number} could not be re-read — ${String(err?.message).slice(0, 200)}`;
  }
  // The platter read comes last, so an issue the labels already refuse costs no PR list.
  return notPullableReason({ ...issue, ...fresh }) ?? boardedReason(issue.number, boarded());
}

/**
 * Issue → the open platter PR that closes it (#6191, `platterClosesByIssue`). Both claim lanes ask
 * it after their label checks pass. FAIL-OPEN to an empty map, as the sweep's own open-PR read is
 * (`readOpenPrIssues`, index.mjs): a failed read costs at most one empty build, which is smaller
 * than refusing every claim on a GitHub blip.
 */
export function readBoarded(list = () => ghRestAll("pulls?state=open"), log = console.log) {
  try {
    return platterClosesByIssue(list());
  } catch (err) {
    log(
      `::warning::the open platters could not be read — not screening for boarded issues: ${String(err?.message).slice(0, 200)}`,
    );
    return new Map();
  }
}

// ── the CLI (#4393 slice 3) — read-only; never comments, never labels ────────────────────────────

/** One issue over REST (core bucket). A PR number throws: a PR is never pulled. */
export function readIssue(n, exec = sh) {
  const r = JSON.parse(exec("gh", ["api", `repos/{owner}/{repo}/issues/${n}`]) || "{}");
  if (r.pull_request) throw new Error(`#${n} is a pull request, not an issue`);
  if (!r.number) throw new Error(`#${n} did not read as an issue`);
  const { number, title = "", state = "open", body = "", labels = [], created_at } = r;
  const { issue_dependencies_summary, sub_issues_summary } = r;
  return {
    number,
    title,
    state,
    body,
    labels,
    createdAt: created_at,
    issue_dependencies_summary,
    sub_issues_summary,
  };
}

const USAGE = "usage: admission.mjs --check <issue-number> | --next | --queue";

/**
 * The CLI, every read injectable. Exit codes: 0 admitted (or `--queue` printed), 3 refused —
 * including an unreadable issue or in-flight list (fail closed, as `gateAdmission` does), 2 a usage
 * error. A broken work-mode CONFIG still throws (work-mode.mjs's doctrine), so the shell sees 1.
 */
export function runCli(argv = [], io = {}) {
  const {
    readMode = () => readWorkMode(),
    readInFlight: inFlightOf = () => readInFlight(),
    readReady = () => readOpenIssues(LABELS.ready.name),
    readIssue: issueOf = (n) => readIssue(n),
    readPlans = () => readOpenPlans(),
    readHold = (issue) => readPickupHold(issue, { log: printErr }),
    print = (line) => console.log(line),
    printErr = (line) => console.error(line),
    readRetry = retryHold({ log: printErr }), // `--next` only: it mirrors the sweep
  } = io;
  const out = (verdict) => {
    print(JSON.stringify(verdict));
    return verdict.admit ? 0 : 3;
  };
  const refuse = (reason, err) =>
    out({ admit: false, reason: `${reason}: ${err?.message ?? err}` });
  if (argv.includes("--queue")) {
    let ready;
    try {
      ready = readReady();
    } catch (err) {
      printErr(`the open \`ready\` issues could not be read: ${err?.message ?? err}`);
      return 3;
    }
    // `--queue` and `--check` are /work-issues' reads — a live session, so `needs-session` is
    // its to build (#5236). `--next` mirrors the unattended sweep and keeps refusing it.
    // A held plan (#5707) is dropped here too: `--check` refuses it, and /work-issues ends its pass
    // on a refusal, so listing it would stop the pass before any row behind it is built (#6279).
    // The hold read costs nothing on a non-plan row.
    const rows = pullQueue(ready, { interactive: true })
      .filter((i) => {
        const hold = readHold(i);
        if (hold) printErr(`::notice::--queue — skipping #${i.number}, ${hold}`);
        return !hold;
      })
      // `class` and `why` make the order legible: the registry's "Priority only with a reader"
      // check (`npm run queue`) reads this to see a hand-set P-label land where the rule says.
      .map((i) => {
        const { cls, why } = rankOf(i);
        return { number: i.number, title: i.title ?? "", class: cls, why };
      });
    print(JSON.stringify(rows));
    return 0;
  }
  const checkIdx = argv.indexOf("--check");
  const n = checkIdx >= 0 ? Number(argv[checkIdx + 1]) : null;
  if (!(argv.includes("--next") || (Number.isInteger(n) && n > 0))) {
    printErr(USAGE);
    return 2;
  }
  const mode = readMode();
  let inFlight;
  try {
    inFlight = inFlightOf();
  } catch (err) {
    return refuse("the in-flight list could not be read", err);
  }
  if (argv.includes("--next")) {
    let ready;
    let waiting;
    try {
      ready = readReady();
    } catch (err) {
      return refuse("the open `ready` issues could not be read", err);
    }
    try {
      waiting = waitingPlans(readPlans());
    } catch (err) {
      return refuse("the open plans could not be read", err);
    }
    const pickOf = (rest) => nextAdmissible(rest, inFlight, mode, waiting);
    const holdOf = (issue, pool) => readHold(issue) ?? readRetry(issue, pool);
    const { pick } = nextUnheld(ready, pickOf, holdOf, { log: printErr });
    if (!pick) {
      const why = `nothing admissible (${pullQueue(ready).length} pullable, ${inFlight.length} in flight, ${waiting.length} plans waiting, work-mode=${mode.position})`;
      return out({ admit: false, reason: why });
    }
    return out({ number: pick.number, ...admitBuild({ issue: pick, inFlight, mode, waiting }) });
  }
  let issue;
  try {
    issue = issueOf(n);
  } catch (err) {
    return refuse(`#${n} could not be read`, err);
  }
  let gated;
  try {
    gated = checkOne(issue, { inFlight, mode, readPlans, readHold });
  } catch (err) {
    return refuse("the open plans could not be read", err);
  }
  return out({ number: n, ...gated });
}

/**
 * `--check`'s verdict for one issue: the pull rule and the gate, the started-plan cap for a fresh
 * plan, then — only when all of that admits — the #5707 hold: the sweep steps past a plan whose
 * state block names nothing to build, and a live session asking about it gets the same answer
 * (Eric's 2026-10-19 pass admitted #4450 here). Throws when the open plans cannot be read.
 */
function checkOne(issue, { inFlight, mode, readPlans, readHold }) {
  let verdict = checkAdmission({ issue, inFlight, mode, interactive: true });
  if (verdict.admit && isFreshPlan(issue)) {
    const gated = startedPlanInputs(issue, readPlans());
    verdict = checkAdmission({ inFlight, mode, interactive: true, ...gated });
  }
  const hold = verdict.admit ? readHold(issue) : null;
  return hold ? { admit: false, reason: `not buildable now: ${hold}` } : verdict;
}

if (isMain(import.meta.url)) {
  // A session signed in only through `gh` has no token for the curl reads. Every plan row then read
  // as a 401, failed open and stayed listed, so --queue named plans --check refused (#6326's audit).
  ensureGhToken();
  process.exitCode = runCli(process.argv.slice(2));
}
