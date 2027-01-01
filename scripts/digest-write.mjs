#!/usr/bin/env node
// DIGEST WRITE — the daily digest, written by code instead of a Claude session.
//
//   node scripts/digest-write.mjs             # write docs/digests/<today>.md when one is due
//   node scripts/digest-write.mjs --dry-run   # print it instead; writes nothing, due or not
//   ... --skip=thrash,week                    # leave a slow read out; its line says so
//   ... --since=<ISO>                         # read what landed from here (dry runs only)
//
// WHY. The secretary routine starts a Claude session every day at 12:00Z. A day with nothing due cost
// $0.64 just to load the repo and stop (2026-12-21), and on a due day most of the session is running
// the same scans below and pasting what they print. Those scans already hold the rules; this runs
// them, lays them out as docs/digests/TEMPLATE.md asks, and adds the cautions a rule can find
// (scripts/digest/alarms.mjs). It cannot say WHY something broke, weigh two asks against each other,
// or check a claim against its source. A digest that needs that is still `/secretary`.
//
// WHAT IT DOES NOT DO. It files no issue (`thrash-scan` runs without `--file`), changes no label,
// boards nothing on the platter, and calls no model. It only reads GitHub and writes one file.
//
// ONE DIGEST A DAY. A digest for today on main, or an open digest PR from anyone (the claude.ai
// routine's included), means there is nothing to write.
//
// WHAT FAILS HOW. `digest-scan --due` is the one read that has to work: without it nobody knows
// whether a digest is due, so that failure is exit 1. `due: null` (main quiet, and the read that would
// say whether work waits failed) writes nothing and warns. Any other read that fails prints `unread`
// on its own line and the rest of the digest is written.
import { execFile } from "node:child_process";
import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { dialState, failStreak, isFailed, stoppedAfter } from "./digest/alarms.mjs";
import { LOG_FORMAT, parseLog } from "./digest/headlines.mjs";
import { renderDigest } from "./digest/render.mjs";
import { isMain } from "./is-main.mjs";
import { trustedComment } from "./moneypenny/gh.mjs";
import { loadWorkModeConfig } from "./moneypenny/work-mode.mjs";

const exec = promisify(execFile);
const REPO = "repos/{owner}/{repo}";
const MINUTE = 60_000;
/** Workflows looked into per digest: about 7 REST reads each, so a bad day cannot spend the hour. */
export const MAX_WORKFLOWS = 6;
const RECENT_RUNS = 10;
const MAX_PAGES = 5;
const DIGEST_TITLE = /^docs\(digest\):/;

