// PROJECTS V2 WANTED CARD — which column an issue's card belongs in, and which field values it
// carries, split out of projects-sync.mjs (a pure move, no behaviour change). `wantedCard` feeds `statusForIssue`
// (projects.mjs) everything its rule reads; the open-PR and open-sub-issue reads behind it live here
// too. Shared by the one-issue sync and the reconcile sweep so the two can never disagree;
// projects-sync.mjs re-exports every public name, so no caller's import moved.
import { withOpenSubIssues } from "./admission.mjs";
import { missingDecisionCallout } from "./decision-callout.mjs";
import { ghRestAll } from "./gh.mjs";
import { labelNames } from "./labels.mjs";
import { openPrsByIssue, platterClosesByIssue } from "./pr-issues.mjs";
import { isBacklogCandidate, isStartedPlan, statusForIssue, subIssueCounts } from "./projects.mjs";
import { wantedCardFields } from "./projects-fields.mjs";
import { liveRole, readSeatRegistry } from "./projects-role.mjs";

/**
 * The column one open or closed issue (a REST row) belongs in — `statusForIssue` fed with
 * everything the rule reads, or null for a card the board never carries (`isBacklogCandidate`).
 * Shared by the one-issue sync and the reconcile sweep so the two can never disagree.
 *
 * `context` carries the reads beyond the issue's own row, each optional:
 *   columns          — the live board's option names (the rename window, `statusForIssue`)
 *   openSubIssuesOf  — issue → its open sub-issues `[{number, labels}]`, undefined when unread
 *   prMaps           — () => {boardedOn, openPrOn}: the open-PR reads (`platterClosesByIssue`,
 *                      `openPrsByIssue`). Asked only for a card that would otherwise read Ready —
 *                      the only column those two checks can move — so a sync that lands anywhere
 *                      else costs no PR list.
 */
export function wantedColumn(issue, context = {}) {
  return wantedCard(issue, context)?.status ?? null;
}

/**
 * `wantedColumn` with the reads behind it (#6871 slice 3): `{status, decisionCalloutMissing,
 * boardedOn, namedByOpenPr}`, or null for a card the board never carries. The extras are what the
 * "Waiting on" field needs to name who acts next, so it and the column come from ONE evaluation of
 * the rule and cannot disagree. `boardedOn` / `namedByOpenPr` are undefined unless the card read
 * Ready first (the only column those two checks can move).
 */
export function wantedCard(issue, { columns, openSubIssuesOf, prMaps } = {}) {
  const labels = labelNames(issue?.labels);
  if (!isBacklogCandidate({ labels })) return null;
  const decisionCalloutMissing = missingDecisionCallout({ labels, body: issue?.body });
  const base = {
    number: issue?.number,
    state: issue?.state ?? "open",
    labels,
    decisionCalloutMissing,
    subIssues: subIssueCounts(issue),
    openSubIssues: openSubIssuesOf?.(issue),
    blockedBy: Number(issue?.issue_dependencies_summary?.blocked_by) || 0,
    ...(columns?.length ? { columns } : {}),
  };
  const status = statusForIssue(base);
  if (status !== "Ready" || !prMaps) return { status, decisionCalloutMissing };
  const { boardedOn, openPrOn } = prMaps();
  const namedByOpenPr = Boolean(openPrOn?.has(Number(issue?.number)));
  return {
    status: statusForIssue({ ...base, boardedOn, namedByOpenPr }),
    decisionCalloutMissing,
    boardedOn,
    namedByOpenPr,
  };
}

/**
 * The open-PR reads as `{boardedOn, openPrOn}` from ONE `pulls?state=open` list, memoized —
 * FAIL-OPEN to empty maps, as `readBoarded` and the sweep's own open-PR read already are: the
 * board is a display, and a card left in Ready for one sweep costs less than a red sync.
 */
export function openPrMaps({ read = () => ghRestAll("pulls?state=open"), log = console.log } = {}) {
  let maps;
  return () => {
    if (maps) return maps;
    try {
      const rows = read() ?? [];
      maps = { boardedOn: platterClosesByIssue(rows), openPrOn: openPrsByIssue(rows) };
    } catch (err) {
      log(
        `::warning::the open PRs could not be read — Ready is not screened for open or boarded PRs this run: ${String(err?.message).slice(0, 200)}`,
      );
      maps = { boardedOn: new Map(), openPrOn: new Map() };
    }
    return maps;
  };
}

/**
 * One issue's open sub-issues, read only for a started plan (one REST call; `withOpenSubIssues`,
 * admission.mjs, the read the started-plan cap makes) — undefined for anything else, and on a
 * failed read, which keeps the plan's seat exactly as the cap does.
 */
export function readOpenSubIssuesOf(issue, readAll = ghRestAll) {
  const labels = labelNames(issue?.labels);
  if (!isStartedPlan({ labels, subIssues: subIssueCounts(issue) })) return undefined;
  return withOpenSubIssues({ ...issue, labels }, readAll).openSubIssues;
}

/**
 * `wantedCardFields` with Role checked against the live field's options (`liveRole`): a seat whose
 * option the sweep has not added yet leaves the card's Role alone instead of failing the sync.
 * Shared by the one-issue sync and the sweep.
 */
export function wantedLiveFields(issue, card, roleField) {
  const wanted = wantedCardFields(issue, card, roleField ? { seats: readSeatRegistry() } : {});
  if (!roleField) return wanted;
  const { role, ...rest } = wanted;
  const live = liveRole(
    role,
    (roleField.options ?? []).map((o) => o.name),
  );
  return live === undefined ? rest : { ...rest, role: live };
}
