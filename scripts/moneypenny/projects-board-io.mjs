// PROJECTS V2 BOARD IO — the `gh` calls behind projects-sync.mjs, split out of it (a pure move, no
// behaviour change). Every GraphQL read and write the board sync makes lives here: the retrying
// `runGh` wrapper (#3914, #4183, #4213), the sweep's paginated board read (#4760), the project-shape
// read (#4933), the per-issue lookup (#4439), the add-by-id mutation (#5792) and the field writes
// (#4393 slice 4, #6886 slice 1b). The decisions stay in projects-sync.mjs, projects.mjs and their
// siblings; this file only asks GitHub and parses what it says. projects-sync.mjs re-exports every
// public name, so no caller's import moved.
import { ghRateLimit, sh, withRetry } from "./gh.mjs";
import {
  boardItemsFromProjectItems,
  cardFieldValues,
  explainMaskedOwnerFailure,
  isMaskedOwnerFailure,
  isRateLimitExhausted,
  isRetryableProjectsGhError,
  KIND,
  priorityValues,
  ROLE,
  runThroughRateLimit,
  SYNCED_PRIORITY,
  WAITING_ON,
} from "./projects.mjs";

const OWNER = "ejclark";
export const PROJECT_NUMBER = 2; // created by projects-setup.mjs's first live run (2026-09-27)

// `gh project item-list` defaulted to 30 rows and the board passed that on its first backfill, so
// every whole-board read asks for far more than the board will plausibly hold (the page cap in
// `readBoardItemsFromGh`, #4760); `resolveBoardItem` throws rather than guess if the list ever does
// come back truncated (#3954).
const ITEM_LIST_LIMIT = 1000;

/**
 * Asks the credential directly what `gh project` refused to say (#3914). Never throws — its entire
 * job is turning an opaque failure into a sentence, so a failure here is the answer, not an error.
 */
function probeGraphql() {
  try {
    return { ok: true, text: sh("gh", ["api", "graphql", "-f", "query=query{viewer{login}}"]) };
  } catch (err) {
    return { ok: false, text: `${err?.stderr ?? ""} ${err?.message ?? ""}` };
  }
}

/**
 * EVERY `gh` call in this module goes through here, so all of them get the same two things #3914
 * proved were missing: a retry that can actually see gh's masked transient
 * (`isRetryableProjectsGhError`), and — when it sticks — an error that names the cause instead of
 * handing the next repair session `unknown owner type` and a stack trace. `item-edit` had no retry
 * at all before this; it shells to the same subcommand family and fails the same way.
 *
 * `onStickyError` is the per-caller last word before the raw error escapes: only `gh project` can
 * produce `unknown owner type`, so only `ghProject` passes one (#4439 split this out so the
 * per-issue GraphQL read could share the rate-limit handling without inheriting that diagnosis).
 */
function runGh(call, argv, { onStickyError, input } = {}) {
  const run = () => (input === undefined ? sh("gh", argv) : sh("gh", argv, { input }));
  try {
    return withRetry(run, { isTransient: isRetryableProjectsGhError });
  } catch (err) {
    const text = `${err?.stderr ?? ""} ${err?.message ?? ""}`;
    // #4183: an exhausted hourly budget used to surface as a raw `child_process` stack trace, and
    // the repair session it dispatched spent its first ten minutes working out that "GraphQL: API
    // rate limit exceeded for user ID 3472134" was a quota, not a bug. `ghRateLimit` is free, so
    // asking GitHub for the reset stamp on the way out costs nothing and answers that in one line.
    // #4213: the same question also answers whether it is a quota AT ALL — `runThroughRateLimit`
    // rides out a throttled burst rather than failing `main` for a squeeze that clears in a minute.
    if (isRateLimitExhausted(text)) {
      return runThroughRateLimit({ call, run, firstError: err, readBudget: ghRateLimit });
    }
    onStickyError?.(text, err);
    throw err;
  }
}

export function ghProject(args) {
  return runGh(`\`gh project ${args[0]}\``, ["project", ...args], {
    onStickyError: (text, err) => {
      if (!isMaskedOwnerFailure(text)) return;
      throw new Error(explainMaskedOwnerFailure(probeGraphql()), { cause: err });
    },
  });
}

