# Learning loops — the anatomy of a bounded experiment

Eric, 2026-09-18, naming the shape of the eval pilot after the fact: *"There will be more learning
loops over time. I suspect each learning loop will be custom catered. This is an emerging data
structure, in which case must have a defined anatomy."* This doc is that anatomy — not a process to
follow once, a **type** every future instance conforms to, the same way [`ISSUES.md`](../ISSUES.md)
defines the anatomy of an issue rather than describing one issue.

## The shape

Five moves, repeating: **thin slice → pressure test → find the weakness → capture the lesson /
enhance the process → back-test.** A loop is "done" for now when the back-test closes clean; it
reopens the next time the domain needs re-validating, at whatever cadence that domain calls for.

## The anatomy — fourteen fields

The first nine are **custom-catered per instance** — they are the actual subject matter, different
every time. The next four are **fixed mechanism** — every instance reuses the same artifacts for
capture and scheduling, which is what makes this a *loop* (compounding across instances) rather than
an ad hoc one-off process reinvented each time. The fourteenth (2026-10-18) is both: the iteration
budget is custom, and the per-iteration record is fixed, so effort compares across loops.

| # | Field | What it answers | Custom or fixed |
|---|---|---|---|
| 1 | **Name** | A short slug identifying this instance — the `Loop` cell in the list below. | Custom |
| 2 | **Aim** | The real question, stated as a number that moves: what is measured, in which direction, by when. "Does X work?" is a domain, not an aim. | Custom |
| 3 | **Baseline** | That number measured *now*, before the first run — without it no result can say "better". | Custom |
| 4 | **Prediction** | What you expect the thin slice to show, written before it runs. A result that surprises you is the lesson; one you never predicted can't. | Custom |
| 5 | **Thin slice** | The smallest real trial that can surface a real weakness — never the full batch first. | Custom |
| 6 | **Pressure test** | The specific, named dimensions being measured, stated *before* running — a loop that decides what counts as a pass after seeing the result isn't testing anything. | Custom |
| 7 | **Ground truth / oracle** | What a result is compared against, how that oracle was obtained, and how it was itself checked before being trusted. | Custom |
| 8 | **Cycle gate** | The explicit condition that must hold before scaling from thin slice to the full run. | Custom |
| 9 | **Kill rule** | The dated observation that ends or pivots the loop — `closed` is not the only way out, and a loop with no way to die runs on as ceremony. | Custom |
| 10 | **Owning issue** | The GitHub plan issue tracking the loop's state across cycles — one loop, one issue, reused every cycle. Its state block holds the current status. | Fixed |
| 11 | **Next check** | A date the next result will be visible, kept in the list below, where the push-tick check (`scripts/loop-check.mjs`) posts it once it arrives. | Fixed (location), custom (date) |
| 12 | **Weakness capture** | A caught flaw is banked in `docs/LESSONS.md` via `/retro` — root cause, detection signal, prevention. Never only a chat message. | Fixed |
| 13 | **Process artifact** | The refined, reusable procedure lives in one versioned file (`docs/grind/*.instructions.md`, or the nearest equivalent for a non-grind domain) that the next cycle edits in place, never a fresh ad hoc prompt re-deriving what's already known. | Fixed |
| 14 | **Iterations** | The budget (how many cycles of the five moves, as Eric dials it — "commanding x number of iterations is a normalized way to instruct the degree of effort", 2026-10-18) and, per iteration, a row in `loop-iterations/<loop>.jsonl`, written in the PR that did the work with `npm run loop:ledger -- --add`: its cost (tokens or dollars) and how far it moved the aim's number. The owning issue's Log keeps one dated line. A loop's first row states how far an iteration must move the number to be worth running. Stop early, and say so, when two iterations in a row move it less, which is what `npm run loop:ledger` reads as `stopped`; never spend the rest of a budget because it is there. A loop that wants more resources than its budget (more build slots, more tokens, a bigger machine) asks by **pitch**, never by editing a cap ([`docs/ISSUES.md`](../ISSUES.md) → *Pitch issues*, #8201). | Custom (budget), fixed (the record) |

**Why 11–13 are fixed, not a choice per loop:** a check with no date is never made; a lesson with
nowhere durable to live gets re-learned; a procedure re-typed from memory each cycle drifts and
wastes tokens re-deriving what a prior cycle already worked out — exactly the inefficiency Eric
named as the reason to codify in the first place. Every future domain reuses these same mechanisms;
only what goes *in* them differs.

**State** is not a field of the template — it lives on the owning issue and in the list's `State`
column: `planned` · `piloting` · `running` · `blocked-on-fix` · `scaling`, or ended as `closed` · `killed` ·
`pivoted` (the pivot is a new row) · `replaced`.

**The double-loop question, asked at every close or kill:** *was the aim, the cycle gate or the
oracle itself wrong?* Single-loop learning fixes the run; this asks whether the run was pointed at
the right thing (Argyris). Answer it in the owning issue's log line, one sentence.

## Worked example — the first instance

