// THE PROJECTS V2 VOCABULARY — one board, three views (kanban / backlog / roadmap), settled with
// Eric live in chat 2026-09-26 (#3818 slice B) once the Moneypenny GitHub App's installation was
// confirmed to carry Projects admin. Mirrors gh.mjs's split: the pure, testable decisions live
// here; the IO that actually calls `gh project ...` lives in projects-setup.mjs. The first
// `workflow_dispatch` run of projects-setup.yml is that IO's real test.
//
// CORRECTION (2026-09-28, #3914): this header used to claim "GraphQL is blocked from interactive
// Claude Code sessions", and that is not true — `gh api graphql -f query='query{viewer{login}}'`
// answers fine from a session. What is actually blocked is narrower: the App token cannot SEE a
// personal-account project, so `gh project list --owner ejclark` exits 0 with an empty list. A
// session can therefore probe and reproduce this module's failures locally (that is how the block
// below was written); only the writes need Eric's PAT in a workflow. The stale sentence still sits
// in projects-setup.mjs, projects-backfill.mjs and projects.spec.ts — docs/IDEAS.md carries the sweep.

import { KINDS } from "../rank.mjs";
import { isTransientGhError, sleepSync, withRetry } from "./gh.mjs";
import { LABELS, labelNames, notPullableReason, parkedBy } from "./labels.mjs";

export const PROJECT_TITLE = "Skynet Capital — Orchestration";

// THE BOARD'S COLUMNS (#6871 slice 2, the 2026-11-05 board design §3 on the plan issue). Every
// column is computed by the functions the build lanes pull with, and every number a column shows
// is one the code enforces. Order matters — it is the option order the field is written in, which
// is the column order left to right (Backlog and Done are hidden on the Flow view by a UI save).
//
// History: #4393 slice 4 renamed "In Progress" to **Building now** and added **Waiting** for
// started-but-idle plans. #6871 renamed Blocked to **Waiting on a person** (the card names the
// person), split Waiting into **Next part queued** (it holds one of `startedPlanCap`'s seats) and
// **Next part needs approval** (nothing left is approved to build, so no builder can finish it),
// and narrowed Ready to exactly what the unattended sweep may pull.
export const BUILDING = "Building now";
export const WAITING_ON_PERSON = "Waiting on a person";
export const NEXT_QUEUED = "Next part queued";
export const NEXT_NEEDS_APPROVAL = "Next part needs approval";

export const STATUS_OPTIONS = [
  "Backlog",
  WAITING_ON_PERSON,
  NEXT_NEEDS_APPROVAL,
  "Ready",
  NEXT_QUEUED,
  BUILDING,
  "Done",
];

// Renamed options, old name → new. `statusFieldUpdate` carries the OLD option's id onto the new
// name, so GitHub renames the column in place — every card in it stays put. Without the id,
// `updateProjectV2Field` replaces the option list wholesale and every card loses its Status until
// the sweep rewrites it. Waiting's cards land in Next part queued; the sweep then moves the ones
// holding no seat to Next part needs approval.
export const RENAMED_STATUS_OPTIONS = {
  "In Progress": BUILDING,
  Blocked: WAITING_ON_PERSON,
  Waiting: NEXT_QUEUED,
};

// The fallback for the window between this file merging and the sweep writing the field
// (projects-reconcile.mjs `ensureStatusColumns`): a column the live board lacks resolves to the
// name it had before, so a sync never asks for an option the field does not carry and goes red.
// Next part needs approval is new; before it, those plans read Waiting.
const LEGACY_STATUS = {
  [BUILDING]: ["In Progress"],
  [WAITING_ON_PERSON]: ["Blocked"],
  [NEXT_QUEUED]: ["Waiting"],
  [NEXT_NEEDS_APPROVAL]: ["Waiting"],
};

/**
 * The column `name` resolves to on a board carrying `columns`: itself, else its pre-rename name,
 * else — for a column the rule can do without (`optional`) — null, so the rule falls through to
 * the next column; a required column keeps its own name and the write fails loudly.
 */
function columnOn(name, columns, { optional = false } = {}) {
  if (columns.includes(name)) return name;
  const legacy = (LEGACY_STATUS[name] ?? []).find((c) => columns.includes(c));
  if (legacy) return legacy;
  return optional ? null : name;
}

// THE DIAL SENTENCES (#6871 §3). The two columns that carry a limit say it in their option
// description, written from the dial position the lanes obey (`readWorkMode()`), so the board
// never shows a number the code does not enforce. The board's own hand-set WIP limit is
// display-only and is cleared by hand (#6871 slice B3). Each sentence is pinned to `admitBuild`
// by tests/scripts/moneypenny/board-columns.spec.ts — change one and that spec says whether the
// gate still agrees. They name the `fast-track` label as the card shows it: it skips the plan cap,
// and the in-flight cap for one card at a time (#6871 call 6).
/**
 * Building now's and Next part queued's descriptions for one dial reading, or null when the dial
 * could not be read (a fallback position is not a reading, so the board keeps what it shows).
 */
export function dialSentences(mode) {
  if (!mode || mode.unreadable || !mode.position) return null;
  const inFlight = mode.caps?.inFlightCap ?? 0;
  const plans = mode.caps?.startedPlanCap ?? 0;
  const building = {
    halt: "Stopped: nothing new starts",
    conserve: `Only fast-track cards start: up to ${inFlight}, plus one over`,
  }[mode.position];
  return {
    [BUILDING]:
      building ??
      `Lanes start up to ${inFlight}; one fast-track card and hand-started sessions may add more`,
    [NEXT_QUEUED]:
      mode.position === "halt"
        ? "Part built; next part approved. Nothing starts while stopped"
        : `Part built; next part approved. At ${plans} here, no new plan starts (fast-track excepted)`,
  };
}

// `updateProjectV2Field` REPLACES the whole option list when given one, so this carries color and
// description for every option, not just the new ones. Fixing an EXISTING field's options needs
// that raw GraphQL mutation — gh CLI has no subcommand for it (#3818 slice B; verified against
// GitHub's own schema, github.com/octokit/graphql-schema). Colors are cosmetic: every column is
// gray but Waiting on a person, the one a person acts on, and the name carries the meaning (BRAND
// colorblind rule). Descriptions are one line each; the rules live in the project README.
// `description: undefined` (a dial column with no dial reading) means "keep what the board shows"
// — unless the option is being renamed onto it, whose old sentence describes another column.
/** The Status options to write, for one dial reading (`dialSentences`). */
export function statusFieldOptions(mode) {
  const dial = dialSentences(mode);
  return [
    {
      name: "Backlog",
      color: "GRAY",
      description: "Not buildable yet: waiting on a label, a blocking issue or an open PR",
    },
    {
      name: WAITING_ON_PERSON,
      color: "BLUE",
      description: "Stopped until a person acts; its labels say who",
    },
    {
      name: NEXT_NEEDS_APPROVAL,
      color: "GRAY",
      description: "Part built; nothing left is approved to build",
    },
    {
      name: "Ready",
      color: "GRAY",
      description: "Approved, nothing in the way; builds pull the top lane first",
    },
    { name: NEXT_QUEUED, color: "GRAY", description: dial?.[NEXT_QUEUED] },
    { name: BUILDING, color: "GRAY", description: dial?.[BUILDING] },
    { name: "Done", color: "GRAY", description: "" },
  ];
}

/** The options with no dial reading: dial columns keep whatever description the board carries. */
export const STATUS_FIELD_OPTIONS = statusFieldOptions(null);

