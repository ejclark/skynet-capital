// THE FEEDBACK LANE'S MECHANICAL STALL GUARD (#1028). `feedback-build.md` promises "exactly one of
// four visible endings, always" — but that promise lives entirely in a prompt, and a prompt is
// something an LLM can simply fail to follow. Run 172 (#1020) did exactly that: 9 turns, $0.37,
// `is_error: false`, and nothing posted beyond the initial receipt. Nothing caught it — the lease
// self-healed on a later retry before anyone noticed. This module is the mechanical check that
// used to only be a prompt's word: given the issue a `build-feedback` session was just handed, did
// the run leave a trace a member could actually see?
//
// SPLIT OUT ON PURPOSE, same doctrine as plan-claim.mjs/audit.mjs: `visibleOutcome` is the PURE
// decision (fixture-drivable, no network); `guardFeedbackOutcome` is the impure half the workflow
// step calls once the build step has already run (or been skipped by the oauth gate).
import { LANE_RECOVERY, withLaneAsk, writeIssueBody } from "./decision-callout.mjs";
import { sh } from "./gh.mjs";
import { ensureLabel, FOOTER, LABELS } from "./labels.mjs";

/**
 * Did this build leave something a member (or Eric) could actually see?
 *
 * Three signals, matching the ones named in #1028's proposed fix exactly:
 *   1. a PR referencing the issue (any state — open, merged, or closed; the branch name
 *      `feedback/<n>` is load-bearing per `feedback-build.md`, so a matching head is proof enough)
 *   2. a label change — one of the lane's own terminal labels (`needs-info`, `next-slice`,
 *      `needs-eric`) landed on the issue
 *   3. a comment beyond the receipt — the session's step 0 always posts exactly one comment
 *      ("a build session has started…") BEFORE it does anything else, so more than one comment on
 *      the issue means the session said something further, even if it then died before reaching a
 *      PR
 *
 * Closed is folded into (2)'s intent — a closed issue is trivially answered — but is checked
 * directly rather than inferred from labels, since a human can close an issue without any label
 * ever landing.
 *
 * SIGNAL 3 NEEDS A BASELINE ON A RESUMED RUN (#3959 slice 1). "More than one comment" assumes the
 * run started on a fresh issue, where the receipt is comment #1. A reply-resumed build starts on an
 * issue that already carries a receipt, a question and an answer — so the count is trivially > 1 and
 * this guard would vouch for a session that said nothing at all, which is precisely the failure
 * #1028 exists to catch. When `issue.since` is set (the reply's own timestamp), signal 3 becomes
 * "more than one comment AFTER the reply that woke us" — the same question asked from the right
 * starting line, and the same ">1" it has always been, because a resumed run's receipt is its first
 * comment exactly as a fresh run's is. Strict `>` on the timestamp, so the reply is never counted
 * as part of the answer to itself; receipt-then-silence stays a caught stall on both paths.
 *
 * `needs-session` (#1357) is deliberately NOT in the terminal set even though it is one of this
 * lane's labels: this guard applies it itself, so counting it would let one run's own write vouch
 * for the next run's silence. Every hand-off carries `next-slice` anyway, which already does.
 *
 * AFTER A BASELINE, ONLY THE SESSION'S OWN COMMENTS COUNT (#9160). Counting every comment after
 * the baseline let a comment from anyone else stand in for the session's second word: on #9027 and
 * #9041 a hand-retry note sat between the stall and the retry's receipt, so a retry that posted
 * only its receipt would have read as visible, the second-stall ask would never fire, and the kept
 * lease would loop the retry sweep. So signal 3, measured from `since`, counts `sessionComment`s
 * only. The fresh-run path keeps its plain count: it has no baseline to be fooled after.
 *
 * Pure: no network, no clock. `hasMatchingPR` and `commentCount` are gathered by the impure half
 * below so every branch here is fixture-drivable.
 */
