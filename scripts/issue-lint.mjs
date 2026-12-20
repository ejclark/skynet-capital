#!/usr/bin/env node
// Issue lint — the capsule contract as a pure, testable linter (docs/ISSUES.md).
//
//   node scripts/issue-lint.mjs body.md                    # lint a body file
//   node scripts/issue-lint.mjs --title "…" body.md        # lint the title too
//   node scripts/issue-lint.mjs --labels bug,idea body.md  # …and check the labels are registered
//   node scripts/issue-lint.mjs --stdin                    # lint a body on stdin
//   node scripts/issue-lint.mjs --json body.md             # findings as JSON (specs, tooling)
//   node scripts/issue-lint.mjs --audit                    # live adoption report (needs GITHUB_TOKEN)
//   node scripts/issue-lint.mjs --audit --all              # …naming every failing issue, not the top 8
//   node scripts/issue-lint.mjs --audit --fixture f.json   # audit a saved issue list, no network
//
// WHY: the PR surface has a template, a guide and a gate; the issue surface had none of the three,
// and the 2026-08-21 corpus shows exactly that delta — 1/71 issues carry a fold, 0/71 a picture,
// while the last 60 PRs are 100% folded. Format compliance tracks enforcement, never willingness
// (the 2026-08-20 hat-team finding), so the grammar ships with its check.
//
// WHO IT BINDS: Claude-authored bodies, before filing. NEVER a member's raw note — taxing the
// reporter is the one move Zimmermann's bug-report research rules out (docs/ISSUES.md).
//
// Dependency-free (node built-ins). Loud-failure doctrine: an unreadable input is an error.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readBaseline } from "./bottleneck-baseline.mjs";
import { isMain } from "./is-main.mjs";
import { aboveFold } from "./issue-fold.mjs";
import { AUDIT_LIST_LIMIT, audit, auditReport } from "./issue-lint-audit.mjs";
import { readinessNotes } from "./issue-readiness.mjs";
import { missingParts, parseAsk } from "./moneypenny/ask-parse.mjs";
import { LABEL_NAMES } from "./moneypenny/labels.mjs";
import { BUILDING, STATUS_OPTIONS, WAITING_ON_PERSON } from "./moneypenny/projects.mjs";
import { isPitchLine, pitchProblems } from "./pitch-issue.mjs";
import { plainNameProblems } from "./plain-names.mjs";
import { fleschKincaidGrade, stripMarkdown } from "./readability.mjs";

/** Above this, an advisory note fires — chosen generous (college-graduate level) so the necessarily
 *  precise vocabulary above the fold (a label, a symbol, a metadata value) doesn't trip it on
 *  ordinary capsules. See scripts/readability.mjs's header for why this is a note, never a gate. */
const READABILITY_GRADE_NOTE_FLOOR = 16;

// Re-exported so callers of issue-lint.mjs keep the same public surface — the live-corpus audit
// itself (AUTOMATION_TAG, `audit`, `auditReport`) now lives in issue-lint-audit.mjs.
export { AUDIT_LIST_LIMIT, auditReport };

/** ~one phone screen at 390px. Above this, the reader scrolls before knowing whether to care. */
export const MAX_ABOVE_FOLD = 1200;
/** Same ceiling ship.sh checkbody puts on PR summary bullets — one short line each. */
export const MAX_BULLET = 120;
/** Advisory: GitHub truncates longer titles in mobile list views. */
export const TITLE_SCAN_BUDGET = 80;
/** Fatal: past this a title is a paragraph, not a summary. */
export const MAX_TITLE = 120;
/** A repeated block this long is a paste accident, never a coincidence (#455 doubled its
 *  entire note; a duplicated table or boilerplate line stays under it). */
const DUP_BLOCK_MIN = 80;

// Google's named bad-description examples, plus the ones this repo has actually seen.
const VAGUE_TITLES = [
  "fix bug",
  "fix build",
  "add patch",
  "phase 1",
  "update",
  "updates",
  "improvement",
  "improvements",
  "cleanup",
  "misc",
  "changes",
];

