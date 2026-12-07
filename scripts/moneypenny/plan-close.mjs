// MONEYPENNY — CLOSE A PLAN WHOSE SUB-ISSUES ARE ALL DONE (#4393 slice 5, criterion 7). A plan is
// finished when every slice is, but nothing noticed: on 2026-10-05 #3651 sat open at 8/8 closed
// sub-issues, and the board kept it among the open plans beside work that was genuinely in flight.
// The push sweep (events.mjs `routeSweep`) already closes the shipped, the researched and the relayed
// on the App token; this is the same level-based tick pointed at the one terminal state it missed.
//
// WHY IT HOLDS INSTEAD OF CLOSING, and says so ONCE. All sub-issues closed is the criterion's trigger,
// not proof the plan is done — a plan that slices by state block can carry work its sub-issues never
// named. Four things on the issue say "more remains", and a close over any of them drops that work:
//   - `next-slice` / `needs-session`: the labels the relay reads as a written, unbuilt remainder
//     (relay.mjs `REMAINDER_LABELS`). Closing over one would also trigger a relay issue.
//   - `needs-eric`: a decision someone is waiting on; the closes-win rule in `routeSweep` would drop
//     the question unanswered.
//   - an unchecked `- [ ]` in the body (the criterion's own wording): a criterion nobody ticked.
// A held plan gets ONE comment naming what is holding it (`HELD_MARKER` is the memory — a bot comment
// carrying it), then silence; the close follows on the first sweep after the reason clears.
// `in-progress` is a silent skip: a build is live on it right now, and the PR it opened will say more.
//
// Zero sub-issues is not "every sub-issue closed" — 66 of 85 open plans had none (projects.mjs
// `isStartedPlan`), and for those the criterion has nothing to read.
//
// WHY IT READS EACH SLICE'S CLOSE REASON (#9040). GitHub's `sub_issues_summary.completed` counts every
// CLOSED sub-issue, not-planned ones included: #3971 read 5/5 with every slice declined, and this lane
// closed it `completed`. `src/server/plan-fix-built.ts` trusts that reason, so a member whose filing
// matched the plan was told "Fixed — try it" for work that never shipped. So a finished plan's slices
// are read once (`builtSlices`, the count closed `completed`), and a plan with none built closes
// `not_planned`. An unreadable slice list skips the plan this tick: a close a sweep can retry costs a
// push, a wrong reason tells a member something untrue.
//
// BUT A DECLINED SUB-ISSUE IS NOT AN UNBUILT PLAN (#9082). Plans ship slices by PR as often as by
// sub-issue: #5482 merged 42 `Part of #5482` PRs and its state block reads "Done: slices 1–6", yet
// its one sub-issue could have closed declined, and #8005's two sub-issues were handed to #8161
// with 14 slice PRs merged. Sub-issues alone sent both to `not_planned`, which `work-status.ts`
// tells members as "Closed, not built" and `delivery-score.mjs` scores ABANDONED. So before a
// `not_planned` close the sweep reads two records of what shipped, and either one makes it
// `completed`: a merged PR whose body says `Part of #n` (or `slice k of #n`, or closes `#n`) — the
// slice contract in feedback-build.md step 7, so a mention-only PR (#3624's two) never counts — and
// a state block whose diagram names a done slice (state-block.mjs `doneSlicesOf`). Only a plan with
// no built sub-issue pays these reads, and an unreadable one leaves the plan open this tick.
//
// SHAPE — decide/do, like relay.mjs: `planCloseVerdict`/`routePlanClose` are pure, `gatherPlanCloseDeps`
// is the reads (comments for a held plan, sub-issues for a closable one, and the timeline and state
// block only when no sub-issue was built), `executePlanClose` the writes, both
// injected so a spec drives every branch. Specced in tests/scripts/moneypenny/plan-close.spec.ts.
import { ghRestAll, sh } from "./gh.mjs";
import { FOOTER, LABELS, labelNames } from "./labels.mjs";
import { keywordIssuesOf, REPO } from "./pr-issues.mjs";
import { subIssueCounts } from "./projects.mjs";
import { REMAINDER_LABELS } from "./relay.mjs";
import { doneSlicesOf, stateBlockOf } from "./state-block.mjs";

