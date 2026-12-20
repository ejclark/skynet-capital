// THE EVENT-RESEARCH DISPATCH LANE — opening one issue per never-assessed calendar event, plus the
// per-push dedupe that keeps back-to-back merges from double-researching one. Split out of
// moneypenny.mjs (formerly postmaster.mjs; 2026-08-26, the noExcessiveLinesPerFile split).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { campaignRelevance } from "../campaign-links.mjs";
import { routeAssignments } from "./assignments.mjs";
import { routeContinuation } from "./continuation.mjs";
import { routeDecisions } from "./decisions-run.mjs";
import { FOOTER, LABELS } from "./labels.mjs";
import { routePlanClose } from "./plan-close.mjs";
import { routeRelay } from "./relay.mjs";
import { dailyPassCap, researchPassNow } from "./research-window.mjs";
import { routeShipped } from "./shipped.mjs";
import { noticeLine, readWorkMode } from "./work-mode.mjs";

/* THE DISPATCH CEILING (#2946). The research lane spent a full weekly token quota in ~24 hours:
 * moneypenny-events.yml's matrix buys ONE Sonnet session per row this function returns, at
 * --max-turns 150, and nothing bounded the row COUNT. `max-parallel` bounds concurrency,
 * `--max-turns` bounds one session's depth, the dedupe below bounds repeats — none of them bound
 * how many events dispatch at once. On the day this landed, `event-scan --due` returned 108.
 *
 * WHY THE CAP LIVES HERE and not in event-scan's printDue, where it was first written: `--due` is
 * also the "is this event still outstanding?" oracle for the `--due` cross-check in
 * .github/prompts/event-research.md and step 1 of moneypenny-event-stall-repair.md, and its full
 * list feeds routeSweep's receipt issues. A cap upstream makes DEFERRED indistinguishable from
 * HANDLED, so the stall lane would close events that are merely waiting their turn. Capping after
 * the dedupe also avoids a deadlock: cap first, and six stuck `research/*` PRs on the top-priority
 * events would refill the top six every tick, all get filtered here, and the matrix would dispatch
 * ZERO while a hundred events waited.
 *
 * It still sits UPSTREAM of event-material-scan's deterministic screen, which only ever removes
 * rows (for free) — so a tick can dispatch fewer than the cap but never more, and the ceiling
 * survives the fail-open hole in moneypenny-events.yml's screen step, where a missing App token
 * skips that screen and "every due pulse dispatches a session". */
const DISPATCH_BUDGET_FILE = join(process.cwd(), "research-dispatch-budget.json");

const IMPACT_RANK = { critical: 0, high: 1, medium: 2, low: 3 };

/** Close-outs, then first coverage, then campaign relevance, then impact, proximity and id.
 *
 *  Close-outs (`event-passed-unscored`) outrank everything regardless of impact because they are
 *  the one class the cap could destroy rather than delay: assessment-cadence.json's
 *  `closeOutWithinDays: 6` ages a passed event out PERMANENTLY, so a low-impact close-out starved
 *  behind a hundred criticals loses its outcome record for good. Inside that group `daysUntil` is
 *  negative, so ascending order puts the most overdue — the closest to expiring — first.
 *
 *  First coverage (`never-assessed`) comes next, soonest first, because it is the OTHER class the
 *  cap can destroy: once its date passes with no ledger, event-scan re-lists it as a close-out,
 *  and a pre-event call cannot be registered after the tape has printed. A pulse only refreshes a
 *  stance that already exists; this row has none. The earlier note here claimed "nothing but
 *  close-outs expires" and accepted the starvation on that premise — #5979 disproved it:
 *  `intc-fq3-2026-results-2026-10-29` (medium, never-assessed) sat at rank 41 of 92 behind a cap of
 *  6 for three days, while the same critical/high pulses refilled the top slots on every tick.
 *  The class cannot flood the lane: each row leaves `--due` after one session writes its ledger.
 *
 *  Known limitation, still accepted: there is no aging term among PULSES, so while the due pool is
 *  deep the low-impact tail waits behind tiers that reassess every 1–3 days. Pulses only defer —
 *  the stance they refresh is already on file. */
