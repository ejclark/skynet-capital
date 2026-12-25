// THE UNION HALF of the conflict script (conflict-first.mjs): can both sides of a merge conflict
// simply stay? Pure text in, text or a reason out. The one subprocess is `git merge-file`, which
// reads three temp files and no repository, so a spec drives every rule here from strings.
//
// THE RULE. A hunk is safe only when each side did nothing but ADD to the merge base: both wrote new
// lines at one spot (base empty), or both added whole sentences to the same line and every sentence of
// the base survives, in order, on both sides. One word added inside a sentence is refused: "is not on"
// and "is always on" both keep every word of "is on", and together they say a third thing. So is a
// deleted or changed word. A Claude session judges those, as every conflict was judged before.
//
// A union is also refused when the two sides say the same thing twice. That is the shape a naive
// union gets wrong: two research runs that scored one forward test each add their own kill-list
// entry, the texts share no line, and keeping both would record one kill twice. The shared
// `FT-<id>` gives it away.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Long enough that no document's own `<<<<<<<` or `=======` underline can be read as a marker. */
const MARK = 40;
const [OPEN, MID, SPLIT, CLOSE] = ["<", "|", "=", ">"].map((c) => c.repeat(MARK));
const FORWARD_TEST = /\bFT-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g;
/** What a leftover conflict marker looks like, whichever side it names. */
const MARKER = new RegExp(`^(?:<{${MARK}} ours|\\|{${MARK}} base|>{${MARK}} theirs)`, "m");
/** A shorter shared line (a table rule, `</details>`) is layout, not a repeated fact. */
const REPEAT_MIN = 24;

