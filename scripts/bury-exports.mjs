#!/usr/bin/env node
// BURY EXPORTS: the dead-code clean-up a script can do, so no Claude session is spent on it.
//
//   node scripts/bury-exports.mjs                 # what it would do; writes nothing
//   node scripts/bury-exports.mjs --write         # do it: edit, format, ledger row, budget
//   ... --limit <files>      # default 12, so a PR stays one screen to skim
//   ... --report <file>      # knip's JSON from a file instead of running knip (dry run only)
//   ... --json
//   node scripts/bury-exports.mjs --next          # who does dead-scan's next target: see nextOwner
//
// WHY. The dead-code coach's daily rep is a Claude agent. Read back from
// loop-iterations/governor-bury.jsonl, 13 reps from 2026-12-07 to 12-18 used 18.3M tokens, and 12 of
// them did one thing: take `export` off symbols that only their own file reads. That is a text edit
// with a rule. Replayed on those 12 reps' own starting trees, this made
// the same edits in 11, byte for byte; in the 12th it also dropped 4 names Claude left in a .d.mts.
//
// THE RULE (one symbol at a time):
//   un-export   knip flags it, its own file still reads it, and no other file names both it and the
//               module it lives in. A script's `.d.mts` loses the declaration in the same edit.
//   leave it    everything else, each with its reason: an unused file, a symbol nothing reads (that is
//               a deletion, and .claude/skills/bury/SKILL.md judges those), a re-export, a protected
//               path, a comment that says the export is meant, a file an open PR touches.
//
// WHAT KEEPS IT SAFE. knip read the module graph, specs included; the name search covers what the
// graph cannot see (a workflow, a config file, a spawned script). A wrong un-export is a compile error,
// not a behaviour change: the job typechecks before it pushes, and the PR's own CI runs every test
// before it can merge.
//
// Exit 0 with nothing to do; 1 when knip, the dial or an open-PR read failed, or when the debt did not
// fall by as much as was un-exported. Nothing is ever half-reported: a failure before the push leaves
// no branch behind.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { namedElsewhere, SOURCE, twinOf } from "./bury/named.mjs";
import { dropFromTwin, unexport } from "./bury/source.mjs";
import { breachOf } from "./envelope-scan.mjs";
import { isMain } from "./is-main.mjs";
import { ghRestAll } from "./moneypenny/gh.mjs";
import { workGate } from "./moneypenny/work-gate.mjs";

/** Files one run may change. */
const MAX_FILES = 12;
/** A PR that is already clearing dead code: this script's own, a coach's rep, or a whole cycle. */
const DEBT_PR = /^refactor\/(?:bury-|governed-cycle-)/;
/** Days a dead-code PR may sit open before the run it blocks says so as a warning. */
const STALE_DAYS = 2;
/** Where a symbol can be named outside knip's graph: the drill's own list, less the docs. */
const SEARCHED = /\.(?:[cm]?[jt]sx?|json|toml|ya?ml|sh)$/;
const NOT_SEARCHED = /^(?:docs|loop-iterations|fixtures)\/|(?:^|\/)package-lock\.json$/;
const PROTECTED = JSON.parse(
  readFileSync(new URL("../envelope.json", import.meta.url), "utf8"),
).protected;

const sizeOf = (f) => (f.exports?.length ?? 0) + (f.types?.length ?? 0);
const isApp = (file) => file.startsWith("app/");

/** Pure. knip's flagged files with an export to take off, in dead-scan.mjs's own order: the root
 *  project first, then app/, the file with the most first. Unused files are named, never edited. */
export function flaggedFiles(report) {
  const issues = report.issues ?? [];
  const inApp = (f) => isApp(f.file);
  const ordered = [issues.filter((f) => !inApp(f)), issues.filter(inApp)].flatMap((scope) =>
    scope.filter((f) => sizeOf(f) > 0).sort((a, b) => sizeOf(b) - sizeOf(a)),
  );
  const unused = [
    ...(report.files ?? []),
    ...issues.filter((f) => (f.files?.length ?? 0) > 0).map((f) => f.file),
  ];
  return {
    unused,
    files: ordered
      .filter((f) => !unused.includes(f.file))
      .map((f) => ({
        file: f.file,
        names: [...(f.exports ?? []), ...(f.types ?? [])].map((x) => x.name),
      })),
  };
}

