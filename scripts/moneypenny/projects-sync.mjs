#!/usr/bin/env node
// PROJECTS V2 SYNC — #3818 slice B, part 2. Keeps one issue's Status column current on the
// "Skynet Capital — Orchestration" project as its labels/state change: adds it to the board if
// it isn't there yet, then sets Status per `statusForIssue()`'s rule (scripts/moneypenny/projects.mjs).
//
// Needs GH_TOKEN = Eric's PROJECTS_PAT (same as projects-setup.mjs) — the App token still has no
// path to a personal-account project, so this can't ride the App identity like the rest of
// Moneypenny does. The repo is public, so the same PAT reads issue data fine too; no second token.
//
// "In Progress" comes from the `in-progress` LABEL (#3960, 2026-09-30), not from linked PRs: this
// script still never reads timeline cross-references, and a live session's PR auto-merges within
// minutes anyway. The claim lanes and `/work-issues` apply the label when a build starts and take
// it off at the end; the stall audit clears one left 6h quiet. Since it is a label, adding or
// removing it is an `issues` labeled/unlabeled event — the trigger this job already runs on. One
// caveat: an event a workflow's own GITHUB_TOKEN causes starts no new run, so a label written by
// a GITHUB_TOKEN step shows on the board at that issue's next event, not instantly.
//
//   GH_TOKEN=<eric's PAT> node scripts/moneypenny/projects-sync.mjs <issue-number>
//
// Run via moneypenny-events.yml's `sync-project` job, on issue labeled/unlabeled/closed/reopened.
// `syncIssue` is exported so projects-backfill.mjs (the #3818 consolidation pass) can reuse the
// same add/Status/Horizon glue across every open issue in one run, instead of re-deriving it.
//
// #3954: the board add is add-or-find (`resolveBoardItem`), because `gh project item-add` fails on
// an issue that is already an item — so every sync after an issue's first one went red until now.
//
// #3914: every `gh project` call here goes through `ghProject`, because gh reports any non-NOT_FOUND
// owner-lookup failure as the bare string `unknown owner type` — see projects.mjs's block above
// `MASKED_OWNER_FAILURE` for the reproduction and why that string is never a real classification.
//
// #4213: a rate-limit refusal is classified against the budget GraphQL itself reports, not REST's
// stale mirror — a burst of concurrent runs being throttled is ridden out, only a spent hour fails.
//
// #4183: the three board-wide reads are per-RUN constants, not per-issue ones — see
// `createBoardContext`. They used to run once per `syncIssue` call, which was free for the
// one-issue job this file is named for and a 9,000-point bill when projects-backfill.mjs calls it
// ninety times in five minutes.
//
// #4439: and for the one-issue job the whole-board read was never free either — ~400 points a run
// meant a dozen `issues` events spent the PAT's hour, with `main` red behind them. `itemsFor` asks
// GitHub about the issue instead of about the board, and only a caller already holding a board list
// (a sweep) uses one.
import { isMain } from "../is-main.mjs";
import { missingDecisionCallout } from "./decision-callout.mjs";
import { ghRateLimit, ghRest, isTransientGhError, sh, withRetry } from "./gh.mjs";
import {
  boardSyncSkip,
  findBoardItem,
  IN_COLUMN_SINCE,
  isBacklogCandidate,
  isRateLimitExhausted,
  isRetryableRestError,
  KIND,
  ROLE,
  resolveBoardItem,
  SYNCED_PRIORITY,
  WAITING_ON,
} from "./projects.mjs";
import {
  addIssueToBoardFromGh,
  createSingleSelectField,
  ghProject,
  PROJECT_NUMBER,
  readBoardItemsFromGh,
  readFieldsFromGh,
  readIssueItemsFromGh,
  readProjectFromGh,
  readProjectShapeFromGh,
  writeStatusOptions,
} from "./projects-board-io.mjs";
import { planCardFields } from "./projects-fields.mjs";
import { syncPriority } from "./projects-priority-sync.mjs";
import { report } from "./projects-sync-report.mjs";
import {
  openPrMaps,
  readOpenSubIssuesOf,
  wantedCard,
  wantedColumn,
  wantedLiveFields,
} from "./projects-wanted-column.mjs";

// The `gh` reads and writes moved to projects-board-io.mjs, the column rule to
// projects-wanted-column.mjs and the Priority write routes to projects-priority-sync.mjs; every public
// name is re-exported here so callers (projects-setup, projects-reconcile, the specs) keep importing
// from this module.
export {
  addIssueToBoardFromGh,
  createSingleSelectField,
  openPrMaps,
  readBoardItemsFromGh,
  readIssueItemsFromGh,
  readOpenSubIssuesOf,
  readProjectShapeFromGh,
  syncPriority,
  wantedCard,
  wantedColumn,
  wantedLiveFields,
  writeStatusOptions,
};

