#!/usr/bin/env node
// Digest title — the PR title and the body's first line for the daily digest, written from the
// digest file itself (#9713).
//
// WHY THIS EXISTS. The digest is the one PR Eric merges every day, often straight from a phone
// notification, and its title read `docs(digest): 2026-12-19`: the date and nothing else. What
// needed him, and how many asks there were, sat inside a 12 KB body. A notification can carry only
// the title, so the title has to carry the decision: how many asks need him, and the top headline.
//
// WHY A SCRIPT, NOT A SKILL LINE. The secretary skill's §2 records it: format rules written only
// as prose decay (the fridge rule held on 4 of 126 bodies) while machine-made ones hold. So the
// title is derived, never hand-written: the count is the numbered items under `## Needs you`
// (which are `digest-scan --needs-you`'s items, the one selector), the headline is the first
// bullet under `## Headlines`. Nothing here reads GitHub.
//
//   node scripts/digest-title.mjs [docs/digests/<date>.md]          # the PR title (≤ 72 chars)
//   node scripts/digest-title.mjs --lead [docs/digests/<date>.md]   # the PR body's first line
//   node scripts/digest-title.mjs --check "<title>" --body-file <f> <digest>  # exit 1 on a mismatch
//
// The check is what `scripts/ship.sh open` runs on a `docs(digest):` PR. A digest title written by
// hand fails there, before the push.
//
// With no path it reads the newest digest. The title stays a Conventional Commit (`docs(digest):`,
// the subject led by the date) and inside 72 characters, under commitlint's 100.
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { isMain } from "./is-main.mjs";

/** The acceptance line's limit (#9713): short enough to survive a phone notification whole. */
export const TITLE_MAX = 72;
// Below this many characters left for the headline, an ellipsised stub says less than nothing.
const MIN_HEADLINE = 12;

/** The lines under `## <heading>`, up to the next `## ` heading. Pure. */
function section(text, heading) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.trim() === `## ${heading}`);
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^## /.test(l));
  return end < 0 ? rest : rest.slice(0, end);
}

/** A markdown line as plain words: the bold lead if it has one, links and code marks dropped. */
function plain(line) {
  const bold = line.match(/\*\*(.+?)\*\*/);
  return (bold ? bold[1] : line)
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*_]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.:;,]+$/, "");
}

/** The numbered Needs-you items, as plain words. The template's empty `1.` is not an item. Pure. */
export function needsYouItems(text) {
  return section(text, "Needs you")
    .map((l) => l.match(/^\d+\.\s+(\S.*)$/))
    .filter(Boolean)
    .map((m) => plain(m[1]));
}

/** The top headline as plain words, or null. The week-so-far line is a metric, not a headline. */
export function topHeadline(text) {
  const line = section(text, "Headlines")
    .map((l) => l.match(/^- (\S.*)$/))
    .find((m) => m && !/^This week so far/.test(m[1]));
  return line ? plain(line[1]) || null : null;
}

/** "nothing needs you" · "1 ask needs you" · "N asks need you". Pure. */
export function asksPhrase(count) {
  if (count === 0) return "nothing needs you";
  return count === 1 ? "1 ask needs you" : `${count} asks need you`;
}

/** Cut at a word boundary to fit `room`, marking the cut with an ellipsis. Pure. */
function fit(s, room) {
  if (s.length <= room) return s;
  const cut = s.slice(0, room - 1);
  // A cut that already ends on a word keeps it; otherwise back up to the last whole word.
  const space = s[room - 1] === " " ? cut.length : cut.lastIndexOf(" ");
  const head = (space > 0 ? cut.slice(0, space) : cut).replace(/[\s,;:·—–-]+$/, "");
  return `${head}…`;
}

/**
 * The digest PR's title: `docs(digest): MM-DD, <asks>, <top headline>`, within TITLE_MAX. Pure.
 * `date` is the digest's YYYY-MM-DD (its file name).
 */
export function digestTitle(text, date) {
  const prefix = `docs(digest): ${date.slice(5)}, ${asksPhrase(needsYouItems(text).length)}`;
  const headline = topHeadline(text);
  const room = TITLE_MAX - prefix.length - 2;
  if (!headline || room < MIN_HEADLINE) return prefix;
  // The headline keeps its case: the subject opens on the date, so commitlint's case rule never
  // reaches it, and lowercasing would mangle names (Moneypenny, ECB).
  return `${prefix}, ${fit(headline, room)}`;
}

/** The PR body's first line: the Needs-you count again, with the first ask. Pure. */
export function digestLead(text) {
  const items = needsYouItems(text);
  if (items.length === 0) return "**Nothing needs you.**";
  const count = asksPhrase(items.length);
  return `**${count[0].toUpperCase()}${count.slice(1)}.** First: ${items[0]}.`;
}

/**
 * What a digest PR got wrong against its own digest: the title and the body's first non-empty line
 * must be exactly the generated ones. `[]` when both match. Pure. `scripts/ship.sh open` runs this
 * on any `docs(digest):` PR, so a hand-written title cannot ship (the gate half of #9713).
 */
export function checkDigestPr({ title, body, text, date }) {
  const problems = [];
  const want = digestTitle(text, date);
  if (title !== want) problems.push(`title is "${title}"; the digest's title is "${want}"`);
  const first = body.split("\n").find((l) => l.trim() !== "") ?? "";
  const lead = digestLead(text);
  if (first.trim() !== lead) {
    problems.push(`body's first line is "${first.trim()}"; it must be "${lead}"`);
  }
  return problems;
}

function newestDigest() {
  const dir = join(process.cwd(), "docs", "digests");
  const files = readdirSync(dir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f))
    .sort()
    .reverse();
  if (!files.length) throw new Error("digest-title: no digest in docs/digests/.");
  return join(dir, files[0]);
}

const flag = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? undefined : process.argv[i + 1];
};

function main() {
  const args = process.argv.slice(2);
  const valued = new Set([flag("check"), flag("body-file")].filter((v) => v !== undefined));
  const path = args.find((a) => !(a.startsWith("--") || valued.has(a))) ?? newestDigest();
  const date = basename(path, ".md");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`digest-title: ${path} is not a docs/digests/YYYY-MM-DD.md file.`);
  }
  const text = readFileSync(path, "utf8");
  if (flag("check") !== undefined) {
    const bodyFile = flag("body-file");
    if (!bodyFile) throw new Error("digest-title: --check needs --body-file <f>.");
    const problems = checkDigestPr({
      title: flag("check"),
      body: readFileSync(bodyFile, "utf8"),
      text,
      date,
    });
    for (const p of problems) console.error(`digest-title: ${p} (node scripts/digest-title.mjs)`);
    process.exitCode = problems.length ? 1 : 0;
    return;
  }
  console.log(process.argv.includes("--lead") ? digestLead(text) : digestTitle(text, date));
}

if (isMain(import.meta.url)) {
  try {
    main();
  } catch (err) {
    console.error(err?.message ?? err);
    process.exitCode = 1;
  }
}
