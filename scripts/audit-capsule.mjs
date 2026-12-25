// AUDIT CAPSULE — how a post-merge audit's confirmed findings read as GitHub issues. Pure: findings
// in, title and body out. scripts/audit-file.mjs decides what is filed and does the writing.
//
// ONE ISSUE PER FILE, NOT PER FINDING (2026-12-25). Until then each finding was its own issue and so
// its own build. Read from the build jobs of 2026-12-06..20: 90 audit bugs cost $202 of the $385
// every issue build cost, 48 of the 90 named app/src/live/moneypenny-script.ts, and one audit run
// filed 11 issues on it. Those builds then ran side by side on the same lines, and seven of that
// file's PRs still sit open on conflicts no script may settle. One builder reads the file once.
//
// WHAT #7269 ASKED FOR STILL HOLDS: its quest-score.ts held two different defects, and one issue
// that named only the file would have lost the second. So nothing here merges two defects into one.
// Each keeps its own heading, its own `shall`, scenario, trace, repro and `Found in PR #N`.
//
// THE SURFACE CELL NAMES THE FILE ALONE. The admission gate's surface fence (moneypenny/admission.mjs)
// compares that cell exactly, so `x.ts:264` and `x.ts:265` read as two surfaces and never waited for
// each other. The line is in the defect's own section.
import { holdLine, withoutHold } from "./audit-brake.mjs";
import { unescapeHtml } from "./clear-path-post.mjs";
import { findDuplicates } from "./issues.mjs";

/** The most defects one issue carries. A seventh starts a second issue: past this a build runs long
 *  and one stubborn defect holds back too many finished ones. */
