#!/usr/bin/env node
// THE SCRIPT BEFORE THE SESSION: clear a conflicted PR with code, and start Claude only when the
// conflict needs a judgment.
//
//   node scripts/moneypenny/conflict-first.mjs <pr-number>     # acts, needs GH_TOKEN (the App's)
//   node scripts/moneypenny/conflict-first.mjs <pr-number> --dry-run
//
// WHY. Every conflicted PR used to start an Opus session (moneypenny-repair.yml's `pr_number`
// entry). Read back from the job logs of 2026-12-06..20, 56 sessions cost $42.77, and most of them
// ended the same three ways, none of which is a judgment:
//   - 3 found the conflict already gone (Dependabot had rebased);
//   - 17 closed a research PR because `main` already held that event's newer assessment;
//   - about 20 kept both sides, two entries added at one spot of a list, or two sentences added to
//     the one long line that holds the audit's reviewer prompt.
// Replayed over those 56, this script settles 33, each the way the session did: 18 kept both sides,
// 12 closed, 3 already gone. The other 23 go to a session, some that a looser rule would also have
// got right: a wrong merge nobody watched costs more than a session, so doubt always goes that way.
//
// THE FOUR ANSWERS, in order (`decideConflict`, no network and no writes):
//   clean      the PR merges into `main` as it stands, or is already closed. One comment.
//   superseded a `research/<id>` PR that logged a pulse, where `main` logged one for the same event
//              since the PR branched, dated on or after it, and the PR holds nothing else `main`
//              lacks. A screen's row (no session, "no assessment made") is not a pulse. Closed,
//              naming what landed.
//   union      `refusalFor` allows every conflicted file and both sides only added
//              (conflict-union.mjs). Both kept, pushed as a merge commit.
//   session    anything else, and anything this script could not read.
//
// WHOSE PRS. Only a bot's own, open, out of draft and not waiting on a person: a draft, a held or
// `needs-*` PR, a stacked one and Eric's `platter/` batch all go to the session (`outOfScope`).
//
// WHAT IT NEVER DOES. No rebase, amend or force-push; no protected path (envelope.json, read from
// `main`); no playbook, guard, trading or credential file; no code, except sentences added to the
// one prose line named below. It never checks the PR out or runs a line of it: the merge is built
// from git objects, so the session after it finds the checkout untouched.
//
// FAILS OPEN. The workflow skips the session only on `session=false`. A crash, a refused push or an
// unreadable PR writes `session=true`, or nothing, and the session runs as it always did.
//
// The union is not typechecked here. The push goes out under the App token, so the PR's own CI runs
// on the merge commit and holds the merge if a kept pair disagrees.
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { breachOf } from "../envelope-scan.mjs";
import { isMain } from "../is-main.mjs";
import { unionOf } from "./conflict-union.mjs";
import { ghRest, sh, withRetry } from "./gh.mjs";
import { FOOTER, LABELS } from "./labels.mjs";
import { closeSupersededResearch, successorOf, successorText } from "./research-pr-sweep.mjs";

const RESEARCH_BRANCH = /^research\/([a-z0-9][a-z0-9.-]*)$/;
/** A PR stacked on an open parent waits for it, or needs stack-sync: the session's step 0. */
const STACKED = /\bstacked on\b[^\n]*#\d+/i;
/** Labels that say a person or a live session holds the PR. */
const HELD = new Set(
  [LABELS.holdMerge, LABELS.needsEric, LABELS.needsSession, LABELS.sessionHeld].map((l) => l.name),
);
/** Prose where two additions at one spot can both stand. Never an event's own ledger or its
 *  forward tests: there, two rows at one spot are one pulse written twice. */
const UNION_DOC = /^docs\/.+\.md$/;
const EVENT_FILES = /^docs\/research\/(?:events|forward-tests)\//;
/** The one code file that qualifies, for sentences added to its reviewer-prompt line alone:
 *  11 of the 56 sessions were this line, and each one that finished kept both sentences. */
const PROSE_LINE_FILE = ".claude/workflows/post-merge-audit.js";
/** The repair lane's own hard limit, kept here: these conflicts always get a judgment. */
const NEVER_UNATTENDED = /playbook|guard|trading|credential|secret|(?:^|\/)BOTS/i;

const AsyncFunction = (async () => undefined).constructor;