function findField(fieldList, name) {
  return fieldList.find((f) => f.name === name);
}

function optionByName(field, name) {
  return (field.options ?? []).find((o) => o.name === name);
}

/**
 * THE PER-RUN CONSTANTS, READ ONCE. #4183: the project's id, its field/option ids, and the board's
 * item list are the same for every issue a single process syncs — nothing but our own adds changes
 * them mid-run, and `noteAdded` folds those in. `syncIssue` re-read all three on every call, which
 * cost nothing noticeable for the one-issue `sync project status` job but spent Eric's entire
 * 5,000-point GraphQL hour when projects-backfill.mjs called it once per open issue (the item-list
 * page alone is priced at ~100 points by node count).
 *
 * LAZY ON PURPOSE. A sync that exits before it needs the board — a `ci-failure` tracker is not a
 * backlog candidate — must still spend zero GraphQL, which it cannot do if the constructor reads.
 *
 * The three readers are injected so the memoization is provable without a network call; the defaults
 * are the real `gh project` calls. A caller that wants today's per-issue behaviour simply builds a
 * fresh context per issue — the default when `syncIssue` is given no `board`.
 */
export function createBoardContext({
  readItems = readBoardItemsFromGh,
  readFields = readFieldsFromGh,
  readProject = readProjectFromGh,
  readIssueItems = readIssueItemsFromGh,
  log = console.log,
} = {}) {
  let items;
  let fields;
  let project;

  const readAllItems = ({ refresh = false } = {}) => {
    if (refresh || !items) items = readItems();
    return items;
  };

  return {
    items: readAllItems,
    /**
     * The candidate items for ONE issue, charged at the cheapest source that can answer (#4439).
     * A list this context has already read answers for free, which is the whole-backlog sweep's
     * path and #4183's fix unchanged; otherwise GitHub is asked about this issue alone — ~1 point
     * against the ~400 a board page costs, and the events lane's entire bill.
     *
     * A failed lookup FALLS BACK to the whole-board read rather than failing the sync: this is a
     * cost optimisation, and a cost optimisation that invents a new way to fail `main` has made
     * things worse. An exhausted quota is the one failure that propagates — a board read cannot
     * succeed where this just didn't, and `runThroughRateLimit` has already had its say.
     */
    itemsFor(issue) {
      if (items) return items.items ?? [];
      try {
        return readIssueItems(issue);
      } catch (err) {
        const text = `${err?.stderr ?? ""} ${err?.message ?? ""}`;
        if (isRateLimitExhausted(text)) throw err;
        log(
          `per-issue board lookup failed (${text.replace(/\s+/g, " ").trim().slice(0, 200)}) — ` +
            "falling back to the whole-board read (#4439)",
        );
        return readAllItems().items ?? [];
      }
    },
    /**
     * Always asks GitHub about this issue alone, never a held list (#6775): the re-check after a
     * sibling's add, which a cached or lagging whole-board list is exactly what failed to show.
     */
    issueItems(issue) {
      return readIssueItems(issue);
    },
    fields({ refresh = false } = {}) {
      if (refresh || !fields) fields = readFields();
      return fields;
    },
    project() {
      project ??= readProject();
      return project;
    },
    /**
     * Fold an item this process just added into the cached list, so the board we hold stays true
     * without paying for another `item-list`. A no-op before the list has been read — there is no
     * cache to keep honest yet, and inventing one would hide a later read's real answer.
     */
    noteAdded(item) {
      if (items && item) items.items = [...(items.items ?? []), item];
    },
  };
}

/**
 * The issue's own REST read, with the same bounded backoff every `gh project` call here already has
 * (#4182). `ghRest` shells to curl, whose 5xx wording `isTransientGhError` never matched, so a single
 * GitHub 502 on this read failed the issue outright — once in the events lane, a dozen times in one
 * backfill. 5xx and network blips only: a rate-limit 403/429 still fails at once, by design.
 * `read`/`sleep` are injected so the retry is provable without a network call.
 */
export function readIssue(issueNumber, { read = ghRest, sleep } = {}) {
  return withRetry(() => read(`issues/${issueNumber}`), {
    isTransient: isRetryableRestError,
    ...(sleep ? { sleep } : {}),
  });
}

// ── Priority (#6871 slice B1) ────────────────────────────────────────────────────────────────────
// The decision is projects-priority.mjs's `planPriority`, applied by projects-priority-sync.mjs's
// `syncPriority`; this is the label write that applies a drag.