/** `git merge-file` over three texts: the merged text, its conflicts in diff3 form. */
function mergeText(ours, base, theirs) {
  const dir = mkdtempSync(join(tmpdir(), "conflict-union-"));
  try {
    const files = { ours, base, theirs };
    for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
    const args = ["merge-file", "-p", "--diff3", `--marker-size=${MARK}`];
    for (const name of Object.keys(files)) args.push("-L", name);
    try {
      return execFileSync("git", [...args, "ours", "base", "theirs"], {
        cwd: dir,
        encoding: "utf8",
        stdio: "pipe",
        maxBuffer: 64 << 20,
      });
    } catch (err) {
      // Exit 1..127 is the number of conflicts, the case this module exists for. 255 is an error.
      if (err.status > 0 && err.status < 128) return err.stdout;
      throw err;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Pure. A diff3 text → its clean lines and its hunks, in order. */
export function parseDiff3(text) {
  const parts = [];
  let clean = [];
  let hunk = null;
  let side = null;
  for (const line of text.split("\n")) {
    if (line === `${OPEN} ours`) {
      parts.push({ clean });
      clean = [];
      hunk = { ours: [], base: [], theirs: [] };
      side = "ours";
    } else if (hunk && line === `${MID} base`) side = "base";
    else if (hunk && line === SPLIT) side = "theirs";
    else if (hunk && line === `${CLOSE} theirs`) {
      parts.push({ hunk });
      hunk = null;
    } else if (hunk) hunk[side].push(line);
    else clean.push(line);
  }
  parts.push({ clean });
  return parts;
}

/** Pure. Is `base` a subsequence of `side`, so nothing of it was dropped or changed? */
export function keepsAll(base, side) {
  let i = 0;
  for (const token of side) if (i < base.length && token === base[i]) i += 1;
  return i === base.length;
}

// One token per line, so `merge-file` works on whole sentences and the spaces between them. A newline
// inside a hunk is its own token, written as `\n`, so a text that holds that very word is refused.
const NEWLINE = "\\n";
/** Where one sentence ends and the next begins: closing punctuation, space, then an opening. */
const SENTENCE_GAP = /(?<=[.!?][)\]"'`*_]*)( +)(?=[(["'`*_#]*[A-Z0-9])/;
const SENTENCE_END = /[.!?][)\]"'`*_]*$/;
const sentences = (lines) =>
  lines.flatMap((line, i) => [
    ...(i > 0 ? [NEWLINE] : []),
    ...line.split(SENTENCE_GAP).filter((t) => t !== ""),
  ]);
const joined = (tokens) => tokens.map((t) => (t === NEWLINE ? "\n" : t)).join("");
const whole = (token) => /^ +$/.test(token) || SENTENCE_END.test(token);

/** Both sides added whole sentences to the same lines: the lines with both additions, or null. */
function unionSentences({ ours, base, theirs }) {
  const [o, b, t] = [ours, base, theirs].map(sentences);
  if (!(keepsAll(b, o) && keepsAll(b, t))) return null;
  const known = new Set(b);
  if (![...o, ...t].every((token) => known.has(token) || whole(token))) return null;
  const asFile = (tokens) => `${tokens.join("\n")}\n`;
  const merged = [];
  for (const part of parseDiff3(mergeText(asFile(o), asFile(b), asFile(t)))) {
    if (part.clean) merged.push(...part.clean);
    else if (part.hunk.base.length > 0) return null;
    else merged.push(...part.hunk.ours, ...part.hunk.theirs);
  }
  return joined(merged.filter((token) => token !== "")).split("\n");
}

const forwardTests = (lines) => new Set(lines.join("\n").match(FORWARD_TEST) ?? []);

/** What the two sides of a hunk both say, or null. Pure. */
export function repeated({ ours, base, theirs }) {
  const known = forwardTests(base);
  const mine = forwardTests(ours);
  const test = [...forwardTests(theirs)].find((id) => mine.has(id) && !known.has(id));
  if (test) return test;
  const lines = new Set(ours.map((l) => l.trim()).filter((l) => l.length >= REPEAT_MIN));
  const line = theirs.map((l) => l.trim()).find((l) => lines.has(l) && !base.includes(l));
  return line ? `"${line.slice(0, 60)}"` : null;
}

/** A text this module could corrupt, and why, or null. Git writes its markers in a file's own line
 *  endings, so a carriage return can hide one. */
function unsafe(text) {
  if (text.includes("\r")) return "it has carriage returns";
  if (text.includes("\0")) return "it is not text";
  if (MARKER.test(text)) return "it already holds a conflict marker";
  if (text.split(/\s+/).includes(NEWLINE)) return "it holds a bare \\n";
  return null;
}

/** Why a hunk of a code file is not two additions to its one long prose line, or null. */
function codeIn({ ours, base, theirs }, proseMin) {
  if (base.length === 0) return "both sides add lines of code at one spot";
  if (!base.every((l) => l.length >= proseMin)) return "both sides changed the same line of code";
  if (ours.length !== base.length || theirs.length !== base.length)
    return "a side adds a line of code beside the prose";
  return null;
}

/**
 * Both sides kept, or why not. `proseOnly` is for a code file whose one conflict is a long prose
 * string (the audit's reviewer prompt): whole added lines are code there, so only sentences added to
 * a line at least `proseMin` long may be merged.
 *
 * Added lines go in as the PR's first, then `main`'s: this repo's running lists are newest-first and
 * an open PR's entry is the newer one.
 */
export function unionOf({ ours, base, theirs }, { proseOnly = false, proseMin = 400 } = {}) {
  const bad = [ours, base, theirs].map(unsafe).find(Boolean);
  if (bad) return { reason: bad };
  const out = [];
  let hunks = 0;
  for (const part of parseDiff3(mergeText(ours, base, theirs))) {
    if (part.clean) {
      out.push(...part.clean);
      continue;
    }
    hunks += 1;
    const { hunk } = part;
    const twice = repeated(hunk);
    if (twice) return { reason: `both sides add ${twice}` };
    const code = proseOnly ? codeIn(hunk, proseMin) : null;
    if (code) return { reason: code };
    if (hunk.base.length === 0) {
      out.push(...hunk.ours, ...hunk.theirs);
      continue;
    }
    const merged = unionSentences(hunk);
    if (!merged) return { reason: "both sides changed the same words" };
    out.push(...merged);
  }
  const text = out.join("\n");
  if (MARKER.test(text)) return { reason: "a conflict marker was left in it" };
  return hunks > 0 ? { text, hunks } : { reason: "no text conflict to resolve" };
}