/** Paragraph blocks repeated verbatim — #455 filed its entire note twice (a paste accident the
 *  reader has to diff by hand to notice). */
function duplicateBlocks(body) {
  const seen = new Map();
  const dups = [];
  for (const raw of body.split(/\n\s*\n/)) {
    const block = raw.replace(/\s+/g, " ").trim();
    if (block.length < DUP_BLOCK_MIN) continue;
    if (seen.has(block)) {
      if (!dups.includes(block)) dups.push(block);
    } else seen.set(block, true);
  }
  return dups;
}

function hasPicture(body) {
  return /!\[|<img |```mermaid|^\|.+\|$/m.test(body);
}

/** The wall: a long body with no fold, or a fold that comes after the scroll. */
function checkFold(text, problems) {
  const top = aboveFold(text);
  if (text.length > MAX_ABOVE_FOLD && !text.includes("<details")) {
    problems.push(
      `body is ${text.length} chars with no fold — put the brief in <details> and keep ≤${MAX_ABOVE_FOLD} above it (docs/ISSUES.md)`,
    );
  } else if (top.length > MAX_ABOVE_FOLD) {
    problems.push(
      `${top.length} chars above the fold (max ${MAX_ABOVE_FOLD}) — the one-line ask, a table, and 2–4 talking points fit; the rest belongs below`,
    );
  }
}

/** Talking points are one short line each — the same ceiling ship.sh puts on PR summary bullets. */
function checkBullets(text, problems) {
  for (const line of aboveFold(text).split("\n")) {
    const bullet = /^\s*[-*] (.+)$/.exec(line);
    if (bullet && line.trim().length > MAX_BULLET) {
      problems.push(
        `talking point over ${MAX_BULLET} chars — one short line each: "${bullet[1].slice(0, 60)}…"`,
      );
    }
  }
}

/** Pictures that will not render, and URLs that will not survive the branch's deletion.
 *
 *  Mermaid is parsed by scripts/mermaid-lint.mjs — the one parser, pinned to the Mermaid version
 *  github.com renders — run as the same CLI `ship.sh checkbody` uses, so a diagram is judged the
 *  same way in a PR body and an issue body. A subprocess because the parser is async and ~1.5s to
 *  load, while `lintIssue` is sync by contract (issue-lint-audit.mjs maps it over a corpus); a body
 *  with no mermaid block never spawns it. Replaced a type allowlist on 2026-09-25 that checked the
 *  first word and nothing else. */
function checkMedia(text, problems) {
  if (/^[ \t]*`{3,}[ \t]*mermaid\b/m.test(text)) {
    for (const p of mermaidProblems(text)) problems.push(p);
  }
  const rawUrls =
    text.match(/raw\.githubusercontent\.com\/[^/\s)]+\/[^/\s)]+\/([^/\s)]+)\//g) ?? [];
  for (const url of rawUrls) {
    if (!/\/[0-9a-f]{40}\/$/.test(url)) {
      problems.push(`raw URL is not SHA-pinned — branch URLs 404 at squash-merge: ${url}`);
    }
  }
}

/** The mermaid CLI's problems for a body. Exit 1 carries JSON on stdout (problems found); any other
 *  failure is rethrown — a gate that cannot run must never report clean. */
function mermaidProblems(text) {
  const cli = fileURLToPath(new URL("./mermaid-lint.mjs", import.meta.url));
  let out;
  try {
    out = execFileSync(process.execPath, [cli, "--stdin", "--json"], {
      input: text,
      encoding: "utf8",
    });
  } catch (error) {
    const e = /** @type {{ status?: number, stdout?: string }} */ (error);
    if (e.status !== 1 || !e.stdout) throw error;
    out = e.stdout;
  }
  return JSON.parse(out).problems.map(
    (p) =>
      `mermaid ${p} — a diagram that will not render is the issue's opening frame (docs/PICTURES.md)`,
  );
}