/** The one-time "why not" comment's memory. A bot comment carrying this means the plan was already told. */
export const HELD_MARKER = "<!-- moneypenny:plan-close-held -->";

/** Labels that mean the plan has more to do or a question open — see the header. */
export const HOLD_LABELS = [...REMAINDER_LABELS, LABELS.needsEric.name];

/** Writes one tick may make (closes and hold comments together). A rate ceiling, not a policy one:
 *  the first sweep after this lands meets every already-finished plan at once. */
export const PLAN_CLOSE_CAP = 3;

/** Only these authors' comments count as "already told" — the thread is public (plan-build.md). */
const TRUSTED_BOTS = new Set(["skynet-envoy[bot]", "github-actions[bot]"]);

/** The repo's people, as the REST comment row names them. Sessions post the state block under the
 *  owner's login; anyone else on this public thread could forge one, so theirs is never read. */
const TRUSTED_ASSOCIATIONS = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);
const trustedAuthor = (c) =>
  TRUSTED_ASSOCIATIONS.has(c?.author_association) || TRUSTED_BOTS.has(c?.user?.login);

/** `- [ ]` task items outside fenced code, which can show the syntax without being a criterion. */
export function uncheckedCriteria(body) {
  const prose = String(body ?? "").replace(/^(```|~~~)[\s\S]*?^\1/gm, "");
  return [...prose.matchAll(/^[ \t]*[-*+][ \t]+\[ \][ \t]+(.+)$/gm)].map((m) => m[1].trim());
}

/**
 * What the sweep should do about one open issue: `close`, `hold` (with `why`), or `skip`.
 * `issue` is the REST shape the sweep already has (`labels`, `body`, `sub_issues_summary`).
 */
export function planCloseVerdict(issue) {
  const names = labelNames(issue?.labels);
  if (!names.includes(LABELS.plan.name)) return { action: "skip", why: "not a plan" };
  const { total, completed } = subIssueCounts(issue);
  if (total === 0) return { action: "skip", why: "no sub-issues to read" };
  if (completed < total)
    return { action: "skip", why: `${total - completed} sub-issue(s) still open` };
  if (names.includes(LABELS.inProgress.name))
    return { action: "skip", why: "a build is live on it" };
  const held = HOLD_LABELS.filter((l) => names.includes(l));
  const unchecked = uncheckedCriteria(issue?.body);
  const why = [
    ...held.map((l) => `it carries \`${l}\``),
    ...(unchecked.length ? [`its body has ${unchecked.length} unchecked criterion(s)`] : []),
  ];
  if (why.length) return { action: "hold", why, unchecked };
  return {
    action: "close",
    why: [],
    reason: issue?.builtSlices === 0 && !shippedOtherwise(issue) ? "not_planned" : "completed",
  };
}

/** Did the plan ship by PR or by its state block's record, whatever its sub-issues say (#9082)? */
const shippedOtherwise = (issue) =>
  (issue?.slicePrs?.length ?? 0) > 0 || (issue?.doneSlices?.length ?? 0) > 0;

/**
 * Intents for the sweep. `openPlans` is `[{ ...issue, heldNoted }]` — `heldNoted` is the one read
 * `gatherPlanCloseDeps` makes, so a held plan already told is a no-op here.
 */
export function routePlanClose(deps = {}) {
  const { openPlans = [], planCloseCap = PLAN_CLOSE_CAP } = deps;
  const intents = [];
  for (const issue of openPlans) {
    const verdict = planCloseVerdict(issue);
    if (verdict.action === "close") {
      intents.push({
        kind: "close-plan",
        issueNumber: issue.number,
        title: issue.title,
        reason: verdict.reason,
        body: verdict.reason === "not_planned" ? declinedBody(issue) : closeBody(issue),
      });
    } else if (verdict.action === "hold" && !issue.heldNoted) {
      intents.push({
        kind: "hold-plan-close",
        issueNumber: issue.number,
        title: issue.title,
        body: holdBody(issue, verdict),
      });
    }
  }
  intents.sort((a, b) => a.issueNumber - b.issueNumber);
  const batch = intents.slice(0, planCloseCap);
  if (intents.length > batch.length) {
    // stderr only — stdout is the matrix JSON on some call paths (events.mjs `researchCapNow`).
    console.error(
      `::notice::plan close — acting on ${batch.length} of ${intents.length} finished plan(s) ` +
        `this tick (cap ${planCloseCap}); the rest drain on later pushes, lowest number first.`,
    );
  }
  return batch;
}