const sortKey = (e) => {
  const impact = IMPACT_RANK[e.impact] ?? 99;
  const days = e.daysUntil ?? 0;
  // Close-outs sort by SLACK, not impact: they all expire at the same closeOutWithinDays horizon,
  // so the most overdue (most negative) has the least time left — earliest-deadline-first. Ranking
  // them by impact instead would let a critical with five days of slack evict a low with one.
  // Upcoming events have no expiry, so there impact leads and proximity breaks the tie.
  //
  // `forward-test-due` (#2884) deliberately stays in the SECOND group with everything else: the
  // row it wants scored has already settled, so waiting a tick costs nothing and it must never be
  // able to evict a close-out, which is the one class the cap destroys rather than delays. Its
  // `daysUntil` is negative (the event has passed), so inside its impact tier the longest-orphaned
  // row is served first — the same earliest-first instinct, for free.
  //
  // CAMPAIGN RELEVANCE (#6949 criterion 5): "order due assessments by campaign relevance before
  // impact × time-to-event, keeping the cadence floor." Among pulses it leads: an event a campaign's
  // cast names, then one only a campaign's force matches, then the rest, and impact then proximity
  // inside each. The two expiring classes keep their deadline order and take relevance only as a
  // tie-break after it, because ranking a campaign event ahead by slack would let it destroy another
  // event's record rather than delay it — that is the floor. Relevance reorders; it never adds or
  // drops a row, so what is due is still the cadence's call alone (event-scan.mjs).
  const relevance = campaignRelevance(e);
  if (e.reason === "event-passed-unscored") return [0, days, relevance, impact];
  // First coverage expires at the print itself, so it sorts by slack too: soonest first.
  if (e.reason === "never-assessed") return [1, days, relevance, impact];
  return [2, relevance, impact, days];
};

const compareDispatchPriority = (a, b) => {
  const [ka, kb] = [sortKey(a), sortKey(b)];
  for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
  return String(a.id).localeCompare(String(b.id));
};

/** Read the ceiling. A missing or malformed budget file is a LOUD FAILURE, never an uncapped run
 *  — a scheduled caller must not mistake "broken" for "no limit", which is exactly the shape of
 *  the fail-open bug this cap exists to survive. That inverts dead-scan.mjs's absent-budget-means-
 *  Infinity default on purpose: that file gates debt, this one gates spend. */
export function loadDispatchCap(file = DISPATCH_BUDGET_FILE) {
  if (!existsSync(file))
    throw new Error(
      `moneypenny: dispatch budget missing at ${file}. Refusing to dispatch an uncapped research ` +
        "batch — see issue #2946. Restore the file rather than removing the ceiling.",
    );
  const cap = JSON.parse(readFileSync(file, "utf8")).maxPerTick;
  if (!Number.isInteger(cap) || cap < 1)
    throw new Error(
      `moneypenny: ${file} maxPerTick must be a positive integer, got ${JSON.stringify(cap)}.`,
    );
  return cap;
}

/* THE DIAL ON TOP OF THE CEILING (#3960 slice 2). Two things now bound this one number, so one of
 * them has to win. research-dispatch-budget.json is a POLICY ceiling: edited in a reviewed PR,
 * durable across ticks. The work spigot is a STATE dial: one label on #4153, flipped with no PR,
 * re-read every tick (work-mode.mjs). The DIAL WINS, because the plan's criteria ask for exactly
 * what a `Math.min` of the two could never give — `conserve` must drop the lane to 2 with no PR,
 * and `surge` must raise it ABOVE the file's number (criterion 3).
 *
 * The budget file keeps a job rather than losing one: it DEFINES the `normal` position, and a spec
 * pins the two together (tests/scripts/moneypenny/work-mode.spec.ts: normal.researchPerTick ===
 * maxPerTick), so editing one without the other turns the build red instead of letting the two
 * disagree silently. It is also still LOADED on every tick, which is what keeps #2946's loud
 * failure alive: delete or corrupt it and the lane refuses to dispatch, dial or no dial.
 *
 * WHY THE READ LIVES IN dueForResearch'S DEFAULT PARAMETER rather than in the workflow step beside
 * the breaker's own check: `.github/workflows/**` is envelope-protected and never auto-merges, so
 * wiring it there would put this slice on Eric's platter for zero behavioral gain. The production
 * call site passes no `cap` (moneypenny-events.yml → "List due events"), so the default IS the
 * production path — and `cap` stays injectable, so every spec below is still pure and offline. */

