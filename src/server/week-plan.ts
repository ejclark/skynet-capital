/**
 * THE WEEK'S PLAN — what the owner's weekly planning page (/app/week) reads, and what its lock-in
 * writes (Eric, 2026-12-15: "an interactive application that walks me though next week's work
 * plan… a week of work you automatically work on with potentially no feedback from me for many
 * days at a time"). Plan: #8677. The proposal is `scripts/week-plan.mjs`'s committed JSON under
 * `docs/week-plans/`; this module serves it and turns his picks into label moves.
 *
 * THE MOVES ARE THE LANES' OWN SIGNALS, NEVER A NEW ONE. `rank.mjs` already reads `ready` (pullable)
 * and a hand-set `P0`–`P3` label ("a `P0`–`P3` label always wins: that is Eric's hand"; "deferring
 * work is a drag to P3"). So:
 *   first → `P1` (and `ready` when it lacks it), other hand priorities off
 *   week  → `ready` when it lacks it, a hand `P3` off
 *   later → `P3`, a hand `P1`/`P2` off
 * A card whose pick equals Claude's suggestion writes nothing, so a lock-in with no taps changes no
 * label and an unopened week runs exactly as the rank already would ("humans steer").
 *
 * WHAT IT WILL NOT DO: touch an issue the plan does not list (the request names numbers; the server
 * keeps only the plan's), or move `needs-eric` — a decision stays a link to its issue. Every write
 * goes through the feedback lane's token (`SKYNET_FEEDBACK_GITHUB_TOKEN`); who may call it is the
 * route's owner check, never this module's.
 *
 * THE RECORD: one comment on the record issue per week, carrying a hidden marker with the picks,
 * his note and his quiet-until date, so the page shows "locked in" on reload and a session reads
 * the week's intent from one place.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { hasPlanLabel } from "../../scripts/moneypenny/plan-claim.mjs";
import { fetchJson, type JsonResponse } from "../http/fetch-json.js";
import { CLAUDE_CODE_LINK } from "./feedback-attribution.js";
import { opensClaudeLane } from "./feedback-followup.js";
import { githubErrorMessage, githubHeaders } from "./github-api.js";
import { trustedAuthor } from "./work-status.js";

type DoFetch = typeof fetchJson;

export type WeekPick = "first" | "week" | "later";
export const WEEK_PICKS: readonly WeekPick[] = ["first", "week", "later"];

export interface WeekPlanItem {
  readonly number: number;
  readonly title: string;
  readonly kind: string;
  readonly cls: string;
  readonly ready: boolean;
  readonly readyDays: number | null;
  readonly why: string;
  readonly suggestion: WeekPick;
  readonly reason: string;
}

export interface WeekPlan {
  readonly week: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly generatedAt: string;
  readonly lastWeek: { readonly edition: string; readonly headline: string } | null;
  readonly calls: readonly {
    readonly number: number;
    readonly title: string;
    readonly days: number;
  }[];
  readonly callsTotal: number;
  readonly queue: { readonly total: number; readonly ready: number };
  readonly items: readonly WeekPlanItem[];
}

export interface WeekLock {
  readonly week: string;
  readonly picks: Readonly<Record<string, WeekPick>>;
  readonly note: string;
  readonly quietUntil: string | null;
}

export interface WeekRecord extends WeekLock {
  readonly lockedAt: string;
  readonly url: string;
}

export interface WeekMove {
  readonly number: number;
  readonly pick: WeekPick;
  readonly add: readonly string[];
  readonly remove: readonly string[];
  readonly ok: boolean;
  readonly error?: string;
  /** Why `ready` was left off this card, when it was. */
  readonly held?: string;
}

export type LockResult =
  | { readonly ok: true; readonly record: WeekRecord; readonly moves: readonly WeekMove[] }
  | { readonly ok: false; readonly error: string };