export function visibleOutcome(issue = {}, hasMatchingPR = false) {
  if (String(issue.state ?? "").toUpperCase() === "CLOSED") return true;
  if (hasMatchingPR) return true;
  const terminal = new Set([LABELS.needsInfo.name, LABELS.nextSlice.name, LABELS.needsEric.name]);
  if ((issue.labels ?? []).some((l) => terminal.has(l?.name))) return true;
  const since = Date.parse(issue.since ?? "");
  if (!Number.isNaN(since)) {
    const after = (issue.comments ?? []).filter(
      (c) => Date.parse(c?.createdAt ?? "") > since && sessionComment(c),
    );
    return after.length > 1;
  }
  return (issue.commentCount ?? 0) > 1;
}

/**
 * Who a build session writes as: the App (`skynet-envoy`) on the token the lane hands it, or the
 * Actions bot when it falls back to the job token past the App token's hour
 * (`feedback-build.md` step 7, #5936). `gh issue view`'s JSON drops the `[bot]` suffix; REST keeps it.
 */
const SESSION_AUTHOR = /^(?:app\/)?(?:skynet-envoy|github-actions)(?:\[bot\])?$/;

/**
 * A comment the build session itself wrote (#9160). Its identity is shared with Moneypenny's
 * scripted notes (the queue note, the retry-hold note, …), and every one of those carries a
 * `<!-- moneypenny:` marker the session never writes, so the marker sets them apart. This guard's
 * own stall comment is the Actions bot's too, and is excluded by its head line. A person's comment
 * (a member's reply, a hand-retry note) fails on its author.
 */
function sessionComment(c) {
  const body = String(c?.body ?? "");
  return (
    SESSION_AUTHOR.test(String(c?.author?.login ?? "")) &&
    !body.includes("<!-- moneypenny:") &&
    !isStallNote(c)
  );
}

/**
 * The phrases a Sliced hand-off uses when the remainder is an interactive-session item. Both are
 * the lane's own vocabulary, not a member's: `.claude/` is a harness-protected directory for an
 * unattended lane (`docs/grind/README.md`), so a build that runs into it says so in those words.
 *
 * …or names the directory and neither phrase (#7361): #6719's hand-off read "a session that can
 * edit `.claude/`", got no label, and a second build session hit the same wall. So a `.claude/`
 * path in a Sliced parting comment is itself the marker — `next-slice` already scopes this to a
 * remainder the lane did not build, and a lane names `.claude/` there because it could not edit it.
 */
const HANDOFF_MARKER = /interactive session|protected director|\.claude\//i;

/**
 * Did this build hand its remainder to an interactive session? (#1357)
 *
 * NOT a fifth outcome — the outcome is still Sliced. This is the narrower question of WHO can pick
 * the remainder up, and it exists because nothing was answering it: a lane's hand-off comment is an
 * issue comment, and no session wake set listens for one (`subscribe_pr_activity` is PR-scoped,
 * routines fire only on PR/Release events). #1352's hand-off sat 52 minutes; the build itself took
 * 12. A label makes the remainder pollable by the one kind of session that can actually build it.
 *
 * Two signals, both required:
 *   1. `next-slice` — this really was a Sliced ending, not a stall the guard is about to flag
 *   2. the last comment on the issue names an interactive session, a protected directory, or a
 *      `.claude/` path (#7361)
 *
 * Reading only the LAST comment is deliberate: it is the lane's parting word, so a hand-off that
 * has since been answered (a member replying, a session reporting back) stops matching and the
 * label stops being re-applied. The failure mode that leaves is a miss, never a false alarm — and
 * a miss costs exactly what today costs. This text match is a backstop with a known expiry: when
 * `.github/prompts/feedback-build.md` next boards the #1343 platter, the Sliced row applies the
 * label itself and this becomes belt-and-braces.
 *
 * Pure: no network, no clock — `issue.comments` is gathered by the impure half below.
 */
export function interactiveHandoff(issue = {}) {
  const sliced = (issue.labels ?? []).some((l) => l?.name === LABELS.nextSlice.name);
  if (!sliced) return false;
  const comments = issue.comments ?? [];
  return HANDOFF_MARKER.test(String(comments[comments.length - 1]?.body ?? ""));
}

/** The first line of every stall comment, first or repeat: the marker `priorStallRuns` counts by. */
const STALL_HEAD = "🔇 **Silent stall caught**";

