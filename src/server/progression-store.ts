import { COURSES, type CourseLevel } from "../domain/curriculum.js";
import { JsonFileStore } from "../storage/json-file-store.js";
import { emptyParticipantKeyedState } from "../storage/participant-state.js";

/**
 * The progression-preferences file on the mounted volume (`SKYNET_PROGRESSION_FILE`, prod
 * `/data/progression.json`) — the durable state behind the training-wheels toggle and the
 * one-time unlock celebrations.
 *
 * Deliberately SMALL: earned milestones are never stored here — they re-derive from the fill +
 * audit ledgers on every read (`progression-service.ts`), so this file holds only what cannot be
 * derived: each member's wheels preference, which celebrations they have seen, which comprehension
 * checks they have passed, and when their record began (`since` — earns that predate it are seeded
 * history, never fanfare).
 *
 * Plain JSON, deliberately NOT encrypted: no credentials, no personal data — the same argument
 * as `bot-controls-store.ts`, and the same `JsonFileStore` primitive underneath (atomic
 * tmp+rename writes, total reads that degrade a bad file to empty, loudly).
 */

export interface ProgressionRecord {
  /** Training wheels on = the desk restricts trade types to the unlocked ladder. */
  readonly trainingWheels: boolean;
  /** Milestone ids whose unlock celebration has been shown and claimed. */
  readonly acknowledged: readonly string[];
  /**
   * Milestone ids whose comprehension check has been PASSED (`domain/comprehension.ts`). Graded
   * server-side and written here — the browser posts answer indices, never a verdict. Absent from
   * an older file: reads as an empty list, so nobody's history breaks, they just meet the gate.
   */
  readonly comprehension: readonly string[];
  /**
   * Course levels whose graduation ceremony (#469 slice 4) has already fired on the ceremony
   * channel. NOT the ladder gate and NOT read by anything that decides what the ticket permits —
   * `unlockedLevels` re-derives that fresh from fills every time, same as everything else earned.
   * This is purely "have we told the world already", the same category of state `acknowledged`
   * already is, so a graduation ceremony fires exactly once even though `acknowledge` may be
   * called again later for other, unrelated milestone ids.
   */
  readonly graduated: readonly CourseLevel[];
  /** When this record was first written — earns dated before it never celebrate. */
  readonly since: string;
  readonly updatedAt: string;
}

export interface ProgressionState {
  readonly participants: Readonly<Record<string, ProgressionRecord>>;
}

/**
 * Every course level a graduation can bank, read off the curriculum itself — never a hand-kept
 * list. A hand-kept `100 | 200 | 300` check outlived the 400/500 courses (#1671), so the first
 * spreads or zero-DTE graduation made the whole file unreadable: every member re-seeded, and any
 * member with a fill came back with training wheels OFF (the 2026-12 ladder bypass).
 */
const COURSE_LEVELS: ReadonlySet<unknown> = new Set(COURSES.map((c) => c.level));

/** Total parse: the exact shape or nothing — a hand-edited file degrades to empty, loudly. */
function parseProgressionState(raw: unknown): ProgressionState | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const participants = (raw as { participants?: unknown }).participants;
  if (typeof participants !== "object" || participants === null) return undefined;
  const out: Record<string, ProgressionRecord> = {};
  for (const [id, value] of Object.entries(participants)) {
    if (typeof value !== "object" || value === null) return undefined;
    const r = value as Partial<ProgressionRecord>;
    const passed = r.comprehension ?? [];
    // Absent from an older file (written before #469 slice 4): reads as no ceremony fired yet,
    // same absence-means-absence convention `comprehension` already set.
    const graduated = r.graduated ?? [];
    if (
      typeof r.trainingWheels !== "boolean" ||
      !Array.isArray(r.acknowledged) ||
      !r.acknowledged.every((m) => typeof m === "string") ||
      !Array.isArray(passed) ||
      !passed.every((m) => typeof m === "string") ||
      !Array.isArray(graduated) ||
      !graduated.every((l) => COURSE_LEVELS.has(l)) ||
      typeof r.since !== "string" ||
      typeof r.updatedAt !== "string"
    ) {
      return undefined;
    }
    out[id] = {
      trainingWheels: r.trainingWheels,
      acknowledged: r.acknowledged,
      comprehension: passed,
      graduated,
      since: r.since,
      updatedAt: r.updatedAt,
    };
  }
  return { participants: out };
}

export class ProgressionStore {
  private readonly file: JsonFileStore<ProgressionState>;

  constructor(path: string, onReadError?: (message: string) => void) {
    this.file = new JsonFileStore({
      path,
      parse: parseProgressionState,
      empty: emptyParticipantKeyedState(),
      label: "progression",
      ...(onReadError ? { onReadError } : {}),
    });
  }

  load(): ProgressionState {
    return this.file.load();
  }

  get(participantId: string): ProgressionRecord | undefined {
    return this.load().participants[participantId];
  }

  /** Merge a per-participant patch (undefined fields untouched; new records get seed defaults). */
  set(participantId: string, patch: Partial<ProgressionRecord>, at = new Date()): ProgressionState {
    const state = this.load();
    const held = state.participants[participantId];
    const record: ProgressionRecord = {
      trainingWheels: true,
      acknowledged: [],
      comprehension: [],
      graduated: [],
      since: at.toISOString(),
      ...held,
      ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)),
      updatedAt: at.toISOString(),
    };
    const next: ProgressionState = {
      participants: { ...state.participants, [participantId]: record },
    };
    this.file.write(next);
    return next;
  }
}

/** Build the store from the environment (`SKYNET_PROGRESSION_FILE`, default `data/progression.json`). */
export function createProgressionStore(
  env: NodeJS.ProcessEnv,
  onReadError?: (message: string) => void,
): ProgressionStore {
  return new ProgressionStore(env.SKYNET_PROGRESSION_FILE ?? "data/progression.json", onReadError);
}