/**
 * Does an existing Status field (its current option names, in whatever order the API returned)
 * already carry our option set? Order-insensitive — GitHub may not preserve the order we sent.
 * Pure so the setup script's "skip if already correct" decision is unit-tested without a network
 * call.
 */
export function statusOptionsMatch(currentNames = []) {
  const want = new Set(STATUS_OPTIONS);
  const have = new Set(currentNames);
  return want.size === have.size && [...want].every((n) => have.has(n));
}

/** Does a live option's color or description differ from the one wanted? Only keys it carries. */
function styleDrifts(live, want) {
  if (!live) return false;
  if ("color" in live && live.color !== want.color) return true;
  return "description" in live && live.description !== want.description;
}

/**
 * The `singleSelectOptions` to send `updateProjectV2Field` so the live Status field carries
 * `statusFieldOptions(mode)`, or null when nothing needs writing. `current` is the field's options
 * (`{id, name}`, plus `color` and `description` when the read asked for them). Every option that
 * survives — by its own name, or by its old one in `RENAMED_STATUS_OPTIONS` — keeps its id, so the
 * mutation renames and adds in place instead of replacing the list (which would strip every card's
 * Status). Pure; specced.
 *
 * A write is due when a name is missing, or (#6871) when a surviving option's color or description
 * differs — the dial sentences change with the dial, so names alone said "nothing to do" while the
 * board printed a stale cap. A read that carries no color/description (gh's `field-list`) compares
 * names only, as before.
 *
 * `keepExtras` is the reconcile sweep's mode: it runs on every push, unattended, so it only ever
 * ADDS, RENAMES and RESTYLES. A column someone made by hand in the Projects UI is kept (with its id
 * and its own color/description) and is never a reason to write. Removing an option stays
 * projects-setup.mjs's job — the default mode, an exact match, run when someone means it.
 */
export function statusFieldUpdate(current = [], { keepExtras = false, mode } = {}) {
  const names = current.map((o) => o?.name);
  const idOf = new Map();
  for (const o of current) {
    if (!(o?.id && o?.name)) continue;
    const name = RENAMED_STATUS_OPTIONS[o.name] ?? o.name;
    if (!idOf.has(name) || o.name === name) idOf.set(name, o.id);
  }
  const liveOf = (id) => current.find((o) => o?.id === id);
  const wanted = statusFieldOptions(mode).map((o) => {
    const id = idOf.get(o.name);
    const live = liveOf(id);
    const kept = live?.name === o.name ? live.description : undefined;
    const description = o.description ?? kept ?? "";
    return id ? { id, ...o, description } : { ...o, description };
  });
  const restyled = wanted.some((o) => o.id && styleDrifts(liveOf(o.id), o));
  const missing = STATUS_OPTIONS.some((n) => !names.includes(n));
  if (!restyled && (keepExtras ? !missing : statusOptionsMatch(names))) return null;
  if (!keepExtras) return wanted;
  const used = new Set(wanted.map((o) => o.id).filter(Boolean));
  const extras = current
    .filter((o) => o?.id && o?.name && !used.has(o.id))
    .map((o) => ({
      id: o.id,
      name: o.name,
      color: o.color ?? "GRAY",
      description: o.description ?? "",
    }));
  return [...wanted, ...extras];
}

// ── started plans (#4393 slice 4, criteria 5–6) ─────────────────────────────────────────────────

/** `{total, completed}` sub-issue counts from a REST row or webhook payload; zeros when absent. */
export function subIssueCounts(issue) {
  const s = issue?.sub_issues_summary ?? issue?.subIssues ?? {};
  return { total: Number(s.total) || 0, completed: Number(s.completed) || 0 };
}

/**
 * HAS THIS PLAN STARTED? Criterion 6's "a plan with zero closed sub-issues" is the fresh plan; one
 * with a closed sub-issue has started. `next-slice` counts as started too — the plan lane labels a
 * plan it shipped a slice of and left unfinished, and most plans here slice by PR and a state block,
 * not by sub-issue (of 85 open plans on 2026-10-05, 66 had no sub-issues; #4393 itself had three
 * slices merged and zero sub-issues). Reading sub-issues alone would call #4393 fresh and refuse
 * its own slice 5 the day this landed.
 */
export function isStartedPlan({ labels = [], subIssues = {} } = {}) {
  if (!labels.includes("plan")) return false;
  return (Number(subIssues.completed) || 0) >= 1 || labels.includes("next-slice");
}

/**
 * Started, and with work left: an open sub-issue, or `next-slice` (the lane's "more remains").
 * A plan whose sub-issues are all closed and that carries no `next-slice` is finished-but-open —
 * slice 5's auto-close, never a next-part column.
 */
function hasWorkLeft({ labels = [], subIssues = {} } = {}) {
  const open = (Number(subIssues.total) || 0) - (Number(subIssues.completed) || 0);
  return open > 0 || labels.includes("next-slice");
}

const hasLabel = (issue, name) => labelNames(issue?.labels).includes(name);

/**
 * DOES THIS STARTED PLAN HOLD ONE OF THE CAP'S SEATS? Only while a lane could pull its next work
 * (2026-10-18 loop census). The cap's decision is unchanged — "finish one before starting a new
 * plan", `startedPlanCap` 4 — but it counted every Waiting plan, and 9 of the 10 Waiting that day
 * had nothing any lane could pull: their open sub-issues were unready sub-plans or unlabelled
 * stories, or (#3959) every sub-issue was closed. Nothing could finish them, so every fresh plan
 * was refused, a P1 among them — and #5494 held a seat against its own sub-plan #5482. A plan
 * nobody can work is waiting on someone to ready its remainder, not on a builder.
 *
 * Pullable = the plan carries `ready` itself (its next slice is the plan lane's), or one of its
 * open sub-issues carries `ready` and is not itself a plan. A row whose sub-issues were not read
 * (`openSubIssues` absent) keeps its seat — the old count, never a looser one.
 *
 * Since #6871 this is also the line between the board's two next-part columns: a seat is Next part
 * queued, no seat is Next part needs approval. It lives here, beside `statusForIssue`, so the
 * admission gate (which re-exports it) and the board read one rule.
 */
export function holdsCapSeat(plan) {
  const subs = plan?.openSubIssues;
  if (!Array.isArray(subs)) return true;
  if (hasLabel(plan, LABELS.ready.name)) return true;
  return subs.some((s) => hasLabel(s, LABELS.ready.name) && !hasLabel(s, LABELS.plan.name));
}

// Priority is LABEL-LED (#4064) and the board carries a copy (#6871 slice B1): a hand-set P label
// wins, otherwise `classOf()`'s class from scripts/rank.mjs — the same answer `npm run rank` prints.
// projects-sync.mjs writes it per issue and the reconcile sweep heals it; a human drag between
// priority lanes flows back as that lane's P label. The rule and its failure cases live in
// projects-priority.mjs. Backlog sorts by it; Flow and Roadmap lane by it.
export const PRIORITY_OPTIONS = ["P0", "P1", "P2", "P3"];

// THE LANE TEXT ON THE BOARD'S OWN OPTIONS (#6871 §12b: "each P label description shall equal its
// Priority option description"). The words come from the labels' registry (labels.mjs `LABELS.p0..p3`,
// one list), so a lane reads the same on the board as on the issue. Colours are not the meaning (the
// name is, BRAND colorblind rule): a live option keeps the colour it has, a new one is gray.
/** The Priority options the board should carry, each described as its P label is. Pure. */
export function priorityFieldOptions() {
  return PRIORITY_OPTIONS.map((name) => ({
    name,
    color: "GRAY",
    description: Object.values(LABELS).find((l) => l.name === name)?.description ?? "",
  }));
}

