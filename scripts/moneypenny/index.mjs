#!/usr/bin/env node
// MONEYPENNY — EVENTS. One router for every issue-driven automation in this repo. Formerly
// "the postmaster" (renamed #912, slice 3 — see docs/MONEYPENNY.md); its sibling scripts were
// renamed to `moneypenny-*.mjs` in #912's slice 4, then grouped into `scripts/moneypenny/` with the
// prefix dropped in a later slice.
//
//   node scripts/moneypenny/index.mjs                          # read $GITHUB_EVENT_PATH, act
//   node scripts/moneypenny/index.mjs --dry-run --event f.json # print the intents, touch nothing
//   node scripts/moneypenny/index.mjs --triage-feedback        # a fresh feedback issue: self-ready or Backlog
//   node scripts/moneypenny/index.mjs --claim-feedback         # claim the ready-flipped feedback issue + pick its model
//   node scripts/moneypenny/index.mjs --claim-feedback-reply   # resume a needs-info feedback build from a reply (#3959)
//   node scripts/moneypenny/index.mjs --claim-plan              # claim a ready-flipped plan issue (#823)
//   node scripts/moneypenny/index.mjs --claim-next              # retry sweep: top-ranked admissible ready issue (#3960)
//   node scripts/moneypenny/index.mjs --peek-next               # dry run: has_next=true|false, claims nothing (push pass)
//   node scripts/moneypenny/index.mjs --model-tier < body.md   # just the tier decision
//   node scripts/moneypenny/index.mjs --guard-feedback-outcome 1234  # #1028's silent-stall guard
//   node scripts/moneypenny/index.mjs --check-claim feedback-1234  # read-only lease peek, never claims
//   node scripts/moneypenny/index.mjs --hold plan-1234          # a live session takes the plan's lease (#6065)
//   node scripts/moneypenny/index.mjs --check-callout          # needs-eric just landed: is the ask actually written?
//   node scripts/moneypenny/index.mjs --end-build plan-1234    # a build's job ended: take in-progress off (#5056)
//
// WHY THIS EXISTS (Eric, 2026-08-17: "the handoff system has a lot of workflows which feels
// extra… it'd be nice to have a postmaster"). Four workflows had grown to 482 lines carrying **202
// lines of bash inside `run:` blocks** — the one corner of this repo that escaped its own
// pure-functions-with-specs doctrine, and precisely where the defects lived. The 2026-08-17
// double-fire (two runs, two receipts, and with a real zip two imports racing the same branch) was
// a trigger-and-bash bug no spec could have caught, because there was no spec.
//
// THE SHAPE: **decide, then do.** `route()` is pure — an event plus its dependencies in, a list of
// intents out. `execute()` is the only part that touches GitHub or git. Every routing branch is
// therefore testable by feeding a fixture payload (tests/fixtures/events/), which is the whole
// point of the exercise.
//
// GitHub hands the entire event payload to a workflow at $GITHUB_EVENT_PATH, so the router needs no
// bespoke plumbing to know what happened — it reads one JSON file.
//
// WHAT IT DOES NOT OWN: the event scanner (`event-scan.mjs`) stays exactly as it is and is
// invoked, never reimplemented — it carries its own hard-won failure modes.
//
// THE HANDOFF LANES ARE GONE (2026-08-21, Eric: "temporary documents like this should be managed
// in github issues, not baked into the sourcecode"): no docs/handoffs sweep, no inbox zip import,
// no flip button, no handoff build job. Design handoffs are now `[handoff]` issues (docs/HANDOFFS.md)
// built by comment-triggered sessions. The claim LEASE survives — the feedback lane runs on it.
//
// THE FILE SPLIT (2026-08-26, noExcessiveLinesPerFile; siblings renamed off `postmaster-*` #912,
// then grouped under `scripts/moneypenny/` with the prefix dropped in a later slice).
// This router now dispatches to sibling modules named for the lane they carry —
// events.mjs (event-research), shipped.mjs (closing the last mile),
// audit.mjs (the stall/silent-feedback audit), claim-lease.mjs +
// model-tier.mjs (the feedback claim's supporting pieces), labels.mjs (the
// shared label/footer vocabulary) and gh.mjs (the `gh` shell wrapper). `claimHandoff`
// and `releaseClaim` stay HERE, not in the lease file, because
// tests/arch/lease-namespace.spec.ts pins their literal source text (the `refs/tags` ref template)
// as a static stand-in for a 2026-08-22 outage a live `gh` call can only fail on a runner — moving
// them would make that check pass on empty text instead of the real lease. Every export below keeps
// its original name and signature; anything that moved
// lives on as a re-export.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { isMain } from "../is-main.mjs";
import { loopCheck } from "../loop-check.mjs";
import {
  gateAdmission,
  nextAdmissible,
  readBoarded,
  readInFlight,
  readOpenIssues,
  readOpenPlans,
  recheckPullable,
  recountAfterMark,
  sweepHold,
  waitingPlans,
} from "./admission.mjs";
import { ASK_LEASE_MS, askOnce, gather as gatherAssignmentDeps } from "./assignments.mjs";
import { answered, audit, gatherAuditDeps } from "./audit.mjs";
import { capsuleAudit, closeProvenCapsule, flagCapsuleOrphan } from "./capsule-stall.mjs";
import {
  CLAIM_TTL_MS,
  claimAgeOf,
  claimFailureReason,
  claimStamp,
  leaseOf,
} from "./claim-lease.mjs";
import {
  buildEndVerdict,
  EXPIRED_SWEEP_CAP,
  gatherExpiredClaims,
  gatherMergeReleases,
} from "./claim-release.mjs";
import { closeClockIssue, openClockIssue } from "./clock-watch.mjs";
import {
  CONTINUED_MODEL,
  continuationContext,
  executeStopContinuation,
  gatherContinuationDeps,
  pickContinuation,
  postContinuationReceipt,
  routeContinuation,
} from "./continuation.mjs";
import {
  askFromComments,
  calloutGapComment,
  missingDecisionCallout,
  shouldPostCalloutGap,
  withLaneAsk,
  writeIssueBody,
} from "./decision-callout.mjs";
import { isDecisionsReply } from "./decisions-page.mjs";
import { executeDecisions, gatherDecisions, routeDecisions } from "./decisions-run.mjs";
import { executeDialTap, executeDialTidy, routeDial } from "./dial-tap.mjs";
import { closeStaleDiscovery, flagStaleDiscovery } from "./discovery-pr-sweep.mjs";
import { dueForResearch, RECEIPT_TITLE_RE, routeSweep } from "./events.mjs";
import { guardFeedbackOutcome } from "./feedback-guard.mjs";
import { ghRest, ghRestAll, isRateLimited, sh, withRetry } from "./gh.mjs";
import { nudgeHeadless } from "./headless-pr.mjs";
import {
  boardedReason,
  ensureLabel,
  ensureVocabulary,
  issueNumberFromSlug,
  LABELS,
  labelNames,
  MANAGED_LABELS,
  notPullable,
  setInProgress,
  setLabelRest,
  setSessionHeld,
} from "./labels.mjs";
import { draftLesson, routeLessonDraft } from "./lesson-draft.mjs";
import { modelTier } from "./model-tier.mjs";
import { nextUnheld } from "./pickup-hold.mjs";
import { feedbackReadyIntent, planReadyIntent } from "./plan-claim.mjs";
import { executePlanClose, gatherPlanCloseDeps } from "./plan-close.mjs";
import { openPrsByIssue } from "./pr-issues.mjs";
import { closeRedLanePr } from "./red-lane-pr.mjs";
import { executeRelay, gatherRelayDeps, RELAY_KINDS, routeRelay } from "./relay.mjs";
import { replyResumeIntent } from "./reply-resume.mjs";
import {
  closeSupersededResearch,
  flagRedResearch,
  reportResearchSweep,
} from "./research-pr-sweep.mjs";
import { continuationLeaseVerdict, SESSION_HOLDER, sessionHoldLive } from "./session-hold.mjs";
import { mergedReference, prIsMerged, resolveShipped, routeShipped } from "./shipped.mjs";
import { rearmStranded } from "./stranded-pr.mjs";
import { updateStuckBranch } from "./stuck-branch-update.mjs";
import { endBuild, routeWake, wakeNext } from "./wake.mjs";
import { readWorkMode } from "./work-mode.mjs";

// Named re-exports, not `export … from` — this router keeps substantial logic of its own (the
// noBarrelFile rule is right to ban a file that's pure re-exports; this one just isn't that).
export {
  answered,
  audit,
  CLAIM_TTL_MS,
  claimFailureReason,
  dueForResearch,
  ensureVocabulary,
  guardFeedbackOutcome,
  LABELS,
  MANAGED_LABELS,
  mergedReference,
  modelTier,
  resolveShipped,
  routeContinuation,
  routeRelay,
  routeShipped,
};

/** Kebab-case slug — release-claim inputs arrive as free text and must match lease ref names. */
export const slugify = (s) =>
  String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// ── the pure half ─────────────────────────────────────────────────────────────

/**
 * Decide what should happen. Pure: no network, no disk, no clock.
 *
 * @param ctx  { eventName, action, payload, inputs, repo, actor }
 * @param deps { dueEvents[], openIssueTitles[] }
 * @returns Intent[]  — `[]` means "nothing to do", which is the common and correct outcome.
 *
 * (Issue-label events reach the workflow but carry no router lane here — the feedback claim is a
 * workflow step calling `claimHandoff` directly, and the retired handoff-inbox lane is gone. One
 * issue event does: a repair capsule closing drafts its LESSONS entry, #4212. And since #5056 slice 2
 * a second: `in-progress` coming off an issue wakes the build queue — wake.mjs.)
 */
export function route(ctx, deps = {}) {
  // #7313: the push tick also hands back the leases whose build is done (claim-release.mjs).
  if (ctx.eventName === "push" || ctx.inputs?.command === "scan")
    return [...routeSweep(deps), ...releaseIntents(deps.claimReleases)];
  // #5056 slice 2: `in-progress` coming off is a freed build slot, and wakes the queue (wake.mjs).
  // One tap on the dial clears the others and writes the end time (dial-tap.mjs).
  if (ctx.eventName === "issues")
    return [...routeLessonDraft(ctx), ...routeWake(ctx), ...routeDial(ctx)];
  if (ctx.eventName === "workflow_dispatch" && ctx.inputs?.command === "release-claim") {
    return routeRelease(ctx);
  }
  // #7939 slice 2: his reply on the decisions page is read the moment he posts it. The "Run
  // Moneypenny" step already runs on every `issue_comment` with the App token, so this needs no
  // workflow edit; `gatherDeps` reads the page only when `isDecisionsReply` says it is his reply
  // there, and the push sweep reads the same replies again if this run is lost (level-based).
  if (ctx.eventName === "issue_comment") return routeDecisions(deps);
  return [];
}

/** The early releases `gatherDeps` found (#7313), as intents; a skipped read (`null`) is none. */
const releaseIntents = (releases) =>
  (releases ?? []).map((r) => ({ kind: "release-claim-early", slug: r.slug, reason: r.reason }));

/**
 * Break a wedged lease by hand.
 *
 * The claim is a *lease*, not a lock, so it self-heals in two hours — but two hours is a long time
 * to stare at a handoff that is provably dead, and the only other way to clear one is deleting a
 * ref through the API, which needs a token nobody carrying a phone has. That made "the build died
 * holding the claim" a step on Eric's list, which is the one place a step must never be
 * (CLAUDE.md: action-required-from-Eric ≈ zero). So it becomes a button.
 *
 * Deliberately a **dispatch only** — never something the sweep does on its own. Auto-releasing
 * another run's claim would defeat the lease it is built on; deciding a build is dead is judgment,
 * and judgment stays with the human who dispatched.
 */
function routeRelease(ctx) {
  const slug = slugify(ctx.inputs?.slug);
  if (!slug) return [{ kind: "error", reason: "no slug given" }];
  return [{ kind: "release-claim", slug, actor: ctx.actor }];
}

// ── the claim lease ───────────────────────────────────────────────────────────
// See the header comment: `claimHandoff`/`releaseClaim` stay here on purpose.

/**
 * THE LEASE LIVES UNDER `refs/tags/`, NOT `refs/heads/`.
 *
 * A branch ref must point at a COMMIT. The 2026-08-22 timestamped-lease change pointed it at an
 * annotated tag object instead — the right idea, since only a tag carries its own date — and
 * GitHub answered every create with `Reference update failed (HTTP 422)`. The feedback lane could
 * not claim anything from that merge onward: four retriggers of #475, no lease ever written.
 * A tag ref accepts a tag object, so the timestamp survives and the create is legal.
 *
 * `holder` is who the stamp names: the lane by default, or `SESSION_HOLDER` when a live session
 * takes the lease by hand (`--hold`, #6065 — `session-hold.mjs` says what that changes).
 *
 * @returns {{ claimed: boolean, reason: string }}
 */
export function claimHandoff(slug, sha, nowMs, staleAfterMs = CLAIM_TTL_MS, holder) {
  const ref = `claim/${slug}`;
  const readRef = (ns) => {
    try {
      return { ns, ...JSON.parse(sh("gh", ["api", `repos/{owner}/{repo}/git/ref/${ns}/${ref}`])) };
    } catch {
      return null; // 404 — unclaimed
    }
  };
  const existing = readRef("tags");

  if (existing) {
    const age = nowMs - Date.parse(claimAgeOf(existing.object.sha));
    if (age < staleAfterMs) {
      return { claimed: false, reason: `held by a live claim (${Math.round(age / 60000)}m old)` };
    }
    // Stale: the holder died. Reclaim rather than wedge the work forever.
    try {
      sh("gh", ["api", "-X", "DELETE", `repos/{owner}/{repo}/git/refs/${existing.ns}/${ref}`]);
    } catch {
      /* someone else just cleaned it up — the create below will arbitrate */
    }
  }

  try {
    // Point the ref at a timestamped tag object, so the lease carries its OWN age (see claimAgeOf).
    // If stamping fails for any reason, fall back to the raw sha — a lease with a slightly wrong
    // clock still beats no lease at all, and the TTL bounds the damage either way.
    let target = sha;
    try {
      target = claimStamp(slug, sha, nowMs, holder);
    } catch {
      console.log(`::warning::claim ${ref}: could not stamp the lease; ageing off the head commit`);
    }
    sh("gh", [
      "api",
      "-X",
      "POST",
      "repos/{owner}/{repo}/git/refs",
      "-f",
      `ref=refs/tags/${ref}`,
      "-f",
      `sha=${target}`,
    ]);
    return { claimed: true, reason: existing ? "reclaimed a stale lease" : "claimed" };
  } catch (err) {
    return { claimed: false, reason: claimFailureReason(err) };
  }
}

