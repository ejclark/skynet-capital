# AMZN earnings print (Q4 2026) — amzn-2027-01-28-print

**Kind:** earnings · **Date:** 2027-01-28 (estimate, EST: auto cadence — 13 weeks after the 2026-10-29 print; unconfirmed; likelier **2027-02-04**, see below) · **Impact:** critical
**Last assessed:** 2026-12-07
<!-- probe-ref: {"symbols":{"AMZN":254.52},"vix":21.67,"daysBand":"critical:21+","adjacentIds":["boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","goog-2027-01-27-print","ism-manufacturing-2027-02-01","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01"],"adjacentStrongIds":[],"screenStreak":0,"blocked":[]} -->

## At a glance

**TL;DR.** Same answer as the last AMZN print, with a date caveat: **no positioning into this print, and be
flat across the print night.** The one pre-print edge was killed in the sweep and a fresh run on 87 prints still
shows nothing (modern-era run-up p=0.84 against its own base rate). What the print does carry is a big
overnight move: 8 of AMZN's last 12 gaps were ≥4% either way (range −9.0% to +12.5%). This one also guides
2027 capex, which is the print that cost AMZN −9.0% the last time (2026-02-05). **The date is an estimate and
probably wrong by a week:** Amazon's Q4 print has landed 14 weeks after Q3 three years running, which points to
**Thu 2027-02-04**, not 01-28. Until Amazon's own IR notice (~mid-January), the flat-by rule keys to the
earliest plausible day, 2027-01-28.

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today | **Stand aside** | High | No surviving pre-print edge; date unconfirmed at D-52 | ≥3 new prints clearing a base-rate + peer control for the gap family |
| This week | **Nothing to do** | High | Nothing dated until the January corridor; re:Invent (12-08 score-by) is another event's | n/a — no AMZN-specific catalyst this week |
| This month | **Watch the IR date notice (expected ~2027-01-14 to 01-21), don't trade it** | Medium | Q3's notice came 14 days out (2026-10-15 for 10-29); a notice that names 02-04 fixes the corridor | Notice naming a date ≤ **2027-01-28** (re-keys every window in this doc) |
| This quarter | **Flat across the print night (S2), E1 on any execution** | High | ±4% gaps are the median outcome, ±10% the tail, and no edge pays for them — a guard, not a bet | Nothing kills a no-alpha guard; only ≥3 repriced-regime prints revise it |

**Call:** wait until 2027-01-28

**Signals & conditions** — the buy/sell/hold triggers:

- **Buy signal:** no — carry nothing across the print; no pre-print run-up edge survives (S1 killed 2026-08-12).
- **Never** — carry unhedged AMZN exposure across the print night for the gap.
- **Watch (dated, all `estimate` unless noted)** — META **2027-01-20** · FOMC **2027-01-27** (same day as the MSFT/GOOG prints) · AMZN **01-28 or 02-04** · jobs **2027-02-05**, `confirmed` (BLS), the reaction day if the print is 02-04.
- **The narrative tell** — the 2027 capex number. Q3 left 2026 at about $220B; a 2027 figure read as a liability is what hit the stock on 2026-02-05.
- **Zero-size observation only** — S3 (fade the reaction-day open): the rule dies if the reaction day closes green on 2 of 3 prints. Q3 was green (open→close +3.36%); a green Q4 reaction day kills it.

## Initial research

**The question.** AMZN's Q4 2026 print is ~52 days out (date **estimate**). After a Q3 that delivered AWS
+39% against a −4.6% gap, what is likely to happen into and around it, and which house playbooks apply?

**One-line verdict.** Guards only: S2 + E1 apply with full force; every alpha-shaped AMZN play stays dead.

### Method

