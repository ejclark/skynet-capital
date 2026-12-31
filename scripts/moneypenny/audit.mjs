// THE LOOP'S EYES — the stall/silent-feedback audit lane. Split out of moneypenny.mjs (formerly postmaster.mjs; 2026-08-26,
// the noExcessiveLinesPerFile split). The plan-ready stall check (#897, closing #877's deferred
// slice 3) joined 2026-08-29: a plan issue whose ready-flip comment never got claimed or built is
// the same "silence looks like nothing happened" failure mode as the other two lanes here.
import { existsSync } from "node:fs";
import { clockIntents, clockOrUnknown } from "./clock-watch.mjs";
import { discoveryPrsOrNone, discoverySweep } from "./discovery-pr-sweep.mjs";
import { driftChoreFromRepo } from "./drift-chore.mjs";
import { ghRestAll, sh } from "./gh.mjs";
import { headlessOrNone, nudgeIntents } from "./headless-pr.mjs";
import { FOOTER, LABELS, PARKING_LABELS } from "./labels.mjs";
import { hasPlanLabel, isReadySignal } from "./plan-claim.mjs";
import { redLaneIntents, redLaneOrNone } from "./red-lane-pr.mjs";
import { researchPrsOrNone, researchSweep } from "./research-pr-sweep.mjs";
import { withoutSlotWaits } from "./slot-wait.mjs";
import { rearmIntents, strandedOrNone } from "./stranded-pr.mjs";
import { stuckBranchesOrNone, updateIntents } from "./stuck-branch-update.mjs";
import { loadWorkModeConfig, readWorkMode } from "./work-mode.mjs";
import { endedDialTidy, workModeRetitle } from "./work-mode-title.mjs";

/**
 * #1403 — how many times a conflicted PR gets re-dispatched before this lane stops trying and
 * escalates to `needs-eric` instead. Without a ceiling, a PR that can never merge cleanly (a real
 * logic conflict, not just `main` moving) would draw an Opus repair session every time it re-dirties,
 * forever. Exported so the spec can assert the ceiling without hard-coding the number twice.
 */
export const CONFLICT_REPAIR_CAP = 3;

/**
 * Pure: the open PRs whose merge conflict earns a repair session. Dependabot's are left out: it
 * rebases its own branch whenever `main` moves, so the session has nothing to do. All seven sent to
 * dependabot PRs from 2026-12-08 to 12-22 ended "already rebased, nothing pushed", at about $0.60
 * each. `gh pr list` names it `app/dependabot`; the REST name is `dependabot[bot]`.
 * @param {{ number: number, title: string, headRefOid?: string, mergeable?: string, author?: { login?: string } }[]} prs
 */
export const conflictsToRepair = (prs) =>
  prs
    .filter((p) => p.mergeable === "CONFLICTING")
    .filter((p) => !["app/dependabot", "dependabot[bot]"].includes(p.author?.login ?? ""))
    .map((p) => ({ title: p.title, number: p.number, headRefOid: p.headRefOid }));

/** The hidden memory `commentAndFlagConflict` embeds in every conflict comment it posts — the sha
 *  and attempt number a re-dispatch decision was made at (see `audit()`'s conflict loop below). */
export const CONFLICT_MARKER = /<!-- moneypenny:conflict sha=(\S+) attempt=(\d+) -->/;

/**
 * Did this issue get an ANSWER? A linked PR (open or merged) is an answer; a closed issue is an
 * answer; a terminal label is an answer. Comments are not — the lane comments before it works.
 * Pure so the fixtures can drive every branch.
 */
export function answered(issue = {}) {
  if (issue.state && String(issue.state).toUpperCase() === "CLOSED") return true;
  const linked = issue.closedByPullRequests ?? issue.linkedPullRequests ?? [];
  return Array.isArray(linked) && linked.length > 0;
}

const labelNames = (issue) =>
  (issue?.labels ?? []).map((l) => (typeof l === "string" ? l : l?.name));

/**
 * Is this a feedback issue owed an answer it has not had? `feedback`, never `ready`-less (a Backlog
 * issue waits on an explicit `ready`, so "no answer yet — re-apply `feedback`" was wrong advice to
 * every bug filed without one: #5667, 23 of 23 open bugs on 2026-10-18), no linked PR, and none of
 * the labels that already speak for it. `ready` is never removed by a lane, so its absence means
 * "never readied". Pure — `gatherAuditDeps` applies it to the open-issue read.
 */
export function owedAnswer(issue = {}) {
  const names = labelNames(issue);
  // `needs-session` too (#8005): the pull rule keeps every lane off it, so a re-label retries nothing.
  const spoke = [
    LABELS.needsEric.name,
    LABELS.needsInfo.name,
    LABELS.nextSlice.name,
    LABELS.needsSession.name,
  ];
  return (
    names.includes("feedback") &&
    names.includes(LABELS.ready.name) &&
    !answered(issue) &&
    !names.some((n) => spoke.includes(n))
  );
}

/**
 * When this issue last BEGAN waiting for an answer (#6042): the latest `ready` or `feedback`
 * added, or a parking label (`PARKING_LABELS`), `next-slice` or `needs-session` removed — each is the moment the
 * claim paths treat as an unpark. Every parking label counts (#6287): the plan clock missed
 * `needs-design` / `hold-merge` removals, so an unparked plan read as stalled since its old flip.
 * `fallback` (its `createdAt`) covers an issue whose timeline shows none of them.
 * Pure over the REST issue timeline.
 */
