// DIGEST RENDER — the reads in, the digest's markdown out. Pure; docs/digests/TEMPLATE.md's sections.
//
// THE ONE RULE EVERY LINE KEEPS: a read that failed says `unread` and why, in the place its number
// would have been. It is never a zero, never a missing line, and never a reason to write no digest.
// Each input is therefore `{ ok: true, value }` or `{ ok: false, why }` (`soft` in digest-write.mjs).
import { dialAlarm, quoted, sortFailures, streakAlarm } from "./alarms.mjs";
import { landedLines, REPO_URL } from "./headlines.mjs";

const unread = (label, read) => `- ${label}: unread (${read?.why ?? "not asked"}).`;
/** A read's own line, or its `unread` line. */
const lineOf = (label, read, say) => (read?.ok ? say(read.value) : unread(label, read));
const textLines = (s) =>
  String(s)
    .split("\n")
    .map((l) => l.trimEnd())
    .filter(Boolean);
/**
 * Pure. `… — #1 why; #2 why; #3 other` → each reason once, with its numbers. The selector writes a
 * reason per item, and 27 items with one reason between them read as a wall.
 */
export function foldRepeats(line) {
  const at = line.lastIndexOf(" — ");
  const items =
    at < 0
      ? []
      : line
          .slice(at + 3)
          .replace(/\.$/, "")
          .split("; ");
  const parsed = items.map((i) => /^(#\d+) (.+)$/.exec(i));
  if (parsed.length < 3 || parsed.some((m) => !m)) return line;
  const byWhy = new Map();
  for (const [, n, why] of parsed) byWhy.set(why, [...(byWhy.get(why) ?? []), n]);
  const said = [...byWhy].map(([why, nums]) => `${nums.join(" ")}: ${why}`);
  return `${line.slice(0, at)} — ${said.join("; ")}.`;
}

const list = (items, max) =>
  `${items.slice(0, max).join(", ")}${items.length > max ? `, +${items.length - max} more` : ""}`;

// ── Needs you ──────────────────────────────────────────────────────────────────

const ITEM = /^- #(\d+)\s*(.*)$/;

/**
 * Pure. One `digest-scan --needs-you` row → one numbered step, the do first. The rows have three
 * shapes the selector itself writes: the standing Decisions page, a held PR, and an ask. The words
 * after the dash are the selector's, so the evidence is never re-told here.
 */
export function step(row) {
  const m = ITEM.exec(row);
  if (!m) return null;
  const [, n, rest] = m;
  const at = `[#${n}](${REPO_URL}/issues/${n})`;
  if (rest.startsWith("Decisions for Eric"))
    return `**Answer the Decisions page, ${at}, in one reply**, like \`1 A 2 B\`. — ${rest.replace(/^Decisions for Eric — /, "")}`;
  const cut = rest.indexOf(" — ");
  const [title, why] = cut < 0 ? [rest, ""] : [rest.slice(0, cut), rest.slice(cut + 3)];
  const tail = why ? ` — ${why}` : "";
  if (why.startsWith("held PR"))
    return `**Merge ${at}, or say on it what should change.**${tail} (${title})`;
  return `**Answer ${at}: ${title.replace(/[.*]+$/, "")}.**${tail}`;
}

/** Pure. The list's rows split into his steps and the two lines that are not items. */
export function needsYou(read, { quiet, dial, trackingIssue }) {
  if (!read.ok) {
    // Numbered on purpose: the PR title counts these, and "nothing needs you" would be a guess.
    return {
      items: [
        `**Look at your open asks on GitHub yourself: the list could not be read.** — ${read.why}. They are [assigned to you here](${REPO_URL}/issues?q=is%3Aopen+assignee%3Aejclark).`,
      ],
      notes: [],
    };
  }
  const rows = textLines(read.value);
  const items = rows.map(step).filter(Boolean);
  const notes = rows.filter((r) => r.startsWith("- ") && !ITEM.test(r));
  if (quiet) items.unshift(restartStep(dial, trackingIssue));
  return { items, notes };
}

/** Pure. The one step a quiet main calls for (the secretary skill's `quiet-with-work` rule). */
function restartStep(dial, issue) {
  if (dial?.position === "halt")
    return `**Restart the lanes, or leave them off: on [#${issue}](${REPO_URL}/issues/${issue}), swap the label \`work-mode:halt\` for \`work-mode:normal\`.** — main is quiet with work waiting, and nothing starts while the dial reads halt.`;
  return `**Start the lanes: Actions → [Moneypenny Events](${REPO_URL}/actions/workflows/moneypenny-events.yml) → Run workflow → \`scan\`.** — main is quiet with work waiting, and a lane wakes only on a repository event.`;
}

// ── Headlines ──────────────────────────────────────────────────────────────────

/** Pure. `main quiet Nh · ready to start #a #b · research due N`, from `--due`'s JSON. */
export function quietHeadline(due) {
  const ready = due.waiting?.ready;
  const started = ready ? ready.map((i) => `#${i.number}`).join(" ") || "none" : "unknown";
  return `- **Main quiet ${due.quietHours}h** · ready to start ${started} · research due ${due.waiting?.researchDue ?? "unknown"}`;
}

const orUnknown = (v) => (v === null || v === undefined || typeof v === "string" ? "unknown" : v);
const percent = (v) => (typeof v === "number" ? `${v}%` : "unknown");

/** Pure. The week-so-far line in the form the secretary skill's section 1 gives. */
export function weekLine(week, read) {
  if (!read.ok) return `- This week so far (${week}): unread (${read.why}).`;
  const { metrics = {}, humanSteps = {} } = read.value;
  const m = metrics.mergedPrs ?? {};
  const counted = typeof m.total === "number";
  const other = counted ? m.total - (m.code ?? 0) - (m.research ?? 0) : "unknown";
  const asks = humanSteps.openAsks;
  const oldest = asks?.oldest
    ? `oldest #${asks.oldest.number} at ${asks.oldest.days} days`
    : "oldest unknown";
  return (
    `- This week so far (${week}, partial): ${orUnknown(m.total)} PRs merged ` +
    `(${orUnknown(m.code)} code · ${orUnknown(m.research)} research · ${other} other) · ` +
    `${orUnknown(metrics.defects?.perPr)} defects per audited PR · ` +
    `${orUnknown(asks?.count)} open asks for Eric, ${oldest} · ` +
    `Claude quota ${percent(metrics.usage?.used)} used, ${percent(metrics.usage?.gone)} of its week gone`
  );
}

// ── Noise absorbed ─────────────────────────────────────────────────────────────

/** Pure. The due research rows by reason, and the passed-but-unscored ones that mattered most. */
export function researchLine(rows) {
  if (!rows.length) return "- Research due: none.";
  const by = (reason) => rows.filter((r) => r.reason === reason);
  const kinds = [
    ["interval-elapsed", "on their refresh interval"],
    ["event-passed-unscored", "passed and not scored"],
    ["forward-test-due", "forward tests"],
    ["never-assessed", "never assessed"],
  ];
  const parts = kinds.map(([k, say]) => [by(k).length, say]).filter(([n]) => n > 0);
  const named = by("event-passed-unscored")
    .filter((r) => ["high", "critical"].includes(r.impact))
    .map((r) => r.id);
  const big = named.length ? ` High-impact and unscored: ${list(named, 5)}.` : "";
  return `- Research due: ${rows.length} (${parts.map(([n, say]) => `${n} ${say}`).join(" · ")}).${big}`;
}

/** Pure. The doctrine scan's overdue checks. */
export function doctrineLine(rows) {
  if (!rows.length) return "- Overdue checks: none.";
  const names = rows.map((r) => `${r.persona ?? r.loop} (${r.nextDueDate})`);
  return `- Overdue checks: ${rows.length}: ${list(names, 8)}.`;
}

/** Pure. The config audit's findings: its `•` bullets that are not the word none, and a numbered
 *  section that says a size is OVER on its own heading line. */
export function configLines(stdout) {
  const found = textLines(stdout)
    .map((l) => l.trim())
    .filter((l) => (l.startsWith("•") && !/^•\s*none\b/i.test(l)) || /^[①-⑳].*\bOVER\b/.test(l))
    .map((l) => l.replace(/^[•①-⑳]\s*/, ""));
  if (!found.length) return ["- Config audit: nothing found."];
  return [`- Config audit: ${found.length} finding(s).`, ...found.map((l) => `  - ${l}`)];
}

/** Pure. The comment-bloat scan's one number. */
export function bloatLine(stdout) {
  const n = /narration comments:\s*(\d+)/.exec(stdout)?.[1];
  return n === undefined
    ? "- Comment bloat: unread (the scan printed no count)."
    : `- Comment bloat: ${n} narration comment(s).`;
}

/** Pure. The picture channel's table as one line; the table itself folds under it. */
export function pictureChannel(stdout) {
  const rows = textLines(stdout).filter((l) => /^\|\s*\[?#?\d/.test(l));
  if (!rows.length) return ["- Picture channel: 0 PRs merged since the last digest."];
  const waived = rows.filter((r) => /waived/i.test(r)).length;
  return [
    `- Picture channel: ${rows.length} PRs, ${waived} with the picture waived.`,
    "",
    "<details><summary>Picture channel, one row per PR</summary>",
    "",
    ...textLines(stdout).filter((l) => l.startsWith("|")),
    "",
    "</details>",
    "",
  ];
}

const LANES = [
  ["research/", "research"],
  ["feedback/", "feedback"],
  ["plan/", "plan"],
  ["dependabot/", "dependency"],
  ["platter/", "platter"],
];

/** Pure. The open PRs by lane, and the labels that say one is not moving. */
export function openPrsLine(prs) {
  if (!prs.length) return "- Open PRs: none.";
  const laneOf = (pr) => LANES.find(([p]) => pr.head?.ref?.startsWith(p))?.[1] ?? "other";
  const count = new Map();
  for (const pr of prs) count.set(laneOf(pr), (count.get(laneOf(pr)) ?? 0) + 1);
  const labelled = (name) =>
    prs.filter((p) => (p.labels ?? []).some((l) => l.name === name)).length;
  const flags = ["hold-merge", "conflict-flagged", "needs-session"]
    .map((name) => [labelled(name), name])
    .filter(([n]) => n > 0)
    .map(([n, name]) => `${n} \`${name}\``);
  const drafts = prs.filter((p) => p.draft).length;
  if (drafts) flags.push(`${drafts} draft`);
  const lanes = [...count].map(([lane, n]) => `${n} ${lane}`).join(" · ");
  return `- Open PRs: ${prs.length} (${lanes})${flags.length ? `, of which ${flags.join(", ")}` : ""}.`;
}

function failureLines(read, sorted) {
  if (!read.ok) return [unread("Failed runs on main", read)];
  const { total, failed, capped } = read.value;
  const lines = [
    `- Runs on main since the last digest: ${capped ? `the ${total} newest` : total} read, ${failed} without a success.${failed ? "" : " Nothing failed."}`,
  ];
  for (const w of sorted.counted) {
    const why = w.newest?.text ? `, ${quoted(w.newest.text)}` : "";
    lines.push(`  - ${w.name}: ${w.newest?.conclusion ?? "failed"} (run ${w.newest?.id})${why}`);
  }
  for (const w of sorted.byDial) lines.push(`  - ${w.name}: red because the dial is on halt.`);
  if (read.value.unlooked?.length)
    lines.push(
      `  - Not looked into (over this run's read limit): ${read.value.unlooked.join(", ")}.`,
    );
  return lines;
}

/** A scan that prints lines and a hidden marker the next digest reads: [lines, markers]. */
const splitMarkers = (stdout) => {
  const lines = textLines(stdout);
  // thrash-scan heads its lines with the section it belongs to; this digest already has one.
  return [lines.filter((l) => !/^(?:<!--|## )/.test(l)), lines.filter((l) => l.startsWith("<!--"))];
};
const bullet = (l) => foldRepeats(/^\s*- /.test(l) ? l : `- ${l}`);

function scanWithMarker(label, read) {
  if (!read?.ok) return { lines: [unread(label, read)], markers: [] };
  const [lines, markers] = splitMarkers(read.value);
  return { lines: lines.map(bullet), markers };
}

// ── The whole digest ───────────────────────────────────────────────────────────

/**
 * Pure. The digest. `reads` holds one soft read per source, `due` is `digest-scan --due`'s JSON (the
 * one read that must succeed, or there is no digest to write).
 */
export function renderDigest({ date, week, since, due, reads, trackingIssue }) {
  const landed = reads.commits.ok ? landedLines(reads.commits.value) : null;
  const sorted = sortFailures(reads.runs.ok ? reads.runs.value.workflows : []);
  const dial = reads.dial.ok ? reads.dial.value : null;
  const research = reads.research.ok ? reads.research.value.length : null;
  const quiet = due.reason === "quiet-with-work";
  const { items, notes } = needsYou(reads.needsYou, { quiet, dial, trackingIssue });
  const alarms = [
    dialAlarm(dial, { issue: trackingIssue, byDial: sorted.byDial, research }),
    ...sorted.alarms.map(streakAlarm),
  ].filter(Boolean);

  const late = dial && dial.overdueHours !== null;
  const headlines = [
    ...(late
      ? [
          `- **Lanes still on ${dial.position}, ${dial.overdueHours}h past the written end.** See the first caution.`,
        ]
      : []),
    ...(quiet ? [quietHeadline(due)] : []),
    ...(landed ? landed.headlines : [`- **What landed is unread.** ${reads.commits.why}`]),
  ];
  if (!headlines.length) headlines.push("- **Nothing with a headline landed.**");

  const rank = scanWithMarker("Rank", reads.rank);
  const thrash = scanWithMarker("Thrash scan", reads.thrash);
  const forwarded = (label, read) =>
    lineOf(label, read, (v) => textLines(v).map(bullet).join("\n"));
  const noise = [
    ...(landed?.counts ? [landed.counts] : []),
    ...failureLines(reads.runs, sorted),
    dial
      ? `- Dial: ${dial.position}${dial.end && dial.overdueHours === null ? `, until ${new Date(dial.end).toISOString().slice(0, 16)}Z` : ""}.`
      : unread("Dial", reads.dial),
    forwarded("Learning", reads.learning),
    lineOf("Comment bloat", reads.bloat, bloatLine),
    ...(reads.config.ok ? configLines(reads.config.value) : [unread("Config audit", reads.config)]),
    lineOf("Overdue checks", reads.doctrine, doctrineLine),
    lineOf("Research due", reads.research, researchLine),
    forwarded("Needs a session", reads.needsSession),
    ...notes.map(foldRepeats),
    forwarded("Member filings", reads.filings),
    forwarded("Stuck PRs", reads.stuck),
    lineOf("Open PRs", reads.prs, openPrsLine),
    ...rank.lines,
    ...thrash.lines,
    ...(reads.comms.ok
      ? pictureChannel(reads.comms.value)
      : [unread("Picture channel", reads.comms)]),
  ];

  const out = [
    `# Digest — ${date}`,
    "",
    `**Period:** ${due.lastDigest ?? "start"} → ${date} · **Landed:** ${landed ? `${landed.landed} change(s)` : "unread"}${since ? ` since ${since}` : ""} · **Trigger:** ${due.reason ?? "none, a dry run"}`,
    "",
    "_Written by code (`scripts/digest-write.mjs`), with no Claude session: every line is a script's reading, and none of them was judged. A line that says `unread` is a read that failed, not a zero._",
    "",
    ...alarms.flatMap((a) => [a, ""]),
    "## Needs you",
    "",
    ...(items.length ? items.map((t, i) => `${i + 1}. ${t}`) : ["_Nothing is assigned to you._"]),
    "",
    "## Headlines",
    "",
    ...headlines,
    weekLine(week, reads.week),
    "",
    "## The picture",
    "",
    reads.pictures.ok ? String(reads.pictures.value).trim() : `_Unread: ${reads.pictures.why}_`,
    "",
    "## Noise absorbed",
    "",
    ...noise,
    "",
    ...rank.markers,
    ...thrash.markers,
  ];
  return `${out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd()}\n`;
}