/** Titles: empty calories fail; length past the scan budget is only a note. */
function checkTitle(title, problems, notes) {
  const t = title.trim();
  if (!t) return;
  if (t.length > MAX_TITLE) {
    problems.push(
      `title is ${t.length} chars (max ${MAX_TITLE}) — that is a paragraph; the summary is line one of the body`,
    );
  } else if (t.length > TITLE_SCAN_BUDGET) {
    notes.push(
      `title is ${t.length} chars — GitHub truncates past ~${TITLE_SCAN_BUDGET} in mobile list views`,
    );
  }
  // Word count is NOT checked: a machine-slug title ("[event-research] opex-2026-12-18") is terse
  // and perfectly informative. Only the empty-calorie titles fail.
  const bare = t
    .replace(/^\[[^\]]+\]\s*/, "")
    .toLowerCase()
    .replace(/[.!]+$/, "")
    .trim();
  if (VAGUE_TITLES.includes(bare)) {
    problems.push(
      `title "${t}" says nothing — a short imperative summary of the ask (Google's CL rule; "Fix bug" and "Phase 1" are their named anti-patterns)`,
    );
  }
}

/** Advisory only — taste is never gated, it is pointed at. */
function collectNotes(text, notes) {
  const top = aboveFold(text);
  if (!(hasPicture(text) || /^Picture: waived — .+/m.test(text))) {
    notes.push(
      "no picture — a table, a flowchart, or an explicit `Picture: waived — <reason>` line",
    );
  }
  const bullets = top.split("\n").filter((l) => /^\s*[-*] /.test(l) && !isPitchLine(l)).length;
  if (bullets > 4) notes.push(`${bullets} talking points above the fold — 2–4 is the scan budget`);
  const grade = fleschKincaidGrade(stripMarkdown(top));
  if (grade !== null && grade >= READABILITY_GRADE_NOTE_FLOOR) {
    notes.push(
      `reads at an approximate grade ${grade} above the fold (Flesch-Kincaid) — a rough, cheap ` +
        "signal, not a verdict; ignore it if the vocabulary is genuinely necessary, or run " +
        "`linguist` for an actual reader-comprehension check",
    );
  }
  if (
    text.includes("<details") &&
    /needs-eric|blocked on|waiting on eric/i.test(text.slice(top.length))
  ) {
    notes.push("a blocker is mentioned only below the fold — blockers go above it, always");
  }
  if (!/^>\s*\[!IMPORTANT\]/m.test(top) && /needs from you/i.test(top)) {
    // caught by checkNeedsFromYou's own problem when the label is present; this only covers the
    // case of a lookalike callout that never used the `[!IMPORTANT]` GitHub-alert syntax.
    notes.push(
      '"Needs from you" text found but not as a `> [!IMPORTANT]` callout — the alert syntax is what makes it read pre-attentively',
    );
  }
}

/** The decision callout (docs/ISSUES.md rule 7): a `> [!IMPORTANT]` alert above the fold that
 *  says "Needs from you". Exported because the rule is also checked AFTER filing — the label
 *  usually lands later, from another lane (#3913 slice 2, scripts/moneypenny/decision-callout.mjs). */
export function hasDecisionCallout(body = "") {
  const top = aboveFold(body ?? "");
  return /^>\s*\[!IMPORTANT\]/m.test(top) && /needs from you/i.test(top);
}

/** `needs-eric` promises Eric a decision; this is where the decision is required to live —
 *  above the fold, in its own callout, never folded in with build-only "Open questions"
 *  (docs/ISSUES.md rule 7, Eric 2026-08-30: issues buried the action-required item behind a fold). */