/**
 * Only this guard's own comments count as an earlier stall. The step posts on GITHUB_TOKEN, so the
 * author is the Actions bot (`github-actions` in `gh issue view`'s JSON, `github-actions[bot]` over
 * REST). This repo is public, so anyone can paste the head line into a comment; filtering by author
 * keeps a pasted line from skipping a member's one retry.
 */
const GUARD_AUTHOR = /^(?:app\/)?github-actions(?:\[bot\])?$/;

/**
 * THE RUNS OF EARLIER SILENT STALLS ON THIS ISSUE (#9091). The guard's comments are its only memory:
 * each one starts with `STALL_HEAD` and carries a `Run: <url>` line, so counting them tells a first
 * stall from a repeat with no new state anywhere. Returns one entry per earlier guard comment, oldest
 * first: its run URL, or "" when that comment had none. Any earlier stall counts, however long ago:
 * the retry is once per issue, never once per stall.
 *
 * Pure: `comments` is `gh issue view --json comments`'s list (`author.login`, `body`).
 */
export function priorStallRuns(comments = []) {
  return comments.filter(isStallNote).map((c) => /^Run: (\S+)$/m.exec(String(c.body))?.[1] ?? "");
}

/** One of this guard's own stall comments: the Actions bot's, starting with `STALL_HEAD`. */
function isStallNote(c) {
  return (
    GUARD_AUTHOR.test(String(c?.author?.login ?? "")) &&
    String(c?.body ?? "").startsWith(STALL_HEAD)
  );
}

/**
 * WHERE A RETRY'S SILENCE IS MEASURED FROM (#9091). A retried build starts on an issue that already
 * carries the first run's receipt and this guard's own stall comment, so signal 3's plain count is
 * trivially > 1 and would vouch for a second silent run: the same failure `since` fixes for a
 * resumed run (#3959). So the baseline moves to the newest guard stall comment, when that is later
 * than `since`; after it, the retry's receipt is again the session's comment one and ">1" means it
 * said more (only the session's own comments count, #9160).
 *
 * Pure: returns an ISO timestamp, or `since` unchanged when no stall comment is newer.
 */
export function silenceSince(comments = [], since) {
  const stalls = comments.filter(isStallNote);
  const newest = Math.max(
    ...stalls.map((c) => Date.parse(c?.createdAt ?? "")).filter(Number.isFinite),
  );
  if (!Number.isFinite(newest)) return since;
  const given = Date.parse(since ?? "");
  return !Number.isNaN(given) && given >= newest ? since : new Date(newest).toISOString();
}

/**
 * The comment this guard posts when it catches a silent stall — visible, dated, and pointing at
 * the run so the cause is diagnosable rather than just flagged.
 *
 * TWO ENDINGS (#9091). `earlier` is `priorStallRuns` for this issue. Empty means a first stall: the
 * comment says the lane retries once by itself. Otherwise it is a repeat: the comment lists every
 * run and says the decision now waits on Eric. The `Run:` line stays first in both, because it is
 * what the next stall's count reads.
 */
export function stallGuardComment(issueNumber, runUrl, earlier = []) {
  const runLine = runUrl ? `Run: ${runUrl}` : "No run URL was available to this guard step.";
  const intro = `${STALL_HEAD} — the \`build-feedback\` session for this issue finished without opening a PR, changing a label, or saying anything further on this thread. That breaks this lane's own contract (\`.github/prompts/feedback-build.md\`: "exactly one [of four visible endings], always, never silence") — and this run reached none of them.

This is a mechanical guard (#1028), not a verdict on the ask itself — the session may have found nothing to build, hit an error it never surfaced, or simply stopped early. \`claude-code-action\` hides the session's own reasoning, so there is no way to tell which from here.

${runLine}`;
  if (!earlier.length) {
    return `${intro}

**Retrying once, on its own** (#9091). \`ready\` stays on, and the lease (\`claim/feedback-${issueNumber}\`) runs out within 2h; the lane's retry sweep then builds this issue again. If that build ends silently too, this guard asks Eric to retry or close, with both run links.

${FOOTER}`;
  }
  const runs = [...earlier.map((u) => u || "(no run URL was recorded)"), runUrl || "(no run URL)"];
  return `${intro}

**This issue has stalled silently before**, so the guard does not retry it again: retry or close is Eric's call (\`needs-eric\`). Every silent run so far:

${runs.map((u, i) => `${i + 1}. ${u}`).join("\n")}

Re-applying the \`ready\` label (the one that starts the build since #3912, not \`feedback\`) will not retry the build while the lease is still held (\`claim/feedback-${issueNumber}\`, up to a 2h TTL) — someone with lease-release access can run \`node scripts/moneypenny/index.mjs --release feedback-${issueNumber}\` and then remove and re-add \`ready\` once the cause is understood.

${FOOTER}`;
}

