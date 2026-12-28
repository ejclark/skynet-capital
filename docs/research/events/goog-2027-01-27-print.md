# GOOG earnings print — goog-2027-01-27-print

**Kind:** earnings · **Date:** 2027-01-27 (estimate, EST: auto cadence — 13 weeks after the 2026-10-28 print) · **Impact:** critical
**Last assessed:** 2026-12-07
<!-- probe-ref: {"symbols":{"GOOG":281.75},"vix":21.67,"daysBand":"critical:21+","adjacentIds":["amzn-2027-01-28-print","boj-decision-2027-01-22","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","ism-manufacturing-2027-02-01","japan-cpi-2027-01-22","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28"],"adjacentStrongIds":[],"screenStreak":0,"blocked":[{"url":"https://abc.xyz/investor/events/","status":"403","at":"2026-12-07"}]} -->

## At a glance

**TL;DR.** Stand aside; there is nothing to trade and the date itself is probably wrong. The calendar
carries **2027-01-27** (estimate) only because a rule adds 13 weeks to the last print. Alphabet's own
EDGAR record says otherwise: its last three Q3→Q4 gaps were **98 days each** (2024-01-30, 2025-02-04,
2026-02-04), which from the 2026-10-28 print lands on **Wednesday 2027-02-03** (estimate), a week
later. Last year Alphabet announced its Q4 date on 2026-01-08, about two sessions *after* the D-20
entry close would have passed, so the house run-up play (GOOG long from 20 sessions before a
**confirmed** print) is likely shut out again by its own confirmation gate. It also weakened: with the
October print added, the modern-era control for the run-up no longer passes (p = 0.097 vs 0.019
before) and the sizing anchor (pooled 10th-percentile outcome) widened from −3.39% to −4.96%. GOOG is
**$281.75** (2026-12-04 close), VIX **21.67**. Everything below inherits the estimate label.

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today | **Stand aside** — no position, no entry (estimate date) | High | An estimated date never keys action; the stock sits in a capex/equity-supply regime that sold the last two beats | Alphabet announces a print date (IR / 8-K) — only then does any D-count become actionable |
| This week | **Watch only** — nothing dated moves before the Dec 9 FOMC | High | VIX re-opened +3.2 pts on 2026-12-04 (18.46 → 21.67) with QQQ −2.6%; no GOOG-specific cause found | VIX closing above **25** by 2026-12-11, or a GOOG-specific filing/news item |
| This month | **Stay flat; do not plan around 2027-01-27** — the cadence points to **2027-02-03** | Medium | 3 of 3 prior Q3→Q4 gaps were exactly 98 days (EDGAR Item 2.02); a Jan 27 print would also land on FOMC day | An IR/8-K date of **2027-01-27 or earlier** (kills the shift), or no announcement by **2027-01-08** |
| This quarter | **Flat through the print (S2); run-up leg only if confirmed in time, small, alone** | Medium | Two straight GOOG prints sold on a headline beat (07-22, 10-28: −11.8% gap); the run-up control is no longer significant (modern p = 0.097) | The 2027 Q4 window's D-20 → D excess vs QQQ is positive **and** a confirmed date existed at entry (registered row 2) |

**Call:** wait until 2027-01-08

**Signals & conditions** — the buy/sell/hold triggers:

- **Buy signal:** no — the run-up leg needs an IR-confirmed date at the D-20 entry close, and none exists (estimate); last year's announcement came after that point.
- **Date, not the stock, is today's news** — an announcement dated 2027-02-03 (±1 day) confirms the shift; 2027-01-27 refutes it. Alphabet's last Q4 announcement came 2026-01-08.
- **Size small, one slot, never stacked** — if the leg ever opens, the pooled p10 is now **−4.96%**, not −3.39%.
- **Exit at the close of D** — never through the print; the last gap was **−11.82%** against a modern p10 of −7.03%.
- **Watch (dated)** — FOMC **2026-12-09** · Alphabet's date announcement (est. early Jan 2027) · D-20 entry close **2026-12-28** for a Jan 27 print, **2027-01-05** for a Feb 3 print · FOMC **2027-01-27** (estimate).

## Initial research

**The question.** Alphabet prints Q4 2026 in about 7–8 weeks (date **estimate**). What is likely to
happen, how will the market react, and which house playbooks, if any, does this event license?