export function waitingSince(timeline = [], fallback = undefined) {
  const added = [LABELS.ready.name, "feedback"];
  const removed = [...PARKING_LABELS, LABELS.nextSlice.name, LABELS.needsSession.name];
  const starts = (timeline ?? [])
    .filter(
      (e) =>
        (e?.event === "labeled" && added.includes(e.label?.name)) ||
        (e?.event === "unlabeled" && removed.includes(e.label?.name)),
    )
    .map((e) => Date.parse(e.created_at))
    .filter(Number.isFinite);
  return starts.length ? new Date(Math.max(...starts)).toISOString() : fallback;
}

/**
 * The silent-feedback candidates `audit()` thresholds: issues owed an answer, minus any marked
 * `in-progress` (a build is running; if it dies, #3960 takes the label off and the issue is a
 * candidate again on the next push) and any already flagged (their memory holds, so the timeline
 * read would buy nothing). `timelineOf(n)` is the one network read, made only for what survives.
 */
export function silentFeedbackFrom(issues = [], timelineOf = () => [], nowMs = 0, flagged = []) {
  return (issues ?? [])
    .filter(owedAnswer)
    .filter((i) => !labelNames(i).includes(LABELS.inProgress.name))
    .filter((i) => !flagged.includes(i.number))
    .map((i) => {
      const since = waitingSince(timelineOf(i.number), i.createdAt ?? i.updatedAt);
      const hoursWaiting = Math.floor((nowMs - Date.parse(since)) / 3_600_000);
      return { title: i.title, number: i.number, hoursWaiting };
    });
}

/** Flags the event-research and CI-capsule writers own: they gate paid repair work under a
 *  protected prompt, so no clear here ever touches them (#6042). */
const repairWriterFlag = (i) =>
  labelNames(i).includes(LABELS.ciFailure.name) ||
  String(i.title ?? "").startsWith("[event-research]");

/**
 * The silent-feedback writer's flags whose test no longer holds (#6042): `stall-flagged` on a
 * `feedback` issue that is not owed an answer any more. Plan flags clear through `planStallFrom`,
 * which owns their test; the repair writers' flags are never cleared.
 */
export function staleStallFlags(issues = []) {
  return (issues ?? [])
    .filter((i) => {
      const names = labelNames(i);
      return (
        names.includes(LABELS.stall.name) &&
        names.includes("feedback") &&
        !names.includes(LABELS.plan.name) &&
        !repairWriterFlag(i) &&
        !owedAnswer(i)
      );
    })
    .map((i) => ({ title: i.title, number: i.number }));
}

/**
 * THE LOOP'S EYES (harness-research gap #3: "the loop has a mouth but no eyes"). The router
 * dispatches work; nothing watched whether dispatched work ever moved. `audit()` is the pure half
 * of a stall supervisor: given every open dispatch issue that nothing has claimed, emit flag-stall
 * intents past a threshold.
 *
 * Deliberately DETERMINISTIC and ceiling-capped: it comments and warns — it never reclaims a lock,
 * reassigns work, or flips a status. Deciding whether a stalled build is dead or just slow is
 * judgment, and judgment belongs to the humans and agents the comment summons.
 *
 * ONE NARROW EXCEPTION (#3960, 2026-09-30): a stale `in-progress` label comes off. That label is
 * not work state but a DISPLAY of it — the board's In Progress column — and a build that died
 * without its terminal step leaves the column lying, with a WIP limit of 3 counting a ghost. So
 * after `inProgressStaleAfterHours` with no activity on the issue it is removed, with one comment
 * saying so. Removing the label is its own memory (the issue leaves the candidate list), so this
 * fires once per stale label, and re-applying it is one click. No lease is touched.
 */