const REPO = process.env.GITHUB_REPOSITORY ?? "ejclark/skynet-capital";

/** A label write over REST (the core bucket), retried on GitHub's 5xx like every call here. */
function ghLabel(argv) {
  return withRetry(() => sh("gh", argv), { isTransient: isTransientGhError });
}

/**
 * Adds the issue to the board if it isn't there yet, sets Status when it differs, sets Priority
 * from the labels (or carries a drag back to them, `syncPriority`), and sets Horizon only when the
 * caller supplies one — Horizon is a sequencing judgment, so a plain per-issue sync call with no
 * `horizon` leaves it untouched rather than guessing.
 *
 * Returns `{skipped}` for a non-candidate (e.g. a `ci-failure` tracker), `{status, horizon, added,
 * priority}` otherwise (`added` false = it was already an item). Throws loudly on any GitHub-side
 * surprise — never a silent partial write.
 *
 * `board` is a `createBoardContext()` the caller may share across many issues (#4183); left out, it
 * makes its own, which is the one-issue `sync project status` job's behaviour unchanged.
 */
export function syncIssue(
  issueNumber,
  {
    horizon,
    board = createBoardContext(),
    context = oneIssueContext(),
    today = new Date().toISOString().slice(0, 10),
  } = {},
) {
  const issue = readIssue(issueNumber);
  const labels = (issue.labels ?? []).map((l) => l.name);

  if (!isBacklogCandidate({ labels })) {
    return { skipped: true, reason: "not a backlog candidate" };
  }

  const decisionCalloutMissing = missingDecisionCallout({ labels, body: issue.body });

  // Add-or-find, never add-and-hope: `item-add` errors on an issue that is already an item, and
  // every sync after an issue's first one hits exactly that (#3954). The board list we already hold
  // answers that common case for free (#4183), and only a miss pays for the add.
  const { item, added } = resolveBoardItem({
    issueUrl: issue.html_url,
    cachedItems: board.itemsFor(issue),
    addItem: () => addIssueToBoardFromGh({ projectId: board.project().id, issue }),
    lookupItems: () => board.issueItems(issue),
    listItems: () => board.items({ refresh: true }),
  });
  if (added) board.noteAdded(item);

  const fieldList = board.fields();
  const project = board.project();
  // The live board's own column names (#4393 slice 4): a rule that names a column the field does
  // not carry yet falls back rather than failing the sync — see `statusForIssue`'s `columns`.
  const columns = (findField(fieldList, "Status")?.options ?? []).map((o) => o.name);
  const card = wantedCard(issue, { ...context, columns });
  const status = card.status;

  const setSingleSelect = (fieldName, optionName) => {
    const field = findField(fieldList, fieldName);
    if (!field)
      throw new Error(
        `no "${fieldName}" field found on project #${PROJECT_NUMBER} — has setup run?`,
      );
    const option = optionByName(field, optionName);
    if (!option) {
      const have = (field.options ?? []).map((o) => o.name).join(", ");
      throw new Error(`${fieldName} field has no "${optionName}" option (has: ${have})`);
    }
    ghProject([
      "item-edit",
      "--id",
      item.id,
      "--field-id",
      field.id,
      "--project-id",
      project.id,
      "--single-select-option-id",
      option.id,
    ]);
  };

  const setValue = (fieldName, flag, value) => {
    const { id } = findField(fieldList, fieldName);
    ghProject([
      "item-edit",
      "--id",
      item.id,
      "--field-id",
      id,
      "--project-id",
      project.id,
      ...(flag ? [flag, value] : ["--clear"]),
    ]);
  };
  const setText = (fieldName, text) => setValue(fieldName, "--text", text);

  // Kind, "Waiting on" and "In this column since" (#6871 slice 3). A closed card keeps its Kind,
  // gets the day (Done is a column too) and has its "Waiting on" cleared; a field setup has not
  // made yet is skipped, not an error. The day is
  // written BEFORE Status (projects-fields.mjs header): a failed Status write then re-writes both.
  const closed = status === "Done";
  const roleField = findField(fieldList, ROLE);
  const present = {
    [IN_COLUMN_SINCE]: Boolean(findField(fieldList, IN_COLUMN_SINCE)),
    [KIND]: !closed && Boolean(findField(fieldList, KIND)),
    [WAITING_ON]: Boolean(findField(fieldList, WAITING_ON)),
    [ROLE]: !closed && Boolean(roleField),
  };
  const fieldWrites = planCardFields({
    have: item,
    // A closed card keeps its Kind and Role, but nothing waits on anyone: "Waiting on" is cleared.
    wanted: closed ? { waitingOn: "" } : wantedLiveFields(issue, card, roleField),
    status,
    today,
    present,
  });
  const writeCardField = (w) => {
    if (w.kind === "select") setSingleSelect(w.field, w.value);
    else if (w.kind === "date") setValue(w.field, "--date", w.value);
    else if (w.kind === "text") setText(w.field, w.value);
    else setValue(w.field, null);
  };
  for (const w of fieldWrites.filter((x) => x.kind === "date")) writeCardField(w);

  // The card's own Status rides on both reads (the board list, and since #6871 slice 2 the
  // per-issue lookup too), so an unchanged Status is not rewritten — a sweep filling Priority
  // would otherwise pay a third mutation per card, and every label event a needless write.
  if (item.status !== status) setSingleSelect("Status", status);
  if (horizon) setSingleSelect("Horizon", horizon);
  for (const w of fieldWrites.filter((x) => x.kind !== "date")) writeCardField(w);
  const labelsPath = `repos/${REPO}/issues/${issue.number}/labels`;
  const priority = syncPriority({
    issue,
    item,
    fresh: added,
    ready: Boolean(findField(fieldList, SYNCED_PRIORITY)),
    io: {
      readFresh: () => {
        try {
          return findBoardItem(board.issueItems(issue), issue.html_url);
        } catch (err) {
          if (isRateLimitExhausted(`${err?.stderr ?? ""} ${err?.message ?? ""}`)) throw err;
          return undefined;
        }
      },
      setPriority: (name) => setSingleSelect("Priority", name),
      setRecord: (text) => setText(SYNCED_PRIORITY, text),
      addLabel: (name) => ghLabel(["api", "-X", "POST", labelsPath, "-f", `labels[]=${name}`]),
      removeLabel: (name) =>
        ghLabel(["api", "-X", "DELETE", `${labelsPath}/${encodeURIComponent(name)}`]),
    },
  });

  return {
    status,
    horizon: horizon ?? null,
    added,
    decisionCalloutMissing,
    priority,
    fields: fieldWrites,
    parent: localParentOf(issue),
  };
}

