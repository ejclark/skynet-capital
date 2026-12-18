import type { DatabaseSync } from "node:sqlite";
import { etDateOf } from "../options/position-guidance-rules.js";
import type { GuidanceSuggestion } from "./guidance-suggestion.js";

/**
 * What a bot's position guidance would have sold (#3798 step 1, #4322), kept beside its decisions
 * so slice 3 can score each suggestion at expiry. A side table, never `ALTER TABLE` — the house
 * precedent `decision-db-observations.ts` set: CREATE IF NOT EXISTS reaches a database that
 * already exists.
 *
 * One row per persona, contract and ET session. The FIRST sighting's body is kept — the premium the
 * bot would have taken when it first said so is the one a scorer must hold it to; a later pass that
 * says the same contract the same day only moves `last_at` and counts `seen` — only for a newer
 * pass, so a replayed record (a migration re-run, a retried batch) counts nothing twice. A new
 * session is a new row: the suggestion was made again, on new prices. Suggestions are only made in
 * session (`guidance-suggester.ts`), so the ET date is the trading day.
 *
 * Local to the store that recorded them, like the dark playbooks' observations: they do not ride
 * the replication wire yet. Never throws on the write path — a suggestion is a recording, and
 * losing one must not cost the decision it rode in on.
 */
const SUGGESTION_TABLES_SQL = `
  CREATE TABLE IF NOT EXISTS guidance_suggestions (
    persona_id TEXT NOT NULL,
    occ TEXT NOT NULL,
    session TEXT NOT NULL,
    symbol TEXT NOT NULL,
    lever TEXT NOT NULL,
    expiration TEXT NOT NULL,
    first_at INTEGER NOT NULL,
    last_at INTEGER NOT NULL,
    seen INTEGER NOT NULL,
    body_json TEXT NOT NULL,
    PRIMARY KEY (persona_id, occ, session)
  );
  CREATE INDEX IF NOT EXISTS guidance_suggestions_expiry ON guidance_suggestions(persona_id, expiration);`;

/** One stored suggestion: what was said, when first and last, and how many passes said it. */
export interface StoredSuggestion {
  readonly personaId: string;
  /** The ET session it was said on, `YYYY-MM-DD`. */
  readonly session: string;
  readonly firstAt: number;
  readonly lastAt: number;
  readonly seen: number;
  readonly suggestion: GuidanceSuggestion;
}

export interface SuggestionTables {
  /** Upserts each suggestion on (persona, contract, session). Never throws. */
  write(personaId: string, at: number, suggestions: readonly GuidanceSuggestion[]): void;
  /** One persona's suggestions, oldest session first; `fromSession` (`YYYY-MM-DD`) bounds it. */
  list(personaId: string, opts?: { readonly fromSession?: string }): StoredSuggestion[];
}

interface Row {
  persona_id: string;
  session: string;
  first_at: number;
  last_at: number;
  seen: number;
  body_json: string;
}

export function openSuggestionTables(db: DatabaseSync): SuggestionTables {
  db.exec(SUGGESTION_TABLES_SQL);
  const upsert = db.prepare(
    `INSERT INTO guidance_suggestions
       (persona_id, occ, session, symbol, lever, expiration, first_at, last_at, seen, body_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
     ON CONFLICT (persona_id, occ, session)
       DO UPDATE SET seen = seen + (excluded.last_at > last_at),
                     last_at = MAX(last_at, excluded.last_at)`,
  );
  const selectFor = db.prepare(
    "SELECT persona_id, session, first_at, last_at, seen, body_json FROM guidance_suggestions WHERE persona_id = ? AND session >= ? ORDER BY session ASC, first_at ASC, occ ASC",
  );

  return {
    write(personaId, at, suggestions) {
      for (const s of suggestions) {
        try {
          upsert.run(
            personaId,
            s.contract.occ,
            etDateOf(s.asOf),
            s.symbol,
            s.lever,
            s.contract.expiration,
            at,
            at,
            JSON.stringify(s),
          );
        } catch {
          // A recording must never cost the decision it rode in on; the next pass says it again.
        }
      }
    },
    list(personaId, opts = {}) {
      const rows = selectFor.all(personaId, opts.fromSession ?? "") as unknown as Row[];
      return rows.flatMap((r) => {
        try {
          return [
            {
              personaId: r.persona_id,
              session: r.session,
              firstAt: r.first_at,
              lastAt: r.last_at,
              seen: r.seen,
              suggestion: JSON.parse(r.body_json) as GuidanceSuggestion,
            },
          ];
        } catch {
          return [];
        }
      });
    },
  };
}