export function audit(deps = {}) {
  const {
    unclaimedIssues = [],
    silentFeedback = [],
    readyPlans = [],
    conflictedPRs = [],
    staleInProgress = [],
    inProgressStaleAfterHours = 6,
    staleAfterDays = 2,
    silentAfterHours = 6,
    planStallAfterHours = 48,
  } = deps;
  // FLAG ONCE, NOT PER RUN. The audit rides every push (2026-08-19), so without memory a stall
  // would draw a fresh comment on every merge to main — comment spam, not eyes. The memory is the
  // `stall-flagged` label: executeOne applies it with the comment, and a labelled issue is never
  // re-flagged. One ping per stall, however many pushes go by.
  const flagged = new Set(deps.alreadyFlagged ?? []);
  // `conflict-flagged` is its own label on a different object (PRs, not issues) — a separate
  // memory map rather than overloading `flagged`, which `gatherAuditDeps` only ever populates from
  // issue labels. Keyed by PR number; each entry carries the sha/attempt the last flag comment was
  // made at (#1403) so a re-conflict at a NEW head can be told apart from the same unchanged one.
  // A bare number (the pre-#1403 shape, and still what a hand-written fixture may pass) means
  // "flagged, sha unknown" — never re-fires, same as before this change.
  const flaggedPRs = new Map(
    (deps.alreadyFlaggedPRs ?? []).map((f) =>
      typeof f === "number" ? [f, { sha: null, attempt: 1 }] : [f.number, f],
    ),
  );
  const intents = [];
  for (const i of unclaimedIssues) {
    if (i.quietDays < staleAfterDays) continue;
    if (flagged.has(i.number)) continue;
    intents.push({
      kind: "flag-stall",
      issueNumber: i.number,
      title: i.title,
      quietDays: i.quietDays,
      body: `⏱ **Stall check** — this was dispatched **${i.quietDays} day(s)** ago and no pickup layer has claimed it (no ledger, no claimed build). The push-driven sweep may be failing, or every layer saw a non-ready state.\n\n${FOOTER}`,
    });
  }
  // SILENCE IS THE WORSE FAILURE. The feedback lane's prompt has always demanded a visible terminal
  // state, and #455 still sat 41 hours with no receipt, no triage, and no label — the member saw
  // nothing at all. An over-escalation at least tells someone something; a dropped issue teaches a
  // member that filing feedback does nothing, which costs more than any false positive. Same
  // one-ping-per-stall memory as the check above.
  //
  // The clock is how long it has been WAITING, not how long ago it was filed (#6042): every one of
  // the ten pings between #5680 and 2026-10-26 landed 3–26 min after an old issue was readied, on a
  // build that was just starting, because `createdAt` made a 421h-old issue look 421h silent.
  for (const f of silentFeedback) {
    if (f.hoursWaiting < silentAfterHours) continue;
    if (flagged.has(f.number)) continue;
    intents.push({
      kind: "flag-silent-feedback",
      issueNumber: f.number,
      title: f.title,
      hoursWaiting: f.hoursWaiting,
      body: `🔇 **No answer yet** — this has waited **${f.hoursWaiting}h** since it was last readied or unparked, and has not reached a PR or a verdict. Every session must end somewhere a member can see: a PR, \`next-slice\`, \`needs-info\`, or \`needs-eric\`.\n\nRemove and re-add the \`ready\` label to retry the build (since #3912 \`ready\` starts it, not \`feedback\`) — the claim lease makes a re-label a safe retry, not a second build. If it is waiting on something, say so here so it stops looking dropped.\n\n${FOOTER}`,
    });
  }
  // #897 (closing #877's deferred slice 3): a `ready` comment on a plan issue that never got
  // claimed or built looks IDENTICAL to "nothing needed" from Eric's side — the trigger may have
  // missed, hit a label mismatch, or lost a claim race, and none of those leave a trace anywhere he
  // looks. `readyPlans` arrives pre-filtered by `gatherAuditDeps` (via the pure `planStallFrom`
  // below) to plans with a live ready-flip, no claim lease, and nothing that already spoke for them
  // (a linked PR, `next-slice`, a parking label, `in-progress`), timed from the latest flip —
  // this loop only applies the time threshold and the one-ping memory.
  for (const p of readyPlans) {
    if (p.hoursSinceReady < planStallAfterHours) continue;
    if (flagged.has(p.number)) continue;
    intents.push({
      kind: "flag-plan-stall",
      issueNumber: p.number,
      title: p.title,
      hoursSinceReady: p.hoursSinceReady,
      body: `⏳ **Plan never claimed** — its latest ready-flip landed **${p.hoursSinceReady}h** ago but nothing has claimed or built this plan issue since (no \`claim/plan-${p.number}\` lease, no linked PR, no \`next-slice\`). The trigger may have missed, hit a label mismatch, or lost a claim race.\n\nRe-post a ready comment (e.g. \`ready\`) or re-add the \`ready\` label to retry — the claim lease makes a re-trigger a safe retry, not a second build. If it is intentionally on hold, say so here so it stops looking dropped.\n\n${FOOTER}`,
    });
  }
  // #3960 — a stale in-flight label. `staleInProgress` arrives as every open issue carrying
  // `in-progress` with how long it has been quiet (`updatedAt`: any comment, label or edit counts
  // as activity); this loop only applies the threshold. No `flagged` check: taking the label off
  // is what stops the next push from seeing it again.
  for (const w of staleInProgress) {
    if (w.hoursQuiet < inProgressStaleAfterHours) continue;
    intents.push({
      kind: "clear-in-progress",
      issueNumber: w.number,
      inProgress: w.inProgress,
      title: w.title,
      hoursQuiet: w.hoursQuiet,
      body: `Cleared \`${LABELS.inProgress.name}\`: no activity for ${inProgressStaleAfterHours}h. Re-apply it when work resumes.\n\n${FOOTER}`,
    });
  }
  // #6042 — a silent-feedback or plan-stall flag comes off once the issue is answered, so
  // `stall-flagged` means "stalled now" to every reader. No comment: the PR or the label that
  // answered it already spoke. It cannot loop: each writer re-flags only on its own test, which
  // `staleStallFlags`/`planStallFrom` evaluate on flagged issues too, and that test turns true
  // again only on a real event (a fresh flip or an unpark, which restarts its clock; a build that
  // ended without a PR, which is worth its one ping) — never because the label came off.
  for (const s of deps.staleStallFlags ?? []) {
    intents.push({ kind: "clear-stall", issueNumber: s.number, title: s.title });
  }
  // #909 / #1403 — the one class nothing else was watching: a PR that went `CONFLICTING` against
  // `main` on some push has no CI signal, no failed run, nothing red. `main`'s own tick is exactly
  // what makes this detectable — `conflictedPRs` arrives pre-filtered to open, actually-conflicting
  // PRs by `gatherAuditDeps`, each carrying the PR's CURRENT head sha (`headRefOid`).
  //
  // The dedupe key is per (PR, head sha), not per PR for life (#1403): `main` here takes a merge
  // every few minutes, so a PR repaired once can easily go `CONFLICTING` again before it lands —
  // `conflict-flagged` used to be a lifetime memory and that second conflict then sat forever with
  // no further dispatch. `flaggedPRs` carries the sha/attempt the LAST flag comment was made at
  // (read back from the PR's own comments by `gatherAuditDeps`'s `lastConflictMarker` — no storage
  // beyond GitHub itself):
  //   - same sha as last time → skip. Either nothing has pushed since (still mid-repair), or the
  //     repair session failed without pushing (e.g. a missing `contents: write` grant, #1286) —
  //     re-flagging an unchanged head is a comment storm for zero new information.
  //   - a different sha → the head moved (a repair pushed, or a fresh commit landed) and it is
  //     conflicting again: re-dispatch, up to `CONFLICT_REPAIR_CAP` attempts.
  //   - the cap is spent → stop dispatching repairs and escalate to `needs-eric` instead, so a
  //     genuinely un-mergeable PR lands on his desk rather than looping Opus sessions forever.
  //     The cap comment carries the marker too (attempt CAP+1, this head's sha), so the next push
  //     reads "same sha → skip" instead of re-posting the cap on every merge to `main`
  //     (#6010 review, 2026-10-26: it had no marker, so the last flag's sha never matched).
  // `executeOne`'s `commentAndFlagConflict` dispatches moneypenny-repair.yml's conflict-repair
  // session right after a `flag-conflict` intent runs — that session judges disjoint-vs-same-logic
  // and either pushes a resolved merge commit or hands off (`needs-session` on an issue, or
  // `needs-eric` for the irreversible class — the prompt's states a–c) itself; this comment is
  // the receipt that a repair was dispatched, not an ask.
  for (const c of conflictedPRs) {
    const prior = flaggedPRs.get(c.number);
    if (!prior) {
      intents.push({
        kind: "flag-conflict",
        prNumber: c.number,
        title: c.title,
        attempt: 1,
        body: `⚠️ **Merge conflict** — this PR is now conflicted with \`main\` (no push to this branch caused it; \`main\` moved out from under it). Nothing else here watches for this — CI stays silent because no check ever ran against the conflict.\n\nA repair session has been dispatched — it merges \`main\` in and resolves it if the conflict is safely disjoint, or hands it to a live session (\`needs-session\`, on an issue) with the delta to port if it isn't — \`needs-eric\` only for the irreversible class, or once ${CONFLICT_REPAIR_CAP} repairs have not held.\n\n<!-- moneypenny:conflict sha=${c.headRefOid ?? "unknown"} attempt=1 -->\n\n${FOOTER}`,
      });
      continue;
    }
    // Same head as the last flag, or no readable head at all: unknown or unchanged, never re-fire.
    if (!c.headRefOid || prior.sha == null || prior.sha === c.headRefOid) continue;
    if (prior.attempt >= CONFLICT_REPAIR_CAP) {
      intents.push({
        kind: "flag-conflict-cap",
        prNumber: c.number,
        title: c.title,
        attempt: prior.attempt,
        body: `🛑 **Merge conflict — repair cap reached** — this PR has been repaired ${prior.attempt} time(s) and has gone \`CONFLICTING\` against \`main\` again. Something about it is not resolving safely on its own, so this stops dispatching repair sessions and hands it to \`needs-eric\` instead of looping.\n\n<!-- moneypenny:conflict sha=${c.headRefOid} attempt=${prior.attempt + 1} -->\n\n${FOOTER}`,
      });
      continue;
    }
    const attempt = prior.attempt + 1;
    intents.push({
      kind: "flag-conflict",
      prNumber: c.number,
      title: c.title,
      attempt,
      body: `⚠️ **Merge conflict, again** — this PR was repaired once already and has gone \`CONFLICTING\` against \`main\` again since (attempt ${attempt}/${CONFLICT_REPAIR_CAP}). \`main\` moves every few minutes here, so one repair is not guaranteed to still apply by the time it lands.\n\nA repair session has been re-dispatched — it merges \`main\` in and resolves it if the conflict is safely disjoint, or hands it to a live session (\`needs-session\`, on an issue) with the delta to port if it isn't — \`needs-eric\` only for the irreversible class, or once ${CONFLICT_REPAIR_CAP} repairs have not held.\n\n<!-- moneypenny:conflict sha=${c.headRefOid} attempt=${attempt} -->\n\n${FOOTER}`,
    });
  }
  // #3960 criterion 4's write half: this push-driven audit IS "the next lane run", so it is where
  // the work spigot's dashboard — the tracking issue's title — catches up with the position the
  // lanes are actually acting on. Pure decision in `workModeRetitle`, which returns null (the
  // common case) whenever the title is already right. No comment, no label: a title is a display,
  // and the title itself is the memory that stops the next push repeating the edit.
  //
  // #5729 — the instruction-drift chore's ticket: filed when due, refreshed while open, closed once
  // stamped. Decided in drift-chore.mjs (`driftChoreIntent`); the open ticket is its own memory.
  // `endedDialTidy` is the label's half of the same catch-up, and it does write a comment: a label
  // moving on the dial is something a person acts on.
  // Each is at most one intent, null when there is nothing to do.
  intents.push(
    ...[workModeRetitle(deps.workMode), endedDialTidy(deps.workMode), deps.driftChore].filter(
      Boolean,
    ),
  );
  // Every act below can land work, so `halt` stops each one — and so does a dial this run did not
  // actually read (#6887): fail closed, as work-gate, admission and the spend brake do.
  const halted = haltedOrUnread(deps.workMode);
  // A green, armed PR held by a cancelled suite gets a new head (stuck-branch-update.mjs). `halt`
  // stops this too: a new head can land work.
  if (!halted) intents.push(...updateIntents(deps.stuckBranches));
  // The stranded-PR act stage (stranded-pr.mjs): re-run a green PR's failed arm job, once per head.
  // `halt` stops every lane, so it stops this too — re-arming lands work.
  // A PR whose head never got a required check run gets one App-identity commit, once per head
  // (headless-pr.mjs, #7112). `halt` stops it too: a new head runs the Pipeline that can land it.
  const [rearmed, nudged] = halted
    ? [[], []]
    : [rearmIntents(deps.stranded), nudgeIntents(deps.headless)];
  intents.push(...rearmed, ...nudged);
  // The research-PR sweep (research-pr-sweep.mjs, #5689): close a superseded `research/*` PR, flag
  // a red one once per head, and count the tick. `halt` stops the acts, not the count.
  intents.push(...researchSweep(deps.researchPrs, rearmed, halted));
  // The discovery-PR sweep (discovery-pr-sweep.mjs, #7341): close a red or conflicted `discovery/*`
  // PR so the daily lane takes its member's question again, or flag it once past the retake cap.
  intents.push(...discoverySweep(deps.discoveryPrs, halted));
  // A red lane PR whose session has ended (red-lane-pr.mjs): close it and release its issue. `halt`
  // stops this too, because a released issue is a build the sweep may start.
  if (!halted) intents.push(...redLaneIntents(deps.redLanePrs));
  // The clock's watcher (clock-watch.mjs, #6470): one `[fitness] clock-running` issue while the
  // 15-minute schedule's newest successful run is over 3h old, closed when it is back. Not gated on
  // `halt`: a stopped clock under halt is still a stopped clock, and an issue is not work. Null
  // means the Actions list could not be read this tick — `clockIntents` decides nothing on it.
  intents.push(...clockIntents(deps.clock));
  return intents;
}

