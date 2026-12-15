#!/usr/bin/env node
// THE WEEK'S PROPOSED PLAN — the data behind the owner's weekly planning page (/app/week).
//
// Eric, 2026-12-15: "Can we build an interactive application that walks me though next week's work
// plan… enables me to build a week of work you automatically work on with potentially no feedback
// from me for many days at a time; weekly cadence." The newsletter as an issue (#7024) drew 0
// replies in four editions; #8677 moved the week into the app. This script writes what the page
// walks him through. The page's lock-in writes labels the lanes already obey (src/server/week-plan.ts).
//
// ONE RANK, NEVER TWO: the cards are `rank.mjs`'s order (#4064), read through its own `liveRows`, and
// the needs-you list is taken from that same open-issue read, so the proposal costs no extra REST.
// Claude proposes; Eric steers. Each card carries Claude's suggested pick, and a card he never
// touches writes nothing at lock-in, so an unopened week runs exactly as the rank already would.
//
//   node scripts/week-plan.mjs                     # write docs/week-plans/<week>.json for the coming week
//   node scripts/week-plan.mjs --print             # print it instead
//   node scripts/week-plan.mjs --inputs <f>        # rebuild from saved inputs: no reads at all
//   node scripts/week-plan.mjs --save-inputs <f>   # also keep what it read
//
// A WEEK is one quota week: it starts at the weekly reset (`weeklyResetAnchor` in work-mode.json,
// Tuesday 05:00Z) and is named by that reset's date. Run before a reset, it plans the next one.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isMain } from "./is-main.mjs";
import { ensureGhToken, ghRestAll } from "./moneypenny/gh.mjs";
import { liveRows, rankOrder } from "./rank.mjs";

const DAY = 86_400_000;
const WEEK = 7 * DAY;
/** Cards he triages in one sitting: enough to steer the week, few enough to finish in minutes. */
export const READY_CARDS = 10;
export const UNREADY_CARDS = 6;
export const CALLS_SHOWN = 5;

/** The reset that starts the week being planned: the next reset at or after `nowMs`, from the anchor. */
export function weekStart(nowMs, anchorIso) {
  const anchor = Date.parse(anchorIso);
  if (!Number.isFinite(anchor)) throw new Error(`weeklyResetAnchor is not a time: ${anchorIso}`);
  const steps = Math.ceil((nowMs - anchor) / WEEK);
  return new Date(anchor + Math.max(0, steps) * WEEK);
}

/** The newsletter's opening bold sentence and its edition name, or null when there is none. */
export function newsletterHeadline(name, text) {
  const m = /\n\*\*([\s\S]+?)\*\*/.exec(text ?? "");
  if (!m) return null;
  return { edition: name.replace(/\.md$/, ""), headline: m[1].replace(/\s+/g, " ").trim() };
}

/** Claude's suggested pick for one card. A fix-first item goes first; a ready item runs this week;
 *  an item not yet ready is suggested for later, which writes nothing unless he taps it. */
export function suggestionOf(row) {
  if (!row.ready) return "later";
  return row.cls === "P0" ? "first" : "week";
}

const REASONS = {
  first: "Fix first: the rank pulls it before everything else.",
  week: "Ready now, so a lane can build it this week.",
  later: "Not ready yet. Tap First or This week to ready it.",
};

/**
 * The whole proposal, pure. `rows` is rank.mjs's ordered rows, `open` the open-issue list they came
 * from (for the needs-you calls), `newsletter` the latest edition's headline or null.
 */
export function buildWeekPlan({ rows, open, newsletter, nowMs, anchorIso, sha = null }) {
  const start = weekStart(nowMs, anchorIso);
  const ordered = rankOrder(rows);
  const ready = ordered.filter((r) => r.ready).slice(0, READY_CARDS);
  const unready = ordered.filter((r) => !(r.ready || r.splitFirst)).slice(0, UNREADY_CARDS);
  const items = [...ready, ...unready].map((r) => {
    const suggestion = suggestionOf(r);
    return {
      number: r.number,
      title: r.title,
      kind: r.kind,
      cls: r.cls,
      ready: r.ready,
      readyDays: r.readyHours === null ? null : Math.floor(r.readyHours / 24),
      why: r.why,
      suggestion,
      reason: REASONS[suggestion],
    };
  });
  const asks = open
    .filter((i) => !i.pull_request && (i.labels ?? []).some((l) => (l.name ?? l) === "needs-eric"))
    .map((i) => ({
      number: i.number,
      title: i.title,
      days: Math.floor((nowMs - Date.parse(i.created_at)) / DAY),
    }))
    .sort((a, b) => b.days - a.days);
  return {
    week: start.toISOString().slice(0, 10),
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + WEEK).toISOString(),
    generatedAt: new Date(nowMs).toISOString(),
    sha,
    lastWeek: newsletter,
    calls: asks.slice(0, CALLS_SHOWN),
    callsTotal: asks.length,
    queue: {
      total: ordered.length,
      ready: ordered.filter((r) => r.ready).length,
    },
    items,
  };
}

function flag(args, name) {
  const at = args.indexOf(name);
  return at < 0 ? undefined : args[at + 1];
}

function latestNewsletter(root) {
  const dir = join(root, "docs", "newsletters");
  if (!existsSync(dir)) return null;
  const [name] = readdirSync(dir)
    .filter((f) => /^\d{4}-W\d{2}\.md$/.test(f))
    .sort()
    .reverse();
  return name ? newsletterHeadline(name, readFileSync(join(dir, name), "utf8")) : null;
}

export function main(args, { root = process.cwd(), nowMs = Date.now() } = {}) {
  const anchorIso = JSON.parse(
    readFileSync(join(root, "work-mode.json"), "utf8"),
  ).weeklyResetAnchor;
  let inputs;
  const from = flag(args, "--inputs");
  if (from) inputs = JSON.parse(readFileSync(from, "utf8"));
  else {
    ensureGhToken();
    let open = [];
    const rows = liveRows({
      now: nowMs,
      listOpen: () => {
        open = ghRestAll("issues?state=open");
        return open;
      },
    });
    inputs = {
      rows,
      open: open.map(({ number, title, labels, created_at, pull_request }) => ({
        number,
        title,
        labels: (labels ?? []).map((l) => ({ name: l.name ?? l })),
        created_at,
        ...(pull_request ? { pull_request: true } : {}),
      })),
      nowMs,
    };
  }
  const save = flag(args, "--save-inputs");
  if (save) writeFileSync(save, `${JSON.stringify(inputs, null, 2)}\n`);
  const plan = buildWeekPlan({
    rows: inputs.rows,
    open: inputs.open,
    newsletter: latestNewsletter(root),
    nowMs: inputs.nowMs ?? nowMs,
    anchorIso,
  });
  const text = `${JSON.stringify(plan, null, 2)}\n`;
  if (args.includes("--print")) {
    process.stdout.write(text);
    return plan;
  }
  const dir = join(root, "docs", "week-plans");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${plan.week}.json`), text);
  console.log(
    `week-plan: docs/week-plans/${plan.week}.json · ${plan.items.length} cards · ${plan.callsTotal} calls`,
  );
  return plan;
}

if (isMain(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (err) {
    console.error(`week-plan: ${err.message}`);
    process.exit(1);
  }
}
