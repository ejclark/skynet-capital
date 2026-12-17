import { JsonFileStore } from "../storage/json-file-store.js";
import { isRecord } from "../storage/parse-guards.js";
import { siblingPath } from "../storage/sibling-path.js";

/**
 * WHICH SHIPPED FIXES MONEYPENNY HAS ALREADY ANNOUNCED (#8078). "Try it" (#8005 slice 7) tells a
 * member, once, that the fix for something they filed has shipped. "Once" needs a record: the
 * client resends only the last ten lines of one thread (`app/src/live/moneypenny.ts`), and the
 * server trims again (`companion-chat.ts`'s `trimHistory`), so the transcript cannot answer "have
 * I said so" — her own announcement ages out within about five exchanges, and a new thread, a
 * cleared chat or a second device never had it. Without this she re-announced indefinitely.
 *
 * Keyed by the member's opaque id (the feedback log's own key), a list of the fixes she has
 * announced, newest last, the oldest dropped past `MAX_PER_MEMBER`. Each is `announcementKey`: the
 * filing AND which fix it was (#9041), the plan with its close time or the row with its fixed day,
 * so a plan reopened and closed built again is a new fix to tell. A bare issue number is the record
 * written before #9041, read as "told about that filing's fix"; the route pins it to the fix
 * current when it is next read (`record` drops the bare number then), so a deploy re-announces
 * nothing and a later re-close still does. Plain JSON
 * (a hash and some issue numbers — nothing personal), atomic tmp+rename writes, total reads; a
 * write reads the file whole first and refuses rather than rewrite a file it could only read in
 * part (`exit-plan-store.ts`'s rule). A refused or failed write costs one more announcement, never
 * the turn.
 */

/** One announced fix: `announcementKey`, or a bare issue number from before #9041. */
export type Announced = string | number;

type AnnouncedState = Readonly<Record<string, readonly Announced[]>>;

/** Far more filings than a member makes; past it the oldest record goes first. */
export const MAX_PER_MEMBER = 200;

/** A plan number and an ISO close time, or a row id and a day, fit well inside this. */
const MAX_KEY_LENGTH = 120;

const issueNumber = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;

/** The filing a key names: its leading issue number, before the space. */
function filingOf(key: string): number | undefined {
  const space = key.indexOf(" ");
  if (space < 1 || space === key.length - 1) return undefined;
  const n = Number(key.slice(0, space));
  return issueNumber(n) ? n : undefined;
}

/** Every filing she has told this member about any fix for, keyed or bare. */
export function filingsAnnounced(told: ReadonlySet<Announced>): ReadonlySet<number> {
  const filings = new Set<number>();
  for (const a of told) {
    const n = typeof a === "number" ? a : filingOf(a);
    if (n !== undefined) filings.add(n);
  }
  return filings;
}

const announced = (v: unknown): v is Announced =>
  issueNumber(v) ||
  (typeof v === "string" && v.length <= MAX_KEY_LENGTH && filingOf(v) !== undefined);

/** The record of one announced fix: the filing, then which fix it was (`ProblemFix.event`). */
export function announcementKey(issue: number, event: string): string {
  return `${issue} ${event}`;
}

function parseAnnouncedState(raw: unknown): AnnouncedState | undefined {
  if (!isRecord(raw)) return undefined;
  // No prototype: a member id is a key here, never a name `Object.prototype` already answers to.
  const state: Record<string, readonly Announced[]> = Object.create(null);
  for (const [member, entries] of Object.entries(raw)) {
    if (Array.isArray(entries)) state[member] = entries.filter(announced);
  }
  return state;
}

export class FixAnnouncementStore {
  private readonly file: JsonFileStore<AnnouncedState>;

  constructor(path: string, onReadError?: (message: string) => void) {
    this.file = new JsonFileStore({
      path,
      parse: parseAnnouncedState,
      empty: {},
      label: "fix-announcements",
      ...(onReadError ? { onReadError } : {}),
    });
  }

  /** The fixes she has already announced to this member: `announcementKey`s, and the bare issue
   *  numbers recorded before #9041. */
  announced(memberId: string): ReadonlySet<Announced> {
    const state = this.file.load();
    return new Set(Object.hasOwn(state, memberId) ? state[memberId] : []);
  }

  /** Record that she announced these fixes (`announcementKey`s). A bare issue number for the same
   *  filing goes, since the key now says which fix it was. False when the file could not be read
   *  whole, so the write was refused. */
  record(memberId: string, keys: readonly string[]): boolean {
    const state = this.file.loadIfReadable();
    if (!state) return false;
    const had = Object.hasOwn(state, memberId) ? (state[memberId] ?? []) : [];
    const fresh = [...new Set(keys)].filter((k) => announced(k) && !had.includes(k));
    if (fresh.length === 0) return true;
    const pinned = new Set(fresh.map(filingOf));
    const kept = had.filter((a) => typeof a === "string" || !pinned.has(a));
    this.file.write({ ...state, [memberId]: [...kept, ...fresh].slice(-MAX_PER_MEMBER) });
    return true;
  }
}

/** The file beside the subscriptions file (`SKYNET_SUBSCRIPTIONS_FILE`, pinned on the volume in
 *  `fly.toml`) — a sibling, so no new env var and no envelope-protected edit. */
export function createFixAnnouncementStore(
  env: NodeJS.ProcessEnv,
  onReadError?: (message: string) => void,
): FixAnnouncementStore {
  return new FixAnnouncementStore(
    siblingPath(
      env.SKYNET_SUBSCRIPTIONS_FILE ?? "data/playbook-subscriptions.json",
      "fix-announcements.json",
    ),
    onReadError,
  );
}