**One-line verdict.** Stand aside. The two things worth knowing are about the plumbing rather than
the print: the calendar's date is probably a week early, and the roster's only surviving directional
long (the GOOG pre-print run-up) lost statistical support after the October miss.

**Method.** Instruments run fresh 2026-12-07 on a busted cache: `earnings-cycle.mjs GOOG --bench QQQ
--peers MSFT,META,AMZN` (45 prints, 2015-10-22 .. 2026-10-28, prices through 2026-12-04) and
`intraday-edges.mjs GOOG` (718 sessions). `npm run research:dossier -- GOOG` read first: the G1-GOOG
pair (confidence medium, re-research by 2027-03-31, cites "37 of 43 prints positive, p = 0.0008") and
one open legacy test naming the January window (`FT-34`, the FOMC-blackout dispersion test; not
duplicated here). Read against the [`multi-symbol-sweep.md`](../multi-symbol-sweep.md) matrix and kill
list. Predecessor ledger: [`goog-2026-10-28-print.md`](goog-2026-10-28-print.md), whose `## Outcome`
scored the October print. No conviction proposals and no declared intents name this event
(`conviction-proposals.mjs --event` and `intents.mjs --event` both printed `[]`).

**Conviction legs, tested.**

- **"The print is on 2027-01-27" — LIKELY WRONG (estimate).** The calendar entry is a cadence rule
  ("13 weeks after the 2026-10-28 print", confirm-print-dates, 2026-12-07). Alphabet's Item 2.02 8-Ks on
  EDGAR (CIK 1652044, data.sec.gov submissions feed, read direct 2026-12-07) give the Q3→Q4 gap three
  years running: **2023-10-24 → 2024-01-30 = 98 days; 2024-10-29 → 2025-02-04 = 98; 2025-10-29 →
  2026-02-04 = 98.** 2026-10-28 + 98 days = **Wednesday 2027-02-03**. The rule's 91 days has missed
  Alphabet's Q4 print by a week each year. No Q4-date announcement exists yet: the latest 8-Ks are
  2026-11-05 and 2026-11-24 (both Item 8.01 with a senior-notes cover page, a debt offering whose terms
  I did not read) and 2026-10-28 (Item 2.02). Alphabet's IR page returned **HTTP 403** to a plain fetch
  (recorded in `probe-ref.blocked`). Last cycle's announcement was IR-dated **2026-01-08** for a
  2026-02-04, 1:30pm PT call (abc.xyz press release, fetched 2026-12-07), 27 days ahead. A third-party
  estimate (Arincen) also lists 3 Feb 2027; it is a secondary and not relied on. **Label discrepancy,
  flagged and not edited:** `earnings-calendar.ts` carries the entry as `estimate` (honest), and this
  lane may not edit it. The cadence rule is the fix to propose; it also mis-dates the sibling mega-cap
  prints that use it.