/** Pure. The debt number dead-scan.mjs keeps for both projects together: files, exports and types. */
export const debtOf = (report) =>
  (report.files?.length ?? 0) +
  (report.issues ?? []).reduce((n, f) => n + sizeOf(f) + (f.files?.length > 0 ? 1 : 0), 0);

/** One symbol: the new text of its file and its twin, or why it stays. */
function buryOne({ file, name, text, twin }, corpus) {
  const other = namedElsewhere({ file, name }, corpus);
  if (other) return { reason: `${other} names it` };
  const done = unexport(text, name);
  if (done.reason) return done;
  if (twin === null) return { text: done.text, twin };
  const without = dropFromTwin(twin, name);
  return without.reason ? without : { text: done.text, twin: without.text };
}

/** One file: every symbol tried in turn on the text the last one left. */
function buryFile({ file, names }, { read, corpus }) {
  const twinPath = twinOf(file);
  let text = read(file);
  let twin = twinPath ? read(twinPath) : null;
  const buried = [];
  const left = [];
  for (const name of names) {
    const one =
      text === null ? { reason: "unreadable" } : buryOne({ file, name, text, twin }, corpus);
    if (one.reason) left.push({ file, name, reason: one.reason });
    else {
      ({ text, twin } = one);
      buried.push(name);
    }
  }
  const edits = buried.length > 0 ? [{ path: file, text }] : [];
  if (buried.length > 0 && twinPath && twin !== read(twinPath))
    edits.push({ path: twinPath, text: twin });
  return { file, buried, left, edits };
}

/** Why a whole file is not this script's to edit, or null. */
function refuseFile(file, busy) {
  if (!SOURCE.test(file)) return "not a .ts, .tsx or .mjs file";
  if (breachOf(file, PROTECTED)) return "a protected path";
  if (busy[file]) return `open PR #${busy[file]} touches it`;
  return null;
}

/**
 * Pure over its reads. The plan: `{ files: [{ file, buried, edits }], left: [{ file, name?, reason }],
 * waiting }`. `waiting` counts the flagged files past the limit, not looked at this run.
 */
export function planBury(report, { read, corpus, busy = {}, limit = MAX_FILES }) {
  const { files, unused } = flaggedFiles(report);
  const left = unused.map((file) => ({
    file,
    reason: "an unused file: deleting it is a judgment",
  }));
  const done = [];
  let looked = 0;
  for (const flagged of files) {
    if (done.length === limit) break;
    looked += 1;
    const refused = refuseFile(flagged.file, busy);
    if (refused) {
      left.push({ file: flagged.file, reason: refused });
      continue;
    }
    const result = buryFile(flagged, { read, corpus });
    left.push(...result.left);
    if (result.buried.length > 0) done.push(result);
  }
  return { files: done, left, waiting: files.length - looked };
}

const clearing = ({ debt, since }) =>
  `#${debt} is already clearing dead code${since ? `, open since ${since.slice(0, 10)}` : ""}`;

/**
 * Pure. Whose is the target `dead-scan.mjs --candidate` names? That one is always outside app/, so
 * app/ is left out here too. The daily loops routine asks before it spends a Claude rep
 * (docs/process/LOOPS-ROUTINE.md step 7), so the open PRs are read as the write run reads them:
 *   script    every export flagged in it comes off here, on this evening's run
 *   session   one does not, or the file is unused: a judgment, with the first reason
 *   waiting   an open PR is clearing dead code or touches the file; the PR is named
 *   none      nothing is flagged
 */
