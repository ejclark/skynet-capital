#!/usr/bin/env node
// AUDIT FILE — the write half of .claude/workflows/post-merge-audit.js (#7311 slice 2).
//
//   node scripts/audit-file.mjs <result.json> [--through <sha>] [--dry-run]
//
// The audit judges and refutes; a workflow script has no `gh`, so it never writes (the same split as
// clear-path-flip.js → clear-path-post.mjs). On 2026-11-10 a session filed Audit A's five confirmed
// defects and one proposal by hand (#7305–#7310); this is that act as a script a spec pins, so the
// audit can start from a due-check (scripts/audit-due.mjs) with nobody remembering the last step.
//
//   confirmed findings  → one `bug` + `feedback` issue per FILE, each finding its own defect in it
//                         (scripts/audit-capsule.mjs says why), plus `fast-track` for a member, money
//                         or state path (#6319: a 20-issue fast-track wave spent the App's REST
//                         limit, so lane machinery goes through the clear-path flip instead, and at
//                         most MAX_FAST_TRACK issues a run carry it)
//   the file already    → the finding joins that issue, unless someone is building it or it is
//   has an open one       parked: work in flight never changes under a builder
//   the file took 3     → one issue that waits, its date in its body, unless a finding is high
//   audit fixes in 7 days severity (scripts/audit-brake.mjs: the bots were fixing their own fixes)
//   prevention proposal → one `feedback` issue
//   a duplicate         → a comment on the open issue that already says it, never a second issue
//
// THE MARKER MOVES LAST. Only after every issue filed does the receipt land, and `--through` (the main
// commit audit-due.mjs listed up to) rides on it only when no PR came back unreviewed: a marker past
// a PR nobody read would drop it from the next due-check for good. A refused or half-failed run exits
// 1 and leaves the marker where it was, so the next run re-lists the same PRs (the title and
// "Found in PR" duplicate checks keep that from refiling what already landed).
//
// Every capsule is linted before the first write; one problem refuses the whole run, so a batch is
// filed whole or not at all. A shared issue that would not lint is first split into one per finding.
// Subagent text reaches a workflow result HTML-escaped, so it is unescaped first, and an `@name` in it
// is defused: a public issue notifies whoever it names.
//
// Exit 0: filed (or nothing to file). Exit 1: refused or a write failed. Gate on the status, never
// on `| tail`. Token: GH_TOKEN / GITHUB_TOKEN, else `gh auth token`. REST core bucket.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { recordAuditReceipt } from "./agent-meter/defects.mjs";
import { BRAKE_MS, brakedFiles } from "./audit-brake.mjs";
import {
  asItem,
  BULLET_CAP,
  bugCapsule,
  bugsCapsule,
  clean,
  cut,
  findExisting,
  foldSame,
  hostFor,
  isHeld,
  labelNames,
  lowerLead,
  MAX_DEFECTS,
  oneLine,
  safePath,
  surfaceFile,
  TITLE_CAP,
  titled,
  withFindings,
} from "./audit-capsule.mjs";
import { isMain } from "./is-main.mjs";
import { lintIssue } from "./issue-lint.mjs";
import { ghWrite, listIssues, withFooter } from "./issues.mjs";
import { ensureGhToken, ghRestAll, restRead } from "./moneypenny/gh.mjs";
import { derivePrIssues } from "./moneypenny/pr-issues.mjs";

/** The fast-track ration per run (#6319), in issues. The rest are filed without it and go through the flip. */
export const MAX_FAST_TRACK = 5;
/** Where a wrong line reaches a member, money or state: product code and the bot scripts. Everything
 *  else (workflows, scripts, tests, config, docs) is lane machinery, which the clear-path flip feeds. */
const MEMBER_ROOTS = ["src/", "app/src/", "scripts/bots-"];

/** Pure. Does a defect at this path earn `fast-track`? Product code and the bot scripts do. */
export const fastTrackable = (file) => MEMBER_ROOTS.some((r) => file.startsWith(r));