/**
 * What to send `updateProjectV2Field` so the live Priority field carries `priorityFieldOptions()` —
 * or null when every option already reads right. `updateProjectV2Field` REPLACES the whole list, so
 * each surviving option keeps its id (a card keeps its lane) and its colour, and an option nobody
 * here names is kept, never removed. `current` is `[{id, name, color, description}]`. Pure.
 */
export function priorityFieldUpdate(current = []) {
  const live = new Map(current.filter((o) => o?.id && o?.name).map((o) => [o.name, o]));
  const wanted = priorityFieldOptions();
  const drifts = wanted.some((o) => {
    const have = live.get(o.name);
    return !have || (have.description ?? "") !== o.description;
  });
  if (!drifts) return null;
  const names = new Set(wanted.map((o) => o.name));
  const kept = wanted.map((o) => {
    const have = live.get(o.name);
    return have ? { id: have.id, ...o, color: have.color ?? o.color } : o;
  });
  const extras = [...live.values()]
    .filter((o) => !names.has(o.name))
    .map((o) => ({
      id: o.id,
      name: o.name,
      color: o.color ?? "GRAY",
      description: o.description ?? "",
    }));
  return [...kept, ...extras];
}

// The hidden text field that records each Priority the sync wrote, so a value that differs from it
// is a human drag, not a sync (projects-priority.mjs's header). No view we create shows it.
export const SYNCED_PRIORITY = "Synced priority";

// Roadmap view: grouped by Horizon, laid out along Target date.
export const HORIZON_OPTIONS = ["Now", "Next", "Later"];

// THE CARD'S THREE EXTRA FIELDS (#6871 slice 3, board design §5). Each is written by the sync from
// what the card's issue already says, never by hand:
//   Kind                 — what sort of work it is (`kindOf`, scripts/rank.mjs), the order inside a
//                          priority lane. The options ARE rank.mjs's `KINDS`, one list.
//   Waiting on           — who acts next on a card that cannot be pulled, as actor plus act
//                          ("Eric to decide"), from projects-fields.mjs's `waitingOnFor`.
//   In this column since — the day the SYNC last changed the card's Status. Written only on a real
//                          change, so a card the sync has not moved since the field was made reads
//                          blank (a hand move the sync agrees with does not stamp it).
export const KIND_OPTIONS = KINDS;
export const KIND = "Kind";
export const WAITING_ON = "Waiting on";
export const IN_COLUMN_SINCE = "In this column since";
// The seat whose queue the card sits in (#6886 slice 1b). Not in FIELDS: its options are the seat
// registry's (projects-role.mjs), so projects-setup.mjs and the reconcile sweep build it from there.
export const ROLE = "Role";

export const FIELDS = [
  { name: "Status", dataType: "SINGLE_SELECT", options: STATUS_OPTIONS },
  { name: "Priority", dataType: "SINGLE_SELECT", options: PRIORITY_OPTIONS },
  { name: "Horizon", dataType: "SINGLE_SELECT", options: HORIZON_OPTIONS },
  { name: "Target date", dataType: "DATE" },
  { name: SYNCED_PRIORITY, dataType: "TEXT", hidden: true },
  { name: KIND, dataType: "SINGLE_SELECT", options: KIND_OPTIONS },
  { name: WAITING_ON, dataType: "TEXT" },
  { name: IN_COLUMN_SINCE, dataType: "DATE" },
];

// THIS FUNCTION IS THE BOARD'S ONLY STATUS WRITER, ON PURPOSE — #3939 slice 4, the board half of
// the 2026-10-03 sunset review (docs/COACHES.md). The plan's hypothesis was that GitHub Projects'
// built-in workflows ("Item closed → Done", "Item reopened", "Auto-add to project") do part of this
// natively, so the matching code here could be deleted. Three findings killed it; the next session
// that has the same idea should read them before writing any:
//
//   1. NO LANE CAN TURN ONE ON. GitHub's GraphQL schema exposes `ProjectV2.workflows` read-only
//      (`name`, `number`, `enabled`) and exactly one mutation, `deleteProjectV2Workflow` — no
//      create, no update, no enable (introspected live 2026-10-05 against the real API). Enabling
//      one is a click in the Projects UI: not in this repo, not covered by a spec, not readable from
//      CI without Eric's PROJECTS_PAT. A board rule nothing here can set or assert is worse than a
//      pure function, whatever it saves.
//   2. THERE IS NOTHING LEFT TO SUBTRACT. projects-reconcile.mjs (#4393) landed after that plan was
//      written and makes this rule the authority on every column INCLUDING Done — it exists because
//      closed cards got stuck outside Done when the event job's run was dropped. `state === "closed"`
//      below is read by that sweep, projects-backfill.mjs, issues.mjs's column preview and
//      issue-lint.mjs. Deleting it breaks four callers to save one line, and the sweep already heals
//      a dropped close event, which is the only thing the built-in would have covered.
//   3. TWO OF THEM WOULD ACTIVELY DISAGREE. "Item reopened" writes one fixed value; the rule below
//      derives every open column from the labels a reopened issue still carries, so
//      a reopened `ready` issue would sit in the wrong column until the next push-triggered sweep
//      overwrote it. "Auto-add to project" filters on creation and cannot express
//      `isBacklogCandidate` for a `ci-failure` label applied afterwards.
//
// Evidence the built-ins are not acting on project #2 today, independent of the schema: on
// 2026-10-01 closed issues (#3953 among them) sat in In Progress until #4393 built the sweep. A live
// "Item closed → Done" moves those on their own close event, regardless of our rate limit — it did
// not. Verdict: keep projects-sync whole; leave the built-ins off.
//
// WHAT PROVES THIS WRONG, and it is one line Eric or any session holding the PAT can paste:
//   gh api graphql -f query='query{user(login:"ejclark"){projectV2(number:2){
//     workflows(first:20){nodes{name enabled}}}}}'
// Any node with `enabled: true` means the board has a second writer and this block is stale — then
// reconcile the two deliberately rather than leaving them to race. (This lane's App token is blind
// to a personal-account project, so that read was NOT performed here. Said plainly, not "verified".)
//
/**
 * The sync rule from #3818 slice B, as one pure decision: given what's already knowable about an
 * issue from labels/state/sub-issues and the per-sweep reads (never a network call itself), which
 * Status column does it belong in? Mirrors labels already in use rather than inventing a second
 * taxonomy.
 *
 * THE ORDER (#6871 §3; the first match wins), and why each step sits where it does:
 *   1. **Done** — closed always wins.
 *   2. **Building now** — `in-progress` (or an open linked PR, for a caller that can see one),
 *      BEFORE every needs-* label: the in-flight cap counts every open `in-progress` issue
 *      (admission.mjs `admitBuild`), so a card being built that also waits on someone still shows
 *      the seat it takes. Its labels still name the person. (#3960: the `in-progress` label is
 *      what fills this column; the sync never passes `hasOpenLinkedPr`.)
 *   3. **Waiting on a person** — `needs-info`, `needs-design`, `needs-session`, or `needs-eric`
 *      with its written ask. A `needs-eric` with no `Needs from you` callout (#3913 slice 2,
 *      decision-callout.mjs) is not shown as waiting on Eric: writing the ask is a session's job,
 *      so it reads Backlog until the ask is written.
 *   4. **Next part queued** — a started plan with work left that holds a cap seat (`holdsCapSeat`)
 *      and carries no parking label. Exactly `waitingPlans` (admission.mjs), the list the
 *      started-plan cap counts; checked before Ready because a started plan's next part is
 *      finishing, not starting.
 *   5. **Next part needs approval** — a started plan with work left that holds no seat: nothing
 *      left is approved to build, so no builder can finish it.
 *   6. **Ready** — `pullable` (labels.mjs) for the unattended sweep: `ready`, buildable, not
 *      blocked by an open issue, not boarded on a held platter (`boardedOn`), and not already
 *      named by an open PR (`namedByOpenPr` — the sweep's own `withoutOpenPr`). Ready plus the
 *      pullable cards in Next part queued is the sweep's pool.
 *   7. **Backlog** — everything else.
 *
 * `openSubIssues` is the plan's open sub-issues (`{number, labels}`), absent when unread — an
 * unread plan keeps its seat, as the cap does. `boardedOn` and `namedByOpenPr` are the per-sweep
 * PR reads; left out, those two checks are skipped.
 *
 * `columns` is the option names the live board carries, for the one window where it lags this
 * file: between this rule merging and the sweep renaming the field (projects-reconcile.mjs
 * `ensureStatusColumns`). A renamed column falls back to its old name; a next-part column the
 * board has under neither name is skipped. Left out, it is this file's own `STATUS_OPTIONS`.
 */