// #4760 — THE SWEEP'S BOARD READ ASKS ONLY FOR WHAT THE SWEEP READS. `gh project item-list` asked
// `fieldValues(first:100)` under every card, and GraphQL prices a connection by the `first` of
// everything nested in it — ~310 points a sweep at ~565 cards (measured 2026-10-25: back-to-back
// sweeps 4998 → 4688). board-sync.yml sweeps on every push to main, so 9 pushes spent Eric's hour:
// 47 of 143 sweeps refused on 2026-10-19/20, and every per-issue sync behind them skipped. 138 of
// those 143 sweeps wrote nothing. The consumers read four things — `id`, `content.url`, `status`
// and `totalCount` — so this asks for exactly those, with Status as one `fieldValueByName` object
// rather than a connection: `items(first:100)` is the only connection, 1 point per page by GitHub's
// formula. `rateLimit` rides in the same request so every sweep logs what it really spent — that
// logged number is the issue's After line, and the first live run is the test of the estimate.
//
// ARCHIVED CARDS ARE DROPPED here, as `item-list` dropped them, so `resolveBoardItem`'s archived
// message stays reachable. They leave `totalCount` too — otherwise `boardItemsOrThrow` would read
// every archived card as truncation. A page cap stops a runaway cursor; a capped read still counts
// more than it returns, so the truncation guards refuse it instead of reporting a half board.
// #6871: Priority and its hidden record ride along as two more single objects, not connections —
// the same price rule as Status above. A field the board does not carry yet answers null.
const PRIORITY_VALUES = `priority: fieldValueByName(name:"Priority"){ ... on ProjectV2ItemFieldSingleSelectValue{ name } }
        synced: fieldValueByName(name:"${SYNCED_PRIORITY}"){ ... on ProjectV2ItemFieldTextValue{ text } }`;

// #6871 slice 3: Kind and "Waiting on" ride along the same way. A field the board does not carry yet
// answers null, so a sweep before the setup dispatch reads them as unset. "In this column since" is
// write-only: the sync stamps it when Status changes and never needs to read it back. Role (#6886
// slice 1b) rides the same way, one more single object.
const CARD_VALUES = `kind: fieldValueByName(name:"${KIND}"){ ... on ProjectV2ItemFieldSingleSelectValue{ name } }
        waiting: fieldValueByName(name:"${WAITING_ON}"){ ... on ProjectV2ItemFieldTextValue{ text } }
        role: fieldValueByName(name:"${ROLE}"){ ... on ProjectV2ItemFieldSingleSelectValue{ name } }`;

const BOARD_ITEMS_QUERY = `query($owner:String!,$project:Int!,$after:String){
  user(login:$owner){ projectV2(number:$project){
    items(first:100, after:$after){ totalCount pageInfo{ hasNextPage endCursor }
      nodes{ id isArchived
        content{ __typename ... on Issue{ url } ... on PullRequest{ url } }
        status: fieldValueByName(name:"Status"){ ... on ProjectV2ItemFieldSingleSelectValue{ name } }
        ${PRIORITY_VALUES}
        ${CARD_VALUES}
      } }
  } }
  rateLimit{ cost remaining resetAt }
}`;

/**
 * Every card on the board as `{items:[{id, status?, content:{type, url?}}], totalCount}` — the
 * shape `gh project item-list --format json` returned, at ~1 point per 100 cards (#4760). `gh` and
 * `log` injected so the argv, the pagination and the archived filter are provable without a network.
 */