function checkNeedsFromYou(text, labels, problems, notes) {
  const top = aboveFold(text);
  const hasCallout = hasDecisionCallout(text);

  if (Array.isArray(labels) && labels.includes("needs-eric") && !hasCallout) {
    problems.push(
      "labelled `needs-eric` but no `Needs from you` callout above the fold — the label promises a decision only Eric can make; put it where he'll see it (docs/ISSUES.md)",
    );
    return;
  }
  if (Array.isArray(labels) && !labels.includes("needs-eric") && hasCallout) {
    notes.push(
      "`Needs from you` callout present without the `needs-eric` label — add the label so digests and queues route the decision",
    );
  }
  if (!hasCallout) return;
  noteCardGaps(text, labels, notes);

  for (const line of top.split("\n")) {
    const item = /^>\s*\d+\.\s+(.+)$/.exec(line);
    if (item && item[1].length > MAX_BULLET) {
      problems.push(
        `"Needs from you" item over ${MAX_BULLET} chars — one line, why trailing after an em dash: "${item[1].slice(0, 60)}…"`,
      );
    }
  }
}

/** The assignment card carries a callout's whole ask (scripts/moneypenny/ask-card.mjs, #6953 slice 3);
 *  a labelled callout with no prediction or no silence line still assigns, so this only points at the
 *  gap — advisory, never a refusal, so no lane's ask is dropped for being thin (docs/ISSUES.md rule 8).
 *  It reads the callout with the card's OWN parser (./moneypenny/ask-parse.mjs), so it names exactly
 *  what the card and the Decisions page will miss: a keyword check here passed #8183, whose options
 *  were bold words the parser cannot read, and the page asked a three-way choice as yes or no. */
function noteCardGaps(text, labels, notes) {
  if (!(Array.isArray(labels) && labels.includes("needs-eric"))) return;
  const BARE = {
    "a question": "question",
    "a prediction": "prediction",
    "a silence line": "`On silence:` line",
    "a cost of waiting":
      "`Cost of waiting:` line (what stays broken while he waits, and since when)",
    "a date on its cost of waiting": "date on its `Cost of waiting:` line (12-07, Dec 7)",
    "a date on its silence line":
      "date on its `On silence:` line, the day the default applies (`B applies on 12-27`), or `nothing moves`",
  };
  const missing = missingParts(parseAsk(text)).map((m) => BARE[m] ?? m);
  if (!missing.length) return;
  const letters = missing.includes("options")
    ? "; write each option as `- A (predicted, medium): …`, `- B: …` under its question, or the card falls back to yes / no"
    : "";
  notes.push(
    `\`Needs from you\` callout has no ${missing.join(" and no ")} the card can read${letters} — the assignment card and the Decisions page show what this parse finds, and the digest lists the ask as incomplete (docs/ISSUES.md rule 8)`,
  );
}

/** A `bottleneck` issue names a measured constraint, so it carries the number its fix should move
 *  (docs/ISSUES.md → Bottleneck issues, #4063): a `**Before:**` line with a measurement, or
 *  `unmeasured — <why>`. Without it the before/after loop (docs/process/LEARNING-LOOP.md) has
 *  nothing to compare the fix against — 35 issues were filed that way before this rule. */
function checkBottleneckBaseline(text, labels, problems) {
  if (!(Array.isArray(labels) && labels.includes("bottleneck"))) return;
  if (readBaseline(text).before) return;
  problems.push(
    "labelled `bottleneck` but no `**Before:**` line with a number — write the measured value, its date and how it was counted, or `unmeasured — <why>` (docs/ISSUES.md → Bottleneck issues)",
  );
}

/** A plan issue is picked up from its state block, not from its comment thread (docs/ISSUES.md →
 *  The state block, #3765). The block itself is a comment, so a body can only point at it; a
 *  `plan`-labelled body with no pointer gets a note, never a problem — the block is a reading
 *  protocol, not an existence rule. */
function checkStateBlock(text, labels, notes) {
  if (!(Array.isArray(labels) && labels.includes("plan"))) return;
  if (/state block/i.test(text)) return;
  notes.push(
    "a plan with no state block pointer — post the block as the first comment after filing and end the Slicing sketch with `State block: the first comment, edited in place` (docs/ISSUES.md → The state block)",
  );
}

/** A state block's top half — the lines between its diagram and its `**Log**` — is Eric's: what
 *  changed and the next pickup, in plain words (docs/ISSUES.md → The state block; Eric, 2026-09-26:
 *  "the latest plans seem to have a TON of implementation details that drowns out a lot of the
 *  updates"). The block cannot fold (`<details>` is sanitized away on the MCP read), so the split is
 *  positional and this is the only thing that notices it slipping. */