/**
 * Should the audit hold every act that can land work this tick (#6887)? Yes at `halt`, and yes
 * whenever the dial was not truly read: `workModeState` returned null (config would not load),
 * `readWorkMode` fell back to conserve because the tracking issue could not be fetched
 * (`unreadable`), or the labels named no single position mid-flip (`ambiguous` — the pair may hold
 * `halt`). The same "unsure" test the spend brake uses (circuit-breaker.mjs). The cost of a wrong
 * hold is one tick's delay; the cost of a wrong act is work landing while every lane is stopped.
 */
function haltedOrUnread(workMode) {
  const mode = workMode?.mode;
  if (!mode || mode.unreadable || mode.ambiguous) return true;
  return mode.position === "halt";
}

/**
 * Has a plan already been spoken for, by labels alone (#6042)? Answered (closed, linked PR), handed
 * on (`next-slice`), parked, or being built (`in-progress`) — a plan in any of these is not waiting
 * on its trigger. The cheap half of the plan test, so a spoken-for plan costs no timeline read.
 *
 * `needs-session` counts as handed on (#8005, 2026-12-07): `notPullableReason` refuses it to every
 * lane, so no claim lease can ever appear, and "re-add `ready` to retry" retries nothing. #8005
 * carried `ready` + `needs-session` on purpose while a session held its slices; this check read it
 * as "never claimed", flagged it, and a later session was dispatched to rebuild slices that had
 * merged two weeks before.
 */