/**
 * ALSO REPORTS `waitingOnMember` (#3959 slice 1) — the build ended on `needs-info`, so nothing is
 * running and the lease should go back. It does not, today: `moneypenny-events.yml` releases
 * `claim/feedback-<n>` only `if: failure()`, so a lease taken to ASK a question outlives the asking
 * for the full 2h TTL (claim-lease.mjs). That was invisible while nothing could restart a parked
 * issue — and it silently breaks the two paths that now can: a member replying inside two hours
 * (this slice) and a hand-cleared `needs-info` (the #3960 unpark path), both of which would hit
 * `claimHandoff`'s refusal and do nothing at all, with no comment and no label to show for it.
 * Holding a lease on a parked issue protects nothing in any case — `notPullableReason` already
 * refuses a parked issue to every puller there is.
 *
 * The impure half: read what actually happened to this issue after a `build-feedback` attempt, and
 * — if nothing visible did — post the guard comment. On a first stall that is all, and the lane
 * retries once (#9091, `retryFirstStall`); on a repeat it also applies `needs-eric` exactly as if
 * the session itself had reached that terminal state. Never called by the session; only by the
 * workflow step right after it, which is the one vantage point that can tell "the session said
 * nothing" apart from "the session said something and I haven't looked yet".
 *
 * The ask goes in the body before the label lands, so the `labeled` event's check finds it stated
 * and the board reads Waiting on a person (docs/ISSUES.md rule 7). `run` and `ensure` are injected for specs.
 */
export function guardFeedbackOutcome(
  issueNumber,
  runUrl,
  since,
  { run = sh, ensure = ensureLabel } = {},
) {
  const n = Number(issueNumber);
  const view = JSON.parse(
    run("gh", ["issue", "view", String(n), "--json", "state,labels,comments,body"]),
  );
  const prs = JSON.parse(
    run("gh", [
      "pr",
      "list",
      "--state",
      "all",
      "--head",
      `feedback/${n}`,
      "--json",
      "number",
      "--limit",
      "5",
    ]),
  );
  const comments = Array.isArray(view.comments) ? view.comments : [];
  const issue = {
    state: view.state,
    labels: view.labels,
    comments,
    commentCount: comments.length,
    // #3959 slice 1: set only on a reply-resumed run — see `visibleOutcome`'s signal 3. #9091: or
    // the newest stall comment, on a retried run (`silenceSince`).
    since: silenceSince(comments, since),
  };
  // Runs before the visibility branch, not inside it, because the two questions are independent:
  // "did the member see anything" vs "who can build what's left". A hand-off is always visible
  // (it carries `next-slice`), so in practice this only ever fires on the happy path — but nothing
  // here depends on that staying true.
  const handedOff = markInteractiveHandoff(n, issue, { run, ensure });
  // #3959 slice 1: a build that ended on `needs-info` is WAITING, not running — see this module's
  // `waitingOnMember` note. The caller releases the lease on this; the guard only reports it,
  // because `releaseClaim` lives in index.mjs (which imports this file, so the dependency can only
  // run that way).
  const waitingOnMember = (view.labels ?? []).some((l) => l?.name === LABELS.needsInfo.name);
  const visible = visibleOutcome(issue, prs.length > 0);
  if (visible) {
    console.log(`::notice::feedback #${n} — visible outcome confirmed, nothing to guard`);
    return { visible: true, handedOff, waitingOnMember };
  }
  const earlier = priorStallRuns(comments);
  if (!earlier.length) return retryFirstStall(n, view.labels, runUrl, { run, handedOff });
  console.log(
    `::warning::feedback #${n} — silent stall caught again (${earlier.length + 1} so far), asking Eric`,
  );
  ensure(LABELS.needsEric);
  const ask =
    "Retry this build, or close the issue? — it stalled silently again, after one automatic retry.";
  const body = view.body ?? "";
  // What waiting costs, dated, so the ask opens with it on the card and the page (#9714).
  const day = new Date().toISOString().slice(0, 10);
  const cost = `the member's ask stays unbuilt; it stalled silently twice, the second time on ${day}`;
  const stated = withLaneAsk(body, ask, undefined, { ...STALL_ASK, cost });
  // This step runs once per build, so the alarm below must land even when the body write does not:
  // the label then draws the gap comment, which is the smaller failure.
  try {
    if (stated !== body) writeIssueBody(n, stated, { run });
  } catch (err) {
    console.log(`::warning::feedback #${n} — could not state the ask: ${String(err?.message)}`);
  }
  run("gh", ["issue", "comment", String(n), "--body", stallGuardComment(n, runUrl, earlier)]);
  run("gh", ["issue", "edit", String(n), "--add-label", LABELS.needsEric.name]);
  return { visible: false, handedOff, waitingOnMember, retry: false };
}