export interface WeekPlanService {
  /** The newest committed proposal, or undefined when none is on disk. */
  readonly readPlan: () => WeekPlan | undefined;
  /** The week's lock-in record, `null` when there is none, `undefined` when the read failed. */
  readonly readRecord?: (week: string) => Promise<WeekRecord | null | undefined>;
  /** Apply his picks and post the record. Absent when no GitHub token is set. */
  readonly lock?: (plan: WeekPlan, lock: WeekLock) => Promise<LockResult>;
}

/** The cards whose pick differs from Claude's: the only ones a lock-in writes. Plan order. */
export function pickedCards(
  plan: WeekPlan,
  picks: Readonly<Record<string, WeekPick>>,
): { item: WeekPlanItem; pick: WeekPick }[] {
  const out: { item: WeekPlanItem; pick: WeekPick }[] = [];
  for (const item of plan.items) {
    const pick = picks[String(item.number)];
    if (pick && pick !== item.suggestion) out.push({ item, pick });
  }
  return out;
}

/** The label moves one pick makes, from the issue's labels as they are now (never the plan's
 *  snapshot, which can be days old): only what is missing is added, only what is on is removed. */
export function movesFor(
  pick: WeekPick,
  labels: readonly string[],
): { add: string[]; remove: string[] } {
  const on = new Set(labels);
  const want =
    pick === "first"
      ? { add: ["P1", "ready"], remove: ["P2", "P3"] }
      : pick === "week"
        ? { add: ["ready"], remove: ["P3"] }
        : { add: ["P3"], remove: ["P0", "P1", "P2"] };
  return { add: want.add.filter((l) => !on.has(l)), remove: want.remove.filter((l) => on.has(l)) };
}

/** Moves for the issue as it reads now. `ready` is never written on a plan (an owner-login
 *  `ready` there starts a slice: plan-claim.mjs, #7286), nor added to a body that would open the
 *  `@claude` lane on the `labeled` event; either way the card says so instead. */
export function guardedMoves(
  pick: WeekPick,
  issue: { labels?: unknown; body?: unknown },
): { add: string[]; remove: string[]; held?: string } {
  const labels = labelNames(issue.labels);
  const moves = movesFor(pick, labels);
  if (!moves.add.includes("ready")) return moves;
  const held = hasPlanLabel({ labels: labels.map((name) => ({ name })) })
    ? "a plan: ready it on its issue"
    : opensClaudeLane(issue.body)
      ? "its body would wake the @claude lane"
      : undefined;
  if (!held) return moves;
  return { add: moves.add.filter((l) => l !== "ready"), remove: moves.remove, held };
}

function labelNames(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((l) => (typeof l === "string" ? l : (l as { name?: unknown })?.name))
    .filter((n): n is string => typeof n === "string");
}

const MARKER = "week-plan";
/** The hidden marker, its JSON kept inside the HTML comment: `--` is escaped so a note can't close it. */
export function recordMarker(lock: WeekLock): string {
  const json = JSON.stringify(lock)
    .replace(/-/g, "\\u002d")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/@/g, "\\u0040");
  return `<!-- ${MARKER}:${lock.week} ${json} -->`;
}

export function parseRecordMarker(body: string, week: string): WeekLock | null {
  const at = body.lastIndexOf(`<!-- ${MARKER}:${week} `);
  if (at < 0) return null;
  const start = at + `<!-- ${MARKER}:${week} `.length;
  const end = body.indexOf(" -->", start);
  if (end < 0) return null;
  try {
    const parsed = JSON.parse(body.slice(start, end)) as unknown;
    return isWeekLock(parsed, week) ? parsed : null;
  } catch {
    return null;
  }
}

/** A marker read back is data someone could have typed: it must have the lock's exact shape. */
function isWeekLock(v: unknown, week: string): v is WeekLock {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  if (o.week !== week || typeof o.note !== "string") return false;
  if (
    !(
      o.quietUntil === null ||
      (typeof o.quietUntil === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.quietUntil))
    )
  )
    return false;
  if (typeof o.picks !== "object" || o.picks === null || Array.isArray(o.picks)) return false;
  return Object.values(o.picks).every((p) => WEEK_PICKS.includes(p as WeekPick));
}