export function planSpokenFor(issue = {}) {
  const spoke = [
    LABELS.nextSlice.name,
    LABELS.inProgress.name,
    LABELS.needsSession.name,
    ...PARKING_LABELS,
  ];
  return answered(issue) || labelNames(issue).some((n) => spoke.includes(n));
}

/**
 * When a plan's LATEST ready-flip landed (#6042) — a ready-signal comment or `ready` added — in ms,
 * or null when it has none, or the lane has since taken `ready` back (a "nothing to build" run
 * answers the flip: #4808 on 2026-10-19). The first flip was the clock until #6042, which kept a
 * plan worked through three slices looking 19 days stalled. Pure over the REST issue timeline.
 */
export function latestPlanFlip(timeline = []) {
  let flip = -Infinity;
  let withdrawn = -Infinity;
  for (const e of timeline ?? []) {
    const at = Date.parse(e?.created_at);
    if (!Number.isFinite(at)) continue;
    const readyLabel = e.label?.name === LABELS.ready.name;
    if ((e.event === "commented" && isReadySignal(e.body)) || (e.event === "labeled" && readyLabel))
      flip = Math.max(flip, at);
    if (e.event === "unlabeled" && readyLabel) withdrawn = Math.max(withdrawn, at);
  }
  return flip > withdrawn ? flip : null;
}

/**
 * THE PLAN-STALL DECISION — pure, mirroring `isReadySignal`'s own fixture-drivable shape: given
 * one issue, its REST timeline, and whether a claim lease is currently held, decide whether it
 * belongs in the stalled-plan candidate list, and if so how long it has waited. No network, no
 * clock beyond the injected `nowMs` — the actual `gh` calls (timeline, claim-ref lookup) stay in
 * `gatherAuditDeps`, same division of labor as `planReadyIntent` vs. `claimPlan`.
 *
 * Returns `null` for anything that is not a live candidate: not plan-labeled, spoken for
 * (`planSpokenFor`), currently claimed, or with no live ready-flip (`latestPlanFlip`). The clock
 * is the later of that flip and the last unpark (`waitingSince`), the same wait the feedback check
 * times. The TIME threshold is NOT applied here — that is `audit()`'s job.
 *
 * @returns {{ title: string, number: number, hoursSinceReady: number } | null}
 */