/** Compiles a workflow script without running it. It has a top-level `return` and `await`, so
 *  `node --check` refuses the healthy file too (the shape tests/support/run-workflow.ts reads). */
export function parses(source) {
  try {
    new AsyncFunction(source.replace("export const meta", "const meta"));
    return true;
  } catch {
    return false;
  }
}

/** git over the objects in `cwd`, bytes kept: a document's trailing newline is part of it. */
const gitIn =
  (cwd) =>
  (args, opts = {}) =>
    execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      stdio: "pipe",
      maxBuffer: 64 << 20,
      ...opts,
    });

/** The row the free screen writes (event-material-decide.mjs): a price check, not an assessment. */
const SCREEN_ROW =
  /^\|\s*(\d{4}-\d{2}-\d{2})\s*\|.*\*\*Deterministic screen \(no Claude session\)\.\*\*/gm;
const ASSESSED = /^\*\*Last assessed:\*\*\s*(\d{4}-\d{2}-\d{2})/gm;
const FT_ROW = /^\|\s*(FT-[A-Za-z0-9-]+)/gm;

const allOf = (text, re) => [...String(text ?? "").matchAll(re)].map((m) => m[1]);
/** What `after` holds beyond `before`, counting repeats. */
function beyond(after, before) {
  const rest = [...before];
  return after.filter((x) => {
    const i = rest.indexOf(x);
    if (i < 0) return true;
    rest.splice(i, 1);
    return false;
  });
}

/** Pure. The newest pulse a real session logged between two readings of one ledger, or null. A screen
 *  appends the same `**Last assessed:**` line, so each new screen row cancels one of its date. */
export function newPulse(before, after) {
  const assessed = beyond(allOf(after, ASSESSED), allOf(before, ASSESSED));
  const screened = beyond(allOf(after, SCREEN_ROW), allOf(before, SCREEN_ROW));
  return beyond(assessed, screened).sort().at(-1) ?? null;
}

/** A file at a commit, or null when the commit has none. */
function fileAt(git, ref, path) {
  try {
    return git(["show", `${ref}:${path}`]);
  } catch {
    return null;
  }
}

/** The trial merge, built from objects alone: `{ tree, conflicts: { path: { 1, 2, 3 } } }`. */
function trialMerge(git, head, main) {
  let out;
  let conflicted = false;
  try {
    out = git(["merge-tree", "--write-tree", "-z", head, main]);
  } catch (err) {
    if (err.status !== 1) throw err; // 1 is "it conflicts"; anything else is an error
    conflicted = true;
    out = err.stdout;
  }
  const [tree, ...records] = out.split("\0");
  const conflicts = {};
  let at = 0;
  for (; at < records.length; at += 1) {
    const stage = /^(\d+) ([0-9a-f]+) ([123])\t(.+)$/s.exec(records[at]);
    if (!stage) break; // the empty record that ends the list
    const [, mode, oid, n, path] = stage;
    conflicts[path] ??= {};
    conflicts[path][n] = { mode, oid };
  }
  // git said "it conflicts" and named no file: unreadable, never "clean".
  if (conflicted && Object.keys(conflicts).length === 0)
    throw new Error("unreadable conflict list");
  return { tree, conflicts, unlisted: unlistedConflict(records.slice(at + 1), conflicts) };
}

/** A conflict git only talks about, as when `main` split a folder in two and it cannot tell where a new
 *  file goes: no file entry, just a message (`<n> <n paths> <type> <text>`). Its type, or null. */
function unlistedConflict(records, conflicts) {
  for (let at = 0; at < records.length && /^\d+$/.test(records[at]); ) {
    const n = Number(records[at]);
    const paths = records.slice(at + 1, at + 1 + n);
    const type = records[at + 1 + n] ?? "";
    if (type.startsWith("CONFLICT") && !paths.some((p) => conflicts[p])) return type;
    at += n + 3;
  }
  return null;
}

/** What the PR holds that `main` does not, outside the event's own two files, or a forward test in
 *  them that only the PR registered. Null when a close would lose nothing. */
