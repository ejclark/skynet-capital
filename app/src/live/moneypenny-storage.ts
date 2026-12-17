import type { CoachMessage, FeedbackKind } from "./feedback";
import type { Flow } from "./moneypenny-script";
import { isThread, type MpThread } from "./moneypenny-threads";
import type { MpMessage } from "./moneypenny-types";

/**
 * THE THREAD'S PERSISTENCE — split from `moneypenny.ts` at the 300-line cap. One blob per MEMBER
 * (the opaque id `/api/onboarding` hands the rail), so a shared device never shows one member
 * another's conversation; binding to a member forgets every other member's blob on that device.
 * A parked draft is deliberately not part of this shape: it lives in memory only, so nothing a
 * member never said "submit" to can survive a reload or a sign-out.
 */

export const STORAGE_PREFIX = "sc.moneypenny.v1";
export const keyFor = (member: string) => `${STORAGE_PREFIX}.${member}`;

export interface Persisted {
  readonly messages: readonly MpMessage[];
  readonly introDone: boolean;
  readonly flow: Flow;
  /** The conversation `flow`'s beat waits in: a side thread's key, or undefined for the main one
   *  (#9525). Only that conversation answers it; a blob saved before this existed is the main's. */
  readonly flowIn?: string | undefined;
  readonly note: string;
  readonly coach: readonly CoachMessage[];
  readonly kind: FeedbackKind;
  /** The side threads this member started on a page's rows (#7167 criterion 11) — their names
   *  and places; their lines are in `messages`, tagged with the thread's key. */
  readonly threads: readonly MpThread[];
}

export const EMPTY: Persisted = {
  messages: [],
  threads: [],
  introDone: false,
  flow: "idle",
  flowIn: undefined,
  note: "",
  coach: [],
  kind: "idea",
};

export function load(member: string): Persisted {
  try {
    const raw = localStorage.getItem(keyFor(member));
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<Persisted>;
    return {
      ...EMPTY,
      ...parsed,
      messages: Array.isArray(parsed.messages) ? parsed.messages.map(settledFiling) : [],
      // A blob saved before threads existed has none.
      threads: Array.isArray(parsed.threads) ? parsed.threads.filter(isThread) : [],
    };
  } catch {
    return EMPTY;
  }
}

/** A card saved while its filing was on its way (#8992: the page closed, or a phone discarded the
 *  tab, before GitHub answered) loads as `sent`: no tap is in flight any more, and nothing on this
 *  device knows whether it landed, so the card neither claims a filing nor denies one. A card saved
 *  before the POST went out (#9163: closed during the coach's shaping pass) loads as `draft`, which
 *  reads "Not filed" with no parked draft behind it: nothing was posted, and that is true. */
function settledFiling(m: MpMessage): MpMessage {
  if (m.filing?.state === "sending") return { ...m, filing: { state: "sent" } };
  if (m.filing?.state === "preparing") return { ...m, filing: { state: "draft" } };
  return m;
}

export function persist(member: string, state: Persisted): void {
  try {
    localStorage.setItem(keyFor(member), JSON.stringify(state));
  } catch {
    // storage unavailable — the thread lives for this session only
  }
}

/** Another member's thread on this device is not this member's to see. */
export function forgetOthers(member: string): void {
  try {
    const keep = keyFor(member);
    const stale: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(`${STORAGE_PREFIX}.`) && k !== keep) stale.push(k);
    }
    for (const k of stale) localStorage.removeItem(k);
  } catch {
    // storage unavailable
  }
}