/**
 * A live session takes the lease (#6065) — the same compare-and-set the lane uses, so a session and
 * the lane can never both hold a plan. The stamp needs a commit to point at: the run's own sha on a
 * runner, else whatever `origin/main` the session last fetched.
 *
 * @returns {{ claimed: boolean, reason: string }}
 */
export function holdForSession(
  slug,
  nowMs = Date.now(),
  { claim = claimHandoff, label = setSessionHeld, readLabels = readIssueLabels } = {},
) {
  const sha = process.env.GITHUB_SHA || sh("git", ["rev-parse", "origin/main"]);
  const number = issueNumberFromSlug(slug);
  // #8314 — the label is a hold too, so a second session meets it here before anything is written.
  // Not a compare-and-set like the ref; it closes the common case, a second `--hold` minutes later.
  if (readLabels(number).includes(LABELS.sessionHeld.name)) {
    return { claimed: false, reason: "held by a live claim (`session-held` is on the issue)" };
  }
  const result = claim(slug, sha, nowMs, CLAIM_TTL_MS, SESSION_HOLDER);
  // The label goes on with a won ref (it is what the pull rule reads) and in place of a REFUSED
  // one: a cloud session's proxy answers 403 to the ref write. Any other loss (a live claim, a lost
  // race) means someone else holds it, and the session must skip it.
  const refused = !result.claimed && /HTTP 403|not permitted/i.test(result.reason ?? "");
  if (!(result.claimed || refused)) return result;
  const labelled = label(number, true);
  if (result.claimed) return { ...result, label: labelled };
  return labelled
    ? {
        claimed: true,
        reason: `held by the \`session-held\` label — the lease write was refused: ${result.reason}`,
        label: true,
      }
    : { ...result, label: false };
}

/** An issue's label names over REST; empty when unreadable (the claim below still arbitrates). */
function readIssueLabels(number) {
  try {
    return labelNames(
      JSON.parse(sh("gh", ["api", `repos/{owner}/{repo}/issues/${number}`])).labels,
    );
  } catch {
    return [];
  }
}