function onlyHere(git, { base, head, main, ledger, tests }) {
  const touched = git(["diff", "--name-only", "--no-renames", "-z", base, head]).split("\0");
  const other = touched.find(
    (p) => p && p !== ledger && p !== tests && fileAt(git, head, p) !== fileAt(git, main, p),
  );
  if (other) return `\`${other}\``;
  const [had, mine, theirs] = [base, head, main].map((ref) =>
    allOf(fileAt(git, ref, tests), FT_ROW),
  );
  return beyond(mine, had).find((id) => !theirs.includes(id)) ?? null;
}

/** Is this event's research already on `main`? Null when not, or when it is not a research PR. */
function supersededBy(git, { branch, base, head, main, paths }) {
  const eventId = RESEARCH_BRANCH.exec(branch)?.[1];
  if (!eventId) return null;
  const ledger = `docs/research/events/${eventId}.md`;
  const tests = `docs/research/forward-tests/${eventId}.md`;
  if (!paths.some((p) => p === ledger || p === tests)) return null;
  const [before, mine, theirs] = [base, head, main].map((ref) => fileAt(git, ref, ledger));
  const [prAssessed, mainAssessed] = [newPulse(before, mine), newPulse(before, theirs)];
  if (!(prAssessed && mainAssessed && mainAssessed >= prAssessed)) return null;
  const held = onlyHere(git, { base, head, main, ledger, tests });
  if (held) return { kind: "session", reason: `\`main\` has a newer pulse, but not ${held}` };
  return { kind: "superseded", eventId, prAssessed, mainAssessed };
}

/** Why a conflicted file cannot be merged by keeping both sides, or null. Pure. */
export function refusalFor(path, stages, protectedRules) {
  if (!(stages[1] && stages[2] && stages[3])) return "added, deleted or renamed on one side";
  if (new Set([1, 2, 3].map((n) => stages[n].mode)).size > 1) return "its file mode changed";
  if (breachOf(path, protectedRules)) return "a protected path";
  if (NEVER_UNATTENDED.test(path)) return "a trading, guard, playbook or credential file";
  if (EVENT_FILES.test(path)) return "a research ledger";
  if (!(UNION_DOC.test(path) || path === PROSE_LINE_FILE)) return "code";
  return null;
}

/** A blob as text, or null when it is not plain UTF-8: a decode that is not exact would rewrite it. */
function textOf(git, oid) {
  const bytes = git(["cat-file", "blob", oid], { encoding: "buffer" });
  const text = bytes.toString("utf8");
  return Buffer.from(text, "utf8").equals(bytes) ? text : null;
}

/** Both sides of every conflicted file, or the first reason one cannot be kept whole. */
function unionAll(git, conflicts, protectedRules) {
  const files = [];
  for (const [path, stages] of Object.entries(conflicts)) {
    const refused = refusalFor(path, stages, protectedRules);
    if (refused) return { reason: `\`${path}\` is ${refused}` };
    const [base, ours, theirs] = [1, 2, 3].map((n) => textOf(git, stages[n].oid));
    if (base === null || ours === null || theirs === null)
      return { reason: `\`${path}\` is not plain UTF-8 text` };
    const proseOnly = path === PROSE_LINE_FILE;
    const union = unionOf({ ours, base, theirs }, { proseOnly });
    if (union.reason) return { reason: `\`${path}\`: ${union.reason}` };
    if (proseOnly && !parses(union.text)) return { reason: `\`${path}\` would not parse` };
    files.push({ path, mode: stages[2].mode, text: union.text });
  }
  return { files };
}

/**
 * What to do with this conflict. Reads git objects in `cwd`; no network, no working tree, no write
 * outside the object store. `head` and `main` are commits.
 */
export function decideConflict({ cwd, branch, head, main }) {
  const git = gitIn(cwd);
  const { tree, conflicts, unlisted } = trialMerge(git, head, main);
  const paths = Object.keys(conflicts);
  if (unlisted) return { kind: "session", reason: `git reports a ${unlisted}` };
  if (paths.length === 0) return { kind: "clean" };
  const base = git(["merge-base", head, main]).trim();
  const superseded = supersededBy(git, { branch, base, head, main, paths });
  if (superseded) return superseded;
  // The envelope as `main` has it: a PR cannot loosen the list that judges it.
  const rules = JSON.parse(git(["show", `${main}:envelope.json`])).protected;
  const union = unionAll(git, conflicts, rules);
  if (union.reason) return { kind: "session", reason: union.reason };
  return { kind: "union", tree, files: union.files };
}