- `npm run research:dossier -- AMZN` — house stance, bot pairs, open forward tests, kill list.
- `earnings-cycle.mjs AMZN --bench QQQ --peers MSFT,GOOG,META` on a busted cache: **87 prints**, newest 2026-10-29
  (the study's SEC event list has caught up since the Q3 close-out), 16 in the modern era (2023+).
- `intraday-edges.mjs AMZN`: 721 sessions, 2024-01-09 .. 2026-12-04.
- Print dates from SEC EDGAR (`data.sec.gov/submissions/CIK0001018724.json`, fetched direct 2026-12-07): every
  8-K Item 2.02 filing date. Last-12-print reactions computed by hand from Yahoo daily bars (D close → D+1 open/close).
- Search sweep (headlines only, no page fetched — secondary, `NEWS:`). Nothing was blocked.

### Leg 1 — the date is probably 2027-02-04, not 01-28 (SUPPORTED, primary)

The calendar entry is `EST: auto cadence`, 13 weeks after the last print. EDGAR's Item 2.02 8-Ks say Q4 runs a
week longer than that: **2024-02-01**, **2025-02-06**, **2026-02-05** — each exactly 98 days (14 weeks) after the
preceding Q3 print (2023-10-26, 2024-10-31, 2025-10-30), all Thursdays after the close. The other three quarters
run 13 weeks. 2026-10-29 + 98 days = **Thu 2027-02-04**. The entry's own window (**01-21 → 02-11**) contains it.
I did not touch the earnings-calendar entry (lane rule); the point is for the next sessions: expect Amazon's IR
notice to settle it, and read every window below off the *notice*, not off 01-28.

Why it matters beyond the date: on 02-04 the reaction day is **Fri 2027-02-05 = the January jobs report with the
annual benchmark revision** (`jobs-2027-02-05`, BLS `confirmed`, high impact), and the print night shares a day
with the BoE and ECB decisions (both `estimate`). A 01-28 print instead lands the day after the FOMC (01-27, `estimate`).

### Leg 2 — no pre-print edge (SUPPORTED: nothing to trade)

Modern-era run-up D-5→D mean **+0.79%**, win 75%; D-20→D mean +3.91% vs the era's own every-20-day base of
+2.43% — **P(9/16 | base rate) = 0.84, NOT SIGNIFICANT**. Peers show the same drift on AMZN's windows (MSFT
+3.19%, GOOG +3.41%, META +4.38%), so it is a sector/bull-market drift, not an earnings effect. The Q3 run-up
was −1.79% (D-20) and would have lost. S1 stays killed (`multi-symbol-sweep.md`); S4 stays killed.

### Leg 3 — the gap is big, and the Q4 print is the capex-guide print (SUPPORTED)

Last 12 AMZN prints, D close → D+1 open (Yahoo daily bars): **+6.2, +3.8, −9.4, +6.8, −2.7, +0.7, −7.2, +12.2,
−9.0, +3.9, +12.5, −4.6%**. Eight of twelve are ≥4% in size, and the two Q4 prints with a large move went opposite
ways (2024-02-01 +6.2%, 2026-02-05 −9.0%). Study stats, modern era (n=16): gap mean +1.22%, **p10 −7.22%, p90
+12.22%**, win 56%; reaction-session fade (open→close) mean −0.16%, win 38%.

**Q4 is the print that sets the next year's capex.** At the 2026-02-05 print Amazon guided about **$200B** of 2026
capex and the stock fell −8.98% on the gap (headline-level: Yahoo Finance "capex shock sends amazon lower"; Nasdaq.com
"$200B capex"; searched 2026-12-07, not fetched). Q3 left 2026 at about **$220B** (8-K Ex. 99.1, per the Q3
ledger), trailing-twelve-month FCF **−$42.4B**, and a Q4 guide of sales $240–247B / operating income $28.5–33.5B.
The 2027 capex number is therefore the print's main uncertainty; the tell is whether it arrives as AI conviction
or as a cash-flow liability. Single-night tails of ±10% are not a one-off.

### Leg 4 — reaction day: S3 and E1 (MIXED; one new data point)

Q3's reaction day now has a final close (the Q3 close-out was provisional): gap **−4.61%** ($243.79→$232.54),
open→close **+3.36%**, close-to-close **−1.41%** vs QQQ **−3.47%** (+2.06 pts excess), and AMZN closed **+7.9% over
the next five sessions** (240.35 → ~259, Yahoo daily bars). S3 (fade the reaction-day open) therefore recorded a
**green** reaction day on Q3. E1 (defer the open) held again: the first hour carries 30.5% of the day's volatility
(`intraday-edges`, 09:30 bar). Intraday strategies remain dominated by buy-and-hold net of 5 bps/side (breakout
Sharpe −2.29, fade −0.43, vs +0.71).

### Leg 5 — the tape into the print (CONTEXT)

AMZN **254.52** on 2026-12-04 (down from 266.03 on 11-04; 254.60 at the 10-28 pre-print close — flat since). QQQ
**654.41**, −9.8% from its 10-28 close of 725.61; **VIX 21.67**. The market had a hard AI-led leg down on **11-05**:
QQQ −6.5% (692.0→647.0), VIX 16.6→**28.2**, an eight-month high (Reuters via Kitco, "Wall Street fear gauge jumps most
since Liberation Day as AI trade stumbles", 2026-11-05 — headline snippet, not fetched; the cause attributed there
is a midterm result fanning fears of a slower AI build-out). AMZN fell only −2.2% that day (266.0→260.2) and has
held since. That relative strength is the one thing I would not extrapolate: it is two weeks of tape.

### What the house will do

