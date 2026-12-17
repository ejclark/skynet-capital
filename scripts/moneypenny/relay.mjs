#!/usr/bin/env node
import { isMain } from "../is-main.mjs";
// MONEYPENNY — THE RELAY (#3818 slice 4, sub-issue #4287). The one job: **a remainder never dies
// with the issue that captured it.**
//
//   node scripts/moneypenny/relay.mjs --list              # what would relay, touching nothing
//   node scripts/moneypenny/relay.mjs --list --backfill   # include closes from before the watermark
//   node scripts/moneypenny/relay.mjs --apply --backfill  # drain the historical queue, oldest first
//
// WHAT WAS DROPPING. A sliced build ships slice 1, writes the remainder onto the issue and applies
// `next-slice`. Nothing then carries that remainder anywhere: every automated puller reads OPEN
// issues (`pullable()`), so the moment the issue closes the remainder is invisible to all of them
// while still reading, on the issue itself, as "captured". Measured on 2026-10-02: **24 closed
// issues still carry a remainder label**, every one of them closed `completed` — #3595's Playbook
// Store slice 2, #716's Stop-Limit, #783's Collections fold. The plan's own line for this was
// "`next-slice` is terminal" (#3818, "Where it stands today").
//
// WHY A NEW ISSUE AND NOT A REOPEN. A reopened issue carries its whole shipped thread, so a puller
// reads a mostly-done story and has to work out which part is left — and the board would show it in
// whatever column its old labels imply. A relay issue carries ONE ask (the remainder), lands in
// Backlog, and links back for the detail. The original stays closed and honest about what shipped.
//
// WHY IT NEVER ARRIVES `ready`. The label is the authorization in this repo (docs/ISSUES.md →
// *Ready*), and a remainder's shape is exactly what nobody has judged yet. Carrying it forward is
// CAPTURE; authorizing it is a separate act. So a relay issue is pullable by nobody until someone
// flips it, which is also what keeps a false positive (a remainder that actually landed, with the
// label left behind) from costing a build — only a close.
//
// THE WATERMARK, AND WHY THE 24 ARE NOT RELAYED ON THE FIRST PUSH. Relaying a five-week backlog in
// one sweep would put ~24 capture issues on the board at once, most of which need a human to say
// "this landed" — the 10,000-cuts failure CLAUDE.md warns about, paid in one go. So the push path
// only relays issues closed on or after `RELAY_FROM`: from here on nothing is lost, with zero noise.
// The historical queue stays visible to `--list` and drains on demand through `--apply`, where a
// person is present to read it. Same instinct as #4056's correction to criterion 11 ("only for
// closes after the guard lands").
//
// SHAPE — decide/do, like every other lane here: `routeRelay()` is pure (closed issues and the open
// titles in, intents out) and `gatherRelayDeps()` is the only part that reads GitHub. Every branch is
// specced from data in tests/scripts/moneypenny/relay.spec.ts.
import { withAskLease } from "./assignments.mjs";
import { ghRest, ghRestAll, sh, sleepSync, trustedComment, withRetry } from "./gh.mjs";
import { ensureLabel, FOOTER, LABELS, labelNames } from "./labels.mjs";
import { keywordIssuesOf, REPO } from "./pr-issues.mjs";

/** The labels that each mean "a remainder is written on this issue and nobody has built it".
 *  `needs-session` is here for the same reason as `next-slice`: it names WHO can pick the remainder
 *  up, not that anyone did (labels.mjs — the #1357 waiting room). */
export const REMAINDER_LABELS = [LABELS.nextSlice.name, LABELS.needsSession.name];

/** The push path relays closes from this date forward; everything older needs `--backfill`. ISO so
 *  a string compare on `closed_at` is a date compare. See the watermark note in the header. */
export const RELAY_FROM = "2026-10-02";

/** How many relays one tick may file. A rate ceiling, not a policy one — the same reasoning as
 *  `RECONCILE_CAP` in events.mjs: GitHub's secondary limits refuse a burst of mutating calls, and
 *  three per push drains any realistic queue within a normal day. */
export const RELAY_CAP = 3;

/** Kind labels worth inheriting, so a relayed remainder lands in the same part of the board as its
 *  parent. Deliberately NOT `ready`, `in-progress`, any parking label, or the remainder labels
 *  themselves — a relay is a fresh, unjudged, unclaimed ask. */
const INHERITED_LABELS = [
  LABELS.enhancement.name,
  LABELS.bug.name,
  LABELS.feedback.name,
  LABELS.plan.name,
  LABELS.bottleneck.name,
];

/** One relay per source issue, and the title IS the idempotency key — the same device a capsule
 *  signature and an alarm title use. Truncated so GitHub's 256-char ceiling is never the thing that
 *  makes two relays of one issue look different. */
export function relayTitle(number, title) {
  const stem = String(title ?? "")
    .trim()
    .slice(0, 180);
  return `[relay] #${number} remainder — ${stem}`;
}