/** The merge commit for a union: the trial merge's tree with the resolved files in it. Its first
 *  parent is the PR's head, so the push is a plain fast-forward of the PR's own branch. */
export function commitUnion({ cwd, head, main, branch, tree, files }) {
  const git = gitIn(cwd);
  const dir = mkdtempSync(join(tmpdir(), "conflict-first-"));
  const env = { ...process.env, GIT_INDEX_FILE: join(dir, "index") };
  const bot = "github-actions[bot]";
  const email = "41898282+github-actions[bot]@users.noreply.github.com";
  try {
    git(["read-tree", tree], { env });
    for (const f of files) {
      const oid = git(["hash-object", "-w", "--stdin"], { input: f.text }).trim();
      git(["update-index", "--cacheinfo", `${f.mode},${oid},${f.path}`], { env });
    }
    const resolved = git(["write-tree"], { env }).trim();
    const message = `Merge branch 'main' into ${branch}`;
    return git(["commit-tree", resolved, "-p", head, "-p", main, "-m", message], {
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: bot,
        GIT_AUTHOR_EMAIL: email,
        GIT_COMMITTER_NAME: bot,
        GIT_COMMITTER_EMAIL: email,
      },
    }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const signed = (text) => `${text}\n\n— Moneypenny\n\n${FOOTER}`;
const list = (paths) => paths.map((p) => `- \`${p}\``).join("\n");

/** Pure. What each answer says on the PR. */
export const COMMENTS = {
  clean: () =>
    signed(
      "✅ **The conflict is already gone.** This branch merges into `main` as it stands, so nothing was pushed. A script checked this; no session ran.",
    ),
  union: ({ files, sha }) =>
    signed(
      `✅ **Conflict resolved: both sides kept.** Merge commit ${sha} brings \`main\` in, with no rebase and no force-push. In each file below, this PR and \`main\` had only added text at the same spot, so both additions stay:\n\n${list(files.map((f) => f.path))}\n\nA script did this; no session ran. The checks on this commit are the test of it.`,
    ),
  superseded: ({ eventId, prAssessed, mainAssessed, successor }) =>
    signed(
      `🧹 **Closing this PR: \`main\` already has this research.** Since this branch was cut, ${successorText(successor)} assessed \`${eventId}\` on **${mainAssessed}**; this PR's assessment is **${prAssessed}**. Keeping both would log one pulse twice.\n\nOutside that event's ledger and forward tests, this PR holds nothing \`main\` lacks. The research lane reads \`main\` fresh at the next pulse. The commits stay on this PR.`,
    ),
};

const comment = (n, body, run) => run("gh", ["pr", "comment", String(n), "--body", body]);

/** Fetches the PR's head and `main` as they are now, and says which commits they are. */
function fetchSides(number, run) {
  const refs = { head: `refs/conflict-first/${number}`, main: "refs/conflict-first/main" };
  run("git", [
    "fetch",
    "--quiet",
    "--no-tags",
    "origin",
    `+refs/pull/${number}/head:${refs.head}`,
    `+refs/heads/main:${refs.main}`,
  ]);
  const commit = (ref) => run("git", ["rev-parse", "--verify", `${ref}^{commit}`]);
  return { head: commit(refs.head), main: commit(refs.main) };
}

/** Pure. A PR this script must not touch, and why; null when it may. */
export function outOfScope(pr) {
  if (pr.base?.ref !== "main") return `its base is \`${pr.base?.ref}\`, not \`main\``;
  if (pr.head?.repo?.full_name !== pr.base?.repo?.full_name) return "it comes from a fork";
  if (pr.draft) return "it is a draft";
  if (pr.user?.type !== "Bot") return "a person opened it";
  if (pr.head.ref.startsWith("platter/")) return "it is Eric's held batch";
  if (STACKED.test(pr.body ?? "")) return "it is stacked on another PR";
  const held = (pr.labels ?? []).find((l) => HELD.has(l.name));
  if (held) return `it is held (\`${held.name}\`)`;
  return null;
}

/** Pushes the merge commit to the PR's own branch. The empty header beats any left-over
 *  credential (#4027); a branch that moved meanwhile refuses the push, and the session looks. */
function push(sha, branch, run) {
  const { GH_TOKEN: token, GITHUB_REPOSITORY: repo } = process.env;
  const url = `https://x-access-token:${token}@github.com/${repo}.git`;
  const header = "http.https://github.com/.extraheader=";
  try {
    run("git", ["-c", header, "push", "--quiet", url, `${sha}:refs/heads/${branch}`]);
  } catch (err) {
    // git names the remote in its error, token and all.
    throw new Error(`push refused: ${String(err.stderr ?? err.message).replaceAll(url, "origin")}`);
  }
}

/** The commit the PR's branch is at right now. The branch, not the PR: `refs/pull/<n>/head` lags it. */
const branchNow = (read, branch) => read(`git/ref/heads/${branch}`)?.object?.sha;

/** Closes a superseded PR, unless its branch gained a commit since it was judged. */
function close(decision, { pr, sides, run, read }) {
  const branch = pr.head.ref;
  const successor = successorOf(read, decision.eventId);
  const body = COMMENTS.superseded({ ...decision, successor });
  if (branchNow(read, branch) !== sides.head)
    throw new Error("the branch moved, nothing was closed");
  const { eventId } = decision;
  closeSupersededResearch({ prNumber: pr.number, branch, eventId, successor, body }, { run });
}

/** Acts on a decision that needs no session. `done.sha` is the merge commit, for `settled`. */
function act(decision, { pr, sides, run, read, done, merge }) {
  if (decision.kind === "clean") comment(pr.number, COMMENTS.clean(), run);
  else if (decision.kind === "superseded") close(decision, { pr, sides, run, read });
  else {
    const branch = pr.head.ref;
    done.sha = merge({ cwd: process.cwd(), branch, ...sides, ...decision });
    push(done.sha, branch, run);
    comment(pr.number, COMMENTS.union({ files: decision.files, sha: done.sha }), run);
  }
}

/** Did the act itself land? A close shows on the PR; a union only if the branch is at its commit,
 *  since a branch somebody else moved is not settled at all. */
function settled(decision, { pr, read, done }) {
  if (decision.kind === "clean") return true;
  if (decision.kind === "superseded") return read(`pulls/${pr.number}`).state === "closed";
  return Boolean(done.sha) && branchNow(read, pr.head.ref) === done.sha;
}

/**
 * The whole step. Returns `{ session, line }`; `session: true` is the answer to every doubt.
 */
export function conflictFirst(
  number,
  {
    dryRun = false,
    rest = ghRest,
    run = sh,
    decide = decideConflict,
    sides = fetchSides,
    merge = commitUnion,
  } = {},
) {
  const read = (path) => withRetry(() => rest(path));
  const pr = read(`pulls/${number}`);
  if (pr.state !== "open") return { session: false, line: `#${number} is already closed` };
  const skip = outOfScope(pr);
  if (skip) return { session: true, line: `#${number} goes to a session: ${skip}` };
  const at = sides(number, run);
  const decision = decide({ cwd: process.cwd(), branch: pr.head.ref, ...at });
  if (decision.kind === "session")
    return { session: true, line: `#${number} goes to a session: ${decision.reason}` };
  if (dryRun) return { session: false, line: `#${number} would end as ${decision.kind}` };
  const done = { sha: null };
  try {
    act(decision, { pr, sides: at, run, read, done, merge });
  } catch (err) {
    // The push, the close and the comment are separate calls. If the conflict is dealt with and
    // only what follows failed, a session would find nothing to do.
    if (!settled(decision, { pr, read, done })) throw err;
    return { session: false, line: `#${number} ${decision.kind}, then: ${err.message}` };
  }
  return { session: false, line: `#${number} ended as ${decision.kind}, no session` };
}

function main(args) {
  const number = Number(args.find((a) => /^\d+$/.test(a)));
  if (!number) throw new Error("usage: conflict-first.mjs <pr-number> [--dry-run]");
  const { session, line } = conflictFirst(number, { dryRun: args.includes("--dry-run") });
  console.log(`::notice::conflict script: ${line}`);
  const out = process.env.GITHUB_OUTPUT;
  if (out) appendFileSync(out, `session=${session}\n`);
}

if (isMain(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    // Exit 0 with no output: the step stays green and the session runs.
    const why = String(err?.message ?? err)
      .split("\n")[0]
      .slice(0, 300);
    console.log(`::warning::conflict script stopped, so a session takes it: ${why}`);
  }
}
