import type { CompanionDraft } from "./companion";
import {
  type CoachMessage,
  coachTurn,
  type FeedbackKind,
  fetchFeedbackIndex,
  submitFeedbackRequest,
} from "./feedback";
import {
  FB_QUESTION,
  FEEDBACK_OFF,
  type Flow,
  filedLine,
  inferKind,
  OPS_LINE,
  type Routed,
  scriptedDraft,
} from "./moneypenny-script";

/**
 * THE FILING LANE — the one place the rail ever files, split from `moneypenny.ts` so the store
 * stays a store. Two ways in, one door out (`/api/feedback`, the same authorities, throttle and
 * log the retired form used):
 *
 *   - `sendDraft` — Moneypenny drafted the filing herself from the whole thread (the companion's
 *     `draft_feedback` hand-off), the rail showed it, and the member said "submit".
 *   - `scripted` — the no-companion path: keyword routing, the coach's questions (or the one
 *     scripted question without a coach), then the member's own words file.
 *
 * THE COACH STILL SHAPES EVERY ISSUE (Eric, 2026-09-03: the first rail-filed issue "copied the
 * literal response from the user… we've lost the AI transcription"). A draft — hers or the
 * member's raw words — goes through `/feedback/coach` once, told to finish, so what lands on
 * GitHub is the house capsule with its spec block, not a transcript. If the coach is off or
 * fails, the draft files as is rather than not at all.
 *
 * After a filing, the desk's own word lands as a system line: filed and triaged, never a shipped
 * claim. The ladder gate is no longer tied to filing at all — it lifts on her first reply
 * (`moneypenny.ts`'s `MESSAGE_OPS_LINE`, Eric's 2026-09-03 ruling), independent of this lane.
 */

export interface FilingPatch {
  readonly flow?: Flow;
  readonly note?: string;
  readonly coach?: readonly CoachMessage[];
  readonly kind?: FeedbackKind;
}

export interface FilingContext {
  readonly kind: () => FeedbackKind;
  readonly coach: () => readonly CoachMessage[];
  readonly note: () => string;
  readonly save: (patch: FilingPatch) => void;
  readonly say: (lines: readonly string[]) => Promise<void>;
  readonly system: (line: string) => void;
  /** Bumps the store's `filedSeq` so the rail refreshes the gate-bearing queries, and hands over
   *  the issue it became, so the draft's card can say "Filed as #N" (#8673) — called the moment
   *  GitHub answers, before her line about it (#8992). */
  readonly filed: (number: number, url?: string) => void;
  /** Called the moment the POST to GitHub goes out, after every index read and shaping pass, so a
   *  draft's card is saved as on its way only once something actually left (#9163). */
  readonly posting: () => void;
  /** The beat before the desk's own word — `timing.opsMs` in the store. */
  readonly beat: () => Promise<void>;
}

interface Filing {
  readonly title: string;
  readonly details: string;
  readonly area?: string;
  readonly spec?: unknown;
  /** The known problem a chat draft matched (#8005 slice 7) — row and plan only; the server
   *  rebuilds the words from the ledger. */
  readonly match?: { readonly row?: string; readonly plan?: number };
}

/** The member's word that files a parked draft — and the ones that drop it. Whole-message matches
 *  only: a sentence that happens to contain "submit" is a message, not consent. One word files, the
 *  same one the button and her lines use (#7935, Eric: "supporting both 'send' and 'submit'
 *  recreates the inconsistency… remove 'send' as a shorthand"), so "send", "yes" or "ok" no longer do. */