/** The remainder labels an issue actually carries (empty when it carries none). */
export const remainderLabels = (labels = []) => {
  const names = labelNames(labels);
  return REMAINDER_LABELS.filter((l) => names.includes(l));
};

/** Which of the parent's kind labels the relay issue should be opened with, parent order preserved
 *  so the primary kind leads. Always at least `enhancement`, so the issue is never unlabelled. */
export function relayLabels(labels = []) {
  const inherited = labelNames(labels).filter((l) => INHERITED_LABELS.includes(l));
  return inherited.length ? inherited : [LABELS.enhancement.name];
}

/**
 * Why this issue is not relayed — or `null` when it is. Asked in this order so the reason names the
 * first rule that fails, exactly like `notPullableReason`.
 *
 * `not planned` is the one close reason that is a DECISION, not an accident: someone looked at the
 * work and said no. Carrying its remainder forward would overturn that decision mechanically, which
 * is the opposite of what this lane is for.
 */
export function notRelayableReason(issue, { relayFrom = RELAY_FROM, backfill = false } = {}) {
  const cheap = cheapReason(issue, { relayFrom, backfill });
  if (cheap) return cheap;
  const builtBy = finalSliceBy(issue);
  if (builtBy) {
    return `#${issue.number} was closed by #${builtBy}, a merged PR that says it closes #${issue.number} — the remainder is what it built`;
  }
  const cited = shippedCloseCites(issue);
  if (cited) {
    return `#${issue.number} was closed with a comment saying it already shipped, citing ${cited} — there is no remainder left to carry`;
  }
  return null;
}

/** Every rule that needs no timeline — what `gatherRelayDeps` asks before paying for one. */
function cheapReason(issue, { relayFrom, backfill }) {
  if (!issue) return "no issue to relay";
  const n = issue.number;
  if (!remainderLabels(issue.labels).length) {
    return `#${n} carries no remainder label (${REMAINDER_LABELS.join(", ")})`;
  }
  if (String(issue.state ?? "closed").toLowerCase() === "open") {
    return `#${n} is still open — its remainder is already pullable`;
  }
  if (String(issue.stateReason ?? "") === "not_planned") {
    return `#${n} was closed as not planned — that is a decision, not a dropped remainder`;
  }
  const closedAt = String(issue.closedAt ?? "");
  if (!backfill && closedAt.slice(0, 10) < relayFrom) {
    return `#${n} closed ${closedAt.slice(0, 10)}, before the relay watermark ${relayFrom} — run \`--backfill\` to include it`;
  }
  return null;
}

/** How long after a PR merges the issue it closes may close and still count as closed BY it.
 *  GitHub's own close lands in about a second (#5214: merged 10:01:41, closed 10:01:42); ten
 *  minutes absorbs a slow webhook without letting a much later manual close borrow the PR. */
export const CLOSE_WINDOW_MS = 10 * 60 * 1000;

/** A comment that states work still to do. Loose on purpose: a false match costs one relay issue
 *  someone closes, a miss costs a remainder nobody can see — the asymmetry the relay exists for.
 *
 *  #6880: but not so loose that a FINAL slice reads as unfinished. "remaining"/"remainder" alone is
 *  how a last slice describes itself ("Closes #5214 — slice 2, the remaining 8 files"), so the word
 *  counts only where it names work still to build: as a label ("Remaining: the stop-limit leg") or
 *  in "remains to be built/done". Read through `statesRemainder`, which drops HTML comments first.
 *
 *  #9144: and the way the lanes word a sliced close — "one slice remains", "slices 2 and 3 remain",
 *  "two slices remaining", "slice 5 is the next pickup" (the state block's own words, docs/ISSUES.md).
 *  "slice(s)" has to sit right before the verb, with only slice numbers between, so a final slice's
 *  "slice 2, the remaining 8 files" still reads as finished.
 *
 *  #9302: and a leg put off or held up — "the stop leg comes in a follow-up", "deferred to a
 *  follow-up", "Phase 2 is blocked on #9002". Only work sent INTO a follow-up counts: "a follow-up to
 *  #8990" describes the PR itself, and a template's "Follow-ups: none" says nothing is left. */