export function statusForIssue({
  number,
  state = "open",
  labels = [],
  hasOpenLinkedPr = false,
  decisionCalloutMissing = false,
  subIssues = {},
  openSubIssues,
  blockedBy = 0,
  boardedOn,
  namedByOpenPr = false,
  columns = STATUS_OPTIONS,
} = {}) {
  if (String(state).toLowerCase() === "closed") return "Done";
  const has = (name) => labels.includes(name);
  if (has(LABELS.inProgress.name) || hasOpenLinkedPr) return columnOn(BUILDING, columns);
  const asksEric = has(LABELS.needsEric.name) && !decisionCalloutMissing;
  const waitsOnPerson = [LABELS.needsInfo, LABELS.needsDesign, LABELS.needsSession].some((l) =>
    has(l.name),
  );
  if (asksEric || waitsOnPerson) return columnOn(WAITING_ON_PERSON, columns);
  const parked = parkedBy(labels).length > 0;
  if (!parked && isStartedPlan({ labels, subIssues }) && hasWorkLeft({ labels, subIssues })) {
    const seat = holdsCapSeat({ labels, openSubIssues });
    const column = columnOn(seat ? NEXT_QUEUED : NEXT_NEEDS_APPROVAL, columns, { optional: true });
    if (column) return column;
  }
  const issue = { number, state, labels, issue_dependencies_summary: { blocked_by: blockedBy } };
  if (!namedByOpenPr && notPullableReason(issue, { boardedOn }) === null) return "Ready";
  return "Backlog";
}

// #3818 consolidation pass (2026-09-27): the board's sync job fired on every `issues` event
// unconditionally, which meant `ci-failure`-labeled issues — the recurring Moneypenny Events
// research-queue trackers, an operational log, not product backlog — were being added to the
// orchestration board alongside real work. This is the one label the board should never carry;
// unlike Status/Horizon it needs no per-issue judgment, so it lives as a mechanical predicate.
// #7939 slice 2: the decisions page is the second — Eric's single touch, never work to pull.
export function isBacklogCandidate({ labels = [] } = {}) {
  return !(labels.includes("ci-failure") || labels.includes(LABELS.decisionsPage.name));
}

// #3914 — `gh project` DESTROYS ITS OWN ERROR, and that is the whole bug this block exists for.
// Every failure of gh's owner-lookup query that isn't a plain NOT_FOUND comes back as one line,
// `unknown owner type`, with the cause thrown away. Reproduced locally on gh 2.101.0: a
// deliberately bogus GH_TOKEN makes `gh project list --owner ejclark` exit 1 with exactly that
// string, while `gh api graphql` on the same token says `Bad credentials (HTTP 401)`.
//
// So the string means "the owner lookup failed, cause withheld" — auth, a 5xx, or a rate limit —
// and never "ejclark is not a real owner": the owner is a hard-coded constant in projects-sync.mjs,
// a typo would have failed on day one, and the board's 39-issue backfill run succeeded 42 minutes
// before the sync failure that filed #3914.
export const MASKED_OWNER_FAILURE = /unknown owner type/i;

/** Is this `gh` failure text gh's masked owner-lookup failure rather than a real diagnosis? */
export function isMaskedOwnerFailure(text) {
  return MASKED_OWNER_FAILURE.test(String(text ?? ""));
}

/**
 * Retry gh's masked failure like the transient it usually is. `isTransientGhError` classifies by
 * HTTP status text — which `gh project` has already discarded — so a GraphQL 504 wearing this
 * disguise got exactly ONE attempt: the same bug docs/LESSONS.md banked on 2026-09-05, invisible to
 * the net built for it. An auth failure hides behind the same string and simply loses all three
 * attempts; ~6s of backoff is the right price for a cause we cannot read from outside.
 */
export function isRetryableProjectsGhError(text) {
  return isTransientGhError(text) || isMaskedOwnerFailure(text);
}

// #4182 — CURL SAYS "5xx" IN ITS OWN WORDS. `syncIssue`'s one REST read (`ghRest`, curl `--fail`)
// reports a GitHub 502 as `curl: (22) The requested URL returned error: 502` — reproduced against a
// local server returning 502/504/403 with curl 8.5. `isTransientGhError` matches gh's `HTTP 502`
// form, not this one, so the issue read got exactly one attempt; 12 of the 2026-09-30 backfill's 20
// failures were GitHub 5xx. Only 5xx: curl's 403/429 is a rate limit or auth, and an hourly window
// does not reopen in six seconds (see `isRateLimitExhausted`, below).
export const CURL_SERVER_ERROR = /returned error: 5\d\d\b/i;

/** Is this `ghRest` (curl) failure a GitHub-side 5xx or network blip that a second try can fix? */
export function isRetryableRestError(text) {
  return isTransientGhError(text) || CURL_SERVER_ERROR.test(String(text ?? ""));
}

// #3954 — `gh project item-add` IS NOT IDEMPOTENT, and every sync after an issue's first one
// depends on it being so. `addProjectV2ItemById` answers a second add for the same content with
// `GraphQL: Content already exists in this project`, so `sync project status` went red on `main`
// the moment a board issue (#3953) got a second `issues` event. Reproduced locally with a fake `gh`
// on PATH returning exactly that stderr: the same stack the CI log shows, down to the frame.
//
// The add is only there to LEARN THE ITEM ID, so "already exists" is success wearing an error's
// clothes — the item id is simply in `item-list` instead of the add's response. Deliberately NOT
// added to `isRetryableProjectsGhError`: retrying it repeats it three times and still fails.
export const ALREADY_ON_BOARD_FAILURE = /Content already exists in this project/i;

/** Is this `gh project item-add` failure just "the issue is already an item on this board"? */
export function isAlreadyOnBoardError(text) {
  return ALREADY_ON_BOARD_FAILURE.test(String(text ?? ""));
}