export function readBoardItemsFromGh({
  gh = (argv) => runGh("`gh api graphql` (board items)", argv),
  log = console.log,
  maxPages = Math.ceil(ITEM_LIST_LIMIT / 100),
} = {}) {
  const items = [];
  let reported;
  let archived = 0;
  let cost = 0;
  let remaining;
  let pages = 0;
  let after;
  while (pages < maxPages) {
    const argv = [
      "api",
      "graphql",
      "-f",
      `query=${BOARD_ITEMS_QUERY}`,
      "-F",
      `owner=${OWNER}`,
      "-F",
      `project=${PROJECT_NUMBER}`,
    ];
    if (after) argv.push("-f", `after=${after}`);
    const data = JSON.parse(gh(argv) || "null")?.data;
    const page = data?.user?.projectV2?.items;
    if (!page) throw new Error(`project #${PROJECT_NUMBER} not found under ${OWNER}`);
    pages += 1;
    reported = page.totalCount;
    cost += data.rateLimit?.cost ?? 0;
    remaining = data.rateLimit?.remaining ?? remaining;
    for (const node of page.nodes ?? []) {
      if (!node?.id) continue;
      if (node.isArchived) {
        archived += 1;
        continue;
      }
      const { __typename, url } = node.content ?? {};
      items.push({
        id: node.id,
        ...(node.status?.name ? { status: node.status.name } : {}),
        ...priorityValues(node),
        ...cardFieldValues(node),
        content: __typename ? { type: __typename, ...(url ? { url } : {}) } : null,
      });
    }
    if (!(page.pageInfo?.hasNextPage && page.pageInfo.endCursor)) break;
    after = page.pageInfo.endCursor;
  }
  log(
    `board read: ${items.length} item(s) in ${pages} page(s), ${cost} graphql point(s) spent, ` +
      `${remaining ?? "?"} left (#4760)`,
  );
  const totalCount = typeof reported === "number" ? reported - archived : items.length;
  return { items, totalCount };
}

// #4933 — THE PER-RUN READS SKIP gh's OWNER LOOKUP. Every `gh project <cmd> --owner ejclark` first
// runs gh's `UserOrgOwner` query, which asks for BOTH `user(login)` and `organization(login)` and
// counts on the org half failing with exactly `NOT_FOUND`; any other error shape on either half
// becomes `unknown owner type` (cli/cli queries.go, `OwnerIDAndType`). So each call paid a second
// query whose only job is to rediscover a hard-coded constant, through the one path that destroys
// GitHub's error. Run 37881706331 lost `field-list` there three times in ~8s while a plain GraphQL
// probe on the same token succeeded. Asked of `user(login)` directly, a GitHub fault keeps its own
// words, which `isTransientGhError` already retries (#4675's "Something went wrong" included).
// A token blind to the board gets `projectV2: null` + NOT_FOUND and gh exits non-zero — still loud.
// `item-add` left it in #5792 (see `addIssueToBoardFromGh`) — every brand-new issue's first sync
// runs it, so "rarely runs" was never true of the add — and `item-list` in #4760
// (`readBoardItemsFromGh`), for its price rather than its owner lookup. An option's `color` and
// `description` ride along (#6871 slice 2): `statusFieldUpdate` rewrites a column whose dial
// sentence went stale, which a names-only read could never see.
const PROJECT_SHAPE_QUERY = `query($owner:String!,$project:Int!){
  user(login:$owner){ projectV2(number:$project){ id number
    fields(first:100){ nodes{
      __typename
      ... on ProjectV2FieldCommon{ id name }
      ... on ProjectV2SingleSelectField{ options{ id name color description } }
    } }
  } }
}`;

/**
 * The project's id and its fields, shaped like `gh project list` / `field-list` rows, in one
 * GraphQL call with no owner lookup (#4933). `gh` injected so the argv and the fail-closed parse
 * are provable without a network call.
 */
export function readProjectShapeFromGh({
  gh = (argv) => runGh("`gh api graphql` (project fields)", argv),
} = {}) {
  const out = gh([
    "api",
    "graphql",
    "-f",
    `query=${PROJECT_SHAPE_QUERY}`,
    "-F",
    `owner=${OWNER}`,
    "-F",
    `project=${PROJECT_NUMBER}`,
  ]);
  const node = JSON.parse(out || "null")?.data?.user?.projectV2;
  if (!node?.id) throw new Error(`project #${PROJECT_NUMBER} not found under ${OWNER}`);
  const fields = (node.fields?.nodes ?? [])
    .filter((f) => f?.id && f?.name)
    .map(({ __typename, id, name, options }) => ({
      id,
      name,
      type: __typename,
      ...(options ? { options } : {}),
    }));
  return { project: { id: node.id, number: node.number }, fields };
}

export function readFieldsFromGh() {
  return readProjectShapeFromGh().fields;
}