/**
 * A FIRST SILENT STALL RETRIES ITSELF ONCE (#9091). Before this, every stall asked Eric "retry or
 * close", and the ask's own predicted answer was retry: on 2026-12-07 seven fast-track bugs sat in
 * `needs-eric` (four for 7 hours, three for 13 days) until a session cleared them all by hand. So a
 * first stall keeps the comment and skips the ask. `ready` stays on (re-added if the session took it
 * off), and the lease stays held: `buildEndVerdict` keeps it when no PR exists and the issue is
 * still pullable ("the timeout paces a retry"). When the lease expires, the retry sweep claims the
 * issue again. A second stall finds this comment and asks Eric.
 *
 * Label writes here go out on GITHUB_TOKEN, which starts no workflow run, so re-adding `ready`
 * cannot start a build while the lease is held.
 */
function retryFirstStall(n, labels, runUrl, { run, handedOff }) {
  console.log(`::warning::feedback #${n} — first silent stall, retrying once after the lease`);
  run("gh", ["issue", "comment", String(n), "--body", stallGuardComment(n, runUrl)]);
  if (!(labels ?? []).some((l) => l?.name === LABELS.ready.name)) {
    run("gh", ["issue", "edit", String(n), "--add-label", LABELS.ready.name]);
  }
  return { visible: false, handedOff, waitingOnMember: false, retry: true };
}

/**
 * The stall's ask, answerable by letter on the Decisions page (#7939). Retry is the prediction:
 * the guard cannot see why the session stopped, and a stall is far more often a crash than a
 * verdict that the ask is not worth building. Since #9091 only a repeat stall asks it; the first
 * takes the predicted answer itself.
 */
export const STALL_ASK = {
  options: [
    { key: "A", text: "retry: build it again", predicted: true, confidence: "medium" },
    { key: "B", text: "close it: not worth building" },
  ],
  onSilence: "nothing builds; the issue waits on you with `needs-eric`.",
  cls: LANE_RECOVERY,
};

/**
 * Apply `needs-session` when this build handed its remainder to an interactive session (#1357).
 * Costs Eric nothing and costs the member nothing — it is a routing marker, not an outcome, and
 * the session that builds the remainder removes it. Skipped when the label is already there so a
 * re-run of this guard is a no-op rather than a redundant write.
 */
function markInteractiveHandoff(n, issue, { run = sh, ensure = ensureLabel } = {}) {
  if (!interactiveHandoff(issue)) return false;
  if ((issue.labels ?? []).some((l) => l?.name === LABELS.needsSession.name)) {
    console.log(`::notice::feedback #${n} — interactive hand-off already marked needs-session`);
    return true;
  }
  console.log(`::notice::feedback #${n} — interactive hand-off, labelling needs-session`);
  ensure(LABELS.needsSession);
  run("gh", ["issue", "edit", String(n), "--add-label", LABELS.needsSession.name]);
  return true;
}
