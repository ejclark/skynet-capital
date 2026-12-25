// DIGEST HEADLINES — what landed on main, said by code. Pure: `git log` text in, digest lines out.
//
// The secretary's Headlines tier is "one line per shipped outcome". A script cannot judge an
// outcome, but the squash subject already is one: commitlint holds it to a plain sentence, and the
// author wrote it knowing what shipped. So this prints that sentence with its prefix taken off,
// ranks what a member can see first, and folds the machine lanes (research, dependency bumps) into
// one line each with the rows a reader would ask about named: a research call that moved, a bump
// that crossed a major version.

export const REPO_URL = "https://github.com/ejclark/skynet-capital";
/** Product changes that get their own line; the rest are counted, never dropped silently. */
export const MAX_CHANGES = 6;
const MAX_NAMED = 5;

const RECORD = "\u001e";
const FIELD = "\u001f";
/** The `git log` format `parseLog` reads. Files follow each header, from `--name-only`. */
export const LOG_FORMAT = `--format=${RECORD}%H${FIELD}%cI${FIELD}%s`;

const SUBJECT = /^(\w+)(?:\(([^)]*)\))?!?:\s*(.+?)(?:\s*\(#(\d+)\))?$/;
const VISIBLE = /^(app\/src|src)\//;
const BUMP = /bump (\S+) from v?(\S+) to v?(\S+)/i;

/** Pure. `git log LOG_FORMAT --name-only` → one row per commit, newest first. */
export function parseLog(text) {
  return String(text ?? "")
    .split(RECORD)
    .slice(1)
    .map((chunk) => {
      const [head, ...files] = chunk.split("\n");
      const [sha, at, subject = ""] = head.split(FIELD);
      const m = SUBJECT.exec(subject);
      return {
        sha,
        at,
        type: m?.[1] ?? "other",
        scope: m?.[2] ?? "",
        text: m?.[3] ?? subject,
        pr: m?.[4] ? Number(m[4]) : null,
        files: files.filter(Boolean),
      };
    });
}

/** Pure. Which tier a commit reads in. `digest` rows are this report's own and never counted. */
export function laneOf(c) {
  if (/^digest/.test(c.scope)) return "digest";
  if (/^deps/.test(c.scope) || (c.type === "chore" && BUMP.test(c.text))) return "dependency";
  if (/^research/.test(c.scope)) return "research";
  if (["feat", "fix", "perf"].includes(c.type)) return "change";
  return c.type === "docs" ? "docs" : "upkeep";
}

const link = (c) => (c.pr ? `[#${c.pr}](${REPO_URL}/pull/${c.pr})` : `\`${c.sha.slice(0, 9)}\``);
const upper = (s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** A subject is another author's text: no bold may open or close inside it. Commitlint keeps it
 *  lowercase-led, so the two names readers meet most get their capitals back. */
const flat = (s) =>
  s
    .replace(/\*\*/g, "")
    .replace(/\bpr(s?)\b/g, "PR$1")
    .replace(/\beric\b/g, "Eric")
    .trim();
const visible = (c) => c.files.some((f) => VISIBLE.test(f));

/** What a member can see first, then a feature before a fix; `git log` order (newest) within. */
const rank = (c) => (visible(c) ? 0 : 2) + (c.type === "feat" ? 0 : 1);

function changeLines(changes) {
  const ranked = changes
    .map((c, i) => ({ c, i }))
    .sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i);
  const lines = ranked
    .slice(0, MAX_CHANGES)
    .map(({ c }) => `- **${upper(flat(c.text))}** (${c.type}, ${link(c)})`);
  const rest = ranked.slice(MAX_CHANGES).map(({ c }) => link(c));
  if (rest.length) lines.push(`- ${rest.length} more features and fixes: ${rest.join(" ")}`);
  return lines;
}

// The research lane writes the call into its title: "stance holds" for a pulse that moved nothing.
// So a title that says no hold, or names a kill, a flip or a void, is the one worth reading.
const HOLDS = /\bholds?\b|\bunchanged\b|no session needed/i;
const MOVES = /\b(?:flips?|flipped|kill(?:s|ed)?|void(?:s|ed)?)\b/i;

function researchLines(rows) {
  if (!rows.length) return [];
  const moved = rows.filter((c) => MOVES.test(c.text) || !HOLDS.test(c.text));
  const named = moved.slice(0, MAX_NAMED).map((c) => `${flat(c.text)} (${link(c)})`);
  const more = moved.length > MAX_NAMED ? `; +${moved.length - MAX_NAMED} more` : "";
  const tail = moved.length
    ? ` ${moved.length} say more than "holds" in the title: ${named.join("; ")}${more}.`
    : " Every title says its call holds.";
  return [`- **${plural(rows.length, "research note")} landed.**${tail}`];
}

const major = (v) => v.split(".")[0];

function dependencyLines(rows) {
  if (!rows.length) return [];
  const majors = rows
    .map((c) => ({ c, m: BUMP.exec(c.text) }))
    .filter(({ m }) => m && major(m[2]) !== major(m[3]))
    .map(({ c, m }) => `${m[1]} ${major(m[2])} to ${major(m[3])} (${link(c)})`);
  const tail = majors.length
    ? ` ${plural(majors.length, "crosses", "cross")} a major version: ${majors.join(", ")}.`
    : " None crosses a major version.";
  return [`- **${plural(rows.length, "dependency bump")} merged.**${tail}`];
}

/** Pure. The Headlines lines for what landed, and the counts line for Noise absorbed. */
export function landedLines(commits) {
  const rows = commits.map((c) => ({ ...c, lane: laneOf(c) })).filter((c) => c.lane !== "digest");
  const of = (lane) => rows.filter((c) => c.lane === lane);
  const headlines = [
    ...changeLines(of("change")),
    ...researchLines(of("research")),
    ...dependencyLines(of("dependency")),
  ];
  const quiet = [...of("docs"), ...of("upkeep")];
  const kinds = [
    plural(of("docs").length, "docs change"),
    plural(of("upkeep").length, "upkeep change"),
  ];
  const counts = quiet.length
    ? `- Landed with no headline: ${kinds.filter((k) => !k.startsWith("0 ")).join(", ")} (${quiet.map(link).join(" ")}).`
    : null;
  return { landed: rows.length, headlines, counts };
}