const STATE_TOP_MAX_LINES = 3;
/** Paths, function names and commands are the builder's, below the Log. Two code spans leave room
 *  for a label or a PR-granularity word; a third is the implementation detail creeping back up. */
const STATE_TOP_MAX_CODE_SPANS = 2;

/** Run on the block itself (the comment's text, passed as the body): notes a top half that runs
 *  long or reads like a build brief. Advisory, never a problem — taste is pointed at, not gated
 *  (docs/COACHES.md). The rules line is fixed boilerplate, so it never counts against the budget. */
function checkStateBlockTop(text, notes) {
  const heading = /^#{1,6}[ \t]+State block\b.*$/im.exec(text);
  if (!heading) return;
  let rest = text.slice(heading.index + heading[0].length);
  const fence = /^[ \t]*`{3,}[ \t]*mermaid\b[\s\S]*?^[ \t]*`{3,}[ \t]*$/m.exec(rest);
  if (fence) rest = rest.slice(fence.index + fence[0].length);
  const end = /^(\*\*Log\*\*|#{1,6}[ \t])/m.exec(rest);
  const top = (end ? rest.slice(0, end.index) : rest)
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^\*\*Rules for this block:\*\*/.test(l));
  const where = "the state block's top half (between the diagram and the Log)";
  if (top.length > STATE_TOP_MAX_LINES) {
    notes.push(
      `${where} runs ${top.length} lines — keep it to ${STATE_TOP_MAX_LINES}: what changed and the next pickup, in plain words; inputs, the done line and the falsifier go under \`### For the builder\` below the Log (docs/ISSUES.md → The state block)`,
    );
  }
  const spans = (top.join("\n").match(/`[^`\n]+`/g) ?? []).length;
  if (spans > STATE_TOP_MAX_CODE_SPANS) {
    notes.push(
      `${where} carries ${spans} inline code spans — paths, function names and commands are the builder's; move them under \`### For the builder\` below the Log (docs/ISSUES.md → The state block)`,
    );
  }
}

/** The words a Status row may lead with, mapped to the board column they claim. The board's own
 *  columns (projects.mjs STATUS_OPTIONS — the skeleton's vocabulary, docs/ISSUES.md) by their first
 *  word, plus the spellings older rows used (#3407's row said "needs-eric"). "In Progress" was the
 *  building column's name until #4393 slice 4, and "Blocked" the person-waiting one's until #6871,
 *  so rows typed before either rename still claim them. "Next part …" and "Waiting" (on its own)
 *  are left alone: telling queued from needs-approval needs the plan's sub-issues, which a body
 *  lint never has. */
const STATUS_WORDS = new Map([
  ...STATUS_OPTIONS.filter((s) => !/\s/.test(s)).map((s) => [s.toLowerCase(), s]),
  ["building", BUILDING],
  ["in-progress", BUILDING],
  ["blocked", WAITING_ON_PERSON],
  ["needs-eric", WAITING_ON_PERSON],
  ["needs-info", WAITING_ON_PERSON],
]);

/** What the labels must show for a row's claim to hold. Not the board's full precedence
 *  (projects.mjs statusForIssue): a row that says Ready while its issue is being built is not
 *  stale, only behind, and a note on every in-flight issue would be noise, not signal. The note is
 *  for the row that is WRONG — Ready with no `ready`, Waiting on a person with nobody to wait on,
 *  Backlog after the flip. Done is left alone: an open-state check needs the issue's state, which a
 *  body lint never has — and the next-part columns likewise, which need the plan's sub-issues. */
const STATUS_HOLDS = {
  // A `ready` card the board still shows in Backlog: parked by an unwritten ask or a merge hold.
  Backlog: (has, text) =>
    !(waitsOnPerson(has, text) || (has("ready") && !has("needs-eric") && !has("hold-merge"))),
  Ready: (has) => has("ready"),
  [BUILDING]: (has) => has("in-progress"),
  [WAITING_ON_PERSON]: (has, text) => waitsOnPerson(has, text),
};

