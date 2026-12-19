# META earnings print — meta-2027-01-20-print

**Kind:** earnings · **Date:** 2027-01-20 (estimate, EST: auto cadence — 13 weeks after the 2026-10-21 print; unconfirmed) · **Impact:** critical
**Last assessed:** 2026-12-07
<!-- probe-ref: {"symbols":{"META":625.7},"vix":21.67,"daysBand":"critical:21+","adjacentIds":["boj-decision-2027-01-22","fomc-blackout-start-2027-01-16","japan-cpi-2027-01-22","mlk-market-closure-2027-01-18","norway-gpfg-bond-expert-group-2027-01-25","opex-2027-01-15","tic-monthly-2027-01-19","treasury-10y-tips-2027-01-21","treasury-20y-bond-2027-01-20","treasury-2y-note-2027-01-25","treasury-coupon-announcement-2027-01-21","uk-cpi-2027-01-20","uk-gdp-monthly-2027-01-15","uk-labour-market-2027-01-19","uk-ppi-2027-01-20","uk-retail-sales-2027-01-22","vix-expiration-2027-01-20","wef-davos-annual-meeting-2027-01-18"],"adjacentStrongIds":[],"screenStreak":0,"blocked":[]} -->

## At a glance

**TL;DR.** Stand aside and flat by the earliest plausible date. **The 2027-01-20 date is an arithmetic
guess (`estimate`), not an announcement**: it is 13 weeks after the 10-21 print, but the one Q4 date
read first-hand is **2026-01-28** (IR release of 2026-01-14), and the three peers' own January prints
are estimated for 01-27/01-28. Until IR names a date, the print could sit anywhere in the calendar
window **01-13 → 02-03**, so the guard (flat by the close before the earliest candidate) is **2027-01-19**.
The measured record gives no META-specific edge to pay for the tail: the modern-era overnight gap
deciles are **−10.18% / +16.42%**, the pre-print run-up fails its own control (P=**0.4030**), and the
last print (10-21) beat revenue and guide and still fell **−6.98%** on the capex read. The new fact
since that print is the tape: META is **$625.70** (12-04), about **−0.8%** since the 10-26 close while
QQQ is **−8.1%**, so the stock has held up better than the index into a print the street already
treats as a capex-guide event (JPMorgan, secondary: 2027 capex **$255B** vs ~**$210B** consensus).

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today | **Stand aside** | High | No META-specific edge survived the red team or the re-run, and the print date is unconfirmed (`estimate`) | ≥3 new prints showing a repriced gap regime (the kill list's only stated bar) |
| This week | **Nothing to do** | High | No dated META catalyst before the IR date announcement, expected roughly 01-06 → 01-19 | IR names a date earlier than **2027-01-19**, which would move the flat-by |
| This month | **Flat by the close before the earliest candidate date — 2027-01-19 — and keep the corridor flat until IR confirms** | Medium | A wrong date in either direction costs more than the guard does: a 01-20 print and a 01-28 print are 6 sessions apart, and the later one lands the day after the FOMC decision (`estimate`) | IR announces **2027-01-28**, which releases the guard to D-1 (01-27) |
| This quarter | **S2 and E1 only — no directional position through the Q4 print and the 2027 capex guide** | High | Reaction is driven by spending and free cash flow, not by the EPS line; the options market under-priced the last print, and nothing in the post-print drift has a stable sign | A later print's D+1→D+21 move clears the modern-era p90 (**+3.96%** vs QQQ) or breaches its p10 (**−5.02%**) on a META-specific cause |

**Call:** wait until 2027-01-20

**Signals & conditions** — the buy/sell/hold triggers:

- **Buy signal:** no — no directional position into an `estimate`-dated, capex-driven print; the measured gap deciles are −10.18% / +16.42%.
- **Date (`estimate`):** IR names the Q4 2026 date, expected **2027-01-06 → 01-19** (the last two announcements ran 9 and 14 days ahead); until then flat by **01-19**.
- **Never** — treat the cadence arithmetic as a date: the same method put the last print on 10-28 (aggregators) when IR said 10-21.
- **Never** — read a headline EPS beat or miss without the capex and free-cash-flow line next to it; 10-21 had a revenue-and-guide beat sold on spending.
- **Watch (dated)** — IR date release · **2027-01-16** FOMC blackout opens · **2027-01-26/27** FOMC (`estimate`) · peers MSFT/GOOG **01-27**, AMZN **01-28** (all `estimate`) · registered as **FT-meta-2027-01-20-print-1**, scored **2027-01-21**.
- **If shorting unblocks** — S3 mega-cap fade activates on MSFT first; META only as a lean, never at MSFT sizing.

## Initial research

**The question, plainly.** META reports Q4 and full-year 2026 on an `estimate`-dated **2027-01-20**.
What is likely to happen, how will the market react, and do any house playbooks apply — given the
sweep killed most META-shaped alpha on 2026-08-12 and the last print (10-21) is already scored?

**One-line verdict:** No directional edge. This is a guard-rails event (S2 flat-by-print, E1
execution discipline), with the **date** as the open uncertainty and the **2027 capex guide** as the
reaction driver.

**Method.** `npm run research:dossier -- META` first (current stance none for this event; one open
legacy forward test naming META, `FT-34`, score by 2027-01-29, not duplicated here; kill-list entries
read). Caches busted, then `earnings-cycle.mjs META --bench QQQ --peers GOOG,MSFT,AMZN` (**58 prints,
2012-07-26 → 2026-10-21**, price history through 2026-12-04) and `intraday-edges.mjs META`
(**718 sessions**, 2024-01-09 → 2026-12-04), both on 2026-12-07. The earnings list now includes the
10-21 print the 10-27 close-out found missing, so no figure below is hand-derived. Sourced web
research for the date, the street's 2027 capex number and the tape. Prior ledger:
[`meta-2026-10-28-print.md`](meta-2026-10-28-print.md).

### Leg 1 — the date is 2027-01-20 · **MIXED (unconfirmed)**

- The calendar entry is `EST: auto cadence — 13 weeks after the 2026-10-21 print`, window **01-13 → 02-03**.
- First-hand IR read (WebFetch, 2026-12-07): *"Meta to Announce Fourth Quarter and Full Year 2025
  Results"* was published **2026-01-14** for **Wed 2026-01-28 after the close**, call 1:30pm PT. That is
  the Q4 slot a year ago, a full week later than the cadence arithmetic gives.
- Meta's IR events page (read 2026-12-07) says only "Stay tuned for upcoming events"; no Q4 2026 release
  is announced yet (`estimate` stays).
- One Q4 data point is not a base rate. FT-1 registers the narrow bet (IR names a date after 01-20) so the
  tape, not this paragraph, settles it.

### Leg 2 — a pre-print run-up is tradeable · **REFUTED**

Modern era (2023–2026, n=16): D-20 → D mean **+4.15%**, win **69%**. Control 1: against the era's own
every-20-day base rate (mean 3.75%, win 62%), P(11/16 positive) = **0.4030**, not significant. Control 4:
peers over META's own windows run as hard or harder — GOOG **75%**, MSFT **81%**, AMZN **63%** — so it is a
sector-seasonal drift, not META. Same verdict as the 10-28 ledger's S1.

### Leg 3 — the overnight gap can be captured · **REFUTED (kill list)**

Modern gap deciles: **p10 −10.18% / p90 +16.42%** (n=16; the 10-21 print's −3.04% gap moved the p10
from the −10.98% in the prior ledger by interpolation, not by a regime change). Reaction-day fade
(open → close) p10 **−4.07%**, mean −0.71%, win 31%, against a 0.05% ordinary-session mean. The
"META gap-capture" entry on the kill list in
[`multi-symbol-sweep.md`](../multi-symbol-sweep.md) stands: it re-opens only on ≥3 new prints showing a
repriced gap regime, and one print since is ordinary on the gap.

### Leg 4 — the spending read drives the reaction, not the EPS line · **MIXED (n=2)**

The 10-21 print: revenue **$64.60B** vs the $61–64B guide, Q4 guide **$73–76B**, capex **$135–145B**; after-hours
printed up, the stock closed **−6.98%** on D+1 and **−9.60%** by D+3 (own close-out, secondary sources).
The July print was the same shape (−9.6% after hours). Two prints, one mechanism, both sold on spending.
For the next print the street number to beat is a 2027 capex figure: JPMorgan's Doug Anmuth expects
**$255B**, about **$45B above the ~$210B consensus**, and cut his target from $940 to $775 (`NEWS:`
tikr.com, page "last updated Nov 30, 2026"; one secondary, not checked against the note itself).
Meta is expected to lay out its 2027 budget on this call. A guide near the consensus could read as relief
and one near $255B as a free-cash-flow problem — an observation about the risk, not a lean.

### Leg 5 — the post-print window carries a drift · **REFUTED as an edge**

D+1 → D+21 vs QQQ: ALL-era mean **−1.85%**, win **40%**; modern-era mean **−1.05%**, median **+0.11%**,
p10/p90 **−5.02% / +3.96%**. The mean and median disagree in sign inside a distribution many times wider
than either, so there is no stable direction to position on. The July print's window (FT-4) found the
same: 92% of the move was the index.

### Intraday shape (E1)

Over 718 sessions the only positive segment is overnight (**+0.141%/day**, win 56%); the first hour
(09:30) carries **32%** of the day's volatility. Every timing strategy tested is below buy-and-hold net
of 5 bps/side (Sharpe 0.69); hold-overnight-only returns +0.041%/day net against +0.109%. So the
execution guidance stands: avoid the open on the reaction day, and nothing here is a standalone entry.

### What the tape says since the last print (`NEWS:`/Yahoo daily bars, 2026-12-07)

| | META | QQQ | VIX |
|---|---|---|---|
| 10-26 close (D+3 of the last print) | $630.56 | $712.20 | 18.39 |
| 12-04 close | **$625.70** | **$654.41** | **21.67** |
| change | **−0.8%** | **−8.1%** | +3.3 pts |

- On **12-04** QQQ fell **−2.6%** (672.16 → 654.41) and VIX jumped 18.46 → 21.67; META moved **−0.3%**.
- META is **~20.8% below** its $790.00 record close (2025-08-12). The 10-21 close was $697.52; the stock
  is −10.3% from there, against −9.8% for QQQ.

### What plays the conditions support

None directional. S2 (flat by the print) and E1 (execution discipline) only. The pair table lists one
bot pair on META (SAURON, not studied); nothing in this research changes it.

### Honest limits

- The date is `estimate`; every "flat by" date moves with the IR release.
- One primary Q4 date read, one secondary analyst figure for 2027 capex, no implied-move quote (the
  option market is not quotable from the sources here at D-44).
- Peer outcomes after 10-21 (MSFT, GOOG, AMZN) and the AVGO 12-02 print were not re-read this session;
  the adjacency sweep below records that rather than inferring them.
- The VIX regime is higher than at the last print (21.67 vs 16.68 on 10-21), which makes any
  options-shaped play on this name more expensive.

## Stance & kill switches

**Stand aside; flat by 2027-01-19 (`estimate`), moved by IR.** Each line carries the date's label:

- **Date (`estimate`).** The cadence arithmetic gives 01-20; the last Q4 slot was 01-28. Kill switch: IR
  names the date. If it is **01-28**, the guard releases to the close of **01-27** and the corridor
  widens to include the FOMC decision day (`estimate`, 01-27) and the peers' prints; if it is **01-20 or
  earlier**, the guard stays or moves earlier.
- **No directional position** through the print. Kill switch: ≥3 new prints showing a repriced gap regime.
- **The 2027 capex guide is the reaction driver.** Kill switch: a print where the stock moves on EPS with
  capex in line — one such print would make leg 4 MIXED→REFUTED.
- **If shorting unblocks,** S3 applies to MSFT first; META only as a direction lean.

Registered forward test: **FT-meta-2027-01-20-print-1** (IR names a Q4 date later than 2027-01-20),
score by **2027-01-21**, in [`../forward-tests/meta-2027-01-20-print.md`](../forward-tests/meta-2027-01-20-print.md).

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-12-07 | D-44 | Initial research banked; both instruments re-run cold (58 prints through 2026-10-21; 718 sessions). Date (`estimate`): IR events page lists nothing; last Q4 date was IR-announced 2026-01-14 for 01-28, so 01-20 may be a week early. Conviction proposals: none; declared intents: none (both checked). Adjacency: peers' January prints MSFT/GOOG 01-27, AMZN 01-28 are `estimate`; no new peer print since 10-29 re-read (not swept this session); AVGO 12-02 print result not re-read. Macro: FOMC 01-26/27 (`estimate`), blackout opens 01-16; no CPI/jobs surprise re-read. VIX 21.67 (12-04), up from 18.46 on 12-03 (+3.2 pts in a day), vs 16.68 on 10-21. Geopolitical/policy: none read touching META beyond the capex-financing note (JPMorgan, secondary). Event tape (`NEWS:`): 2027 capex consensus ~$210B vs JPMorgan $255B; META −0.8% vs QQQ −8.1% since 10-26; no implied move quotable. Beyond the horizon, nothing proposed. | — (stance set) | 2026-12-10 (critical, 21+d band: every 3d) |
| 2026-12-10 | D-41 | **Deterministic screen (no Claude session).** Readings — META $651.17 (4.1% since last), VIX 20.7 (-0.9pt since last), band unchanged (critical:21+), 18 adjacent event(s) tracked. Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-13 |
| 2026-12-13 | D-38 | Date (`estimate`): IR still names no Q4 2026 date (WebFetch of the IR news page returned an empty shell; search finds only the 2026-01-14 release for 01-28); FT-1 stays open to 01-21. Tape (Yahoo daily bars, 12-11 close): META **$687.34**, **+5.9%** on 12-11 alone and **+9.9%** since the 12-04 reference ($625.70); QQQ **$640.57** (−2.1% on the same span); VIX **23.25** (26.23 on 12-10). Cause of META's 12-11 jump not found in sources read, so none is claimed. Peers 12-04→12-11: MSFT 450.00→439.91, GOOG 281.75→264.80, AMZN 254.52→252.39 (all down; no peer print, their Jan dates still `estimate`); AVGO 317.18→350.80 (+8.7% on 12-11; its 12-09 print was closed out 12-11, `+1.99%` reaction day). Macro: FOMC 12-09 and CPI 12-10 (in line, −0.1% headline / core +0.2%) passed; QQQ −3.23% and VIX +5.5 pts on CPI day, ledger puts the cause on AI-financing fears, not the print. Geopolitical/policy: none read touching META. Conviction proposals: none; declared intents: none (both checked). Beyond the horizon, nothing proposed; nothing new inside it. The stock now trades +9.9% above the reference with no new META-specific fact, which does not move the stand-aside call or the 01-19 guard. | — (stance holds) | 2026-12-16 (critical, 21+d band: every 3d) |
| 2026-12-16 | D-35 | **Deterministic screen (no Claude session).** Readings — META $657.72 (-4.3% since last), VIX 25.4 (+2.1pt since last), band unchanged (critical:21+), 18 adjacent event(s) tracked. Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-19 |
| 2026-12-19 | D-32 | Date (`estimate`): IR still names no Q4 2026 date (IR news page loads as an empty shell; search finds only the 2026-01-14 release for 01-28); FT-1 stays open to 01-21. Tape (Yahoo daily bars, 12-18 close): META **$712.46**, **+8.3%** since 12-15 ($657.72) and **+13.9%** on the 12-04 reference ($625.70), still **~9.8%** under the $790.00 record; QQQ **$677.90** (+8.2% since 12-15); VIX **17.39** (25.40 on 12-15). Peers 12-18: MSFT 452.15, GOOG 278.61, AMZN 264.38, all up since 12-15; no peer print, Jan dates still `estimate`. Macro: no new CPI/FOMC print since 12-13; the 12-16/17/18 tech rally has conflicting press accounts (chips, US-China chip cooperation cited once), so no cause is claimed. Geopolitical/policy: none read touching META. Conviction proposals: none; declared intents: none (both checked). Adjacent ids unchanged (18); nothing new inside the horizon, nothing past it. A +13.9% rise with no META-specific fact and VIX back near the 10-21 level (16.68) leaves the stand-aside call and the 01-19 guard unchanged. | — (stance holds) | 2026-12-22 (critical, 21+d band: every 3d) |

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
<!-- probe-ref: {"symbols":{"META":651.17},"vix":20.73,"daysBand":"critical:21+","adjacentIds":["boj-decision-2027-01-22","fomc-blackout-start-2027-01-16","japan-cpi-2027-01-22","mlk-market-closure-2027-01-18","norway-gpfg-bond-expert-group-2027-01-25","opex-2027-01-15","tic-monthly-2027-01-19","treasury-10y-tips-2027-01-21","treasury-20y-bond-2027-01-20","treasury-2y-note-2027-01-25","treasury-coupon-announcement-2027-01-21","uk-cpi-2027-01-20","uk-gdp-monthly-2027-01-15","uk-labour-market-2027-01-19","uk-ppi-2027-01-20","uk-retail-sales-2027-01-22","vix-expiration-2027-01-20","wef-davos-annual-meeting-2027-01-18"],"adjacentStrongIds":[],"screenStreak":1} -->

**Last assessed:** 2026-12-13
<!-- probe-ref: {"symbols":{"META":687.34},"vix":23.25,"daysBand":"critical:21+","adjacentIds":["boj-decision-2027-01-22","fomc-blackout-start-2027-01-16","japan-cpi-2027-01-22","mlk-market-closure-2027-01-18","norway-gpfg-bond-expert-group-2027-01-25","opex-2027-01-15","tic-monthly-2027-01-19","treasury-10y-tips-2027-01-21","treasury-20y-bond-2027-01-20","treasury-2y-note-2027-01-25","treasury-coupon-announcement-2027-01-21","uk-cpi-2027-01-20","uk-gdp-monthly-2027-01-15","uk-labour-market-2027-01-19","uk-ppi-2027-01-20","uk-retail-sales-2027-01-22","vix-expiration-2027-01-20","wef-davos-annual-meeting-2027-01-18"],"adjacentStrongIds":[],"screenStreak":0,"blocked":[{"url":"https://investor.atmeta.com/investor-news/default.aspx","status":"empty-js-shell","at":"2026-12-13"}]} -->

**Last assessed:** 2026-12-16
<!-- probe-ref: {"symbols":{"META":657.72},"vix":25.4,"daysBand":"critical:21+","adjacentIds":["boj-decision-2027-01-22","fomc-blackout-start-2027-01-16","japan-cpi-2027-01-22","mlk-market-closure-2027-01-18","norway-gpfg-bond-expert-group-2027-01-25","opex-2027-01-15","tic-monthly-2027-01-19","treasury-10y-tips-2027-01-21","treasury-20y-bond-2027-01-20","treasury-2y-note-2027-01-25","treasury-coupon-announcement-2027-01-21","uk-cpi-2027-01-20","uk-gdp-monthly-2027-01-15","uk-labour-market-2027-01-19","uk-ppi-2027-01-20","uk-retail-sales-2027-01-22","vix-expiration-2027-01-20","wef-davos-annual-meeting-2027-01-18"],"adjacentStrongIds":[],"screenStreak":1} -->

**Last assessed:** 2026-12-19
<!-- probe-ref: {"symbols":{"META":712.46},"vix":17.39,"daysBand":"critical:21+","adjacentIds":["boj-decision-2027-01-22","fomc-blackout-start-2027-01-16","japan-cpi-2027-01-22","mlk-market-closure-2027-01-18","norway-gpfg-bond-expert-group-2027-01-25","opex-2027-01-15","tic-monthly-2027-01-19","treasury-10y-tips-2027-01-21","treasury-20y-bond-2027-01-20","treasury-2y-note-2027-01-25","treasury-coupon-announcement-2027-01-21","uk-cpi-2027-01-20","uk-gdp-monthly-2027-01-15","uk-labour-market-2027-01-19","uk-ppi-2027-01-20","uk-retail-sales-2027-01-22","vix-expiration-2027-01-20","wef-davos-annual-meeting-2027-01-18"],"adjacentStrongIds":[],"screenStreak":0} -->