/** His note as shown in the comment: no HTML comment can open, and no @mention pings anyone. */
const quoteSafe = (line: string) => line.replace(/<!--/g, "&lt;!--").replace(/@/g, "@\u200b");

const PICK_WORDS: Record<WeekPick, string> = {
  first: "First",
  week: "This week",
  later: "Later",
};

/** The record comment: his note in a quote, the moves as a table, the marker last. */
export function recordBody(plan: WeekPlan, lock: WeekLock, moves: readonly WeekMove[]): string {
  const lines = [
    `**The week of ${plan.week} is locked in** from the weekly planning page (/app/week).`,
    "",
  ];
  if (lock.note.trim())
    lines.push(
      ...lock.note
        .trim()
        .split("\n")
        .map((l) => `> ${quoteSafe(l)}`),
      "",
    );
  if (lock.quietUntil)
    lines.push(`No asks for Eric until **${lock.quietUntil}** unless something breaks.`, "");
  if (moves.length) {
    lines.push("| Issue | Pick | Labels |", "|---|---|---|");
    for (const m of moves) {
      const labels = [...m.add.map((l) => `+${l}`), ...m.remove.map((l) => `−${l}`)].join(" ");
      const held = m.held ? ` (no ready: ${m.held})` : "";
      lines.push(
        `| #${m.number} | ${PICK_WORDS[m.pick]} | ${m.ok ? `${labels || "already set"}${held}` : `not applied: ${m.error}`} |`,
      );
    }
  } else
    lines.push("Every card kept Claude's suggestion, so no label moved: the rank runs the week.");
  lines.push(
    "",
    "---",
    `_Posted by the app when Eric locked in the week · ${CLAUDE_CODE_LINK}_`,
    "",
    recordMarker(lock),
  );
  return lines.join("\n");
}

