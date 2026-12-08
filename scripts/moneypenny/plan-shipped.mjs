// DID A PLAN SHIP? — the one built rule, read by two lanes (#9177). The plan-close sweep
// (plan-close.mjs) uses it to pick a close reason; the member-facing "Fixed — try it" reader
// (src/server/plan-fix-built.ts) uses it to decide whether a closed plan's fix was built. Before this
// file the two read different records: the close lane learned in #9082 that plans ship slices by PR
// as often as by sub-issue, while the try-it reader still read sub-issue close reasons alone, so
// #8005 — closed `completed` on 14 merged slice PRs with its two sub-issues handed on declined —
// read "not built", and no member matched to it was ever told it was fixed.
//
// THE RULE. A plan shipped when any one of three records says a slice was built:
//   - a sub-issue closed `completed` (not declined, not a duplicate);
//   - a merged PR in this repo whose body says it is a slice of the plan: `Part of #n`, `slice k of
//     #n`, or a closing keyword on `#n` (feedback-build.md step 7). A PR that only mentions the
//     number is not a slice (#3624's #3625 and #4200), nor is one that never merged, nor one merged
//     in somebody else's repo;
//   - the plan's state block, posted by a repo member or this repo's bots, names a done slice
//     (state-block.mjs `doneSlicesOf`). Anyone can comment on this public repo, so a stranger's block
//     is never read.
// None of the three — every slice declined and nothing merged (#9040's #3971) — is not shipped.
//
// PURE: rows in, answers out. No network, so the server can import it without the gh CLI.
import { keywordIssuesOf, REPO } from "./pr-issues.mjs";
import { doneSlicesOf, stateBlockOf } from "./state-block.mjs";

/** Bots whose comments this repo trusts — the thread is public. */
export const TRUSTED_BOTS = new Set(["skynet-envoy[bot]", "github-actions[bot]"]);

/** The repo's people, as a REST comment row (or a timeline `commented` event) names them. Sessions
 *  post the state block under the owner's login; anyone else could forge one. */
const TRUSTED_ASSOCIATIONS = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);

/** Did a repo member or one of this repo's bots write this comment? */
export const trustedAuthor = (c) =>
  TRUSTED_ASSOCIATIONS.has(c?.author_association) || TRUSTED_BOTS.has(c?.user?.login);

/** How many of these sub-issues closed as built — `completed`, not declined or a duplicate. */
export function countBuiltSlices(subIssues = []) {
  return (subIssues ?? []).filter((s) => s?.state === "closed" && s?.state_reason === "completed")
    .length;
}

/**
 * The merged PRs that say they are a slice of plan `n`, ascending. Pure over REST timeline rows: a
 * PR shows up there as a `cross-referenced` event whose source carries its body and
 * `pull_request.merged_at`.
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
    if (!fromThisRepo(pr)) continue;
    const body = String(pr.body ?? "");
    if (slice.test(body) || keywordIssuesOf(body).closes.includes(n)) prs.add(pr.number);
  }
  return [...prs].sort((a, b) => a - b);
}

/** Is this cross-referencing PR one of ours? Anyone can merge a PR in their own repo whose body
 *  says `Part of ejclark/skynet-capital#n`, and it lands on our timeline like one of ours; REST names
 *  the source's repo on every row, so a PR from another repo never counts as a slice. */
function fromThisRepo(pr) {
  const named =
    pr?.repository?.full_name ??
    String(pr?.repository_url ?? "").replace(/^https:\/\/api\.github\.com\/repos\//, "");
  return !named || String(named).toLowerCase() === REPO.toLowerCase();
}

/** The done slices the newest trusted state block names, from REST comment rows or the timeline's
 *  `commented` events (both carry `author_association` and `body`). */
export function trustedDoneSlices(comments = []) {
  const trusted = (comments ?? []).filter(
    (c) => (c?.event === undefined || c.event === "commented") && trustedAuthor(c),
  );
  return doneSlicesOf(stateBlockOf(trusted)?.body);
}

/** THE rule: did any record say a slice of this plan was built? Missing counts read as none. */
export function planShipped({ builtSlices = 0, slicePrs = [], doneSlices = [] } = {}) {
  return builtSlices > 0 || (slicePrs?.length ?? 0) > 0 || (doneSlices?.length ?? 0) > 0;
}
