/**
 * The weekly planning page's data (/app/week, plan #8677): the read and the lock-in, and the pure
 * helpers the walk draws from. The server (`src/server/week-plan.ts`) owns the moves; the preview
 * here mirrors its rule so the last step can say exactly what the lock-in will change before he taps.
 */

export type WeekPick = "first" | "week" | "later";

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

export interface WeekRecord {
  readonly week: string;
  readonly picks: Readonly<Record<string, WeekPick>>;
  readonly note: string;
  readonly quietUntil: string | null;
  readonly lockedAt: string;
  readonly url: string;
}

export interface WeekPlanResponse {
  readonly plan: WeekPlan;
  readonly record: WeekRecord | null;
  readonly recordUnread: boolean;
  readonly canLock: boolean;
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

export const weekPlanKey = ["week-plan"] as const;

/** The read; a refusal keeps the server's own words so the page can say them. */
export async function fetchWeekPlan(): Promise<WeekPlanResponse> {
  const res = await fetch("/api/week-plan", { credentials: "same-origin" });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `GET /api/week-plan → ${res.status}`);
  }
  return (await res.json()) as WeekPlanResponse;
}

export async function lockWeek(input: {
  readonly week: string;
  readonly picks: Readonly<Record<string, WeekPick>>;
  readonly note: string;
  readonly quietUntil: string | null;
}): Promise<LockResult> {
  const res = await fetch("/api/week-plan", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const body = (await res.json().catch(() => ({}))) as Partial<LockResult> & { error?: string };
  if (body.ok === true) return body as LockResult;
  return { ok: false, error: body.error ?? `POST /api/week-plan → ${res.status}` };
}

/** Claude's suggestion on every card: the picks a lock-in with no taps would send. */
export function suggestedPicks(plan: WeekPlan): Record<string, WeekPick> {
  return Object.fromEntries(plan.items.map((i) => [String(i.number), i.suggestion]));
}

/** What one card's pick will change, mirroring the server's rule; null when it writes nothing. */
export function labelChange(item: WeekPlanItem, pick: WeekPick): string | null {
  if (pick === item.suggestion) return null;
  const ready = item.ready ? "" : " and ready it";
  if (pick === "first") return `P1${ready}`;
  if (pick === "week") return item.ready ? null : "ready it";
  return "P3, later";
}

export interface WeekTally {
  readonly first: number;
  readonly week: number;
  readonly later: number;
  /** Cards whose pick differs from Claude's and so will move a label. */
  readonly changed: readonly { readonly item: WeekPlanItem; readonly change: string }[];
}

export function tally(plan: WeekPlan, picks: Readonly<Record<string, WeekPick>>): WeekTally {
  const counts = { first: 0, week: 0, later: 0 };
  const changed: { item: WeekPlanItem; change: string }[] = [];
  for (const item of plan.items) {
    const pick = picks[String(item.number)] ?? item.suggestion;
    counts[pick] += 1;
    const change = labelChange(item, pick);
    if (change) changed.push({ item, change });
  }
  return { ...counts, changed };
}

const DAY_MS = 86_400_000;

/** "Dec 15" in UTC — the week is named by its reset, which is a UTC moment. */
export function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** The quiet-until choices: anytime, until Friday of the week, or until the next plan. */
export function quietChoices(
  plan: WeekPlan,
): readonly { readonly label: string; readonly date: string | null }[] {
  const start = Date.parse(plan.startsAt);
  const friday = new Date(start + 3 * DAY_MS).toISOString().slice(0, 10);
  const next = new Date(Date.parse(plan.endsAt)).toISOString().slice(0, 10);
  return [
    { label: "Anytime", date: null },
    { label: `Not before ${shortDay(`${friday}T12:00:00Z`)}`, date: friday },
    { label: "Not until next week's plan", date: next },
  ];
}