- **"GOOG's pre-print run-up pays" (the sweep's lone surviving long, G1-GOOG) — WEAKENED, not killed.**
  Fresh run, close D-20 → D: pooled n=45 mean **+4.62%**, win 82%, p10 **−4.96%** (was −3.39%); modern
  era (2023+) n=16 mean +6.38%, win 81%, excess vs QQQ +4.00%. The base-rate control that previously
  passed now does not: **P(13/16 positive | the era's own 63% base) = 0.097 → NOT SIGNIFICANT**, against
  0.019 on the 2026-08-17 run. A plain binomial on the pooled count (37/45 vs a 63–65% base) gives
  roughly 0.004–0.009, versus the pair table's 0.0008. Where the run-up lives has also moved: D-20 → D-10
  carries +3.69% of it in the modern era, D-5 → D only +1.55% (win 56%). Peers over GOOG's own windows
  (META +5.71%, AMZN +5.51%, MSFT +3.25%) still say much of this is mega-cap earnings-season
  seasonality, so the never-stacked rule stands. This is not a kill: the kill list asks ≥3 new
  prints, and the October window (−5.53% vs QQQ −1.91%, from the predecessor's close-out) is one. It is
  the first failure in the capex/equity-supply regime, so the pair table's "p=0.0008" is stale rather
  than wrong, and G1-GOOG's own re-research date (2027-03-31) falls after this print.
- **"Never hold the print" (S2) — SUPPORTED, strongly.** Reaction is the strongest evidence in the
  file: the 2026-10-28 print gapped **−11.82%** (close D → open D+1, $321.89 → $283.84) on a revenue and
  Cloud beat with an EPS miss below the operating line, after the 07-22 print had also fallen on a beat.
  Modern fade after the open: mean −0.61%, win 25% (n=16), so a pop does not hold either. Modern gap
  (n=16): mean −0.52%, win 50%, p10 −7.03%, p90 +6.89%. No directional edge in the gap; the size of the
  tails is the case for flat.
- **"S4 / intraday structure" — REFUTED for round trips (kill-list item stands).** Every timing strategy
  loses to buy-and-hold net of 5bps (buy-and-hold net +0.115%/day, Sharpe 0.91; the best timing strategy
  has a break-even of 4.0bps). The first hour carries most of the return (+0.060% mean vs +0.040% for the
  full session), so E1 remains an execution cost rule only.
- **"The tape into the window" — CONTEXT, not a trade.** GOOG **$281.75** (2026-12-04 close), −12.5%
  since 10-28's $321.89 close and about 30% under its May high (press: ~$402–408, sources differ). It rose
  +6.4% on 2026-11-30 (Jefferies Buy reiterated; a weekend remark that Google wants to rent more
  SpaceX compute; AI-stock rebound; secondary press only) and fell −2.1% 12-03 → 12-04 as QQQ fell −2.6%.
  Ad-tech remedies and the 09-02 ruling are already retired in the predecessor ledger. The live overhangs
  are unchanged: capex (FY26 guide $195–205B) and equity/debt supply ($12.4B of ATM stock and $28.7B of
  notes last quarter, $27.6B ATM capacity left, plus two November debt filings).

**What the conditions support.** Nothing now. If a confirmed date lands in time, one small conditional
long (D-20 → close of D) sized to the *new* −4.96% p10, alone on the pre-print slot; otherwise flat. S2
keeps any GOOG paper exposure flat through D+1. The date question changes the *contamination* picture too:
on a Feb 3 print, the Jan 27 FOMC and the MSFT/AMZN prints (both estimated 01-27/01-28 on the calendar)
come first and are a read-through, where a Jan 27 print would collide with FOMC day.

**Honest limits.** One intraday regime (2023–26 bull). The modern sample is n=16, and the 0.097 control
is not "refuted", only not significant. The 98-day pattern is three observations, though all three are
identical to the day, and it is a cadence inference, not an announcement. The pair table's older
statistics were built on a different print count (43), and I did not reconcile why 37/43 became 37/45.
The cause of the 2026-12-04 −2.6% QQQ drop was not found in the sources read (one snippet linked it to
an Nvidia filing and SpaceX marks; unverified).

## Stance & kill switches

**Stance (date is an estimate — every statement below inherits that label).** No position and no
entry. Run-up hold stays the *planned* play only when an IR/8-K-confirmed date exists at the D-20 entry
close, small (pooled p10 −4.96%), alone, and exit at the close of D (estimate). S2: any paper GOOG
exposure flat through the print and D+1, with the window widened to **2027-01-27 .. 2027-02-04** until
a date is posted (estimate). S3 fade stays blocked on the shorting lock. The working date for planning
is **2027-02-03 (estimate)**, but the calendar's 2027-01-27 is left untouched and nothing is keyed to
either.

**Kill switches.**

- *Date-shift hypothesis:* dies if Alphabet announces a print date of **2027-01-27** (or any date before
  2027-01-30). It is scored by registered row 1 below.
- *Run-up leg for this cycle:* dies, as in 2026, if no IR-confirmed date exists by the D-20 entry close
  (2026-12-28 for a Jan 27 print, 2027-01-05 for a Feb 3 print). Reopens only by a confirmed date with
  at least 20 sessions left.
- *Run-up leg for good:* two more failures of the D-20 → D window against QQQ in consecutive prints
  (together with October, three) meets the kill list's ≥3-print bar and would retire the leg.
- *S2/no-hold leg:* nothing kills it. It is a no-alpha guard; revision needs ≥3 new prints showing a
  repriced gap regime.

**Predictions registered** in [`forward-tests/goog-2027-01-27-print.md`](../forward-tests/goog-2027-01-27-print.md):
the print date (row 1) and the unplayed run-up window (row 2).

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-12-07 | D-51 | **Initial research (`never-assessed`).** Readings — GOOG **$281.75**, VIX **21.67** (both 2026-12-04 close, Yahoo chart bars direct); band critical:21+; 14 adjacentIds, 0 confirmed high/critical strong. **Headline: the 2027-01-27 date is probably a week early and the G1 run-up control no longer passes.** Date: EDGAR Item 2.02 gaps 98/98/98 days → est. 2027-02-03; last Q4 announcement 2026-01-08; abc.xyz IR 403 (logged). **Peers** (12-04 closes): MSFT $450.00 (−3.6% on the day, −9.3% since 11-24), META $625.70, AMZN $254.52; MSFT/AMZN prints are on the calendar as estimates (01-27, 01-28). **Macro:** FOMC 2026-12-09 and Jan FOMC 2027-01-26/27 (estimate); VIX 18.46 → 21.67 on 12-04, cause not established. **Geopolitical/policy:** no GOOG-specific item; ad-tech already retired. **Beyond the horizon:** none named. Conviction proposals: none (`[]`); declared intents: none (`[]`). | New: stand aside; date-shift hypothesis and weakened run-up control recorded | 2026-12-10 |
| 2026-12-10 | D-48 | **Deterministic screen (no Claude session).** Readings — GOOG $278.59 (-1.1% since last), VIX 20.7 (-0.9pt since last), band unchanged (critical:21+), 18 adjacent event(s) tracked, new in corridor since last pulse: `boj-summary-of-opinions-2027-02-01`, `sloos-2027-02-01`, `treasury-borrowing-estimates-2027-02-01`, `uk-retail-sales-2027-01-22` (recorded, not assessed). Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-13 |
| 2026-12-13 | D-45 | **Deterministic screen (no Claude session).** Readings — GOOG $264.80 (-4.9% since last), VIX 23.3 (+2.5pt since last), band unchanged (critical:21+), 18 adjacent event(s) tracked. Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-16 |
| 2026-12-16 | D-42 | **Full pulse (`interval-elapsed`, screen streak 2).** Readings (12-15 closes, Yahoo chart bars) — GOOG **$258.92** (−2.2% vs 12-11, −8.1% vs 12-04), VIX **25.40**, band critical:21+; MSFT $422.28 (−6.2% vs 12-04), META $657.72, AMZN $250.87, QQQ −4.3% vs 12-04. **Falsifier hit:** the This-week row's "VIX close above 25 by 12-11" fired (26.23 on 12-10, +5.5pt in a day; QQQ −3.2% that day per Yahoo, press cites larger Nasdaq-100 drops, sources differ). Cause per press: Nscale pausing a data center for financing, AI-financing and data-center-rule fears; GOOG −3.7% 12-10. **Macro:** 12-09 FOMC hiked 25bp to 4.00–4.25% (press, unverified at the primary), stocks ended flat after an early dip. **Date:** no Q4 announcement on EDGAR (latest filings 12-02) and abc.xyz IR still 403 (logged); press still splits 01-27 vs 02-03 (estimate, secondaries). Peers: no print. **Beyond the horizon:** none. Proposals: none (`[]`); intents: none (`[]`); `--on-date` showed the Jan 27 corridor already tracked. | Stand-aside and the date-shift call unchanged; a higher-vol, hike-bias regime widens caution only (estimate) | 2026-12-19 |
| 2026-12-19 | D-39 | **Full pulse (`interval-elapsed`).** Readings (12-18 closes, Yahoo chart bars) — GOOG **$278.61** (+7.6% vs 12-15 low, −1.1% vs 12-04), VIX **17.39** (25.40 on 12-15; below the 12-04 reading of 21.67), band critical:21+. **Regime flipped back:** QQQ +8.2% in three sessions, +3.6% vs 12-04; GOOG lags it by 4.7 pts since 12-04. Peers vs 12-04: MSFT $452.15 (+0.5%), META $712.46 (+13.9%), AMZN $264.38 (+3.9%). **Cause of the 12-17/18 rebound not established** (searches returned only 12-16: chip/AI-financing relief, a Trump-Xi chip report, secondary press). **Date:** no Q4 announcement (EDGAR latest 12-17 are Form 4s only; abc.xyz IR 403, logged); press still splits 01-27 vs 02-03 (estimate). Peers: no print. Macro: no new release read at the primary. **Beyond the horizon:** none. Proposals: none (`[]`); intents: none (`[]`); `--on-date` showed the 01-27 corridor already tracked, no new adjacent ids. | Stand-aside and date-shift call unchanged; VIX fall removes the 12-16 caution, nothing to act on (estimate) | 2026-12-22 |
| 2026-12-28 | D-30 | **Deterministic screen (no Claude session).** Readings — GOOG $285.76 (2.6% since last), VIX 15.4 (-2.0pt since last), band unchanged (critical:21+), 20 adjacent event(s) tracked, new in corridor since last pulse: `pce-2027-01-28`, `uk-public-sector-finances-2027-01-22` (recorded, not assessed). Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-31 |

**Rules.** Rows append only — editing a past row is falsification. Keep a row terse (the lint
notes any row past ~1,200 chars): it is a note to the next session, not an essay, and a stance
*change* earns its sentence in the Stance section with the row as its receipt. The adjacency sweep (peer
prints · macro surprises · VIX regime · geopolitical · event tape; see EVENT-RESEARCH.md) runs in
every row; a dated adjacent event found **inside the research horizon**
(`assessment-cadence.json`'s `horizon`: nothing past `maxDaysOut`, and past `allImpactsWithinDays`
only critical/high) gets proposed as a new
`src/domain/market-events/proposals/<id>.from-<this-event-id>.json` (`status: "estimate"`) in the
same PR — your own file, never another event's canonical one (#1717). One past the horizon is named
in the row instead (#2946): it can never become due, so a calendar file for it is clutter, while
prose in a row is free. Close-out fills `## Outcome` below from re-run instrument data (cache busted
first), never from memory. After that the assessment is closed; the doc reopens only to score a
registered forward test whose `Score by` has arrived (`forward-test-due`).

**Last assessed:** 2026-12-10
<!-- probe-ref: {"symbols":{"GOOG":278.59},"vix":20.73,"daysBand":"critical:21+","adjacentIds":["amzn-2027-01-28-print","boj-decision-2027-01-22","boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","ism-manufacturing-2027-02-01","japan-cpi-2027-01-22","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01","uk-retail-sales-2027-01-22"],"adjacentStrongIds":[],"screenStreak":1} -->

**Last assessed:** 2026-12-13
<!-- probe-ref: {"symbols":{"GOOG":264.8},"vix":23.25,"daysBand":"critical:21+","adjacentIds":["amzn-2027-01-28-print","boj-decision-2027-01-22","boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","ism-manufacturing-2027-02-01","japan-cpi-2027-01-22","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01","uk-retail-sales-2027-01-22"],"adjacentStrongIds":[],"screenStreak":2} -->

**Last assessed:** 2026-12-16
<!-- probe-ref: {"symbols":{"GOOG":258.92},"vix":25.4,"daysBand":"critical:21+","adjacentIds":["amzn-2027-01-28-print","boj-decision-2027-01-22","boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","ism-manufacturing-2027-02-01","japan-cpi-2027-01-22","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01","uk-retail-sales-2027-01-22"],"adjacentStrongIds":[],"screenStreak":0,"blocked":[{"url":"https://abc.xyz/investor/events/","status":"403","at":"2026-12-16"}]} -->

**Last assessed:** 2026-12-19
<!-- probe-ref: {"symbols":{"GOOG":278.61},"vix":17.39,"daysBand":"critical:21+","adjacentIds":["amzn-2027-01-28-print","boj-decision-2027-01-22","boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","ism-manufacturing-2027-02-01","japan-cpi-2027-01-22","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01","uk-retail-sales-2027-01-22"],"adjacentStrongIds":[],"screenStreak":0,"blocked":[{"url":"https://abc.xyz/investor/events/","status":"403","at":"2026-12-19"}]} -->

**Last assessed:** 2026-12-28
<!-- probe-ref: {"symbols":{"GOOG":285.76},"vix":15.43,"daysBand":"critical:21+","adjacentIds":["amzn-2027-01-28-print","boj-decision-2027-01-22","boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","ism-manufacturing-2027-02-01","japan-cpi-2027-01-22","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","pce-2027-01-28","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01","uk-public-sector-finances-2027-01-22","uk-retail-sales-2027-01-22"],"adjacentStrongIds":[],"screenStreak":1} -->