export const SUBMIT = /^submit[.!]?$/i;
export const NEVER_MIND =
  /^(never ?mind|cancel|drop it|forget it|no|nope|don'?t( file it)?|scrap it)[.!]?$/i;

/** A 401 (expired or revoked token) or 403 (no write permission) fails identically on retry, so
 *  say what's wrong and where it's fixed (the owner's Settings → GitHub access) instead. */
export function filingFailedLine(error: string): string {
  return /\b40[13]\b/.test(error)
    ? `Moneypenny · i can't file right now — my GitHub access has expired or lost permission. your draft is saved: an owner renews it in Settings → GitHub access, then say "submit".`
    : `Moneypenny · i couldn't file that just now (${error}) — say "submit" again in a moment and i'll retry.`;
}

export function createFilingLane(ctx: FilingContext) {
  /** File through the one door that files, then report the desk's state. */
  const file = async (draft: Filing): Promise<void> => {
    const index = await fetchFeedbackIndex().catch(() => undefined);
    if (index && !index.enabled) {
      ctx.save({ flow: "idle", note: "", coach: [] });
      await ctx.say([FEEDBACK_OFF]);
      return;
    }
    ctx.posting();
    const answer = await submitFeedbackRequest({ kind: ctx.kind(), ...draft }).catch((err) => ({
      ok: false as const,
      error: err instanceof Error ? err.message : String(err),
    }));
    if (!answer.ok) {
      // The scripted flow resets so the next message is a message again; a parked draft stays
      // parked in the store, so "submit" retries it.
      ctx.save({ flow: "idle", note: "", coach: [] });
      await ctx.say([filingFailedLine(answer.error)]);
      return;
    }
    ctx.save({ flow: "idle", note: "", coach: [] });
    // Filed before she says so, never after her beats (#8992): the card's "Filed as #N" is saved
    // first, so a page closed on her "filed as issue #N" line never reloads it under "Not filed".
    ctx.filed(answer.number, answer.url);
    await ctx.say([filedLine(answer.number, draft.title, answer.url)]);
    await ctx.beat();
    ctx.system(OPS_LINE);
  };

  /** One coach round: a question to relay, a draft to file, or the scripted fallback. */
  const coachRound = async (
    messages: readonly CoachMessage[],
    fallback: () => Promise<void>,
  ): Promise<void> => {
    const reply = await coachTurn({ kind: ctx.kind(), messages }).catch(() => undefined);
    if (!reply?.ok) return fallback();
    if (reply.done) {
      await file({
        title: reply.title,
        details: reply.details,
        ...(reply.area ? { area: reply.area } : {}),
        spec: reply.spec,
      });
      return;
    }
    ctx.save({ flow: "fb2", coach: [...messages, { role: "assistant", content: reply.question }] });
    await ctx.say([`Moneypenny · ${reply.question}`]);
  };

  /** One coach pass over a draft, told to finish: the capsule and spec block the build lane
   *  reads. Falls back to the draft itself when the coach is off, asks instead of drafting, or
   *  fails — a filing is never lost to the shaping step. */
  const shape = async (draft: Filing, coachEnabled: boolean): Promise<Filing> => {
    if (!coachEnabled) return draft;
    const reply = await coachTurn({
      kind: ctx.kind(),
      messages: [
        {
          role: "user",
          content: `${draft.details}\n\nSuggested title: ${draft.title}\n\nPlease finish the draft with what you have.`,
        },
      ],
    }).catch(() => undefined);
    // A cut brief (#6205 — #6007 filed one, mid-word) is a failed shaping: the draft the member
    // already saw and said "submit" to is whole, so it files instead of half a capsule.
    if (!(reply?.ok && reply.done) || reply.cut) return draft;
    // No `spec`: a build spec earns the `curated` label downstream (feedback-issue.ts), which the
    // build lane treats as license to build unattended — and this pass never interviewed anyone
    // (red-team A5). The capsule and area ride; the interview-backed spec stays the coach path's.
    return {
      title: reply.title || draft.title,
      details: reply.details || draft.details,
      ...(reply.area ? { area: reply.area } : {}),
      // The coach rewrites the words, never what the ask is evidence on.
      ...(draft.match ? { match: draft.match } : {}),
    };
  };

  /** The member said submit: the draft they saw, shaped by the coach on the way out. */
  const sendDraft = async (draft: CompanionDraft): Promise<void> => {
    const match = draft.match ? { row: draft.match.row, plan: draft.match.plan } : undefined;
    const raw: Filing = { title: draft.title, details: draft.details, ...(match ? { match } : {}) };
    const index = await fetchFeedbackIndex().catch(() => undefined);
    await file(await shape(raw, index?.coachEnabled === true));
  };

  /** The no-companion path, from a routed note. */
  const scripted = async (routed: Routed): Promise<void> => {
    if (routed.kind === "say") {
      ctx.save({ flow: routed.flow });
      await ctx.say(routed.lines);
      return;
    }
    if (routed.kind === "chat") {
      ctx.save({ flow: "idle" });
      await ctx.say(routed.fallback);
      return;
    }
    if (routed.kind === "ask") {
      ctx.save({ flow: "fb2", note: routed.note, kind: inferKind(routed.note), coach: [] });
      const index = await fetchFeedbackIndex().catch(() => undefined);
      if (index?.coachEnabled) {
        await coachRound([{ role: "user", content: routed.note }], () => ctx.say([FB_QUESTION]));
      } else {
        await ctx.say([FB_QUESTION]);
      }
      return;
    }
    // routed.kind === "file" — the answer to the one question
    const coach = ctx.coach();
    const own = async () => {
      const index = await fetchFeedbackIndex().catch(() => undefined);
      await file(
        await shape(scriptedDraft(ctx.note(), routed.answer), index?.coachEnabled === true),
      );
    };
    if (coach.length) await coachRound([...coach, { role: "user", content: routed.answer }], own);
    else await own();
  };

  return { file, sendDraft, scripted };
}