/** The newest proposal in `dir` (files named by their week's date sort by name). */
export function readLatestPlan(dir: string): WeekPlan | undefined {
  if (!existsSync(dir)) return undefined;
  const [name] = readdirSync(dir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort()
    .reverse();
  if (!name) return undefined;
  try {
    return JSON.parse(readFileSync(join(dir, name), "utf8")) as WeekPlan;
  } catch {
    return undefined;
  }
}

interface GithubConfig {
  readonly token: string;
  readonly repo: string;
  /** The issue that holds one record comment per week. */
  readonly recordIssue: number;
}

const okStatus = (res: JsonResponse) => res.status >= 200 && res.status < 300;

async function applyMove(
  config: GithubConfig,
  doFetch: DoFetch,
  card: { number: number; pick: WeekPick },
): Promise<WeekMove> {
  const issueUrl = `https://api.github.com/repos/${config.repo}/issues/${card.number}`;
  const headers = githubHeaders(config.token);
  const failed = (error: string): WeekMove => ({ ...card, add: [], remove: [], ok: false, error });
  try {
    const read = await doFetch("GET", issueUrl, headers);
    if (!okStatus(read) || typeof read.body !== "object" || read.body === null)
      return failed("couldn't read the issue");
    const issue = read.body as { labels?: unknown; body?: unknown; state?: unknown };
    if (issue.state !== "open") return failed("the issue is closed");
    const moves = guardedMoves(card.pick, issue);
    const move = { ...card, ...moves };
    if (moves.add.length) {
      const res = await doFetch("POST", `${issueUrl}/labels`, headers, { labels: moves.add });
      if (!okStatus(res)) return { ...move, ok: false, error: githubErrorMessage(res) };
    }
    for (const label of moves.remove) {
      const res = await doFetch(
        "DELETE",
        `${issueUrl}/labels/${encodeURIComponent(label)}`,
        headers,
      );
      // 404: the label was already off, which is the state we wanted.
      if (!okStatus(res) && res.status !== 404)
        return { ...move, ok: false, error: githubErrorMessage(res) };
    }
    return { ...move, ok: true };
  } catch (error) {
    return failed(error instanceof Error ? error.message : "Couldn't reach GitHub.");
  }
}

interface CommentJson {
  readonly body?: string;
  readonly user?: { readonly login?: string };
  readonly author_association?: string;
  readonly created_at?: string;
  readonly html_url?: string;
}

/** The GitHub half: reads the record, applies the moves, posts the record. `doFetch` injectable. */
export function createWeekPlanGithub(
  config: GithubConfig,
  doFetch: DoFetch = fetchJson,
  nowIso: () => string = () => new Date().toISOString(),
): Required<Pick<WeekPlanService, "readRecord" | "lock">> {
  const issueUrl = `https://api.github.com/repos/${config.repo}/issues/${config.recordIssue}`;
  const readRecord = async (week: string): Promise<WeekRecord | null | undefined> => {
    // Comments touched since a week before this week's reset: one page holds a week's records.
    const since = new Date(Date.parse(`${week}T00:00:00Z`) - 7 * 86_400_000).toISOString();
    try {
      const res = await doFetch(
        "GET",
        `${issueUrl}/comments?per_page=100&since=${since}`,
        githubHeaders(config.token),
      );
      if (!(okStatus(res) && Array.isArray(res.body))) return undefined;
      for (const c of [...(res.body as CommentJson[])].reverse()) {
        // Only the app's own record: a trusted login and the lane footer. Anyone can comment on a
        // public issue, and a typed marker must never read as his lock-in.
        if (!(trustedAuthor(c) && (c.body ?? "").includes(CLAUDE_CODE_LINK))) continue;
        const lock = parseRecordMarker(c.body ?? "", week);
        if (lock) return { ...lock, lockedAt: c.created_at ?? "", url: c.html_url ?? "" };
      }
      return null;
    } catch {
      return undefined;
    }
  };
  const lock = async (plan: WeekPlan, input: WeekLock): Promise<LockResult> => {
    if (input.week !== plan.week)
      return { ok: false, error: "This page is for an older week. Reload it." };
    // One lock-in per week: a second would post a second record and re-apply moves. Changing the
    // week after it is locked happens on the issues themselves.
    const existing = await readRecord(plan.week);
    if (existing === undefined)
      return {
        ok: false,
        error: "Couldn't check whether this week is already locked in. Try again.",
      };
    if (existing) return { ok: false, error: "This week is already locked in." };
    const moves: WeekMove[] = [];
    for (const { item, pick } of pickedCards(plan, input.picks))
      moves.push(await applyMove(config, doFetch, { number: item.number, pick }));
    let res: JsonResponse;
    try {
      res = await doFetch("POST", `${issueUrl}/comments`, githubHeaders(config.token), {
        body: recordBody(plan, input, moves),
      });
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Couldn't reach GitHub.",
      };
    }
    if (res.status !== 201) return { ok: false, error: githubErrorMessage(res) };
    const posted = (res.body ?? {}) as CommentJson;
    return {
      ok: true,
      moves,
      record: { ...input, lockedAt: posted.created_at ?? nowIso(), url: posted.html_url ?? "" },
    };
  };
  return { readRecord, lock };
}

/** The record issue: #9512, unlabelled on purpose. Never a `plan` issue: an owner-login comment
 *  there that reads as "ready" starts the plan lane. */
export const DEFAULT_RECORD_ISSUE = 9512;

/** Boot wiring: the plan reader always (files ship in the image), GitHub only with the token. */
export function weekPlanWiring(
  env: Readonly<Record<string, string | undefined>>,
  root: string = process.cwd(),
): { readonly weekPlan: WeekPlanService } {
  const readPlan = () => readLatestPlan(join(root, "docs", "week-plans"));
  const token = env.SKYNET_FEEDBACK_GITHUB_TOKEN;
  if (!token) return { weekPlan: { readPlan } };
  const recordIssue = Number(env.SKYNET_WEEK_PLAN_ISSUE ?? DEFAULT_RECORD_ISSUE);
  const github = createWeekPlanGithub({
    token,
    repo: env.SKYNET_FEEDBACK_REPO ?? "ejclark/skynet-capital",
    recordIssue:
      Number.isInteger(recordIssue) && recordIssue > 0 ? recordIssue : DEFAULT_RECORD_ISSUE,
  });
  return { weekPlan: { readPlan, ...github } };
}
