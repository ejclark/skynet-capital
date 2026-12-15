import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactElement, useEffect, useRef, useState } from "react";
import {
  fetchWeekPlan,
  type LockResult,
  lockWeek,
  quietChoices,
  shortDay,
  suggestedPicks,
  tally,
  type WeekPick,
  type WeekPlan,
  type WeekPlanItem,
  type WeekPlanResponse,
  type WeekRecord,
  weekPlanKey,
} from "../live/week-plan";

/**
 * PLAN THE WEEK (/app/week, plan #8677; Eric, 2026-12-15: "an interactive application that walks me
 * though next week's work plan… easy and engaging; delightful ux"). One sitting a week, five steps,
 * one idea per screen at 390:
 *
 *   1. Last week — the newsletter's headline and the queue in three numbers.
 *   2. Your calls — the decisions only he can make, oldest first, each a link to its issue (a
 *      decision is never a button here: it stays on its issue).
 *   3. The queue — one card at a time, Claude's pick marked, three answers: ▲ First · ● This week ·
 *      ▽ Later. Shape and word carry the pick, never hue alone (docs/BRAND.md → Accessibility).
 *   4. Your week — a note on what the week is for, and how long Claude should go without asking.
 *   5. Lock it in — exactly what will change, then one tap. The server writes the labels the lanes
 *      already obey and one record comment; a card he left alone writes nothing.
 *
 * Humans steer, the system decides: every card starts on Claude's pick, so "Keep Claude's picks"
 * from any card is a complete answer. His draft survives a reload (localStorage, per week).
 */

const PICKS: readonly {
  readonly pick: WeekPick;
  readonly glyph: string;
  readonly label: string;
  readonly hint: string;
}[] = [
  { pick: "first", glyph: "▲", label: "First", hint: "pulled before the rest" },
  { pick: "week", glyph: "●", label: "This week", hint: "in the week's queue" },
  { pick: "later", glyph: "▽", label: "Later", hint: "after this week" },
];
const GLYPH: Record<WeekPick, string> = { first: "▲", week: "●", later: "▽" };
const WORD: Record<WeekPick, string> = { first: "First", week: "This week", later: "Later" };

const STEPS = ["Last week", "Your calls", "The queue", "Your week", "Lock it in"] as const;

interface Draft {
  readonly picks: Record<string, WeekPick>;
  readonly note: string;
  readonly quietUntil: string | null;
}

const draftKey = (week: string) => `week-plan-draft:${week}`;

function loadDraft(plan: WeekPlan): Draft {
  const fresh: Draft = { picks: suggestedPicks(plan), note: "", quietUntil: null };
  try {
    const raw = window.localStorage.getItem(draftKey(plan.week));
    if (!raw) return fresh;
    const saved = JSON.parse(raw) as Partial<Draft>;
    return { ...fresh, ...saved, picks: { ...fresh.picks, ...(saved.picks ?? {}) } };
  } catch {
    return fresh;
  }
}

function saveDraft(week: string, draft: Draft): void {
  try {
    window.localStorage.setItem(draftKey(week), JSON.stringify(draft));
  } catch {
    // A private window or blocked storage: the draft lives only in this tab, which is fine.
  }
}