// The one question the events lane actually has — "which item does THIS issue already have on the
// board?" — asked of the issue instead of of the board (#4439, see projects.mjs's block above
// `boardItemsFromProjectItems` for the arithmetic). `first: 20` is generous: an issue on more than a
// couple of projects is already unusual, and the nodes are two fields each, so the whole read prices
// out at a single point against the ~400 one `item-list` costs.
//
// THE `projectOwner` ALIAS IS THE LOAD-BEARING HALF, not decoration. A token that cannot SEE the
// project gets `projectItems: {nodes: []}` — indistinguishable from "this issue is not on the board",
// and a FALSE miss is the one outcome worse than the bug being fixed: it would send every sync down
// the `item-add` → "Content already exists" → re-read-the-whole-list path, three board pages instead
// of one. Asking for the project's id in the same breath makes that case LOUD: GitHub answers
// `NOT_FOUND` and gh exits non-zero (verified 2026-10-01 against this session's App token, which is
// blind to a personal-account project exactly as this module's header says), so `itemsFor`'s fallback
// takes over and the run costs what it costs today. An empty `nodes` can then only mean what it says.
const ISSUE_PROJECT_ITEMS_QUERY = `query($owner:String!,$repo:String!,$number:Int!,$projectOwner:String!,$project:Int!){
  projectOwner: user(login:$projectOwner){ projectV2(number:$project){ id } }
  repository(owner:$owner,name:$repo){
    issue(number:$number){
      projectItems(first:20,includeArchived:false){ nodes{ id project{ number }
        status: fieldValueByName(name:"Status"){ ... on ProjectV2ItemFieldSingleSelectValue{ name } }
        ${PRIORITY_VALUES}
        ${CARD_VALUES} } }
    }
  }
}`;

/**
 * One issue's board items over GraphQL — the events lane's whole board bill, ~1 point (#4439).
 *
 * Exported with `gh` injected so the two things that make it safe are provable without a network
 * call: the argv it asks (both halves of the query, this issue's number) and the fail-closed read of
 * a response whose `projectOwner` came back blind.
 */
export function readIssueItemsFromGh(
  issue,
  { gh = (argv) => runGh("`gh api graphql` (one issue's project items)", argv) } = {},
) {
  const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? "ejclark/skynet-capital").split("/");
  const out = gh([
    "api",
    "graphql",
    "-f",
    `query=${ISSUE_PROJECT_ITEMS_QUERY}`,
    "-F",
    `owner=${owner}`,
    "-F",
    `repo=${repo}`,
    "-F",
    `number=${Number(issue?.number)}`,
    "-F",
    `projectOwner=${OWNER}`,
    "-F",
    `project=${PROJECT_NUMBER}`,
  ]);
  const data = JSON.parse(out || "null")?.data;
  if (!data?.projectOwner?.projectV2?.id) {
    throw new Error(
      `this token cannot see project #${PROJECT_NUMBER} under ${OWNER}, so an empty projectItems ` +
        "list would be a false miss — reading the board instead (#4439).",
    );
  }
  return boardItemsFromProjectItems({
    nodes: data.repository?.issue?.projectItems?.nodes,
    projectNumber: PROJECT_NUMBER,
    issueUrl: issue?.html_url,
  });
}

export function readProjectFromGh() {
  return readProjectShapeFromGh().project;
}

// #5792 — THE ADD SKIPS gh's OWNER LOOKUP TOO. Run 39184644834 lost `gh project item-add 2 --owner
// ejclark` for brand-new #5791 to the same masked `unknown owner type` #4933 took off the reads,
// while the GraphQL probe on the same token succeeded. `item-add` is a thin wrapper over this one
// mutation; asked directly with ids we already hold (the board's from `board.project()`, the issue's
// `node_id` from its REST read), a GitHub fault keeps its own words for `isTransientGhError`, and a
// second add still answers `Content already exists in this project` for `resolveBoardItem`.
const ADD_ITEM_MUTATION = `mutation($project:ID!,$content:ID!){
  addProjectV2ItemById(input:{projectId:$project,contentId:$content}){ item{ id } }
}`;

/**
 * Put one issue on the board by id, shaped like the `item-list` row `findBoardItem` matches on, so
 * `noteAdded` keeps a cached list honest. `gh` injected so the argv and the fail-closed parse are
 * provable without a network call.
 */