/** Pure. One prevention proposal → the capsule that files it. */
export function proposalCapsule(p) {
  const cause = oneLine(p.cause).replace(/[.\s]+$/, "");
  const kind = String(p.kind);
  const title = titled(`Add a ${kind} for: `, lowerLead(cause), TITLE_CAP);
  const found = (p.findings ?? []).map((f) => `#${f.pr} ${f.file}: ${oneLine(f.summary)}`);
  const lesson = p.lesson?.trim()
    ? `LESSONS.md already names it: ${oneLine(p.lesson)}. Check that entry before building.`
    : "No LESSONS.md entry named this when the audit ran.";
  const body = `**Add one ${kind} so the next "${cut(cause, 90)}" is caught before it merges.**

| | |
|---|---|
| **Source** | Post-merge audit, prevention step: ${found.length} confirmed finding(s), one cause |
| **Kind** | ${kind} |
| **Where** | \`${oneLine(p.target)}\` |
| **Size** | S · one PR |

${found
  .slice(0, 3)
  .map((l) => `- ${cut(l, BULLET_CAP)}`)
  .join("\n")}
- ${cut(lesson, BULLET_CAP)}

Picture: waived — a prevention line; the findings below are the evidence.

<details><summary><strong>The brief</strong>: the evidence, the line, what done means</summary>

### The proposal

${clean(p.line)}

Why it would have caught these: ${oneLine(p.why ?? "not stated")}

${lesson}

### Findings behind it

${found.map((l) => `- ${l}`).join("\n") || "- none recorded"}

### Done when

- The ${kind} is in \`${oneLine(p.target)}\`, extending a check that already exists where one does.
- It fails on each finding above, or reads as asking the question each one needed asked.

</details>`;
  return { kind: "proposal", key: cause, title, body, labels: ["feedback"] };
}

const RANK = { high: 0, medium: 1 };
const rankOf = (f) => RANK[f.severity] ?? 2;

/** The confirmed findings as the issues they become: by file, like ones folded, the worst first, and
 *  never more than MAX_DEFECTS to an issue. Files keep the order the audit named them in. */
function byFile(confirmed) {
  const files = new Map();
  for (const f of confirmed) files.set(f.file, [...(files.get(f.file) ?? []), f]);
  return [...files.values()].flatMap((all) => {
    const worstFirst = foldSame(all).sort((a, b) => rankOf(a) - rankOf(b));
    const issues = [];
    for (let i = 0; i < worstFirst.length; i += MAX_DEFECTS)
      issues.push(worstFirst.slice(i, i + MAX_DEFECTS));
    return issues;
  });
}

/** GitHub refuses an issue body past 65,536 characters; the footer and later joins need the rest. */
const MAX_BODY = 60_000;

/** One group of findings as its shared issue, or as one issue each when the shared one would not lint
 *  or is too long: sharing must never cost a run that separate issues would have filed. The ration
 *  counted one issue, so only the worst of the split ones keeps `fast-track`. */
function capsulesFor(group, { fastTrack, until }) {
  const shared = bugsCapsule(group, { fastTrack, until });
  const alone = group.flatMap(({ also = [], ...f }) => [f, ...also]);
  if (alone.length === 1 || (shared.body.length <= MAX_BODY && !lintProblems(shared).length))
    return [shared];
  return alone.map((f, i) => bugCapsule(f, { fastTrack: fastTrack && i === 0, until }));
}

/**
 * Pure. The audit result → the issues it authorizes. Throws on a result that is not the audit's
 * shape. `fast-track` goes to the issues with the most severe findings first, MAX_FAST_TRACK a run;
 * an issue counts once however many defects it holds. `braked` ({file → date}, audit-brake.mjs) says
 * which files' defects wait; a high-severity one never does.
 */
export function planFilings(result, { maxFastTrack = MAX_FAST_TRACK, braked = new Map() } = {}) {
  if (!Array.isArray(result?.confirmed))
    throw new Error("not a post-merge-audit result: no confirmed array");
  const bad = result.confirmed.filter(
    (f) => !(Number.isInteger(f?.pr) && f.file && f.summary && f.failure_scenario),
  );
  if (bad.length)
    throw new Error(
      `${bad.length} confirmed finding(s) lack pr, file, summary or failure_scenario`,
    );
  const groups = byFile(result.confirmed);
  const waits = ([worst]) =>
    worst.severity === "high" ? undefined : braked.get(safePath(worst.file));
  const grants = new Set(
    groups
      .filter((g) => fastTrackable(g[0].file) && !waits(g))
      .sort(([a], [b]) => rankOf(a) - rankOf(b))
      .slice(0, maxFastTrack),
  );
  const bugs = groups.flatMap((g) => capsulesFor(g, { fastTrack: grants.has(g), until: waits(g) }));
  const proposals = (result.prevention?.proposals ?? [])
    .filter((p) => p?.cause && p.kind && p.target && p.line)
    .map(proposalCapsule);
  return [...bugs, ...proposals];
}

/** Pure. What a duplicate gets in place of a second issue. */
export const seenAgain = (item) =>
  `The post-merge audit confirmed this again${item.pr ? ` in PR #${item.pr}` : ""}, so no second issue was filed.\n\n${item.body.split("<details>")[0].trim()}\n`;

/** Every capsule linted before the first write; the problems, or []. */
export function lintAll(items) {
  return items.flatMap((item) => lintProblems(item).map((p) => `${item.title}: ${p}`));
}