// #4183 — A BULK SWEEP PRICED BY COST, NOT BY CALL COUNT, DRAINS THE HOUR FOR EVERYTHING ELSE.
//
// `projects-setup.yml`'s backfill job ran 12:14:53Z–12:20:34Z on 2026-09-30 and called `syncIssue`
// once per open issue. Each call re-read the board's ENTIRE item list, plus the project and its
// field definitions — and GraphQL prices an `items(first: 100){ … fieldValues(first: 100) }` page
// by node count (~100 points), not as one call. Ninety-odd issues spent Eric's whole 5,000-point
// hour in under six minutes: the backfill died on its own drain, and every `sync project status`
// run behind it failed the same way until the window rolled over. #4183 is one of those, filed at
// 12:22:43Z — a repair session dispatched against a job that was an innocent bystander.
//
// This is docs/LESSONS.md's 2026-08-26 entry recurring one level up ("A burst of pushes drained the
// postmaster's own GraphQL rate limit"), and that entry's own banked side quest is half the fix:
// GitHub exposes the remaining quota for free (`ghRateLimit`), so a sweep can refuse to start
// instead of failing into it. The other half is `resolveBoardItem`'s `cachedItems` below — reading
// the per-run constants ONCE is what takes the sweep off the ceiling in the first place.
//
// #6224 — GitHub's SECONDARY limit (a burst of concurrent calls, not the hourly window) words its
// refusal differently: "You have exceeded a secondary rate limit". Run 40421267754's two `sync
// project status` runs a second apart both took a bare 403 on one REST issue read; once `ghRest`
// kept the body, that is the sentence a burst carries. It is still a rate limit — the soft skip,
// the throttle ladder and the sweep abort all want it — so it joins the phrase rather than a twin.
export const RATE_LIMIT_EXHAUSTED = /API rate limit (?:already )?exceeded|secondary rate limit/i;

const SECONDARY_RATE_LIMIT = /secondary rate limit/i;

/** Is this `gh` failure "the hourly API budget for this token is spent", rather than a code fault? */
export function isRateLimitExhausted(text) {
  return RATE_LIMIT_EXHAUSTED.test(String(text ?? ""));
}

// Deliberately NOT added to `isRetryableProjectsGhError`, for the same reason `isAlreadyOnBoardError`
// is not: the window is HOURLY and the retry ladder is six seconds, so three attempts only restate
// the same refusal three times and spend two more points doing it.

/** `reset` is epoch SECONDS. Renders it as the sentence a log reader can act on. */
function resetPhrase(reset, now) {
  if (typeof reset !== "number" || !Number.isFinite(reset)) {
    return "Re-run once GitHub's hourly GraphQL window has rolled over.";
  }
  const at = new Date(reset * 1000).toISOString().replace(/\.\d+Z$/, "Z");
  const mins = Math.max(0, Math.ceil((reset * 1000 - now) / 60_000));
  return `The budget resets at ${at} (${mins} min) — re-run after that.`;
}

/**
 * The sentence a repair session should find in the log instead of a `child_process` stack trace.
 * An exhausted quota is not a defect in this repo's code and no retry can shorten an hourly window,
 * so the only useful output is: which bucket, how much is left, when it comes back. Pure — the
 * caller supplies the free `ghRateLimit` read.
 *
 * KEEPS THE PHRASE `API rate limit exceeded` IN THE TEXT, deliberately: this replaces gh's error as
 * the message a caller further up sees, and projects-backfill.mjs decides whether to abort the whole
 * sweep by running `isRateLimitExhausted` over exactly that message. An explanation its own
 * classifier can no longer recognise would have turned the abort back into a grind. The round trip
 * is specced, not assumed.
 */
export function explainRateLimitExhausted({
  call = "a `gh project` call",
  remaining,
  reset,
  now = Date.now(),
} = {}) {
  const left = typeof remaining === "number" ? ` GitHub reports ${remaining} point(s) left.` : "";
  return (
    `${call} hit "API rate limit exceeded" — this token's hourly GraphQL budget is spent (#4183), ` +
    `which is not a code fault and not retryable: the window is hourly, the retry ladder is ` +
    `seconds.${left} ${resetPhrase(reset, now)}`
  );
}

// #4213 — "API RATE LIMIT EXCEEDED" IS TWO DIFFERENT FAILURES WEARING ONE SENTENCE.
//
// On 2026-09-30 a burst of ~29 `issues` events between 18:07:50Z and 18:09:54Z fanned out that many
// concurrent `sync project status` jobs against Eric's one PAT. The first fourteen synced; from
// 18:08:02Z every one of them died on `GraphQL: API rate limit exceeded for user ID 3472134`, eight
// red runs on `main` and a repair session dispatched for each. #4183's classifier called all of it
// "the hourly budget is spent" — and printed `GitHub reports 4998 point(s) left` in the same
// sentence, because that number came from REST's stale mirror (see `ghGraphqlBudget`).
//
// With a budget we can actually trust, the two cases separate:
//   · budget genuinely low  → an hour is gone; no ladder outwaits it. Fail loudly. (#4183, unchanged)
//   · budget clearly fine   → GitHub is throttling a BURST, not enforcing the hour. Its own guidance
//                             for that is to wait at least a minute and try again — so we do, on a
//                             minute-scale ladder, instead of turning a 60-second squeeze into a red
//                             `main` and a repair session.
//
// The floor is two `item-list` pages' worth (~100 points each by node count). Below that a single
// board read could legitimately exhaust what is left, so "plenty remains" would be a guess; at or
// above it, a refusal cannot be the hourly window and calling it one is the mistake this fixes.
export const THROTTLE_BUDGET_FLOOR = 200;

// Minute-scale on purpose: GitHub's advice for a throttled burst is to wait at least 60s, and
// `withRetry`'s six-second ladder was built for a 502. Three attempts = 60s + 120s of waiting at
// worst, on a job whose happy path is twelve seconds — cheap next to a red run someone must read.
export const THROTTLE_ATTEMPTS = 3;
export const THROTTLE_BASE_MS = 60_000;

/**
 * Which of the two failures is this refusal? `"spent"` when GitHub says the hourly budget really is
 * gone — and when it told us nothing, which keeps an unreadable budget on #4183's proven behaviour
 * rather than inventing a retry on no evidence. `"throttled"` only on a number that says otherwise.
 */
export function classifyRateLimitRefusal({ remaining, floor = THROTTLE_BUDGET_FLOOR } = {}) {
  if (typeof remaining !== "number" || !Number.isFinite(remaining)) return "spent";
  return remaining >= floor ? "throttled" : "spent";
}

/**
 * The sentence for a burst that never cleared. Deliberately keeps the phrase `API rate limit
 * exceeded`, for the same reason `explainRateLimitExhausted` does: projects-backfill.mjs decides
 * whether to abort a whole sweep by running `isRateLimitExhausted` over the message it caught, and
 * a throttle that survives three minutes should abort a sweep exactly as an empty hour does.
 */
export function explainThrottled({
  call = "a `gh project` call",
  remaining,
  attempts = THROTTLE_ATTEMPTS,
  baseMs = THROTTLE_BASE_MS,
} = {}) {
  const left = typeof remaining === "number" ? `${remaining} point(s)` : "an unknown amount";
  const waited = Math.round((baseMs * (2 ** (attempts - 1) - 1)) / 1000);
  return (
    `${call} still hit "API rate limit exceeded" after ${attempts} attempts across ${waited}s — but ` +
    `GitHub's own rateLimit reports ${left} of the hourly GraphQL budget still available, so this ` +
    `is a burst being throttled, not a spent hour (#4213). Something is fanning many concurrent ` +
    `calls at this token; look for a burst of workflow runs around this timestamp before looking ` +
    `for a bug here.`
  );
}

/**
 * THE DECISION BEHIND THE REFUSAL, with its effects injected so it is provable without a network
 * call. Reads the budget once (free), then either fails the #4183 way or rides the burst out.
 *
 * `run` has already failed once at the call site — that first failure is `firstError`, carried as
 * the `cause` so the raw gh wording survives under the explanation.
 */