export function addIssueToBoardFromGh(
  { projectId, issue },
  { gh = (argv) => runGh("`gh api graphql` (addProjectV2ItemById)", argv) } = {},
) {
  if (!projectId) throw new Error(`no project id for #${PROJECT_NUMBER} — cannot add to the board`);
  if (!issue?.node_id) {
    throw new Error(`issue ${issue?.html_url ?? "?"} has no node_id — cannot add it to the board`);
  }
  const out = gh([
    "api",
    "graphql",
    "-f",
    `query=${ADD_ITEM_MUTATION}`,
    "-F",
    `project=${projectId}`,
    "-F",
    `content=${issue.node_id}`,
  ]);
  const id = JSON.parse(out || "null")?.data?.addProjectV2ItemById?.item?.id;
  if (!id)
    throw new Error(`adding ${issue.html_url} to project #${PROJECT_NUMBER} returned no item`);
  return { id, content: { type: "Issue", url: issue.html_url } };
}

// THE STATUS FIELD'S OPTION LIST, WRITTEN IN PLACE (#4393 slice 4). `updateProjectV2Field` REPLACES
// the whole `singleSelectOptions` list (verified against GitHub's GraphQL schema — gh CLI has no
// subcommand that edits an existing field's options). Each option input carries an optional `id`
// (introspected live 2026-10-05: `ProjectV2SingleSelectFieldOptionInput { id, name, color,
// description }`), and `statusFieldUpdate` (projects.mjs) fills it for every option that survives,
// so a rename keeps its cards and a new option is simply added. Shared by projects-setup.mjs (the
// one-time provisioning) and projects-reconcile.mjs (which applies it on the first push after the
// option list in projects.mjs changes, so nobody has to remember the dispatch).
const UPDATE_STATUS_OPTIONS_MUTATION = `
  mutation($fieldId: ID!, $options: [ProjectV2SingleSelectFieldOptionInput!]) {
    updateProjectV2Field(input: { fieldId: $fieldId, singleSelectOptions: $options }) {
      projectV2Field {
        ... on ProjectV2SingleSelectField {
          id
          options { id name }
        }
      }
    }
  }
`;

/**
 * Send `options` as a single-select field's whole option list — Status's (`statusFieldUpdate`) or,
 * since #6886 slice 1b, Role's (`roleFieldUpdate`). The mutation is the same for any field.
 */
export function writeStatusOptions(fieldId, options) {
  const body = JSON.stringify({
    query: UPDATE_STATUS_OPTIONS_MUTATION,
    variables: { fieldId, options },
  });
  const out = runGh("`gh api graphql` (updateProjectV2Field)", ["api", "graphql", "--input", "-"], {
    input: body,
  });
  return JSON.parse(out || "null")?.data?.updateProjectV2Field?.projectV2Field ?? null;
}

// #6886 slice 1b — THE SWEEP MAKES THE ROLE FIELD ITSELF, so no setup dispatch has to be
// remembered: the merge that adds a seat's `role` to the registry also puts it on the board, on the
// same push, the way `ensureStatusColumns` does for a new column. The input shape is GitHub's
// `CreateProjectV2FieldInput` (projectId, dataType, name, singleSelectOptions); the first sweep after
// this merges is its live test, and a failure there is logged, never fatal (projects-reconcile.mjs).
const CREATE_SINGLE_SELECT_MUTATION = `
  mutation($projectId: ID!, $name: String!, $options: [ProjectV2SingleSelectFieldOptionInput!]) {
    createProjectV2Field(input: {
      projectId: $projectId, dataType: SINGLE_SELECT, name: $name, singleSelectOptions: $options
    }) {
      projectV2Field { ... on ProjectV2SingleSelectField { id name options { id name } } }
    }
  }
`;

/** Create a single-select field named `name` carrying `options` (`{name, color, description}`). */
export function createSingleSelectField(
  { projectId, name, options },
  { gh = (argv, input) => runGh("`gh api graphql` (createProjectV2Field)", argv, { input }) } = {},
) {
  const body = JSON.stringify({
    query: CREATE_SINGLE_SELECT_MUTATION,
    variables: { projectId, name, options },
  });
  const out = gh(["api", "graphql", "--input", "-"], body);
  const field = JSON.parse(out || "null")?.data?.createProjectV2Field?.projectV2Field;
  if (!field?.id) throw new Error(`creating the "${name}" field returned no field`);
  return field;
}