/** What the open issue is told when a finding joins it. */
const joinedNote = (findings, n) =>
  `The post-merge audit confirmed ${findings.length === 1 ? "another defect" : `${findings.length} more defects`} in this file, so it was added to the brief above rather than filed as a second issue. This issue now holds ${n}.\n\n${findings.map((f) => `- PR #${f.pr}: ${cut(oneLine(f.summary), 300)}`).join("\n")}\n`;

const lintProblems = ({ title, body, labels }) =>
  lintIssue({ title, body: withFooter(body), labels }).problems;

/**
 * Adds `findings` to an open issue on the same file, when one can take them. The issue's number, or
 * null when none can: every one is being built, parked or full, the result would not lint, or the
 * issue changed since it was listed (`io.revise` says no).
 */
function joinOpenIssue(item, findings, open, io) {
  const host = hostFor(item.file, findings.length, open, io.busy);
  if (!(host && io.revise)) return null;
  const next = withFindings(host, findings, item);
  if (next.body.length > MAX_BODY || lintProblems(next).length) return null;
  if (!io.revise(host, next)) return null;
  io.comment(host.number, joinedNote(findings, next.defects));
  open[open.indexOf(host)] = { ...host, title: next.title, body: next.body, labels: next.labels };
  return host.number;
}

/** Comments on whatever already says a finding; returns the findings nothing says yet. */
function commentKnown(item, open, io, report) {
  return item.findings.filter((f) => {
    const existing = findExisting(asItem(f), open);
    if (!existing) return true;
    const again = bugCapsule(f, item);
    io.comment(existing.number, seenAgain(again));
    report.push({ did: "commented", n: existing.number, title: again.title });
    return false;
  });
}

/** Files one item, or reports what it became instead: a comment, or a defect of an open issue. */
function fileOne(item, open, io, report) {
  let filing = item;
  if (item.kind === "bug") {
    const fresh = commentKnown(item, open, io, report);
    if (!fresh.length) return;
    if (fresh.length < item.findings.length) filing = bugsCapsule(fresh, item);
    const joined = joinOpenIssue(filing, fresh, open, io);
    if (joined) {
      report.push({ did: "added", n: joined, title: filing.title });
      return;
    }
  } else {
    const existing = findExisting(item, open);
    if (existing) {
      io.comment(existing.number, seenAgain(item));
      report.push({ did: "commented", n: existing.number, title: item.title });
      return;
    }
  }
  const { title, body, labels } = filing;
  const made = io.create(filing);
  open.push({ number: made.number, title, body, labels });
  report.push({ did: "filed", n: made.number, title, labels, until: filing.until });
}

/**
 * Files the plan through `io` ({open, create, comment, revise, busy}). Items filed here join `open`,
 * so two proposals that read alike in one run comment on the first. Returns one report line per write.
 */
export function fileAll(plan, io, report = []) {
  const open = [...io.open];
  for (const item of plan) fileOne(item, open, io, report);
  return report;
}

/**
 * Pure. What the receipt records. `through` rides along only when asked for AND no PR came back
 * unreviewed; otherwise the receipt still lands (the meter's count is true) and the marker stays.
 */
export function receiptFor(result, through) {
  const prs = (result.reviewed ?? []).filter(Number.isInteger);
  const unreviewed = (result.unreviewed ?? []).length;
  if (!prs.length)
    return {
      skip: `no PR came back reviewed, so no receipt${through ? " and the marker did not move: the same PRs are listed next time" : ""}`,
    };
  const moves = Boolean(through) && unreviewed === 0;
  return {
    prs: prs.join(","),
    confirmed: result.confirmed.length,
    ...(moves ? { through } : {}),
    note: through && !moves ? `marker NOT moved: ${unreviewed} PR(s) unreviewed — re-run them` : "",
  };
}