- **Flat across the print night (S2)** sized to the measured ±10% tails; **E1** on any execution around the open.
- **No pre-print position**, no post-print dip-buy: the sweep's dip study already found a drop alone is not an edge.
- A put-selling playbook that wants this name must clear the same bar as anyone: no entry on the print night.

### Honest limits

- **The date is an estimate.** I read three EDGAR dates and a 14-week pattern; Amazon has not announced, and a
  one-off schedule change (a new CFO date, a conflict with the FOMC week) would break it.
- The reaction table is hand-computed from Yahoo daily bars, 12 prints; the instrument's own n=16 stats are the
  citable ones. **Street consensus for Q4 was not read** — no beat/miss claim is made, and none is available to me
  this far out; the search sweep found no Q4-2026 preview.
- I did not research why the market broke on 11-05 beyond one headline; the AI-capex narrative is the live variable and
  would be re-read at the first pulse that sits near the peers' January prints (META est. 01-20, MSFT/GOOG est. 01-27).
- No new dated adjacent event: every date here (FOMC, peers' prints, jobs, BoE/ECB, Treasury 7y) is already on the calendar
  (`event-scan.mjs --on-date` for 01-28, 02-04 and 02-05). Nothing is proposed.

## Stance & kill switches

**Stance (date: estimate).** No positioning into this print at any horizon. AMZN carries no surviving pre-print
edge, and the print carries ±4–12% overnight moves. S2 is a flat-across-the-night guard and E1 defers the open.
Because the date is an **estimate** (likely 02-04, point estimate 01-28), the flat-by rule keys to the earliest
plausible day, 2027-01-28, until Amazon's notice names a date; then every window re-keys to the notice. The
event-shaped watch items are (a) the IR notice, (b) the peers' January prints and their capex guides, (c) the
2027 capex number itself.

**Kill switches.** The no-positioning stance dies only on ≥3 new prints clearing a base-rate + peer control for the
gap family — never an in-window rally. S2 has no kill switch. The S3 lean (zero size) dies if the reaction day
closes green on 2 of the 3 prints: Q3 was print 1 (green), so a green Q4 reaction day kills it. The date claim is killed by
an IR notice naming anything but 2027-02-04 (it is registered below as a forward test).

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-12-07 | 52 | **Initial research.** Date read from EDGAR: Q4 prints run 14 weeks after Q3 (2024-02-01, 2025-02-06, 2026-02-05), so the likely print is **02-04**, not the 01-28 estimate. Instruments rerun on 87 prints: run-up p=0.84 (no edge), modern gap p10 −7.22% / p90 +12.22%, 8 of the last 12 gaps ≥4%. Q3 reaction day finalized: gap −4.61%, open→close +3.36%, close −1.41% vs QQQ −3.47%. Adjacency: no peer print since Q3; QQQ −9.8% from 10-28 with an AI-led VIX spike to 28.2 on 11-05, VIX now 21.67; no macro surprise read (not material this far out); no new adjacent event (all dated neighbours already tracked). Conviction proposals: none. Declared intents: none. Registered FT-amzn-2027-01-28-print-1 and -2. | New: initial stance (no positioning; flat across). | 2026-12-10 (critical band 21+: every 3 days) |
| 2026-12-10 | D-49 | **Deterministic screen (no Claude session).** Readings — AMZN $257.55 (1.2% since last), VIX 20.7 (-0.9pt since last), band unchanged (critical:21+), 15 adjacent event(s) tracked. Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-13 |
| 2026-12-13 | D-46 | **Deterministic screen (no Claude session).** Readings — AMZN $252.39 (-2.0% since last), VIX 23.3 (+2.5pt since last), band unchanged (critical:21+), 15 adjacent event(s) tracked. Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-16 |
| 2026-12-16 | D-43 | **Full pulse** (the screen's 3-in-a-row staleness ceiling; screens had read AMZN $257.55 then $252.39). AMZN **$250.87** (12-15 close; −1.4% vs 12-04's 254.52, −0.9% on the week) while QQQ fell **−4.3%** (654.41→626.53), MSFT −6.2%, GOOG −8.1%, META +5.1% (Yahoo daily bars). VIX **25.40** (21.67 at the initial row; 26.23 peak on 12-10). **Macro:** Fed hiked 25bp to 4.00–4.25% on 12-09 (12–0) with the 2027 median at 4.6%, and CPI 12-10 printed in line (−0.1% / core +0.2%) per the house close-outs ([fomc](fomc-2026-12-09.md), [cpi](cpi-2026-12-10.md)); the rout that day (indexes ~−3%) is press-relayed as AI-financing fears (Reuters syndicated, snippets only, not fetched). **Peer/event-specific:** no MSFT/GOOG/META print since Q3; AVGO printed 12-09 (beat, +1.99% reaction). **New primary fact:** an 8-K (SEC EDGAR, filed 2026-12-04, accession 0001104659-26-134848) says AMZN completed **$13.0B of 0.75% convertible senior notes due 2030** on 12-04 (net ≈$12.96B) — fresh funding for the capex the Q4 guide will resize; it is context, not a new edge. EDGAR shows no Item 2.02 or date notice yet; no search found a Q4-2026 preview. Date call unchanged (02-04 likelier; FT-1 open). Conviction proposals: none. Declared intents: none. Adjacency: no new dated event inside the horizon (`--on-date` 01-28, 02-04 re-read; BoE/ECB 02-04 already tracked); nothing past the horizon worth naming. | — (no change: stand aside; flat across the print night, E1; flat-by keyed to 2027-01-28 until the IR notice) | 2026-12-19 (critical band 21+: every 3 days) |
| 2026-12-19 | D-40 | **Full pulse (`interval-elapsed`).** Readings (12-18 closes, Yahoo chart bars) — AMZN **$264.38** (+3.9% vs 12-04's 254.52, +5.4% vs 12-15's 250.87), QQQ **677.90** (+8.2% in three sessions, +3.6% vs 12-04), VIX **17.39** (25.40 on 12-15; 21.67 at the initial row), band critical:21+. Peers vs 12-04: MSFT $452.15 (+0.5%), GOOG $278.61 (−1.1%), META $712.46 (+13.9%). **Cause of the 12-17/18 rebound not established** (searches found only a 12-16 chip rebound and a Trump–Xi chip-cooperation report, secondary press; one undated Amazon Autos UK item does not match the size of the move). AMZN's capex-funding 8-K (12-04, $13.0B converts) is the latest filing of substance; EDGAR shows no Item 2.02 or date notice (latest are Form 4s), so the date call is unchanged (02-04 likelier, FT-1 open). Peers: no MSFT/GOOG/META print. Macro: no new US release read at the primary since 12-16. Conviction proposals: none (`[]`). Declared intents: none (`[]`). Adjacency: `--on-date` 01-28 and 02-04 re-read, all neighbours already tracked; nothing proposed; nothing past the horizon worth naming. | — (no change: stand aside; flat across the print night, E1; flat-by keyed to 2027-01-28 until the IR notice; the VIX fall removes the 12-16 caution, nothing to act on, estimate) | 2026-12-22 (critical band 21+: every 3 days) |
| 2026-12-28 | D-31 | **Deterministic screen (no Claude session).** Readings — AMZN $274.04 (3.7% since last), VIX 15.4 (-2.0pt since last), band unchanged (critical:21+), 16 adjacent event(s) tracked, new in corridor since last pulse: `pce-2027-01-28` (recorded, not assessed). Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-31 |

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
<!-- probe-ref: {"symbols":{"AMZN":257.55},"vix":20.73,"daysBand":"critical:21+","adjacentIds":["boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","goog-2027-01-27-print","ism-manufacturing-2027-02-01","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01"],"adjacentStrongIds":[],"screenStreak":1} -->

**Last assessed:** 2026-12-13
<!-- probe-ref: {"symbols":{"AMZN":252.39},"vix":23.25,"daysBand":"critical:21+","adjacentIds":["boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","goog-2027-01-27-print","ism-manufacturing-2027-02-01","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01"],"adjacentStrongIds":[],"screenStreak":2} -->

**Last assessed:** 2026-12-16
<!-- probe-ref: {"symbols":{"AMZN":250.87},"vix":25.4,"daysBand":"critical:21+","adjacentIds":["boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","goog-2027-01-27-print","ism-manufacturing-2027-02-01","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01"],"adjacentStrongIds":[],"screenStreak":0,"blocked":[]} -->

**Last assessed:** 2026-12-19
<!-- probe-ref: {"symbols":{"AMZN":264.38},"vix":17.39,"daysBand":"critical:21+","adjacentIds":["boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","goog-2027-01-27-print","ism-manufacturing-2027-02-01","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01"],"adjacentStrongIds":[],"screenStreak":0,"blocked":[]} -->

**Last assessed:** 2026-12-28
<!-- probe-ref: {"symbols":{"AMZN":274.04},"vix":15.43,"daysBand":"critical:21+","adjacentIds":["boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","goog-2027-01-27-print","ism-manufacturing-2027-02-01","japan-cpi-tokyo-flash-2027-01-29","msft-2027-01-27-print","norway-gpfg-bond-expert-group-2027-01-25","pce-2027-01-28","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01"],"adjacentStrongIds":[],"screenStreak":1} -->