export function runThroughRateLimit({
  call,
  run,
  firstError,
  readBudget,
  sleep,
  attempts = THROTTLE_ATTEMPTS,
  baseMs = THROTTLE_BASE_MS,
  now = Date.now(),
}) {
  const { graphql } = readBudget();
  const remaining = graphql?.remaining;

  if (classifyRateLimitRefusal({ remaining }) === "spent") {
    throw new Error(explainRateLimitExhausted({ call, remaining, reset: graphql?.reset, now }), {
      cause: firstError,
    });
  }

  try {
    return withRetry(run, {
      attempts,
      baseMs,
      isTransient: isRateLimitExhausted,
      ...(sleep ? { sleep } : {}),
    });
  } catch (err) {
    throw new Error(explainThrottled({ call, remaining, attempts, baseMs }), { cause: err });
  }
}

// #4438 — THE BOARD IS A DISPLAY, SO A RATE LIMIT SKIPS THE SYNC INSTEAD OF REDDENING `main`.
//
// Run 36808329767 (sha 3c72dc5, 2026-10-01) went red on `sync project status` because the token's
// GraphQL hour was spent — #3914's probe said so in as many words. Nothing was wrong with the code,
// and the lane is level-based: the next `issues` event computes the Status from labels again and
// writes it, so a skipped write costs a stale column for at most one hour. That is the same split
// the work spigot's title sync draws (#3960 slice 4): a DISPLAY that cannot be written warns, a
// CONTROL that cannot be read refuses. Only the CLI entry point uses this — `syncIssue` still
// throws, so projects-backfill.mjs's abort-the-sweep check and every claim/lease/gate stay loud.
// The split is on the CAUSE (the phrase every rate-limit explainer above deliberately keeps),
// never on the step: a wrong owner, a missing project or a bad field id still exits non-zero.

/** "the board catches up at …" — the reset is the moment the next event's sync can succeed. */
function catchUpPhrase(reset, now, text = "") {
  // A burst limit has no reset stamp of its own; the GraphQL hour's would be a true fact that
  // answers the wrong question.
  if (SECONDARY_RATE_LIMIT.test(text)) {
    return "A secondary (burst) limit clears within minutes; the next issue event re-syncs the board.";
  }
  if (typeof reset !== "number" || !Number.isFinite(reset)) {
    return "GitHub did not report a reset time; the hourly GraphQL window rolls over within the hour.";
  }
  const at = new Date(reset * 1000).toISOString().replace(/\.\d+Z$/, "Z");
  const mins = Math.max(0, Math.ceil((reset * 1000 - now) / 60_000));
  return `The GraphQL budget resets at ${at} (${mins} min); the next issue event after that re-syncs the board.`;
}

// #6746 — GITHUB'S OWN FAULT IS THE SAME CLASS. Run 41478541177 (2026-11-02) went red because
// `gh project item-edit` got `GraphQL: Something went wrong while executing your query` on all
// three of #4675's retries for #5719's card. Nothing was wrong with the code, and the reconcile
// sweep on the next push to main (board-sync.yml) moved that card to Ready 48 seconds later — the
// red run bought nothing but a repair session. A failure `isTransientGhError` names reaches here
// only after `withRetry` gave up, so it is GitHub's (a 5xx, its internal error, a network reset)
// and the sweep heals it; a 4xx, a bad field or a masked owner lookup still stays red.

/**
 * Should this sync failure skip with a warning rather than fail the job? Returns the one-line
 * `::warning::` to print when the failure is a rate limit or a GitHub-side fault that outlasted the
 * retries, `null` for anything else (re-throw it).
 * Pure: `budget` is the caller's free `ghRateLimit().graphql` read, `{}` when unreadable.
 */
export function boardSyncSkip({ issueNumber, error, budget = {}, now = Date.now() } = {}) {
  const text = `${error?.message ?? ""} ${error?.stderr ?? ""}`.replace(/\s+/g, " ").trim();
  if (!isRateLimitExhausted(text)) {
    if (!isTransientGhError(text)) return null;
    return (
      `::warning title=Board sync skipped (GitHub error)::issue #${issueNumber} was not synced to ` +
      `the board — GitHub failed the call on every retry, and the board is a display, not a ` +
      `control (#4438). The reconcile sweep on the next push to main re-syncs the card (#6746). ` +
      `Cause: ${text}`
    );
  }
  return (
    `::warning title=Board sync skipped (rate limit)::issue #${issueNumber} was not synced to the ` +
    `board — GitHub refused the call for its rate limit, and the board is a display, not a ` +
    `control (#4438). ${catchUpPhrase(budget.reset, now, text)} Cause: ${text}`
  );
}

// The floor a whole-backlog sweep must clear before it starts. Once the per-run constants are read
// once instead of once per issue (`cachedItems`, below), a ~90-issue backfill costs about one
// `item-list` page (~100 points) plus a couple of points per issue for the REST read and the Status
// write — low hundreds, not thousands. 500 is that shape with headroom. Below it the honest move is
// to wait for the reset rather than start: a sweep that dies halfway leaves the board half-written
// and the log carrying one identical failure per remaining issue, which is what #4183 looked like.
export const SWEEP_MIN_GRAPHQL_POINTS = 500;

/**
 * May a whole-backlog sweep start on the budget GitHub currently reports? Returns `{ok, reason}` —
 * the reason is logged either way, so the next run's log carries the budget that was actually seen
 * rather than leaving a future session to infer it.
 *
 * A missing/garbled budget reads as GO, never as STOP: the pre-flight exists to protect a shared
 * quota, not to become a second way for the sweep to fail. If the read was wrong, the sweep's own
 * `isRateLimitExhausted` abort still catches the exhaustion on the first call that hits it.
 */
export function planBoardSweep({
  issueCount = 0,
  remaining,
  reset,
  now = Date.now(),
  minPoints = SWEEP_MIN_GRAPHQL_POINTS,
} = {}) {
  if (typeof remaining !== "number" || !Number.isFinite(remaining)) {
    return {
      ok: true,
      reason:
        "GitHub reported no graphql budget — proceeding rather than blocking on a read that failed.",
    };
  }
  if (remaining >= minPoints) {
    return {
      ok: true,
      reason: `graphql budget ${remaining} ≥ floor ${minPoints} — enough for a ${issueCount}-issue sweep.`,
    };
  }
  return {
    ok: false,
    reason:
      `Only ${remaining} graphql point(s) left, floor ${minPoints} — refusing to start a ` +
      `${issueCount}-issue sweep that would die halfway and half-write the board (#4183). ` +
      resetPhrase(reset, now),
  };
}

/**
 * The board item for one issue, matched on `content.url` — unambiguous where a bare number is not
 * (a project can carry items from several repos, and a draft item has no content at all). Pure, so
 * the match rule is proven without a network call.
 */
export function findBoardItem(items = [], issueUrl) {
  if (!issueUrl) return undefined;
  return items.find((item) => item?.content?.url === issueUrl);
}