/**
 * The parent issue's number when the parent lives in THIS repo, else null. `parent_issue_url` is an
 * API url and GitHub allows a parent in another repo; reading only its number would re-sync, or
 * group sub-issues under, an unrelated local issue with the same number.
 */
export function localParentOf(issue, repo = REPO) {
  const m = /^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)\/issues\/(\d+)$/.exec(
    String(issue?.parent_issue_url ?? ""),
  );
  return m && m[1].toLowerCase() === repo.toLowerCase() ? Number(m[2]) : null;
}

/**
 * The reads a one-issue sync makes for itself: its sub-issues when it is a started plan, and the
 * open-PR list only when it would land in Ready. A sweep passes its own, read once for every card.
 */
export function oneIssueContext() {
  return { openSubIssuesOf: (issue) => readOpenSubIssuesOf(issue), prMaps: openPrMaps() };
}

/**
 * Sync one issue, skipping with a warning on a rate limit or a GitHub-side fault (#4438, #6746);
 * anything else stays red. Returns the result, or null when it skipped.
 */
function syncOrSkip(issueNumber, opts) {
  try {
    return syncIssue(issueNumber, opts);
  } catch (error) {
    let budget = {};
    try {
      budget = ghRateLimit().graphql ?? {};
    } catch {
      budget = {};
    }
    const warning = boardSyncSkip({ issueNumber, error, budget });
    if (!warning) throw error;
    console.log(warning);
    return null;
  }
}

function main() {
  const issueNumber = process.argv[2];
  if (!issueNumber) {
    console.error("usage: projects-sync.mjs <issue-number>");
    process.exit(1);
  }
  const board = createBoardContext();
  const context = oneIssueContext();
  const result = syncOrSkip(issueNumber, { board, context });
  if (!result) return;
  report(issueNumber, result);
  // #6871 slice 2: a sub-issue's labels decide whether its parent plan holds a cap seat (Next part
  // queued) or waits on an approval (Next part needs approval), and the parent gets no event of
  // its own when a child's labels change. One level up, sharing this run's board and PR reads.
  // The child's own sync has landed, so a parent failure warns rather than reddening this job;
  // the reconcile sweep on the next push heals the parent's card.
  if (!result.parent) return;
  try {
    const parent = syncOrSkip(String(result.parent), { board, context });
    if (parent) report(String(result.parent), parent);
  } catch (err) {
    const text = String(err?.message ?? err)
      .replace(/\s+/g, " ")
      .slice(0, 300);
    console.log(
      `::warning title=Parent not synced::#${issueNumber}'s parent #${result.parent} was not synced — the next sweep re-syncs it. Cause: ${text}`,
    );
  }
}

if (isMain(import.meta.url)) main();