export function nextOwner(report, { debt = null, since, ...reads }) {
  const root = {
    files: (report.files ?? []).filter((f) => !isApp(f)),
    issues: (report.issues ?? []).filter((f) => !isApp(f.file)),
  };
  const { unused, files } = flaggedFiles(root);
  const file = unused[0] ?? files[0]?.file;
  if (!file) return { owner: "none" };
  if (debt) return { owner: "waiting", file, reason: clearing({ debt, since }) };
  const pr = reads.busy?.[file];
  if (pr) return { owner: "waiting", file, reason: `open PR #${pr} touches it` };
  if (unused[0]) return { owner: "session", file, reason: "an unused file" };
  const only = root.issues.filter((f) => f.file === file);
  const [stays] = planBury({ issues: only }, { ...reads, limit: 1 }).left;
  return stays
    ? { owner: "session", file, reason: stays.reason }
    : { owner: "script", file, reason: "every export in it comes off here" };
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const countOf = (plan) => plan.files.reduce((n, f) => n + f.buried.length, 0);

/** Pure. The one line a run ends on. */
export function reportLine(plan) {
  const waiting = plan.waiting > 0 ? `, ${plural(plan.waiting, "file")} not looked at yet` : "";
  return `bury: ${plural(countOf(plan), "export")} in ${plural(plan.files.length, "file")}, ${plan.left.length} left for a session${waiting}`;
}

/** Pure. What the ledger row and the commit say moved. */
const changedLine = (plan) =>
  `script: un-exported ${plural(countOf(plan), "symbol")} read only inside their own files: ${plan.files
    .map((f) => `${f.file} (${f.buried.join(", ")})`)
    .join("; ")}`;

/** Pure. The PR a run opens, as the body of the REST call that opens it. */
export function buryPr(plan, { before, after, branch }) {
  const n = countOf(plan);
  const rows = plan.files.map(
    (f) => `| \`${f.file}\` | ${f.buried.map((b) => `\`${b}\``).join(", ")} |`,
  );
  return {
    title: `refactor: un-export ${plural(n, "symbol")} nothing outside ${n === 1 ? "its file" : "their files"} reads`,
    head: branch,
    base: "main",
    body: [
      "## Summary",
      "",
      `- A script took \`export\` off ${plural(n, "symbol")} in ${plural(plan.files.length, "file")}. No Claude session ran.`,
      `- Dead-code count: ${before} to ${after}. Nothing behaves differently: each symbol is still there, for its own file.`,
      "- Auto-merges on green. If a check fails, a symbol was needed after all: close this PR.",
      "",
      "| File | No longer exported |",
      "|---|---|",
      ...rows,
      "",
      `Left for a session: ${plan.left.length}. Run \`node scripts/bury-exports.mjs\` for each one's reason.`,
    ].join("\n"),
  };
}

// ── the live half ───────────────────────────────────────────────────────────────────────────────

const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 << 20,
    ...opts,
  });

/** knip's report, by the same call dead-scan.mjs makes. An empty answer is an error, not a clean tree. */
function knip() {
  const out = run("npx", ["knip", "--no-exit-code", "--reporter", "json"]);
  const report = JSON.parse(out);
  if (!Array.isArray(report.issues)) throw new Error("knip printed no issues list");
  return report;
}

/** Every tracked file a symbol could be named in, as `[path, text]`. */
function readCorpus() {
  return run("git", ["ls-files"])
    .split("\n")
    .filter((p) => SEARCHED.test(p) && !NOT_SEARCHED.test(p) && existsSync(p))
    .map((p) => [p, readFileSync(p, "utf8")]);
}

const readOr = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null);

/** Open PRs: the oldest already clearing dead code, with the time it opened, or null; and which PR
 *  touches which file. */
export function openWork(rest = ghRestAll) {
  const prs = rest("pulls?state=open");
  const [debt] = prs
    .filter((p) => DEBT_PR.test(p.head?.ref ?? ""))
    .sort((a, b) => a.number - b.number);
  if (debt) return { debt: debt.number, since: debt.created_at, busy: {} };
  const busy = {};
  for (const pr of prs)
    for (const f of rest(`pulls/${pr.number}/files`)) busy[f.filename] = pr.number;
  return { debt: null, busy };
}

const LIVE = {
  knip,
  corpus: readCorpus,
  read: readOr,
  gate: workGate,
  open: openWork,
  run,
  write: writeFileSync,
  now: Date.now,
};

/**
 * A `--write` run. `{ outcome, line, plan?, before?, after? }`, where `outcome` is `halted`, `pr-open`,
 * `nothing-to-do` or `buried`. `stale` marks a run blocked by a PR nobody has closed.
 * Tokens are written as 0: the ledger keeps a real 0 for a script's work.
 */