const REMAINDER_TEXT =
  /\b(?:remain(?:ing|der)(?: work)?\s*:|remains? to (?:be )?(?:built|build|done|do)\b|next slice|next pickup\b|slices?(?:\s+[\d#()]+(?:(?:,\s*|\s+(?:and|&)\s+)[\d#()]+)*)?\s+(?:still\s+)?(?:remains?|remaining|left|to go)\b|slice \d+ (?:is )?(?:left|next)|left to (?:build|do)|still to (?:build|do)|not (?:yet )?built|(?:in|to|for|into) a (?:later |separate |future |new )?follow-?up\b(?!\s+to\b)|(?:is|are|remains?|stays?|still) blocked (?:on|by)\b)/i;

/** HTML comments are what a PR template leaves behind, never what its author wrote. The template's
 *  Follow-ups comment says "…, the next slice." and every build PR that follows it keeps it (#6880). */
const HTML_COMMENT = /<!--[\s\S]*?(?:-->|$)/g;

/** "Nothing left to build" is the opposite of a remainder, but `left to build` sits inside it.
 *  #8192's closing comment said "a clear-path judge found nothing left to build" (#9020). */
const NOTHING_LEFT =
  /\b(?:nothing|no (?:work|more|remainder))\s+(?:is\s+)?(?:left|remaining|still)\s+to\s+(?:be\s+)?(?:built|build|done|do)\b/gi;

/** "Next pickup: none" is a state block saying the plan is done (#9144). "None buildable until …"
 *  is not: work is left, only blocked, so it still counts. */
const NO_PICKUP = /\bnext pickup\b[\s:*_]*(?:none|nothing)\b(?!\s+buildable)/gi;

/** Does this PR body or comment state work still to build? */
function statesRemainder(text) {
  return REMAINDER_TEXT.test(
    String(text ?? "")
      .replace(HTML_COMMENT, " ")
      .replace(NOTHING_LEFT, " ")
      .replace(NO_PICKUP, " "),
  );
}

/** Does this PR body say `Part of #n` — the house contract's mark of a NON-final slice?
 *
 *  #8370: #8310 said "Part of #8256 (slice 1 of 2)" in its Summary and quoted "`Closes #8256`" in a
 *  Follow-ups line; GitHub closed #8256 from the plain-text squash commit, and reading the keyword
 *  alone took #8310 for the last slice. When a body says both, the author's stated intent is the
 *  `Part of`, and the keyword is the slip. Only `part of` counts: `slice 2 of #n` is how a final
 *  slice can name itself too. */
function saysPartOf(body, n) {
  return new RegExp(String.raw`\bpart\s+of\b:?\s+(?:${REPO}|(?<![\w&/#]))#${n}\b`, "i").test(
    String(body ?? ""),
  );
}

/**
 * WAS THE REMAINDER BUILT BY THE PR THAT CLOSED THE ISSUE? Returns that PR's number, or null.
 *
 * #6014 (2026-10-26): #6012 merged with "Closes #5214", and #6012 WAS #5214's remainder — the
 * session that built it took the last slice and left `next-slice` on the issue. The relay filed a
 * capture for work that had shipped a minute earlier, and it took a judge and two refuters to prove
 * it false. The house contract already says how to tell: a build PR says `Closes #n` only on the
 * FINAL slice and `Part of #n` on any earlier one (.github/prompts/feedback-build.md, step 7). So a
 * merged PR whose body closes `#n`, merging just before `#n` closed, IS the remainder landing.
 *
 * WHY OBSERVE, NOT "THE BUILDER CLEARS IT". docs/MONEYPENNY.md asks the shipping session to remove
 * `needs-session`; #5214 is that rule not being remembered, and five build paths would each have
 * to remember it. Reading the PR covers every path at once — pr-issues.mjs's "observe, don't
 * remember" (#4393), pointed at the close instead of the open.
 *
 * Three things keep it relaying, and each is the falsifier of "the PR built it":
 *   - No such PR — a plain manual close, or a close long after the merge (`CLOSE_WINDOW_MS`).
 *   - The closing PR's own body states work still to do. #6210 closed #6080 while saying "Next
 *     slice (from #6208): discard a partial reply…" — a superseding PR carried `Closes` forward
 *     from one that was not the last slice, and its relay (#6214) was a true one.
 *   - A comment written after the PR opened that states work still to do: the session that shipped
 *     a non-final slice with `Closes` by mistake writes its remainder then. A pickup comment written
 *     BEFORE the PR opened ("picking up slice 2") is the claim, not a remainder, so it never counts.
 *     The relay's own receipt is excluded so a re-read stays stable.
 *
 * Pure: reads `issue.timeline` (REST timeline rows, trimmed by `gatherRelayDeps`). No timeline —
 * every fixture before this rule — means nothing to observe, and the relay behaves as it did.
 */
export function finalSliceBy(issue) {
  const timeline = issue?.timeline;
  if (!Array.isArray(timeline)) return null;
  const n = issue.number;
  const closedMs = Date.parse(String(issue.closedAt ?? ""));
  if (!Number.isFinite(closedMs)) return null;
  const closer = timeline.find((row) => {
    const pr = row?.source?.issue;
    if (row?.event !== "cross-referenced" || !pr?.pull_request) return false;
    const mergedMs = Date.parse(String(pr.pull_request.merged_at ?? ""));
    if (!Number.isFinite(mergedMs) || mergedMs > closedMs + 1000) return false;
    if (closedMs - mergedMs > CLOSE_WINDOW_MS) return false;
    return keywordIssuesOf(pr.body ?? "").closes.includes(n) && !saysPartOf(pr.body, n);
  });
  if (!closer) return null;
  if (statesRemainder(closer.source.issue.body)) return null;
  const openedMs = Date.parse(String(closer.created_at ?? ""));
  const restated = timeline.some(
    (row) =>
      row?.event === "commented" &&
      Date.parse(String(row.created_at ?? "")) > openedMs &&
      !String(row.body ?? "").includes("**Remainder relayed**") &&
      statesRemainder(row.body),
  );
  return restated ? null : closer.source.issue.number;
}

/** A comment saying the work has landed already. The verb has to be tied to the claim ("already
 *  shipped", "shipped in", "landed as"), so a stray "shipped" in a sentence about something else
 *  does not count. */
const SHIPPED_TEXT =
  /\b(?:already (?:shipped|landed|built|merged)|(?:shipped|landed|built) (?:in|by|as|with) )/gi;

/** The words just before a shipped claim that turn it around: "not shipped as", "never shipped
 *  in", "hasn't yet landed in". #3811's slice report said "#4496 … not shipped as the block had
 *  recorded", and that sentence was read as the whole plan shipping (#9204).
 *
 *  #9301: the first version wanted whitespace straight after the negation and only a fixed list of
 *  filler words before the claim, so "**Not** shipped in", "_never_ shipped in", "not in fact
 *  shipped in", "didn't get shipped in" and "None of it shipped in" all read as a ship. The lead is
 *  now tested with emphasis stripped (`EMPHASIS`), and up to three plain words may sit between the
 *  negation and the claim. A comma, colon or "but" between them ends the negation's reach, so "Not
 *  reverted, shipped in #9001" and "Nothing left to do: shipped in #9001" still count. Reading too
 *  much as negated files a relay someone closes; reading too little clears a real remainder.
 *
 *  #9389: a bare determiner was missed too — "No part of it shipped in", "No PR has shipped in",
 *  "Neither leg shipped in". `\bno` needs whitespace after it, so "No, it shipped in #9001" still
 *  counts; `\bno longer` stays listed so it keeps its own three words of reach. */
const NEGATED_LEAD =
  /(?:\bnot|\bcannot|\bnever|n['’]t|\bno longer|\bno|\bneither|\bnone|\bnothing)\s+(?:(?!but\b)[\w'’-]+\s+){0,3}$/i;

/** Markdown emphasis and code marks, which lane comments put around a negation ("**not**"). */
const EMPHASIS = /[*_~`]+/g;

/** A close that talks in slices. Its shipped claim reports one slice ("Slice 1 landed as #9001"),
 *  not the issue, unless the claim's own sentence says the slice was the last one (#9204). Any
 *  mention counts: reading a stray "slice" as sliced files a relay someone closes, while reading a
 *  real slice report as final drops the remainder from every puller with nothing saying so.
 *  #9302: a numbered part or phase is a slice by another name ("Part 1 landed as #9001", "Phase 1
 *  shipped in #9001"). The number is required, so "part of #9001" never counts. */
const SLICE_WORD = /\b(?:slices?|(?:part|phase)\s+\d+)\b/i;

/** The ways a sliced claim's sentence says it was the last slice: "the final slice", "Slice 3
 *  (final)", "slice 3 of 3", and "slice 2, the remaining 8 files" (the slice IS the rest, #6880).
 *  "Not the final slice" and "the remaining slices" are the opposite, so neither counts. The first
 *  three read "part" and "phase" the same way (#9302: "Phase 3 (final)", "Part 2 of 2").
 *  #9388: the bare form stays "final slice" only. "The final part" and "the last phase" are plain
 *  English ("with the final part still open", "ahead of the final phase"), the same reason
 *  SLICE_WORD needs a number beside part/phase, and reading them as the last slice cleared a real
 *  remainder. A close that says only "Phase 3, the final phase" now relays, the cheap direction. */
const FINAL_SLICE =
  /(?<!\bnot\s+(?:the\s+)?)\b(?:final|last)\s+slice\b|\b(?:slice|part|phase)\s+\S+\s+\((?:the\s+)?(?:final|last)(?:\s+one)?\)|\b(?:slice|part|phase)\s+(\d+)\s+of\s+\1\b|\bslices?\s+\S+\s+the\s+(?:remaining|rest)\b(?!\s+(?:\w+\s+)?slices?\b)/i;

/** A sentence ends at one of these; a line ends at a newline. */
const SENTENCE_HEAD = /[^.;!?\n]*$/;
const SENTENCE_TAIL = /^[^.;!?\n]*/;
const LINE_TAIL = /^[^\n]*/;

/** What a shipped claim has to point at: a PR or issue (`#8129`), or a commit sha. A sha has to mix
 *  digits and letters, so a hex-only word like "defaced" never counts as one. */
const CITATION = /#\d+\b|\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/i;

/** The relay's own receipts never count as a person's word on the close. */
const OWN_RECEIPT = /\*\*Remainder (?:relayed|label cleared)\*\*/;

/**
 * WAS THE ISSUE CLOSED AS ALREADY SHIPPED? Returns the PR or commit the closing comment cites, or
 * null.
 *
 * #9020 (2026-12-07): #8192, a `needs-session` conflict hand-off, was closed as completed with the
 * comment "**Already shipped:** #8129 merged 2026-11-24 as 0be1f7682". #8129 merged two weeks
 * before the close, far outside `CLOSE_WINDOW_MS`, so `finalSliceBy` could not see it, and the
 * relay filed a capture (twice: #9013 and #9014) for work a clear-path judge had just found fully
 * built. The person closing it had already said so; this reads what they said.
 *
 * What counts as the closing comment, and why each limit is there:
 *   - Written within `CLOSE_WINDOW_MS` of the close, before or after it. `gh issue close --comment`
 *     posts in either order (#8192's came a second after the close).
 *   - By a repo member or one of this repo's bots (`trustedComment`). The repo is public, and a
 *     stranger's "already shipped #1" must not make a real remainder disappear.
 *   - Says shipped AND cites a PR or a commit. A bare "done" is not evidence of where it landed.
 *     The claim has to be about the whole issue: not negated, and not one slice of a sliced close
 *     (`wholeIssueShipCites`, #9204).
 *   - No trusted comment in that window names work left (`statesRemainder`): "shipped in #9001;
 *     next slice: the stop leg" still relays, and so does "Shipped in #9001." followed a few
 *     seconds later by "Next slice: the stop leg." (#9144: the first version read only the one
 *     comment that said shipped, so a remainder in its neighbour was lost). Trusted only, for the
 *     same reason as the shipped side: a stranger's comment never decides a member's close.
 *
 * Pure: reads `issue.timeline`, like `finalSliceBy`.
 */
export function shippedCloseCites(issue) {
  const timeline = issue?.timeline;
  if (!Array.isArray(timeline)) return null;
  const closedMs = Date.parse(String(issue.closedAt ?? ""));
  if (!Number.isFinite(closedMs)) return null;
  const near = timeline.flatMap((row) => {
    if (row?.event !== "commented" || !trustedComment(row)) return [];
    const atMs = Date.parse(String(row.created_at ?? ""));
    if (!Number.isFinite(atMs) || Math.abs(atMs - closedMs) > CLOSE_WINDOW_MS) return [];
    const body = String(row.body ?? "").replace(HTML_COMMENT, " ");
    return OWN_RECEIPT.test(body) ? [] : [body];
  });
  if (near.some(statesRemainder)) return null;
  const sliced = near.some((body) => SLICE_WORD.test(body));
  const nothingLeft = near.some(
    (body) => body.search(NOTHING_LEFT) >= 0 || body.search(NO_PICKUP) >= 0,
  );
  for (const body of near) {
    const cited = wholeIssueShipCites(body, { sliced: sliced && !nothingLeft });
    if (cited) return cited;
  }
  return null;
}

/**
 * The PR or commit one comment says the WHOLE issue shipped in, or null. #9204: matching the
 * shipped phrase anywhere let three kinds of sentence through, and the remainder deny-list caught
 * none of them, so each cleared a real remainder:
 *   - negated: "not shipped as the block had recorded", "never shipped in #9001";
 *   - one slice of a sliced close: "Slice 1 landed as #9001; the stop leg comes in a follow-up",
 *     "Shipped in #9001. Slice 3 is blocked on #9002". When `sliced`, a claim counts only if its
 *     own sentence calls the slice the last one (`FINAL_SLICE`); the caller drops `sliced` when a
 *     trusted comment near the close already says nothing is left;
 *   - the citation was the comment's first `#N`, not the claim's. It is now the first one after the
 *     claim on its line, else the first one before it in its sentence ("#9001 already shipped").
 */
function wholeIssueShipCites(body, { sliced }) {
  for (const claim of body.matchAll(SHIPPED_TEXT)) {
    const before = body.slice(0, claim.index);
    const after = body.slice(claim.index);
    const lead = SENTENCE_HEAD.exec(before)?.[0] ?? "";
    if (NEGATED_LEAD.test(lead.replace(EMPHASIS, ""))) continue;
    const sentence = lead + (SENTENCE_TAIL.exec(after)?.[0] ?? "");
    if (sliced && !FINAL_SLICE.test(sentence)) continue;
    const cited = CITATION.exec(LINE_TAIL.exec(after)?.[0] ?? "") ?? CITATION.exec(lead);
    if (cited) return cited[0];
  }
  return null;
}

/**
 * Decide what to relay. Pure: no network, no disk, no clock.
 *
 * Oldest close first, for the same reason `routeReceipts` drains oldest first — the remainder that
 * has been invisible longest is the one whose silence has cost the most. Deduped against the open
 * titles the router already pages for the receipt sweep, so a relay that is still open is never
 * filed twice even if the source issue's label write failed.
 *
 * @param deps { closedWithRemainder: [{ number, title, labels, closedAt, stateReason }],
 *               openIssueTitles, relayFrom, relayCap, backfill }
 * @returns Intent[] — `[]` means nothing was dropped, which is the correct answer on most pushes.
 */
export function routeRelay(deps = {}) {
  const {
    closedWithRemainder = [],
    openIssueTitles = [],
    relayFrom = RELAY_FROM,
    relayCap = RELAY_CAP,
    backfill = false,
  } = deps;
  const queued = new Set(openIssueTitles);
  const dropped = [];
  const built = [];
  for (const issue of closedWithRemainder) {
    if (cheapReason(issue, { relayFrom, backfill })) continue;
    const builtBy = finalSliceBy(issue);
    const cited = builtBy ? `#${builtBy}` : shippedCloseCites(issue);
    if (cited) {
      built.push({ issue, builtBy, cited });
      continue;
    }
    const title = relayTitle(issue.number, issue.title);
    if (queued.has(title)) continue;
    queued.add(title);
    dropped.push({ ...issue, relayTitle: title });
  }
  dropped.sort((a, b) => String(a.closedAt ?? "").localeCompare(String(b.closedAt ?? "")));
  const batch = dropped.slice(0, relayCap);
  if (dropped.length > batch.length) {
    // stderr only — stdout carries machine-read output on some call paths, the same rule the
    // dispatch ceiling and the receipt reconcile follow.
    console.error(
      `::notice::relay — carrying ${batch.length} of ${dropped.length} dropped remainder(s) this ` +
        `tick (cap ${relayCap}); the rest drain on later pushes, oldest close first.`,
    );
  }
  const relays = batch.map((issue) => ({
    kind: "relay-remainder",
    source: issue.number,
    sourceTitle: issue.title,
    title: issue.relayTitle,
    labels: relayLabels(issue.labels),
    clearLabels: remainderLabels(issue.labels),
    body: relayBody(issue),
    sourceComment: sourceCommentBody(issue),
  }));
  // Same ceiling, its own count: a clear is two writes, and an exemption past the cap is simply
  // read again next tick — the cost this fixes, paid once more, never a remainder lost.
  // `builtBy` is the closing PR (#6888); null means the closing comment said it shipped (#9020).
  const clears = built.slice(0, relayCap).map(({ issue, builtBy, cited }) => ({
    kind: "relay-clear-built",
    source: issue.number,
    builtBy,
    cited,
    clearLabels: remainderLabels(issue.labels),
    sourceComment: builtBy
      ? builtCommentBody(issue, builtBy)
      : shippedCloseCommentBody(issue, cited),
  }));
  return [...relays, ...clears];
}

/** Every intent kind this file plans and `executeRelay` carries out — what the router dispatches on. */
export const RELAY_KINDS = new Set(["relay-remainder", "relay-clear-built"]);

/**
 * The relay issue's body, in the house capsule grammar (docs/ISSUES.md).
 *
 * It deliberately QUOTES NOTHING from the source thread. The remainder is written by a build
 * session in prose whose shape nobody pinned, so any parse of it would be a guess that reads as a
 * quotation — and a confidently wrong restatement of the ask is worse for a zero-context puller
 * than a link to the real thing. So: name the one fact that is certain (a remainder was recorded and
 * nobody built it), point at where it is written, and say what has to happen before anyone pulls it.
 */
export function relayBody(issue) {
  const n = issue.number;
  const closed = String(issue.closedAt ?? "").slice(0, 10);
  const carried = carriedList(issue.labels);
  return [
    `**The remainder of #${n} was never built — relayed here so it is pullable again.**`,
    "",
    "| | |",
    "|---|---|",
    `| **Status** | relayed from #${n}, closed ${closed} still carrying ${carried} |`,
    `| **Source** | #${n} — ${String(issue.title ?? "").slice(0, 120)} |`,
    `| **Size** | unknown until #${n}'s remainder is read — size it before flipping \`ready\` |`,
    "",
    `- #${n} shipped a slice and closed with its remainder still marked, so no puller could see it:`,
    "  every automated puller reads open issues only (`pullable()`, `scripts/moneypenny/labels.mjs`).",
    `- The remainder itself is written on #${n}'s thread, by the session that sliced it. Read that`,
    "  first — this issue carries the pointer, deliberately not a restatement of it.",
    "- **In Backlog on purpose.** Nothing builds this until someone sizes the remainder and applies",
    "  `ready`; close it instead if the work actually landed and the label was just left behind.",
    "",
    `Picture: waived — a relay capture; the remainder's own story is on #${n}.`,
    "",
    `Done when: the remainder of #${n} is built, re-filed with its own criteria, or closed with a`,
    "one-line reason saying where it landed.",
    "",
    FOOTER,
  ].join("\n");
}

/** `` `next-slice` + `needs-session` `` — how both bodies name what the source issue was carrying. */
const carriedList = (labels) =>
  remainderLabels(labels)
    .map((l) => `\`${l}\``)
    .join(" + ");

/** The receipt on the closed issue — the permanent record that the remainder moved, since the relay
 *  also takes the remainder label off (that removal is what keeps the sweep idempotent, so the
 *  comment has to be the thing that survives). */
export function sourceCommentBody(issue) {
  const carried = carriedList(issue.labels);
  return [
    `📨 **Remainder relayed** — this issue closed still carrying ${carried}, which meant the`,
    "remainder recorded above was invisible to every puller (they read open issues only). It now has",
    "its own issue, in Backlog, linked back here.",
    "",
    `${carried} removed from this issue: it is no longer where the remainder lives, and leaving it`,
    "would relay the same remainder again on the next push.",
    "",
    FOOTER,
  ].join("\n");
}

/** The receipt for a remainder the closing PR built (#6888). Worded so `statesRemainder` never reads
 *  it as work left, should anyone put the label back. */
export function builtCommentBody(issue, builtBy) {
  const carried = carriedList(issue.labels);
  return [
    `🧹 **Remainder label cleared** — #${builtBy} merged saying it closes #${issue.number}, and this`,
    `issue closed a moment later, so #${builtBy} was the last slice. ${carried}, left behind when it`,
    "shipped, is removed now so the relay stops re-checking this issue on every push.",
    "",
    "If work is in fact left, re-file it as its own issue with a link back here.",
    "",
    FOOTER,
  ].join("\n");
}

/** The receipt for an issue closed as already shipped (#9020). Same wording rule as
 *  `builtCommentBody`: nothing in it reads as work left. */
export function shippedCloseCommentBody(issue, cited) {
  const carried = carriedList(issue.labels);
  return [
    `🧹 **Remainder label cleared** — #${issue.number} was closed with a comment saying the work`,
    `already shipped (${cited}), so there is nothing to relay. ${carried}, left on at the close, is`,
    "removed now so the relay stops re-checking this issue on every push.",
    "",
    "If work is in fact left, re-file it as its own issue with a link back here.",
    "",
    FOOTER,
  ].join("\n");
}

/**
 * Read the closed issues that still carry a remainder. REST on the core bucket and paged, never
 * `gh issue list --json` (which compiles to GraphQL — gh.mjs's header has the day that cost us the
 * whole hour). One query per remainder label, because REST's `labels=` is an AND.
 *
 * FAIL CLOSED, like `gatherDeps` itself: a read that throws must never look like "nothing was
 * dropped", which is this lane's whole failure mode in miniature. Retried first, like `gatherDeps`
 * too: one GitHub 500 here took a whole `route` tick down (#5354), and a pause would have done.
 */
export function gatherRelayDeps({
  read = ghRestAll,
  labels = REMAINDER_LABELS,
  sleep = sleepSync,
  relayFrom = RELAY_FROM,
  backfill = false,
} = {}) {
  const byNumber = new Map();
  for (const label of labels) {
    const path = `issues?state=closed&labels=${encodeURIComponent(label)}`;
    for (const row of withRetry(() => read(path), { sleep })) {
      if (row.pull_request) continue;
      byNumber.set(row.number, {
        number: row.number,
        title: row.title,
        labels: labelNames(row.labels),
        closedAt: row.closed_at,
        stateReason: row.state_reason,
        state: row.state,
      });
    }
  }
  // The timeline only for an issue every cheaper rule would relay — one page per real candidate,
  // which on a normal push is none. `finalSliceBy` reads it. An issue it exempts is read ONCE: the
  // same tick plans `relay-clear-built`, which takes the remainder label off, so the next tick's
  // label query no longer lists it (#6888 — before that, every exemption was re-read every push).
  for (const issue of byNumber.values()) {
    if (cheapReason(issue, { relayFrom, backfill })) continue;
    const rows = withRetry(() => read(`issues/${issue.number}/timeline`), {
      sleep,
    });
    issue.timeline = rows.map(trimTimelineRow);
  }
  return [...byNumber.values()];
}

/** Only the fields `finalSliceBy` and `shippedCloseCites` read — a timeline row carries a whole
 *  actor and issue object. A comment keeps who wrote it, so `trustedComment` can judge it. */
const trimTimelineRow = (row) => {
  const pr = row?.source?.issue;
  const commented = row?.event === "commented";
  return {
    event: row?.event,
    created_at: row?.created_at,
    body: commented ? row.body : undefined,
    author_association: commented ? row.author_association : undefined,
    user: commented && row.user ? { type: row.user.type } : undefined,
    source: pr
      ? {
          issue: {
            number: pr.number,
            body: pr.body,
            pull_request: pr.pull_request ? { merged_at: pr.pull_request.merged_at } : undefined,
          },
        }
      : undefined,
  };
};

/**
 * Carry out one relay: open the issue, receipt the source, then take the remainder label off.
 *
 * THAT ORDER IS THE IDEMPOTENCY. The label removal is what stops the next push relaying the same
 * remainder, so it goes LAST — a failure anywhere earlier leaves the source untouched and the sweep
 * simply retries, where removing first would drop the remainder on the floor for good. A relay
 * issue that got filed before a later step failed is caught by the title dedupe instead.
 *
 * ONE SWEEP AT A TIME, AND ONLY IF THE LABEL IS STILL ON (#9020). A push sweep and a `scan`
 * dispatch run in separate concurrency groups, so two of them can plan the same relay from reads
 * taken before either wrote: #8192's remainder was filed as #9013 and again as #9014, four seconds
 * apart. The fix is the one the asks already use (`withAskLease`, assignments.mjs): take the
 * issue's lease, then re-read the source's labels under it. A sweep that planned from a stale read
 * finds the remainder label gone, because the sweep before it removed that label before letting
 * the lease go, and writes nothing. The re-read also covers the by-hand CLI, which takes no lease.
 *
 * Lives here rather than in `index.mjs`'s `executeOne` so the CLI below needs no import of the
 * router (which imports this file — the cycle that would be). The router's branch delegates here.
 */
export function executeRelay(
  intent,
  { run = sh, ensure = ensureLabel, read = ghRest, lease = null } = {},
) {
  return withAskLease(intent.source, lease, () => {
    const now = labelNames(withRetry(() => read(`issues/${intent.source}`))?.labels);
    if (!intent.clearLabels.some((l) => now.includes(l))) {
      return `· #${intent.source} — another sweep already ${intent.kind === "relay-remainder" ? "relayed" : "cleared"} its remainder`;
    }
    if (intent.kind === "relay-clear-built") return executeClearBuilt(intent, run);
    return fileRelay(intent, run, ensure);
  });
}

/** The relay's three writes, in the order the comment on `executeRelay` explains. */
function fileRelay(intent, run, ensure) {
  for (const name of intent.labels) ensure(LABELS_BY_NAME.get(name) ?? { name });
  const url = run("gh", [
    "issue",
    "create",
    "--title",
    intent.title,
    "--body",
    intent.body,
    "--label",
    intent.labels.join(","),
  ]);
  run("gh", [
    "issue",
    "comment",
    String(intent.source),
    "--body",
    `${intent.sourceComment}\n\nRelayed to ${url}`,
  ]);
  for (const name of intent.clearLabels) {
    run("gh", ["issue", "edit", String(intent.source), "--remove-label", name]);
  }
  return `📨 relayed #${intent.source}'s remainder → ${url}`;
}

/** A remainder the closing PR built: receipt the issue, then take the label off. Receipt first for
 *  the same reason as a relay — a failed removal leaves the label, so the next tick re-plans this
 *  and at worst posts the receipt twice, where removing first could leave no record of why. */
function executeClearBuilt(intent, run) {
  run("gh", ["issue", "comment", String(intent.source), "--body", intent.sourceComment]);
  run("gh", [
    "issue",
    "edit",
    String(intent.source),
    "--remove-label",
    intent.clearLabels.join(","),
  ]);
  return intent.builtBy
    ? `🧹 cleared ${intent.clearLabels.join(" + ")} from #${intent.source} — #${intent.builtBy} built it`
    : `🧹 cleared ${intent.clearLabels.join(" + ")} from #${intent.source} — closed as already shipped (${intent.cited})`;
}

/** The registry keyed by name, so `executeRelay` upserts a label with its real color/description
 *  instead of letting GitHub auto-create a grey one (labels.mjs's `ensureLabel` header). */
const LABELS_BY_NAME = new Map(Object.values(LABELS).map((l) => [l.name, l]));

/** `--list` / `--apply`, for the historical queue a push tick deliberately leaves alone. */
function main(argv = process.argv.slice(2)) {
  const backfill = argv.includes("--backfill");
  const apply = argv.includes("--apply");
  const limitArg = argv.indexOf("--limit");
  const relayCap = limitArg >= 0 ? Number(argv[limitArg + 1]) : Number.POSITIVE_INFINITY;
  const intents = routeRelay({
    closedWithRemainder: gatherRelayDeps({ backfill }),
    openIssueTitles: ghRestAll("issues?state=open").map((i) => i.title),
    backfill,
    relayCap,
  });
  if (!intents.length) {
    console.log(
      `· nothing to relay${backfill ? "" : ` (closes before ${RELAY_FROM} need --backfill)`}`,
    );
    return;
  }
  console.log(
    `${intents.length} dropped remainder(s)${apply ? "" : " — nothing written (--list)"}:`,
  );
  for (const i of intents) {
    console.log(`  #${i.source} → ${i.title ?? `clear the label, shipped as ${i.cited}`}`);
  }
  if (!apply) {
    console.log("\nRun again with --apply to file them, oldest close first.");
    return;
  }
  for (const i of intents) console.log(executeRelay(i));
}

if (isMain(import.meta.url)) main();