/** Pure. The one line that says what went wrong, from a script's stderr or an Error. */
export function whyOf(err) {
  const lines = String(err?.stderr || err?.message || err)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const said =
    lines.find((l) => /^(?:\w*Error|curl|gh|[\w-]+): /.test(l) && !l.startsWith("file:")) ??
    lines.find((l) => /\b(?:error|failed|refused|HTTP \d{3}|status code)\b/i.test(l));
  // A gh refusal carries the whole response body after its status; the status is the reason.
  const plain = (said ?? lines[0] ?? "no reason given").replace(/ body: .*$/, "");
  return plain.replace(/[`*]/g, "").slice(0, 160);
}

/** One read, soft on failure: the digest is written with what could be read. */
export async function soft(read) {
  try {
    return { ok: true, value: await read() };
  } catch (err) {
    return { ok: false, why: whyOf(err) };
  }
}

/** Pure. A script's JSON, past any notice lines printed around it. */
export function jsonIn(stdout) {
  const text = String(stdout);
  const at = text.search(/[[{]/);
  if (at < 0) throw new Error("the script printed no JSON");
  return JSON.parse(text.slice(at, Math.max(text.lastIndexOf("}"), text.lastIndexOf("]")) + 1));
}

/** Pure. What a failed step died on: the runner's error line when it says something, else the last
 *  thing the step printed before the runner's bare "Process completed with exit code N". */
export function lastWords(log) {
  const lines = String(log)
    .split("\n")
    .map((l) => l.replace(/^\S+Z\s/, "").trim());
  const end = lines.findIndex((l) => l.startsWith("##[error]"));
  if (end < 0) return null;
  const error = lines[end].slice("##[error]".length).trim();
  if (error && !error.startsWith("Process completed")) return error.slice(0, 160);
  // The step's own output starts after the group that echoes its command and its env.
  const said = lines
    .slice(lines.slice(0, end).lastIndexOf("##[endgroup]") + 1, end)
    .map((l) => l.replace(/^##\[(?:warning|notice)\]/, ""))
    .filter((l) => l && !/^(?:##\[|::|[{}[\]"]|at )/.test(l));
  return said.length ? said.at(-1).slice(0, 160) : null;
}

/** What one failed run died on, or null when its log cannot be read. */
async function readFailure(run, io) {
  const base = { id: run.id, at: run.created_at, conclusion: run.conclusion };
  if (run.conclusion === "cancelled") return { ...base, text: stoppedAfter(run) };
  const read = await soft(async () => {
    const { jobs } = await io.gh(`${REPO}/actions/runs/${run.id}/jobs?per_page=100`);
    const job = jobs.find((j) => isFailed(j));
    return job ? lastWords(await io.ghText(`${REPO}/actions/jobs/${job.id}/logs`)) : null;
  });
  return { ...base, text: read.ok ? read.value : null };
}

/** Pure. The two newest failed runs in a list that may hold one twice. */
function lastTwo(runs) {
  const byId = new Map(runs.filter(isFailed).map((r) => [r.id, r]));
  return [...byId.values()].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 2);
}

/** Every finished run on main in the window, and a closer look at each workflow that failed. */
export async function readRuns(sinceIso, io) {
  const runs = [];
  let capped = true;
  for (let page = 1; page <= MAX_PAGES && capped; page += 1) {
    const { workflow_runs: rows = [] } = await io.gh(
      `${REPO}/actions/runs?branch=main&status=completed&created=%3E%3D${encodeURIComponent(sinceIso)}&per_page=100&page=${page}`,
    );
    runs.push(...rows);
    capped = rows.length === 100;
  }
  const failed = runs.filter(isFailed);
  const ids = [...new Set(failed.map((r) => r.workflow_id))];
  const nameOf = (id) => failed.find((r) => r.workflow_id === id).name;
  const workflows = await Promise.all(
    ids.slice(0, MAX_WORKFLOWS).map(async (id) => {
      const { workflow_runs: recent } = await io.gh(
        `${REPO}/actions/workflows/${id}/runs?branch=main&status=completed&per_page=${RECENT_RUNS}`,
      );
      // A burst of green runs can push the window's failure past the newest ten, so both lists count.
      const bad = lastTwo([...recent, ...failed.filter((r) => r.workflow_id === id)]);
      const [newest, previous] = await Promise.all(bad.map((r) => readFailure(r, io)));
      const streak = failStreak(recent);
      return { name: nameOf(id), streak, open: streak === recent.length, newest, previous };
    }),
  );
  return {
    total: runs.length,
    capped,
    failed: failed.length,
    workflows,
    unlooked: ids.slice(MAX_WORKFLOWS).map(nameOf),
  };
}

/** The dial as the lanes read it, beside the end date a person wrote on its issue. */
async function readDial(issue, nowMs, io) {
  const gate = jsonIn(await io.node("moneypenny/work-gate.mjs", [], { anyExit: true }));
  const month = new Date(nowMs - 30 * 24 * 60 * MINUTE).toISOString();
  const comments = await io.gh(`${REPO}/issues/${issue}/comments?since=${month}&per_page=100`);
  return dialState({ gate, comments: comments.filter(trustedComment), nowMs });
}

/** Every read the digest prints, side by side; each fails alone. `skip` names the ones left out. */
export async function gather({ today, nowMs, since, week, issue, skip = [] }, io) {
  const sinceFlag = since ? [`--since=${since}`] : [];
  const reads = {
    needsYou: () => io.node("digest-scan.mjs", ["--needs-you"]),
    needsSession: () => io.node("digest-scan.mjs", ["--needs-session"]),
    learning: () => io.node("digest-scan.mjs", ["--learning"]),
    filings: () => io.node("digest-scan.mjs", ["--member-filings"]),
    stuck: () => io.node("digest-scan.mjs", ["--stuck"]),
    pictures: () => io.node("digest-scan.mjs", ["--pictures", ...sinceFlag]),
    comms: () => io.node("comms-scan.mjs", ["--table", ...sinceFlag]),
    week: async () => jsonIn(await io.node("newsletter.mjs", ["--week", week])),
    rank: () => io.node("rank.mjs", ["--digest"]),
    thrash: () => io.node("thrash-scan.mjs", ["--digest"], { timeout: 8 * MINUTE }),
    bloat: () => io.node("comment-bloat-scan.mjs", [], { anyExit: true }),
    config: () => io.node("config-audit.mjs", []),
    doctrine: async () => jsonIn(await io.node("doctrine-scan.mjs", ["--due"])),
    research: async () => jsonIn(await io.node("event-scan.mjs", ["--due", `--today=${today}`])),
    dial: () => readDial(issue, nowMs, io),
    runs: () => readRuns(since ?? `${today}T00:00:00Z`, io),
    prs: () => io.gh(`${REPO}/pulls?state=open&per_page=100`),
    commits: async () =>
      parseLog(
        await io.git([
          "log",
          "origin/main",
          ...(since ? [`--since=${since}`] : []),
          "--name-only",
          LOG_FORMAT,
        ]),
      ),
  };
  const done = await Promise.all(
    Object.entries(reads).map(async ([name, read]) => [
      name,
      skip.includes(name) ? { ok: false, why: "left out of this run" } : await soft(read),
    ]),
  );
  return Object.fromEntries(done);
}

/** Pure. The ISO week holding `date`, as `2026-W52`. */
export function isoWeek(date) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const year = d.getUTCFullYear();
  const n = Math.ceil(((d - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7);
  return `${year}-W${String(n).padStart(2, "0")}`;
}

/** The open digest PR, from whoever wrote it, or null. */
async function openDigestPr(io) {
  const prs = await soft(() => io.gh(`${REPO}/pulls?state=open&base=main&per_page=100`));
  return prs.ok ? (prs.value.find((p) => DIGEST_TITLE.test(p.title)) ?? null) : null;
}

/**
 * The run. Returns `{ outcome, line, file?, text? }`; `outcome` is `nothing-due`, `already-written`,
 * `pr-open`, `unknown` or `written`. A dry run writes nothing and skips the due answer.
 */
export async function run({ nowMs, dryRun = false, skip = [], since: from }, io) {
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const file = `docs/digests/${today}.md`;
  if (!dryRun && io.exists(file))
    return { outcome: "already-written", line: `${file} is already on main.` };
  const due = jsonIn(await io.node("digest-scan.mjs", ["--due"]));
  if (!dryRun) {
    if (due.due === false) return { outcome: "nothing-due", line: "no digest due." };
    if (due.due === null)
      return {
        outcome: "unknown",
        line: `main quiet ${due.quietHours}h · could not read what is waiting: ${due.waitingUnknown}`,
      };
    const pr = await openDigestPr(io);
    if (pr) return { outcome: "pr-open", line: `#${pr.number} already carries a digest.` };
  }
  const since = from ?? (await io.lastDigestSince());
  const week = isoWeek(today);
  const { trackingIssue } = loadWorkModeConfig();
  const reads = await gather({ today, nowMs, since, week, issue: trackingIssue, skip }, io);
  const text = renderDigest({ date: today, week, since, due, reads, trackingIssue });
  if (!dryRun) io.write(file, text);
  return { outcome: "written", line: `wrote ${file}.`, file, text };
}

/** The live seams: this repo's scripts, `gh` (REST only) and git. */
function liveIo() {
  const root = process.cwd();
  const opts = { cwd: root, maxBuffer: 64 << 20, timeout: 3 * MINUTE };
  const gh = async (path) => (await exec("gh", ["api", path], opts)).stdout;
  return {
    node: async (script, args, { timeout = opts.timeout, anyExit = false } = {}) => {
      try {
        const argv = [join(root, "scripts", script), ...args];
        return (await exec(process.execPath, argv, { ...opts, timeout })).stdout;
      } catch (err) {
        // Some scans exit non-zero to report a finding; what they printed is still the answer.
        if (anyExit && err.stdout) return err.stdout;
        throw err;
      }
    },
    gh: async (path) => JSON.parse(await gh(path)),
    ghText: gh,
    git: async (args) => (await exec("git", args, opts)).stdout,
    exists: (f) => existsSync(join(root, f)),
    write: (f, text) => writeFileSync(join(root, f), text),
    lastDigestSince: async () => (await import("./digest-scan.mjs")).latestDigestSince(),
  };
}

const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const skip = (flag("skip") ?? "").split(",").filter(Boolean);
  const done = await run({ nowMs: Date.now(), dryRun, skip, since: flag("since") }, liveIo());
  if (dryRun) {
    process.stdout.write(done.text);
    return;
  }
  console.log(`${done.outcome === "unknown" ? "::warning::" : ""}digest-write: ${done.line}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `outcome=${done.outcome}\nfile=${done.file ?? ""}\n`);
  }
}

if (isMain(import.meta.url))
  main().catch((err) => {
    console.error(`digest-write: ${whyOf(err)}`);
    process.exitCode = 1;
  });