export const MAX_DEFECTS = 6;
/** Above this many defects the build reads as M, not S (docs/ISSUES.md). */
const SMALL_BUILD = 3;
export const TITLE_CAP = 110;
const EVIDENCE_CAP = 1400;
const BEFORE_CAP = 300;
export const BULLET_CAP = 110;
export const clean = (s) =>
  unescapeHtml(s)
    .replace(/<\/?details[^>]*>|<\/?summary[^>]*>/gi, "")
    .replace(/(^|[^\w`@])@(?=[A-Za-z0-9_-])/g, "$1@​")
    .replace(/\s+\n/g, "\n")
    .trim();
export const oneLine = (s) => clean(s).replace(/\s+/g, " ");
export const cut = (s, n) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);
export const lowerLead = (s) => (/^[A-Z](?![A-Z])/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** Where a clause ends: punctuation, a dash, a bracket, or a joining word. Not "when"/"if": cutting
 *  there drops the condition and leaves "the veto only fires", which says nothing. */
const CLAUSE_BREAK =
  /(?:[,;:] | [—–-] | \(| (?:so|so that|because|but|which|while|since|unless|whereas|instead of) )/g;
/** A clause shorter than this reads as a fragment; take the word-boundary cut instead. */
const MIN_CLAUSE = 40;
/** A cut that ends on one of these leaves the clause hanging: `…sets \`x\`, so` (#8571). */
const DANGLING =
  /\s(?:so|so that|because|but|which|while|since|unless|whereas|instead of|and|or|nor|that|the|a|an|of|to|in|on|for|with|from|by|as)$/i;

/**
 * Pure. Does `head` close everything it opened? A cut inside a quote, a bracket or a code span, or
 * right after a joining word, reads as a whole title while dropping the defect (#8571: 10 of 83
 * filed audit titles did). Straight `'` is skipped: it is an apostrophe far more often than a quote.
 */
function closed(head) {
  const n = (re) => head.match(re)?.length ?? 0;
  return (
    n(/"/g) % 2 === 0 &&
    n(/`/g) % 2 === 0 &&
    n(/“/g) === n(/”/g) &&
    n(/\(/g) === n(/\)/g) &&
    n(/\[/g) === n(/\]/g) &&
    !DANGLING.test(head)
  );
}

/**
 * Pure. `text` shortened to `max` characters the way a person would title it (#8063): the first
 * sentence when it fits, else the longest leading clause that fits, else a cut on a word boundary
 * marked `…`. Never mid-word. The full text belongs in the body; this is only the headline.
 * Before #8063 a plain slice cut 3 of 3 titles mid-clause: `…a word from RULE_FOUR_WORDS (merge|…`.
 */
export function headline(text, max) {
  const s = text.trim();
  if (s.length <= max) return s;
  const sentence = s.match(/^.+?[.!?](?=\s+[A-Z`"'(]|$)/)?.[0].replace(/[.!?]+$/, "");
  if (sentence && sentence.length <= max && closed(sentence)) return sentence;
  const clause = [...s.slice(0, max + 1).matchAll(CLAUSE_BREAK)]
    .map((m) => s.slice(0, m.index).trimEnd())
    .filter((h) => h.length >= MIN_CLAUSE && h.length <= max && closed(h))
    .at(-1);
  if (clause) return clause;
  const room = s.slice(0, max);
  const space = room.lastIndexOf(" ");
  // a dangling "the…" or "of…" reads as a typo, so the cut backs off any trailing function word
  const head = (space >= MIN_CLAUSE ? room.slice(0, space) : room.slice(0, max - 1))
    .replace(/(?:[\s,;:(—–-]+|\s(?:the|a|an|of|to|or|and|in|on|for|with|from|by))+$/i, "")
    .trimEnd();
  return `${head}…`;
}

/** Pure. `prefix` + `text`, headlined so the whole title fits `max`. */
export const titled = (prefix, text, max) => `${prefix}${headline(text, max - prefix.length)}`;

/**
 * Pure. The conventional-commit scope a path reads as: `app/src/shell/x.ts` → `shell`. A lane's own
 * folder names the lane (#8063): `scripts/moneypenny/x.mjs` → `moneypenny`, `.claude/skills/…` →
 * `skills`. `scripts` alone said nothing about which lane broke.
 */
export function scopeOf(file) {
  const parts = file.replace(/^app\//, "").split("/");
  const scope = (() => {
    if (parts[0] === ".github") return "ci";
    if (["src", "scripts", ".claude"].includes(parts[0]) && parts.length > 2) return parts[1];
    if (parts[0] === ".claude") return "claude";
    return parts[0] === "src" || parts.length < 2 ? "audit" : parts[0];
  })();
  return scope.toLowerCase().replace(/[^a-z0-9-]/g, "") || "audit";
}

export const safePath = (file) => String(file).replace(/[`|\s]/g, "_");
const where = (f) => `${safePath(f.file)}${Number.isInteger(f.line) ? `:${f.line}` : ""}`;
/** A code fence one backtick longer than any run inside, so agent text cannot close it early. */
function fenced(s) {
  const text = cut(clean(s), EVIDENCE_CAP);
  const fence = "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1)));
  return `${fence}text\n${text}\n${fence}`;
}

/** Pure. The title one finding would carry alone: what it is filed under, and matched by. */
export const findingTitle = (f) =>
  titled(
    `fix(${scopeOf(f.file)}): `,
    lowerLead(oneLine(f.summary).replace(/[.\s]+$/, "")),
    TITLE_CAP,
  );

const baseName = (file) => safePath(file).split("/").at(-1);
/** `2 defects in x.ts: ` — how a shared issue's title counts what it holds. */
const COUNTED = /^\d+ defects in \S+: /;
/** Pure. A title's own words, without the `fix(scope): ` and the count in front of them. */
const bareTitle = (title) =>
  String(title)
    .replace(/^fix\([^)]*\): /, "")
    .replace(COUNTED, "");

/** Pure. The title of an issue holding `n` defects of `file`, led by the first of them. */
const sharedTitle = (file, n, first) =>
  titled(`fix(${scopeOf(file)}): ${n} defects in ${baseName(file)}: `, bareTitle(first), TITLE_CAP);

const proofOf = (f) =>
  f.singleLens
    ? "Confirmed on the trace alone: no spec could exercise it."
    : "Confirmed by two refuters: a trace and a failing repro.";
const sizeOf = (n) => `${n > SMALL_BUILD ? "M" : "S"} · 1 PR`;
const statusOf = (labels) => `Backlog · ${labels.filter((l) => l !== "feedback").join(", ")}`;
const labelsFor = (fastTrack) => ["bug", "feedback", ...(fastTrack ? ["fast-track"] : [])];

const FAST = "Member, money or state path, so it is fast-tracked.";
const SLOW = "Not fast-tracked: lane machinery or over the ration goes through the flip (#6319).";
/** The line that says how soon it builds. `until` is the brake's date (scripts/audit-brake.mjs). */
const paceLine = ({ fastTrack, until }) => {
  if (fastTrack) return `- ${FAST}`;
  return until ? holdLine(until) : `- ${SLOW}`;
};
const FOUND_LEAD = "- Found by the post-merge audit in PR ";
const CONSTRAINTS = `- No wider than the fix: change the cited path and its caller, nothing else the audit did not name.
- One PR fixes every defect in this issue. If one proves wrong, say so in the PR and fix the rest.
- Not in scope: findings on other files; each file has its own issue.`;
/** The line issues filed before 2026-12-25 carry; false once a second defect joins one. */
const OLD_SCOPE = "- Not in scope: other findings from the same audit; each has its own issue.";

const SAME = "Same as already shown above in this issue.";

/** Agent text as a fence, or a pointer when `above` already holds it: the lint refuses a paragraph
 *  said twice, and one refusal would leave the whole run unfiled. */
function fencedOnce(text, above) {
  const block = fenced(text);
  return above.includes(block) ? SAME : block;
}

/** Where a finding sits and which PR it came from. The heading is read by newsletter/backlog.mjs and
 *  agent-meter/github.mjs, once per defect. `name` ("Defect 2") keeps the line its own: two defects at
 *  one place would otherwise repeat it word for word, which the lint refuses (3 of the 11 audit runs of
 *  2026-12-06..20 had such a pair). */
function foundIn(f, hashes, name = "This defect") {
  return `${hashes} Found in PR #${f.pr}

${name} is at \`${where(f)}\`. Severity ${f.severity}, ${f.tier ?? "standard"} review tier, ${f.lens ?? "correctness"} lens.`;
}

/** The other reports folded into this defect, each with its own words and evidence: a like title is a
 *  guess that they are one defect, so the builder gets what it needs to say otherwise. "" for none. */
function alsoReported(f, hashes, above) {
  let text = "";
  for (const [i, a] of (f.also ?? []).entries()) {
    const lead = `Report ${i + 2} of this defect, at \`${where(a)}\` in PR #${a.pr}: ${oneLine(a.summary)}`;
    const own = evidence(a, `${hashes}#`, above + text);
    text += `\n\n${hashes} Also reported in PR #${a.pr}\n\n${lead}\nIf this is a different defect, fix it too, with its own spec.`;
    if (own.split(SAME).length < 4) text += `\n\n${own}`; // all three alike adds nothing
  }
  return text;
}

/** The scenario, trace and repro of one finding, each under a heading at depth `hashes`. */
function evidence(f, hashes, above = "") {
  let text = "";
  for (const [name, value] of [
    ["Failure scenario", f.failure_scenario],
    ["Trace", f.trace ?? "none recorded"],
    ["Repro", f.repro ?? "none recorded"],
  ])
    text += `${hashes} ${name}\n\n${fencedOnce(value, above + text)}\n\n`;
  return text.trimEnd();
}

/** Pure. One defect of a shared issue: its own heading, `shall`, evidence and source. The heading is
 *  the title it would carry alone, which is what `findExisting` matches a later report against. */
function defectSection(f, k, above) {
  const own = `### Defect ${k}: ${bareTitle(findingTitle(f))}

When this scenario runs, the system shall give the correct result, not this: ${oneLine(f.summary)}
A spec that reproduces it shall be written and seen failing first, then passing after the fix.

${evidence(f, "####", above)}

${proofOf(f)}

${foundIn(f, "####", `Defect ${k}`)}`;
  return own + alsoReported(f, "####", above + own);
}

/** Pure. A defect's line above the fold. */
function defectBullet(f, k) {
  const lead = `- Defect ${k} (PR #${f.pr}): `;
  return `${lead}${headline(oneLine(f.summary).replace(/[.\s]+$/, ""), 92 - lead.length)}`;
}

/** Pure. One finding alone in its issue. */
function singleBody(f, { labels, ...pace }) {
  const summary = oneLine(f.summary).replace(/[.\s]+$/, "");
  // a lead cut on a word keeps its `…`: a period would claim a whole sentence (#8571)
  const lead = headline(summary, 200);
  const own = evidence(f, "###");
  return `**${lead.endsWith("…") ? lead : `${lead}.`}**

| | |
|---|---|
| **Status** | ${statusOf(labels)} |
| **Surface** | \`${safePath(f.file)}\` |
| **Size** | ${sizeOf(1)} |

${FOUND_LEAD}#${f.pr}, judged against main today.
- ${proofOf(f)}
${paceLine(pace)}

**Before:** ${cut(oneLine(f.failure_scenario), BEFORE_CAP)}

<details><summary><strong>The brief</strong> — acceptance criteria, trace, repro, constraints</summary>

### Acceptance criteria (EARS)

1. When the failure scenario under *Before* runs, the system shall give the correct result, not this: ${oneLine(f.summary)}
2. A spec that reproduces that scenario shall be written and seen failing first, then passing after the fix.

${own}

### Constraints & non-goals

${CONSTRAINTS}

${foundIn(f, "###")}${alsoReported(f, "###", own)}

</details>`;
}

/** Pure. Several findings on one file, each its own defect. */
function sharedBody(findings, { labels, ...pace }) {
  const [{ file }] = findings;
  const prs = [...new Set(findings.map((f) => `#${f.pr}`))].join(", ");
  let sections = "";
  findings.forEach((f, i) => {
    sections += `${defectSection(f, i + 1, sections)}\n\n`;
  });
  return `**${findings.length} defects in \`${safePath(file)}\`, to fix together in one PR.**

| | |
|---|---|
| **Status** | ${statusOf(labels)} |
| **Surface** | \`${safePath(file)}\` |
| **Size** | ${sizeOf(findings.length)} |

${FOUND_LEAD}${prs}, judged against main today.
${findings.map((f, i) => defectBullet(f, i + 1)).join("\n")}
${paceLine(pace)}

<details><summary><strong>The brief</strong> — each defect's criterion, trace and repro, then the constraints</summary>

### Acceptance criteria (EARS)

1. Each defect below shall meet its own two "shall" lines, in this one PR.

### Constraints & non-goals

${CONSTRAINTS}

${sections.trimEnd()}

</details>`;
}

/** Pure. The findings on one file → the capsule that files them (docs/ISSUES.md grammar). `until`: the
 *  brake holds this file, so the issue says when it stops waiting. */
export function bugsCapsule(findings, { fastTrack, until }) {
  const [first] = findings;
  const labels = labelsFor(fastTrack);
  const alone = findings.length === 1;
  return {
    kind: "bug",
    file: first.file,
    pr: first.pr,
    findings,
    fastTrack,
    until,
    title: alone
      ? findingTitle(first)
      : sharedTitle(first.file, findings.length, findingTitle(first)),
    body: alone
      ? singleBody(first, { fastTrack, until, labels })
      : sharedBody(findings, { fastTrack, until, labels }),
    labels,
  };
}

/** Pure. One finding's capsule. */
export const bugCapsule = (f, opts) => bugsCapsule([f], opts);

// ── adding to an issue that is already open ─────────────────────────────────────────────────────

export const labelNames = (issue) => (issue.labels ?? []).map((l) => l.name ?? l);
/** Labels that say someone holds the issue, or that it waits on more than a build slot. A finding
 *  added there would change work in flight, or sit behind a question that is not about it. */
const HELD = new Set(["in-progress", "session-held", "hold-merge", "next-slice", "stall-flagged"]);
/** Pure. Is this issue taken, or parked, by its labels? */
export const isHeld = (issue) =>
  issue.state === "closed" || labelNames(issue).some((l) => HELD.has(l) || l.startsWith("needs-"));

/** Pure. How many defects an audit issue holds: one `Found in PR` heading each. */
const defectCount = (body) => (String(body ?? "").match(/^#{1,6} Found in PR #\d/gm) ?? []).length;

/** The file an audit issue is about, whichever way its Surface cell was written (with a line before
 *  2026-12-25), or null for an issue this script did not file. */
export function surfaceFile(body) {
  if (!String(body ?? "").includes(FOUND_LEAD)) return null;
  return /^\| \*\*Surface\*\* \| `([^`]+?)(?::\d+)?` \|$/m.exec(body)?.[1] ?? null;
}

/**
 * Pure. The open audit issue these findings can join: same file, room for all of them, nobody
 * building it. `busy` holds the numbers an open PR names.
 */
export function hostFor(file, extra, open, busy = new Set()) {
  return open.find(
    (o) =>
      surfaceFile(o.body) === safePath(file) &&
      !isHeld(o) &&
      !busy.has(o.number) &&
      defectCount(o.body) > 0 &&
      defectCount(o.body) + extra <= MAX_DEFECTS,
  );
}

/** `text` after the last bullet of the list that starts at `lead`. */
function afterBullets(body, lead, text) {
  const lines = body.split("\n");
  let at = lines.findIndex((l) => l.startsWith(lead));
  while (lines[at + 1]?.startsWith("- ")) at += 1;
  lines.splice(at + 1, 0, text);
  return lines.join("\n");
}

/**
 * Pure. An open audit issue with `findings` added as further defects: `{title, body, labels,
 * urgent, defects}`. Only these lines change, so what a lane or a person wrote into the body stays.
 * A finding the brake does not hold (`until` unset) ends the issue's wait: one build takes them all.
 */
export function withFindings(issue, findings, { fastTrack, until }) {
  const had = defectCount(issue.body);
  const n = had + findings.length;
  const { file } = findings[0];
  const urgent = fastTrack && !labelNames(issue).includes("fast-track");
  let body = issue.body
    .replace(/^\| \*\*Surface\*\* \| .*$/m, () => `| **Surface** | \`${safePath(file)}\` |`)
    .replace(/^\| \*\*Size\*\* \| .*$/m, `| **Size** | ${sizeOf(n)} |`)
    .replace(OLD_SCOPE, () => CONSTRAINTS.split("\n").slice(1).join("\n"));
  if (urgent)
    body = body
      .replace("| Backlog · bug |", "| Backlog · bug, fast-track |")
      .replace(`- ${SLOW}`, `- ${FAST}`);
  const fast = urgent || labelNames(issue).includes("fast-track");
  if (!until) body = withoutHold(body, paceLine({ fastTrack: fast }));
  body = afterBullets(
    body,
    FOUND_LEAD,
    findings.map((f, i) => defectBullet(f, had + i + 1)).join("\n"),
  );
  for (const [i, f] of findings.entries()) {
    const end = body.lastIndexOf("</details>");
    const section = defectSection(f, had + i + 1, body);
    body = `${body.slice(0, end)}${section}\n\n${body.slice(end)}`;
  }
  return {
    defects: n,
    title: sharedTitle(file, n, issue.title),
    body,
    labels: [...labelNames(issue), ...(urgent ? ["fast-track"] : [])],
    urgent,
  };
}

// ── is it already said? ─────────────────────────────────────────────────────────────────────────

/** Every defect an issue names, as the title each would carry alone. */
function saidBy(issue) {
  const prefix = /^fix\([^)]*\): /.exec(issue.title)?.[0] ?? "";
  const heads = [...String(issue.body ?? "").matchAll(/^### Defect \d+: (.+)$/gm)];
  return [
    { title: `${prefix}${bareTitle(issue.title)}` },
    ...heads.map((m) => ({ title: `${prefix}${m[1]}` })),
  ];
}

/**
 * Pure. An issue already saying this: a similar title, its own or one of the defects it holds, or
 * (a bug) the same PR and file named AND half the title's words shared. Naming the file alone is not
 * enough: one PR's file can hold two different defects (#7269's quest-score.ts held two), and each
 * must reach a builder.
 */
export function findExisting(item, open) {
  const says = (issue, threshold) =>
    findDuplicates(item.title, saidBy(issue), threshold).length > 0;
  const byTitle = open.find((o) => says(o));
  if (byTitle || item.kind !== "bug") return byTitle;
  const from = new RegExp(`Found in PR #${item.pr}(?!\\d)`);
  return open.find(
    (o) =>
      labelNames(o).includes("bug") &&
      from.test(String(o.body ?? "")) &&
      String(o.body ?? "").includes(safePath(item.file)) &&
      says(o, 0.5),
  );
}

/** Pure. One finding as `findExisting` reads it. */
export const asItem = (f) => ({ kind: "bug", pr: f.pr, file: f.file, title: findingTitle(f) });

/**
 * Pure. Findings on one file with the ones that say the same thing folded: the first stays, the rest
 * ride on it as `also`, so no builder is asked for one fix twice. Nothing is dropped: the issue prints
 * each one's words and evidence under the defect it was folded into (`alsoReported`).
 */
export function foldSame(findings) {
  const kept = [];
  for (const f of findings) {
    const same = kept.find((k) =>
      findExisting(asItem(f), [
        {
          title: findingTitle(k),
          labels: ["bug"],
          body: `Found in PR #${k.pr} ${safePath(k.file)}`,
        },
      ]),
    );
    if (same) same.also = [...(same.also ?? []), f];
    else kept.push({ ...f });
  }
  return kept;
}