function Progress({
  step,
  onJump,
}: {
  readonly step: number;
  readonly onJump: (n: number) => void;
}): ReactElement {
  return (
    <ol className="wk-progress" aria-label="Steps">
      {STEPS.map((name, n) => (
        <li key={name} className={n === step ? "is-now" : n < step ? "is-done" : ""}>
          <button
            type="button"
            onClick={() => onJump(n)}
            disabled={n > step}
            aria-current={n === step ? "step" : undefined}
          >
            <span className="wk-dot" aria-hidden="true">
              {n < step ? "✓" : n + 1}
            </span>
            <span className="wk-step-name">{name}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function LastWeek({
  plan,
  onNext,
}: {
  readonly plan: WeekPlan;
  readonly onNext: () => void;
}): ReactElement {
  return (
    <section className="wk-panel" aria-labelledby="wk-h-last">
      <p className="wk-eyebrow">
        Week of {shortDay(plan.startsAt)} → {shortDay(plan.endsAt)}
      </p>
      <h1 id="wk-h-last" className="wk-title">
        Let's plan the week.
      </h1>
      {plan.lastWeek ? (
        <blockquote className="wk-quote">
          <p>{plan.lastWeek.headline}</p>
          <footer>Newsletter {plan.lastWeek.edition}</footer>
        </blockquote>
      ) : (
        <p className="wk-muted">No newsletter yet for last week.</p>
      )}
      <dl className="wk-stats">
        <div>
          <dt>Ready to build</dt>
          <dd>{plan.queue.ready}</dd>
        </div>
        <div>
          <dt>In the queue</dt>
          <dd>{plan.queue.total}</dd>
        </div>
        <div>
          <dt>Your calls</dt>
          <dd>{plan.callsTotal}</dd>
        </div>
      </dl>
      <p className="wk-muted">
        About five minutes. Every card starts on Claude's pick, so you can stop at any point.
      </p>
      <button type="button" className="wk-go" onClick={onNext}>
        Start →
      </button>
    </section>
  );
}

function Calls({
  plan,
  onNext,
}: {
  readonly plan: WeekPlan;
  readonly onNext: () => void;
}): ReactElement {
  return (
    <section className="wk-panel" aria-labelledby="wk-h-calls">
      <h2 id="wk-h-calls" className="wk-title">
        {plan.callsTotal === 0
          ? "Nothing waits on you."
          : `${plan.callsTotal} decisions only you can make`}
      </h2>
      {plan.callsTotal > 0 && (
        <>
          <p className="wk-muted">
            The longest-waiting {plan.calls.length}. Each answer goes on its issue, and the work
            behind it moves when you do.
          </p>
          <ul className="wk-calls">
            {plan.calls.map((c) => (
              <li key={c.number}>
                <a
                  href={`https://github.com/ejclark/skynet-capital/issues/${c.number}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span className="wk-call-title">{c.title}</span>
                  <span className="wk-call-meta">
                    #{c.number} · waiting {c.days} {c.days === 1 ? "day" : "days"} ↗
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      <button type="button" className="wk-go" onClick={onNext}>
        On to the queue →
      </button>
    </section>
  );
}

function QueueCard({
  item,
  pick,
  onPick,
}: {
  readonly item: WeekPlanItem;
  readonly pick: WeekPick;
  readonly onPick: (p: WeekPick) => void;
}): ReactElement {
  return (
    <article className="wk-card">
      <p className="wk-card-meta">
        <span className="wk-tag">{item.kind}</span>
        <span>{item.ready ? `Ready ${item.readyDays ?? 0}d` : "Not ready yet"}</span>
        <a
          href={`https://github.com/ejclark/skynet-capital/issues/${item.number}`}
          target="_blank"
          rel="noreferrer"
        >
          #{item.number} ↗
        </a>
      </p>
      <h3 className="wk-card-title">{item.title}</h3>
      <p className="wk-card-why">
        <span className="wk-claude">
          Claude: {GLYPH[item.suggestion]} {WORD[item.suggestion]}
        </span>{" "}
        {item.reason}
      </p>
      <fieldset className="wk-picks">
        <legend className="wk-sr">When should #{item.number} be built?</legend>
        {PICKS.map((p) => (
          <button
            key={p.pick}
            type="button"
            aria-pressed={pick === p.pick}
            className={`wk-pick${pick === p.pick ? " is-on" : ""}${item.suggestion === p.pick ? " is-suggested" : ""}`}
            onClick={() => onPick(p.pick)}
          >
            <span className="wk-pick-glyph" aria-hidden="true">
              {p.glyph}
            </span>
            <span className="wk-pick-label">{p.label}</span>
            <span className="wk-pick-hint">{p.hint}</span>
          </button>
        ))}
      </fieldset>
    </article>
  );
}

function Queue({
  plan,
  picks,
  onPick,
  onNext,
  onCard,
}: {
  readonly plan: WeekPlan;
  readonly picks: Readonly<Record<string, WeekPick>>;
  readonly onPick: (n: number, p: WeekPick) => void;
  readonly onNext: () => void;
  readonly onCard: (n: number) => void;
}): ReactElement {
  const [at, setAt] = useState(0);
  useEffect(() => onCard(at), [at, onCard]);
  const item = plan.items[at];
  const t = tally(plan, picks);
  if (!item) {
    return (
      <section className="wk-panel">
        <h2 className="wk-title">The queue is empty this week.</h2>
        <button type="button" className="wk-go" onClick={onNext}>
          Next →
        </button>
      </section>
    );
  }
  const advance = (p: WeekPick) => {
    onPick(item.number, p);
    if (at + 1 < plan.items.length) setAt(at + 1);
    else onNext();
  };
  return (
    <section className="wk-panel" aria-labelledby="wk-h-queue">
      <h2 id="wk-h-queue" className="wk-title">
        What gets built this week?
      </h2>
      <p className="wk-count" aria-live="polite">
        Card {at + 1} of {plan.items.length} · ▲ {t.first} · ● {t.week} · ▽ {t.later}
      </p>
      <div className="wk-meter" aria-hidden="true">
        <span style={{ width: `${(at / plan.items.length) * 100}%` }} />
      </div>
      <QueueCard
        key={item.number}
        item={item}
        pick={picks[String(item.number)] ?? item.suggestion}
        onPick={advance}
      />
      <div className="wk-row">
        <button
          type="button"
          className="wk-link"
          onClick={() => setAt(Math.max(0, at - 1))}
          disabled={at === 0}
        >
          ← Back
        </button>
        <button type="button" className="wk-link" onClick={onNext}>
          Keep Claude's picks for the rest →
        </button>
      </div>
    </section>
  );
}

function YourWeek({
  plan,
  draft,
  onChange,
  onNext,
}: {
  readonly plan: WeekPlan;
  readonly draft: Draft;
  readonly onChange: (d: Partial<Draft>) => void;
  readonly onNext: () => void;
}): ReactElement {
  return (
    <section className="wk-panel" aria-labelledby="wk-h-week">
      <h2 id="wk-h-week" className="wk-title">
        What is this week for?
      </h2>
      <label className="wk-field">
        <span>In a sentence or two. Claude reads this before building.</span>
        <textarea
          rows={4}
          maxLength={2000}
          value={draft.note}
          placeholder="e.g. Finish the live chat's filing fixes, then polish the trade form on phone."
          onChange={(e) => onChange({ note: e.target.value })}
        />
      </label>
      <fieldset className="wk-quiet">
        <legend>How long can Claude go without asking you?</legend>
        {quietChoices(plan).map((q) => (
          <label key={q.label} className={draft.quietUntil === q.date ? "is-on" : ""}>
            <input
              type="radio"
              name="wk-quiet"
              checked={draft.quietUntil === q.date}
              onChange={() => onChange({ quietUntil: q.date })}
            />
            {q.label}
          </label>
        ))}
      </fieldset>
      <button type="button" className="wk-go" onClick={onNext}>
        Review →
      </button>
    </section>
  );
}

function LockIn({
  plan,
  draft,
  canLock,
  onLocked,
}: {
  readonly plan: WeekPlan;
  readonly draft: Draft;
  readonly canLock: boolean;
  readonly onLocked: (r: LockResult) => void;
}): ReactElement {
  const t = tally(plan, draft.picks);
  const mutation = useMutation({
    mutationFn: () => lockWeek({ week: plan.week, ...draft }),
    onSuccess: onLocked,
  });
  const failed = mutation.data && !mutation.data.ok ? mutation.data.error : mutation.error?.message;
  return (
    <section className="wk-panel" aria-labelledby="wk-h-lock">
      <h2 id="wk-h-lock" className="wk-title">
        Your week, at a glance
      </h2>
      <dl className="wk-stats wk-stats--picks">
        <div>
          <dt>▲ First</dt>
          <dd>{t.first}</dd>
        </div>
        <div>
          <dt>● This week</dt>
          <dd>{t.week}</dd>
        </div>
        <div>
          <dt>▽ Later</dt>
          <dd>{t.later}</dd>
        </div>
      </dl>
      {t.changed.length === 0 ? (
        <p className="wk-muted">
          You kept every pick Claude made, so no label moves. The lanes run the queue as ranked.
        </p>
      ) : (
        <>
          <p className="wk-muted">
            {t.changed.length} {t.changed.length === 1 ? "change" : "changes"} from Claude's picks:
          </p>
          <ul className="wk-changes">
            {t.changed.map(({ item, change }) => (
              <li key={item.number}>
                <span className="wk-change-glyph" aria-hidden="true">
                  {GLYPH[draft.picks[String(item.number)] ?? item.suggestion]}
                </span>
                <span>
                  #{item.number} {item.title}
                  <em> → {change}</em>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {draft.note.trim() && (
        <blockquote className="wk-quote wk-quote--note">{draft.note.trim()}</blockquote>
      )}
      <p className="wk-muted">
        {draft.quietUntil
          ? `No asks until ${shortDay(`${draft.quietUntil}T12:00:00Z`)} unless something breaks.`
          : "Claude may ask anytime."}
      </p>
      {canLock ? (
        <button
          type="button"
          className="wk-go wk-go--lock"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
        >
          {mutation.isPending ? "Locking in…" : "Lock in the week"}
        </button>
      ) : (
        <p className="wk-warn">⚠ Locking in is off on this server: it has no GitHub token.</p>
      )}
      {failed && (
        <p className="wk-warn" role="alert">
          ⚠ {failed}
        </p>
      )}
    </section>
  );
}

function Locked({
  plan,
  record,
  onReplan,
}: {
  readonly plan: WeekPlan;
  readonly record: WeekRecord;
  readonly onReplan: () => void;
}): ReactElement {
  const t = tally(plan, { ...suggestedPicks(plan), ...record.picks });
  return (
    <section className="wk-panel wk-panel--done" aria-labelledby="wk-h-done">
      <p className="wk-seal" aria-hidden="true">
        ✓
      </p>
      <h2 id="wk-h-done" className="wk-title">
        The week is locked in.
      </h2>
      <p className="wk-lede">Claude runs it from here. Next plan: {shortDay(plan.endsAt)}.</p>
      <dl className="wk-stats wk-stats--picks">
        <div>
          <dt>▲ First</dt>
          <dd>{t.first}</dd>
        </div>
        <div>
          <dt>● This week</dt>
          <dd>{t.week}</dd>
        </div>
        <div>
          <dt>▽ Later</dt>
          <dd>{t.later}</dd>
        </div>
      </dl>
      {record.note.trim() && (
        <blockquote className="wk-quote wk-quote--note">{record.note.trim()}</blockquote>
      )}
      <div className="wk-row">
        {record.url && (
          <a className="wk-link" href={record.url} target="_blank" rel="noreferrer">
            The record on GitHub ↗
          </a>
        )}
        <button type="button" className="wk-link" onClick={onReplan}>
          Change the plan
        </button>
      </div>
    </section>
  );
}

function Walk({ data }: { readonly data: WeekPlanResponse }): ReactElement {
  const { plan } = data;
  const client = useQueryClient();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(() => loadDraft(plan));
  const [replanning, setReplanning] = useState(false);
  useEffect(() => saveDraft(plan.week, draft), [plan.week, draft]);
  const top = useRef<HTMLDivElement>(null);
  // Each step and each card opens at its own top, so the next answer is never below the fold.
  const [card, setCard] = useState(0);
  useEffect(() => {
    if (step + card > 0) top.current?.scrollIntoView({ block: "start" });
  }, [step, card]);
  const change = (d: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...d }));
  const record = data.record;
  if (record && !replanning)
    return <Locked plan={plan} record={record} onReplan={() => setReplanning(true)} />;
  const next = () => setStep((s) => Math.min(STEPS.length - 1, s + 1));
  return (
    <>
      <div ref={top} className="wk-top">
        <Progress step={step} onJump={setStep} />
      </div>
      {step === 0 && <LastWeek plan={plan} onNext={next} />}
      {step === 1 && <Calls plan={plan} onNext={next} />}
      {step === 2 && (
        <Queue
          plan={plan}
          picks={draft.picks}
          onPick={(n, p) => change({ picks: { ...draft.picks, [String(n)]: p } })}
          onCard={setCard}
          onNext={next}
        />
      )}
      {step === 3 && <YourWeek plan={plan} draft={draft} onChange={change} onNext={next} />}
      {step === 4 && (
        <LockIn
          plan={plan}
          draft={draft}
          canLock={data.canLock}
          onLocked={(r) => {
            if (!r.ok) return;
            client.setQueryData(weekPlanKey, { ...data, record: r.record });
            setReplanning(false);
          }}
        />
      )}
    </>
  );
}

/** The page body: the read, its honest failure states, then the walk. */
export function WeekPlanSection(): ReactElement {
  const query = useQuery({ queryKey: weekPlanKey, queryFn: fetchWeekPlan, staleTime: 60_000 });
  return (
    <div className="wk">
      {query.isPending && <p className="wk-muted">Reading this week's plan…</p>}
      {query.isError && <p className="wk-warn">⚠ {query.error.message}</p>}
      {query.data && <Walk data={query.data} />}
    </div>
  );
}