const flag = (args, name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

const receiptInput = ({ prs, confirmed, through }) => ({ prs, confirmed, through });
const wouldRecord = (r) =>
  `would record: ${r.prs} · confirmed ${r.confirmed}${r.through ? ` · through ${r.through}` : ""}`;

const reportLine = (r, dry) => {
  if (r.did === "filed") {
    const wait = r.until ? ` · held until ${r.until}` : "";
    return `${dry ? "would file" : `filed #${r.n}`} [${r.labels}]${wait} ${r.title}`;
  }
  if (r.did === "added") return `${dry ? "would add" : "added"} to #${r.n}: ${r.title}`;
  return `${dry ? "would comment" : "commented"} on #${r.n}: ${r.title}`;
};

/**
 * The writes, as report lines. A dry run reads the open issues like a live one, so a duplicate previews
 * as a comment and the fast-track ration reads true; only the writes are stubbed. A write that throws
 * names what already landed, so a re-run is not a surprise.
 */
function filedLines(plan, live, dry) {
  const target = dry
    ? {
        open: live.open,
        busy: live.busy,
        create: () => ({ number: 0 }),
        comment: () => undefined,
        revise: () => true,
      }
    : live;
  const report = [];
  try {
    fileAll(plan, target, report);
  } catch (err) {
    const landed = report.map((r) => `#${r.n}`).join(" ") || "nothing";
    throw new Error(`${err.message} — already landed before it failed: ${landed}`);
  }
  return report.map((r) => reportLine(r, dry));
}

/** The CLI. Seams: `io` (what GitHub holds, and the writes), `record` (the receipt), `read`, `now` — so
 *  a spec runs offline. */
export function main(
  args,
  {
    read = (f) => readFileSync(f, "utf8"),
    io,
    record = (input) =>
      recordAuditReceipt({
        ...input,
        runsDir: process.env.AGENT_RUNS_DIR ?? join(homedir(), ".claude", "runs"),
      }),
    now = Date.now(),
  } = {},
) {
  const file = args.find((a) => !a.startsWith("--") && a !== flag(args, "--through"));
  if (!file) throw new Error("usage: audit-file.mjs <result.json> [--through <sha>] [--dry-run]");
  const through = flag(args, "--through");
  if (args.includes("--through") && !/^[0-9a-f]{7,40}$/.test(String(through)))
    throw new Error(`--through needs a commit sha, got "${through}"`);
  const result = JSON.parse(read(file));
  const live = io ?? defaultIo(now);
  const plan = planFilings(result, { braked: brakedFiles(live.fixed ?? [], now) });
  const problems = lintAll(plan);
  if (problems.length)
    throw new Error(`refusing the whole run, nothing filed — ${problems.join("; ")}`);
  const dry = args.includes("--dry-run");
  const lines = filedLines(plan, live, dry);
  if (!plan.length) lines.push("nothing confirmed, nothing to file");
  const receipt = receiptFor(result, through);
  if (receipt.skip) lines.push(receipt.skip);
  else lines.push(dry ? wouldRecord(receipt) : record(receiptInput(receipt)));
  if (receipt.note) lines.push(receipt.note);
  return lines.join("\n");
}

/** The issue numbers an open PR names: a build is in flight on each, label or no label. */
const inOpenPrs = () =>
  new Set(
    ghRestAll("pulls?state=open", { read: restRead }).flatMap((pr) =>
      derivePrIssues({ title: pr.title, body: pr.body ?? "", headRef: pr.head?.ref }),
    ),
  );

/**
 * Writes findings into an open issue, unless it moved since it was listed: a claim, a park or another
 * writer's edit in between means false, and the caller files a new issue instead. A builder reads the
 * body once, at its start, so an edit after the claim would reach nobody.
 *
 * One request, the label with the body: were the label a second call and that call failed, the re-run
 * would find the defect already there, only comment, and never ask for `fast-track` again.
 */
export function reviseIssue(host, next, { read = restRead, write = ghWrite } = {}) {
  const now = read(`issues/${host.number}`);
  if (isHeld(now) || now.body !== host.body) return false;
  const labels = next.urgent ? { labels: [...labelNames(now), "fast-track"] } : {};
  write("PATCH", `issues/${host.number}`, { title: next.title, body: next.body, ...labels });
  return true;
}

/** Pure. Closed issues → one `{file, at}` per audit fix: an audit issue closed as done is one build,
 *  however many defects it held. */
export const auditFixes = (closed) =>
  closed
    .filter((i) => !i.pull_request && i.state_reason === "completed")
    .map((i) => ({ file: surfaceFile(i.body), at: i.closed_at }))
    .filter((f) => f.file);

/** Every bug closed since the brake's window opened, and some closed before it: `since` reads the last
 *  update, which a close moves. `brakedFiles` drops the older closes. */
const closedBugs = (now) =>
  ghRestAll(`issues?state=closed&labels=bug&since=${new Date(now - BRAKE_MS).toISOString()}`, {
    read: restRead,
  });

function defaultIo(now) {
  ensureGhToken();
  return {
    fixed: auditFixes(closedBugs(now)),
    open: listIssues("open"),
    busy: inOpenPrs(),
    revise: reviseIssue,
    create: (item) =>
      ghWrite("POST", "issues", {
        title: item.title,
        body: withFooter(item.body),
        labels: item.labels,
      }),
    comment: (n, body) => ghWrite("POST", `issues/${n}/comments`, { body: withFooter(body) }),
  };
}

if (isMain(import.meta.url)) {
  try {
    console.log(main(process.argv.slice(2)));
  } catch (err) {
    console.error(`✗ audit-file: ${String(err?.message ?? err).split("\n")[0]}`);
    process.exitCode = 1;
  }
}