/** The board's person-waiting rule (projects.mjs `statusForIssue`, #6871): a `needs-eric` counts
 *  only once its `Needs from you` callout is written (#3913) — until then it reads Backlog. */
function waitsOnPerson(has, text) {
  if (["needs-info", "needs-design", "needs-session"].some((l) => has(l))) return true;
  return has("needs-eric") && hasDecisionCallout(text);
}

/** The board column a body's Status row claims, from its first word — or null when the row is
 *  absent or leads with free text ("proposed", "awaiting…"), which this check leaves alone. */
export function statusRowClaim(body = "") {
  const row = /^\|\s*\*\*Status\*\*\s*\|\s*(.+?)\s*\|\s*$/m.exec(aboveFold(body));
  if (!row) return null;
  const lead = row[1].replace(/[*_`]/g, "").trim().toLowerCase();
  if (/^(?:in[ -]progress|building now)\b/.test(lead)) return BUILDING;
  if (/^waiting on a person\b/.test(lead)) return WAITING_ON_PERSON;
  const word = /^[a-z-]+/.exec(lead)?.[0] ?? "";
  return STATUS_WORDS.get(word) ?? null;
}

/** #3913 criterion 5: the Status row is typed once and the labels move on, so a human reading the
 *  row first — and a cold session trusting it — gets the wrong state. Advisory by the gate
 *  doctrine (drift is pointed at, never a red); fires only when labels were supplied, because a
 *  body linted before filing has nothing to contradict. */
function checkStatusRow(text, labels, notes) {
  if (!Array.isArray(labels)) return;
  const claim = statusRowClaim(text);
  const holds = claim && STATUS_HOLDS[claim];
  if (!holds || holds((name) => labels.includes(name), text)) return;
  const shown = labels.length ? labels.map((l) => `\`${l}\``).join(", ") : "none";
  notes.push(
    `Status row says ${claim} but the labels (${shown}) say otherwise — the row is what a phone ` +
      "reader and a cold session read first; update its first word to the board's Status " +
      "(docs/ISSUES.md → The capsule)",
  );
}

/** The vocabulary an issue's labels are checked against — one registry, shared with the lanes that
 *  apply them (scripts/moneypenny/labels.mjs `LABELS`). */
const KNOWN_LABELS = new Set(LABEL_NAMES);

/**
 * Labels, and WARN is deliberate (#500's one open question, resolved advisory).
 *
 * A label nobody registered is usually a real defect — #461 and #462 carried `idea` where they
 * meant `handoff`, so two waiting handoffs appeared in no queue, no scan and no digest, and
 * nothing anywhere noticed. But members apply arbitrary labels through the GitHub UI, and failing
 * a lint because a human invented a useful new label would tax exactly the reporter this linter's
 * header says it must never tax. So it points, it does not gate — same as every other note here.
 */
function checkLabels(labels, notes) {
  const unknown = labels
    .map((l) => (typeof l === "string" ? l : (l?.name ?? "")))
    .filter((n) => n && !KNOWN_LABELS.has(n));
  if (!unknown.length) return;
  notes.push(
    `unregistered label${unknown.length === 1 ? "" : "s"} ${unknown.map((n) => `\`${n}\``).join(", ")} — ` +
      "no lane reads a label it does not know; register it in scripts/moneypenny/labels.mjs LABELS or fix the name",
  );
}

/**
 * Lint one issue. Returns `{ problems, notes }` — problems fail the gate (existence and honesty),
 * notes are advisory (taste is never gated).
 *
 * `labels` is optional: a body linted before filing has none yet, and absent labels must read as
 * "not checked", never as "checked and clean".
 */
export function lintIssue({ title = "", body = "", labels } = {}) {
  const problems = [];
  const notes = [];
  const text = body.replace(/\r\n/g, "\n");

  if (!text.trim()) problems.push("empty body — an issue is a capsule, not a title");
  checkFold(text, problems);
  checkBullets(text, problems);
  for (const block of duplicateBlocks(text)) {
    problems.push(`paragraph appears twice verbatim — "${block.slice(0, 60)}…"`);
  }
  checkMedia(text, problems);
  checkTitle(title, problems, notes);
  collectNotes(text, notes);
  if (Array.isArray(labels)) checkLabels(labels, notes);
  checkStateBlock(text, labels, notes);
  checkBottleneckBaseline(text, labels, problems);
  // A spend ask's five lines, its needs-eric and its spend class (docs/ISSUES.md → Pitch issues).
  problems.push(...pitchProblems(text, labels));
  checkStateBlockTop(text, notes);
  checkStatusRow(text, labels, notes);
  checkNeedsFromYou(text, labels, problems, notes);
  // A name Eric already rejected, in the title or above the fold (#8290, docs/plain-names.json).
  problems.push(...plainNameProblems(title, "title"), ...plainNameProblems(aboveFold(text)));
  notes.push(...readinessNotes({ title, body: text, labels }));

  return { problems, notes };
}

// The live-corpus audit (`audit`, `auditReport`, `AUDIT_LIST_LIMIT`) lives in issue-lint-audit.mjs
// and is re-exported above; `lintIssue` is what it runs per issue.

/** The lint path's flags, parsed apart from the control flow that acts on them.
 *
 *  `labels` is `undefined` when `--labels` was not passed, never `[]`: a body linted before filing
 *  carries no labels yet, and "not checked" must never render as "checked and clean". */
function parseLintArgs(argv) {
  const flagValue = (flag) => {
    const at = argv.indexOf(flag);
    return at === -1 ? { at, value: undefined } : { at, value: argv[at + 1] };
  };
  const { at: titleAt, value: titleValue } = flagValue("--title");
  const { at: labelsAt, value: labelsValue } = flagValue("--labels");
  const valueArgs = new Set([titleAt + 1, labelsAt + 1].filter((i) => i > 0));

  return {
    json: argv.includes("--json"),
    stdin: argv.includes("--stdin"),
    title: titleValue ?? "",
    labels:
      labelsAt === -1
        ? undefined
        : (labelsValue ?? "")
            .split(",")
            .map((l) => l.trim())
            .filter(Boolean),
    file: argv.find((a, i) => !(a.startsWith("--") || valueArgs.has(i))),
  };
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes("--audit")) {
    const at = argv.indexOf("--repo");
    const repo = at === -1 ? "ejclark/skynet-capital" : argv[at + 1];
    const limit = argv.includes("--all") ? Number.POSITIVE_INFINITY : AUDIT_LIST_LIMIT;
    // --fixture scores a saved list with no network, the same seam feedback-scan.mjs uses so its
    // spec can drive the real CLI instead of a reimplementation of it.
    const fixture = argv[argv.indexOf("--fixture") + 1];
    if (argv.includes("--fixture") && fixture) {
      console.log(
        auditReport(JSON.parse(readFileSync(fixture, "utf8")), { repo, limit }).join("\n"),
      );
      return;
    }
    await audit(repo, { limit });
    return;
  }
  const { json, stdin, title, labels, file } = parseLintArgs(argv);

  let body;
  if (stdin) body = readFileSync(0, "utf8");
  else if (file) body = readFileSync(file, "utf8");
  else {
    console.error("issue-lint: pass a body file, or --stdin. See docs/ISSUES.md.");
    process.exit(1);
  }

  const { problems, notes } = lintIssue({ title, body, labels });
  if (json) {
    console.log(JSON.stringify({ problems, notes }, null, 2));
    process.exit(problems.length ? 1 : 0);
  }
  for (const n of notes) console.log(`· ${n}`);
  for (const p of problems) console.error(`✗ ${p}`);
  if (problems.length) {
    console.error(
      `\n${problems.length} problem(s) — the issue is the capsule a human reads first (docs/ISSUES.md).`,
    );
    process.exit(1);
  }
  console.log("issue-lint: ✓ body satisfies the capsule contract.");
}

if (isMain(import.meta.url)) await main();