export function readyPlanCandidate(issue, timeline = [], hasClaim = false, nowMs = Date.now()) {
  if (!hasPlanLabel(issue) || planSpokenFor(issue) || hasClaim) return null;
  const flip = latestPlanFlip(timeline);
  if (flip === null) return null;
  const since = Math.max(flip, Date.parse(waitingSince(timeline)) || -Infinity);
  const hoursSinceReady = Math.floor((nowMs - since) / 3_600_000);
  return { title: issue.title, number: issue.number, hoursSinceReady };
}

/**
 * The plan-stall writer over every open issue (#6042): unflagged candidates to threshold, and
 * flagged plans whose test no longer holds, each a `clear-stall`. Flagged plans are tested too —
 * skipping them is what left #4808 flagged a week after `next-slice` answered it. A plan also owed a
 * feedback answer keeps its flag (the silent-feedback check would re-ping it), and the repair
 * writers' flags are never cleared. `timelineOf`/`claimOf` are the network reads, made only for a
 * plan its labels have not already spoken for, and a claim read only for a live candidate.
 */
export function planStallFrom(
  issues = [],
  timelineOf = () => [],
  claimOf = () => false,
  nowMs = 0,
  flagged = [],
) {
  const readyPlans = [];
  const staleFlags = [];
  for (const i of issues ?? []) {
    if (!hasPlanLabel(i)) continue;
    const live = planSpokenFor(i)
      ? null
      : readyPlanCandidate(i, timelineOf(i.number), false, nowMs);
    const candidate = live && !claimOf(i.number) ? live : null;
    const isFlagged = flagged.includes(i.number);
    if (candidate && !isFlagged) readyPlans.push(candidate);
    const stillWaiting = candidate || owedAnswer(i);
    if (isFlagged && !stillWaiting && !repairWriterFlag(i)) {
      staleFlags.push({ title: i.title, number: i.number });
    }
  }
  return { readyPlans, staleFlags };
}

/**
 * #3960 — the open issues carrying `in-progress`, each with how long it has been quiet. `updatedAt`
 * is the activity proxy: a live build comments, pushes a linked PR, or moves a label well inside
 * 6h. Re-filters on the label so a caller may pass any issue list; `audit()` applies the threshold.
 */
export function staleInProgressFrom(issues = [], nowMs = 0) {
  return (
    (issues ?? [])
      // #8314 — a `session-held` issue too: a cloud session that died before its first PR leaves the
      // hold label with no `in-progress`, and the pull rule refuses it until this sweep clears it.
      .filter((i) =>
        (i.labels ?? []).some(
          (l) => l.name === LABELS.inProgress.name || l.name === LABELS.sessionHeld.name,
        ),
      )
      .map((i) => ({
        title: i.title,
        number: i.number,
        inProgress: (i.labels ?? []).some((l) => l.name === LABELS.inProgress.name),
        hoursQuiet: Math.floor((nowMs - Date.parse(i.updatedAt)) / 3_600_000),
      }))
  );
}

/**
 * How many open issues the audit reads in one list call. `gh issue list` pages GraphQL in 100s up
 * to this, so it is a ceiling, not a page size — ~140 open on 2026-10-04, so ~7x headroom.
 */
export const OPEN_ISSUE_LIMIT = 1000;

/**
 * LOUD ON THE CEILING — `ghRestAll`'s fail-closed doctrine, for a `gh … list --limit` read. A list
 * that came back exactly `limit` long may have had more behind it, and every audit rule reads an
 * absent issue as "nothing to flag": at `--limit 100` the oldest ~40 open issues were invisible to
 * the plan-stall, silent-feedback, unclaimed and already-flagged checks (#4547 found it for
 * `in-progress`). Throwing turns that silent half-answer into a red run someone sees.
 */
export function untruncated(rows, limit, label) {
  if ((rows ?? []).length >= limit) {
    throw new Error(
      `${label} returned ${rows.length} rows at --limit ${limit}; the list may be truncated. ` +
        "Raise the limit rather than audit a partial list.",
    );
  }
  return rows ?? [];
}

/** Audit-mode dependencies: unclaimed dispatch issues. Loud on failure, same doctrine as
 *  gatherDeps. `now` injected for the day math (never Date.now() in a testable path — the caller
 *  passes it). */