export function buryNow({ limit = MAX_FILES } = {}, io = LIVE) {
  const gate = io.gate();
  if (!gate.dispatch) return { outcome: "halted", line: `bury: nothing done, ${gate.reason}` };
  const { debt, since, busy } = io.open();
  if (debt) {
    const stale = io.now() - Date.parse(since) > STALE_DAYS * 86_400_000;
    const ask = stale ? ". Merge or close it: every clean-up waits on it" : "";
    return {
      outcome: "pr-open",
      stale,
      line: `bury: nothing done, ${clearing({ debt, since })}${ask}`,
    };
  }
  const report = io.knip();
  const plan = planBury(report, { read: io.read, corpus: io.corpus(), busy, limit });
  if (plan.files.length === 0) return { outcome: "nothing-to-do", line: reportLine(plan), plan };
  const edits = plan.files.flatMap((f) => f.edits);
  for (const { path, text } of edits) io.write(path, text);
  io.run("npx", ["biome", "format", "--write", ...edits.map((e) => e.path)]);
  const before = debtOf(report);
  const after = debtOf(io.knip());
  if (after > before - countOf(plan))
    throw new Error(
      `un-exported ${countOf(plan)}, but the count went ${before} to ${after}: not shipping that`,
    );
  const row = ["--add", "--loop", "governor-bury", "--before", `${before}`, "--after", `${after}`];
  io.run("node", [
    "scripts/loop-ledger.mjs",
    ...row,
    "--tokens-m",
    "0",
    "--changed",
    changedLine(plan),
  ]);
  io.run("node", ["scripts/dead-scan.mjs", "--update"]);
  return {
    outcome: "buried",
    line: `${reportLine(plan)}; dead code ${before} to ${after}`,
    plan,
    before,
    after,
  };
}

const flag = (args, name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

/** Pure. The branch a run pushes. It starts `refactor/bury-`, the prefix a coach's rep and the daily
 *  loops look for, and ends on the run's own id: a merged or orphaned branch from an earlier run the
 *  same day would otherwise refuse the push. */
export const branchFor = ({ GITHUB_RUN_ID: id = "local", GITHUB_RUN_ATTEMPT: n = "1" }, now) =>
  `refactor/bury-exports-${new Date(now).toISOString().slice(0, 10)}-${id}-${n}`;

/** Hands the workflow the outcome and the branch, and the PR as a JSON file it can post as it is. */
function handOver(done) {
  const { GITHUB_OUTPUT: out, RUNNER_TEMP: tmp } = process.env;
  if (!(out && tmp)) return;
  const branch = branchFor(process.env, Date.now());
  appendFileSync(out, `outcome=${done.outcome}\nbranch=${branch}\n`);
  if (done.outcome === "buried")
    writeFileSync(
      join(tmp, "bury-pr.json"),
      JSON.stringify(buryPr(done.plan, { ...done, branch })),
    );
}

function main(args) {
  const limit = Number(flag(args, "--limit") ?? MAX_FILES);
  if (!(Number.isInteger(limit) && limit > 0))
    throw new Error("--limit takes a whole number above 0");
  if (args.includes("--write")) {
    if (args.includes("--report")) throw new Error("--write reads knip itself, not a saved report");
    const done = buryNow({ limit });
    console.log(done.stale ? `::warning::${done.line}` : done.line);
    handOver(done);
    return;
  }
  const saved = flag(args, "--report");
  const report = saved ? JSON.parse(readFileSync(saved, "utf8")) : knip();
  if (args.includes("--next")) {
    const reads = { read: readOr, corpus: readCorpus(), ...openWork() };
    const { owner, file, reason } = nextOwner(report, reads);
    console.log(`next: ${owner}${file ? ` (${file}: ${reason})` : ""}`);
    return;
  }
  const plan = planBury(report, { read: readOr, corpus: readCorpus(), limit });
  if (args.includes("--json")) {
    const files = plan.files.map(({ file, buried }) => ({ file, buried }));
    console.log(JSON.stringify({ ...plan, files }, null, 2));
    return;
  }
  for (const f of plan.files) console.log(`  un-export  ${f.file}: ${f.buried.join(", ")}`);
  for (const l of plan.left)
    console.log(`  left       ${l.file}${l.name ? ` ${l.name}` : ""}: ${l.reason}`);
  console.log(reportLine(plan));
}

if (isMain(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(
      `✗ bury-exports: ${
        String(err?.stderr || err?.message || err)
          .trim()
          .split("\n")[0]
      }`,
    );
    process.exitCode = 1;
  }
}