The research model-tier eval (#3264 slice 1, 2026-09-18) is the loop this anatomy was extracted
from, not designed in the abstract first. Field by field:

| Field | This instance |
|---|---|
| Name | `haiku-eval-replay` |
| Aim | Can Haiku/Sonnet do Layer 1 (data collection) research without quality loss vs. Opus? — written before this template asked for a number; today it would read "same stance on ≥ N of 30 events" |
| Baseline | *(not recorded — the gap this field now closes)* |
| Prediction | *(not recorded)* |
| Thin slice | 4 replays (2 events × 2 models), not the full 30-event sample |
| Pressure test | Stated in advance, from #2946's S5 spec: same stance reached · no invented position where Opus stood aside · a dated, checkable falsifier present |
| Ground truth / oracle | Each event's original first-commit content in `docs/research/events/*.md` — the Opus-era verdict before any pulse or close-out touched it |
| Cycle gate | Full 30-event batch blocked until the hindsight-leak methodology flaw (found by the pilot itself) is fixed — date-cutoff search or prospective testing |
| Kill rule | *(not recorded)* — in effect it fired on 2026-09-18: the blind replay could not be made leak-free, so the loop pivoted to prospective-only testing (#3300) |
| Owning issue | #3264 |
| Weakness capture | `docs/LESSONS.md` — "A blind-replay eval design leaked hindsight through the search tool, not the corpus file it guarded against" |
| Process artifact | `docs/grind/haiku-eval-replay.instructions.md` |
| Next check | none — ended; no prospective results exist yet to check |
| State | `pivoted` (#3300, 2026-09-18) — was `blocked-on-fix`, which went stale when the loop quietly stopped. That staleness is why fields 4, 9 and 11 exist |

## The loop census — does the system improve itself?

Eric, 2026-10-18: *"My intent is to increase agentic orchestration process capable of iteratively
driving self improvement, self learning, self healing systems."* And the same day: *"we should be
looking for ways to automate away Manual checks; that's the only way to scale."* A learning loop
above is one experiment; a **loop census** audits every loop the system runs — gates, lanes, bots,
studies, this registry — for the stage a person still has to do.

**Five stages, four grades.** Every loop has **sense** (a signal is noticed) → **decide** (it is
judged) → **act** (something changes) → **verify** (the change is confirmed) → **remember** (it is
banked so the next cycle starts ahead). Grade each stage `auto` (runs on a schedule or event, no
session) · `session` (an agent session runs it, started automatically) · `human` (someone must
remember) · `missing`.

**Two rules decide what to build.**

1. **A recurring manual check is the first thing to automate.** Rank by how often the human stage
   recurs × what it costs when it is late. Automate the *check*, keep the *decision* where it
   belongs: a taste call or the irreversible class stays Eric's, but its check still runs itself
   and arrives pre-verified (`docs/process/WORKING-AGREEMENTS.md` → *When Eric's action is needed*).
2. **Automate an act only behind a mechanical verify** — a spec, a gate, a script's number, a filed
   falsifier. An automated check with no oracle is false assurance (`docs/members/study/README.md`:
   the crawl passed every screen the owner then found broken). Where verify is judgment, the act
   stays a session and the census says so.

**Every exercise ends with one census line.** An audit, a study, a scenario run, a retro: name the
stage of which loop a person still had to do, and route the cheapest one — a build, an issue, or a
row here — and say how many iterations it took and what each cost (field 14). That is how usability
work also improves the process that ran it, and how its effort becomes comparable across loops.

**The first census (2026-10-18)** — four read-only auditors, one per family. The shared finding:
the fixes and gates exist; **the trigger is missing**. Advisory output nobody reads, checks that wait
for someone to remember, overdue work that goes quiet.

| Family | Worst open stage, measured | What happened |
|---|---|---|
| Orchestration | Plan cap: 9 of 10 "Waiting" plans had nothing pullable, so every fresh plan (a P1 among them) was refused | built: a started plan holds a seat only while a lane could pull its next work |
| Orchestration | This registry: 3 checks overdue, owners of 14 of 16 rows closed, none surfaced in 7 digests | built: `scripts/loop-check.mjs` posts due checks on the push tick (#5724) |
| Bots | A stalled or halted bot is caught only when someone notices no trades (LESSONS: days, then 45 min) | built: an alert while the market is open (#5734) |
| Bots | "Daily" loss breaker measured loss since the process started | fixed (#5723) |
| Product/UX | Journeys never run in CI (5 failing on main); crawl 22 days old; judge never run | built: the 5 journey steps fixed (one real contradiction found, filed and fixed by the lane in under an hour: #5731 → #5737) and loop freshness in the daily config audit; the CI job is a protected-path ask (#5730) |
| Engineering | 11 of 14 debt budgets over, no trigger for the athletes; 14 unlearned incidents ageing out | filed with the follow-ups |

**2026-10-26 — the first surge.** Three loops a session ran by hand that day, each now a
deliverable. The stage a person still did is named first.

| Loop | Stage still by hand | Now automated by |
|---|---|---|
| Clear-path flip (`docs/ISSUES.md` → *Who may flip it*) | decide + verify: a session judged 21 issues and recruited refuters itself; 2 flips lacked `feedback` and sat unbuilt (lane fixed by #6219) | `.claude/workflows/clear-path-flip.js` (judge → two refuters) and `scripts/clear-path-post.mjs` (posts survivors only) |
| Post-merge correctness audit | sense + verify: a session read 11 merged builds and re-checked its own findings | `.claude/workflows/post-merge-audit.js` (reviewer per PR → trace + reproduce refuters); `file: true` and `scripts/audit-file.mjs` file what it confirms and move the marker (#7311) |
| The surge itself | remember: the dial, the pre-reset revert, the relay and resume traps lived in one session's context | `.claude/skills/surge/SKILL.md` |

Still human: the *sense* that quota is spare (Eric's phrase starts it, by rule — surge is his) and
the *act* of filing confirmed audit findings, which stays a session step until a finding's shape is
stable enough to file mechanically.

**2026-11-10 — the second surge.** A throughput study measured it (19 PRs merged in 82 minutes,
6.9x the prior day's rate). The stage a person still did is named first.

| Loop | Stage still by hand | Now automated by |
|---|---|---|
| Clear-path flip | sense: Eric saw "stalled" before any session did; the lanes had 0 buildable Ready items against a cap of 6. A session then readied 26 of 62 judged issues | #7311 slice 3 (a due-check when the queue runs dry) |
| Post-merge audit | sense: a session started it when Eric asked for more threads; a workflow filed its 5 confirmed bugs and 1 reviewer line | #7311 slices 1–2 |
| Held-PR merge (protected class) | sense: a session had to tell Eric that 4 green PRs blocked 3 plans (37.6 h median green); his 4 clicks took 93 s | the study's same-day ask proposal (#7313–#7317) |
| Laptop build waves | sense: 2 of 3 waves launched only after his message; 3 of 5 built parts in wave 1 got no PR until a session opened them | the study's worktree proposal (#7313–#7317) |

Still human: the *act* of merging the protected class (his, by rule), and the *sense* that a
local wave has gone idle. The measured ceiling was the App's hourly API limit, not tokens.

**2026-11-17 — the third surge**, 55 minutes before the reset ("We have 20% left to burn"). Six
cloud children and two flip runs: 9 issues closed and 10 code PRs merged in 64 minutes. The
post-merge audit confirmed 5 defects in those PRs (#7726–#7730).

| Loop | Stage still by hand | Now automated by |
|---|---|---|
| Work-mode dial in a cloud session | verify: the session read surge as conserve (the proxy refused `--paginate`'s numeric-id page), and a session noticed only when its own flip run was refused at 6 | #7711 |
| Flip and audit bookkeeping | remember: the refusal, readied and audit receipts write to `data/pr-review`, which a cloud session may not push, so all three records were lost and the next due-check re-lists the work | not yet |
| Protected-class merge | act: 2 of the 6 issues (#4479, #4563) end on platter #7424, which waits on Eric's click | his, by rule |

Still human: the *sense* of spare quota (his phrase) and the protected merge. New this time: a
cloud session cannot write the lanes' bookkeeping branch, so the session-run surge forgets what it
judged.

**2026-11-24 to 11-26 — the fourth surge**, scoped to the #8161 redesign and extended by Eric
("can afford burning hot early this week"). It ran 49 hours: 144 PRs merged and 99 issues closed
by 00:10Z on 11-26, with the week at 79% used. It waited about a day on one click: platter #8275 held
the `ci shots` job, and once it merged, the 3 PRs it blocked and the desktop layout behind them
landed in 2h45m.

| Loop | Stage still by hand | Now automated by |
|---|---|---|
| Screenshot re-baseline from a cloud session | act: the report artifact sat on a blob host the proxy refuses, so 3 visual PRs waited nearly 2 days | `ci shots` + `rebaseline-from-ci.mjs --from-git` (#8295, #8307, #8275) |
| Child sessions waiting on a merge | sense: a child ended its turn after arming, its PR turned dirty when main moved, and nobody saw it | not yet: the brief says "stay until merged" (surge skill §4) |
| A lane build that stops quietly | decide: the stall guard routed it to `needs-eric`, which is not a decision of his | the guard retries a first stall once by itself and asks only on a repeat (#9091) |
| Under-tolerance screenshot drift | sense: diffs under 0.2% merge unseen, and the next visual PR pays (4 inherited diffs across 3 PRs) | not yet: #8493 |

Still human: the protected merge (his, by rule), and the *sense* that a child or a lane went
quiet. The wave's audits and child reports surfaced 6 bugs and 2 bottlenecks; the lane fixed
all 5 fast-track bugs within 2 hours of filing.

**2026-12-07 to 12-08 — the fifth surge**, from 90% of the week left to 95% used at the reset.
160 PRs merged with 0 reverts, 39 of them member-visible against a call of 25. The Fable limit ran
out at about 01:05Z, and the rest ran on Opus at max effort, per #8496's call sheet.

| Loop | Stage still by hand | Now automated by |
|---|---|---|
| Cloud child sessions after a model limit | sense: 15 cloud children went silent for about 4 hours once Fable ran out, and only a flat usage line showed it | not yet: nothing reports a stalled cloud child to the orchestrator |
| A deep audit when Fable is spent | act: the orchestrator copied the audit workflow by hand to swap the deep tier to Opus | not yet: #8496's call sheet (a one-time Opus/max rerun in the wrapper) |

## Starting a new loop

1. Fill fields 1–9 before running anything — if the aim, baseline, prediction, pressure test,
   oracle or kill rule can't be stated up front, the domain isn't ready for a loop yet; go research
   it first (see `orient.md`'s Complex-domain routing).
2. Open or reuse a plan issue (field 10) in the house capsule format (`docs/ISSUES.md`) — the
   loop's status lives in its state block. Add a row to the list below with a dated `Next check`.
3. Run the thin slice. When it surfaces a weakness (it usually will — that's what a thin slice is
   for), `/retro` it into `docs/LESSONS.md` before doing anything else with the finding.
4. Fold the fix into a `docs/grind/*.instructions.md` chore (or the nearest equivalent for a
   non-grind domain — a reusable spec file either way) so the next cycle starts ahead of this one,
   not from scratch.
5. Re-check the cycle gate. Still open → repeat from step 3 with a revised thin slice. Closed →
   scale, per whatever width the domain's full run actually needs. Either way, move the row's
   `Next check` forward. Kill rule fired → set the row's State to `killed` or `pivoted`, and answer
   the double-loop question.

## Loops running now

One row per loop. `node scripts/doctrine-scan.mjs --due` lists any row whose **Next check** date
has arrived while its **State** is still live (`source: "loop-list"`). The secretary-digest
Routine's stored prompt does not run that scan (checked 2026-10-19), so the push-tick check below is
what actually surfaces a due row. Settle a check by doing it, then moving the date forward — or by
ending the loop (`closed` · `killed` · `pivoted` · `replaced`). A cell that isn't a date is never
flagged, so point it at the loop's own scanner when one already exists rather than double-flag, or
name the event that triggers the check. A row is never deleted — an ended loop keeps its row with an
ended State (same rule as `docs/READERS.md`). Keep the column names: `scripts/loop-list-decide.mjs`
finds columns by header.

**The checks run themselves** (2026-10-18). On every push to main, `scripts/loop-check.mjs --post`
(called from `scripts/moneypenny/index.mjs --audit`) posts one comment per running row whose Next
check has arrived, once per date: the row's question, the falsifier it is judged against, and — when
the question names `npm run <x>` — that command's output. **A posted check nobody settles is routed, not left** (2026-10-26, #5724
retro): if a row still carries the same date 3 days after its post, the tick opens or updates one
`feedback` issue listing those rows (filed `ready`, never `needs-eric`), and the build lane records
each verdict and moves the date or ends the loop — never one whose owning issue is open. A Next
check cell must *lead* with its date; one that buries a date after prose fails
`tests/scripts/loop-list-decide.spec.ts`. A check that came due after the iteration record began,
with no row for its loop, prints a warning naming the command that writes one (field 14). **Check results post to:** #5724

**Human step and Cadence** (#6872, 2026-11-05). A loop that needs a person says what the person
decides and how often: `Weekly`, `Every two weeks` (counted from 2026-W45) or `Monthly` (the week
holding the month's first Monday). The weekly newsletter (`npm run newsletter`) gathers the steps
due into at most 5 asks. **Among rows with a step, a higher row is worth more**, so place a new row
by the value its answer unlocks; an ask that did not fit rolls to next week and goes ahead of new
ones, oldest first. A row with no step reads `—`, and a `planned` row asks nothing until it runs.
Urgent decisions stay in the daily digest's Needs you; these are the important, not urgent ones.

| Loop | The question | Owning issue | State | Next check | Human step | Cadence |
|---|---|---|---|---|---|---|
| Bot doctrine checks | Does each bot's written doctrine still match its code? | #2287 | running | its dossier ledger (`docs/BOTS-SAURON.md`), flagged by the same scan | — | — |
| Mobile-first bet | Is expanding a curated phone view faster than retrofitting a desktop one? | `CLAUDE.md` → Mobile-first | running | 2027-01-07 — wrong if the next three phone-first surfaces each needed a desktop re-layout PR. 2026-12-07 (#9030): not wrong. Merges since 2026-10-01 whose subject names desktop: #8491 (side panels around the phone screen), #7223 (landing rows drawn at desktop width), #5341 (the desktop table names its zone like the phone card). Each adds room or matches wording; none re-lays a phone-first surface out | — | — |
| Research scorecard | Do high-confidence forward-test calls pass more often than medium ones? (If not, confidence is not telling us anything about size.) `npm run research:scorecard` | #4061 | running | 2027-01-07 — re-run; wrong if high stops passing more often than medium across a row of the matured table. 2026-12-07 (#9030): not wrong. High 78% (69 of 88 decided), medium 71% (90 of 126); by horizon, high leads in each row with both: this week 74% vs 43%, this month 85% vs 79%, this quarter 92% vs 72%. 2026-10-31: both 75%. Baseline 2026-09-30: high 16 of 25 decided pass, medium 21 of 33, both 64% | — | — |
| Did the fix hold? | Do gate-type LESSONS preventions recur less than doctrine-only ones? `npm run lessons:held` | #4062 | running | 2027-03-01 — re-run once doctrine holds 20 lessons (12 now, about one more a month), then judge once and close: gate-type recurs less only if mechanized's rate is below doctrine's. 2026-12-07 (#9030): no movement. Mechanized 13 of 101 (13%), doctrine 0 of 12, ledger-only 3 of 12 (25%). Four readings since 2026-09-30 hold mechanized at 11–14% and doctrine at 0: gate-type beats ledger-only, not doctrine, and doctrine is still too small to say. 2026-10-22: 10 of 73, 0 of 10, 2 of 9. Baseline 2026-09-30: gate or script 6 of 55 (11%), doctrine 0 of 9, ledger-only 2 of 7 (29%) | — | — |
| Bottleneck before/after | Does each `bottleneck` fix move the number it named? `npm run bottleneck:baseline` | #4063 | running | 2027-01-07 — re-run. 2026-12-07 (#9030): moved where measured, but seldom measured. 55 of 96 carry a Before number. 4 read as scored, and 2 of those carry an After number, both moved: #5193 (58 repeat checks of one PR → at most 2 per agent), #4458 (345 ms → 3.7 ms a request). #7313 and #7317 count as scored on an After line that names a method, not a number. 28 closed with no After, up from 23 on 2026-11-21. 2026-10-22: 24 of 64 carried a Before. Baseline 2026-09-30: 1 of 40 | — | — |
| Readiness rubric | Do items the rubric flags deliver worse than unflagged ones? `npm run delivery:score` (its `readiness notes: none vs any` row, over the last 30 days) | #4056 | closed | none — ended 2026-12-07 (#9030): held, far past 5pp. `npm run delivery:score` over 248 issues handed off since 2026-11-07: no notes 78% clean (164 of 210), any notes 55% (21 of 38); 2026-11-15: 78% vs 44%. #4056 is closed and the check was a single date. | — | — |
| Handoffs, not lanes, bind delivery | Is ownership of each handoff the limit, rather than build capacity? | #4056 | closed | none — ended 2026-12-07 (#9030): held. Of 280 issues readied 2026-11-07..12-07 and then claimed, the median wait from `ready` to `in-progress` was under a minute (p75 27 min), and 4 waited over 24h (their label timelines). #4056 is closed and the check was a single date. | — | — |
| Ready blocks only on parking | Does refusing ready-while-parked stop parked builds without refusing real ones? | #4056 | running | 2027-01-07 — wrong if any lane claims a parked item, or the guard refuses >2 legitimate claims. 2026-12-07 (#9030): no lane claim path took a parked item, but parked filings were built anyway. On 12-07 surge sessions opened #8920, #8948, #8952 and #8953 for the `needs-info` filings #7541, #7820, #7668 and #7543; each PR's mention marked its issue `in-progress` (#4402's derive), and three closed with `needs-info` still on. Refused claims were not counted | — | — |
| Format stays out of ready | Do mermaid, fold, lint-clean, paths or non-goals still predict nothing about delivery? `npm run delivery:score` | #4056 | closed | none — ended 2026-12-07 (#9030): fired as worded, not as meant; the decision stands. Over 631 issues handed off since 2026-10-01 (`delivery:score`'s cohort; the five features read by a one-off pattern match, since the command computes none of them), every gap runs against format: mermaid 65% vs 77% clean (−12pp), lint-clean 76% vs 87% (−11pp, 461 read), non-goals 68% vs 78% (−10pp), paths 71% vs 80%, fold 73% vs 82%. Format predicts worse delivery, most likely because bigger plans carry it, so nothing argues for adding it to ready. #4056 is closed. | — | — |
| Slices as sub-issues | Do split parents deliver with fewer follow-up fixes than unsplit ≥4-PR plans? | #4056 | closed | none — ended 2026-12-07 (#9030): unread. Nothing computes follow-up fixes per split parent (`delivery:score` scores issues, not parents), and nobody read it by hand in the 37 days after it came due. The nearest evidence: 5 closed parents left 8 slices open, all filed 2026-09-30 and never touched (#9031). #4056 is closed. | — | — |
| Only the last slice closes | Does a parent stay open while a sub-issue is open? `npm run plans:last-slice` (closed plans whose sub-issue count still shows an open slice) | #4056 | running | 2027-01-07 — wrong if a plan stays closed with an open sub-issue past one push tick, counting any plan not among the five below, or any of the five once #9031 closes. 2026-12-27 (#9751): still fired, unchanged. `npm run plans:last-slice` lists the same 5 closed plans and 8 open slices as on 12-07, and no plan has joined them (the latest closed 2026-12-07, #3748). #9031 is still open. 2026-12-07 (#9030): fired. `npm run plans:last-slice` lists 5 closed plans holding 8 open slices (#3952, #3811, #3748, #3194, #1211); the 2026-10-31 reading found 3. All 8 slices were filed 2026-09-30 and never touched, so the parents closed as done around them: settling them is #9031 | — | — |
| No deploy probe yet | Does skipping a post-deploy outcome probe and member notifications still cost nothing? | #4056 | closed | none — ended 2026-12-07 (#9030): fired on member filings, and the notification half has since been built. Member filings ran 12, 4, 0 and 2 in 2026-W46..W49 (`memberChanges.memberFilings` in each newsletter): 2 or more in 3 of 4 weeks. Members now hear back in the app: the Feedback section and Moneypenny tell the member who asked when a fix lands (`src/server/known-problem-fixes.ts`, #8005 slice 7; #8211 open). The deploy half is unread: nothing separates deploy-only faults among 2026-W48's 36 fix-forwards. #4056 is closed. | — | — |
| Priority only with a reader | Do lanes read the priority Eric sets? `npm run queue` (the sweep's pick order; each row says its class and whether a hand set it) | #4056 | closed | none — ended 2026-12-07 (#9030): held. `npm run rank` shipped, and a hand-set `P0`–`P3` label wins in its `classOf` (`scripts/rank.mjs`, #4064), which the lanes' pull order and `npm run queue` both read (`scripts/moneypenny/admission.mjs`). #4056 is closed and the check was a single date. | — | — |
| No age-based closing | Are old entries still wanted, so an age expiry would bury them? | #4056 | closed | none — ended 2026-12-07 (#9030): unread, and unchallenged. The 30-oldest probe of `docs/IDEAS.md` was not re-run, and no issue or commit since 2026-09-30 proposes age expiry, so the only reading stands: 14 retired, 16 parked, none expired by age alone. #4056 is closed. | — | — |
| Lane work leaves Needs-you | Does the digest's Needs-you hold only decisions Eric alone can make? | #4056 | closed | none — ended 2026-10-26: held. The 10-15 digest's Needs-you had 3 items, none of them retro, repair or code-applied: a platter merge (a workflow file), a design pick, and a gate-budget fork. #4056 is closed and the check was a single date. | — | — |
| Decisions reaching Eric | Do the asks that reach Eric fall to the ones only he can answer, and get answered faster? `npm run newsletter` (`metrics.decisions`: each of #6953's section-5 measures beside last week) | #6953 | replaced (Humans steer) | none — ended 2026-12-07 (#9030): the first half fired; the second has no number. 7 `needs-eric` labels closed in 2026-W46 and W47, and the newsletter credits him with answering none (0 of 6, 0 of 1), past the 40% line. Median assignment→answer read unknown in every week W46..W49, so the 12-04 half cannot be judged. Since 2026-11-23 an ask that clears without his answer is the rule (*Humans steer*, #8161), and the Humans steer row checks it. #6953 is closed. | — | — |
| Issue-centric orchestration | Do #3818's dated falsifiers hold? | #3818 | replaced (Decisions reaching Eric) | none — ended 2026-12-07 (#9030): unread. Its second falsifier's measure, median assignment→reply, moved to #6953 with a 48h bar and has read unknown in every newsletter since; `needs-session` waits were not counted. The 10-10 falsifier held (#3665's slices shipped, the plan closed 10-02). #3818 is closed. | — | — |
| Research kill list | Does each killed hypothesis stay dead? (`docs/research/multi-symbol-sweep.md`) | #3955 | running | on each sweep Eric names tickers for — a kill reopens only on its stated condition | — | — |
| Capability adoption | Does a full-adoption pass cost what we predicted? (#3748, #3769 differed 13× in tokens) | #3769 | running | before the next run — write its predicted token cost first | — | — |
| steering-touch-points | Does one page at 8am and 4pm get Eric's decisions answered faster, in ≤45 active minutes a weekday? (`.claude/skills/steer`) | #5056 | running | 2027-01-07 — wrong if pages are submitted on ≥8 of 10 weekdays and a Needs-you decision still waits a median of ≥6 days. 2026-12-07 (#9030): half read. `needs-eric` waited a median of 7.35, 12.8, 5.9 and 12.9 days in 2026-W46..W49 (newsletter `needsEric.medianDays`); pages submitted was not counted in this build. 10-24: pages answered on 5 of 10 weekdays, median wait 7.5 days over 12 open. #5056 owns whether to keep the loop | — | — |
| Member studies | Do simulated members find what a real member struggled with, without seeing it — and anything structural he missed? (`docs/members/study/README.md`) | #4943 | running | 2027-01-07 — the next fixed-build control at a fresh pin, graded (#4943's state block). 2026-12-07 (#9030): still unrun. The state block has not moved since 2026-10-11, and the re-run needs Eric's live session. #4943's own falsifier (close it with the readout as its result if no answer by 2026-10-23) has passed with the issue open. Eric chose "revise the method first" on 2026-10-10; first round 2026-10-09: recall 12 of 12, 66 structural, fixed-build control failed (`docs/members/study/profile-2026-10/readout.md`); its re-run 2026-10-11 failed 2 of 7 (`docs/members/study/README.md` → Lessons); on a pass, scaling to Trade goes to Eric | — | — |
| Worker stage agent | Does `worker` start a stage cheaper without stopping for a missing tool? `npm run meter:workers` reads each stage's first call and any stop from its transcript, and exits 1 if this row's falsifier is met; a runner has no transcripts, so it reads unknown there and the check is read on a laptop | #6470 | running | 2027-01-07 — wrong if the first 20 `worker` stages have a median first call over 40k tokens, or more than 1 in 20 stop for a missing tool. 2026-12-07 (#9030): unknown. The 11-15 check printed `unknown: no transcripts for this checkout on this machine`, and with sessions in the cloud by default no machine keeps them (the flow-share row below), so this oracle may not read again without a stored copy. Baseline: default workflow agent 82k, a narrow type 29.4k. First reading 2026-11-01: 102 stages from 2 workflow runs, median 34,387, 0 stopped. Fewer than 20 stages by then: move the date | — | — |
| Messages spent managing sessions | Does the share of his typed messages spent managing sessions fall? `npm run meter:flow` reads the share by rules that undercount, names the sessions it read (laptop, cloud or both, and how many) and says whether they are the population the 2026-11-01 reading was taken over: laptop sessions only, from a window that began before 2026-10-13 (when sessions moved to the cloud by default), at least 30 typed messages (#6702). `.claude/workflows/intent-replay.js` reads the replay on `docs/evals/how-he-writes-set.json` | #6470 | running | 2027-01-15 — the share's half records unknown, never "not wrong", whenever that reading's `against the 2026-11-01 baseline` line says unknown; read after 2026-11-02 it always will, because a cloud session's transcripts go with its container and the laptop holds only the exception. Otherwise wrong if `npm run meter -- --flow --since 2026-11-02` has not fallen below the 2026-11-01 reading, or the replay's judged score with the page is not above the score without it, in which case the page stops being maintained. 2026-11-01 reading: rules 84 of 217 (39%), hand read 141 of 184 (77%), with the rules catching 71 of those same 184. Replay baseline: 49 of 58 without, 51 of 58 with. A window with no two-day study in it can read lower by itself (41 of the hand read's 141 sit in one), so read its kinds too. 2026-12-18 (#9636): unknown on both halves, so the page stays maintained. `npm run meter:flow` on the build runner read 0 of 1 typed messages over 1 session (0 laptop, 1 cloud, the runner's own) and its baseline line says unknown; the posted 12-15 run found no transcripts at all. The replay has not been re-run since 2026-11-01 (no commit or PR since names it), so 49 vs 51 of 58 is still its only score. Each half reads only where its data is: the share on the laptop, the replay through `.claude/workflows/intent-replay.js` | — | — |
| Performance lens | Do its findings survive the refuters at a rate worth paying for? Read `lenses.performance` in each post-merge audit's return value: PRs read, confirmed, refuted, and reports folded into another lens's (counted by that report's verdict, #6722) | #6470 | running | 2027-01-15, or after 40 reviewed PRs — keep at 0.1 or more confirmed per PR with one in three surviving the refuters; delete the lens under either. 2026-12-18 (#9636): unread, and unreadable as stored. `lenses.performance` lives only in each audit's return value: the receipt keeps PRs and a confirmed count, not per lens, and `data/pr-review` held no `audit/` file on 2026-12-18. Audits did run (the 2026-11-24 surge audits, #8227), so neither bar has a number, and deleting on no reading would judge the gap, not the lens. #9639 keeps each lens's numbers in the receipt | — | — |
| Process-file lens | Does `reviewer`'s lens find what the post-merge drift sweep later confirms? Count PR bodies carrying `Process-file lens:` | #6470 | running | 2027-01-15 — keep it if 3 or more of the next 10 reads have a finding the sweep's refuter would confirm; remove it on 0 of 10. Fewer than 10 reads by then: move the date. 2026-12-18 (#9636): ten reads, judged by no refuter. 18 PR bodies merged since 2026-11-01 carry `Process-file lens:`: 13 ran it, 12 of those name findings (#6707 8, #7488 10, #9099 5 with 4 taken), #8272 names none, and 5 say not run. The remove bar (0 of 10) does not fire. The keep bar is unread: each session took its findings before merge, so the instruction-drift sweep never met them and no refuter judged them; a finding its author took is the author's call, not the refuter's | — | — |
| Roster sunset pass | Are `linguist`, the benched agents and `evals-expert` earning their place? `/charter` → *Sunset mode* | #6470 | running | 2026-12-31 — ends in keep, merge or retire with the number and method named; `evals-expert` with 0 reps on the `fitness` skill's table is retired, with 3 it earns an autonomous trigger | — | — |
| Bot readiness evals | Does each bot pass its fixed scenario set? (`src/evals/`) | README phase 6 | blocked-on-fix | when the evals are live-verified — the bot learning loop's own plan owns it | — | — |
| Haiku eval replay | Can Haiku/Sonnet do Layer 1 research as well as Opus? | #3264 | pivoted (#3300) | none — ended; worked example above | — | — |
| Plan check | Does each week's plan land as written? Each newsletter marks last week's 3–7 commitments done, partial or slipped, and reports plan accuracy. `npm run newsletter` reads them from the last plan block (`docs/newsletters/TEMPLATE.md`) | #6872 | running | 2027-01-24 — wrong if plan accuracy is under 50%, or unscored, in 3 of the 4 editions W52..W03. 2026-12-27 (#9751): the first half fired, the second did not. Eric replied on #7024 to none of the 6 editions after the first (W46..W51 each read "No replies from you"). Since W48 each edition applies a stated default when no reply arrives (*Humans steer*, #8161), so silence no longer stalls the plan, and this row now judges accuracy alone. Every edition after the first scored its plan: W46 60%, W47 0%, W48 0%, W49 100%, W50 0%, W51 67%. There is a series but no trend, and W51 carries no commitments into W52. 2026-12-20 — wrong if, after 6 newsletters, Eric replied to fewer than half, or plan accuracy has no trend line because commitments were too vague to score | Steer next week's commitments | Weekly |
| Weekly token split | Does choosing where the week's tokens go move tokens per verified result in the buckets he funds? `npm run newsletter` shows last week's tokens per role and per bucket (product, reliability, research, exploration, reserve) | #6872 | running | when #6872's capital-decision slice turns his split into budgets the work gate reads | Choose how this week's tokens divide across the buckets | Weekly |
| Memory review (`/dream`) | Do memory edits cut the corrections that recur across sessions? `/dream` hands back at most 5 evidence-backed proposals and edits nothing | #6470 | running | each newsletter — the proposals ride in its human steps | Take or discard up to 5 proposals | Weekly |
| Review rules | Does the weekly review of reviews retire noisy rules without losing real findings? (#6870's S7) | #6870 | planned | when #6870's S7 posts its first weekly report — at most 5 proposals | Veto a suppressed or retired rule | Weekly |
| Falsifiers due | Are dated falsifiers read when they come due, rather than passing unread? | #6872 | running | each newsletter — the calls whose falsifier date fell in its week | Read calls whose dated falsifier came due | Weekly |
| Alignment | Do decision classes whose predictions keep matching graduate to decide-and-report? (`docs/process/ALIGNMENT.md`) | `docs/process/ALIGNMENT.md` | running | each second newsletter — the classes whose recorded predictions keep matching | One tap to let a matching decision class become decide-and-report | Every two weeks |
| Showcase | Do shipped member-facing changes get his eyes, and do his notes reach a build? | #5143 | running | each second newsletter — the member-facing changes merged since the last one | React to shipped member-facing changes | Every two weeks |
| Playbook library | Are proposed playbooks graded in the order he would fund them? | #6771 | running | the newsletter in each month's first week — the proposed playbooks not yet graded | Pick which proposed playbooks to grade next | Monthly |
| Brand ideas | Do candidate names survive his keep-or-drop? | #6616 | running | the newsletter in each month's first week — the candidate names on #6616's list | Keep or drop candidate names | Monthly |
| Role catalog | Does each role earn its tokens? Its measured return is tokens per verified result from the job scoreboard (`npm run meter -- --jobs`) | #6872 | planned | when #6872's role-card slice lands its catalog | Hire or retire a role from its measured return | Monthly |
| Post-merge audit | Does an audit that starts when 6 or more code PRs have merged keep finding defects worth fixing? The due-check and the filing run without a person; the Routine that starts them waits on his word (#7311 slice 5). Yield: confirmed defects per audited PR, `metrics.defects.perPr` in each newsletter (`scripts/audit-due.mjs` says when one is due; `file: true` files what it confirms). Baseline 2026-11-10: 5 confirmed in 6 PRs (0.83; 2026-W45 was 0.52) | #7311 | running | 2027-01-29 — wrong if under 0.3 confirmed per audited PR across the next 30 audited PRs; its second call, that a prevention line cuts repeats, is wrong if the same cause is confirmed twice again after its reviewer line lands. If 0 audited PRs have been read by this date, end the loop as `killed` (never started), without moving the date again. 2026-12-07 (#9030): untested. No audit ran in 2026-W46..W49 (0 batches in each newsletter), so 12-01 came due with 0 audited PRs; 2026-W49's steering default (Q3 a) set this date. `scripts/audit-due.mjs` reads due today: 59 code PRs since its marker. 2027-01-01 (#9841): untested for the third time. 0 audited PRs since the baseline. 2026-W50, W51 and W52 each read `defects.audits` 0 and `perPr` null ("0 audit batches for an eighth week", W52). `data/pr-review` has no `audit/` folder, and `scripts/audit-due.mjs` reads "no marker on data/pr-review yet", so no `file: true` audit has ever landed. The slice-5 Routine (#7431's run sheet) was never armed, and #7311's On silence line reads "nothing proceeds" | — | — |
| Clear-path flip | Does flipping issues `ready` when the lanes' pullable queue is below the work dial's cap keep the lanes fed? Yield: issues readied of issues judged, `metrics.flip.readiedShare` in each newsletter (`scripts/flip-due.mjs` says when one is due; `scripts/clear-path-post.mjs` posts survivors and records the counts). Baseline 2026-11-10: 26 of 62 judged readied (0.42); at 04:14Z the lanes had 0 buildable Ready items against a cap of 6 | #7311 | running | 2027-01-11 — wrong if the 2026-W52 or 2027-W01 edition reads lanes idle with nothing pullable. 2026-12-27 (#9751): not wrong as worded, but W51 is a thin reading. W50 readied 49 of 85 judged (0.58), its Steering reads "the surge filled the week anyway", and 26 issues carried `ready` at week end. In W51 the flip judged nothing (`metrics.flip` null) and code merges fell from 171 to 26 after the 12-07 surge ended. 28 issues carried `ready` at week end, but W51's lead reads "no plan carrying `ready` has a next slice the lanes can pull". Neither edition says the lanes sat idle. #7311 is closed, but the row runs one more window because W51 is borderline. 2026-12-21 — wrong if any newsletter week in 12-08..12-21 reads lanes idle with nothing pullable. 2026-12-07 (#9030): the 11-11..17 hours are still unread (nothing records lane capacity by the hour), but the condition it names held in a later week: 2026-W49 reads "nothing in `ready` can be pulled, so capacity sat idle" (10 code merges, against 206 in W48) while the flip judged 3 and readied 1. Yields: W46 1 of 3, W47 2 of 10, W48 28 of 101, W49 1 of 3 | — | — |
| Pre-merge PR review | Does a reviewer that runs before merge cut post-merge defects per PR (0.52 in 2026-W45's audits), with its Important findings right at least half the time? | #6870 | planned | when #6870's S1 replay reports — pass bar: at least 9 of 22 correctness cases, at most 2 Important findings across 14 clean controls | none: no standing human gate (#6870); its weekly veto is the Review rules row | — |
| Humans steer | Do the six rules #8161 loosened hold up: does every class stay under rule 5's reversal rate, and does each rule's own falsifier stay unmet? `node scripts/alignment-graduation.mjs` names any class that returns to asking | #8161 | running | 2027-01-21 — re-read Call 5, and Call 4 if its first seat moved after 2026-11-21; a tripped one narrows that rule back to asking Eric in a PR that cites the reading. 2026-12-27 (#9751): none of the six tripped, and Call 5 cannot be judged yet. `node scripts/alignment-graduation.mjs`: no class sent back or tightened. **Call 1** held but was never tested: no taste row has been logged since screen design graduated on 2026-11-22 (its last five are dated 11-09). **Call 2** held on the 12-21 reading, rework 0.04 (W51). W48's default (a), applied in W49, set that reading as the one that counts. Two weekly readings went over 0.15: W48 0.16 and W50 0.29, both surge weeks. **Call 4** held: 0 reverts in the W48..W51 rework meters, and no seat stopped on record. **Call 5** waits on its first sweep, since 0 plans have closed `not_planned` since 11-23. Meanwhile 68 open plans filed before 11-21 carry neither `ready` nor `needs-eric`. **Call 9** held: every dial move on #4153 since 11-23 was his (surge 11-23, normal 11-26, surge 12-07), and none was `conserve`. **Call 10** held: `docs/PATTERNS.md` records no placement reversed after 11-23. 2026-12-21 — read each *Wrong if* in `docs/process/WORKING-AGREEMENTS.md` → *Humans steer*; a tripped one narrows that rule back to asking Eric in a PR that cites the reading | — | — |
| Eric's profile refines from his answers | Does turning every overturned prediction into a profile edit make predictions better? Which hypotheses are due, and is the match share on rows dated after 2026-11-23 above 70%? `npm run profile:due` | #8197 | running | 2026-12-31 — the first hypotheses' check-by date: settle each due one as refuted · known · held · stale in `docs/members/eric.md`. Wrong if, by 2027-01-31 with 15+ scored ledger rows dated after 2026-11-23, the match share is 70% or lower (21 of 30 matched before) | — | — |