/** Pure: the ceiling for the position the dial is on. `normal` reads the budget file, so today's
 *  behavior is byte-identical; every other position reads its own number. A mode object with no
 *  usable number is 0 rather than unlimited — fail-closed, the same instinct as the loaders above
 *  (unreachable from `resolveWorkMode`, which only ever returns numbers a validated config held). */
export function researchCapFor(mode, budgetCap = loadDispatchCap()) {
  if (mode?.position === "normal") return budgetCap;
  const n = mode?.caps?.researchPerTick;
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

/** Impure: read the daily pass and the dial (one `gh issue view`) and return this tick's ceiling,
 *  announcing the position and any override on stderr — stdout carries the matrix JSON the workflow
 *  hands to `fromJSON()`, so a line there would corrupt it. `readMode` and `readPass` are injectable
 *  for specs.
 *
 *  THE DAILY PASS RIDES HERE (#9709), the same way the dial does: the production call site passes no
 *  `cap`, so this default IS the production path, and every spec that hands `dueForResearch` a
 *  number stays pure. Outside the window, or once the day's pass ran, the ceiling is 0 and the dial
 *  is never read. Inside it, `normal` is held to DAILY_PASS_AT_NORMAL (research-window.mjs). */
export function researchCapNow(
  readMode = readWorkMode,
  budgetCap = loadDispatchCap(),
  readPass = researchPassNow,
) {
  if (!readPass().open) return 0;
  const mode = readMode();
  console.error(noticeLine(mode));
  if (mode.warning) console.error(`::warning::${mode.warning}`);
  const cap = dailyPassCap(mode, researchCapFor(mode, budgetCap));
  if (cap !== budgetCap)
    console.error(
      `::notice::work spigot — the dial reads ${mode.position}, so this pass's research ceiling ` +
        `is ${cap}, not research-dispatch-budget.json's ${budgetCap} (#3960; the daily pass ` +
        "at normal, #9709).",
    );
  return cap;
}

/** Something landed on main (or the `scan` command re-ran the sweep by hand — same path, never a
 *  second one that can drift). One issue per never-assessed event, deduped by exact open-issue
 *  title; plus the close-the-loop pass below, and the relay that keeps a sliced issue's remainder
 *  pullable after the issue itself closes (#3818 slice 4, relay.mjs), and the assignment lane that
 *  puts a decision in front of Eric where GitHub will actually push it to him (slice 5,
 *  assignments.mjs). Both of those fold in HERE, not as workflow steps, because this sweep already
 *  rides every push with the App token — a `.github/**` step would cost one of Eric's merges for no
 *  behavioural gain, the same reasoning `dueForResearch`'s default parameter records above. */
export function routeSweep(deps) {
  const { dueEvents = [], openIssueTitles = [] } = deps;
  const intents = [];
  const queued = new Set(openIssueTitles);
  for (const e of dueEvents.filter((x) => x.reason === "never-assessed")) {
    const title = `[event-research] ${e.id}`;
    if (queued.has(title)) continue;
    queued.add(title);
    intents.push({ kind: "open-issue", label: LABELS.event, title, body: eventIssueBody(e) });
  }
  // Continuation's STOP half goes before the assignment lane for the same reason the closes do:
  // both can ask Eric about the same plan, and a stop already assigns him with the run link, so
  // letting it land first means the generic `needs-eric` ask has nothing left to add (#3818
  // criterion 10). Its CONTINUE half is not here — a claim only works in a run
  // `claude-code-action` accepts, so `claimNext` asks `pickContinuation` instead.
  const sweep = [
    ...intents,
    ...routeReceipts(deps),
    ...routeShipped(deps),
    ...routePlanClose(deps),
    ...routeRelay(deps),
    ...routeContinuation(deps),
  ];
  // The assignment lane goes LAST and reads what the rest of this tick already decided to close.
  // Every lane here plans from the same pre-write snapshot, so an issue carrying `needs-eric` whose
  // PR merged would otherwise be asked about and closed in the same run — one interrupt spent on a
  // question that stopped existing seconds later, then an unassign next tick. The closes win:
  // `needs-eric` on a shipped issue is a stale label, not a live decision.
  const closing = new Set(
    sweep.filter((i) => i.kind?.startsWith("close-")).map((i) => i.issueNumber),
  );
  // The decisions page (#7939 slice 2) reads the same snapshot, so it leaves the closing issues off
  // too. It goes after the assignment lane: its answers clear asks a read-back there never touched.
  return [
    ...sweep,
    ...routeAssignments(deps).filter((i) => !closing.has(i.number)),
    ...routeDecisions({ ...deps, closing }),
  ];
}

/** `[event-research] <event-id>` — the receipt title this lane writes and reads back. */
export const RECEIPT_TITLE_RE = /^\[event-research\] (.+)$/;

/* HOW MANY RECEIPTS ONE TICK MAY CLOSE. A different axis from the dispatch ceiling next door:
 * that one bounds SPEND (Sonnet sessions), this one bounds WRITE RATE. The reconcile below found 199
 * open receipts on its first real run, 55 dormant and 144 already researched — closing them in one
 * push is ~199 mutating `gh` calls in a few seconds, which is what GitHub's secondary rate limits
 * exist to refuse. Draining 20 a tick clears that backlog over a normal day of pushes and then
 * costs nothing, because the steady state is a handful. Deliberately a constant and not a budget
 * file: this is a rate GitHub sets, not a policy Eric tunes. */
const RECONCILE_CAP = 20;

/**
 * THE OTHER HALF OF THE LOOP — closing a receipt whose work will never arrive.
 *
 * `routeSweep` opens one receipt issue per never-assessed event. Until now the ONLY thing that
 * could close one was `close-shipped`, which needs a merged PR linked to the issue. That leaves two
 * whole classes permanently open, and on 2026-09-18 both were: 199 open `[event-research]` issues,
 * 0 of them actually live.
 *
 * (1) DORMANT — 55 issues. #2971 bounded the calendar with a research horizon on 2026-09-15 at
 * 14:16Z; #2968's receipt for `ism-services-2027-05-05` (D-229) had been filed at 13:56Z, twenty
 * minutes earlier. From the next push on, the event was `beyond-horizon`, so `--due` stopped
 * listing it, so `moneypenny-events.yml`'s matrix never dispatched a leg, so no ledger was ever
 * written, so nothing could close it — a stall the stall audit correctly flagged and no lane could
 * resolve, because there was no failure to repair. The horizon is not the only door out of `--due`
 * (an event dropped from the calendar, or one that passed unresearched and aged out of
 * `closeOutWithinDays`, leave the same way) — they all land here.
 *
 * (2) RESEARCHED — 144 issues whose ledger is on `main` but whose PR carried no `Closes #` link, so
 * the reference oracle had nothing to read. THE LEDGER IS THE RIGHT ORACLE FOR THIS LABEL and
 * always was: `docs/research/events/<id>.md` existing IS the definition of done here, it is what
 * `gatherAuditDeps` already reads to decide a receipt is unclaimed, and unlike a PR link it cannot
 * be forgotten by a session. Reading it also costs nothing, where the reference sweep costs the
 * scarce GraphQL bucket.
 *
 * WHAT IT DELIBERATELY WILL NOT CLOSE: a receipt with no ledger whose event is still in `--due`.
 * That one is genuinely outstanding — including when it is merely DEFERRED behind the dispatch
 * ceiling, which is exactly why that cap lives in `dueForResearch` and not in `--due` (see this
 * file's header). The stall audit owns that case; this pass must never race it.
 *
 * Pure: the caller resolves `hasLedger` per receipt in `gatherDeps`, so every branch is
 * fixture-drivable with no disk.
 *
 * @param deps { openEventReceipts: [{ number, title, hasLedger }], dueEvents, reconcileCap? }
 */
export function routeReceipts(deps = {}) {
  const { openEventReceipts = [], dueEvents = [], reconcileCap = RECONCILE_CAP } = deps;
  const due = new Set(dueEvents.map((e) => e.id));
  const stale = [];
  for (const r of openEventReceipts) {
    const id = String(r.title ?? "").match(RECEIPT_TITLE_RE)?.[1];
    if (!id) continue;
    if (!r.hasLedger && due.has(id)) continue;
    stale.push({ ...r, id, why: r.hasLedger ? "researched" : "dormant" });
  }
  // Oldest first: a receipt that has been open longest is the one whose silence has cost the most,
  // and REST hands these back newest-first, which would drain in exactly the wrong order.
  stale.sort((a, b) => a.number - b.number);
  const batch = stale.slice(0, reconcileCap);
  if (stale.length > batch.length) {
    // stderr only — stdout is the matrix JSON, same rule as the dispatch ceiling's notice.
    console.error(
      `::notice::receipt reconcile — closing ${batch.length} of ${stale.length} terminal ` +
        `[event-research] receipt(s) this tick (cap ${reconcileCap}); the rest drain on later ` +
        "pushes, oldest first.",
    );
  }
  return batch.map((r) => ({
    kind: "close-receipt",
    issueNumber: r.number,
    title: r.title,
    why: r.why,
    closeReason: r.why === "researched" ? "completed" : "not planned",
    body: receiptCloseBody(r),
  }));
}

function receiptCloseBody(r) {
  const preamble =
    r.why === "researched"
      ? [
          `📄 **Researched** — \`docs/research/events/${r.id}.md\` is on \`main\`, so this receipt is done.`,
          "",
          "Closed against the LEDGER rather than a `Closes #` link: a research PR does not always",
          "carry one, and the reference oracle that used to be the only way out left 144 finished",
          "receipts open. The ledger cannot be forgotten by a session; the link can.",
        ]
      : [
          `🌙 **Dormant** — \`${r.id}\` is no longer in \`node scripts/event-scan.mjs --due\` and has no`,
          "ledger, so no lane will ever pick this receipt up. Usually that means the event is now",
          "beyond the research horizon (`assessment-cadence.json`, #2946/#2971) — it is still on the",
          "calendar and still tracked, it just stops buying sessions until it comes inside. It can",
          "also mean the event left the calendar, or passed unresearched and aged out of its",
          "close-out window.",
          "",
          `Nothing is lost: **a fresh receipt opens automatically** the next push after \`${r.id}\``,
          "is due again. Run `node scripts/event-scan.mjs | grep " +
            r.id +
            "` for its current verdict.",
        ];
  return [...preamble, "", FOOTER].join("\n");
}

/**
 * Which due events actually get researched this run. The reason the event lane can ride EVERY push
 * without double-working: the research session's branch name is mandated as `research/<event-id>`,
 * so an event whose research PR is still open (merged PRs leave the list) is filtered out here.
 * Concurrency serializes Moneypenny's runs, so each run sees the last one's open PRs — the pair is
 * the dedupe.
 *
 * Then the dispatch ceiling (#2946): rank what survived the dedupe and hand the matrix at most
 * `cap` of them. Deferral is not dropping — the remainder stays due and rides the next tick in the
 * same order — and the deferred count goes to stderr as a `::notice::` so it is never silent.
 * `cap` is injectable so specs can pin it; production reads the daily pass and the work spigot's
 * number for whatever position the dial is on (`researchCapNow`): 0 outside the daily window or once
 * the day's pass ran, else at most DAILY_PASS_AT_NORMAL at `normal` (#9709).
 *
 * A ZERO CEILING RETURNS AT ONCE, with no stuck-due warnings. Most ticks now land outside the window,
 * and the warnings would repeat on every one of them; the tick that dispatches the pass still says
 * them, once a day, which is when someone can act on them.
 */
export function dueForResearch(dueEvents = [], openPrHeads = [], cap = researchCapNow()) {
  if (cap === 0) return [];
  const inFlight = new Set(openPrHeads);
  const eligible = dueEvents
    .filter((e) => !inFlight.has(`research/${e.id}`))
    .sort(compareDispatchPriority);

  const dispatched = eligible.slice(0, cap);
  const deferred = eligible.length - dispatched.length;
  if (deferred > 0) {
    // stderr only: the workflow captures this function's result as JSON on stdout and feeds it to
    // fromJSON(), so a human-readable line there would corrupt the matrix.
    const next = eligible[dispatched.length];
    console.error(
      `::notice::dispatch ceiling — ${dispatched.length} of ${eligible.length} eligible event(s) ` +
        `dispatched this tick (cap ${cap}, the work spigot's number for the dial's position — ` +
        `work-mode.json / research-dispatch-budget.json); ${deferred} deferred to later ticks, ` +
        `close-outs, then first coverage, then campaign events, then highest impact then soonest. ` +
        `Next in line: ${next.id} (${next.impact}).`,
    );
  }
  for (const line of stuckDueWarnings(dueEvents, dispatched, inFlight, eligible, cap))
    console.error(line);
  return dispatched;
}

/* THE STUCK-DUE WARNING (#8782). `nvda-2026-11-18-print` (critical) read DUE every day from 11-11
 * to 11-23 and no leg ever ran: an open red PR on `research/nvda-2026-11-18-print` (#7241) made the
 * in-flight filter above drop it on every tick, the print's whole close-out window included, and the
 * only trace was the event's absence from a `due for research` notice. Deferral and the in-flight
 * hold are both right for a day; neither may be silent for three. `dueDays` is event-scan.mjs's
 * stuck-due clock (days DUE with no pulse landing, today included), so the count survives across
 * ticks with no state of its own. */
export const STUCK_DUE_DAYS = 3;
/** At most this many named lines a tick, longest-stuck first; the rest are counted in one line. */
const STUCK_DUE_LINES = 5;

/** Pure: one `::warning::` per event DUE for STUCK_DUE_DAYS or more that this tick did not dispatch,
 *  naming why. Rows with no `dueDays` (an older scan) are skipped, never guessed. */
export function stuckDueWarnings(
  dueEvents = [],
  dispatched = [],
  inFlight = new Set(),
  eligible = [],
  cap = 0,
) {
  const sent = new Set(dispatched.map((e) => e.id));
  const rank = new Map(eligible.map((e, i) => [e.id, i + 1]));
  const stuck = dueEvents
    .filter((e) => Number.isInteger(e.dueDays) && e.dueDays >= STUCK_DUE_DAYS && !sent.has(e.id))
    .sort((a, b) => b.dueDays - a.dueDays);
  const why = (e) =>
    inFlight.has(`research/${e.id}`)
      ? `an open PR on research/${e.id} holds it (the lane skips an event while its research PR is ` +
        "open; fix that PR's checks or close it, and research-pr-sweep.mjs closes it once main " +
        "carries its pulse)"
      : `deferred behind the dispatch ceiling (cap ${cap}, ranked ${rank.get(e.id)} of ${eligible.length})`;
  const lines = stuck
    .slice(0, STUCK_DUE_LINES)
    .map(
      (e) =>
        `::warning::stuck due (#8782) — ${e.id} (${e.impact}) has read DUE for ${e.dueDays} days ` +
        `(since ${e.dueSince}, now ${e.reason}) and no research leg went out this tick: ${why(e)}.`,
    );
  if (stuck.length > lines.length)
    lines.push(
      `::warning::stuck due (#8782) — ${stuck.length - lines.length} more event(s) DUE for ` +
        `${STUCK_DUE_DAYS}+ days and not dispatched this tick: ` +
        `${stuck
          .slice(lines.length)
          .map((e) => e.id)
          .join(", ")}.`,
    );
  return lines;
}

function eventIssueBody(e) {
  return [
    `📅 **Queued for initial research** — **${e.title}** (${e.date}, ${e.status}, impact: ${e.impact})`,
    "",
    "This issue is the receipt, not the trigger: `moneypenny-events.yml`'s research matrix runs the",
    "`never-assessed` mode of [`docs/process/EVENT-RESEARCH.md`](../blob/main/docs/process/EVENT-RESEARCH.md)",
    `under \`.github/prompts/event-research.md\` and writes \`${e.ledger}\` on \`research/${e.id}\`.`,
    "Moneypenny closes this once that ledger is on `main`, then takes the pulse checks from there.",
    "Nothing needed from anyone here.",
    "",
    FOOTER,
  ].join("\n");
}