function closeBody(issue) {
  const { total } = subIssueCounts(issue);
  const lead =
    issue?.builtSlices === 0
      ? `🏁 **This plan shipped** — its ${total} sub-issues closed without a build, but ${shippedBy(issue)}, and nothing on this plan says more remains (no \`next-slice\`, no open decision, no unchecked criterion). Closing it as completed.`
      : `🏁 **Every slice is done** — all ${total} sub-issues are closed, and nothing on this plan says more remains (no \`next-slice\`, no open decision, no unchecked criterion). Closing it.`;
  return [
    lead,
    "",
    "If something is still missing, reopen it and add `next-slice` — the sweep leaves a plan carrying that label open, and closes it again on its own once the label is gone.",
    "",
    "— Moneypenny",
    "",
    FOOTER,
  ].join("\n");
}

/** The record that made a declined-sub-issue plan `completed`, in words — PRs first, they are links. */
function shippedBy(issue) {
  const prs = issue?.slicePrs ?? [];
  if (prs.length) {
    const shown = prs.slice(0, 5).map((n) => `#${n}`);
    const more = prs.length > shown.length ? ` and ${prs.length - shown.length} more` : "";
    return `${prs.length} slice PR(s) merged (${shown.join(", ")}${more})`;
  }
  return `its state block marks slices done (${issue?.doneSlices?.[0]})`;
}

function declinedBody(issue) {
  const { total } = subIssueCounts(issue);
  return [
    `🗂 **No slice of this plan was built** — all ${total} sub-issues are closed, none of them closed as completed, no merged PR says it is a slice of this plan, and no state block marks a slice done. Closing it as not planned, so nothing reads it as shipped.`,
    "",
    "If the work is still wanted, reopen it and add `next-slice` — the sweep leaves a plan carrying that label open.",
    "",
    "— Moneypenny",
    "",
    FOOTER,
  ].join("\n");
}

function holdBody(issue, verdict) {
  const { total } = subIssueCounts(issue);
  const unchecked = verdict.unchecked.slice(0, 3).map((c) => `  - ${c}`);
  return [
    HELD_MARKER,
    `**All ${total} sub-issues are closed, but I am leaving this plan open** — ${verdict.why.join(" and ")}.`,
    ...(unchecked.length ? ["", "First unchecked:", ...unchecked] : []),
    "",
    "I close a finished plan on the first sweep after that clears, and I will not comment on it again.",
    "",
    "— Moneypenny",
    "",
    FOOTER,
  ].join("\n");
}

/** Has a trusted bot already left the held comment on this issue? */
export function heldAlreadyNoted(comments = []) {
  return comments.some(
    (c) => TRUSTED_BOTS.has(c?.user?.login) && String(c?.body ?? "").includes(HELD_MARKER),
  );
}

/** How many of these sub-issues closed as built — `completed`, not declined or a duplicate. */
export function countBuiltSlices(subIssues = []) {
  return subIssues.filter((s) => s?.state === "closed" && s?.state_reason === "completed").length;
}

/**
 * The merged PRs that say they are a slice of plan `n` — `Part of #n`, `slice k of #n`, or a closing
 * keyword on `#n` — ascending. Pure over REST timeline rows: a PR shows up there as a
 * `cross-referenced` event whose source carries its body and `pull_request.merged_at`. A PR that
 * only mentions the number is not a slice (#3624's #3625 and #4200), nor is one that never merged.
 */
export function mergedSlicePrs(timeline = [], n) {
  const own = REPO.replace(/[./]/g, "\\$&");
  const slice = new RegExp(
    String.raw`\b(?:part\s+of|slice(?:\s+\d+)?\s+of)\b:?\s+(?:${own}|(?<![\w&/#]))#${n}\b`,
    "i",
  );
  const prs = new Set();
  for (const row of timeline ?? []) {
    const pr = row?.event === "cross-referenced" ? row.source?.issue : null;
    if (!(pr?.pull_request?.merged_at && pr.number)) continue;
    const body = String(pr.body ?? "");
    if (slice.test(body) || keywordIssuesOf(body).closes.includes(n)) prs.add(pr.number);
  }
  return [...prs].sort((a, b) => a - b);
}