export function gatherAuditDeps(nowMs, hourly = {}) {
  const json = (label, args) => {
    let out;
    try {
      out = sh("gh", args);
    } catch (err) {
      throw new Error(`${label} failed: ${String(err.stderr || err.message).trim()}`);
    }
    try {
      return JSON.parse(out || "[]");
    } catch {
      throw new Error(`${label} returned unparseable JSON:\n${out.slice(0, 400)}`);
    }
  };
  const daysSince = (iso) => Math.floor((nowMs - Date.parse(iso)) / 86_400_000);
  /**
   * #1403 — the per-(PR, head sha) memory `audit()` needs to tell "still stuck on the same
   * conflict" from "repaired, then went dirty again": read back the sha/attempt the LAST
   * `flag-conflict` comment on this PR was posted at, from the `<!-- moneypenny:conflict … -->`
   * marker `commentAndFlagConflict` embeds in every one of those comments. Comments list
   * oldest-first, so the last match is the most recent flag. No storage beyond GitHub itself.
   * `{ sha: null, attempt: 1 }` — never re-fires, same as the pre-#1403 lifetime-memory behaviour —
   * covers both "nothing parsed" (a pre-rollout comment predates the marker) and is the safe
   * default rather than risking a comment storm on a state this cannot verify.
   */
  function lastConflictMarker(prNumber) {
    const view = json(`gh pr view (comments, #${prNumber})`, [
      "pr",
      "view",
      String(prNumber),
      "--json",
      "comments",
    ]);
    const comments = view.comments ?? [];
    for (let idx = comments.length - 1; idx >= 0; idx -= 1) {
      const match = CONFLICT_MARKER.exec(comments[idx]?.body ?? "");
      if (match) return { sha: match[1], attempt: Number(match[2]) };
    }
    return { sha: null, attempt: 1 };
  }
  // EVERY open issue, not the newest 100: each rule below filters this list, so a truncated read
  // is a rule that silently sees nothing. Not REST (`ghRestAll`) — REST has no
  // `closedByPullRequestsReferences`, and `answered()` would then cost one lookup per issue.
  const issues = untruncated(
    json("gh issue list", [
      "issue",
      "list",
      "--state",
      "open",
      "--limit",
      String(OPEN_ISSUE_LIMIT),
      "--json",
      "title,number,state,updatedAt,createdAt,labels,closedByPullRequestsReferences",
    ]),
    OPEN_ISSUE_LIMIT,
    "gh issue list",
  ).map((i) => ({ ...i, closedByPullRequests: i.closedByPullRequestsReferences ?? [] }));
  const alreadyFlagged = issues
    .filter((i) => (i.labels ?? []).some((l) => l.name === LABELS.stall.name))
    .map((i) => i.number);

  // A STALL IS ONLY A STALL IF THE WORK IS STILL WANTED (#2968). A receipt with no ledger whose
  // event has left `--due` — beyond the research horizon, dropped from the calendar, or passed and
  // aged out — is not a failing matrix leg; it is a receipt for work nobody will ever do, and
  // `routeReceipts` closes it on the next push. Flagging it dispatches a repair session that can
  // only report "nothing to repair", which is exactly what happened to #2968: a real Opus session
  // spent discovering there was no failure. Deferral is not this case either: the dispatch ceiling is
  // applied downstream of `--due`, so a deferred event is still listed here, and `withoutSlotWaits`
  // takes it off by reading which research legs actually ran.
  const dueIds = dueEventIds();
  const quietReceipts = [];
  for (const i of issues) {
    const id = i.title.match(/^\[event-research\] (.+)$/)?.[1];
    if (id && dueIds.has(id) && !existsSync(`docs/research/events/${id}.md`)) {
      quietReceipts.push({
        id,
        title: i.title,
        number: i.number,
        quietDays: daysSince(i.updatedAt),
        createdAt: i.createdAt,
      });
    }
  }
  const unclaimedIssues = withoutSlotWaits(quietReceipts, nowMs, { alreadyFlagged });
  // A feedback issue that reached no OUTCOME. The signal was "zero comments" until 2026-08-22, and
  // that was blind to the likeliest failure there is: the build prompt's step 0 posts a receipt
  // BEFORE the branch and the build, so a session that dies at typecheck or PR-open leaves exactly
  // one comment and was invisible to this audit forever. Comments measure chatter; what a member
  // actually needs is an answer. So the signal is now the absence of one — no PR linked, and none
  // of the terminal labels — however much the lane said along the way. Timed from when the issue
  // began waiting (one timeline read per candidate, ~2 a push), not from `createdAt` (#6042).
  const silentFeedback = silentFeedbackFrom(
    issues,
    (n) => ghRestAll(`issues/${n}/timeline`),
    nowMs,
    alreadyFlagged,
  );

  // #3960: every open issue still marked in-flight, and how long it has been quiet. #4547 gave this
  // its own label-filtered read because `issues` was then the newest 100 of ~140 open — on
  // 2026-10-04 #3651, #3407 and #3939 sat at positions 110–124 and held all 3 in-flight slots as
  // ghosts. `issues` is now the whole open list, so the filter is safe again.
  const staleInProgress = staleInProgressFrom(issues, nowMs);

  // #897: plan issues whose ready-flip may never have been claimed, and (#6042) flagged plans whose
  // test no longer holds. One REST timeline read per plan its labels have not already spoken for —
  // it carries both the ready comments and the `ready` label events the clock needs.
  const plans = planStallFrom(
    issues,
    (n) => ghRestAll(`issues/${n}/timeline`),
    hasPlanClaim,
    nowMs,
    alreadyFlagged,
  );

  // #909 — one call for every open PR's mergeability, same REST/GraphQL-cost discipline as the
  // rest of this file (one list call, not one lookup per PR). `mergeable` is GitHub's own
  // async-computed field: `CONFLICTING` is the only value this cares about — `UNKNOWN` means
  // GitHub hasn't finished computing it yet and is deliberately left alone rather than treated as
  // a false positive; the next push re-checks it, same level-based design as everything else here.
  // `headRefOid` (added #1403) is the PR's current head sha — `audit()`'s dedupe key alongside the
  // PR number, so a repaired-then-re-dirtied PR is told apart from one still stuck at the same head.
  const prs = json("gh pr list", [
    "pr",
    "list",
    "--state",
    "open",
    "--limit",
    "100",
    "--json",
    "number,title,mergeable,labels,headRefOid,author",
  ]);
  const stillConflicting = new Set(
    prs.filter((p) => p.mergeable === "CONFLICTING").map((p) => p.number),
  );
  // #1403 — the marker lookup only matters for a PR that is BOTH already flagged and conflicting
  // again right now; a flagged PR that is currently clean needs no lookup (nothing to decide), and
  // a never-flagged one has no prior marker to read. Keeps this to the small set the bottleneck
  // was actually measured on (4 PRs, 2026-09-05), not one extra `gh pr view` per open PR.
  const alreadyFlaggedPRs = prs
    .filter((p) => (p.labels ?? []).some((l) => l.name === LABELS.conflictFlagged.name))
    .filter((p) => stillConflicting.has(p.number))
    .map((p) => ({ number: p.number, ...lastConflictMarker(p.number) }));
  const conflictedPRs = conflictsToRepair(prs);

  return {
    unclaimedIssues,
    silentFeedback,
    readyPlans: plans.readyPlans,
    conflictedPRs,
    staleInProgress,
    staleStallFlags: [...staleStallFlags(issues), ...plans.staleFlags],
    alreadyFlagged,
    alreadyFlaggedPRs,
    workMode: workModeState(nowMs),
    driftChore: driftChoreFromRepo(issues),
    // One REST call on a tick with no armed PR past 3h; the rest of its reads run at most hourly.
    stuckBranches: stuckBranchesOrNone(nowMs, hourly),
    stranded: strandedOrNone(nowMs),
    // One list call, one check-runs read per unarmed PR past 30 minutes, and a few more only for a
    // head with no `verify` run.
    headless: headlessOrNone(nowMs),
    // One REST call; the open issue comes from the `issues` list already in hand.
    clock: clockOrUnknown(nowMs, issues),
    // One REST call on a tick where no lane PR has sat a day untouched.
    redLanePrs: redLaneOrNone(nowMs),
    // One REST call on a tick where no research PR has sat open 6h.
    researchPrs: researchPrsOrNone(nowMs),
    // One REST call on a tick where no discovery PR has sat untouched 6h.
    discoveryPrs: discoveryPrsOrNone(nowMs),
  };
}

