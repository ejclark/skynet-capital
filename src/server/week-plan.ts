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
import { fetchJson, type JsonResponse } from "../http/fetch-json.js";
import { githubErrorMessage, githubHeaders } from "./github-api.js";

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

/** The label moves one pick makes on one card, or null when it writes nothing. */
export function movesFor(
  item: WeekPlanItem,
  pick: WeekPick,
): { add: string[]; remove: string[] } | null {
  if (pick === item.suggestion) return null;
  const readyIfNeeded = item.ready ? [] : ["ready"];
  if (pick === "first") return { add: ["P1", ...readyIfNeeded], remove: ["P2", "P3"] };
  if (pick === "week") return { add: readyIfNeeded, remove: item.cls === "P3" ? ["P3"] : [] };
  return { add: ["P3"], remove: ["P1", "P2"] };
}

/** Every move the lock-in would make, in the plan's order; only cards the plan lists. */
export function planMoves(
  plan: WeekPlan,
  picks: Readonly<Record<string, WeekPick>>,
): { number: number; pick: WeekPick; add: string[]; remove: string[] }[] {
  const out: { number: number; pick: WeekPick; add: string[]; remove: string[] }[] = [];
  for (const item of plan.items) {
    const pick = picks[String(item.number)];
    if (!pick) continue;
    const moves = movesFor(item, pick);
    if (moves && (moves.add.length || moves.remove.length))
      out.push({ number: item.number, pick, ...moves });
  }
  return out;
}

const MARKER = "week-plan";
/** The hidden marker, its JSON kept inside the HTML comment: `--` is escaped so a note can't close it. */
export function recordMarker(lock: WeekLock): string {
  const json = JSON.stringify(lock).replace(/--/g, "-\\u002d").replace(/>/g, "\\u003e");
  return `<!-- ${MARKER}:${lock.week} ${json} -->`;
}

export function parseRecordMarker(body: string, week: string): WeekLock | null {
  const at = body.indexOf(`<!-- ${MARKER}:${week} `);
  if (at < 0) return null;
  const start = at + `<!-- ${MARKER}:${week} `.length;
  const end = body.indexOf(" -->", start);
  if (end < 0) return null;
  try {
    const parsed = JSON.parse(body.slice(start, end)) as WeekLock;
    return parsed.week === week ? parsed : null;
  } catch {
    return null;
  }
}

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
        .map((l) => `> ${l}`),
      "",
    );
  if (lock.quietUntil)
    lines.push(`No asks for Eric until **${lock.quietUntil}** unless something breaks.`, "");
  if (moves.length) {
    lines.push("| Issue | Pick | Labels |", "|---|---|---|");
    for (const m of moves) {
      const labels = [...m.add.map((l) => `+${l}`), ...m.remove.map((l) => `−${l}`)].join(" ");
      lines.push(
        `| #${m.number} | ${PICK_WORDS[m.pick]} | ${m.ok ? labels : `not applied: ${m.error}`} |`,
      );
    }
  } else
    lines.push("Every card kept Claude's suggestion, so no label moved: the rank runs the week.");
  lines.push(
    "",
    "---",
    "_Posted by the app when Eric locked in the week._",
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
  move: { number: number; pick: WeekPick; add: string[]; remove: string[] },
): Promise<WeekMove> {
  const url = `https://api.github.com/repos/${config.repo}/issues/${move.number}/labels`;
  const headers = githubHeaders(config.token);
  try {
    if (move.add.length) {
      const res = await doFetch("POST", url, headers, { labels: move.add });
      if (!okStatus(res)) return { ...move, ok: false, error: githubErrorMessage(res) };
    }
    for (const label of move.remove) {
      const res = await doFetch("DELETE", `${url}/${encodeURIComponent(label)}`, headers);
      // 404: the label was not on it, which is the state we wanted.
      if (!okStatus(res) && res.status !== 404)
        return { ...move, ok: false, error: githubErrorMessage(res) };
    }
    return { ...move, ok: true };
  } catch (error) {
    return {
      ...move,
      ok: false,
      error: error instanceof Error ? error.message : "Couldn't reach GitHub.",
    };
  }
}

interface CommentJson {
  readonly body?: string;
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
    try {
      const res = await doFetch(
        "GET",
        `${issueUrl}/comments?per_page=100`,
        githubHeaders(config.token),
      );
      if (!(okStatus(res) && Array.isArray(res.body))) return undefined;
      for (const c of [...(res.body as CommentJson[])].reverse()) {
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
    const moves: WeekMove[] = [];
    for (const move of planMoves(plan, input.picks))
      moves.push(await applyMove(config, doFetch, move));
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

/** The record issue: #8677, the plan this page belongs to, until a setting names another. */
export const DEFAULT_RECORD_ISSUE = 8677;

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