// #4439 — ONE ISSUE'S SYNC PAID FOR THE WHOLE BOARD, AND A DOZEN OF THEM SPENT THE HOUR.
//
// `sync project status` fires once per `issues` event and syncs exactly ONE issue — but to answer
// "is it already an item?" it read the board's entire item list, which GraphQL prices by node count
// (~100 points per 100-item page, and the board carries every issue synced since 2026-09-27, closed
// ones included). Measured on the 2026-10-01 window that opened 05:41:57Z: 12 `issues` runs went
// through it, and the 13th found 44 of 5,000 points left at 06:25:56Z — ~400 points a run, so a
// dozen issue events in one hour exhaust Eric's PAT and every sync behind them fails #4183's way.
// That is a normal hour here, not a burst: #4213 had already separated the burst case out.
//
// #4183 took the whole-board read off the per-ISSUE path inside one process (`cachedItems`, below);
// it could not help the per-RUN path, which is the only shape the events lane has. GitHub answers
// the narrow question directly: an Issue's own `projectItems` connection names the items it already
// belongs to — ~40 nodes for one issue, 1 point instead of ~400. The whole-board read stays for the
// callers that genuinely want it (a sweep reads it once and shares it across every issue) and as
// this lookup's own fallback, so a credential that cannot see `projectItems` degrades to today's
// cost instead of to a red `main`.
//
// ARCHIVED ITEMS STAY INVISIBLE, deliberately. `gh project item-list` hides them too, so asking with
// `includeArchived: false` keeps `resolveBoardItem`'s fail-closed archived message reachable rather
// than handing back an id whose card nobody can see.
/**
 * One issue's board items, selected from its `projectItems` nodes and shaped like the `item-list`
 * rows `resolveBoardItem`'s `cachedItems` already takes: a one-element list when the issue is on
 * project `projectNumber`, empty when it is not. Carries the card's Status (#6871 slice 2), so the
 * events lane skips a Status write that would change nothing, as the sweep already does. Pure —
 * the caller runs the GraphQL read.
 *
 * `issueUrl` is carried through rather than read back from GitHub because the match rule downstream
 * is `content.url` (`findBoardItem`), and the query was asked ABOUT this issue: the url is known.
 */
export function boardItemsFromProjectItems({ nodes = [], projectNumber, issueUrl } = {}) {
  const node = (nodes ?? []).find((n) => n?.id && n?.project?.number === projectNumber);
  return node
    ? [
        {
          id: node.id,
          ...(node.status?.name ? { status: node.status.name } : {}),
          ...priorityValues(node),
          ...cardFieldValues(node),
          content: { type: "Issue", url: issueUrl },
        },
      ]
    : [];
}

/**
 * A card's Priority and its "Synced priority" record from a GraphQL node's `priority` / `synced`
 * aliases (#6871), as `{priority, syncedPriority}` — only the keys GitHub actually set, so an unset
 * field reads as absent, the way `planPriority` expects. Pure.
 */
export function priorityValues(node) {
  const priority = node?.priority?.name;
  const synced = node?.synced?.text;
  return {
    ...(priority ? { priority } : {}),
    ...(synced ? { syncedPriority: synced } : {}),
  };
}

/**
 * A card's Kind, "Waiting on" text and Role from a GraphQL node's `kind` / `waiting` / `role`
 * aliases (#6871 slice 3, #6886 slice 1b), as `{kind, waitingOn, role}` — only the keys GitHub set,
 * so a field the board does not carry yet (or a card never written) reads as absent. Pure.
 */
export function cardFieldValues(node) {
  const kind = node?.kind?.name;
  const waitingOn = node?.waiting?.text;
  const role = node?.role?.name;
  return {
    ...(kind ? { kind } : {}),
    ...(waitingOn ? { waitingOn } : {}),
    ...(role ? { role } : {}),
  };
}

// #3979 — THE BOARD READS STALE FOR A FEW SECONDS AFTER SOMEONE ELSE'S ADD, and the add-or-find
// above (#3954) assumed it never did. Filing an issue applies several labels in a same-second
// burst; each `labeled` add is its own `issues` event and moneypenny-events.yml's concurrency key
// carries the label name on purpose (#716), so the syncs for one issue run SIDE BY SIDE. Measured
// on #3977: three runs at 02:06:26Z, one add won, and of the two that got `Content already exists`
// two seconds later, one found the new item in `item-list` and one did not — same board, same
// second, same 60-item count. `addProjectV2ItemById` commits before the items query serving a
// sibling job catches up.
//
// So "already exists but not in the list" is a race first and a permanent state second, and the
// single read could not tell them apart. Re-reading is what separates them: a just-added item
// appears within seconds, an ARCHIVED one never does. Truncation is not a race and never re-reads.
//
// #6775 — THE WHOLE-BOARD LIST CAN LAG FAR LONGER THAN THE ISSUE'S OWN INDEX. Filing #6774 raced
// three syncs again; the loser's three `item-list` reads (07:17:49Z–07:18:11Z, ~10s each across 8
// pages) never showed the item, while a sibling run 23 seconds later found it at once through the
// per-issue `projectItems` lookup above (#4439). So each re-read asks that lookup FIRST — 1 point,
// and a hit skips the ~8-point board read entirely — and only a miss pays for the whole list. A
// lookup that throws (a blind token, #4439's own case) just falls through to the list, unchanged.
export const BOARD_LOOKUP_ATTEMPTS = 3;
export const BOARD_LOOKUP_BASE_MS = 2000;

/**
 * Read the board for one issue's item, giving a lagging replica `attempts` tries with exponential
 * backoff between them. Returns the last page it saw either way, so the caller's fail-closed error
 * can quote real numbers. Stops early on a truncated page: a short list stays short however long
 * you wait, so re-reading it only spends six seconds restating a `--limit` bug.
 */
function readBoardUntilItemAppears({ lookupItems, listItems, issueUrl, attempts, baseMs, sleep }) {
  let seen = { items: [], counted: 0, truncated: false, reads: 0 };

  for (let n = 0; n < Math.max(1, attempts); n++) {
    if (n > 0) sleep(baseMs * 2 ** (n - 1));

    const own = lookupOwnItem(lookupItems, issueUrl);
    if (own) return { ...seen, reads: n + 1, item: own };

    const page = listItems() ?? {};
    const items = page.items ?? [];
    const counted = typeof page.totalCount === "number" ? page.totalCount : items.length;
    seen = { items, counted, truncated: counted > items.length, reads: n + 1 };

    const item = findBoardItem(items, issueUrl);
    if (item) return { ...seen, item };
    if (seen.truncated) break;
  }

  return seen;
}

/** The issue's own board item via the cheap per-issue lookup, or undefined on a miss or a throw. */
function lookupOwnItem(lookupItems, issueUrl) {
  if (!lookupItems) return undefined;
  try {
    return findBoardItem(lookupItems() ?? [], issueUrl);
  } catch {
    return undefined;
  }
}

/**
 * Get the board item for an issue whether or not it is already on the board: add it, and when
 * GitHub says it is already there, read its id back out of `item-list`. IO-free itself — the two
 * `gh` calls arrive as injected functions (projects-sync.mjs supplies the real ones), which is why
 * this decision lives in the pure module with the rest of the vocabulary.
 *
 * `listItems` hands back `{items, totalCount}`, and is re-read with backoff while the item is
 * missing (#3979, above). Still fails closed once the re-reads are spent — a silent miss here
 * would write Status to nothing at all — naming the two states that survive a re-read: a truncated
 * page, or an item GitHub counts but `item-list` won't show (an ARCHIVED item is the known case).
 *
 * `cachedItems` is a board list the caller ALREADY HOLDS (#4183): a whole-backlog sweep reads the
 * board once and hands the same list to every issue. A hit costs nothing at all — no `item-add`
 * mutation that was only ever going to come back "already exists", and no second `item-list`. A
 * miss falls straight into the add-first path below, unchanged, so the first sync of a brand-new
 * issue still costs one mutation and no list read; and a stale cache can only produce a miss, never
 * a false hit, because the match is on `content.url` against a list GitHub really returned.
 *
 * `lookupItems` (optional) is the per-issue read (#4439) — this issue's items only, as an array —
 * asked before every whole-board re-read once the add says "already exists" (#6775, above).
 */