/**
 * The dial as the audit needs to see it (#3960 slice 4): the tracking issue's CURRENT title beside
 * the position the lanes resolve, so `workModeRetitle` can tell a stale dashboard from a fresh one.
 * The same reader every lane uses, so this can never disagree with them about what the position is.
 *
 * SOFT ON FAILURE, unlike `dueEventIds`' loud throw above, and deliberately so: a malformed
 * work-mode.json or a GitHub blip must cost one stale title — not the stall, silent-feedback,
 * plan-stall and conflict checks that ride the same run, none of which reads the dial. The warning
 * says so out loud rather than failing silently. The audit's own acts DO read the dial (re-arm,
 * branch update, headless nudge, the PR sweeps, the red-lane close), so a null here holds every one
 * of them — `haltedOrUnread` fails closed on it (#6887).
 */
function workModeState(nowMs) {
  try {
    const config = loadWorkModeConfig();
    const { title, ...mode } = readWorkMode(undefined, config, nowMs);
    // A dial read fine but misconfigured — two labels, a forgotten `until` — still warns, and the
    // title sync corrects the DISPLAY without fixing the cause. Print it here so the push run that
    // retitles also says why it had to.
    if (mode.warning) console.log(`::warning::${mode.warning}`);
    return { trackingIssue: config.trackingIssue, title: title ?? null, mode, now: nowMs };
  } catch (err) {
    console.log(`::warning::work-mode title sync skipped — ${String(err.message).slice(0, 200)}`);
    return null;
  }
}

/**
 * Which event ids `scripts/event-scan.mjs --due` currently lists. Local node, no network, no
 * `npm ci` — the same call `gatherDeps` makes on the sweep side, made here so the stall check can
 * tell "the matrix leg keeps dying" from "nothing is asking for this any more" (#2968).
 *
 * LOUD, never an empty set: a scan that cannot run must not quietly turn every receipt into a
 * non-stall and switch this lane's eyes off. Same doctrine as `gatherAuditDeps`'s own `json`.
 */
function dueEventIds() {
  let out;
  try {
    out = sh("node", ["scripts/event-scan.mjs", "--due"]);
  } catch (err) {
    throw new Error(`event-scan --due failed: ${String(err.stderr || err.message).trim()}`);
  }
  try {
    return new Set(JSON.parse(out || "[]").map((e) => e.id));
  } catch {
    throw new Error(`event-scan --due returned unparseable JSON:\n${String(out).slice(0, 400)}`);
  }
}

/**
 * Is `claim/plan-<n>` currently held? Read-only mirror of `claimHandoff`'s own `readRef` shape
 * (scripts/moneypenny/index.mjs) — a 404 means unclaimed, which is the common and expected case.
 */
function hasPlanClaim(number) {
  try {
    sh("gh", ["api", `repos/{owner}/{repo}/git/ref/tags/claim/plan-${number}`]);
    return true;
  } catch {
    return false;
  }
}
