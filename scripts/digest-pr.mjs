#!/usr/bin/env node
// Open the day's digest PR, or leave the one already open.
//
//   node scripts/digest-pr.mjs <branch> <docs/digests/YYYY-MM-DD.md>
//
// print-dates.yml's `digest` job runs `scripts/digest-write.mjs`, pushes `docs/digest-<date>`, and
// calls this. Same shape as edition-pr.mjs, with two differences: the title and the body's first line
// come from scripts/digest-title.mjs, the one place a digest PR's words are made (#9713), and an open
// digest PR on ANY branch stops it, so this never lands beside one the secretary routine opened after
// the writer looked.
//
// A digest touches docs/digests/ alone, so pipeline.yml arms its squash auto-merge like any docs PR.
// Exits 1 when it cannot open the PR, so the run is red and the digest does not sit on a branch.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { digestLead, digestTitle } from "./digest-title.mjs";
import { isMain } from "./is-main.mjs";
import { reexecWithProxy } from "./proxy-reexec.mjs";

const TITLE = /^docs\(digest\):/;

/** Pure. The open PR that already carries a digest (this branch's, or anyone's), or undefined. */
export const openDigest = (openPrs, branch) =>
  openPrs.find((pr) => pr?.head?.ref === branch || TITLE.test(pr?.title ?? ""));

/** Pure. The PR title and body for one digest. */
export function digestPr(text, date) {
  const body = [
    digestLead(text),
    "",
    "## Summary",
    "",
    `- The digest for ${date}, written by code from the repo's own scans. No Claude session ran.`,
    "- Its cautions are rules, not judgments: a line that says `unread` is a failed read, not a zero.",
    "- Docs only, so it merges itself on green. `/secretary` still writes one by hand when asked.",
  ].join("\n");
  return { title: digestTitle(text, date), body };
}

async function main() {
  reexecWithProxy();
  const [branch, file] = process.argv.slice(2);
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!(branch && file && token && repo)) {
    console.error("usage: GH_TOKEN=… GITHUB_REPOSITORY=… digest-pr.mjs <branch> <digest-file>");
    process.exit(1);
  }
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "skynet-capital-digest",
  };
  const pulls = `https://api.github.com/repos/${repo}/pulls`;
  const list = await fetch(`${pulls}?state=open&base=main&per_page=100`, { headers });
  if (!list.ok) throw new Error(`list open PRs failed (HTTP ${list.status})`);
  const open = openDigest(await list.json(), branch);
  if (open) {
    console.log(`digest-pr: #${open.number} already carries a digest; nothing opened.`);
    return;
  }
  const { title, body } = digestPr(readFileSync(file, "utf8"), basename(file, ".md"));
  const res = await fetch(pulls, {
    method: "POST",
    headers,
    body: JSON.stringify({ title, head: branch, base: "main", body }),
  });
  const json = await res.json();
  if (!res.ok)
    throw new Error(`PR open failed (HTTP ${res.status}): ${JSON.stringify(json).slice(0, 300)}`);
  console.log(`digest-pr: opened ${json.html_url}`);
}

if (isMain(import.meta.url))
  main().catch((err) => {
    console.error(`digest-pr: ${err.message}`);
    process.exit(1);
  });