/**
 * The sweep's reads. `open` is the open-issue list the router already paged; a comments page is
 * fetched ONLY for a plan whose verdict is `hold`, and the sub-issue list ONLY for one whose verdict
 * is `close`, so a quiet repo pays nothing. A failed comments read counts as "already told": a
 * skipped comment retries on the next push, a duplicate cannot be unsaid, and this runs inside
 * `gatherDeps`, where a throw would take the whole tick down with it. A failed sub-issue read drops
 * the plan for this tick, for the reason in the header. A plan with no sub-issue built also pays its
 * timeline and, if no slice PR shows there, its comments for the state block (#9082); a failure of
 * either drops it for the tick the same way.
 */
export function gatherPlanCloseDeps(
  open = [],
  {
    readComments = defaultReadComments,
    readSubIssues = defaultReadSubIssues,
    readTimeline = defaultReadTimeline,
  } = {},
) {
  const out = [];
  for (const issue of open) {
    const { action } = planCloseVerdict(issue);
    if (action === "skip") continue;
    if (action === "hold") {
      out.push({ ...issue, heldNoted: noted(issue.number, readComments) });
      continue;
    }
    const builtSlices = built(issue.number, readSubIssues);
    if (builtSlices === undefined) continue;
    if (builtSlices > 0) {
      out.push({ ...issue, builtSlices });
      continue;
    }
    const shipped = shippedRecord(issue.number, { readTimeline, readComments });
    if (shipped) out.push({ ...issue, builtSlices, ...shipped });
  }
  return out;
}

/** What else says plan `n` shipped — undefined when a read fails, so the plan waits a tick (#9082). */
function shippedRecord(number, { readTimeline, readComments }) {
  try {
    const slicePrs = mergedSlicePrs(readTimeline(number), number);
    if (slicePrs.length) return { slicePrs, doneSlices: [] };
    const block = stateBlockOf(readComments(number).filter(trustedAuthor))?.body;
    return { slicePrs, doneSlices: doneSlicesOf(block) };
  } catch (err) {
    console.log(
      `::warning::plan close — could not read what #${number} shipped (${String(err?.message).slice(0, 160)}); leaving it open this tick.`,
    );
    return undefined;
  }
}

const defaultReadTimeline = (number) => ghRestAll(`issues/${number}/timeline`);

function built(number, readSubIssues) {
  try {
    return countBuiltSlices(readSubIssues(number));
  } catch (err) {
    console.log(
      `::warning::plan close — could not read #${number}'s sub-issues (${String(err?.message).slice(0, 160)}); leaving it open this tick.`,
    );
    return undefined;
  }
}

const defaultReadSubIssues = (number) => ghRestAll(`issues/${number}/sub_issues`);

function noted(number, readComments) {
  try {
    return heldAlreadyNoted(readComments(number));
  } catch (err) {
    console.log(
      `::warning::plan close — could not read #${number}'s comments (${String(err?.message).slice(0, 160)}); skipping its hold comment this tick.`,
    );
    return true;
  }
}

const defaultReadComments = (number) => ghRestAll(`issues/${number}/comments`);

/** The writes. The router delegates here so this file never imports it (the cycle relay.mjs avoids too). */
export function executePlanClose(intent, { run = sh } = {}) {
  if (intent.kind === "hold-plan-close") {
    run("gh", ["issue", "comment", String(intent.issueNumber), "--body", intent.body]);
    return `⏸ left #${intent.issueNumber} open — \`${intent.title}\` is fully sliced but something says more remains`;
  }
  // `gh issue close --reason` takes "not planned" with a space, where REST says `not_planned`.
  const declined = intent.reason === "not_planned";
  run("gh", [
    "issue",
    "close",
    String(intent.issueNumber),
    "--reason",
    declined ? "not planned" : "completed",
    "--comment",
    intent.body,
  ]);
  return declined
    ? `🗂 closed #${intent.issueNumber} as not planned — \`${intent.title}\`, no sub-issue was built`
    : `🏁 closed #${intent.issueNumber} — \`${intent.title}\`, every sub-issue done`;
}