/** Release a lease once its work is no longer being built. */
export function releaseClaim(slug) {
  // Releasing a lease that was never taken is a 404 and a no-op, which is the desired shape.
  try {
    sh("gh", ["api", "-X", "DELETE", `repos/{owner}/{repo}/git/refs/tags/claim/${slug}`]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Release a lease AND take the issue's `in-progress` label back off (#3960) — what both release
 * paths (`--release`, the `release-claim` dispatch) mean by "this is no longer being built". A
 * wrapper, not an edit to `releaseClaim`: tests/arch/lease-namespace.spec.ts pins that function's
 * source text. The label comes off even when no lease was held — a build that died still ended.
 */
export function releaseBuild(slug) {
  const freed = releaseClaim(slug);
  const n = issueNumberFromSlug(slug);
  // #8314 — `setInProgress` is `gh issue edit` (GraphQL), which a cloud session's proxy refuses;
  // the REST delete is the one a cloud session's `--release` can make.
  if (!setInProgress(n, false)) setLabelRest(n, LABELS.inProgress.name, false);
  setSessionHeld(n, false);
  return freed;
}

/**
 * THE RECOUNT AFTER THE MARK (#7316, `recountAfterMark` in admission.mjs). Every claim lane runs it
 * after `in-progress` goes on and before the build gets its `number=`: a claim that finds itself
 * past the cap takes the mark and the lease back off and leaves `ready` on, so the retry sweep
 * starts it once a seat frees. `admission` carries the gate's injected reads, for specs.
 *
 * `recountInFlight`, when set, is the reader the recount uses in place of `readInFlight` (#8213).
 * The retry sweep hands its claims a `readInFlight` that returns the list it read at sweep start,
 * so its pick and the claim's gate agree; a recount on that list never sees its own mark or a
 * rival's, and kept every sweep claim (7 builds against a cap of 6). The recount must read fresh.
 */
function keepSeat(issue, slug, admission = {}) {
  const { recountInFlight, ...rest } = admission;
  const seat = recountAfterMark(
    issue,
    recountInFlight ? { ...rest, readInFlight: recountInFlight } : rest,
  );
  if (seat.keep) return seat;
  // The lease goes below either way, so a mark left on would count a seat no build stands behind
  // until the audit's stale sweep. A failed `gh issue edit` falls back to REST, as releaseBuild does.
  if (!setInProgress(issue.number, false))
    setLabelRest(issue.number, LABELS.inProgress.name, false);
  releaseClaim(slug);
  return seat;
}

/**
 * READ-ONLY peek at a lease — never claims, never reclaims a stale one, never writes anything.
 * Exists so a caller that only wants to SKIP work Moneypenny already holds (e.g. `/work-issues`,
 * which checks for an open PR but had no visibility into a claim taken before any PR exists) can
 * ask "is this held right now?" without joining the claim protocol itself.
 *
 * Mirrors `claimHandoff`'s own read + staleness math exactly (same `readRef`/`claimAgeOf` shape) so
 * the two never disagree about what counts as "currently claimed" — a stale lease is reclaimable, so
 * it reads as unclaimed here too.
 *
 * @returns {{ claimed: boolean, reason: string }}
 */
export function isClaimed(slug, nowMs = Date.now(), staleAfterMs = CLAIM_TTL_MS) {
  const ref = `claim/${slug}`;
  let existing;
  try {
    existing = JSON.parse(sh("gh", ["api", `repos/{owner}/{repo}/git/ref/tags/${ref}`]));
  } catch {
    return { claimed: false, reason: "no lease found" }; // 404 — unclaimed
  }
  const age = nowMs - Date.parse(claimAgeOf(existing.object.sha));
  if (age < staleAfterMs) {
    return { claimed: true, reason: `held by a live claim (${Math.round(age / 60000)}m old)` };
  }
  return {
    claimed: false,
    reason: `lease is stale (${Math.round(age / 60000)}m old) — reclaimable`,
  };
}

/**
 * The feedback lane's one step: claim the labelled issue's lease, and decide its model tier from
 * the body already in the event payload (no `gh issue view`, no second network hop). Appends
 * `number=` / `model=` to $GITHUB_OUTPUT when the claim wins, and narrates on stdout either way —
 * notices on stdout, outputs to the file, so neither can contaminate the other.
 *
 * Triggered on the `ready` label now, not `feedback` (#3818 consolidation, 2026-09-28) — see
 * `triageFeedbackDecision`'s header for why. `ready` is a general board-status label (plan issues
 * carry it too, flipped by an Eric comment, not a label event), so this guards on the issue not
 * being a `plan` rather than trusting the workflow's cheap `if:` alone (`inFeedbackLane`). One
 * claimed without `feedback` — a `bug` (#5332), an `enhancement` readied through the clear-path
 * door — takes it on a win (`adoptFeedbackLabel`).
 *
 * #3960: also runs on an `unlabeled` event that clears the last parking label from a still-`ready`
 * issue (`feedbackReadyIntent`), and asks the admission gate (admission.mjs) before the lease — a
 * refusal leaves the issue `ready`, lease-free and label-free, with one queue note on it.
 * `admission` injects the gate's reads, for specs.
 */
export function claimFeedback(
  ctx,
  nowMs = Date.now(),
  sha = process.env.GITHUB_SHA ?? "",
  admission = {},
) {
  // The pure half (plan-claim.mjs): feedback label, parking guard (#3818 criterion 5), and the
  // unpark path (#3960 criterion 2) — an `unlabeled` event clearing the last parking label.
  const intent = feedbackReadyIntent(ctx);
  if (!intent.ready) {
    if (ctx.payload?.issue) {
      console.log(
        `::notice::not building feedback #${ctx.payload.issue.number} — ${intent.reason}`,
      );
    }
    return { claimed: false, reason: intent.reason };
  }
  const issue = intent.issue;
  // #5266 — the payload predates any link added after `ready`; ask the pull rule on a fresh read.
  const stale = recheckPullable(issue, admission.readIssue, admission.readBoarded);
  if (stale) {
    console.log(`::notice::not building feedback #${issue.number} — ${stale}`);
    return { claimed: false, reason: stale };
  }
  // #8314 — a live session's hold outlives the 2h TTL while the issue shows activity; without this
  // `claimHandoff` would reclaim it as stale and build beside the session.
  const held = sessionHoldRefusal(
    issue,
    (admission.readLease ?? readLease)(`feedback-${issue.number}`),
    nowMs,
  );
  if (held) {
    console.log(`::notice::not building feedback #${issue.number} — ${held}`);
    return { claimed: false, reason: held };
  }
  // #3960 — the work spigot, the in-flight cap and the surface fence, BEFORE any lease is taken.
  const gate = gateAdmission(issue, admission);
  if (!gate.admit) return { claimed: false, reason: gate.reason };
  const result = claimHandoff(`feedback-${issue.number}`, sha, nowMs);
  if (!result.claimed) {
    console.log(`::notice::not building feedback #${issue.number} — ${result.reason}`);
    return result;
  }
  // #3960: the board's In Progress column reads this label; the release path takes it back off.
  // #7316: marked BEFORE the build gets its number, so the recount can still give the seat back.
  setInProgress(issue.number, true);
  const seat = keepSeat(issue, `feedback-${issue.number}`, admission);
  if (!seat.keep) return { claimed: false, reason: seat.reason };
  const tier = modelTier(issue.body ?? "");
  const out = process.env.GITHUB_OUTPUT;
  if (out) appendFileSync(out, `number=${issue.number}\nmodel=${tier.model}\n`);
  console.log(`::notice::claimed feedback issue #${issue.number} — building in this run`);
  adoptFeedbackLabel(issue);
  console.log(`::notice::feedback #${issue.number} — model tier: ${tier.model} — ${tier.reason}`);
  return { ...result, number: issue.number, model: tier.model };
}

/**
 * THE FEEDBACK CLAIM HONOURS A LIVE SESSION'S REF HOLD (#8314), as `continueNext` does a plan's.
 * A session shipping a feedback issue in several PRs holds `claim/feedback-<n>` (`--hold`) and may
 * outlive the 2h TTL from its stamp; it stays live while the issue's `updated_at` (its labels and
 * comments) falls inside the TTL. The cloud hold, the `session-held` label, needs nothing here: the
 * pull rule refuses it (`notPullable`, labels.mjs) before any lease is read. Pure; returns the
 * refusal reason or null. It starts "held by a live claim" so the retry sweep steps past it.
 */
export function sessionHoldRefusal(issue, lease, nowMs) {
  if (lease?.holder !== SESSION_HOLDER || !Number.isFinite(lease.takenMs)) return null;
  const hold = sessionHoldLive(lease, [Date.parse(issue?.updated_at ?? "")], nowMs, CLAIM_TTL_MS);
  return hold.live
    ? `held by a live claim (a session's hold, last activity ${hold.quietMin}m ago)`
    : null;
}

/**
 * An issue the lane claimed without `feedback` takes it here (#5332: a `bug`; 2026-10-26: any
 * `ready` non-`plan`, e.g. an `enhancement`). The shipped sweep, the reply
 * resume (`laneOf`) and `feedback-scan` all key on `feedback`, so one label write keeps every
 * downstream reader unchanged — instead of each learning `bug` and the sweep paying a second
 * GraphQL list per push. Best-effort like `setInProgress`: the lease already made the claim safe.
 */
function adoptFeedbackLabel(issue) {
  if (labelNames(issue.labels).includes(LABELS.feedback.name)) return;
  try {
    sh("gh", ["issue", "edit", String(issue.number), "--add-label", LABELS.feedback.name]);
  } catch (err) {
    console.log(
      `::warning::could not add \`${LABELS.feedback.name}\` to #${issue.number}: ${String(err?.stderr || err?.message).slice(0, 200)}`,
    );
  }
}

/**
 * THE REPLY-RESUME CLAIM (#3959 slice 1, sub-issue #4299). `claimFeedback`'s twin for the other
 * door into this lane: not "the issue was readied" but "the question we asked got answered". The
 * pure half is `replyResumeIntent` (reply-resume.mjs) — the workflow's `author_association` gate
 * already settled WHO may speak.
 *
 * Three writes, in this order, and the order is the design:
 *   1. the SAME `claim/feedback-<n>` lease the label path takes — so a double-posted reply, or the
 *      `unlabeled` event step 3 below emits, is a safe no-op rather than a second build;
 *   2. `in-progress`, BEFORE the park comes off, so the `unlabeled` event's own payload already
 *      shows the issue as building and the unpark claim refuses on the cheap read instead of the
 *      lease;
 *   3. `unpark` — `needs-info` off and `ready` on. Which is also the answer to the brief's second
 *      open question: the board's Blocked → In Progress move needs no new code, because
 *      `sync-project` already reacts to both label events (the App token's writes DO start workflow
 *      runs; GITHUB_TOKEN's do not).
 *
 * WHY THE REFUSAL PATH UNPARKS TOO. The admission gate's documented contract (#3960) is that a
 * refused claim leaves its issue `ready` and lease-free, with one queue note, and a later tick asks
 * again through the retry sweep. A reply-resumed claim can only reach that state by unparking: the
 * sweep pulls what the board shows in READY (`notPullableReason`), so leaving the answer on a
 * still-parked issue would strand it behind a queue note promising a retry that could never fire.
 * The reply is on the thread either way, and step 0 of the build reads every trusted comment, so
 * the sweep's later pickup loses only the forced acknowledgment, never the answer.
 *
 * The reply's comment id goes to `$GITHUB_OUTPUT` as `reply=`, never its body: the workflow
 * interpolates that output into the build's prompt, and a comment body interpolated into YAML is
 * both an injection seam and unnecessary — the session has a token and can read the one comment.
 */
export function claimFeedbackReply(
  ctx,
  nowMs = Date.now(),
  sha = process.env.GITHUB_SHA ?? "",
  admission = {},
) {
  const intent = replyResumeIntent(ctx);
  if (!intent.resume) {
    console.log(`::notice::not resuming a feedback build — ${intent.reason}`);
    return { claimed: false, reason: intent.reason };
  }
  const issue = intent.issue;
  // `admission.edit` is this lane's one injected write, same reason `gateAdmission` injects its own:
  // the refusal path's label fix-up is a behaviour worth a spec, not a side effect to discover live.
  const edit = admission.edit ?? editLabels;
  // #3959 slice 2 — a PLAN issue's lane is woken by the unpark itself, see `resumePlanOnReply`.
  if (intent.lane === "plan") return resumePlanOnReply(issue, intent, edit);
  const gate = gateAdmission(issue, admission); // #3960 — the same gate as every other claim
  if (!gate.admit) {
    unpark(issue.number, intent.answered, edit); // see WHY THE REFUSAL PATH UNPARKS TOO, above
    return { claimed: false, reason: gate.reason };
  }
  const result = claimHandoff(`feedback-${issue.number}`, sha, nowMs);
  if (!result.claimed) {
    // Deliberately leaves the park ON: a held lease means something IS building this, so the
    // question's label is still the honest state of the thread until that run ends.
    console.log(`::notice::not resuming feedback #${issue.number} — ${result.reason}`);
    return result;
  }
  setInProgress(issue.number, true);
  const seat = keepSeat(issue, `feedback-${issue.number}`, admission); // #7316
  if (!seat.keep) {
    unpark(issue.number, intent.answered, edit); // a withdrawal is a refusal: same contract
    return { claimed: false, reason: seat.reason };
  }
  const reply = ctx.payload?.comment?.id ?? "";
  // The reply's timestamp is the baseline #1028's stall guard needs on this path: "more than one
  // comment" is trivially true on an issue that already holds a receipt, a question and an answer.
  const replyAt = ctx.payload?.comment?.created_at ?? "";
  const tier = modelTier(issue.body ?? "");
  const out = process.env.GITHUB_OUTPUT;
  if (out) {
    appendFileSync(
      out,
      `number=${issue.number}\nmodel=${tier.model}\nreply=${reply}\nreply_at=${replyAt}\n`,
    );
  }
  console.log(
    `::notice::resuming feedback #${issue.number} from reply ${reply} — building in this run`,
  );
  unpark(issue.number, intent.answered, edit);
  console.log(`::notice::feedback #${issue.number} — model tier: ${tier.model} — ${tier.reason}`);
  return { ...result, number: issue.number, model: tier.model, reply, replyAt };
}

/**
 * THE PLAN LANE'S DOOR (#3959 slice 2, sub-issue #4301). A reply on a blocked `plan` issue does the
 * one thing a human would do by hand — takes the answered label off — and leaves the rest to the
 * machinery that already exists for exactly that event: `moneypenny-events.yml`'s plan gate wakes on
 * `unlabeled` of a parking label, and `labelEventReady` → `claimPlan` then runs the SAME admission
 * gate, lease, `in-progress` and model tier as every other plan claim. No second claim path, so no
 * second place for the plan lane's rules to drift.
 *
 * The App token's label writes DO start workflow runs (a GITHUB_TOKEN's do not) — the same fact
 * slice 1's feedback path leans on for the board's live Blocked → In Progress move.
 *
 * What it deliberately does NOT do: take a lease or hand the build a reply id. The plan build reads
 * every trusted comment as step 0 and the reply is one of them; `plan-build.md`'s resume section
 * makes its receipt say what that reply decided, which is criterion 3's forcing function. A downstream
 * refusal (spigot, cap) leaves the issue `ready` and un-parked with the queue note — the retry
 * sweep's contract, the same one `claimFeedbackReply`'s refusal path restores by hand.
 */
function resumePlanOnReply(issue, intent, edit) {
  unpark(issue.number, intent.answered, edit);
  console.log(
    `::notice::unparked plan #${issue.number} (\`${intent.answered}\` answered) — the plan gate's unlabeled path claims it`,
  );
  return {
    claimed: false,
    unparked: true,
    lane: "plan",
    number: issue.number,
    reason: intent.reason,
  };
}

/**
 * The answered question's label off and `ready` on, in one call — what "this is no longer blocked"
 * means to every reader there is: the board's Blocked column, `notPullableReason`'s pull rule, and
 * the retry sweep. BOTH halves are needed, not just the removal: a `needs-info` issue that never
 * carried `ready` (a hand-triaged filing) would otherwise come out of this with neither label, which
 * is Backlog — invisible to the sweep, so a resume that then crashed would strand it for good.
 *
 * Best-effort, `setInProgress`'s doctrine (labels.mjs): the LEASE is what makes a build safe, so a
 * failed label write warns and lets the build proceed rather than killing a claim that already won.
 */
function unpark(number, answered, edit = editLabels) {
  edit(number, ["--add-label", LABELS.ready.name]);
  if (answered) edit(number, ["--remove-label", answered]);
}

function editLabels(number, args) {
  if (!number) return false;
  try {
    sh("gh", ["issue", "edit", String(number), ...args]);
    return true;
  } catch (err) {
    console.log(
      `::warning::could not \`${args.join(" ")}\` on #${number}: ${String(err?.stderr || err?.message).slice(0, 200)}`,
    );
    return false;
  }
}

/**
 * THE BACKLOG GATE (#3818 consolidation, 2026-09-28 — Eric: "instead of a PR we'd want an issue
 * created that gets prioritized into the backlog"). Filing a `feedback` issue no longer builds
 * immediately — it only ever reaches `claimFeedback` once something applies `ready`, same status
 * the Orchestration board already recognizes (`scripts/moneypenny/projects.mjs`'s
 * `statusForIssue`). This is the one exception: a coach-shaped filing (the guided rail path
 * already attaches `curated` + a `skynet-spec` block, per docs/FEEDBACK.md's "the coach is what
 * makes the wide envelope safe") is judged safe enough to self-ready, preserving the old
 * near-zero-friction default for the common case; a `bug` + `fast-track` filing is the second
 * (below). Everything else — freeform filings, and anything already flagged
 * `needs-eric`/`needs-info`/`needs-design` — sits in Backlog for an explicit `ready`
 * (Eric's, or a later triage pass), visible on the board rather than building unseen.
 *
 * Pure so the rule is provable without a network call; `curated`/`needs-eric`/`needs-info` are
 * plain label names, not `LABELS` entries, because none of them is owned/applied by this lane.
 */
export function triageFeedbackDecision({ labels = [] } = {}) {
  const has = (name) => labels.includes(name);
  if (has("needs-eric") || has("needs-info") || has("needs-design")) {
    return {
      ready: false,
      reason: "flagged needs-eric/needs-info/needs-design — stays in Backlog",
    };
  }
  // A FILING MATCHED TO A KNOWN PROBLEM IS EVIDENCE, NOT A BUILD (#8005; #8019 files it, #8026
  // tells the member if its fix ships). Moneypenny files a member's ask that matches a row of the IA
  // ledger (docs/IA.md §10) with `ia-<row>`; the row is fixed as a whole (by its plan, once one is
  // filed: 4 of 17 rows had one on 2026-11-23), and its evidence counts the members who asked.
  // Self-readying it would start one screen's patch beside that fix: the clash plan #8005 exists to
  // stop. A person who applies `fast-track` to a bug has decided otherwise, and wins.
  const row = labels.find((l) => /^ia-U\d+$/.test(l));
  if (row && !(has("bug") && has("fast-track"))) {
    return {
      ready: false,
      reason: `evidence on known problem ${row.slice(3)} — fixed as a whole, never alone; stays in Backlog`,
    };
  }
  if (has("curated")) {
    return { ready: true, reason: "coach-shaped filing (curated) — self-readying" };
  }
  // A BUG FOUND MID-BUILD IS THE NEXT PULL (#5667; CLAUDE.md, Eric 2026-09-30). It is filed `bug` +
  // `fast-track`, and the feedback lane builds a bug (`inFeedbackLane`, #5332) — but only once it is
  // `ready`, and nothing applied that: 23 of 23 open bugs sat in Backlog on 2026-10-18. Applying
  // `fast-track` takes triage permission, the same bar `feedback` meets as authorization. A `plan`
  // is the plan lane's to flip. The admission gate still decides when it starts.
  if (has("bug") && has("fast-track") && !has("plan")) {
    return { ready: true, reason: "bug + fast-track — the next pull, self-readying" };
  }
  return { ready: false, reason: "freeform filing — stays in Backlog for an explicit ready" };
}

/**
 * The impure half: read the labelled issue straight from the event payload (no `gh issue view`,
 * same discipline `claimFeedback` already follows), apply `triageFeedbackDecision`'s rule, and
 * add the `ready` label when it says so. Never claims a lease — that still only happens once
 * `ready` actually lands, via `claimFeedback` below.
 */
export function triageFeedback(ctx) {
  const issue = ctx.payload?.issue;
  if (!issue) return { ready: false, reason: "no issue in the payload" };
  const labels = (issue.labels ?? []).map((l) => l.name);
  const decision = triageFeedbackDecision({ labels });
  console.log(`::notice::feedback #${issue.number} triage — ${decision.reason}`);
  if (decision.ready) {
    sh("gh", ["issue", "edit", String(issue.number), "--add-label", "ready"]);
  }
  return decision;
}

/**
 * #3913 SLICE 2b — THE DECISION-QUEUE CHECK, AFTER FILING. `needs-eric` means exactly one thing:
 * a decision only Eric can make. `issue-lint` already demands the `Needs from you` callout that
 * states WHAT the decision is, but only at filing time — and the 2026-09-28 audit found the label
 * almost always lands later, from another lane (7 of 8 open `needs-eric` issues carried no callout;
 * #4056's capture study traced 6 of those 7 to a post-filing relabel). `issues.mjs` refuses to add
 * the label without one (slice 2a), and the board keeps a callout-less issue out of Blocked — this
 * is the third consumer: the loud, reversible comment on the paths neither of those covers (a
 * human or a lane labelling through `gh` or the GitHub UI).
 *
 * The rule itself is `decision-callout.mjs` and is pure; this function is only its I/O — the
 * labelled issue straight from the event payload (no `gh issue view`, same discipline as
 * `triageFeedback`), its comments over REST, and one comment when the gap is real. `deps` injects
 * them so the wiring is specced without a network.
 *
 * A LANE'S ASK IS WRITTEN, NOT FLAGGED. The feedback, design and plan prompts all say to comment and
 * then label, and each is an envelope-protected file. So when a bot applied the label and has just
 * commented, its first line becomes the callout: the decision reaches his queue with nobody asked to
 * edit anything. The body is read live for this write, since the payload is from the label's moment.
 * The board may read the old column until the next reconcile: `sync-project` is a parallel job.
 *
 * NEVER strips the label (a settled fork on #3913): silently removing a decision label would hide
 * a real ask. A comment is loud, reversible, and leaves the ask where Eric can still see it.
 */
export function checkCallout(ctx, deps = {}) {
  const issue = ctx.payload?.issue;
  if (!issue) return { posted: false, reason: "no issue in the payload" };
  const readComments = deps.readComments ?? ((n) => ghRestAll(`issues/${n}/comments`));
  const post =
    deps.post ?? ((n, body) => sh("gh", ["issue", "comment", String(n), "--body", body]));
  const readIssue = deps.readIssue ?? ((n) => ghRest(`issues/${n}`));
  const writeBody = deps.writeBody ?? writeIssueBody;

  const labels = (issue.labels ?? []).map((l) => l.name);
  const body = issue.body ?? "";
  const nothing = () => {
    console.log(`::notice::#${issue.number} — needs-eric callout check: nothing to say`);
    return { posted: false, reason: "no gap, or already commented" };
  };
  if (!missingDecisionCallout({ labels, body })) return nothing();
  const comments = readComments(issue.number);
  const actor = ctx.payload?.sender?.login ?? ctx.actor;
  const said = askFromComments(comments, { actor, now: deps.now ?? Date.now() });
  if (said) {
    // Live labels and body, not the payload's: an answer may have cleared the label since, and this
    // write replaces the whole body, so an empty read must not reach it.
    const live = readIssue(issue.number);
    if (!live) throw new Error(`#${issue.number}: could not read the issue to state its ask`);
    const liveLabels = (live.labels ?? []).map((l) => l.name);
    if (!missingDecisionCallout({ labels: liveLabels, body: live.body })) return nothing();
    writeBody(issue.number, withLaneAsk(live.body, said.line, said.url));
    console.log(`::notice::#${issue.number} — stated the ask ${actor} just commented`);
    return { posted: false, lifted: true, actor };
  }
  const bodies = comments.map((c) => c?.body ?? "");
  if (!shouldPostCalloutGap({ labels, body, comments: bodies })) return nothing();
  post(issue.number, calloutGapComment({ actor }));
  console.log(
    `::notice::#${issue.number} — needs-eric with no decision callout (labelled by ${actor}); commented once`,
  );
  return { posted: true, actor };
}

/**
 * The plan lane's one step (#823) — mirrors `claimFeedback` exactly, one line down: decide whether
 * this `issue_comment` is a ready-flip on a plan issue (the pure `planReadyIntent`), and if so claim
 * the SAME lease mechanism (`claim/plan-<n>`) so a duplicate or retried ready-comment is a safe
 * no-op, never a second build. WHO may say ready is the workflow's job (`moneypenny-events.yml`'s `if:`,
 * mirroring `claude.yml`'s `author_association` gate) — this function only ever sees comments that
 * already cleared it, same division of labor as the feedback lane's label-is-the-authorization rule.
 *
 * A REFUSED COMMENT-FLIP IS RECORDED AS THE LABEL (#5334). The retry sweep reads only `ready`
 * issues, and a comment-flip carries no label — so a flip that admission queued (cap, work-mode)
 * or that open blockers held back used to be dropped until someone re-posted it (#5281). Both
 * refusals now apply `ready` before returning, as `unpark` does for a reply: the label records the
 * go the comment already gave, the board shows it in Ready, and the sweep claims it once admitted
 * (blockers honoured by `notPullableReason`). A parked or `in-progress` plan is never labelled.
 *
 * AN ADMITTED COMMENT-FLIP IS RECORDED TOO (2026-11-08). Only refusals used to write the label, so a
 * flip that started a build at once left the plan with no `ready` — and continuation.mjs carries a
 * plan to its next slice only while it is `ready`. After that first slice the plan fell into the
 * board's "Next part needs approval" column with nobody owning the next flip: #5912, #6340 and
 * #5992 sat there 1–3 weeks after a "ready" comment ISSUES.md calls equivalent to the label. The
 * label now records every go the comment door gives, so both doors leave a plan in the same state.
 */
export function claimPlan(
  ctx,
  nowMs = Date.now(),
  sha = process.env.GITHUB_SHA ?? "",
  admission = {},
) {
  const edit = admission.edit ?? editLabels;
  const intent = planReadyIntent(ctx);
  if (!intent.ready) {
    console.log(`::notice::not building a plan issue — ${intent.reason}`);
    if (intent.blocked) recordPlanFlip(ctx, intent.issue, edit);
    return { claimed: false, reason: intent.reason };
  }
  const issue = intent.issue;
  // #6191 — a plan whose last slice is boarded on a held platter has nothing left to build.
  const boarded = boardedReason(issue.number, (admission.readBoarded ?? readBoarded)());
  if (boarded) {
    console.log(`::notice::not building plan #${issue.number} — ${boarded}`);
    return { claimed: false, reason: boarded };
  }
  // #3960 — same gate as the feedback claim. A continuation is the next slice of a started plan,
  // which the started-plan cap never refuses (#4393 criterion 6), so it skips that read.
  const gate = gateAdmission(issue, { ...admission, started: Boolean(ctx.continuation) });
  if (!gate.admit) {
    recordPlanFlip(ctx, issue, edit);
    return { claimed: false, reason: gate.reason };
  }
  const result = claimHandoff(`plan-${issue.number}`, sha, nowMs);
  if (!result.claimed) {
    console.log(`::notice::not building plan #${issue.number} — ${result.reason}`);
    return result;
  }
  // #3818 criterion 9: a CONTINUED slice builds below the top tier. `modelTier` hands every plan
  // Opus (no plan carries a `skynet-spec` block), which is right for a first slice off a brief and
  // wrong for one whose scope is already written in the state block. `ctx.continuation` is set only
  // by `claimNext`'s continuation branch — never by a label or comment event.
  // Before `in-progress`: the go outlives this slice, so continuation can carry the next one — and
  // a slice the recount withdraws stays `ready` for the sweep, as a refused flip does (#5334).
  recordPlanFlip(ctx, issue, edit);
  setInProgress(issue.number, true); // #3960 — same in-flight signal as the feedback claim
  const seat = keepSeat(issue, `plan-${issue.number}`, admission); // #7316
  if (!seat.keep) return { claimed: false, reason: seat.reason };
  const tier = ctx.continuation
    ? { model: CONTINUED_MODEL, reason: "continued slice — below the top tier (criterion 9)" }
    : modelTier(issue.body ?? "");
  const out = process.env.GITHUB_OUTPUT;
  if (out) appendFileSync(out, `number=${issue.number}\nmodel=${tier.model}\n`);
  console.log(`::notice::claimed plan issue #${issue.number} — building in this run`);
  console.log(`::notice::plan #${issue.number} — model tier: ${tier.model} — ${tier.reason}`);
  return { ...result, number: issue.number, model: tier.model };
}

/**
 * `ready` on a plan whose comment-flip was refused (#5334) or admitted (2026-11-08) — see
 * `claimPlan`. Only for the comment door — a label event already carries the label — and only when
 * the issue lacks it, so a re-posted flip writes nothing. Best-effort, `unpark`'s doctrine.
 */
function recordPlanFlip(ctx, issue, edit) {
  if (!ctx.payload?.comment || labelNames(issue.labels).includes(LABELS.ready.name)) return;
  if (edit(issue.number, ["--add-label", LABELS.ready.name])) {
    console.log(`::notice::plan #${issue.number} — comment flip recorded as \`ready\``);
  }
}

/**
 * THE RETRY SWEEP'S ONE STEP (#3960). A refused claim leaves its issue `ready`, lease-free and
 * label-free; this is what picks it back up on a later tick. Reads the dial, the in-flight list and
 * the open `ready` issues ONCE, asks `nextAdmissible` for the one to try (fast-track, then rank order),
 * and hands it to its own lane's claim as a synthetic `labeled: ready` event — so the sweep runs
 * exactly the checks a live label event would, lease included. One claim per call: admitting it
 * changes what the next pick may see. Writes `lane=` beside the claim's own `number=`/`model=`.
 * An unreadable list throws (a red tick), never "nothing to do" — except a spent API budget, which
 * skips the tick with one warning (#8215, `tickOrSkip`): the next push peeks again.
 */
/**
 * THE SWEEP'S DRY RUN (#3818 slice 3 follow-up). `claude-code-action` rejects a `push` event, so a
 * claim made on a push tick can never build (the sweep's first live ticks, 2026-09-30: "Unsupported
 * event type: push", claim taken and released every merge). The push pass only asks whether there
 * is anything to claim, writes `has_next=`, and the workflow re-fires itself as a `workflow_dispatch`
 * — the same re-dispatch event research uses — where `--claim-next` claims and the build can run.
 * Same reads and same pick as `claimNext`; never takes a lease or writes a label.
 */
export function peekNext(deps = {}) {
  const {
    readMode = () => readWorkMode(),
    readReady = () => readOpenIssues(LABELS.ready.name),
    readInFlight: inFlightOf = () => readInFlight(),
    readPrIssues = () => readOpenPrIssues(),
    readPlans = () => readOpenPlans(),
    continuation = () => continuationContext(),
    holdReads = {},
    // The same holds as the claim, or a refused issue dispatches an empty run on every tick.
    readHold: holdOf = sweepHold(holdReads),
  } = deps;
  const mode = readMode();
  const ready = withoutOpenPr(readReady(), readPrIssues());
  // #3818 slice 8: a plan to continue counts as "something to claim" even when the rank-order pick
  // finds nothing — its own lease is what the sweep would otherwise step past for 2h.
  const pick =
    continuationPick(continuation) ??
    rankPick(ready, inFlightOf(), mode, waitingOrSkip(readPlans).waiting, holdOf).pick;
  const out = process.env.GITHUB_OUTPUT;
  if (out) appendFileSync(out, `has_next=${pick ? "true" : "false"}\n`);
  console.log(
    `::notice::retry sweep peek — ${pick ? `#${pick.number} is admissible` : "nothing admissible"}`,
  );
  return pick;
}

export function claimNext(nowMs = Date.now(), sha = process.env.GITHUB_SHA ?? "", deps = {}) {
  const {
    readMode = () => readWorkMode(),
    readReady = () => readOpenIssues(LABELS.ready.name),
    readInFlight: inFlightOf = () => readInFlight(),
    readPrIssues = () => readOpenPrIssues(),
    readPlans = () => readOpenPlans(),
    claims = { plan: claimPlan, feedback: claimFeedback },
    continuation = () => continuationContext({ now: nowMs }),
    // `run` writes the note on a barred issue. The real sweep only: a spec's own reads write nothing.
    holdReads = { run: sh },
    readHold: holdOf = sweepHold({ now: nowMs, ...holdReads }),
    ...admission
  } = deps;
  // The read phase skips on a spent budget (#8215): these reads ran unguarded ahead of any write,
  // so a scan dispatched just before the installation hit 0/5000 died in `readInFlight` and
  // reopened #6942 twice on 2026-11-24 (runs 45312271752, 45319243602). The claim below stays
  // outside the guard: a write that fails still turns the run red.
  const reads = tickOrSkip("retry sweep", () => ({
    mode: readMode(),
    inFlight: inFlightOf(),
    ready: readReady(),
    prIssues: readPrIssues(),
    // Read once: the sweep's pick and the claim's own gate must count the same Next part queued
    // column. A failed read leaves the claim's gate its own reader, which fails closed for a fresh
    // plan only.
    plans: waitingOrSkip(readPlans),
  }));
  if (!reads) return { claimed: false, reason: "skipped — this token's API budget is spent" };
  const { mode, inFlight } = reads;
  let pool = withoutOpenPr(reads.ready, reads.prIssues);
  const { openPlans, waiting } = reads.plans;
  const gateDeps = {
    readMode: () => mode,
    readInFlight: () => inFlight,
    // #8213: the gate counts the stored list above; the post-mark recount reads it fresh, or it
    // never sees its own mark nor a label-event claim that marked mid-sweep (`keepSeat`).
    recountInFlight: inFlightOf,
    ...(openPlans ? { readPlans: () => openPlans } : { readPlans }),
    ...admission,
  };
  // #3818 slice 8, criterion 9 — a plan whose slice just landed goes FIRST, ahead of rank order.
  // Rank order cannot express it: the plan's lease is still held by the build that just finished,
  // so the loop below would step past it for the lease's full TTL and claim something else.
  const continued = continueNext(continuationPick(continuation), {
    claims,
    nowMs,
    sha,
    gateDeps,
  });
  if (continued) return continued;
  // A lease outlives a successful build (only a failed one releases it), so the top-ranked issue
  // can sit "held" for the whole TTL after its slice ships. Stopping there idled the sweep for up
  // to 2h behind #3960 on 2026-10-01; step past a held pick instead, a bounded number of times.
  for (let tries = 0; tries < SWEEP_HELD_SKIPS; tries++) {
    const next = rankPick(pool, inFlight, mode, waiting, holdOf);
    pool = next.pool;
    const { pick } = next;
    if (!pick) {
      const plans = waiting ? `${waiting.length} plans waiting` : "plans unread";
      const why = `nothing admissible (${pool.length} ready, ${inFlight.length} in flight, ${plans}, work-mode=${mode.position})`;
      console.log(`::notice::retry sweep — ${why}`);
      return { claimed: false, reason: why };
    }
    const lane = labelNames(pick.labels).includes(LABELS.plan.name) ? "plan" : "feedback";
    const ctx = { payload: { action: "labeled", label: { name: LABELS.ready.name }, issue: pick } };
    const result = claims[lane](ctx, nowMs, sha, gateDeps);
    if (!result.claimed && /^held by a live claim/.test(result.reason ?? "")) {
      pool = pool.filter((i) => i.number !== pick.number);
      continue;
    }
    const out = process.env.GITHUB_OUTPUT;
    if (result.claimed && out) appendFileSync(out, `lane=${lane}\n`);
    return { ...result, lane };
  }
  const why = `the top ${SWEEP_HELD_SKIPS} admissible picks are all held by live claims`;
  console.log(`::notice::retry sweep — ${why}`);
  return { claimed: false, reason: why };
}

/**
 * The open plans and the board's Next part queued column for one sweep tick (#4393 slice 4) — or
 * neither, with a warning, when the read fails. The started-plan cap governs fresh plans only, so a failed
 * plan read must not cost the tick its continuation or a feedback pick: the pick runs without the
 * cap, and a fresh plan it lands on is refused by `gateAdmission`'s own read, which fails closed.
 */
function waitingOrSkip(readPlans) {
  try {
    const openPlans = readPlans();
    return { openPlans, waiting: waitingPlans(openPlans) };
  } catch (err) {
    console.log(
      `::warning::the open plans could not be read — picking without the started-plan cap this tick: ${String(err?.message).slice(0, 200)}`,
    );
    return { openPlans: undefined, waiting: undefined };
  }
}

/**
 * The rank-order pick, stepping past a plan whose state block names nothing to build (#5707,
 * `pickup-hold.mjs`). Held plans leave the returned pool, so `claimNext`'s lease loop never
 * re-reads them; the hold is not a lease skip and does not count against `SWEEP_HELD_SKIPS`.
 */
function rankPick(pool, inFlight, mode, waiting, holdOf) {
  const pickOf = (rest) => nextAdmissible(rest, inFlight, mode, waiting);
  return nextUnheld(pool, pickOf, holdOf, { who: "retry sweep" });
}

/** How many lease-held picks one sweep steps past before giving up for this tick. */
export const SWEEP_HELD_SKIPS = 5;

/**
 * AN ISSUE AN OPEN PR ALREADY NAMES IS NOT THE SWEEP'S TO START (2026-10-05). `pr-in-progress.mjs`
 * labels such an issue `in-progress`, and that label is what kept the rank-order pick off it, but
 * the label can come off while the PR is still open: the plan lane's prompt ends every session with
 * `--remove-label in-progress`, a held slice PR included. #3959 then read as `ready` and idle, and
 * the sweep dispatched it twice in one day against #4605 (held for a merge click). Each session
 * found nothing to build. The continuation branch already refuses a plan with an open PR
 * (`continuationDecision`), and this applies the same check, on the same evidence, to rank order.
 * So the PR stays the source of truth even when the label has been removed.
 *
 * @param named `openPrsByIssue`'s map: issue number → the open PR naming it
 */
export function withoutOpenPr(pool = [], named = new Map()) {
  return pool.filter((i) => {
    const pr = named.get(i.number);
    if (pr) console.log(`::notice::retry sweep — skipping #${i.number}, open PR #${pr} names it`);
    return !pr;
  });
}

/**
 * The open PRs' named issues, FAIL-OPEN to an empty map. The cost of a failed read is one wasted
 * session on a held plan. That is smaller than a red `route` tick, which also takes the
 * event-research legs down (`continuationPick`'s header gives the same reasoning).
 */
function readOpenPrIssues() {
  try {
    return openPrsByIssue(ghRestAll("pulls?state=open"));
  } catch (err) {
    console.log(
      `::warning::retry sweep — open-PR read failed, not screening: ${String(err).slice(0, 200)}`,
    );
    return new Map();
  }
}

/**
 * `pickContinuation` over a freshly gathered context, FAIL-OPEN — the same call `gatherDeps` wraps
 * for the sweep, for the same reason. This gather is the chattiest read on a tick (a comments page
 * and a run lookup per candidate plan) and `ghRest` throws on a 5xx; letting that throw would fail
 * the `peek` step, and with it the whole `route` job — taking down the re-dispatch that carries the
 * retry sweep AND the event-research legs for that merge. A continuation missed on one tick is
 * picked up on the next push; a red `route` job costs everything the tick was for.
 */
function continuationPick(read) {
  try {
    return pickContinuation(read());
  } catch (err) {
    console.log(
      `::warning::continuation — skipping this tick, the read failed: ${String(err).slice(0, 200)}`,
    );
    return null;
  }
}

/**
 * The lease's own timestamp in ms and its holder, or null when nothing holds it. Same read and same
 * stamp `isClaimed` uses; this one hands back what a comparison needs rather than prose.
 *
 * @returns {{ takenMs: number, holder: string } | null}
 */
function readLease(slug) {
  try {
    const ref = JSON.parse(sh("gh", ["api", `repos/{owner}/{repo}/git/ref/tags/claim/${slug}`]));
    const { takenAt, holder } = leaseOf(ref.object.sha);
    const takenMs = Date.parse(takenAt);
    return Number.isNaN(takenMs) ? null : { takenMs, holder };
  } catch {
    return null; // 404 — nothing held, nothing to release
  }
}

/**
 * Does a live session hold this lease (#6065)? Read-only, and deliberately blind to the stamp's age:
 * its one caller (`pr-in-progress.mjs`) asks at a merge, and that merge is activity on the plan, so
 * a session hold is live at that moment by `session-hold.mjs`'s rule. A crashed session's hold goes
 * quiet after the merge, and continuation releases it once the TTL has passed with no activity.
 */
export function isSessionHeld(slug) {
  return readLease(slug)?.holder === SESSION_HOLDER;
}

/**
 * Claim a continuation pick, or return null so the caller falls through to rank order (#3818
 * criterion 9).
 *
 * THE LEASE IS RELEASED FIRST, AND ONLY IF IT PREDATES THE MERGE — the one write here that needs
 * its reasoning on the record. A lease outlives a SUCCESSFUL build, so a plan whose slice just
 * merged is still held by the run that finished, which is exactly the state `claimNext`'s loop
 * steps past; releasing that is safe, because `continuationDecision` has already proved the prior
 * slice is done (pullable, no open PR naming it, the last run concluded, the state block moved).
 *
 * A lease stamped AFTER that merge is a different animal: it belongs to a claim taken since the
 * gather's snapshot — a `ready` label event, a live session, another lane — and deleting it would
 * defeat the compare-and-set the whole lease exists to be, putting two sessions on one plan and one
 * state block. Those two runs sit in different concurrency groups, so nothing else serialises them.
 * Unconditional release was the first draft of this function and it is the bug a `/code-review`
 * pass caught before this slice shipped. So: compare, and leave a newer lease alone.
 *
 * A LIVE SESSION'S HOLD IS NOT A FINISHED RUN'S LEASE (#6065). A `/work-issues` session holding the
 * plan keeps building after its own slice merges, so its pre-merge lease is left alone while it
 * shows activity, and released only once it has gone quiet for the TTL — `continuationLeaseVerdict`
 * (session-hold.mjs) makes both calls.
 */
function continueNext(pick, { claims, nowMs, sha, gateDeps }) {
  if (!pick) return null;
  const slug = `plan-${pick.number}`;
  const verdict = continuationLeaseVerdict(readLease(slug), pick, nowMs, CLAIM_TTL_MS);
  if (verdict.action === "leave") {
    console.log(`::notice::continuation — #${pick.number}: ${verdict.reason}; leaving it alone`);
    return null;
  }
  releaseClaim(slug);
  const ctx = {
    continuation: true,
    payload: { action: "labeled", label: { name: LABELS.ready.name }, issue: pick.issue },
  };
  const result = claims.plan(ctx, nowMs, sha, gateDeps);
  if (!result.claimed) {
    console.log(`::notice::continuation — not claiming #${pick.number}: ${result.reason}`);
    return null;
  }
  const out = process.env.GITHUB_OUTPUT;
  if (out) appendFileSync(out, "lane=plan\n");
  console.log(`::notice::continuing #${pick.number} — ${pick.reason} → ${pick.pickup}`);
  try {
    postContinuationReceipt(pick);
  } catch (err) {
    // The receipt is this lane's memory (the daily cap and criterion 10 both read it), but the
    // build is already claimed and running — so a failed comment is a warning, never a reason to
    // abandon the slice. The cost is one unjudged run, and the next tick sees no receipt to judge.
    console.log(
      `::warning::continuation — the receipt on #${pick.number} did not post: ${String(err?.message).slice(0, 200)}`,
    );
  }
  return { ...result, lane: "plan", continued: true };
}

// ── the impure half ───────────────────────────────────────────────────────────

/**
 * Read the real dependencies: scanners, open issues, open PR heads, on-disk statuses.
 *
 * FAIL CLOSED, LOUDLY. An earlier draft swallowed errors and returned `[]` — which made a failed
 * `gh issue list` indistinguishable from "no open issues", so the title-dedupe silently disarmed
 * and the duplicate class this router exists to kill was re-armed by its own plumbing (the
 * harness-engineering research called this the top gap). A dependency that cannot be read is a
 * hard stop, not an empty list.
 */
// Is this failure a spent budget, rather than a wrong answer? Defined in gh.mjs (#6942) so the
// capsule stall check can share it; re-exported here for the callers and specs that read it here.
export { isRateLimited };

/**
 * The shipped sweep, degrading on an exhausted budget ONLY.
 *
 * `gatherDeps` is fail-closed on purpose: an unreadable dependency must never look like an empty
 * one, which is the class of bug #475 was. But a rate limit is not a wrong answer — it is a
 * TRANSIENT one, and treating it as fatal is disproportionate in a way that showed up on
 * 2026-08-26: `route` threw here, and because the research and feedback jobs both need its
 * outputs, the entire lane went dark for the rest of the hour over one optional sweep. The sweep
 * is a convenience (it closes feedback issues GitHub's own `Closes #` link missed); the tick is
 * not.
 *
 * So: a budget error skips the sweep and says so loudly, and the tick keeps running. EVERY other
 * failure still throws, because those are the ones that could be silently under-reporting. The
 * next push re-reads state from scratch — the whole design is level-based — so a skipped sweep
 * costs nothing beyond a delay.
 */
export function sweepShipped(readIssues, deps) {
  try {
    // LAZY on purpose: the list query is the call most likely to hit the budget, and evaluating
    // it as an argument would throw before this `try` was ever entered.
    return resolveShipped(readIssues(), deps);
  } catch (err) {
    if (!isRateLimited(err)) throw err;
    console.log(
      `::warning::shipped sweep skipped — the GraphQL budget is exhausted (${String(err.message).slice(0, 160)}). The tick continues; the sweep retries on the next push.`,
    );
    return [];
  }
}

/**
 * The push-tick audit's reads, skipped when the token's hourly budget is spent — `sweepShipped`'s
 * rule, applied to the audit (#6942, 2026-11-07).
 *
 * Run 42321492817's `Audit for stalls & conflicts` step died on its first silent-feedback timeline
 * read: `issues/5365/timeline` answered "API rate limit exceeded for installation ID 157155153".
 * That one 403 failed `route`, and the repair lane reopened #6942 as though the spend-breaker bug
 * it tracked had come back. It had not. The audit is level-based: every push re-reads every rule
 * from scratch. So a tick that could read nothing loses one tick, and nothing is wrong in this
 * repo's code. The step goes red only for a failure that could hide a real stall.
 *
 * LAZY, like `sweepShipped`: the thunk does the reading, so a throw lands inside this `try`. Only
 * the READS are guarded. A write that fails in `execute` still turns the run red, on purpose.
 * Returns `null` on a skip, so the caller can tell "skipped" apart from "nothing to do".
 */
export function auditIntentsOrSkip(readIntents, log = console.log) {
  return tickOrSkip("audit", readIntents, log);
}

/**
 * Any push-tick pass's reads, skipped when the token's hourly budget is spent: the rule above,
 * named by `step` so the warning says which pass lost its tick (#6942, 2026-11-24).
 *
 * The audit got this guard in #6998, and the route and the retry-sweep peek did not. Run
 * 45304863363 (push, 01:25Z) then died in `Run Moneypenny` on the router's first read of the open
 * issue list, with the installation's REST budget at 0/5000 until 01:55Z, and #6942 reopened for
 * the 24th time over a quota, not a defect. Both passes are level-based like the audit: the next
 * push re-reads everything, so a skipped tick costs one tick of delay. Only the reads sit inside
 * the thunk; a write that fails in `execute` still turns the run red. `null` means "skipped".
 */
export function tickOrSkip(step, read, log = console.log) {
  try {
    return read();
  } catch (err) {
    if (!isRateLimited(err)) throw err;
    log(
      `::warning::${step} skipped — this token's API budget is spent (${String(err.message).slice(0, 200)}). Nothing was acted on; the next push re-reads everything.`,
    );
    return null;
  }
}

/** THE DEDUPE'S EYES, PAGED (2026-09-18, found by the stall-repair lane on #2967) — and, since
 *  #2968's reconcile, the receipt reconcile's eyes too. One read, both consumers.
 *
 *  `routeSweep` dedupes its receipt issues against `openIssueTitles` — an exact-title match is the
 *  ONLY thing standing between "one receipt per never-assessed event" and a fresh duplicate every
 *  push. That list was a single un-paged `per_page=100` read, and this repo carries 403 open issues
 *  (343 of them `event-research` receipts). So the dedupe could only see the newest 100: every
 *  never-assessed event whose receipt had aged past that window got a SECOND receipt filed, then a
 *  third. Measured on the day this landed: 50 duplicated receipt titles, `jobs-2027-04-02` among
 *  them (#2859 on 09-09, #2967 on 09-15 — both stall-flagged, same event, same body).
 *
 *  Silent by construction, and self-feeding: each duplicate is one more open issue pushing the
 *  window further past the receipts it was supposed to be checking.
 *
 *  Paged on the CORE bucket, per gh.mjs's own header. The loop itself now lives in `ghRestAll`
 *  rather than here (#2968, merged into #3269's fix): the receipt reconcile needs the same list
 *  with `number` attached, and paging it twice would double the router's cheapest-but-not-free
 *  read for no gain. One house pattern for "page a REST list", still — just hoisted to where the
 *  other `gh` plumbing lives, beside `ghRest` itself.
 *
 *  ONE AMENDMENT TO #3269's CALL: the 20-page ceiling is now a hard error, not a silent partial.
 *  Degrading protected against an unbounded read, which is right — but a partial dedupe is the
 *  exact failure this function exists to end, and at 2,000 open issues we want a red run, not a
 *  quieter version of the same bug. The reconcile below drains the queue to a handful, so the
 *  ceiling should never be approached again; if it ever is, that is news.
 *
 *  NOT ALSO FIXED HERE, captured instead: `shippedSweep`'s `gh issue list --limit 100` is capped
 *  the same way. #2968's reconcile makes that moot for `event-research` — receipts now close
 *  against the LEDGER on disk, which is both free and the correct oracle — so the sweep is no
 *  longer run for that label at all. `feedback` keeps it, and keeps the cap: that one is GraphQL,
 *  and its own comment records the day it exhausted the bucket outright (2026-08-26). */
const openIssues = () => ghRestAll("issues?state=open").filter((i) => !i.pull_request);

function gatherDeps(ctx) {
  const json = (label, cmd, args) => {
    let out;
    try {
      // A GitHub 5xx mid-gather used to kill the whole route run (2026-09-05, docs/LESSONS.md);
      // three tries with backoff turn that into a pause, and a 4xx still throws on the first.
      out = withRetry(() => sh(cmd, args));
    } catch (err) {
      throw new Error(`${label} failed: ${String(err.stderr || err.message).trim()}`);
    }
    try {
      return JSON.parse(out || "[]");
    } catch {
      throw new Error(`${label} returned unparseable JSON:\n${out.slice(0, 400)}`);
    }
  };
  const needsScan = ctx.eventName === "push" || ctx.inputs?.command === "scan";
  // Issues whose work has merged but which are still open — the last mile GitHub's own `Closes #`
  // link keeps missing on bot-opened, bot-merged PRs. Joined here (impure) so `routeShipped` stays
  // pure and fixture-drivable. Run per label: `feedback` (2026-08-22) and `event-research`
  // (2026-08-28 — four research-labelled issues, #510/#706/#707/#720, stayed open after their
  // research docs merged because nothing ever swept this label; only `feedback` was wired).
  const shippedSweep = (label) => {
    // Is there any open issue with this label at all? A REST question, on the plentiful core
    // bucket, asked BEFORE the expensive one (2026-08-26). The sweep below rides every push and its
    // list query is GraphQL — 100 issues each with their nested closing-PR references, which the
    // API scores by COST, not by call count. On a busy day that is the single largest draw on a
    // 10,000/hr ceiling, and on 2026-08-26 it exhausted it outright: `route` started dying on "API
    // rate limit already exceeded" before it could dispatch the research or feedback jobs, so the
    // tick driving the whole lane stopped. Most pushes have nothing to sweep, and those now pay
    // nothing.
    const open = needsScan
      ? ghRest(`issues?state=open&labels=${label}&per_page=100`).filter((i) => !i.pull_request)
      : [];
    if (!open.length) return [];
    return sweepShipped(
      () =>
        json(`gh issue list (shipped, ${label})`, "gh", [
          "issue",
          "list",
          "--state",
          "open",
          "--label",
          label,
          "--limit",
          "100",
          "--json",
          // `closedByPullRequestsReferences`, NOT `closedByPullRequests` — the latter is not a
          // field `gh issue list` knows, and asking for it exits 1 with the allow-list, which took
          // every push run of this router down on 2026-08-22 (docs/LESSONS.md).
          // `labels` so `resolveShipped` can leave a `next-slice` issue open (#3818 slice 2).
          "number,title,labels,closedByPullRequestsReferences",
        ]),
      {
        isMerged: prIsMerged,
        // The fallback second look, for an issue the list showed nothing merged for.
        recheckRefs: (n) =>
          json("gh issue view (re-check)", "gh", [
            "issue",
            "view",
            String(n),
            "--json",
            "closedByPullRequestsReferences",
          ]).closedByPullRequestsReferences ?? [],
        warn: (msg) => console.log(`::warning::shipped sweep (${label}) — ${msg}`),
      },
    );
  };
  // REST, not `gh issue list --json title` (2026-08-26): a second GraphQL query, on every push, to
  // read scalars REST hands over on the core bucket. Paged — see `openTitles` above for what the
  // single-page version cost. Read ONCE here and shared, rather than paged a second time for the
  // reconcile's sake.
  const open = needsScan ? openIssues() : [];
  // #7939 slice 2: the decisions page reads the assignment gather (one selector), on a sweep and on
  // his reply there. Fail-open like the assignment read itself, for the reasons recorded below.
  const pageReply = ctx.eventName === "issue_comment" && isDecisionsReply(ctx.payload);
  const assignments = needsScan || pageReply ? gatherAssignmentsSafely() : null;
  const decisions = assignments
    ? gatherSafely("decisions", () => gatherDecisions({ assignments }))
    : null;
  return {
    shippedFeedback: needsScan ? shippedSweep("feedback") : [],
    // `event-research` deliberately does NOT get the reference sweep any more (#2968). Its receipts
    // are now closed by `routeReceipts` against the LEDGER on disk, which is both the correct oracle
    // for this label and free — where this call spent the scarce GraphQL bucket to ask a question
    // that had silently answered "nothing shipped" for 144 finished receipts.
    dueEvents: needsScan
      ? json("event-scan --due", "node", ["scripts/event-scan.mjs", "--due"])
      : [],
    openIssueTitles: open.map((i) => i.title),
    // Plans whose sub-issues are all closed (#4393 slice 5) — read from the open list already paged
    // above, plus a comments page only for a plan that must be held.
    openPlans: needsScan ? gatherPlanCloseDeps(open) : [],
    openEventReceipts: needsScan ? readReceipts(open) : [],
    // The dropped-remainder relay (#3818 slice 4). REST and paged, like the open-issue read above,
    // and only on a sweep — nothing on a label or comment event can close an issue, so no other
    // path has anything to relay.
    closedWithRemainder: needsScan ? gatherRelayDeps() : [],
    // The assignment lane (#3818 slice 5). Sweep-only for the same reason as the relay above: only
    // a push can have changed what Eric holds since the last tick, and `null` (not `{}`) is what
    // makes `routeAssignments` a no-op on every other event and in every pre-slice-5 fixture.
    //
    // FAIL OPEN HERE, unlike every other read in this function — the one deliberate exception. This
    // read is the chattiest on the tick (a comments page per candidate) and so the likeliest to meet
    // a transient 5xx, and a throw out of `gatherDeps` happens BEFORE `runIntents`' per-intent
    // isolation: it would take the receipt closes, the relay and `has_next` down with it. Nothing is
    // lost by skipping a tick, because the next push re-reads the same queue from GitHub — this lane
    // keeps no state of its own. (Contrast `readReceipts`, which refuses outright: there a false
    // empty would CLOSE the whole queue.)
    assignments: needsScan ? assignments : null,
    decisions,
    // Continuation's stop half (#3818 slice 8, criterion 10). Sweep-only and FAIL-OPEN, for both
    // of the reasons the assignment read above records: only a push can have merged the slice that
    // makes a plan continuable, and this read is chatty enough (a comments page and a run lookup
    // per candidate plan) to meet a transient 5xx. A skipped tick costs nothing — the next push
    // re-reads the same state, and the only thing waiting is a stop that was already late.
    continuations: needsScan ? gatherSafely("continuations", gatherContinuationDeps) : null,
    // #7313: the leases whose build is done. Push only (a merge is what frees one) and FAIL-OPEN —
    // a skipped tick costs one tick of delay, and the 2h TTL is still the backstop under it.
    claimReleases: ctx.eventName === "push" ? gatherClaimReleases(ctx.payload, open) : null,
  };
}

/** `gatherDeps`' early releases (#7313): the push's merged feedback PRs, then a bounded sweep of
 *  expired leases on closed issues. Each half fails open on its own, so a refs read that fails
 *  never costs the merge release this tick exists for. */
function gatherClaimReleases(payload, open) {
  // Read once, shared by the merge catch-up (#8430) and the expired sweep. Not `ghRestAll`:
  // matching-refs answers with the whole list and no paging. A failed read skips both, never the
  // payload's own merge release.
  const refs = gatherSafely("claim refs", () => ghRest("git/matching-refs/tags/claim/"));
  const merged = gatherSafely("merge release", () =>
    gatherMergeReleases(payload, {
      readPr: (n) => ghRest(`pulls/${n}`),
      readLease,
      readIssueLabels: (n) => labelNames(ghRest(`issues/${n}`).labels),
      // #8430: a merge whose own push run was replaced while pending is released here. One page,
      // the same read continuation.mjs makes; lease reads only for held leases it names.
      catchUp: refs
        ? {
            refs,
            openIssues: open.map((i) => ({ number: i.number, labels: labelNames(i.labels) })),
            readRecentClosedPrs: () =>
              ghRest("pulls?state=closed&sort=updated&direction=desc&per_page=100") ?? [],
          }
        : null,
      log: console.log,
    }),
  );
  if (!refs) return merged ?? [];
  const expired = gatherSafely("expired-claim sweep", () =>
    gatherExpiredClaims({
      readRefs: () => refs,
      openNumbers: new Set(open.map((i) => i.number)),
      readLease,
      nowMs: Date.now(),
      ttlMs: CLAIM_TTL_MS,
      cap: EXPIRED_SWEEP_CAP,
    }),
  );
  return [...(merged ?? []), ...(expired ?? [])];
}

/** `gatherAssignmentDeps` with the fail-open wrapper `gatherDeps` explains above. */
function gatherAssignmentsSafely() {
  return gatherSafely("assignments", gatherAssignmentDeps);
}

/** The fail-open gather `gatherDeps` explains: a read that throws warns and reads as "not this
 *  tick" (`null`), never as an empty queue — the one shape that could make a lane act wrongly. */
function gatherSafely(lane, read) {
  try {
    return read();
  } catch (err) {
    console.log(
      `::warning::${lane} — skipping this tick, the read failed: ${String(err).slice(0, 200)}`,
    );
    return null;
  }
}

/**
 * Join each open `[event-research]` receipt to the one fact that decides its fate: does its ledger
 * exist on disk? Impure (it reads the checkout), so `routeReceipts` stays pure over plain data.
 *
 * FAIL CLOSED ON A MISSING LEDGER DIRECTORY. `existsSync` on a file under a directory that is not
 * there returns false for every id, which would read as "none of these were ever researched" and
 * close nothing — harmless — but the inverse assumption is one edit away from closing the entire
 * queue on a checkout that never had `docs/`. Refusing outright is the same doctrine as
 * `event-scan.mjs`'s "an unreadable input is an error, never an empty result".
 */
function readReceipts(openIssues) {
  const dir = "docs/research/events";
  if (!existsSync(dir))
    throw new Error(
      `moneypenny: ${dir} is missing from this checkout — refusing to judge receipts against a ` +
        "ledger directory that is not there.",
    );
  const receipts = [];
  for (const i of openIssues) {
    const id = String(i.title ?? "").match(RECEIPT_TITLE_RE)?.[1];
    if (!id) continue;
    receipts.push({
      number: i.number,
      title: i.title,
      hasLedger: existsSync(`${dir}/${id}.md`),
    });
  }
  return receipts;
}

function execute(intents) {
  // The vocabulary first: a session that cannot apply `needs-info` has no way to say "I asked the
  // member", which is the outcome this lane most needs to be able to reach.
  try {
    ensureVocabulary();
  } catch (err) {
    console.log(`::warning::could not upsert labels: ${String(err.message).slice(0, 200)}`);
  }
  // One dispatch for every stall this run flagged, fired after the per-issue comments and labels
  // have landed (#3280) — the sessions are the expensive part, and same-run siblings share a cause.
  const stallRepairs = [];
  const { receipt, failed } = runIntents(intents, (i) => executeOne(i, stallRepairs));
  const dispatched = dispatchEventStallRepair(stallRepairs);
  if (dispatched) receipt.push(dispatched);
  // A write we could not make IS a real fault — isolating the blast radius must not turn a failed
  // run green. The receipt now says which intent failed and why, instead of the run just stopping.
  if (failed) process.exitCode = 1;
  // The durable per-run receipt (research gap #2: the scan path left no trace beyond the run log).
  // $GITHUB_STEP_SUMMARY renders on the run's summary page; locally it just skips.
  if (process.env.GITHUB_STEP_SUMMARY && receipt.length) {
    writeFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## Moneypenny receipt\n\n${receipt.map((r) => `- ${r}`).join("\n")}\n`,
      { flag: "a" },
    );
  }
  if (receipt.length === 0) console.log("· nothing to do");
}

/** How the receipt names an intent that failed: its kind plus whatever identifies the target. */
export function intentLabel(i) {
  const target = i.issueNumber
    ? ` #${i.issueNumber}`
    : i.prNumber
      ? ` #${i.prNumber}`
      : i.title
        ? ` \`${i.title}\``
        : i.slug
          ? ` \`claim/${i.slug}\``
          : "";
  return `${i.kind ?? "unknown"}${target}`;
}

/**
 * Run every intent, each in its own blast radius.
 *
 * WHY THIS IS NOT A BARE `for` LOOP ANY MORE (2026-08-26). It was one, and on 2026-08-24 a single
 * un-permitted `gh issue comment` threw out of `executeOne` and unwound the whole process: every
 * later intent skipped, and — worse — the `$GITHUB_STEP_SUMMARY` receipt never written, so the run
 * that failed left no record of WHICH intent failed or what it had already done. One 403 took the
 * router's own accounting offline across seven consecutive pushes, and the log was the only
 * evidence anything had happened at all.
 *
 * So: one intent's failure costs exactly that intent. It lands in the receipt by name, emits an
 * `::error::` annotation, and the run still fails — a write we could not make is a fault, and a
 * green run would be a lie about work that did not happen. Isolation shrinks the blast radius; it
 * never launders the result.
 *
 * Pure given the injected `run`, so a spec drives it with a throwing fake and no network.
 *
 * @returns {{ receipt: string[], failed: number }}
 */
export function runIntents(intents, run, onError = (msg) => console.error(`::error::${msg}`)) {
  const receipt = [];
  let failed = 0;
  for (const i of intents) {
    try {
      receipt.push(run(i));
    } catch (err) {
      failed += 1;
      // execFileSync puts the useful half on stderr; first line only, so the receipt stays scannable.
      const reason =
        String(err?.stderr || err?.message || err)
          .trim()
          .split("\n")[0]
          .slice(0, 300) || "no reason given";
      onError(`${intentLabel(i)} failed — ${reason}`);
      receipt.push(`❌ ${intentLabel(i)} failed — ${reason}`);
    }
  }
  return { receipt, failed };
}

/**
 * The shared body of every `flag-*` audit intent: comment, then apply the `stall-flagged` label
 * as the memory that stops the next push re-flagging the same issue. Split out so the three flag
 * kinds in `executeOne` (stall, silent-feedback, plan-stall) stay one line each rather than three
 * copies of this, which is what pushed the function's cognitive complexity over budget (#897).
 */
function commentAndFlagStall(i) {
  if (!i.issueNumber) return;
  sh("gh", ["issue", "comment", String(i.issueNumber), "--body", i.body]);
  ensureLabel(LABELS.stall);
  sh("gh", ["issue", "edit", String(i.issueNumber), "--add-label", LABELS.stall.name]);
}

/**
 * The PR-side twin of `commentAndFlagStall` (#909) — a PR is a different object than an issue as
 * far as `gh` is concerned (`gh issue comment`/`gh issue edit` 404 on a PR number), so this uses
 * `gh pr comment`/`gh pr edit` rather than sharing the helper above. Also dispatches the
 * moneypenny-repair.yml lane's `workflow_dispatch` conflict-repair entry point (its own
 * `conflict-repair.md` envelope judges whether the conflict is actually safe to auto-resolve).
 *
 * `conflict-flagged` is applied here regardless of whether the dispatch call itself succeeds, so a
 * transient `gh workflow run` failure never turns into a comment storm — but (#1403) it is no
 * longer a lifetime memory: `audit()`'s dedupe key is (PR, head sha), read back from the
 * `<!-- moneypenny:conflict … -->` marker `i.body` already carries, so a PR repaired once and then
 * re-dirtied by `main` moving under it gets re-dispatched instead of sitting stuck forever.
 */
function commentAndFlagConflict(i) {
  if (!i.prNumber) return;
  sh("gh", ["pr", "comment", String(i.prNumber), "--body", i.body]);
  ensureLabel(LABELS.conflictFlagged);
  sh("gh", ["pr", "edit", String(i.prNumber), "--add-label", LABELS.conflictFlagged.name]);
  try {
    sh("gh", [
      "workflow",
      "run",
      "moneypenny-repair.yml",
      "--ref",
      "main",
      "-f",
      `pr_number=${i.prNumber}`,
    ]);
  } catch (err) {
    console.log(
      `::warning::could not dispatch conflict repair for #${i.prNumber}: ${String(err.message).slice(0, 200)}`,
    );
  }
}

/**
 * #1403's ceiling: once a conflicted PR has been re-dispatched `CONFLICT_REPAIR_CAP` times and is
 * STILL conflicting, this stops dispatching repair sessions and hands it to Eric instead — the
 * carve-out that keeps the sha-based re-dispatch above from looping Opus sessions forever on a PR
 * that genuinely cannot merge cleanly. No repair dispatch here, deliberately.
 */
function commentAndFlagConflictCap(i) {
  if (!i.prNumber) return;
  sh("gh", ["pr", "comment", String(i.prNumber), "--body", i.body]);
  ensureLabel(LABELS.needsEric);
  sh("gh", ["pr", "edit", String(i.prNumber), "--add-label", LABELS.needsEric.name]);
}

/**
 * #3960 — take a stale `in-progress` label off, then say so once. Label FIRST and strict (unlike the
 * claim paths' best-effort `setInProgress`): the label's absence is the audit's only memory, so a
 * removal that failed must fail the intent and leave no comment behind — otherwise every push would
 * post the same comment again. A comment lost after a good removal costs one line, never a storm.
 */
function clearStaleInProgress(i) {
  if (!i.issueNumber) return;
  if (i.inProgress !== false) {
    sh("gh", ["issue", "edit", String(i.issueNumber), "--remove-label", LABELS.inProgress.name]);
  }
  // #8314 — a dead session's `session-held` goes too. Strict when it is the only label being
  // cleared, for the same reason the removal above is strict: no removal, no comment.
  const freed = setSessionHeld(i.issueNumber, false);
  if (!freed && i.inProgress === false)
    throw new Error(`could not clear session-held on #${i.issueNumber}`);
  sh("gh", ["issue", "comment", String(i.issueNumber), "--body", i.body]);
}

/**
 * The decision half of the event-research repair dispatch: every `flag-stall` in ONE audit run
 * becomes ONE `gh workflow run` carrying the whole list, not one run per issue.
 *
 * WHY BATCHED (#3280). It used to fire per issue, and the measurement says that is exactly the
 * wrong key: all 62 stall dispatches in the lane's history arrived in three bursts, each burst from
 * a single push-driven audit run (35 on 2026-09-11, 23 on 2026-09-13, 4 on 2026-09-18) with zero
 * cross-run duplicates. Receipts filed together cross `staleAfterDays` together, so same-run
 * siblings share a root cause with a very high prior — on 09-18 three Opus sessions diagnosed the
 * identical bug in parallel and produced two near-identical PRs plus one wasted session (#3269,
 * #3270, #3275), which then conflicted and drew two more repair runs. The bigger the bug, the more
 * duplicate sessions: backwards. The audit run is the cheapest class proxy that exists *before* a
 * session has diagnosed anything (`repair.mjs`'s `signature()` cannot help — a CI failure arrives
 * with its class, a stalled receipt arrives with nothing but an event id).
 *
 * It degrades to the old behaviour by construction: one intent ⇒ one number ⇒ one dispatch.
 * `issue_number` is already `type: string` on moneypenny-repair.yml, so the list is a value change,
 * not a schema change.
 *
 * Pure — the `gh` call lives in `dispatchEventStallRepair`, so a spec drives this with no network.
 *
 * @returns {{ args: string[], label: string } | null} the `gh` argv plus how a human reads the
 *   batch, or null when there is nothing to dispatch.
 */
export function stallRepairDispatch(issueNumbers) {
  const numbers = [...new Set((issueNumbers ?? []).filter(Boolean).map(Number))];
  if (numbers.length === 0) return null;
  return {
    args: [
      "workflow",
      "run",
      "moneypenny-repair.yml",
      "--ref",
      "main",
      "-f",
      `issue_number=${numbers.join(",")}`,
    ],
    label: numbers.map((n) => `#${n}`).join(", "),
  };
}

/**
 * The doing half. `flag-stall` (unlike `flag-silent-feedback`/`flag-plan-stall`, which need a
 * human's or Eric's judgment, not a code fix) is exclusively about `[event-research]` receipt
 * issues (gatherAuditDeps only builds `unclaimedIssues` from that title pattern) — a stalled one
 * usually means the same matrix-leg session has been failing silently, push after push, since only
 * a merged PR ever touches the issue.
 *
 * Dispatched once, after every comment/label in the run has landed, same "never turn a transient
 * `gh` failure into a comment storm" doctrine as the conflict twin — and the warning names the
 * whole list, because a batched failure loses N pings instead of one.
 *
 * @returns {string | null} a receipt line naming the batch, so the run summary stays honest about
 *   there being one session rather than one per issue.
 */
function dispatchEventStallRepair(issueNumbers) {
  const plan = stallRepairDispatch(issueNumbers);
  if (!plan) return null;
  try {
    sh("gh", plan.args);
    return `🔧 stall repair dispatched once for ${plan.label} — one session, one diagnosis`;
  } catch (err) {
    console.log(
      `::warning::could not dispatch stall repair for ${plan.label}: ${String(err.message).slice(0, 200)}`,
    );
    return `❌ stall repair dispatch failed for ${plan.label} — ${String(err.message).slice(0, 200)}`;
  }
}

/**
 * The push sweep's own three intents — the two closes and the dropped-remainder relay. Split out of
 * `executeOne` when the relay landed (#3818 slice 4): that function was already one point under the
 * cognitive-complexity ceiling, and a lane adding a branch to the shared dispatcher should pay for
 * its own room rather than ratchet the budget up. Groups cleanly because all three are the *level*
 * sweep's writes (a merged PR, a ledger on disk, a remainder with nowhere to live), where everything
 * left in `executeOne` reacts to a single event.
 *
 * @returns the receipt line, or `undefined` when this is not one of the sweep's intents.
 */
function executeSweepIntent(i) {
  if (i.kind === "close-shipped") {
    sh("gh", ["issue", "comment", String(i.issueNumber), "--body", i.body]);
    sh("gh", ["issue", "close", String(i.issueNumber), "--reason", "completed"]);
    console.log(`::notice::closed #${i.issueNumber} — shipped in #${i.pr}`);
    return `🚀 closed #${i.issueNumber} — \`${i.title}\` shipped in #${i.pr}`;
  }
  if (i.kind === "close-receipt") {
    // ONE call, not comment-then-close: this drains a backlog, and halving the mutating calls per
    // issue is what keeps a 20-per-tick batch clear of GitHub's secondary rate limits.
    sh("gh", [
      "issue",
      "close",
      String(i.issueNumber),
      "--reason",
      i.closeReason,
      "--comment",
      i.body,
    ]);
    console.log(`::notice::closed #${i.issueNumber} — ${i.why}`);
    return `${i.why === "researched" ? "📄" : "🌙"} closed #${i.issueNumber} — \`${i.title}\` ${i.why}`;
  }
  if (i.kind === "close-plan" || i.kind === "hold-plan-close") {
    // The writes live in plan-close.mjs, like the relay's, so that file never imports this router.
    const line = executePlanClose(i);
    console.log(`::notice::${line}`);
    return line;
  }
  if (ASK_KINDS.has(i.kind)) {
    // The two writes live in assignments.mjs so its own `--apply` CLI reuses them without importing
    // this router — the same cycle-avoidance as the relay below.
    const line = askOnce(i, { lease: ASK_LEASE });
    console.log(`::notice::${line}`);
    return line;
  }
  if (i.kind.startsWith("decisions-")) {
    // The writes live in decisions-run.mjs so its own `--apply` CLI reuses them (#7939 slice 2).
    const line = executeDecisions(i, { lease: ASK_LEASE });
    console.log(`::notice::${line}`);
    return line;
  }
  if (i.kind === "stop-continuation") {
    // The label write and the assignment live in continuation.mjs so its own CLI can reuse them
    // without importing this router — the same cycle-avoidance as the relay and the assignments.
    const line = executeStopContinuation(i, { lease: ASK_LEASE });
    console.log(`::warning::${line}`);
    return line;
  }
  if (RELAY_KINDS.has(i.kind)) {
    // The writes (file the relay or not, receipt the source, clear the remainder label) live in
    // relay.mjs so its own CLI can reuse them without importing this router. Under the issue's lease,
    // like an ask: two sweeps planning one relay filed it twice (#9020).
    const line = executeRelay(i, { lease: ASK_LEASE });
    console.log(`::notice::${line}`);
    return line;
  }
  return undefined;
}

/** The intents `askOnce` carries out under the issue's ask lease (assignments.mjs). */
const ASK_KINDS = new Set(["assign-eric", "unassign-eric", "readback-eric", "silence-eric"]);

/**
 * The intents that are one call and a receipt line, as a table rather than as more branches in
 * `executeOne` — which sat at cognitive complexity 22 against a ceiling of 20 when #5056 slice 2
 * needed one more kind (`wake-next`). Moving the four one-liners here takes it back under.
 */
const ONE_CALL_INTENTS = {
  "update-stuck-branch": (i) => updateStuckBranch(i),
  "nudge-headless": (i) => nudgeHeadless(i),
  noop: (i) => {
    console.log(`· nothing to do (${i.reason})`);
    return `noop — ${i.reason}`;
  },
  error: (i) => {
    console.error(`::error::${i.reason}`);
    process.exitCode = 1;
    return `❌ refused — ${i.reason}`;
  },
  comment: (i) => {
    sh("gh", ["issue", "comment", String(i.issueNumber), "--body", i.body]);
    console.log(`· commented on #${i.issueNumber}`);
    return `commented on #${i.issueNumber}`;
  },
  "close-red-lane-pr": (i) => closeRedLanePr(i),
  // #5689 — the research-PR sweep: the writes live in research-pr-sweep.mjs beside the decision.
  "close-superseded-research": (i) => closeSupersededResearch(i),
  "flag-red-research": (i) => flagRedResearch(i),
  "report-research-sweep": (i) => reportResearchSweep(i),
  // #7341 — the discovery-PR sweep: the writes live in discovery-pr-sweep.mjs beside the decision.
  "close-stale-discovery": (i) => closeStaleDiscovery(i),
  "flag-stale-discovery": (i) => flagStaleDiscovery(i),
  "edit-issue-body": (i) => {
    sh("gh", ["issue", "edit", String(i.issueNumber), "--body", i.body]);
    console.log(`· refreshed the body of #${i.issueNumber}`);
    return `🔁 refreshed #${i.issueNumber} — \`${i.title}\``;
  },
  "draft-lesson": (i) => draftLesson(i),
  "wake-next": (i) => wakeAfter(i.issueNumber),
  "route-dial": (i) => executeDialTap(i),
  "tidy-ended-dial": (i) => executeDialTidy(i),
  // #5727 — the CI repair capsules' two stall checks, which live beside audit.mjs.
  "flag-capsule-orphan": (i) => flagCapsuleOrphan(i),
  "close-proven-capsule": (i) => closeProvenCapsule(i),
  // #6470 — the clock's watcher: the writes live in clock-watch.mjs beside the decision.
  "open-clock-issue": (i) => openClockIssue(i),
  "close-clock-issue": (i) => closeClockIssue(i),
  // #7313 — `releaseClaim` alone, not `releaseBuild`: a merge release found `in-progress` already
  // off, and an expired lease's issue is closed, so neither has a label left to take off.
  "release-claim-early": (i) => {
    const freed = releaseClaim(i.slug);
    console.log(
      `::notice::claim/${i.slug} ${freed ? "released" : "was already gone"} — ${i.reason}`,
    );
    return freed
      ? `🔓 released \`claim/${i.slug}\` — ${i.reason}`
      : `· \`claim/${i.slug}\` was already gone — ${i.reason}`;
  },
};

/**
 * #5056 slice 2 — a freed build slot: peek the retry sweep (the same reads and pick as the push
 * pass), and dispatch the scan when it names work. `peek(n)` leaves #n out of the ready list, for
 * `wakeNext`'s look past a pick its own lease still holds; `isHeld` is the lease peek either lane
 * would take (`isClaimed`, read-only). Every read is injectable, for night-chain.spec.ts.
 */
export function wakeAfter(
  freed,
  { peekDeps = {}, claimed = (slug) => isClaimed(slug).claimed, dispatch } = {},
) {
  const readReady = peekDeps.readReady ?? (() => readOpenIssues(LABELS.ready.name));
  return wakeNext({
    freed,
    peek: (skip) =>
      peekNext({ ...peekDeps, readReady: () => readReady().filter((x) => x.number !== skip) }),
    isHeld: (n) => claimed(`plan-${n}`) || claimed(`feedback-${n}`),
    ...(dispatch ? { dispatch } : {}),
  }).line;
}

/**
 * @param i the intent to carry out.
 * @param stallRepairs collector for `flag-stall` issue numbers — the dispatch is fired once per
 *   run by `execute()`, not once per intent (#3280). Pushed only after the comment/label landed,
 *   so an issue whose memory could not be written is not dispatched either, exactly as before.
 */
/** One lease per issue across an ask, an unassign and a stop. `withAskLease` says why it exists. */
const ASK_LEASE = {
  claim: (slug) => claimHandoff(slug, process.env.GITHUB_SHA ?? "", Date.now(), ASK_LEASE_MS),
  release: releaseClaim,
};

export function executeOne(i, stallRepairs = []) {
  if (Object.hasOwn(ONE_CALL_INTENTS, i.kind)) return ONE_CALL_INTENTS[i.kind](i);
  if (i.kind === "open-issue") {
    ensureLabel(i.label);
    const url = sh("gh", [
      "issue",
      "create",
      "--title",
      i.title,
      "--body",
      i.body,
      "--label",
      i.label.name,
    ]);
    console.log(`▶ queued ${url}`);
    return `opened issue \`${i.title}\` → ${url}`;
  }
  if (i.kind === "release-claim") {
    const freed = releaseBuild(i.slug);
    console.log(
      `::notice::claim/${i.slug} ${freed ? "released" : "was not held"} (by @${i.actor})`,
    );
    return freed
      ? `🔓 released \`claim/${i.slug}\` — the next scan can pick it up (@${i.actor})`
      : `· no \`claim/${i.slug}\` to release — nothing was holding it`;
  }
  if (i.kind === "flag-stall") {
    commentAndFlagStall(i);
    if (i.issueNumber) stallRepairs.push(i.issueNumber);
    console.log(`::warning::stall — ${i.title} quiet ${i.quietDays}d`);
    return `⏱ stall flagged — \`${i.title}\` quiet ${i.quietDays}d${i.issueNumber ? ` (commented on #${i.issueNumber}, repair batched)` : ""}`;
  }
  const swept = executeSweepIntent(i);
  if (swept !== undefined) return swept;
  if (i.kind === "flag-silent-feedback") {
    commentAndFlagStall(i);
    console.log(
      `::warning::silent feedback — #${i.issueNumber} no answer after ${i.hoursWaiting}h waiting`,
    );
    return `🔇 silent feedback — \`${i.title}\` no answer after ${i.hoursWaiting}h waiting (commented on #${i.issueNumber})`;
  }
  if (i.kind === "clear-stall") {
    // #6042 — the answer already spoke, so no comment; the label's absence is the new state.
    sh("gh", ["issue", "edit", String(i.issueNumber), "--remove-label", LABELS.stall.name]);
    return `🧹 cleared \`${LABELS.stall.name}\` — \`${i.title}\` has its answer (#${i.issueNumber})`;
  }
  if (i.kind === "flag-plan-stall") {
    commentAndFlagStall(i);
    console.log(
      `::warning::plan stall — #${i.issueNumber} ready ${i.hoursSinceReady}h ago, never claimed`,
    );
    return `⏳ plan stall — \`${i.title}\` ready ${i.hoursSinceReady}h ago, never claimed (commented on #${i.issueNumber})`;
  }
  if (i.kind === "flag-conflict") {
    commentAndFlagConflict(i);
    console.log(`::warning::merge conflict — #${i.prNumber} \`${i.title}\` (attempt ${i.attempt})`);
    return `⚠️ conflict flagged — \`${i.title}\` (commented on #${i.prNumber}, attempt ${i.attempt})`;
  }
  if (i.kind === "clear-in-progress") {
    clearStaleInProgress(i);
    console.log(`::notice::cleared in-progress on #${i.issueNumber} — quiet ${i.hoursQuiet}h`);
    return `🧹 cleared \`in-progress\` — \`${i.title}\` quiet ${i.hoursQuiet}h (#${i.issueNumber})`;
  }
  if (i.kind === "retitle-work-mode") {
    // #3960 criterion 4 — the dashboard catches up with the dial. One write, no comment: the title
    // IS the display, and a comment per expiry would be noise on the one issue a human watches.
    sh("gh", ["issue", "edit", String(i.issueNumber), "--title", i.newTitle]);
    console.log(`::notice::work-mode title → ${i.newTitle} (${i.reason})`);
    return `🪧 retitled #${i.issueNumber} — \`${i.title}\` → \`${i.newTitle}\``;
  }
  if (i.kind === "rearm-stranded") return rearmStranded(i);
  if (i.kind === "flag-conflict-cap") {
    commentAndFlagConflictCap(i);
    console.log(`::warning::conflict repair cap reached — #${i.prNumber} \`${i.title}\``);
    return `🛑 conflict repair cap reached — \`${i.title}\` escalated to needs-eric (#${i.prNumber})`;
  }
  return `❓ unknown intent kind ${i.kind}`;
}

/**
 * `--guard-feedback-outcome <n>`'s two acts, kept out of `runCliFlag`'s own complexity count for the
 * reason that function's header gives.
 *
 * `RESUME_SINCE` (#3959 slice 1) is the reply timestamp a resumed run started from — read from the
 * environment rather than argv so the workflow never has to build a conditional command line, and
 * so a payload-supplied string is never interpolated into a `run:` block.
 *
 * Then the lease: a build that ended on `needs-info` is WAITING, not running, so its lease goes back
 * — see `guardFeedbackOutcome`'s own note for the two restart paths that unblocks. Since #7313 so does
 * a build that left no open PR on `feedback/<n>` (none opened, or one that already merged): nothing
 * is left to wait for, and holding the lease only idles a `next-slice` remainder for the TTL
 * (`buildEndVerdict`, claim-release.mjs). An open PR keeps it; the push tick of its merge releases it.
 * `releaseClaim`, not `releaseBuild`: the latter also strips `in-progress`, which the session itself
 * already removed at its ending, and this step holds GITHUB_TOKEN, whose label writes start no
 * workflow run.
 */
function guardThenRelease(issueNumber) {
  const runUrl =
    process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : undefined;
  const guarded = guardFeedbackOutcome(issueNumber, runUrl, process.env.RESUME_SINCE || undefined);
  const n = Number(issueNumber);
  const slug = `feedback-${n}`;
  const verdict = guarded.waitingOnMember
    ? buildEndVerdict({ waitingOnMember: true })
    : buildEndVerdict({
        lanePrs: lanePrsOf(n),
        leaseTakenMs: readLease(slug)?.takenMs ?? Number.NaN,
        stillPullable: stillPullable(n),
      });
  if (!verdict.release) {
    console.log(`::notice::keeping ${slug} — ${verdict.reason}`);
    return guarded;
  }
  console.log(
    releaseClaim(slug)
      ? `::notice::released ${slug} — ${verdict.reason}`
      : `::notice::no lease held for ${slug} — nothing to release`,
  );
  return guarded;
}

/** The PRs on the feedback lane's own branch for #n, newest first, or null when the read fails — a
 *  null keeps the lease (`buildEndVerdict`), because an unread PR must never read as "no PR". */
function lanePrsOf(n) {
  try {
    const owner = (process.env.GITHUB_REPOSITORY ?? "ejclark/skynet-capital").split("/")[0];
    const prs = ghRest(`pulls?state=all&head=${owner}:feedback/${n}&per_page=10`);
    if (!Array.isArray(prs)) return null;
    return prs.map((p) => ({ state: p.state, createdMs: Date.parse(p.created_at) }));
  } catch (err) {
    console.log(`::warning::feedback #${n} — lane PR read failed: ${String(err).slice(0, 200)}`);
    return null;
  }
}

/** Could the lane pull #n again, setting aside the `in-progress` this build may still carry (its
 *  `--end-build` step runs after this one)? A failed read answers yes, which keeps the lease. */
function stillPullable(n) {
  try {
    const issue = ghRest(`issues/${n}`);
    const labels = labelNames(issue.labels).filter((l) => l !== LABELS.inProgress.name);
    return notPullable({ ...issue, labels }) === null;
  } catch {
    return true;
  }
}

// The narrow, single-purpose CLI flags — each one does its own thing and exits, never reaching
// `route()`. Split out of `main` (2026-08-29, #823's `--claim-plan` pushed it over the cognitive
// complexity budget) purely to keep that dispatch table's branches out of `main`'s own count; no
// behavior change. @returns true if a flag was handled (the caller should return without routing).
function runCliFlag(argv, ctx) {
  // The tier heuristic, runnable on its own: `… --model-tier < body.md`. Exists so the decision
  // that once broke the lane has a spec that runs it exactly as production does.
  if (argv.includes("--model-tier")) {
    const { model, reason } = modelTier(readFileSync(0, "utf8"));
    console.log(`model=${model}`);
    console.log(`reason=${reason}`);
    return true;
  }

  // `--release <slug>`: hand the lease back. Exists so a job that failed can free the issue in its
  // own `if: failure()` step, rather than leaving it claimed-and-silent for the full TTL — the
  // shape that made the 2026-08-22 feedback failures look like builds in progress (docs/LESSONS.md).
  const relIdx = argv.indexOf("--release");
  if (relIdx >= 0 && argv[relIdx + 1]) {
    const slug = slugify(argv[relIdx + 1]);
    console.log(
      releaseBuild(slug)
        ? `::notice::released the lease for ${slug}`
        : `::notice::no lease held for ${slug} — nothing to release`,
    );
    return true;
  }

  // `--end-build <slug>` (#5056 slice 2): a build's job ended — take `in-progress` off its issue,
  // leave the lease. The removal's own `unlabeled` event wakes the queue (`routeWake`).
  const endIdx = argv.indexOf("--end-build");
  if (endIdx >= 0 && argv[endIdx + 1]) {
    endBuild(slugify(argv[endIdx + 1]));
    return true;
  }

  // `--check-claim <slug>` (e.g. `feedback-1234`, `plan-1234`): read-only, never claims or writes.
  // For a caller (e.g. `/work-issues`) that wants to skip an issue Moneypenny already holds, before
  // any PR exists to signal it — see `isClaimed`'s own doc comment for why this exists.
  const checkIdx = argv.indexOf("--check-claim");
  if (checkIdx >= 0 && argv[checkIdx + 1]) {
    const slug = slugify(argv[checkIdx + 1]);
    console.log(JSON.stringify(isClaimed(slug)));
    return true;
  }

  // `--hold <slug>` (#6065): a live session takes the lease the lane would, marked as a session's, so
  // continuation leaves it alone past the session's own merges. The session ends it with `--release`.
  const holdIdx = argv.indexOf("--hold");
  if (holdIdx >= 0 && argv[holdIdx + 1]) {
    console.log(JSON.stringify(holdForSession(slugify(argv[holdIdx + 1]))));
    return true;
  }

  // `--triage-feedback`: a freshly-`feedback`-labelled issue, not yet claimed — decide self-ready
  // or Backlog. Never touches the claim lease; that only starts once `ready` actually lands.
  if (argv.includes("--triage-feedback")) {
    triageFeedback(ctx);
    return true;
  }

  // `--check-callout` (#3913 slice 2b): `needs-eric` just landed on an issue — say so once if the
  // body never states what the decision is. Read-only but for that one comment; never relabels.
  if (argv.includes("--check-callout")) {
    checkCallout(ctx);
    return true;
  }

  // The two claim-lease lanes: `feedback` (now the `ready` label event, post-triage) and `plan`
  // (#823's ready-comment event). Both delegate to their own specced claim function; this table
  // is just dispatch.
  // `--claim-next` is the #3960 retry sweep: the top-ranked admissible `ready` issue, either lane;
  // `--peek-next` is its dry run for the push pass (claims nothing — see `peekNext`).
  const claimers = {
    "--claim-feedback": claimFeedback,
    // #3959 slice 1: the feedback lane's second door — an authorized reply on a `needs-info` issue.
    "--claim-feedback-reply": claimFeedbackReply,
    "--claim-plan": claimPlan,
    // Its read phase skips on a spent budget inside `claimNext` (#8215); the claim write still throws.
    "--claim-next": () => claimNext(),
    // Read-only, so a spent budget skips it (#6942): no `has_next`, no re-dispatch, and the next
    // push peeks again.
    "--peek-next": () => tickOrSkip("retry sweep peek", () => peekNext()),
  };
  for (const [flag, claim] of Object.entries(claimers)) {
    if (argv.includes(flag)) {
      claim(ctx);
      return true;
    }
  }

  // `--guard-feedback-outcome <issue-number>` (#1028): the mechanical fallback the workflow calls
  // right after `claude-code-action` completes on the feedback lane. A session's own contract
  // (feedback-build.md) is a prompt's promise, not a guarantee — this is the check that catches it
  // when the promise is broken and the run left nothing visible behind.
  const guardIdx = argv.indexOf("--guard-feedback-outcome");
  if (guardIdx >= 0 && argv[guardIdx + 1]) {
    guardThenRelease(argv[guardIdx + 1]);
    return true;
  }

  return false;
}

// ── entry point ───────────────────────────────────────────────────────────────
function main(argv) {
  const dry = argv.includes("--dry-run");
  const evIdx = argv.indexOf("--event");
  const eventFile = evIdx >= 0 ? argv[evIdx + 1] : process.env.GITHUB_EVENT_PATH;

  const raw = eventFile && existsSync(eventFile) ? JSON.parse(readFileSync(eventFile, "utf8")) : {};
  // A fixture may carry its own `deps`, so every routing branch is testable without a network.
  const fixtureDeps = raw.deps;
  const payload = raw.event ?? raw;

  const ctx = {
    eventName: raw.eventName ?? process.env.GITHUB_EVENT_NAME ?? "push",
    action: payload.action,
    payload,
    inputs: payload.inputs ?? raw.inputs ?? {},
    repo: process.env.GITHUB_REPOSITORY ?? "",
    actor: raw.actor ?? process.env.GITHUB_ACTOR ?? "unknown",
  };

  if (runCliFlag(argv, ctx)) return;

  const auditMode = argv.includes("--audit") || ctx.inputs?.command === "audit";
  // A dry run writes nothing, so it takes no lease; the update pass then stops at the list.
  const hourly = dry ? {} : { takeHourlyLease: takeUpdateBranchLease };
  // The router's dependencies are read only on the router's path (#6942). The audit never reads
  // them, yet `gatherDeps` used to run first on every call, so each push paid the router's whole
  // REST read twice: once in the `route` step and once more, thrown away, in the audit step.
  // With the budget spent, that unused read was also the first call to throw, ahead of the guard.
  const intents = auditMode
    ? auditIntentsOrSkip(() => [
        ...audit(fixtureDeps ?? gatherAuditDeps(Date.now(), hourly)),
        ...capsuleAudit(fixtureDeps),
      ])
    : tickOrSkip("route", () => route(ctx, fixtureDeps ?? (dry ? {} : gatherDeps(ctx))));
  if (intents === null) return;

  if (dry) {
    console.log(JSON.stringify(intents, null, 2));
    return;
  }
  execute(intents);
  if (auditMode && !fixtureDeps) postLoopChecks();
}

/**
 * True at most once an hour across runners. It is the claim lease with a one-hour life, and it lives
 * here because this file owns the lease: the audit tick runs on every push, and the branch-update
 * pass must not read every armed PR's suites that often. Nothing releases it, so it simply ages out.
 */
function takeUpdateBranchLease(nowMs) {
  return claimHandoff("update-branch-scan", process.env.GITHUB_SHA ?? "", nowMs, 36e5).claimed;
}

/** The learning-loop registry's due checks, posted on the push tick (scripts/loop-check.mjs). Never
 *  fails the audit: a check that cannot post is reported and retried on the next push. */
function postLoopChecks() {
  try {
    const n = loopCheck({ post: true });
    if (n > 0) console.log(`::notice::loop-check — posted ${n} due learning-loop check(s)`);
  } catch (err) {
    console.log(`::warning::loop-check failed (non-fatal): ${String(err?.message).slice(0, 200)}`);
  }
}

if (isMain(import.meta.url)) main(process.argv.slice(2));