export function resolveBoardItem({
  addItem,
  lookupItems,
  listItems,
  issueUrl,
  cachedItems,
  attempts = BOARD_LOOKUP_ATTEMPTS,
  baseMs = BOARD_LOOKUP_BASE_MS,
  sleep = sleepSync,
}) {
  const known = findBoardItem(cachedItems, issueUrl);
  if (known) return { item: known, added: false };

  try {
    return { item: addItem(), added: true };
  } catch (err) {
    const text = `${err?.stderr ?? ""} ${err?.message ?? ""}`;
    if (!isAlreadyOnBoardError(text)) throw err;

    const { item, items, counted, truncated, reads } = readBoardUntilItemAppears({
      lookupItems,
      listItems,
      issueUrl,
      attempts,
      baseMs,
      sleep,
    });
    if (item) return { item, added: false };

    throw new Error(
      `GitHub says ${issueUrl} is already on the board, but it is not among the ${items.length} ` +
        `items listed (${counted} counted) after ${reads} read${reads === 1 ? "" : "s"}. ` +
        (truncated
          ? "The item list came back truncated — raise the --limit on item-list."
          : "An archived item reads this way: un-archive it on the board, or delete it so the " +
            "next sync can re-add it."),
      { cause: err },
    );
  }
}

/**
 * The sentence a future repair session should find in the log instead of `unknown owner type`:
 * what `gh api graphql` says about the very same credential, which is the cause gh withheld.
 * Pure — projects-sync.mjs runs the probe and hands the result here.
 */
export function explainMaskedOwnerFailure({ ok = false, text = "" } = {}) {
  const head = "`gh project` failed with `unknown owner type` — gh hiding the real cause (#3914).";
  const probe = String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (ok) {
    return (
      `${head} A direct GraphQL call with the same GH_TOKEN succeeded, so the credential is ` +
      "good: a GitHub-side hiccup outlasted the retries, and re-running the job is the fix."
    );
  }
  // #4438: checked BEFORE the credential branch — gh can word a spent hour with `HTTP 403`, and
  // "re-save the secret" is the wrong repair for a quota. Keeps the probe's own phrase in the text,
  // which is what `boardSyncSkip` keys the soft skip on.
  if (isRateLimitExhausted(probe)) {
    return (
      `${head} The same GH_TOKEN's direct GraphQL call was refused for its rate limit: "${probe}" — ` +
      "a spent or throttled budget, not a code fault and not a bad credential."
    );
  }
  if (/Bad credentials|HTTP 401|Resource not accessible|HTTP 403/i.test(probe)) {
    return (
      `${head} The same GH_TOKEN also fails a direct GraphQL call: "${probe}". PROJECTS_PAT ` +
      "can read REST but not Projects v2 — re-save the secret with a classic PAT carrying the " +
      "`project` scope (the stale-secret failure projects-setup.yml's header already records)."
    );
  }
  if (isTransientGhError(probe)) {
    return `${head} The same GH_TOKEN hit a GitHub-side failure too: "${probe}" — transient, re-run.`;
  }
  return `${head} A direct GraphQL probe with the same GH_TOKEN said: "${probe || "(nothing)"}".`;
}

// THE VIEWS (three on 2026-09-29). projects-setup.mjs used to end with "views are one-time UI
// setup" printed to a workflow log nobody read, so the board shipped with only GitHub's default
// table. GitHub's REST API creates views (POST /users/{username}/projectsV2/{n}/views — layout,
// filter, visible_fields, group_by, vertical_group_by, sort_by) and has NO update or delete for them
// (docs.github.com/en/rest/projects/views), so the rule is create-if-missing by name. Columns,
// lanes, sort, hidden columns and a column's limit on an EXISTING view are a UI save, always; the
// default "View 1" table is left alone.
//   Flow     — kanban: one column per Status, one swimlane per Priority. The 2026-11-05 design
//              (#6871 §5) makes the view Eric built, "Kanban Board", the Flow; a session renames
//              the old Flow to "Flow (old)" first, so nothing is ever renamed onto a name this list
//              would create. Dragging a card between lanes sets its P label (projects-priority.mjs).
//   Backlog  — table of everything not Done, sorted by Priority.
//   Roadmap  — a dateless Now / Next / Later board: one column per Horizon, one swimlane per
//              Priority. Eric, 2026-09-29: the roadmap is a strategic time-horizon view that
//              informs priority, and nobody will maintain dates. GitHub's roadmap layout only
//              draws bars from date fields, so it was the wrong tool; a board over Horizon is the
//              classic Now/Next/Later roadmap. Target date stays on the project, unused.
//   Flow by priority — the 2026-11-05 design's Flow, made by the API instead of a click: Status
//              columns, Priority swimlanes, Backlog and Done filtered out, sorted by Kind, the
//              design's card fields (§5). It left this list in slice 2, when every create 404'd;
//              it is back because the cause was the path, not the token (#6883, below). Made new
//              it carries no column limit, so the only cap shown is the dial's own text (B3). The
//              old Flow and "Kanban Board" stay until Eric says to delete them (§12d).
// #6883, setup run 47843785317 (2026-12-07): the numeric-id path GitHub's OpenAPI documents
// (`/users/{user_id}/…`, @octokit/openapi-types 30.0.0) answers 404 under both API versions; the
// username path, like every other user-project REST route, created Roadmap on its first try with
// the same classic `project`-scope PAT. projects-views.mjs posts there first.
// `visibleFields` names the card fields a board view shows. Listing them is how "Synced priority"
// stays hidden on the views made here; a name the project does not report is skipped.
const CARD_FIELDS = ["Assignees", "Labels"];
const FLOW_CARD_FIELDS = [
  "Assignees",
  "Kind",
  "Waiting on",
  "In this column since",
  "Sub-issues progress",
];

export const VIEWS = [
  { name: "Flow", layout: "board", columnsBy: "Status" },
  {
    name: "Backlog",
    layout: "table",
    filter: "-status:Done",
    sortBy: "Priority",
  },
  {
    name: "Flow by priority",
    layout: "board",
    columnsBy: "Status",
    groupBy: "Priority",
    filter: "-status:Backlog,Done",
    sortBy: "Kind",
    visibleFields: FLOW_CARD_FIELDS,
  },
  {
    name: "Roadmap",
    layout: "board",
    columnsBy: "Horizon",
    groupBy: "Priority",
    filter: "-status:Done",
    visibleFields: CARD_FIELDS,
  },
];

/**
 * Which REST view-create bodies still need sending? Pure: takes the existing view names and a
 * field-name → numeric-id map, returns `{ name, body }` per missing view. Throws on a missing
 * field id so a renamed field fails loudly instead of creating an ungrouped view.
 */
export function viewsToCreate(existingNames = [], fieldIds = {}) {
  const have = new Set(existingNames);
  const id = (name) => {
    if (!(name in fieldIds)) throw new Error(`field "${name}" not found on the project`);
    return fieldIds[name];
  };
  return VIEWS.filter((v) => !have.has(v.name)).map((v) => {
    const body = { name: v.name, layout: v.layout };
    if (v.filter) body.filter = v.filter;
    if (v.columnsBy) body.vertical_group_by = [id(v.columnsBy)];
    if (v.groupBy) body.group_by = [id(v.groupBy)];
    if (v.sortBy) body.sort_by = [[id(v.sortBy), "asc"]];
    const visible = (v.visibleFields ?? []).filter((n) => n in fieldIds).map((n) => fieldIds[n]);
    if (visible.length) body.visible_fields = visible;
    return { name: v.name, body };
  });
}
