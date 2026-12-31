# Eight-symbol sweep — the NVDA playbooks meet the rest of the roster

**Date:** 2026-08-12 · **Symbols:** MRVL, CRWV, AMZN, MSFT, GOOG, META, AVGO, AAPL
**Instruments:** [`earnings-cycle.mjs`](../../scripts/research/earnings-cycle.mjs) (SEC 8-K dates,
QQQ benchmark, sector-peer controls) + [`intraday-edges.mjs`](../../scripts/research/intraday-edges.mjs)
(hourly + 5-min, break-even slippage). Every symbol's study was independently red-teamed —
multiple-testing exposure, AI-beta confound, regime splits, date alignment, costs, small-n — and a
red-team kill overrides a researcher "fits." Predecessors: [`nvda-earnings-cycle.md`](nvda-earnings-cycle.md),
[`intraday-volatility.md`](intraday-volatility.md).

## The headline

**Every alpha-shaped claim across all eight symbols failed or wobbled under attack. Both
no-alpha claims survived on all eight.** S2 (never hold the print) and E1 (defer entries past the
open) are universal because they claim no edge — one removes a known-date variance bomb at ~zero
expected cost, the other avoids the day's most expensive microstructure for zero foregone drift.
The sweep's deployable set under current constraints is exactly: **two guard rules everywhere, one
small GOOG long, and a queue of registered zero-size forward-tests.** That hierarchy — risk rules
robust, alpha fragile — is the finding.

## The matrix — does each playbook travel beyond NVDA?

| Playbook | Travels? | Per-symbol verdicts |
|---|---|---|
| **S1** positioning bid (long D-20, flat D-5) | **No — NVDA-only.** | Killed on MRVL, CRWV, AMZN, MSFT, META, AAPL (fails binomial/base-rate/peer controls on each — e.g. AAPL's pre-print window *underperforms* its own base rate, p=0.80). Shape-inverted-but-insignificant on AVGO. Sole partial survivor GOOG needs a different exit (close of D, not D-5). |
| **S2** never hold the print | **Yes — all eight.** | Every print gap is a fat-tailed coin flip (±8–24% single-night tails). Both "the gap actually pays" objections died under attack (AVGO win 57% vs 56% ordinary-overnight base, p=0.567; META's +4.74% mean is t=1.69-fragile with a −24.3% p10 in the one bear era sampled). On META, label it bought insurance. |
| **E1** don't trade the open | **Yes — all eight, and QQQ itself.** | First ~hour carries 28–34% of daily volatility at ~zero drift everywhere — market-wide open-auction microstructure, immune to multiple testing because it claims no alpha. **Caveat:** on GOOG and AAPL the first hour carries most/all of the session's *return* — E1 stays a cost rule for non-urgent entries, never a systematic skip-the-open. |
| **S3** fade the reaction-day open | **Partially — it's a mega-cap software/ads class effect.** | Replicates event-locked on MSFT (59/87 red vs 49.2% base, **p=3.4e-4** — clears the ~0.001 family-corrected bar unaided, red-majority in all four eras, 10/10 red since 2024), GOOG (p=0.0014), META/AMZN (direction only). **Absent** on the semis (MRVL, AVGO) and AAPL. ~1/4 of NVDA's magnitude where it exists. Inert until shorting unblocks. |
| **S4** overnight-only | **No — beats buy-and-hold nowhere at realistic costs.** | The overnight/session split is the documented market-wide overnight anomaly (QQQ shows ~87% itself), not symbol edge. Fails *before* costs on MSFT; outright value-destroying on GOOG and AAPL (AAPL's overnight edge is exactly zero, t=−0.04). Keep only as structure: prefer close-side executions. Lone conditional case: CRWV ex-print-night carry, gated on MOC/MOO + measured slippage < ~13bps/side. |

## What survived — deployment, ranked

1. **S2 everywhere** (all eight + NVDA) — universal risk policy, not a bet. Removes known-date
   ±8–24% single-night tails at ~zero EV cost.
2. **E1 everywhere** — universal execution rule for *non-urgent* entries. On GOOG/AAPL an urgent
   or alpha-driven entry may still take the open; the rule is about not paying the widest spreads
   of the day for free.
3. **GOOG pre-print run-up hold** (long D-20 → **close of D**, still never holding the print) —
   the sweep's only surviving directional long. Pooled 37/43 prints positive, p=0.0008 vs the
   measured 63% base (degrading to 0.003–0.012 under overlapping-window base-rate uncertainty);
   excess and net-of-QQQ positive in all three eras. Deploy **small**: the evidence sits AT the
   corrected significance bar, not past it; size for the pooled −3.39% p10; attribution is partly
   mega-cap earnings-season seasonality, so never stack with other pre-print longs.
4. **Registered zero-size forward-tests** (predictions logged before outcomes): the semi late-week
   bid (MRVL/AVGO — Aug/Sep prints are observation #1), AAPL post-print drift (start at the Oct
   print), CRWV's 2026-08-11 print scoring (windows close ~Aug 19–26), META's stand-aside window
   (~Aug 27). Each carries a pre-stated kill switch.
5. **The blocked queue for Eric, evidence attached:** shorting unlock → mega-cap S3 fade (MSFT
   first, sized to the pooled −0.5%/event, not the possibly-lucky modern −1.13%); MOC/MOO +
   slippage instrumentation → CRWV overnight carry (kill line ~13bps/side realized).

## New playbook candidates (post-red-team status)

- **Mega-cap reaction-day fade** (S3 generalized) — MSFT strongest, GOOG, META/AMZN lean.
  *Deploy small on MSFT when shorting unblocks.* Genuine independent replication (different print
  calendars). Regime-bound: inverts pre-2013.
- **GOOG pre-print run-up hold** — deploy small now (above).
- **Semi late-week bid** (long close D-5 → close D on MRVL/AVGO — the window S1 declares dead
  money is where semis pay) — *shelved*: statistically indistinguishable from the battery's
  expected false positives (MRVL p=0.080, AVGO p=0.161), and on MRVL 8/14 of those windows
  contain NVDA's print, with NVDA-sympathy gaps supplying ~70% of the return — it is substantially
  a conditional NVDA-beat sympathy bet. Forward-test only.
- **Mega-cap post-print digestion vs QQQ** — *shelved as class hypothesis, killed per-symbol*:
  the apparent 4-symbol replication is illusory (windows overlap the same calendar days; QQQ is
  weighted in these very names). Requires a new registered overlap-aware study before any trade.
- **AAPL post-earnings drift** (long close D+1 → close D+11) — *shelved*: positive excess in all
  four eras but sign-only (p=0.0625 at best). Run the kill switch forward ~6 prints on paper.
- **CRWV overnight carry, ex-print nights** — *deploy_small when MOC/MOO lands*, paper-only,
  never represented as an edge over buy-and-hold (superiority is within one standard error);
  kill at ~13.4bps/side realized.

## Kill list — recorded so they are never re-proposed

- **"EWU closes up on the Dec-28 London-shut session, breaking an 8-of-8 down run (FT-sifma-uk-bond-market-closure-2026-12-28-3)"** — added 2026-12-31 from the
  [sifma-uk-bond-market-closure-2026-12-28 close-out](events/sifma-uk-bond-market-closure-2026-12-28.md). EWU closed **down** (46.49 vs 46.53, −0.09%), making the run 9 of 9.
  Do not read a direction off a calendar slot: the registered base rate was 51.7% and the slot is mined from 49 month-day slots. One observation, no effect claimed either way.

- **"The October 2026 m/m in the FHFA monthly is positive, registered at the regime's rate (4 of the last 6 months) (FT-fhfa-hpi-2026-12-29-2)"** — added 2026-12-31 from the
  [fhfa-hpi-2026-12-29 close-out](events/fhfa-hpi-2026-12-29.md). The print was **−0.6%** m/m (y/y +1.5%), the largest monthly decline in the six-reading window.
  Do not carry a positive-m/m base rate off a flat +0.08% median forward: a flat regime has a coin-flip sign and fat negative tails. One observation; the October-is-not-special refutation (p=0.8091) stands.

- **"The December 7-Year does not take more than 3.0pp above the year's Jan-Nov mean dealer share: the year-end balance-sheet story does not show up (FT-treasury-7y-note-2026-12-29-1)"** — added 2026-12-31 from the
  [treasury-7y-note-2026-12-29 close-out](events/treasury-7y-note-2026-12-29.md). The 12-29 sale printed **15.46%** dealer share against a 2026 Jan-Nov mean of **11.31%** (+4.16pp), with bid-to-cover **2.30** and high yield **4.985%**, announced a day early.
  Do not re-register a flat December dealer-share null at 75%; the line has now failed in 4 of 13 Decembers. One observation, and the curve residual was only +0.50bp, so the heavy takedown did not carry into 7s10s.

- **"The Texas services employment index stays below its 5.66 series mean at t+4 from a ≤1.0 reading (FT-dallas-fed-tssos-2026-12-29-2)"** — added 2026-12-30 from the
  [dallas-fed-tssos-2026-12-29 close-out](events/dallas-fed-tssos-2026-12-29.md). The December index printed **8.4** (Nov 0.5, +7.9), against a 54%-negative / 25-of-46 base rate at t+4.
  Do not carry a below-mean employment call forward off a 0.8 reading four months earlier: a 54% base rate is a coin flip, and the series swings ±8 points a month. One observation.

- **"The BoJ's October-MPM Minutes are the quietest cell in the release population: the Nikkei's close-to-close move on release day stays under the cohort maximum (1.10%) (FT-boj-minutes-2026-12-23-3)"** — added 2026-12-29 from the
  [boj-minutes-2026-12-23 close-out](events/boj-minutes-2026-12-23.md). The Nikkei moved **-1.339%** (61,013.60 to 60,196.63) against a 12-21 to 12-23 swing of +1.58% / -0.69% / -1.34% and a 1.23% trailing median absolute move.
  Do not set a quiet-day threshold for a low-impact Japan release from the document cohort alone; use the trailing regime's median. One observation, cause not attributed (release is 08:50 JST, ahead of the 09:00 open).

- **"The 2026 Ku-area-of-Tokyo yearly-average CPI prints +1.6% to +1.9%, from a Sep–Dec extrapolation at +1.5% to +2.5% y/y (FT-japan-cpi-tokyo-flash-2026-12-25-1)"** — added 2026-12-29 from the
  [japan-cpi-tokyo-flash-2026-12-25 close-out](events/japan-cpi-tokyo-flash-2026-12-25.md). Printed **+2.0%** (index 102.0), one rounding step over the band, because Sep–Dec all-items y/y came in **+2.7 / +2.7 / +2.8 / +3.1%**, all above the corridor, with energy at +12.9% y/y in December.
  Do not register an annual-average band from a partial-year extrapolation without netting the energy m/m and the policy-driven (gasoline-tax, utility-subsidy) base effects; one observation, and the arithmetic of the extrapolation itself was not refuted.

- **"The last full session before Christmas is compressed: SPY's 2026-12-23 range lands under its 2026 median session range (FT-durable-goods-2026-12-23-1)"** — added 2026-12-28 from the
  [durable-goods-2026-12-23 close-out](events/durable-goods-2026-12-23.md). SPY ranged **1.081%** against a **0.907%** 2026 median (**1.19x**, p63; QQQ 1.696% vs 1.386%, 1.22x), on a falling-VIX day (17.35 to 15.68) with PCE and the Q3 GDP third estimate in the same 08:30 slot.
  Do not cite the 33-year pre-Christmas compression finding as support for a quiet-session call; second pre-holiday compression miss (after the 11-25 Thanksgiving Wednesday), n=1 each, cause of the 12-23 range not attributed.

- **"The national November core CPI prints at or below October's, because November 2025 was the index's calendar-year peak (FT-japan-cpi-2026-12-18-1)"** — added 2026-12-19 from the
  [japan-cpi-2026-12-18 close-out](events/japan-cpi-2026-12-18.md). Core printed **+2.6%** against October's **+2.2%** (+0.4pp), with core-core flat at 2.2% and the SA m/m at **+0.7%**: an energy and fresh-food move that swamped a +0.28pp seasonal base.
  Do not register a seasonal-base deceleration call on a Japanese CPI print without netting 2026's own energy m/m; one observation, and the base arithmetic itself (core-core excess +0.01pp) was not refuted.

- **"Neither the 2026-09-17 nor the 2026-12-17 MPC document contains any UK producer-price reference, from the six search terms (FT-uk-ppi-2026-12-16-1)"** — added 2026-12-18 from the
  [uk-ppi-2026-12-16 close-out](events/uk-ppi-2026-12-16.md). The 12-17 document's paragraph 14 reads *"food input and output producer prices indices had begun to pick up"*, so the registered terms occurred; no figure, no *PPI*, no UK qualifier, and the 07:00 headline print is not cited.
  Do not register a zero-occurrence search-term test on an MPC document: a pipeline-pressure clause names a producer-price index in passing even when the headline print is ignored. Test the headline figure's citation instead; one document, and the kill is on the wording, not on "the MPC does not read this print".

- **"QNT's lock-up day 0..+2 volume stays under 1.5x its pre-window 30-session mean (FT-qnt-lockup-expiry-2026-11-30-3)"** — added 2026-12-17 from the
  [qnt-lockup-expiry-2026-11-30 forward-test scoring](events/qnt-lockup-expiry-2026-11-30.md). 12-01..12-03 averaged **6.20M** against 2.38M (**2.60x**), 12.2M of it on 12-03, a +27.6% day.
  Do not carry "a sponsor-gated Up-C unlock trades quietly because Rule 144 caps unregistered sales" forward as a volume call; one name, and the run-up and the 12-04 S-1 share the same days, so it says the window was traded, not that supply drove it.
- **"No Continuing Common Unitholder launches a registered secondary by 2026-12-08 (FT-qnt-lockup-expiry-2026-11-30-2)"** — added 2026-12-17 from the
  [qnt-lockup-expiry-2026-11-30 forward-test scoring](events/qnt-lockup-expiry-2026-11-30.md) (scored 2026-12-10). The 12-04 S-1 registered up to **124,628,729** Class A shares for the Honeywell Entities, three sessions after the unlock and after a +52% run from the 11-30 close; it went effective 12-11.
  Do not carry "a stock under its IPO price makes a sponsor resale shelf unlikely" forward as a pre-committed call: QNT was 6% under $60 when it filed, so the price premise moved before the filing did; one name.

- **"The 2026-12-16 MTIS session is an ordinary Wednesday in quad-witching week: SPY's range lands under 1.424% (FT-mtis-2026-12-16-2)"** — added 2026-12-17 from the
  [mtis-2026-12-16 close-out](events/mtis-2026-12-16.md). SPY ranged **1.558%** (698.618 / 687.77, close 696.15) with prior-close VIX **25.40**, a 13:30 ET half-hour carrying the high; the 12-16 pulse had already cut the base rate to 43.2% for that VIX band.
  Do not register a fixed-threshold SPY range test on a macro-print day without conditioning on prior-close VIX (second miss after 11-17); cause of the afternoon move not established.

- **"The industrial-production-co-release MTIS vintage is loud: the Q4 inventory contribution moves 0.10pp or more (FT-mtis-2026-12-16-1)"** — added 2026-12-17 from the
  [mtis-2026-12-16 close-out](events/mtis-2026-12-16.md). It moved **−0.0208pp** (0.4912 to 0.4704) with PCE +0.0101pp, a miss by 0.079pp on a registered ~45.5% subclass base rate, despite the "Retail sales, Industrial production" posting.
  Do not use IP co-release as a predictor of a loud inventories vintage; n=1 on the registered shape, third consecutive MTIS-week vintage under the 0.10pp line (10-15, 11-17, 12-16).

- **"A smaller lock-up stage trades smaller than a larger one: SPCX's Dec 8–9 (797.6M-share) |excess vs SPY| stays below the Oct 22–23 (~1.3B-share) stage's 5.72pp (FT-spcx-lockup-expiry-2026-12-08-2)"** — added 2026-12-16 from the
  [spcx-lockup-expiry-2026-12-08 forward-test scoring](events/spcx-lockup-expiry-2026-12-08.md). Dec 8–9 printed **+7.13pp** (SPCX +7.63%, SPY +0.50%, Dec 7 close → Dec 9 close), 1.25x the bar, with a rise rather than a pullback.
  Do not carry "stage size sets the move size" forward as a pre-committed call; one observation on a tape where an unattributed bid and a macro turn sat on the same two sessions, so it retires the size ordering as registered and says nothing about supply — FT-1's pass is the supply read, and it passed.

- **"Microsoft's annual meeting is a non-event: the meeting-day |MSFT − QQQ| stays at or below 1.0pp, the band it has never left in sixteen years (FT-msft-annual-meeting-2026-12-08-1)"** — added 2026-12-16 from the
  [msft-annual-meeting-2026-12-08 forward-test close](events/msft-annual-meeting-2026-12-08.md). 2026-12-08 printed **+3.13pp** (MSFT +3.99%, QQQ +0.86%), 3.1x the line, with no 8-K between 11-05 and the 12-09 voting-results filing, on a tape where 14 of the prior 20 sessions already breached 1.0pp.
  Do not carry "a shareholders meeting is inside a ±1pp band" forward as a pre-committed call in a high-dispersion regime; one observation that cannot separate the meeting from the pre-FOMC and pre-CPI bid, so it retires the band as registered and says nothing about a governance channel.

- **"PJM's backstop procurement results land before the 2029/30 capacity auction and are December's real price-discovery print (FT-pjm-capacity-auction-2026-12-2)"** — added 2026-12-16 from the
  [pjm-capacity-auction-2026-12 close-out](events/pjm-capacity-auction-2026-12.md). No backstop results were published by 12-14: FERC suspended the procurement on 2026-09-29 and PJM refiled for results on 2027-05-10 (estimate).
  Do not carry "a second December print beyond the collared auction" forward; one regulatory sequence, and it says nothing about the 2029/30 clearing price, which `-3` scores on PJM's 12-22 posting.

- **"A Tankan day's Tokyo move does not survive the opening auction: the 12-14 Nikkei |close ÷ open − 1| stays at or below the 0.492% pool median (FT-boj-tankan-2026-12-14-4)"** — added 2026-12-15 from the
  [boj-tankan-2026-12-14 close-out](events/boj-tankan-2026-12-14.md). It printed **0.963%** (58,118.90 open, 58,678.83 last 15-minute close; the feed's 12-14 daily bar is null), 1.96x the line, on a Monday after a −3.76% Friday and a funding-deadline weekend.
  Do not carry "the Tankan reprices only in the auction" forward as a pre-committed call; one observation, and it cannot separate the survey from the bounce, so it retires the 15-of-22 intraday base rate as registered and says nothing about a Tankan channel.

- **"At least 2 of XLE, XLC, XLK, XLY trip an S&P Select Sector cap test at the 2026-12-11 Quarterly Qualification Date close (FT-sp-rebalance-reference-close-2026-12-11-3)"** — added 2026-12-15 from the
  [sp-rebalance-reference-close-2026-12-11 close-out](events/sp-rebalance-reference-close-2026-12-11.md). Only XLC tripped (cohort **61.93%**); XLE's cohort printed **49.55%**, XLY's **49.47%**, XLK's **45.34%**, and no single name reached 24%.
  Do not register a "≥2 funds trip" call from a tape a month out on a coin-flip base rate (18 of 37 sessions); one strike, with XLE and XLY within 0.55pp of the 50% line, so it retires the count as registered and says nothing about March.

- **"The December Tankan, the one cut with no quarter-start collinearity, opens the Nikkei quietly: the 12-14 |opening gap| lands at or below 0.641% (FT-boj-tankan-2026-10-01-3)"** — added 2026-12-15 from the
  [boj-tankan-2026-10-01 forward-test close](events/boj-tankan-2026-10-01.md). It printed **0.963%** (58,118.90 open vs 57,564.61 prior close; the feed's 12-14 daily bar is null, so the open is the first 5-minute bar), 1.50x the floor, on a Monday after a −3.76% Friday, with the large-manufacturer DI at +27 against a +21 forecast.
  Do not carry "the December survey is the clean quiet control" forward as a pre-committed call; one observation that cannot separate the survey from the Monday bounce, so it retires the 0.80x December baseline as registered and says nothing about a Tankan channel.

- **"The lame-duck December cliff after a midterm that changes control is a lapse, not a repeat of September: federal funding lapses on 2026-12-12 (legacy FT-48)"** — added 2026-12-14 from the
  [cr-expiry-2026-12-11 close-out](events/cr-expiry-2026-12-11.md). Democrats won both chambers on 11-03, the configuration that matched 2018-19, and the pattern still did not fire: the Senate cleared the House's clean 344-74 stopgap 82-14 on 12-11 and Trump signed it on 12-12, funding most agencies through 2027-03-19; OPM read Open for Mon 12-14.
  Do not carry "a handover lame duck defers to the new Congress" forward as a base case on n=1; the Iran-war fight was deferred to the 03-19 expiry, not settled, so it retires the December call as registered and says nothing about March.

- **"The pre-FOMC Tokyo bar opens quieter than the post-FOMC one: the 12-08 Nikkei |opening gap| lands below the 12-10 one (FT-japan-balance-of-payments-2026-12-08-2)"** — added 2026-12-11 from the
  [japan-balance-of-payments-2026-12-08 close-out](events/japan-balance-of-payments-2026-12-08.md). 12-08 opened **−0.910%** (59,080.78 vs 59,623.36) against **+0.619%** on 12-10 (59,722.32 vs 59,354.99), a miss on a 0.582 base rate, one observation, with Japan's Q3 GDP revision (−0.8% annualized) landing the same minute as the print. Do not carry "D−1 is the quiet Tokyo cell" forward as a pre-committed call on a day a same-minute Japan release is stacked on it; this retires the pair ordering as registered and says nothing about the 0.78× D−1 base rate.

- **"Toll's own Q4 guide is a floor it can meet: deliveries ≥ 3,450 and adjusted home-sales gross margin ≥ 26.0% (FT-toll-brothers-q4-fy2026-2026-12-07-1)"** — added 2026-12-10 from the
  [toll-brothers-q4-fy2026-2026-12-07 close-out](events/toll-brothers-q4-fy2026-2026-12-07.md). The 8-K printed deliveries **3,432** and adjusted margin **25.3%**, missing both floors, on contracts of 2,217 (−14.7% y/y).
  Do not carry "a builder with a luxury buyer meets its own guide floors" forward as a prior; one print in a quarter Toll's CEO tied to rapidly rising mortgage rates, so it retires the call as registered and says nothing about other quarters.

- **"Japan's second preliminary GDP revises the first print upward: the July–September 2026 revision prints above −0.1% annualized (FT-japan-gdp-q3-second-2026-12-08-2)"** — added 2026-12-09 from the
  [japan-gdp-q3-second-2026-12-08 close-out](events/japan-gdp-q3-second-2026-12-08.md). Printed **−0.8%** annualized (−0.7pp), the largest of three measured revisions, while two of three forecasts found sat above the first print.
  Do not register a revision-direction call for a Japanese GDP print from a split forecast set and a coin-flip prior; one observation, and the first-print-to-revision sign has now gone up once and down twice.

- **"A December full FT-900 report moves GDPNow's net-exports line less than 0.10pp, as the five prior December editions did (FT-intl-trade-full-report-2026-12-08-1)"** — added 2026-12-09 from the
  [intl-trade-full-report-2026-12-08 close-out](events/intl-trade-full-report-2026-12-08.md). The 12-08 vintage (solo, October data, month 1 of Q4) moved Q4 net exports **−0.3780pp** (−1.9523 → −2.3302), 2.3x the month-1 class median of 0.167pp.
  Do not carry the five-December record (median 0.049pp, n=5) forward as a seasonal prior, and do not read a month-1 FT-900 as a rounding correction; one draw, so it retires the December call as registered and favors the position-in-quarter model without proving it.

- **"The GDPNow vintage on the M3-2 full-report day moves the Q4 equipment contribution by under 0.05pp (FT-m3-full-report-2026-12-03-1)"** — added 2026-12-09 from the
  [m3-full-report-2026-12-03 close-out](events/m3-full-report-2026-12-03.md). Equipment read 1.6933pp on 12-01 and 1.5031pp on 12-03, **−0.1902pp**; the 12-03 vintage's text is "ISM Services, Auto sales (12/2)", not M3-2.
  Do not quote the M3-2 "indistinguishable from zero" class as covering a day that shares its slot with auto sales; the M3-2-alone vintage of 11-03 did move only +0.0022pp, so the class result is not refuted, only this co-release day.

- **"Marvell's real earnings 8-K is separable from a non-print Item-2.02 8-K by filer prefix: the print carries `0001835632` (Marvell's own filer id), a non-print does not (FT-mrvl-investor-day-2026-10-06-2)"** — added 2026-12-08 from the
  [mrvl-investor-day-2026-10-06 forward-test scoring](events/mrvl-investor-day-2026-10-06.md). The FQ3 FY27 print 8-K of 2026-12-01 (`0001104659-26-133339`) was filed through an outside agent, not under `0001835632`; the 2021-2026 record of 22 self-filed in 24 Item-2.02 8-Ks broke on the first print after the rule was written.
  Do not ship a filer-prefix repair for `earningsDates()` on this evidence, or read an agent prefix as "not an earnings print"; Marvell uses both routes, and the one-name sample is why it was only ever a hypothesis.

- **"The S&P 500 addition cohort in the December 2026 rebalance prints a positive median excess vs SPY on its D0 reaction session (FT-sp-rebalance-proforma-2026-12-04-4)"** — added 2026-12-08 from the
  [sp-rebalance-proforma-2026-12-04 close-out](events/sp-rebalance-proforma-2026-12-04.md). The release named two 500 additions; LNG printed **−0.29%** and ROIV **−1.72%** excess vs SPY on 2026-12-07 (median **−1.01%**, 0 of 2) on a −0.95% SPY day.
  Do not quote the n=2 miss as refuting the 35-name 500-addition panel (+5.22%, 27/35), nor that panel as a live reaction rule; one draw at the registered minimum size retires the premise as registered.

- **"When AWS re:Invent announces capacity or silicon naming an external merchant supplier (NVDA, AVGO or MRVL), that supplier out-returns AMZN on the first full session after (FT-aws-reinvent-2026-2)"** — added 2026-12-08 from the
  [aws-reinvent-2026 forward-test scoring](events/aws-reinvent-2026.md). The 12-01 CEO keynote named Nvidia (2M more GPUs, EC2 P7 Vera Rubin); on 12-02 NVDA printed **−3.16%** against AMZN **−0.00%**.
  Do not quote "the supplier captures the announcement" as a one-sided channel; NVDA's 12-02 drop was Huang's China-chips testimony, and anchoring to the 11-30 evening keynote instead gives NVDA +2.70% vs AMZN +1.45%, so the kill is on the registered anchor and not a read on the mechanism.

- **"AI has faded as the reason for cuts: November's AI-cited share of Challenger's announced cuts is under 15% (FT-jobs-2026-12-04-1)"** — added 2026-12-05 from the
  [jobs-2026-12-04 close-out](events/jobs-2026-12-04.md). The report printed **20,992 AI-cited of 75,321 = 27.87%**, up from 3% in October, on a month driven by a few large announcements.
  Do not carry a one-month low AI share as a trend; one observation, so it retires the "fading now" call as registered, not the broader slow-erosion reading.

- **"Information-sector payrolls (USINFO) fall below October's level in the November report (FT-jobs-2026-12-04-2)"** — added 2026-12-05 from the
  [jobs-2026-12-04 close-out](events/jobs-2026-12-04.md). November printed **2,739k** against October's revised **2,738k** (+1k, first print, BLS API).
  Do not read a drift of a few thousand in a 2.7M series as erosion or as recovery; one month's observation, half of the conviction's falsifier, the other half is the December report.

- **"TLT's day-after-Thanksgiving half session prints thin AND not calm: volume below 0.70x its trailing-20 median with |move| at or above 0.80x (FT-sifma-bond-early-close-2026-11-27-1)"** — added 2026-12-04 from the
  [sifma-bond-early-close-2026-11-27 ledger](events/sifma-bond-early-close-2026-11-27.md). TLT's 11-27 volume was **37.46M** against a **38.54M** median, **0.972x** (not thin), with |move| **3.271x** (1.179%).
  Do not quote the 42% (10 of 24) conjunction as a TLT half-day expectation, or read the credit and aggregate ETFs' 0.43x-0.49x thinning as a bond-wide discount; TLT's duration move drew its own volume, and it is one year against a below-even-money base rate.

- **"A JOLTS release sharing its 10:00 ET minute with ISM Manufacturing is damped at the release-bar scale: SPY 10:00 bar below its 50th percentile and ISM Services the louder 10:00 release (FT-jolts-2026-12-01-1)"** — added 2026-12-04 from the [jolts-2026-12-01 forward-test scoring](events/jolts-2026-12-01.md). The 12-01 double printed SPY **−0.199% (93rd pct)** and QQQ **−0.420% (98th)** on the 10:00–10:05 bar while ISM Services 12-03 printed SPY 6.8th. One quiet double (09-01) and one loud one (12-01) is n=2 and no pattern.
  Do not quote "the pairing damps the bar" as a regime; the bar was also shared with ISM Manufacturing, Construction Spending and a Fed testimony, so the 12-01 move is not attributable to JOLTS either.

- **"Challenger's November 2026 total lands between 30,000 and 65,000, the trailing five-month band holding (FT-challenger-job-cuts-2026-12-03-1)"** — added 2026-12-04 from the
  [challenger-job-cuts-2026-12-03 close-out](events/challenger-job-cuts-2026-12-03.md). The report printed **75,321** (+71% m/m, +6% y/y), 16% over the ceiling, on a few large announcements (Consumer Products 16,807, Ohio 15,790).
  Do not size an announcement-count band off a trailing average widened for seasonality; one observation on an announcement-based series, so it retires the band as registered, not the "low fire" 2026 level.

- **"NVDA's 20-day pre-print run-up repeats on the November print: close D-20 to close D is positive (FT-nvda-2026-11-18-print-3)"** — added 2026-12-02 from the [nvda-2026-11-18-print forward-test scoring](events/nvda-2026-11-18-print.md). Close D-20 (2026-10-20) $216.47 to close D (2026-11-17) $155.46 was **−28.18%**, the first miss after 15 straight positive modern-era windows.
  Do not quote "15 of 15" as a live regime or open an S1 bid off it unqualified; this window carried the 11-05 AI-complex break and the 11-08 board investigation of the CEO, so it is one confounded miss that retires the premise as registered, not a refutation of the earlier fifteen.

- **"The 20-year paper stays out of the 11-39y zone because of its low coupon: a fourth print takes 20-year under 5% while the 30Y No.27-34 block takes 5% or more (FT-jgb-liquidity-enhancement-5-11y-2026-10-22-3)"** — added 2026-12-02 from the
  [jgb-liquidity-enhancement-5-11y-2026-10-22 forward-test scoring](events/jgb-liquidity-enhancement-5-11y-2026-10-22.md). The 2026-10-27 print took **¥181.2bn = 72.8%** 20-year (the 0.5%-coupon No.179 alone ¥115.3bn) and the 30Y control block 5.3%. Same data as the 11-39y sibling's FT-2 kill. Do not
  call the zero-20-year run a coupon effect: a low-coupon 20-year issue was taken heavily once the run ended; n=3 and a post-hoc split never supported more.

- **"The 5-11y Liquidity Enhancement coupon-weighted overweight prints positive on 2026-10-22, restoring the run after August's single negative (FT-jgb-liquidity-enhancement-5-11y-2026-10-22-4)"** — added 2026-12-02 from the
  [jgb-liquidity-enhancement-5-11y-2026-10-22 forward-test scoring](events/jgb-liquidity-enhancement-5-11y-2026-10-22.md). Rebuilt at **−0.069pp** (taken 1.066% vs eligible 1.135%), the second straight negative; the 2026-11-27 print then read −0.499pp. Same
  observation as the 11-27 entry below, scored on its own row. Do not quote the 2025-onward +0.42pp as a live regime.

- **"The 2026-12-01 Construction Spending release carries Census's not-statistically-significant asterisk on its total-construction m/m, the 27-of-29 base rate (FT-construction-spending-2026-12-01-4)"** — added 2026-12-02 from the
  [construction-spending-2026-12-01 close-out](events/construction-spending-2026-12-01.md). October printed **+1.7% (±0.8%)** with no asterisk (CB26-192), the second edition in a row to clear its margin after September's −1.9% (±0.7%); by the ledger's count 4 of 31 editions now do.
  Do not register a "noise print" claim off a 93% base rate pooled over a quiet 2022–26 stretch; the last two editions were the clearing ones, and the residential line (+3.1% ±1.3) cleared its own margin too.

- **"The first December Russell lock-down day draws no Russell-specific turnover: IWM volume on 2026-11-30 at or below 1.25× its trailing-60-session median (FT-russell-recon-lockdown-2026-11-30-3)"** — added 2026-12-01 from the
  [russell-recon-lockdown-2026-11-30 close-out](events/russell-recon-lockdown-2026-11-30.md). Regular-session IWM volume was **at least 1.279×** the 24.6M median (31.46M from the 5-minute bars; the daily bar was not final), about 1.39× at the usual daily-to-5-minute ratio.
  Do not quote the slot's 0.92× median as a lock-down-day baseline; one draw, confounded by a post-half-day Monday and a VIX retrace from 35.89, so it does not show the step is Russell either.

- **"The first December Russell lock-down-to-implementation window leans positive for small caps: IWM minus SPY total return from the 2026-11-30 close to the 2026-12-11 close prints positive (FT-russell-recon-lockdown-2026-11-30-2)"** — added 2026-12-14 from the
  [russell-recon-lockdown-2026-11-30 forward-test score](events/russell-recon-lockdown-2026-11-30.md#outcome). IWM **−3.783%**, SPY **−3.770%**, spread **−0.013%** (273.60 → 263.25 against 732.92 → 705.29), so the geometry-matched 12-of-18 seasonal missed.
  Do not quote the calendar baseline's +1.54% median as a lock-down-window lean, and do not read 1.3 basis points as evidence for a lock-down-window effect either; the window was a shared drawdown (VIX 18.46 → 26.23 on 12-03 → 12-10) and the sign has no size.

- **"The day-after-Thanksgiving half session does not deliver the ordinary Friday implied-vol crush: VIX closes 2026-11-27 at or above its 11-25 close minus 0.27 (FT-thanksgiving-half-day-2026-11-27-1)"** — added 2026-11-30 from the
  [thanksgiving-half-day-2026-11-27 close-out](events/thanksgiving-half-day-2026-11-27.md). VIX closed **23.81** against **28.29** on 11-25 (−4.48), confirmed against Cboe's own VIX history file, with SPY +1.62% over the two sessions.
  Do not quote the 54.5% VIX-up rate as a half-day seasonal to lean on; it is one dated observation per year, now 18 of 34 (52.9%), with no mechanism found, and this instance followed a 35.89 spike (11-20) that was already unwinding.

- **"The JGB 5-11y Liquidity Enhancement coupon preference stays positive: the 2026-11-27 coupon-weighted overweight is above zero after 10-22's negative (FT-jgb-liquidity-enhancement-5-11y-2026-11-27-4)"** — added 2026-11-28 from the
  [jgb-liquidity-enhancement-5-11y-2026-11-27 close-out](events/jgb-liquidity-enhancement-5-11y-2026-11-27.md). The print was **−0.499pp** (taken coupon 0.636% against eligible 1.135%; ¥411.4bn of ¥499.1bn went to ten low-coupon 20-year issues), the second straight negative after −0.069pp (rebuilt; ledger −0.082).
  Do not quote the 2025-onward +0.42pp (t = +5.20) as a live regime; it is re-dated to end around 2026-08. One observation per print, and no refit was made after the fact.

- **"A 1-5y Liquidity Enhancement print keeps a positive coupon-weighted overweight, replicating the mid-zone preference out of sample (FT-jgb-liquidity-enhancement-5-11y-2026-11-27-5)"** — added 2026-11-28 from the
  [jgb-liquidity-enhancement-5-11y-2026-11-27 close-out](events/jgb-liquidity-enhancement-5-11y-2026-11-27.md). The 2026-11-20 print read **−0.046pp** (rebuilt, error ≤0.017pp), so 2 of the last 3 1-5y prints are negative (07-16 −0.337, 09-10 +0.508).
  The margin is thin. Do not cite the +0.324pp, 13-of-14 record as current; the bucket ordering stayed non-monotone in coupon, which the test did predict.

- **"MOF's 5-11y Liquidity Enhancement offering stays at about ¥650bn into November 2026 (FT-jgb-liquidity-enhancement-5-11y-2026-11-27-1)"** — added 2026-11-28 from the
  [jgb-liquidity-enhancement-5-11y-2026-11-27 close-out](events/jgb-liquidity-enhancement-5-11y-2026-11-27.md). The announcement read **about ¥500bn**; MOF's 2026-09-29 quarter plan had said so for two months. Read the quarterly plan (`topics/press_release/<date>-02e.htm`) before a size premise, not the announcement run.

- **"The eligible 30-year range rolls to auction date: No.7-27 on 2026-11-27 (FT-jgb-liquidity-enhancement-5-11y-2026-11-27-2)"** — added 2026-11-28 from the
  [jgb-liquidity-enhancement-5-11y-2026-11-27 close-out](events/jgb-liquidity-enhancement-5-11y-2026-11-27.md). MOF named **No.6-27**, its quarter-start range "calculated as of September 30th"; 10Y and 20Y matched. Predict eligible ranges from the quarter plan, never from a roll-forward model.

- **"The Q4 2026 PIES nonmanufacturing own-price expectation lands nearer last quarter's 1.8 than nearer the NBOS prices-paid line (FT-philly-fed-nbos-2026-11-24-2)"** — added 2026-11-27 from the [philly-fed-nbos-2026-11-24 close-out](events/philly-fed-nbos-2026-11-24.md). Registered at 53%; the 11-25 release printed **2.7** against a line of **3.28** (`1.2833 + 0.0437 × 45.8`), a miss of 0.58 against 0.90 for persistence, the fifth straight quarter below the line.
  Do not use last quarter's PIES as a point forecast when the NBOS prices-paid index has moved several points in the same direction; one observation, and the 44-quarter leave-one-out still has persistence ahead (0.409 vs 0.435), so do not promote the NBOS line to a point estimate either.

- **"The Japan 40-year JGB clears at a positive concession in the ¥300–500bn era: the 2026-11-25 auction's highest accepted yield sits above MOF's same-session par (FT-jgb-40y-auction-2026-11-25-2)"** — added 2026-11-27 from the
  [jgb-40y-auction-2026-11-25 close-out](events/jgb-40y-auction-2026-11-25.md). It cleared at **4.090%** against a par 40-year of **4.095%**, a concession of **−0.5bp**, the second non-positive print in a row (09-29 was −0.2bp); the era mean is about +1.25bp (n=10).
  Do not carry a +1.65bp era mean into a single 40-year auction as a stance call; one observation, and the 95-auction sd is 1.78bp, so a single print is inside the noise either way.

- **"ITB's session range on a New Residential Sales day stays under its release-day p75 (2.934%, n=65) with no regime condition (FT-new-home-sales-2026-11-25-3)"** — added 2026-11-26 from the [new-home-sales-2026-11-25 close-out](events/new-home-sales-2026-11-25.md). ITB ranged **4.566%** on 11-25 (H 99.08 / L 94.59 / C 98.34, +2.91% on the day) at a VIX close of 28.29, the 95.5th percentile of five years of sessions.
  Do not register an unconditional ITB range ceiling for a housing print; this is the third case after the pending-home-sales and FHFA kills on this list, and the day also carried the Q3 GDP second estimate and PCE, so the miss reads as regime and co-release, not as proof the print moves housing.

- **"The post-midterm rebound does not show up in the Conference Board headline: Nov 2026 rises by less than +3.0 points from October (FT-consumer-confidence-2026-11-24-2)"** — added 2026-11-25 from the
  [consumer-confidence-2026-11-24 close-out](events/consumer-confidence-2026-11-24.md). The headline printed **103.3**, **+11.4** from a revised 91.9 (+11.6 from the as-published 91.7), Expectations 83.6 (+9.9), with Democrats and Independents sharply up and Republicans slightly down.
  Do not extend two midterm precedents (Nov 2018, Nov 2022; both fell) into a restraint call on the next post-election print; the partisan offset was real and the headline rose anyway.

- **"The Tuesday before Thanksgiving compresses the front of the vol curve: VIX9D/VIX closes below 0.9072 on 2026-11-24 (FT-case-shiller-hpi-2026-11-24-3)"** — added 2026-11-25 from the
  [case-shiller-hpi-2026-11-24 close-out](events/case-shiller-hpi-2026-11-24.md). The ratio closed **26.68 / 26.36 = 1.0121**, with VIX at **35.89** two sessions earlier, making 2026 the third reading above 1.00 in sixteen years (2012 and 2018 are the others).
  Do not register a fixed ratio bar for a holiday-week session without conditioning on the prior week's VIX level; the 0.8592 median came from a calm sample (VIX ~15.7 at registration) and says nothing about a stress week, and n=1.

- **"ITB's session range on an FHFA House Price Index day stays under its release-day p75 (2.918%, n=68) with no regime condition (FT-fhfa-hpi-2026-11-24-3)"** — added 2026-11-25 from the [fhfa-hpi-2026-11-24 close-out](events/fhfa-hpi-2026-11-24.md). ITB ranged **3.558%** on 11-24 (H 96.18 / L 92.78 / C 95.56, +2.42% on the day) at a VIX close of 26.36, with the five prior sessions at 2.5-3.4%.
  Do not register an unconditional ITB range ceiling for a housing print; this is the second case after the pending-home-sales kill on this list, and the miss reads as regime, not release.

- **"The first `^N225` cash session after a JPX `Not Open` total blackout is an ordinary Tokyo-closure bar: 2026-11-24 |close-to-close| stays below 2.09% (FT-jpx-market-closure-2026-11-23-1)"** — added 2026-11-25 from the
  [jpx-market-closure-2026-11-23 forward-test scoring](events/jpx-market-closure-2026-11-23.md). Registered 2026-09-09 off a calm 12-vs-39 sample (1.536% vs 1.404%, t=0.39); the 11-24 bar printed **+3.91%** (56,436.65 → 58,644.63), past the 2.09% line, after a US session of **+4.73%** (`^VIX` 35.89 → 26.62) that Tokyo could not price on the dark Monday.
  Do not calibrate a post-blackout `^N225` band on calm-regime history alone, and do not read this one bar as proof the blackout itself matters: the gap and the stress regime are confounded, and the twelve-case null stands unrefuted on its own sample.

- **"A G.17 annual revision moves the level of the latest month's total-industry capacity utilization by 0.5pp or more against its first print (FT-industrial-production-annual-revision-2026-11-24-2)"** — added 2026-11-25 from the
  [industrial-production-annual-revision-2026-11-24 close-out](events/industrial-production-annual-revision-2026-11-24.md). Registered 2026-11-09 at about 40% from a four-observation read of the Board's prose; October 2026 went **76.4% (11-17 first print) to 76.8% (11-24 revision), +0.4pp**, while the revision moved Q4 2025 by +0.9pp.
  Do not expect an annual revision to move the current month's utilization by a half-point on the strength of a base-year change plus two benchmark years; the larger moves land in the benchmarked history. One observation; the manufacturing rate moved +1.1pp, so a manufacturing-keyed test is a separate hypothesis.

- **"The 2Y auction-day front-end rally is a live regime: the 2026-11-23 2Y CMT closes at or below -3.0bp (FT-treasury-2y-note-2026-11-23-1)"** — added 2026-11-24 from the
  [treasury-2y-note-2026-11-23 close-out](events/treasury-2y-note-2026-11-23.md). The 2Y closed **4.63 → 4.63 (0bp)** on a far-from-FOMC sale at $69B, with the prior-session VIX at **35.89** and the 2Y already **-13bp** on the sale-eve session.
  Do not use the -6.07bp 2023+ auction-day prior flat for the next 2Y sale; condition it on prior-session VIX under 20 (FT-3 passed the same day), and do not read one 0bp print as proof the regime is gone.

- **"Microsoft Ignite week carries no MSFT alpha: MSFT minus QQQ stays at or below 0.0pp from the 2026-11-13 to the 2026-11-20 close, the post-print lag holds (FT-msft-ignite-2026-11-17-1)"** — added 2026-11-23 from the
  [msft-ignite-2026-11-17 close-out](events/msft-ignite-2026-11-17.md). MSFT **−7.33%** vs QQQ **−10.51%**, **+3.17pp**, past the +2.0pp kill bar, in a week the Nasdaq-wide AI selloff took VIX from 19.30 to 35.89.
  Do not re-propose a conference-week lag off three Ignite weeks plus a drift cell; the 2026 margin was a single rout day (11/20: +2.99pp) and reads as lower beta, not a conference effect.

- **"A loaded exclusive back half makes the November UMich final revise by 1.0 point or more: the prices-not-ballot revision call (FT-umich-sentiment-final-2026-11-20-2)"** — added 2026-11-21 from the
  [umich-sentiment-final-2026-11-20 close-out](events/umich-sentiment-final-2026-11-20.md). The 11-06 prelim printed **51.0** and the publisher's final **51.5**: |Δ| = **0.5**, through a window holding the midterms, a hot CPI and a collapsing pump price. Year-ahead inflation expectations fell **4.3% to 3.7%** in the same window.
  Do not call a bigger revision off a count of dated events inside a collection window; five of seven 2026 finals revised inside ±1.0, and the two that did not (March, October) were shocks, not event counts.

- **"The 10-year breakeven holds at or above 2.30% into the 2026-11-19 TIPS reopening: the five-week inflation leg is durable (FT-treasury-10y-tips-2026-11-19-2)"** — added 2026-11-20 from the
  [treasury-10y-tips-2026-11-19 close-out](events/treasury-10y-tips-2026-11-19.md). Par 5.04 minus real 2.88 gave **2.16%**, the lowest of 222 paired 2026 sessions; 12 of 13 sessions since 11-02 closed under 2.30% as Brent unwound.
  Do not extrapolate a 24-session breakeven decomposition into a regime call; the quarter-scale read (real-rate-led) was the one that held, and a registration anchored on a five-week leg was a window artefact.

- **"A minutes-collision VIX settlement opens at or above -0.5%: the 2026-11-18 open gap is not the decision-collision signature (FT-vix-expiration-2026-11-18-1)"** — added 2026-11-19 from the
  [vix-expiration-2026-11-18 close-out](events/vix-expiration-2026-11-18.md). The VIX opened **24.22** against a **25.46** close (**-4.87%**; VRO 24.25), on a day the minutes released on their slot.
  Do not register a fixed open-gap line on a VIX day without conditioning on the prior day's VIX move; after a +8% day the open gap averages -0.14% (n=602, sd 5.52), so a -0.5% line is a coin flip there, and n=1.

- **"The November 2026 UK CPI annual rate rises above October's 3.6% on easy-base arithmetic (FT-uk-cpi-2026-12-16-2)"** — added 2026-12-17 from the
  [uk-cpi-2026-12-16 ledger](events/uk-cpi-2026-12-16.md). ONS printed **3.6%**, unchanged; the month was **−0.3%** against −0.2% a year earlier, with motor fuels the largest downward contribution.
  Do not call a headline direction off last year's soft month alone without modelling pump prices as a first-order leg; services (3.7%) and core (2.8%) stayed flat either way.

- **"UK alcohol and tobacco CPI rises 1.0% m/m or more in November 2026 because the Budget moved to 28 October (FT-uk-cpi-2026-12-16-3)"** — added 2026-12-17 from the same ledger. ONS division 02 rose **+0.4%**.
  Do not read a Budget date as a duty step in the index: uprating dates (tobacco 1 Oct, alcohol 1 Feb 2027) are what move prices, and gov.uk states them.

- **"The scheduled 1 October electricity VAT cut pulls UK October 2026 headline CPI to 3.4% or lower (FT-uk-cpi-2026-09-16-3)"** — added 2026-11-19 from the
  [uk-cpi-2026-09-16 ledger](events/uk-cpi-2026-09-16.md). ONS printed **3.6%** (3.5% in September): electricity fell 0.8% m/m, but motor fuels (+33.2% y/y) and gas (+6.3%) outweighed it.
  Do not size a pre-announced tax cut against a headline print without netting the energy and fuel base moves first; the 0.10pp government estimate is a counterfactual, not a forecast of the annual rate.

- **"The stacked-morning SPY pre-open lift is live on 2026-11-17: the overnight gap exceeds the 0.3275% clean-baseline median (FT-nahb-hmi-2026-11-17-2)"** — added 2026-11-19 from the
  [nahb-hmi-2026-11-17 close-out](events/nahb-hmi-2026-11-17.md). The gap was **0.2108%** (739.95 to 738.39) on the quarter's most stacked morning (G.17 09:15, retail sales 08:30, MTIS 10:00 all published), a ~70/30 registration built on a post-hoc n=34 split, after a 1.91% SPY drop and VIX 19.30 to 22.91 the session before.
  Do not use the HMI+G.17 stacked class as a pre-open predictor without conditioning on the prior session's move and VIX; one observation, and the split was chosen after seeing the headline.

- **"A shut cash bond market does not defer price discovery: TLT's next-session |move| stays at or below 1.5x its trailing-20 median (FT-sifma-bond-market-closure-2026-11-11-3)"** — added 2026-11-19 from the
  [sifma-bond-market-closure-2026-11-11 ledger](events/sifma-bond-market-closure-2026-11-11.md). TLT's 11-12 |move| was **1.483%** against a **0.459%** median, **3.23x** (2.68x with the closure day dropped from the window).
  Do not carry the 42-session "the day after a closure is ordinary" base rate (28.6% above 1.5x) into a closure that follows a confirmed high-impact CPI and precedes a refunding auction; the 11-12 session also held the 30Y auction and an NBIS print, so size of the closure's own share is not established.

- **"The 20-Year new-issue slot tops out at a bid-to-cover of 2.58: the 2026-11-18 sale prints at or below it (FT-treasury-20y-bond-2026-11-18-1)"** — added 2026-11-19 from the
  [treasury-20y-bond-2026-11-18 close-out](events/treasury-20y-bond-2026-11-18.md). It printed **2.63** (high yield 5.459%, 70.87% at the high, direct 26.74%), above all 15 prior new issues (2.34-2.58).
  Do not carry a ceiling set at a sample's own maximum into the next sale of the slot as a pass-prone bar; n=16 and the registered base rate was 15/15, so the test was weak by design.

- **"The 10-year inflation-indexed JGB keeps its post-2022 demand floor: cover stays at or above 2.73x at the 2026-11-16 auction (FT-jgb-10y-inflation-indexed-auction-2026-11-16-2)"** — added 2026-11-18 from the
  [jgb-10y-inflation-indexed-auction-2026-11-16 close-out](events/jgb-10y-inflation-indexed-auction-2026-11-16.md). Printed **2.696x** (bids ¥673.5bn, accepted ¥249.8bn) as the lowest-accepted yield jumped **+21.2bp** to 1.072%; allotment at the low rose to 44.7% from 21.4%.
  Do not register a floor set at the sample's own minimum without a second, independent reason it holds; one print, and the floor was the range's edge by construction (n=18).

- **"The GDPNow vintage on an existing-home-sales release day is solo: its Data Releases text names existing-home sales alone (FT-existing-home-sales-2026-11-12-1)"** — added 2026-11-18 from the
  [existing-home-sales-2026-11-12 close-out](events/existing-home-sales-2026-11-12.md). The 11-12 vintage posted on a date the Fed never scheduled, but read "Monthly Treasury Statement, Existing-home sales"; the MTS, scheduled the same day, rode along. Q4 residential moved −0.121pp (3x the solo median), inventories −0.0001pp.
  Do not call an unscheduled vintage solo before reading its own Data Releases cell for same-day co-releases (the MTS, PPI and retail stack all share EHS-week dates); one observation, and posting itself held (8 of 8 in 2026).

- **"The 2026-11-17 MTIS session is an ordinary Tuesday: SPY's range lands under 1.417% (FT-mtis-2026-11-17-2)"** — added 2026-11-18 from the
  [mtis-2026-11-17 close-out](events/mtis-2026-11-17.md). SPY ranged **1.742%** (739.76 / 727.00, close 732.44) with prior-close VIX **22.91** (25.46 at the close), the 22+ regime the ledger's own 10-18 row put at 30.8% under the line.
  Do not register a fixed-threshold SPY range test on a macro-print day without conditioning on prior-close VIX; one observation, cause of the day not established.

- **"The base-setting, industrial-production-co-release MTIS vintage is loud: the Q4 inventory contribution moves 0.10pp or more (FT-mtis-2026-11-17-1)"** — added 2026-11-18 from the
  [mtis-2026-11-17 close-out](events/mtis-2026-11-17.md). It moved **+0.0785pp** (0.5337 to 0.6122) while PCE moved −0.0528pp, a miss by 0.0215pp on a registered 45.5% post-2021 coin flip.
  Do not re-register the 0.10pp line for this class without new vintages; n=1, and the 10-15 edition also sat under its line (0.0974pp).

- **"A JGB 30-year tail of 2bp or more does not transmit to the next US session: the US 30Y CMT does not rise 5bp (FT-jgb-30y-auction-2026-10-08-5)"** — added 2026-11-13 from the
  [jgb-30y-auction-2026-10-08 ledger](events/jgb-30y-auction-2026-10-08.md). The 2026-11-10 tail was **2.4bp** and the US 30Y CMT rose **+8bp** (5.35 to 5.43) on 11-12, on a CPI day plus a US 30-year auction.
  Do not register a same-tenor JGB-to-US D+1 threshold on a date that shares a US CPI print or auction; one observation, and the JGB 30Y par yield moved +5.5bp on 11-11 too.

- **"The first MTS of FY2027 is forecastable to ±$42B from ten-month growth rates alone: the October 2026 deficit lands in $280–365B (FT-mts-october-2026-11-12-1)"** — added 2026-11-13 from the
  [mts-october-2026-11-12 close-out](events/mts-october-2026-11-12.md). Printed **$404.06B**: receipts $368.94B (ex-customs −6.2% y/y against a +0.24% to +3% build) and outlays $773.00B (+12.2% against +5.17%).
  Do not forecast a Monthly Treasury Statement deficit from trailing growth rates; use the DTS mapping, and register it alone with its own standard error.

- **"The DTS-to-MTS mapping, averaged across four bias variants, brackets the October 2026 deficit in $345–395B (FT-mts-october-2026-11-12-4)"** — added 2026-11-13 from the
  [mts-october-2026-11-12 close-out](events/mts-october-2026-11-12.md). Printed **$404.06B**, $9.1B over the ceiling; the interest-corrected fit alone said $387.5B (+$16.6B, +0.78 SE), while the three constant-bias variants blended into the $370B central missed by $34–62B.
  Do not register a blend that includes a model the previous close-out refuted; one observation, and the fit is extrapolated at the floor of its range (n=11).

- **"A single meeting-month cohort of Summary-of-Opinions Nikkei moves is sampling noise, so the 2026-11-10 bar lands at or below the cohort median of 1.264% (FT-boj-summary-of-opinions-2026-11-10-1)"** — added 2026-11-12 from the
  [boj-summary-of-opinions-2026-11-10 close-out](events/boj-summary-of-opinions-2026-11-10.md). The Nikkei 225 closed **+2.865%** (58,775.50 to 60,459.58; gap +1.02%) in a tape whose five prior sessions averaged 2.37%, after a +2.35% S&P session overnight. Do not register a fixed-threshold Tokyo bar against a BoJ document in a VIX-17+ regime without a vol-conditioned base rate; this is one kill on a median-threshold row, not evidence the Summary moves the index.

- **"The release-day US session is indifferent to a BoJ Minutes release, so the clean-subset base rate (0.35x) is operative" (FT-boj-minutes-2026-11-05-4)** — added 2026-11-11 from the
  [boj-minutes-2026-11-05 close-out](events/boj-minutes-2026-11-05.md). The S&P 500 fell **4.355%** on 11-05 (7,688.62 to 7,353.73; VIX 16.61 to 28.18), a post-midterm AI/chip rout the press
  does not tie to Tokyo. Do not register a US-session threshold against a BoJ document that lands in the Nov 2-7 corridor; the calendar, not the document, sets the day.

- **"The Tokyo open is a null on a Japan Balance of Payments release day: the Nikkei |opening gap| lands below 1.0% (FT-japan-balance-of-payments-2026-11-10-3)"** — added 2026-11-11 from the
  [japan-balance-of-payments-2026-11-10 close-out](events/japan-balance-of-payments-2026-11-10.md). Nikkei opened **59,372.28** against a 58,775.50 prior close (**+1.02%**, a 0.015-point miss), the first 1-hour bar standing in for a null daily bar. One print after a −5.96% / +2.3% two-session swing and with the BoJ Summary of Opinions in the same minute. Do not register a below-1.0% open prediction for this series in a VIX-20+ regime without a vol-conditioned base rate; this is one marginal kill, not a refutation of the 12-08 ledger's null.

- **"A crude spike carries retail gasoline higher into the next month's collection window, so the pump's October level holds at or above September's" (FT-cpi-2026-11-10-1)** — added 2026-11-11 from the
  [cpi-2026-11-10 close-out](events/cpi-2026-11-10.md). EIA weekly US regular averaged **$4.3095** over the four October Mondays against **$4.3548** over September's (**−1.04%**) while Brent settled at $117.64 on 10-30:
  retail stepped up in September, then fell four Mondays running. Do not register a pump-level hold off a crude run-up without a lag measurement; retail follows crude on a delay that the run's own peak can outlast.

- **"November revises the winter natural-gas bill up and the heating degree days colder" (FT-eia-steo-2026-11-10-4)** — added 2026-11-11 from the
  [eia-steo-2026-11-10 close-out](events/eia-steo-2026-11-10.md). Registered at **n=2** (2024-25 and 2025-26 both revised gas up +2.7% / +2.6% and degree days colder +2.5% / +1.3%) and **failed
  on its first out-of-sample winter**: US total heating degree days went **3,155 → 3,103.6 (−1.6%)**, warmer, in all four regions; gas expenditure moved **+0.04%** ($640 → $640.28), inside the
  October table's dollar rounding. Do not cite a "November revises colder" direction off two winters; weather revisions follow the month's own forecast, not the calendar. The magnitude claim
  (FT-3: no fuel moves more than 5%, no year-on-year sign flips) **passed** on the same edition (largest move heating oil **+3.0%**).

- **"A STEO released on an FOMC day-1 leaves the noon hour inside each name's all-days p90" (FT-eia-steo-2026-12-08-2)** — added 2026-12-10 from the
  [eia-steo-2026-12-08 close-out](events/eia-steo-2026-12-08.md). Registered at n=2 with p90s from a 2y hourly sample (NVDA 0.92%, MSFT 0.52%, SPY 0.36%) and
  **failed on its first out-of-sample day**: 12:00–13:00 ET read NVDA **+1.21%**, MSFT **+0.56%** (+0.63% on the 12:30 bar), SPY +0.24%. The release's own 12:00–12:15
  was flat (NVDA +0.25%, MSFT +0.11%, CL=F +0.07%), so the breach is not the STEO, and a 60-session 5m sample puts the same hour at the 76th–90th percentile of its own
  distribution at VIX 15–36. Do not register a fixed p90 hour-test off a calm-regime sample for a VIX-20+ week; use a vol-conditioned threshold, and score the release quarter-hour on its own.

- **"National 2027 electricity consumption stays at or above the August edition's 4,391 bkWh" (FT-eia-steo-2026-12-08-4)** — added 2026-12-10 from the
  [eia-steo-2026-12-08 close-out](events/eia-steo-2026-12-08.md). The December Table 7a reads **4,368** (Sep 4,349, Oct 4,356) after EIA rebased history up (2025 4,195 → 4,216, 2026 4,288 → 4,311);
  2027 growth over 2026 fell to +1.3% from +1.6% and Texas generation growth to +1.3% from +3.4%, with no data-center cause cited. Do not use an earlier edition's absolute level as a floor
  for a later edition's number; revisions move the base, so test growth over the same edition's prior year.

- **"An M3-2 update the Atlanta Fed lists as internal-only leaves no observable GDPNow vintage" (FT-m3-full-report-2026-11-03-1)** — added 2026-11-09 from the
  [m3-full-report-2026-11-03 close-out](events/m3-full-report-2026-11-03.md). The workbook's current-quarter tabs carry an **11-03** column ("M3-2 Manufacturing (Full report)", GDPNow 3.7383 to 3.7213),
  and `ContribArchives` already holds vintages on the 2026-06-03, 07-02, 09-02 and 10-02 internal dates. Do not infer "no vintage" from `InternalUpdates`; read the vintage tabs. The registered cell,
  `ContribArchives`, does not hold the current quarter at all until it rolls.

- **"A midterm Election Day session clears the M3-2-day SPY range p75 of 1.600% because control is in play" (FT-m3-full-report-2026-11-03-2)** — added 2026-11-09 from the
  [m3-full-report-2026-11-03 close-out](events/m3-full-report-2026-11-03.md). SPY ranged **0.620%** on 2026-11-03 and then gapped **+1.145%** overnight into 11-04. Do not register a session-range
  test off election-day ranges dominated by the two contested years (2020, 2022); register the overnight gap, or the next session, which is where the dispersion landed.

- **"Solve the print's thresholds from the published index levels and they hold to the release" (FT-productivity-costs-q3-2026-11-05-1, -2, -3)** — added 2026-11-06 from the
  [productivity-costs-q3-2026-11-05 close-out](events/productivity-costs-q3-2026-11-05.md). The ledger's identity arithmetic was exact (151.663 ÷ 121.922 × 100 = 124.393), but every anchor
  came from a vintage the 2026 NIPA annual update then revised: ULC y/y printed **2.4%** (called <2.0%), productivity y/y **2.1%** (called 1.0–2.0%), labor-share index **93.729**
  (called <93.446). Do not register a level-keyed threshold on a BLS productivity release without checking whether BEA's annual update lands before it, and key it to the q/q SAAR instead.

- **"The revision cannot move hours or the output line — it is a compensation event" (FT-productivity-costs-q3-revised-2026-12-08-1, -3)** — added 2026-12-09 from the
  [productivity-costs-q3-revised-2026-12-08 close-out](events/productivity-costs-q3-revised-2026-12-08.md). Hours were revised **−0.1pp** (0.1→0.0) and output **+1.2pp** (3.7→4.9) against a
  hourly-compensation revision of **−0.1pp**: the five-vintage record (hours 0.0 every time, comp the usual channel) did not hold once BEA's 11-25 GDP second estimate moved +0.9pp and the
  12-04 jobs report cut September hours. Do not register a "which line revises" test off a five-vintage base without checking whether the quarter's GDP revision and payroll revisions were already large.

- **"The strip is pricing a hike no forecaster the Bank asks expects, so the meeting holds" (FT-boe-decision-2026-11-05-1)** — added 2026-11-06 from the
  [boe-decision-2026-11-05 close-out](events/boe-decision-2026-11-05.md). The MPC raised Bank Rate 25bp to **4%** on an **8–1** vote. Do not take the under on a central-bank strip off surveys and
  polls that close before the bank resets its own projection: the 17 Sep reset moved the strip from 54% to 85% hike and every hold-side read pre-dated it.

- **"A forecast round's two-year modal CPI prints below 2.0% because the curve rose" (FT-boe-decision-2026-11-05-2)** — added 2026-11-06 from the
  [boe-decision-2026-11-05 close-out](events/boe-decision-2026-11-05.md). Table 3.B read **2.0%** at 2028 Q4 (July: 1.9) and the Bank's conditioning path rose to 4.9% end-2027. Do not read a
  higher market curve as a deeper projected undershoot: an energy shock raises the projection and the curve together. The registered baseline also had no like-for-like cell (July's Q3-2028 1.8%
  against a Report that prints year-end quarters only); register the printed quarter.

- **"The hawkish dissent is a stable minority of three or fewer through a forecast round" (FT-boe-decision-2026-11-05-3)** — added 2026-11-06 from the
  [boe-decision-2026-11-05 close-out](events/boe-decision-2026-11-05.md). All **nine** voted to raise (8 for +25bp, Mann for +50bp). Do not carry a bloc size across a meeting where the committee's
  own projection reset; three consecutive meetings of growth plus two hold-side speeches (09-24) were the trend, and the registration called it the weakest test.

- **"No 2026 hike: a strip at 94.6% is wrong against the Bank's own survey and a 64-economist poll" (FT-boe-decision-2026-12-17-1)** — added 2026-12-18 from the
  [boe-decision-2026-12-17 close-out](events/boe-decision-2026-12-17.md). Bank Rate was 4.00% after 12-17 (one hike, 11-05). Same lesson as the 11-05 sibling: surveys that close before the bank
  resets its own projection are stale against the strip; register the test after the reset or not at all.

- **"UK services CPI prints at or below 3.4% in the November data, so the disinflation premise holds into the vote" (FT-boe-decision-2026-12-17-3)** — added 2026-12-18 from the
  [boe-decision-2026-12-17 close-out](events/boe-decision-2026-12-17.md). ONS read **3.7%**, unchanged from October, above the 3.6% kill line. Do not register a three-month-ahead call for a services decline
  on a sticky series with a live energy shock behind it; a flat print was the base case (registered at 3.4%, it rose to 3.7% by October and stayed).

- **"A second hike is delivered on 12-17 because the strip is two-thirds to three-quarters priced" (FT-boe-decision-2026-12-17-4)** — added 2026-12-18 from the
  [boe-decision-2026-12-17 close-out](events/boe-decision-2026-12-17.md). The MPC held 5–4 (four for +25bp). Do not read a 75% hike strip as a majority: it priced a four-vote minority as a five-vote
  one, and press-relayed "February" commentary named the miss branch weeks early. A vote-count test needs the count of members who have said so, not the strip alone.

- **"The Construction Spending headline carries Census's not-significant asterisk because 27 of 29 editions did" (FT-construction-spending-2026-11-02-3)** — added 2026-11-06 from the
  [construction-spending-2026-11-02 close-out](events/construction-spending-2026-11-02.md). Census CB26-176 (September 2026) read **-1.9% (±0.7%)**, no asterisk: 2.7x its own margin of error,
  driven by residential (-5.5% ±1.3%). Do not register a significance call on a series-level base rate when the reference month's own components are already moving (housing starts printed
  -5.2% for the same month on 10-20); register the component, or the sign, and read the soft input first.

- **"A pre-announced quarter's reported figures land inside the company's own ranges" (FT-smci-fq1-2027-results-2026-11-03-1)** — added 2026-11-05 from the
  [smci-fq1-2027-results-2026-11-03 close-out](events/smci-fq1-2027-results-2026-11-03.md). SMCI's formal Q1 FY27 results (8-K Ex. 99.1) reported net sales **$19.9B** and GAAP gross margin
  **12.7%** against pre-announced $18.5-19.5B and 12.0-12.5%: both above the top. Do not treat a preliminary-and-unaudited range as a ceiling; it was a floor here.

- **"A pre-announced quarter still moves the stock at least 7% on the formal print because 7 of its last 10 print-days did" (FT-smci-fq1-2027-results-2026-11-03-2)** — added 2026-11-05 from the
  [smci-fq1-2027-results-2026-11-03 close-out](events/smci-fq1-2027-results-2026-11-03.md). The 11-03 → 11-04 close-to-close was **-5.70%** (open flat, +0.10%, then a session fade). The ten-print-day
  count mixes the pre-announcements themselves with the formal results; of four formal results after a pre-announcement, two cleared 7%. Do not carry that count onto the formal-results day.

- **"Two names reporting in one after-close window react with the same sign" (FT-smci-fq1-2027-results-2026-11-03-3)** — added 2026-11-05 from the
  [smci-fq1-2027-results-2026-11-03 close-out](events/smci-fq1-2027-results-2026-11-03.md). SMCI **-5.70%** against AMD **+1.01%** on 11-04, while DELL fell -8.83%. A shared AI-demand headline
  did not couple the reactions; each traded on its own guide and sector tape. Do not register a same-evening coupling test on the premise that one read-through governs both.

- **"The refunding statement keeps \"at least the next several quarters\" because sizes had been flat for nine quarters and dealers expected it" (FT-39)** — added 2026-11-05 from the
  [treasury-refunding-2026-11-04 close-out](events/treasury-refunding-2026-11-04.md). Sizes held at $58B/$42B/$25B for a tenth quarter, but sb0678 dropped "at least" ("for the next several
  quarters"). Do not register a persistence bet on forward-guidance wording off a run of unchanged editions when the ledger itself names the edit window as live: nine flat quarters said
  nothing about the one quarter dealers had flagged as the venue for a change.

- **"The ECB SPF's modal Q4-2026 deposit rate moves up a bin to 2.75% because a Reuters poll of 73 economists had 64 expecting a December hike" (FT-ecb-spf-q4-2026-10-30-1)** — added 2026-11-05 from the
  [ecb-spf-q4-2026-10-30 close-out](events/ecb-spf-q4-2026-10-30.md). Registered 2026-10-16 off a July baseline of 2.50%; the Q4 report (2–7 Oct, 52 responses) kept the mode at **2.50% (48%)**
  with **43%** at 2.75%. The distribution moved, the mode did not. Do not register a survey's modal bin when the prior split is near even or the panel is a different set of respondents from the
  poll it is borrowed from; register the bin's share (here 43% at 2.75% would have passed) or the mean. The 2027 HICP (2.6%) and 2031 anchor (2.0%) tests passed and are not retired.

- **"A de-risked chip tape rebounds into the print: AMD's print-day close is at or above its close 12 sessions earlier" (FT-amd-fq3-2026-results-2026-11-03-4)** — added 2026-11-04 from the
  [amd-fq3-2026-results-2026-11-03 close-out](events/amd-fq3-2026-results-2026-11-03.md). Registered at $528.75 (10-16) after an 8-session, -18.6% streak; the 11-03 close was **$483.90**
  (-8.5%) after Intel's 10-29 guide-down took AMD -10.9% on 10-30. Do not register a rebound-into-print off a sector streak whose cause is still live: the modern-era D-5→D +2.36%/67% base rate
  says nothing about a window that spans another peer's print and the hyperscaler capex week.

- **"AMD's reaction day is red, because 10 of the last 16 close-to-close reactions were negative" (FT-amd-fq3-2026-results-2026-11-03-1)** — added 2026-11-10 from the
  [amd-fq3-2026-results-2026-11-03 ledger](events/amd-fq3-2026-results-2026-11-03.md). A beat-and-raise (revenue $13.38B, Q4 guide ~$17B) closed **+1.01%** ($483.90 → $488.78) on 11-04.
  Do not carry a 16-print sign tilt (62% negative) onto one print as a directional call; a 60/40 base rate is not a prediction, and the beat itself is the case it never priced.

- **"AMD's print night moves at least 6% close-to-close because 12 of its last 16 did" (FT-amd-fq3-2026-results-2026-11-03-2)** — added 2026-11-10 from the
  [amd-fq3-2026-results-2026-11-03 ledger](events/amd-fq3-2026-results-2026-11-03.md). The 11-03 → 11-04 move was **+1.01%** (open +0.28%); the after-hours spike to +9.4% at the high
  faded through the session. Do not read the fat-tail count as a floor on the move; it describes the distribution, and a print that is priced in lands inside it.
  The S2 flat-by-close guard is untouched (it prices the tail, not the median); a ≥ 6% bar is not a prediction for the next print.

- **"NVDA's reaction window agrees in sign with AMD's because 12 of 16 co-windows did" (FT-amd-fq3-2026-results-2026-11-03-3)** — added 2026-11-10 from the
  [amd-fq3-2026-results-2026-11-03 ledger](events/amd-fq3-2026-results-2026-11-03.md). AMD **+1.01%** against NVDA **-3.17%** (11-03 → 11-04), with QQQ +0.97% — NVDA fell on a day the
  market rose. Do not lean the NVDA 11-18 stance on AMD's night as a gauge; the 0.68 correlation shares market beta and one opposite-sign print is the first read of how thin it is.

- **"A paired-refuted starts-vs-sales homebuilder asymmetry stays refuted when two more reference-month pairs arrive" (FT-new-home-sales-2026-09-24-3)** — added 2026-11-03 from the
  [new-home-sales-2026-09-24 ledger](events/new-home-sales-2026-09-24.md). At 70 pairs the paired Wilcoxon put XHB at p=0.0310/0.0375 and LEN at 0.0386 with the housing-starts session larger,
  from 0.0520/0.0677 and 0.0696 at 68. Do not register "stays refuted" or "stays significant" on a screen sitting at p≈0.05 with two pairs to come: a result that moves across the line on n+2 is
  a coin on the threshold, and the 09-17 pair was the morning after Lennar's own print. The asymmetry is open, unproven, 14-test-multiplicity-fragile and unpositionable.

- **"A benchmark revision leaves a four-month-old wholesale ratio within 0.03 because 9 of the last 12 did" (FT-mwts-benchmark-revision-2026-10-26-3)** — added 2026-11-02 from the
  [mwts-benchmark-revision-2026-10-26 ledger](events/mwts-benchmark-revision-2026-10-26.md). Census restated the June-2026 SA inventories/sales ratio **1.19 → 1.24** (+0.05; inventories +4.42%),
  past the 1.22 line. Do not carry a revision base rate from an archive of routine annual benchmarks onto a batched, off-cycle one: the twelve prior revisions moved recent levels a median
  0.126%, this one about 4%, and the 10-16 retail rehearsal (−4.51%) had already said so.

- **"A builder's pre-open earnings gap is at least 3% in size because 11 of its last 15 were" (FT-dhi-q4-fy2026-2026-10-29-2)** — added 2026-10-31 from the
  [dhi-q4-fy2026-2026-10-29 close-out](events/dhi-q4-fy2026-2026-10-29.md). DHI's FY Q4 print gapped **−0.70%** (close $143.00 → open $142.00), against a 15-print modern mean |gap| of 5.27%.
  The print carried orders −7% y/y and the group rallied through it (ITB +3.49% that day), so the open had little left to reprice. Do not register a size threshold off a heavy-tailed gap sample
  without naming the pre-print regime: the 11/15 record included the two fattest Q4 gaps (−15.07%, −6.84%) and said nothing about a print the sector had already traded into.

- **"The ECI's SA quarterly pace holds at 0.9%, so the y/y breaks its 3.4% flatline at ≥3.5%" (FT-eci-q3-2026-10-30-1)** — added 2026-10-31 from the
  [eci-q3-2026-10-30 close-out](events/eci-q3-2026-10-30.md). BLS printed SA **0.8%** q/q and **3.4%** y/y (3.374% unrounded; NSA 178.738 vs the 178.870 the 3.5% line needed). The arithmetic
  was right to the index point and the bet still missed by 7.6bp. Do not register a persistence bet on a one-tenth rounding threshold off two quarters at the same pace: the line sits inside
  one quarter's normal ±0.1pp wobble, so the registration is a coin on the third decimal, not a read.

- **"The UK domestic-electricity zero rate is a fixed six-month notch; extension needs a fresh SI the Budget will not supply" (FT-uk-electricity-vat-zero-rate-2026-10-01-2)** — added 2026-10-30 from the
  [uk-electricity-vat-zero-rate-2026-10-01 ledger](events/uk-electricity-vat-zero-rate-2026-10-01.md). Budget 2026 (10-28) extended the 0% rate to **1 July 2027** (gov.uk AB26 policy costings;
  −£755m 2026-27, −£305m 2027-28). Do not register "a temporary tax relief lapses on its statutory date" ahead of a fiscal event that owns the extension decision: a sunset written into the
  instrument is a default, and a Budget is the one dated venue built to move it.

- **"A 19.4M-share staged lock-up release (~2 days of volume) moves CBRS no more than an ordinary bad day" (FT-cbrs-lockup-expiry-2026-11-09-1)** — added 2026-10-30 from the
  [cbrs-lockup-expiry-2026-11-09 ledger](events/cbrs-lockup-expiry-2026-11-09.md). The 10-28 tranche day closed **-7.40pp** vs SMH (-5.66% vs +1.74%) on 18.97M shares, past the -5% line,
  the day after a +7.1pp excess day with no filing behind it. Do not register a tranche-day "within noise" claim off five prior tranche days (mean -0.4%, σ 4.4%); n=5 did not bound the tail,
  and a -5% single-day line on this name sits near 1.1σ, so it is crossed often.

- **"A published release hour is the hour the page goes live" (FT-nar-metro-home-prices-2026-10-29-1) and "The autumn FOMC+1 session is an ordinary homebuilder day" (FT-nar-metro-home-prices-2026-10-29-2)** — added 2026-10-30 from the
  [nar-metro-home-prices-2026-10-29 close-out](events/nar-metro-home-prices-2026-10-29.md). NAR's Q3 metro release carried a page stamp of 08:15 ET against a published schedule of 10:00 ET
  (the three earlier 2026 editions matched exactly), and ITB ranged **3.690%** on a session that stacked FOMC+1, GDP and PCE at 08:30 and DHI's pre-open print, against a 2.504% line set from an n=10 null.
  Do not register a publisher's hour as a date-keyed claim off a 3-for-3 record, and do not set a quiet-session line from an n=10 subset when a same-morning builder print is dated.

- **"The annual update does not buy a sub-3.2% core handle, because the underlying series is accelerating into it" (FT-pce-2026-10-29-2)** — added 2026-10-30 from the
  [pce-2026-10-29 close-out](events/pce-2026-10-29.md). September core PCE printed **3.1% y/y** (BEA, 10-29), below the 3.2% line. The 09-15 registration netted a pre-revision Cleveland
  nowcast (3.49%) against a sourced −10 to −30bp revision range; the realized 09-30 revision (−0.36pp on July core) ran past the range's low end. Do not register a y/y-level
  bet that nets a nowcast against a not-yet-published revision: the bet inherits the range's width, and here the range was too narrow by ~20bp.

- **"The October FOMC holds, because the October odds were never October's" (FT-fomc-2026-10-28-1) and "The October FOMC hikes" (FT-fomc-2026-10-28-2)** — added 2026-10-30 from the
  [fomc-2026-10-28 close-out](events/fomc-2026-10-28.md). The Committee held at 3.75–4.00%, 10–2 (Cook, Hammack for a hike). `FT-2` was a plain miss: a 65% hike read registered
  at D-31 fell to 6% by D-6 on two soft prints. `FT-1` was right on the outcome only: its own mechanism kill (a venue above ~30% on the meeting's own conditional) fired at D-31, so the
  cumulative-vs-conditional decomposition was not what produced the hold. Do not register a meeting-outcome bet off a venue quote more than a few data prints old, and do not
  score a decomposition on its outcome when the row names a mechanism kill.

- **"A Liquidity Enhancement Auction in the 11-39y zone reopens under 5% 20-year paper" (FT-jgb-liquidity-enhancement-11-39y-2026-10-27-2)** — added 2026-10-30 from the
  [jgb-liquidity-enhancement-11-39y-2026-10-27 close-out](events/jgb-liquidity-enhancement-11-39y-2026-10-27.md). Registered 2026-09-09 off
  three prints that each took 0.0% 20-year. The fourth took **72.8%** (¥181.2bn of ¥248.9bn; 61.9% without the newly eligible No.197). Do not
  register a segmentation or "market has stopped taking X" claim on a zone off n=3 and a split date picked after seeing the series.

- **"The 25y+ share of an 11-39y Liquidity Enhancement Auction's reopenings stays above its 28.9% share of eligible stock" (FT-jgb-liquidity-enhancement-11-39y-2026-10-27-3)** — added 2026-10-30
  from the same close-out. Registered 2026-09-09 (1.41x / 1.34x / 1.87x, filed MIXED on the size-cut confound). The fourth print, at an unchanged
  ¥248.9bn size, took **3.7%** 25y+ (0.13x). Do not re-register a bucket-overweight test off the post-April-2026 prints; the regime reading did not survive.

- **"META's 2-trading-day excess return vs QQQ around the New Mexico privacy-penalty ruling stays within +/-4%, whatever figure the judge sets" (FT-meta-nm-privacy-penalty-ruling-2026-10-20-1)** — added 2026-10-23 from the [meta-nm-privacy-penalty-ruling-2026-10-20 close-out](events/meta-nm-privacy-penalty-ruling-2026-10-20.md). Registered 2026-10-03 off the unconfounded 10-01 hearing day (+0.1%/+0.4%). The ruling came on 10-21 at **$25B** (past the stance's $20B line) and META 10-20 to 10-22 returned -6.54% vs QQQ -1.83% (**-4.71pt**). Confounded: Meta's Q3 print was after the close the same day (the registration read a stale 10-28 estimate), so this kills the rule as written, not the ruling's isolated price effect. Do not re-register a price-window test around a legal ruling that falls inside a print week; separate the two first, and do not read a hearing day's muted tape as a prior for the number.

- **"The seven-day ECB quiet window carries no `^STOXX50E` close-to-close move >= 1.50% (2x the 0.75% baseline), extrapolated from 13 windows in 2025-26" (FT-ecb-quiet-period-start-2026-10-21-1)** — added 2026-10-22 from the [ecb-quiet-period-start-2026-10-21 close-out](events/ecb-quiet-period-start-2026-10-21.md). Registered 2026-09-05 (0 of 54 trimmed sessions at 2x; 11 of 13 prior windows would have passed). The 10-22 session, day two of the window, closed **-1.94%** on an equity-wide risk-off tape (`^GDAXI` -1.07%, EUR/USD flat); no cause was sourced. Do not register a no-large-move threshold on a quiet window from a thin-tail count: the null is a statement about the 2025 sample, not a property of the gate. The topic-scope test (FT-2) passed and is not retired.

- **"A publisher's skipped GDPNow posting date means no GDPNow vintage exists for that release" (FT-industrial-production-2026-10-16-1)** — added 2026-10-22 from the [industrial-production-2026-10-16 close-out](events/industrial-production-2026-10-16.md). Registered 2026-09-06 from `PostedUpdates` (10-15 and 10-20, no 10-16). The model's own history carries a 10-16 row (GDP 3.643 → 3.566): it re-estimates on every release date and only *posts* on some. Do not infer "no vintage" from the posting schedule; read `TrackingHistory`/`ContribHistory` for the date.

- **"A retail-free G.17 opex Friday ranges under the unconditional 2014-05+ p75 (1.325%) of SPY's close" (FT-industrial-production-2026-10-16-3)** — added 2026-10-22 from the same close-out. Registered 2026-09-06 at class range 0.6602% (p=0.0775); 10-16 ranged **1.652%** on a VIX 16.46 → 19.99 chip/AI sell-off unrelated to the print (gap +0.19%). Do not register an unconditional range bar for a low-impact print; condition on the VIX level or skip the test.

- **"On a zero-rate-move month the foreign long-term Treasury valuation change prints *below* the full-sample intercept (+0.081% of the prior month's base) because the last-12-month residual drift (−0.215pp) persists" (FT-tic-monthly-2026-10-16-2)** — added 2026-10-22 from the
  [tic-monthly-2026-10-16 close-out](events/tic-monthly-2026-10-16.md). Registered 2026-09-08 on August's Δ10Y = 0.0bp. August printed
  **+0.131%** (+$10.2bn on a $7,783.3bn base) — above the line by 0.05pp, ~0.2σ of the model's residual sd. Do not re-register a
  directional drift test on this model off the trailing-residual average: it described the past and missed the one month built
  to measure it. The one-factor model itself passed its band test (FT-1) and is not retired.

- **"September 2026's foreign long-term Treasury valuation change prints *below* the two-window midpoint (−0.0064 − 0.043045 × Δ), because the last-18 intercept (−0.096%) beats the full-sample one" (FT-tic-monthly-2026-11-18-2)** — added 2026-11-24 from the
  [tic-monthly-2026-11-18 close-out](events/tic-monthly-2026-11-18.md). Registered 2026-09-08 on a September Δ10Y that fixed at +54.0bp.
  September printed **−2.281%** (−$180.2bn), above the −2.331% midpoint by 0.05pp. The second consecutive month the trailing-window
  drift lost to the full-sample fit; with the sibling entry above, do not re-register a directional intercept test on this model.
  Its band test (FT-1) passed and the model is not retired.

- **"A hot ISM Services Prices print does not produce a hawkish yield day — `^TNX` is not up by more than its own median
  |move|" (FT-ism-services-2026-11-04-1)** — added 2026-10-16 from the
  [ism-services-2026-11-04 pulse](events/ism-services-2026-11-04.md). Registered 2026-09-08 at n=9 as the narrow successor to a
  voided test. On the 2026-10-05 print (Prices **74.0**) `^TNX` closed **+0.644%** vs the 0.627% bar — a kill by 0.017pp,
  ~3.4bp of yield. Do not re-register "no ordering" for this release off a median-|move| threshold on one day: the margin is
  inside the noise of how the median is estimated (0.627 → 0.638 as sessions were added). The surviving question is the
  ordering across releases (Spearman +0.225 at n=10, insignificant), which needs the 11-04 print, not a threshold.

- **"A proportional restatement of retail cancels in the total business inventories/sales ratio, so the restated June ratio stays
  within 0.01 of its pre-restatement print" (FT-mtis-2026-10-15-2)** — added 2026-10-16 from the
  [mtis-2026-10-15 close-out](events/mtis-2026-10-15.md). Registered 2026-09-06: June 2026 re-prints at 1.29–1.31
  (was 1.30). It re-printed **1.33**: the AIES restatement moved retail inventories **+4.8%** and retail sales
  **−3.4%** — opposite signs, ~8pp of asymmetry — so the weight coincidence (retail 30.4% of inventories, 31.5% of
  sales) that makes a *proportional* move cancel was irrelevant. Do not carry any pre-2026-10-15 total-business
  ratio level (1.28 trough, 1.30 June, percentile ranks) across the restated basis; re-derive levels from the
  post-restatement series.

- **"A ±5-point window around the prior month's value is a sharp test that the Empire State headline is
  unforecastable" (FT-empire-state-mfg-2026-10-15-2)** — added 2026-10-16 from the
  [empire-state-mfg-2026-10-15 close-out](events/empire-state-mfg-2026-10-15.md). Registered 2026-09-08:
  the October headline prints outside 15.6–25.6 (±5 of August's 20.6), registered 64%. It printed **25.5**,
  inside the window by 0.1, after a +17.9 September-to-October swing (92nd percentile of 303 monthly
  moves). The window compares two months that straddle a swing, so it scores a coincidence of landing
  spot, not the volatility. Do not re-register a "differs from t−2 by more than N" test for a diffusion
  index; condition on the one-month move (e.g. |Δ| above the 11.2 median) instead.

- **"Prices paid is persistent enough to forecast a next print at or above 50" (FT-empire-state-mfg-2026-11-16-1)** — added
  2026-11-17 from the [empire-state-mfg-2026-11-16 close-out](events/empire-state-mfg-2026-11-16.md). Registered
  2026-11-05 at 84% off a lag-1 ρ of 0.931 and a 32-of-38 base rate after a print at or above 55. It printed
  **45.9** (Oct 59.5, −13.6, the 4th percentile of monthly moves), z = −1.56 against the fit's own residual sd.
  The re-fit through November barely moves ρ (0.925), so the fit is not what broke — a 16% tail landed. Do not
  re-register an at-or-above-the-line test for a diffusion index from a level alone; condition on the
  one-month move or the six-month-ahead reading, and size the registered probability to the model-free
  count (7 of 39 below 50 after a print at or above 55), not the AR(1) alone.

- **"A WPSR sign-match test (commercial-crude draw/build vs WTI close-to-close) generalizes as `print ignored` on a dense macro morning" (FT-eia-weekly-petroleum-status-2026-10-15-2)** — added 2026-10-16 from the [eia-weekly-petroleum-status-2026-10-15 close-out](events/eia-weekly-petroleum-status-2026-10-15.md). Registered 2026-09-30; the 10-15 print was an -8.557 mb draw and WTI closed +3.0%, a matched pair. WTI's rally was already in by 11:55 ET (about +0.3% across the 12:00 release), so the sign rule misattributes a session move to the print. Do not re-register a daily-close sign test for a mid-day release; use the bars either side of the release time.

- **"The 09-10 operation's 23-issue spread is a regime change in how the long end buys"
  (FT-treasury-buyback-10y20y-2026-10-15-4)** — added 2026-10-16 from the
  [treasury-buyback-10y20y-2026-10-15 close-out](events/treasury-buyback-10y20y-2026-10-15.md). The
  10Y-20Y operation accepted **3 of 42** issues ($5.580B of $6.000B in one line) on 6.81x cover, the
  kill clause (*5 or fewer*). Breadth follows a thin book (1.75x → 23 issues), not a regime; do not
  re-register an issue-count call without conditioning on the offer book.

- **"The eligible CUSIP count is point-predictable from the 20Y-exclusion rule"
  (FT-treasury-buyback-10y20y-2026-10-15-1)** — added 2026-10-16 (scored KILL 2026-09-15, omitted from
  this list then). The list printed 40, not 39, and has since printed 41 and 42: it is not monotone
  (CUSIP churn in and out). The mechanism passes without a count (`FT-…-3`, three operations); do not
  re-register a count.

- **"The September PPI's core 12-month rise is a soft-base artifact, so read the core y/y into a soft base month as mechanical"
  (FT-ppi-2026-10-15-1)** — added 2026-10-16 from the
  [ppi-2026-10-15 close-out](events/ppi-2026-10-15.md). Registered 2026-09-15: core-ex-trade-services
  12-month ≥ 4.8% on a m/m ≤ +0.4%. The 10-15 release printed **5.0% on +0.5% m/m** (final demand
  +1.3% m/m, 6.3% y/y, the largest advance since March 2022; gasoline +20.3%). The base-month identity
  was accurate to ~0.1pp but the rise was earned. What survives: the identity as arithmetic. Do not
  re-propose a "mechanical lift" read of a core y/y in a month where energy or transport is already
  running hot; check the m/m first.

- **"A chair-less, contested standing committee still files its quarterly report" (FT-unsc-iran-panel-mandate-expiry-2026-09-26-2)** — added 2026-10-15 from the [unsc-iran-panel-mandate-expiry-2026-09-26 forward-test scoring](events/unsc-iran-panel-mandate-expiry-2026-09-26.md). Registered 2026-09-04 on a Secretariat cycle table listing 12 March and 9 June 2026 as 1737 Committee report dates. Security Council Report shows those were briefings: China and Russia objected to the draft 90-day report in March, June and September, so no report was presented. Do not read a mandate-cycle table's occurrence dates as delivery of a document; check that a report was adopted, not that a meeting was held.

- **"A Social Security COLA projection that needs September to accelerate is running hot; fade it toward the
  last locked month's y/y" (FT-ssa-cola-2027-2026-10-14-1)** — added 2026-10-15 from the
  [ssa-cola-2027-2026-10-14 close-out](events/ssa-cola-2027-2026-10-14.md). Registered 2026-09-04 as
  "COLA lands at 3.5% or below", re-centred to 3.5% on 09-30 after August CPI-W printed 3.522%. SSA
  announced **3.6%** on 10-14: September CPI-W ran **+3.9% y/y** against the ≈3.58% that 3.5% needed
  (press-reported; bls.gov and ssa.gov 403 to this lane). What survives: the CPI-W-ratio identity and the
  FT-2 date coupling (announced the same day as the September CPI). Do not re-propose a "hold the last
  locked month" neutral path for the final leg of a three-month average, and do not fade an advocacy-group
  estimate off two of three months.

- **"A calendar-tagged `Bund 30 Y` second line on a multi-ISIN auction is genuinely 30-year paper"
  (FT-bund-30y-auction-2026-10-14-5)** — added 2026-10-15 from the
  [bund-30y-auction-2026-10-14 close-out](events/bund-30y-auction-2026-10-14.md). Registered
  2026-09-30 on the Finanzagentur press release's `Bund 15/20/30 R` footnote. The 10-08 notice named
  **DE000BU2T000, a 2047 (20-year) bond**, the same outcome as 09-16. Only EUR 747m of the EUR 2.5bn
  was 30-year paper. Do not size or band a "two 30Y lines" auction off the website calendar's generic
  `Bund 30 Y` label; read the tenor off the announcement notice.

- **"A Bobl vintage's softening demand shows as a rising yield and an allotment inside the recent-regime
  band" (FT-bobl-5y-auction-2026-10-13-1, -2)** — added 2026-10-14 from the
  [bobl-5y-auction-2026-10-13 close-out](events/bobl-5y-auction-2026-10-13.md). Registered 2026-09-30
  on DE000BU25075's four taps (yield 2.89% to 3.28%) and a 2026-only allotment band of EUR 3,676–3,907m
  (n = 7). The 10-13 reopening allotted **EUR 3,352m** (bids 3,607, bid-to-offer 0.72x, retention
  33.0%) and printed **3.22%**, 6bp *under* the prior tap. Demand broke the band downward while the
  yield eased. What survives: the 12-01 taper is untested (FT-3, open). Do not re-propose a
  demand-softening-means-rising-yield read off one vintage's auction-day yields, which mostly track
  the market level on each date; the allotment band needs at least the 11-03 tap before re-use.

- **"TLT has decayed to ~0.73–0.80× of its trailing-20 volume on a Columbus Day closure, so long Treasuries
  are no longer the thin leg" (FT-sifma-bond-market-closure-2026-10-12-2)** — added 2026-10-13 from the
  [sifma-bond-market-closure-2026-10-12 close-out](events/sifma-bond-market-closure-2026-10-12.md).
  Registered on a 2014–2025 era split (n=12) that put TLT's median at 0.730×; the 2026-10-12 session printed
  **0.311×** (15.35M vs a 49.30M median), against a 0.60× line. SPY ran 0.420× the same day, so part of the
  thinning was market-wide, but the claim itself failed. Do not carry a TLT Columbus/closure depth guard
  above ~0.5× without conditioning on the equity control; the companion LQD guard (FT-1, 0.206×) passed.

- **"The full wholesale report revises the advance inventories m/m by 0.1pp or less" as a flat one-month
  bet (FT-wholesale-trade-2026-10-08-3)** — added 2026-10-09 from the
  [wholesale-trade-2026-10-08 close-out](events/wholesale-trade-2026-10-08.md). Registered on a 6-of-8
  modal bound (75%) with no August pair in the sample; August 2026 printed **+0.7% advance → +0.5% full**,
  a **−0.2pp** revision, the first miss of that bound (sample now 9 pairs: ≤0.1pp **6 of 9**, max still
  0.3pp). It landed in the last cycle before the 2026-10-26 AIES restatement, where the same revision also
  moved GDPNow's inventories line −0.0952pp; do not re-register the 0.1pp bound as exceptionless, and do
  not read it as a regime without a second pre-benchmark edition.

- **"The 2026-11-09 solo GDPNow vintage moves change-in-inventory-investment by 0.10pp or more", registered
  LOUD against an 84.6%-quiet structural cell on a September class of n=5
  (FT-wholesale-trade-2026-11-09-1)** — added 2026-11-10 from the
  [wholesale-trade-2026-11-09 close-out](events/wholesale-trade-2026-11-09.md). The vintage moved
  **−0.0661pp** (0.5897 → 0.5236), quiet; the September class becomes n=6, median 0.1261pp, 3 of 6 quiet. Do
  not cite the September reference month as a reason to expect a loud wholesale vintage; the early-quarter
  posting position (solo, prior-quarter) is the better predictor.

- **"SPY's session range is below the unconditional 0.977% baseline on a Monday, CPI-eve, wholesale-release
  day" (FT-wholesale-trade-2026-11-09-2)** — added 2026-11-10 from the same close-out. The session printed a
  **1.90%** range (+2.37% close to close, VIX 25.64 → 19.92) after a 4.54% range the Thursday before; the
  stacked-quiet classes were fitted in a VIX ~14.5 regime. Do not register a session-range bet from
  unconditional class medians without conditioning on the prior close's VIX regime.

- **"SPY's 10:00-11:00 ET range is below 30.3% of the session range on an SEP decision day with a 10:00
  print" (FT-wholesale-trade-2026-12-09-2)** — added 2026-12-10 from the
  [wholesale-trade-2026-12-09 close-out](events/wholesale-trade-2026-12-09.md). The share printed
  **30.32%** (3.969 of 13.090), killed by 0.003 of a SPY dollar against a one-decimal p25; the 14:00-16:00
  share was 79.5% and the 10:00 bar moved -0.05%. Do not cite this as a refutation of the compression
  ordering, and do not register a session-share line at a rounded quartile without a stated tolerance.

- **A pooled $22B-reopening bid-to-cover band of 2.30–2.52, registered at D-92 for the FOMC-then-CPI
  session (FT-treasury-30y-bond-2026-12-10-3)** — added 2026-12-11 from the
  [treasury-30y-bond-2026-12-10 close-out](events/treasury-30y-bond-2026-12-10.md). The 12-10 reopening
  cleared **2.57** at **5.300%** (indirect 70.8%, dealer 8.1%), the third consecutive reopening above
  2.52 after 09-10 (2.61) and 10-08 (2.54). It broke upward, so no weak-demand reading fired, and the
  FOMC-then-CPI arrangement left no footprint. Do not re-register the n=20 band for a later reopening;
  condition on the recent regime, and note the 5.300% yield sits against the "higher yield pulls in end
  investors" reading from the 10-08 entry below (one print; the correlation was not recomputed).

- **A 30Y reopening's bid-to-cover band as "yield-insensitive", registered as 2.30–2.52 on evidence that
  stopped at a 5.058% clearing yield (FT-treasury-30y-bond-2026-10-08-1)** — added 2026-10-09 from the
  [treasury-30y-bond-2026-10-08 close-out](events/treasury-30y-bond-2026-10-08.md). The 2026-10-08 second
  reopening cleared **2.54** at **5.618%**, the first second reopening of 19 cycles outside the band and
  the second print in a row above it (09-10 R1: 2.61 at 5.308%). The two band breaks are the two
  highest-yield prints in the modern $22B series, and across its 22 prints corr(yield, bid-to-cover) is
  +0.413. Do not re-register a pooled band, or a "steadiest leg" claim, without conditioning on clearing
  yield or restricting it to the yield range the evidence covers. The companion mean-reversion fit
  (FT-3, passed on its threshold) lost its support in the same print: corr(R1,R2) −0.506 → −0.070.

- **"A $4B-or-larger buyback fills on cover ≥ 2.50x" as a two-sided 20Y-30Y call
  (FT-treasury-buyback-20y30y-2026-10-08-3)** — added 2026-10-09 from the
  [treasury-buyback-20y30y-2026-10-08 close-out](events/treasury-buyback-20y30y-2026-10-08.md). The
  operation filled its `$6.000B` cap in full on cover **2.481x** (`$14.886B` offered), the row's own
  kill clause (*cover below 2.50x with a full fill*). The sub-2.56x record at caps ≥ $4B goes from 0 of 19
  to 1 of 20; do not re-register the floor as exceptionless, and do not set a threshold finer than the
  1.74x–2.48x gap this bucket has observed.

- **"The 09-24 under-fill is the new normal for the 20Y-30Y bucket" (FT-treasury-buyback-20y30y-2026-10-08-4)**
  — added 2026-10-09 from the same close-out. Registered at D-7 on one in-bucket print (`$10.468B` book,
  68.0%); the 10-08 book was `$14.886B` (+42% in two weeks) and the cap filled at 100%. One offer book
  is not a regime; do not re-register a regime call on a single operation's book.

- **"Capital goods is the largest-magnitude import end-use mover" as a one-month bet on a 2026 regime
  (FT-intl-trade-full-report-2026-10-06-3)** — added 2026-10-07 from the
  [intl-trade-full-report-2026-10-06 close-out](events/intl-trade-full-report-2026-10-06.md). Registered
  on a 71% in-regime base rate (5 of the last 7 months); August 2026 data printed industrial supplies
  **+$9,130M** (crude oil +$3,324M, nonmonetary gold +$3,104M) over capital goods **+$6,152M**, and the
  AI-hardware trio (computers, accessories, semiconductors) netted only **+$351M** against 102% of the
  move in July. A "largest of six" claim inherits the volatility of the two commodity-driven lines
  (crude, gold) that can swamp any single month; do not re-register it as a one-month test without
  conditioning on them. The stance's own two-print version stays open until the 11-04 report.

- **"Duration discount": MRVL underperforming NVDA over the three weeks after the 9/14 AI-pacing shock (FT-mrvl-investor-day-2026-10-06-3)** — added 2026-10-07 from the
  [mrvl-investor-day-2026-10-06 close-out](events/mrvl-investor-day-2026-10-06.md). Registered on one shock day plus one quarter of cross-section: the complex sorted by how back-loaded each name's disclosed revenue was. Over close 2026-09-15 → close 2026-10-06 MRVL returned **+29.46%** against NVDA's **+12.76%** (Yahoo adjusted daily bars, cache busted), the opposite ordering. The row itself named beta as an unresolved confound; the window confirms it dominates. Do not re-register a relative-return ordering built on a single-day sort of a high-beta name against a low-beta one without a beta-adjusted benchmark.

- **Services wage stickiness at t+1 as a ≥-series-average test, registered High on a 95% base rate
  (FT-dallas-fed-tssos-2026-09-29-1)** — added 2026-10-06 from the
  [dallas-fed-tssos-2026-09-29 forward-test scoring](events/dallas-fed-tssos-2026-09-29.md). The
  September 2026 TSSOS wages & benefits index printed **15.1** against the 15.4 line (Aug 18.8), a
  0.3-point miss on a 3.7-point drop. Do not re-register a High-confidence test whose threshold is
  the series average itself: the margin is smaller than one month's σ, so a 95% historical rate
  carries no cushion. A threshold needs a stated margin below the mean.

- **ISM Services Employment sub-50 as a survey-internal reading that persists against positive
  payrolls (FT-ism-services-2026-10-05-1)** — added 2026-10-06 from the
  [ism-services-2026-10-05 close-out](events/ism-services-2026-10-05.md). Registered as a joint
  prediction (positive September payrolls **and** Employment < 50, base rate ≈52%). Payrolls held
  (+29k) but Employment printed **50.1**, so the registered "Employment ≥ 50" kill clause fired. A
  0.1pt crossing on the cycle's largest payroll miss: the disagreement streak (13 of 18 months) ended,
  but this does not show the sub-index re-coupled to labor. Do not re-propose the joint test without a
  stated margin around 50 — a threshold that a one-tenth rounding step flips is not a test of the
  relationship.

- **The disappearing index effect, tested at a single-name threshold set before the additions were
  known (FT-sp-rebalance-proforma-2026-09-04-1)** — added 2026-09-22 from the
  [sp-rebalance-proforma-2026-09-04 close-out](events/sp-rebalance-proforma-2026-09-04.md). All
  three S&P 500 additions named in the 2026-09-04 release (effective at the 2026-09-18 close)
  cleared the registered ≥+3% excess-vs-SPY trigger over close 2026-09-04 → close 2026-09-18: Bloom
  Energy (BE) +6.15%, Everpure (P) +5.76%, Illumina (ILMN) +10.91%, against SPY −1.10% over the same
  window (Yahoo daily bars, raw closes). The close-out itself had already flagged this trigger as
  miscalibrated — an 83% base rate of at least one of the three clearing +3% on noise alone, measured
  against their own trailing-year dispersion (BE 113.5% annualized vol) — and registered a calibrated
  companion, `FT-sp-rebalance-proforma-2026-09-04-2` (equal-weight basket excess vs a +15.81% p90
  threshold), which **passed** at +7.61%. **What this does and does not refute:** the raw single-name
  ±3% inclusion trigger is dead as written — sized to Greenwood & Sammon's ~1.0% published average
  rather than to these three names' own realized volatility, it could not help but fire regardless of
  whether the index effect held. The calibrated companion is the test that actually speaks to the
  disappearing-index-effect claim, and it corroborates the null. Do not re-propose a single-name flat
  ±3% inclusion trigger without scaling it to the named symbols' own realized dispersion first — the
  generalizable lesson the close-out banked.

- **Long-end demand read as price-elastic off a single reopening, and the test written to check
  whether that travels to the next long-duration auction (FT-treasury-30y-bond-2026-09-10-2)** —
  added 2026-09-22 from the
  [treasury-30y-bond-2026-09-10 close-out](events/treasury-30y-bond-2026-09-10.md). The 09-10
  reopening of CUSIP 912810UW6 stopped 2.7bp **through** a 5.335% when-issued at bid-to-cover 2.61,
  indirects 79.33% — the best-demanded 30Y auction of 2026 on every published measure, against a
  founding leg that read three prior tailed long-end auctions as demand deterioration. The test
  chose the nearest confound-free long-duration tenor to check whether that reading generalizes:
  the 2026-09-15 20Y reopening (CUSIP 912810UX4), size fixed at $13.0B two hours before the 09-10
  auction's own close, so no supply surprise was available to it. It printed bid-to-cover **2.57**
  (clears the ≥2.45 half) but a **positive tail of 2.0bp** against a ~5.400% when-issued (TreasuryDirect
  publishes no WI; three independent secondary reports agree on 2.0bp) — the tail half of the kill
  switch alone is enough to kill it, regardless of the cover reading. Indirect participation fell to
  ~52%, well below the 09-10 reading and below this ledger's tracked 2026 range. **What this does and
  does not refute:** the 09-10 auction's own strong print stands as a primary-sourced fact; what dies
  is the claim that its price-elasticity generalizes to the next long-duration reopening five sessions
  later. Do not re-propose "one auction's strong indirect bid signals a durable long-end demand shift"
  without a second confirming instance at a comparably elevated yield level — n=1 killed on its first
  out-of-sample test, same shape as the housing-starts ladder above.

- **A UN mandate deadline landing on quarter-end reads as contaminated by construction, tested
  against the registered 0.31% SPY floor (FT-unsc-haiti-gsf-mandate-expiry-2026-09-30-1)** — added
  2026-10-02 from the
  [unsc-haiti-gsf-mandate-expiry-2026-09-30 close-out](events/unsc-haiti-gsf-mandate-expiry-2026-09-30.md).
  SPY's actual 2026-09-30 close-to-close move was **−0.205%** (764.20 → 762.63, re-pulled
  cache-busted `market-data.mjs` bars), *below* the six-observation Haiti-deadline median (0.31%)
  this ledger's initial research treated as the floor a contaminated date would clear — the
  kill-switch condition exactly as registered. **What this does and does not refute:** the
  corridor density this leg measured is a fact (56 adjacent events, 17 sharing the date itself, two
  of the last six September quarter-ends historically clearing 1.04%), but the close-out's own read
  already named why this particular quarter-end stayed quiet — the government-funding-deadline
  branch had been defanged three weeks earlier (H.R. 6500 signed 2026-09-02) and PCE printed
  without a surprise large enough to move SPY beyond its ordinary range. Do not re-propose "UN
  deadline + quarter-end density predicts an outsized move" without first checking whether the
  corridor's other high-impact legs are still live going into the date, not merely present on the
  calendar.

- **A scheduled reset of the same quantity a conditional threshold test checks defuses that test by a
  measured base rate (FT-russell-style-quarter-end-capping-effective-2026-09-30-1 and -2)** — added
  2026-10-01 from the
  [russell-style-quarter-end-capping-effective-2026-09-30 close-out](events/russell-style-quarter-end-capping-effective-2026-09-30.md).
  The founding leg measured, across five years of real prices, that resetting the Russell US Style
  over-4.8%-company cohort to 45% sixteen days before the quarter-end 48% breach test cuts the
  probability of that test firing roughly sevenfold (4.02% vs 28.96% un-reset) — a clean, well-sourced
  base-rate argument. It failed on its own first live test: the reset (2026-09-09 cut-off, effective
  2026-09-21) did not bring IWY's cohort to ~45% as assumed — the real, non-drifted 2026-09-21 holdings
  already read **50.01%**, because a sixth company (META) crossed *into* the over-4.8% cohort between
  the review's cut-off and its effective date, which the reset mechanism has no way to anticipate.
  Reconstructed from real prices bracketing that real snapshot, the cohort stayed above the 48% trigger
  itself through the 2026-09-25 test date (≈49.6%). **What this does and does not refute:** the
  sevenfold-reduction arithmetic is correct as a *historical base rate* for a cohort whose membership is
  frozen at the reset — it is not a safe stand-in for *this specific* post-reset cohort, because the
  gap between a reset's cut-off and its effective date is enough time for a new name to cross the
  per-company inclusion threshold and the reset doesn't catch it. Do not treat "a scheduled reset of a
  threshold quantity defuses the downstream test" as reliable without re-measuring the cohort's actual
  post-reset composition — membership can move between the reset's own cut-off and effective dates, not
  just the drift the base rate already prices in.

- **The Russell month-end sheet's "a 09-09 reset puts IWY at about 45% by the 09-21 open" leg
  (FT-russell-style-month-end-capping-effective-2026-10-30-2)** — added 2026-11-04 from the
  [russell-style-month-end-capping-effective-2026-10-30 close-out](events/russell-style-month-end-capping-effective-2026-10-30.md).
  Same observation as the entry above, scored on this sheet's own row: the real 2026-09-21 holdings
  read IWY's cohort at **50.01%**, not at or below 45.5%, because META crossed into the cohort between
  the cut-off and the open. Do not re-propose a drift window that starts from "reset to the cap" without
  reading the cohort in the first real post-open holdings file; the 34-session 19.61% figure rested on
  that start and was superseded at the D-14 pulse.

- **A French flash PMI's own-hours footprint on the CAC-minus-DAX residual, measured as genuinely
  absent at registration (FT-sp-global-flash-france-pmi-2026-09-23-1)** — added 2026-09-24 from the
  [sp-global-flash-france-pmi-2026-09-23 close-out](events/sp-global-flash-france-pmi-2026-09-23.md).
  Registered on a 60-session base finding the residual quiet on three prior flash mornings; scored
  on 2026-09-23 itself, the residual over 07:00-08:55 UTC ranked **p100** of 58 sessions — the single
  most extreme reading in sample — killing the "no footprint" prediction on the letter of its own OR
  kill switch. **What this does and does not refute:** the France-only raw CAC move in its own
  07:15-07:30 window stayed an ordinary p69, even against the largest French PMI beat in over two
  years (composite 48.5 to 51.2, crossing above 50 for the first time since its contraction began) —
  so the extreme residual reading traces to the DAX falling -0.87% (2nd-lowest of 58 sessions) while
  Germany's own Flash PMI printed a strong beat (composite 53.8, an 11-month high) the same morning,
  the opposite of what a German-PMI-driven decline would look like. The kill is correct by the test's
  own letter, but the evidence argues the CAC-minus-DAX construction is contaminated by idiosyncratic,
  PMI-unrelated single-market noise on mornings when Germany also prints — exactly the CAC-40-is-the-
  wrong-index limitation the registering document flagged before scoring. Do not re-propose this
  construction on the CAC 40/DAX pair without switching to an instrument genuinely exposed to French
  conditions alone (a domestic French mid-cap index, or the OAT-Bund spread) — the generalizable
  lesson this close-out banked.

- **A positional nowcast "ladder" derived from a post-hoc subdivision of one archive, falsified on
  its first out-of-sample instance (FT-housing-starts-2026-09-17-1)** — added 2026-09-18 from the
  [housing-starts-2026-09-17 close-out](events/housing-starts-2026-09-17.md). Leg 2 of that
  document's initial research (2026-09-06) subdivided the `housing-starts-2026-10-20` sibling's
  in-quarter/post-quarter GDPNow-contribution split into three positions per nowcast quarter (R1/R2/R3
  at 0.1020/0.0726/0.0250pp, n=48/47/48, monotone, p=0.038 and p<0.0001) and placed the 2026-09-17
  vintage on the louder **R2** rung, predicting \|Δ residential\| ≥ 0.0250pp (the R3 rung's own
  median — registered against the quiet rung, not a flattering one). The actual 2026-09-17 08:30
  vintage moved residential by **0.01737pp** — below the floor, an R2 vintage landing in the R3 band.
  **Why this is a clean kill and not bad luck: the test was written to be falsifiable at exactly this
  bar, and the base rate it was scored against (77.1% of R2-solo vintages clear 0.0250pp) already
  said roughly 1 in 4 would not — this was that one, on the very first live instance.** The two
  controls that motivated the ladder (pooled non-starts and construction-spending vintages both
  "hump" instead of declining monotonically) remain correctly measured; what breaks is the claim that
  *this specific print* would land on the louder rung. **One detail that must travel with the kill:**
  the parent stance — *stand aside, `symbols: []`, no instrument* — was never contingent on the
  ladder and does not change; a killed nowcast-positioning test costs nothing because nothing was
  risked on it. **What is still open:** `housing-starts-2026-10-20`'s own `FT-…-10-20-1` (scoring
  2026-10-23) is the corridor's next live test of whether this is one miss or a pattern — the
  archive it depends on (`GDPTrackingModelDataAndForecasts.xlsx`'s `ContribArchives` sheet) has not
  extended past 2026-07-28 as of this kill, so that scoring session may hit the same staleness this
  one worked around via the workbook's live `Contributions` sheet instead.

- **An execution base rate built entirely under one cap, left unrevised once a later forward test
  in the same document found the mechanism was cover rather than cap identity
  (FT-treasury-buyback-7y10y-2026-09-17-2)** — added 2026-09-18 from the
  [treasury-buyback-7y10y-2026-09-17 close-out](events/treasury-buyback-7y10y-2026-09-17.md). Leg 2
  of that document's initial research (2026-09-08) built its headline finding — "the least-used
  instrument in the entire program" — on nine operations run entirely under the bucket's **old $2B**
  cap: zero full fills, mean accepted $414M, median $210M. `FT-…-2`, registered the same day,
  extrapolated that regularity forward against the **new, doubled $4B** cap sb0607 had just set,
  correctly re-deriving the percentage bound (30% of $4B = $1.2B) but predicting accepted par would
  still land under **$1.066B** (the old-cap era's all-time high). The operation accepted **$2.385B —
  59.6% of cap, 2.24× the prior maximum** — clearing both legs of the kill line by roughly 2x. **The
  base rate was not wrong; it was never re-priced against a mechanism the same document already
  had.** Two days after leg 2, at D-7 (2026-09-10), this document registered `FT-…-3`: fill against
  cap is a step function of **cover** (offered ÷ cap), not of bucket identity, across all 100 nominal
  liquidity-support operations ever run. Once the cap doubled, this bucket's historical dealer-offer
  volume (this operation offered $9.74B — its second-highest ever) produces a **lower** cover against
  the larger denominator, and lower cover was already known, by 09-10, to sit in a much-higher-fill
  band above 1.5x. **Why this is a clean kill and not bad luck: the same document's own later test
  supplies the correct joint prediction.** Priced against `FT-…-2`'s history-only frame, $2.385B is
  an outlier; priced against `FT-…-3`'s cover mechanism (2.435x cover, the 1.5–3x band's own 58.8%
  historical mean fill), the realized 59.6% fill is close to exactly what the mechanism predicts.
  **Do not leave a bucket-level execution bound standing once a later test in the same document
  identifies the real driving variable — re-price the earlier bound jointly, or restate it
  conditionally** (here: *"under $1.2B if cover stays below 1.5x; a materially larger take if the
  doubled cap runs at this bucket's historical offer volumes"* would have described 09-17 exactly).
  **One detail that must travel with the kill:** the parent stance — *read it, do not trade it* —
  was **correct and cost nothing**, and the eligible-list derivation (legs 4–5) and the cap-parity
  correction (leg 3) both held. A killed execution test broke the doc's headline framing
  ("least-used instrument"), not the stance, and not the cover mechanism it also carries — which
  passed its own first live test in this bucket, in direction, on the same print.

- **A base rate read off one regime, when the sibling forward test in the same document predicts
  crossing into the other (FT-treasury-buyback-tips-10y30y-2026-09-15-1)** — added 2026-09-16 from
  the [treasury-buyback-tips-10y30y-2026-09-15 close-out](events/treasury-buyback-tips-10y30y-2026-09-15.md).
  It held that in long TIPS "the cap is decoration and Treasury's bid is the constraint," and
  predicted the 2026-09-15 operation would accept **under $250M** of a $500M cap. It accepted
  **$500M — the full cap**, on **$2,088M** offered: the first cap fill in the label's history and
  the largest par ever offered into a long-TIPS buyback. **The base rate was not wrong; its
  universe was.** The claim rested on the four operations under the current `10Y to 30Y` label
  ($142M/$108M/$110M/$91M, 9.1–14.5% hit rates) with the predecessor `7.5Y to 30Y` history
  **deliberately excluded** as "not the same instrument." Pool all **15** long-TIPS operations since
  2024-04-17 and the excluded half carries the regime the test walked into: **every operation with
  ≥ $1.49B offered filled ≥ 81% of cap (6 of 6, five at 100%); every one with ≤ $1.40B filled ≤ 65%
  (8 of 8)**. Fill tracks **par offered**, not a fixed Treasury reservation posture. **Why this is a
  clean kill rather than bad luck: the same document predicted the crossing.** Its sibling
  FT-…-**2** argued the 110-day gap — the longest in the series — would rebuild offers past **$900M**,
  and it **passed at $2,088M**. Priced marginally the two are consistent (9.1–14.5% of $900M is
  $82–130M); priced jointly against the pooled record they are contradictory, because the cap starts
  binding around $1.4–1.5B. **Do not register an execution base rate from a sub-sample when another
  test in the same document predicts moving the variable that defines the sub-sample** — when two
  forward tests share a mechanism, state the joint region (here: *"$60M–$200M if offers stay under
  ~$1.4B; a cap fill above it"*), which would have described the print exactly. **The tell,
  generalized:** an honest limit that says *"this history is not pooled here"* is a flag on the
  live load-bearing assumption, not a disclaimer to be discharged by writing it down — go and check
  what the excluded data would have predicted before the test is registered. **One detail that must
  travel with the kill:** the parent stance — *read it, do not trade it* — was **correct and cost
  nothing**, and the framing leg strengthened (the 2026 long-end selloff is **88% real yield**, the
  30Y breakeven never left 2.15–2.34%). A killed execution test is not licence to drop the
  operation type from coverage, and the offer-threshold finding it produced is worth more than the
  test would have been had it passed.

- **A published elasticity applied to a realized price where the paper's regressor is an
  *expectation* (FT-umich-sentiment-prelim-2026-09-11-2)** — added 2026-09-15 from the
  [umich-sentiment-prelim-2026-09-11 close-out](events/umich-sentiment-prelim-2026-09-11.md). It
  bounded the September UMich year-ahead inflation expectation at **≤4.2%** (an up-move of ≤0.2pp)
  by multiplying FRBSF Economic Letter **2026-24**'s **+0.24pp per 10pp** coefficient against the
  **realized** in-window pump move of **+2.2% m/m**. The print was **4.6%** — three times the bound,
  and past the row's own **≥4.3%** kill line. **The coefficient was not wrong; the input was.** That
  paper keys to a revision in **expected** gas-price growth, and +0.6pp through it requires a
  **~25pp** expectational revision — which no realized series in the window approaches (EIA Jul
  **$3.932** → Aug **$4.058** → AAA at the 09-07 cut-off **$4.1505** is **+5.6%** cumulative; BLS's
  seasonally-adjusted August gasoline index **+3.9%**) and which the window's *forward-looking* shock
  supplies easily: **Brent +8.7%** (88.58 on 08-25 → 96.28 on 09-04), US strikes across Iran on
  09-01, Iran's 09-07 Hormuz headline, a record Labor Day pump average and a record diesel print.
  **The survey separates the two channels itself, which is why this is a clean kill rather than a
  near miss:** the **Expectations** sub-index fell **−11.1% m/m** against **−1.9%** for **Current
  Economic Conditions**, a 5.8x split, and the director's commentary names year-ahead expectations
  for personal finances and business conditions as what "plunged." A realized-price shock lands on
  current conditions; this one did not touch it. **Do not re-propose a magnitude bound built from a
  realized price when the cited coefficient's regressor is an expectation** — read the paper's
  left- and right-hand variables before sizing anything with it. **The tell, generalized and worth
  more than the rule:** the parent doc's *prose* had been carrying a war for four rows while its
  *arithmetic* carried a pump price. When those two disagree inside one document, the arithmetic is
  the part to re-derive. **One detail that must travel with the kill:** the sibling direction test
  (`-1`, "year-ahead prints above 4.0%") **passed** on the same print, so the transmission mechanism
  is intact and only its sizing died — a kill here is not licence to drop the energy→expectations
  channel from the next UMich ledger.

- **The Gulf shut-in recovery showing up in the IEA's August-month figure
  (FT-iea-omr-2026-09-11-2)** — added 2026-09-15 from the
  [iea-omr-2026-09-11 close-out](events/iea-omr-2026-09-11.md). It predicted the September 2026 OMR
  would put August Middle East production shut in **under 8.3 mb/d**, the July figure, on Goldman's
  2026-08-28 read that Gulf exports had recovered to 15–16 mb/d (~2/3 of pre-war). The September
  edition printed **10.1 mb/d below pre-war** — supply **21.9 mb/d**, down 2.0 m/m — and Gulf exports
  at **~13 mb/d, "nearly half their pre-war level."** Both halves of the thesis died: the shut-in
  widened and the export recovery reversed. **Do not re-propose a Gulf-supply recovery off a
  sell-side export estimate while the US–Iran standoff is unresolved** — the IEA deferred full
  Middle East recovery to 2027 in the same edition, and the EIA's September STEO independently has
  shut-ins *rising* 4.98 → 6.72 mb/d over the same two months. **One detail that must travel with
  the kill:** this does not reinstate the unsourced "~10 mb/d" figure that
  [`opec-plus-meeting-2026-09-06`](events/opec-plus-meeting-2026-09-06.md) carried for **July** —
  July really was 8.3, and the number reached ~10 a month later by escalation.

- **The 10-Year-over-5-Year sector ordering in JGB 1–5y liquidity-enhancement auctions
  (FT-jgb-liquidity-enhancement-1-5y-2026-09-10-1)** — added 2026-09-15 from the
  [jgb-liquidity-enhancement-1-5y-2026-09-10 close-out](events/jgb-liquidity-enhancement-1-5y-2026-09-10.md).
  It predicted 10-Year overweight above 5-Year on the 2026-09-10 page, on a 5-of-5 ¥700bn-era record
  (means 1.28× vs 0.27×); the page printed **10-Year 0.468× against 5-Year 0.500×**. **The ordering
  died, not the arithmetic.** The hypothesis's own defence — that a pairwise ratio is immune to the
  missing-bond error in the shared ¥321.15tn denominator — held exactly: on the uncorrected basis it
  reads 0.464× vs 0.496×, the same way. What killed it is that the whole page moved somewhere else.
  **2-Year No.488 — nine days old, coupon 1.7% — took ¥273.7bn, 39.2% of a ¥697.9bn auction**, so
  the 10-Year and 5-Year were competing for a residual, and their gap is **¥1.9bn**. Do not
  re-propose a sector-pair ordering without conditioning on the front-end take: at a 2-Year
  overweight of 3.75× the remaining four sectors are not being ranked by preference, they are
  splitting what is left. **Two details that must travel with the kill:** the margin is thin enough
  that the 5-of-6 record is still 83%, so this is a kill of the *test as written* (a strict
  inequality with no tolerance band), not a demonstration that the 10-Year is no longer favoured;
  and the sibling `FT-jgb-liquidity-enhancement-1-5y-2026-11-20-1` registered the same observation
  from the other side and scores in its own lane, so it is not killed by this row.

- **`corr(pocket, ≥1% coupon share)` as evidence that JGB menu composition drives reopening demand**
  — added 2026-09-15 from the same close-out, a **self-kill** with no forward-test id: the number was
  published in that ledger's own initial research six days earlier and did not survive its first
  out-of-sample print. Across the five ¥700bn prints the "≥1% coupon pocket" slid monotonically
  **+1.205 → −0.878** and the correlation read **−0.978 (t = −8.04, n = 5)**. 2026-09-10 printed
  **+1.050** — the second-highest of the era, at the same ¥700bn on a menu identical bar the 2-Year
  window — and the same code over the same six menus now gives **−0.492 (t = −1.13, n = 6)**. Do not
  cite a correlation computed on five points as a mechanism, however large the t-statistic; an n = 5
  fit has one degree of freedom to spare and a single reversal spends it. **What survives and must
  travel with the kill:** the *size* refutation is untouched (the decay ran at a constant ¥700bn, so
  "a bigger auction reached deeper into the menu" is still dead), and the composition-contamination
  claim itself **strengthened** — the +1.050 pocket was **43.0pp 2-Year against 21.9pp 20-Year**, a
  statistic built for seasoned pre-2012 super-long paper carried by the newest bond on the menu.
  The ±2sd cover and excess-bid bands from the same n = 5 sample **also both broke on this print**
  (cover 4.418 against a 2.49–4.37 band), which is the same lesson on a second instrument.

- **An end-horizon projection cell as a standalone terminal-policy test
  (FT-ecb-decision-2026-09-10-1)** — added 2026-09-15 from the
  [ecb-decision-2026-09-10 close-out](events/ecb-decision-2026-09-10.md). It predicted the September
  2026 ECB staff round holding **2028 headline HICP at or below 2.0%**; the round printed **2.1%**,
  so the ECB raised its own end-horizon path and the row is killed **by one tenth**. **The framing
  died, not the economics.** A single cell three years out, one tenth wide, cannot carry a
  terminal-rate verdict: the same round states *"Headline inflation is expected to stabilise close
  to 2.0% over the medium term, as the contribution from energy inflation is seen to be close to
  zero"* — 2.1% is a path arriving at target, not a permanent overshoot — and the cell is mechanically
  anchored by a **backwardated** oil strip (Brent assumptions **$89.5 / $78.0 / $73.6**), so it can
  read benign while the near horizon is marked sharply higher. Which is exactly what happened:
  **2027 went to 2.5% from 2.3%** and core to 2.6%, the joint read being "above target through 2027",
  i.e. the argument **for** more tightening. Do not re-propose an end-horizon projection cell alone;
  pair it with the near-horizon cell, as `FT-ecb-decision-2026-09-10-3` did — that sibling was
  registered two days before the print for precisely this confound and **passed**. **One detail that
  cuts both ways and must travel with the kill:** the timing argument attached to FT-3 was wrong on
  the facts (the round's cut-off is **19 August 2026**, 22 days, not the ~8 inferred from the
  March-2026 precedent), so the energy spike sat **outside** the assumptions and the staff marked
  inflation up anyway — the bad premise made the lane's inference too *dovish*, not too hawkish.

- **"The economists beat the strip — 2.50% is the ECB's peak" (FT-ecb-decision-2026-09-10-2)** — added
  2026-12-18 from the forward-test-due scoring of the
  [ecb-decision-2026-09-10 ledger](events/ecb-decision-2026-09-10.md). It predicted the deposit rate
  standing at **2.50% or below** after the 12-17 decision; the ECB's own release of 17 December 2026
  **raised it 25bp to 2.75%** (effective 23 December; MRO 2.90%, MLF 3.15%), after a 10-29 hold at
  2.50%, so the row is killed as written. The pause lasted one meeting. The 12-17 ledger had that
  hike at **94.1%** priced on 12-16, so the strip, not the 91%-of-economists camp that registration
  sided with, was right on this step. Do not re-propose a "peak rate" call on a central bank that
  is still *"not pre-committing to a particular rate path"* and whose staff path sat above target
  through 2027 (FT-3's pass already said so); what stays untested is the strip's 3.00% leg.

- **A channel kill written as an absolute percent move on a high-beta name
  (the ECB "tracked name moves >2% in the 08:15–09:30 ET window" test)** — added 2026-09-15 from the
  same close-out, and this one is a **method** kill with no forward-test id because it never had a
  chance to be informative either way. Re-run `intraday-edges.mjs` gap distributions:
  **|overnight gap| > 2% occurs on 19% of NVDA sessions, 20% AVGO, 32% MRVL and 54% CRWV**, whose
  **median |gap| is 2.19%** — the kill line sat *below* CRWV's median, so "fired" and "did not fire"
  carried almost the same information. On the event day two names crossed the raw line (MRVL
  **-2.88%**, CRWV **-5.33%**) and **none** crossed on attribution: against QQQ's own **-1.22%** gap,
  every beta-adjusted residual landed inside **±1σ** (NVDA +0.54σ, AVGO +0.53σ, MRVL **-0.04σ**,
  CRWV -0.83σ, n=729 / CRWV n=367). Do not re-propose an absolute-percent event-attribution
  threshold; use a **beta-adjusted residual in σ against the bench**. **And do not lay the window
  over another tracked event's release time** — 08:15–09:30 ET contained the **08:30 ET PPI** print
  (`ppi-2026-09-10`), so the window could not have attributed even a real move to the right cause.

- **"A STEO release hour is quieter than an ordinary noon hour" as a citable base rate (FT-47)** —
  added 2026-09-10 from the [eia-steo-2026-09-09 close-out](events/eia-steo-2026-09-09.md). The null
  was built on **n=8 in-sample 2026 release days** (CL=F noon-hour median |move| 0.16% vs 0.27%) and
  **failed on its first out-of-sample observation**: 2026-09-09's 12:00–13:00 ET bar returned
  **−1.005%** against a recomputed **p90 of 0.816%** (n=503) — the **94th percentile**. **The
  publication is not what died; the base rate is.** A ~90%-pass-by-construction null measured
  in-sample on one war-distorted calendar year, with no significance test, cannot support a "the
  release window is a non-event" claim — it had one degree of freedom and spent it. Do not
  re-propose a scheduled-publication release-window null from a single-year in-sample bucket; require
  an out-of-sample holdout and a confound-dated attribution before citing one. **Two details that
  cut both ways and must travel with the kill:** only **1 of 4** instruments breached (BZ=F p86.5,
  USO p80.6, XLE p26.2 all stayed inside), and the move was **fully retraced within two hours** on a
  day that closed **+3.246%** — so "the hour is not reliably quiet" is the honest claim, not "the
  STEO moves crude." The sibling tracked-name nulls in
  [`eia-steo-2026-10-06`](events/eia-steo-2026-10-06.md) and
  [`eia-steo-2026-11-10`](events/eia-steo-2026-11-10.md) are measured on different instruments and
  are **not** killed by this — they inherit the caveat, not the verdict.

- **3Y front-end auction demand fenced by a range-of-n band (FT-20)** — added 2026-09-09 from the
  [treasury-3y-note-2026-09-08 close-out](events/treasury-3y-note-2026-09-08.md). The 2026-09-08 3Y
  covered **2.72** against a `2.54–2.71` band drawn as the observed range of the eight prior 2026
  auctions — **outside by one tick, on the strong side**, at the series' highest stop (**4.474%**,
  +18.3bp through August) on its largest competitive tender. **The mechanism is not what died; the
  fence is.** A range of n draws is broken by a new max or min with probability **2/(n+1) ≈ 22%** at
  n=8, so the test carried a ~22% false-kill rate before any economics — and against the 29-auction
  constant-size era (mean 2.608, σ 0.098, range 2.43–2.85) the print is a routine **+1.1σ**. Do not
  re-propose a demand test fenced by an observed range; use a dispersion interval on the full
  constant-size sample, as `FT-treasury-3y-note-2026-10-06-1` already does — it was registered
  2026-09-05, three days before the kill landed, having written down that FT-20's band *"holds in
  only 19 of 29 (66%)."* **And do not re-propose bid-to-cover alone as the demand read:** this print
  covered at a series high while **indirect fell to 62.1%** (below its 63.3% mean) and the
  stop-through decayed to **−0.1bp**, so the cover and the foreign bid moved in opposite directions
  — a composition change no cover band of any width can see.

- **A revision-direction test built on revision guidance quoted from an earlier vintage of the same
  bulletin (FT-uk-labour-market-2026-09-15-2)** — added 2026-09-16 from the
  [uk-labour-market-2026-09-15 close-out](events/uk-labour-market-2026-09-15.md). It predicted the
  September ONS bulletin would restate July payrolled employees **better than −94,000**, on the
  August bulletin's own statement that early-tax-year months *"have received larger-than-average
  upward revisions in recent years."* July was restated **−101,000**, and the September bulletin now
  says the opposite in its own words: *"Revisions in recent months have tended to be made downwards,
  as shown in our LFS quality update: January 2026 article."* **The series was not misread; its
  guidance had changed under the test.** A statistical agency's revision-bias language is itself a
  revised quantity, republished monthly, and a one-print directional bet on it is a bet on last
  month's methodology note. Do not re-propose a revision-direction test without re-reading the
  publisher's *current* revisions section in the same pass that registers it — and prefer a
  threshold on the underlying level, which does not decay. **One detail that must travel with the
  kill:** it killed toward *more* contraction (August provisional **−145,000** y/y), so the loose
  -labour-market read it was attached to is strengthened, not damaged — a kill here is not licence
  to soften the payroll story in the next UK ledger.

- **A one-print test on administrative wording, registered off an intent letter
  (FT-uk-labour-market-2026-09-15-3)** — added 2026-09-16 from the same close-out. It predicted the
  September bulletin would drop *"in development"* from its LFS-derived outputs, on ONS's
  **11 August 2026** letter to OSR stating *"LFS and APS derived outputs that are currently official
  statistics in development will move to official statistics."* The September release repeats that
  sentence **verbatim and still in the future tense** — the same construction the 18 August bulletin
  carried a week after the letter. A stated-intent letter is not a publication schedule, and the lag
  from announcement to flagship-release wording has no published date to key on. Do not re-propose a
  designation/paperwork change as a single-print test; register it as a standing watch item on the
  series instead, scored whenever the phrasing moves. **The detail that must travel with the kill:**
  the substantive read was never at stake — the publisher has stopped defending the LFS series and
  says so in the same bulletin (*"The ONS will not be seeking reaccreditation"*) — so this kills the
  **timing** claim only, and the instruction to prefer accredited PAYE RTI over the LFS unemployment
  rate stands untouched.

- **A single-print earnings-gap-sign bet conditioned on a fundamental regime classification, on a
  session sharing its close with FOMC and its next open with a macro print
  (FT-lennar-q3-fy2026-2026-09-16-1)** — added 2026-09-18 from the
  [lennar-q3-fy2026-2026-09-16 close-out](events/lennar-q3-fy2026-2026-09-16.md). It predicted that if
  Lennar's Q3 release left its margin-compression regime intact (gross margin ≤16.0% or incentives
  ≥12.9%), the 2026-09-17 open gap would be **negative** — the direction LEN's own modern-era record
  (3-up-in-14, p=0.029) implied for a name still compressing. Gross margin printed **15.8%** (regime
  intact by that clause) and the gap printed **+3.37%** — positive, the single largest modern-era move
  on record for this name in either direction, and the kill condition named verbatim in the test's own
  text. **The regime classification was not wrong on its own terms and it still lost, because the gap's
  actual driver was mostly upstream of it:** LEN's earnings landed after FOMC's same-day close and
  before `housing-starts-2026-09-17`'s 08:30 print, and every peer plus the broad tape gapped the same
  direction the same morning (DHI +2.34%, PHM +1.60%, TOL +2.53%, ITB +1.71%, QQQ +1.59%, SPY +1.21%)
  — a sector/market-wide move LEN's own gap (+3.37%) merely exceeded rather than caused alone. **Do not
  condition a single-name gap-sign bet on that name's fundamentals alone when the release shares its
  reaction window with a confirmed high-impact macro corridor** — a fundamentals-only regime read has
  no term for the beta the session is soaked in, and this calendar already tracks exactly which
  sessions carry that risk (the adjacency sweep's own corridor table). Score the fundamentals against a
  peer- or index-adjusted gap next time, not the raw one. **One detail that must travel with the kill:**
  the sibling test on the same print (`FT-lennar-q3-fy2026-2026-09-16-2`, overnight repricing dominates
  the reaction day) **passed** — the *shape* of LEN's reaction (front-loaded into the gap, not the
  session) held even though the *sign* prediction did not, so this kill is about conditioning a
  direction call on fundamentals inside a confounded window, not about the overnight-vs-intraday
  finding itself.

- **A no-short-vol posture's premise converted to a realized-volatility test, killed by realized
  vol landing well under the anchor (FT-fomc-blackout-start-2026-09-05-1)** — added 2026-09-22 from
  the [fomc-blackout-start-2026-09-05 close-out](events/fomc-blackout-start-2026-09-05.md). The
  parent doc never took a direction or size across the FOMC communications-blackout corridor
  (2026-09-05 → 09-17, `symbols: []`), but on 2026-09-05 it converted its "cheap convexity into an
  unofficiated corridor" argument into a scoreable premise: SPX realized close-to-close annualized
  volatility over the corridor's eight trading sessions (09-08 → 09-17) would **exceed 14.53**, the
  VIX close the day before the gate fell. Fresh `^GSPC` daily bars (Yahoo, re-fetched 2026-09-22
  after the standing cache bust) put realized annualized vol at **~10.4–11.1%** across three
  conventions (sample-stdev, population-stdev, zero-mean) — 3.5 to 4 points under the line, not a
  near miss. **Why this is a clean kill and not bad luck:** the corridor's two-sidedness did show up
  — FedWatch hike odds ran ~68% → ~50% → ~60% pre-gate and the sibling FOMC doc scored the 09-16
  decision as a near-90/10 hike into the statement — but it showed up in **direction**, not
  **dispersion**: four of the eight daily closes moved under ±0.5%, and the two largest (09-11
  +0.86%, 09-17 +1.13%) partly offset instead of compounding. VIX itself did reprice up inside the
  window (15.84 on 09-11, 17.10 on 09-14, 17.67 intraday on 09-15, per
  [`fomc-2026-09-16.md`](events/fomc-2026-09-16.md)), so implied vol moved the direction the posture
  expected — realized vol, the thing actually registered, did not. **One detail that must travel
  with the kill:** the parent stance was zero-capital and never sized to this premise, so nothing
  was risked on it directly — but it is a real miss for the mechanism ("closing the speech channel
  matters because the corridor's prints arrive unofficiated") the doc used to justify raising "this
  month" Medium → High on 09-05. **What is still open:** nothing — this was the doc's only
  registered forward test, and the event's own close-out (written 2026-09-06, before the corridor
  had traded) already stands; the reusable finding it banked — read the Fed's speech archive, not
  only the Board calendar — is unaffected by this kill.

- **NVDA earnings-gap hold (anti-S2)** — added 2026-08-15 ([`nvda-aug-2026-print.md`](nvda-aug-2026-print.md)):
  win 9/14 vs the 60% ordinary-overnight base (p=0.486 — indistinguishable from any overnight);
  the +5.35% mean is carried entirely by four 2023-24 gaps (ex-top-4 +1.72%) against a pooled
  −5.49% p10; 3 of the last 5 prints gapped down. Third member of the 0-for-3 hold-the-print
  family (AVGO, META, NVDA) — any future "the gap pays on X" must clear a win-rate test vs the
  ordinary-overnight base *before* citing a mean. Do not re-propose without ≥3 new prints showing
  a repriced gap regime.
- **S1 beyond NVDA** (six symbols killed outright; see matrix).
- **MRVL "session drag"** — the load-bearing session mean is t=−0.28, pure noise.
- **CRWV directional gap read** ("gaps are always down") — windowing artifact; the excluded
  2025-05-14 print gapped green, and the newest print's reaction was positive.
- **AVGO hold-the-print** (anti-S2) — win rate indistinguishable from an ordinary overnight
  (p=0.567), mean one-print-carried, and the latest print gapped −14.66%.
- **AVGO late-week bid** (long close D-5 → close D; FT-2) — added 2026-09-03 from the
  [avgo-2026-09-02-print close-out](events/avgo-2026-09-02-print.md). The 2026-09-02 print's window
  returned **+3.28%** and cleared its base rate on paper (+3.58pp vs QQQ, +2.57pp vs the +0.71%
  non-earnings 5-day baseline) — but **NVDA printed at the window's own open (2026-08-26 AMC)** and
  the single 08-27 sympathy session returned **+4.49%**, i.e. **137% of the whole window**; ex that
  session the window is **−1.16%**. The pre-registered sympathy clause fires, harder than the ~70%
  that gutted the MRVL original. Do not re-propose without a D-5→D window carrying **no peer print
  inside it** — which, on this calendar's AI-semis cadence, means checking NVDA/MRVL dates first.
- **META gap-capture** (hold the print, sell D+1 open) — no significance at any cut; contradicts
  S2 with evidence far too weak to license the exception.
- **AAPL late run-up** — vanishes net-of-QQQ (t≤0.6); a QQQ bet in an AAPL costume.
- **MSFT D-10 run-up** — modern era net-of-QQQ is a literal coin flip (7/14); edge decays
  monotonically to nothing (win 76%→57%→58%→50% by era).
- **S4 daily round-trip on AMZN/MSFT/GOOG/META/AAPL** — dominated by buy-and-hold at every cost
  level tested, including 2bps/side.
- **S3 on MRVL** — absent, not inverted (corrected +0.45%/50% vs an ordinary session's +0.01%/51%).

- **A pipeline-bypass claim read as disruption relief, when the next month's data showed the
  disruption deepening instead (FT-opec-plus-meeting-2026-09-06-1)** — added 2026-09-22 from the
  [opec-plus-meeting-2026-09-06 close-out](events/opec-plus-meeting-2026-09-06.md), scored under
  the `forward-test-due` mode. The ledger's D-0 row found Saudi Arabia's East-West pipeline (~7
  mb/d to Yanbu) and the UAE's ADCOP line (~1.8 mb/d to Fujairah) both bypass the Strait of Hormuz
  entirely, and registered the hypothesis that this bypass capacity should be visibly absorbing the
  chokepoint disruption at the margin — predicting the EIA STEO's August 2026 Middle East shut-in
  estimate would fall below the 5.5 mb/d it had reported for July. The September STEO (published
  on schedule 2026-09-09, primary Table 2 read in the sibling
  [`eia-steo-2026-09-09`](events/eia-steo-2026-09-09.md) close-out) instead reported **6.7 mb/d for
  August** — shut-ins rose, not fell, even with both bypass routes already live. **One detail that
  must travel with the kill:** the bypass pipelines are a real capacity fact and the parent
  stand-aside stance was never contingent on this test — nothing was risked on it. What breaks is
  the narrower claim that bypass capacity was already showing up as disruption relief in the
  agency's own monthly read; the next OPEC-adjacent ledger should not re-cite the bypass finding as
  evidence the chokepoint's bite is easing without checking the shut-in series again.

- **A redaction-branch prediction on a sealed opinion, when neither party actually moved to redact
  (FT-google-adtech-opinion-unseal-2026-09-16-1)** — added 2026-09-22 from the
  [google-adtech-opinion-unseal-2026-09-16 close-out](events/google-adtech-opinion-unseal-2026-09-16.md),
  scored under the `forward-test-due` mode. The registered test predicted at least one party would
  move for redactions to Judge Brinkema's sealed remedies opinion before the 2026-09-16 deadline,
  reasoning that the ordered remedies quote bid-level mechanics and pricing terms both sides
  designated confidential at trial, and that Google specifically gains from delay while appealing
  liability. Three independent outlets fetched 2026-09-22 (ppc.land, AdExchanger, and a third
  corroborating report) instead report that **neither party filed a redaction motion**, and the
  full opinion unsealed automatically, unredacted, exactly on schedule. **One detail that must
  travel with the kill:** the parent ledger's structural claim — that the reasoning publishes
  either way, so the fork is completeness/timing rather than existence — survives; what breaks is
  the *likely branch* called on top of it, that a confidentiality incentive strong enough to act on
  existed. A future litigation-adjacent ledger should not assume a party with a redaction incentive
  will act on it without checking the docket first.

- **A 20-Year reopening bid-to-cover floor, broken on the first auction that met the yield extreme
  the registration itself flagged as the hard case (FT-treasury-coupon-announcement-2026-09-10-3)**
  — added 2026-09-22 from the
  [treasury-coupon-announcement-2026-09-10 close-out](events/treasury-coupon-announcement-2026-09-10.md),
  scored under the `forward-test-due` mode. The ledger's D-0 row split all 20-Year auctions since
  2025-01-01 by reopening vs new issue and found a clean, non-overlapping separation — 13
  reopenings covering **2.63–2.86** (avg 2.728), 7 new issues covering **2.36–2.55** (avg
  2.469), 20 of 20 — and predicted the 2026-09-15 reopening (announced $13B, unrevised) would clear
  **≥ 2.63**. It covered **2.570**: below the reopening floor, above the new-issue ceiling, a value
  neither window had ever produced. The registration's own disclosed worst case named the
  mechanism before the fact — the 20Y entered this auction at a fresh 2026-high yield (par 5.39%
  pre-auction, cleared even higher at 5.42%) on the eve of an FOMC, and no auction in either
  sample had faced a fresh-high yield into a live policy decision. **One detail that must travel
  with the kill:** the parent stance — *a scheduled nil, no position licensed either way,
  `symbols: []`* — was never contingent on this cover floor and does not change; nothing was
  risked on it. What breaks is the narrower claim that "the supply leg is settled, so what remains
  is benign demand" — the next rates ledger reading a 20Y reopening as automatically well-covered
  should check the pre-auction yield regime first, not assume the reopening/new-issue split holds
  at a yield extreme.

- **A three-week Brent–WTI-spread lead over US crude exports, killed on its first live
  out-of-sample test on both of its own legs (FT-eia-weekly-petroleum-status-2026-09-23-2)** —
  added 2026-09-24 from the
  [eia-weekly-petroleum-status-2026-09-23 close-out](events/eia-weekly-petroleum-status-2026-09-23.md).
  Measured against EIA weekly crude exports (`wcrexus2`, 1,857 observations, 2021+), the spread's
  lead over exports peaked at three weeks (corr +0.417) and, keyed to the week ending 08-28's wide
  6.21 reading, predicted the 2026-09-23 print would show exports **recovering above 3,417 kb/d**.
  It printed **3,281 kb/d**, below the floor and 1,550 kb/d under the prior week — the opposite of
  recovery. Separately, and more decisively, the test's own named early-kill condition — the
  Brent–WTI front-month spread closing ≥ $5.38, the pre-attack six-month mean — fired the same
  session: the spread went **4.66 → 10.92** from 2026-09-22 to 2026-09-23, an order of magnitude
  past the threshold. **Why this is a clean kill and not bad luck:** the test registered both an
  outcome prediction and an independent falsifier on the mechanism it depended on (a compressed
  arb), and both broke in the same session — the compression the whole lag structure was built on
  reversed before the export reading even needed to be checked. **What this does and does not
  refute:** the underlying correlation (+0.417, ~17% of variance, already disclosed as modest at
  registration) is not re-estimated here and may still hold on a longer sample; what dies is the
  specific claim that a narrow-tercile spread reading in mid-September 2026 could be used to predict
  the direction of exports three weeks out during an active supply-shock regime, where the shock
  itself (a pipeline outage, reported restarting the same week) can move the spread faster than the
  three-week lag the correlation was measured on. Do not re-propose this lag structure as a live
  signal without a fresh registration built on a sample that separates shock-regime weeks from
  ordinary ones.

- **A weekly-print-is-not-the-price-setter attribution rule, broken on its third observation after
  two clean mismatches (FT-eia-weekly-petroleum-status-2026-09-23-3)** — added 2026-09-24 from the
  [eia-weekly-petroleum-status-2026-09-23 close-out](events/eia-weekly-petroleum-status-2026-09-23.md).
  The rule tested whether the sign of the weekly commercial-crude change matched the sign of WTI
  front-month's close-to-close move under the textbook convention (draw is bullish, build is
  bearish) — a mismatch, taken as evidence the print was not the tape's price-setter during the
  2026 Petroline/Hormuz supply-shock regime. The 2026-09-10 print mismatched (bearish headline,
  WTI +6.69%) and the 2026-09-16 print mismatched (a draw, WTI −3.21%) — two observations short of
  the rule's own stated 2–3-print promotion bar. The 2026-09-23 print broke the pattern: a
  **build** (commercial crude +2.969 Mbbl) paired with WTI **down** (−2.57%, 09-22→09-23) is a
  **matched**, textbook-consistent pair, exactly the sign the test was pre-registered to treat as a
  kill. **What this does and does not refute:** the two prior mismatches are not retracted — they
  remain genuine observations from a regime where other catalysts (a same-day FOMC statement on
  09-16) were live confounds each time, disclosed at registration. What breaks is the claim, built
  from n=2, that the print reliably fails to move the tape in this regime; n=3 says it can. A
  disclosed but unresolved confound travels with this kill: October WTI expired the same session
  used as the pre-print baseline close, so a front-month contract roll sits inside the window
  scored — the same continuous-front-month convention scored the two prior (undisputed)
  observations, so the roll is recorded rather than treated as grounds to discard the result. Do not
  re-propose this attribution rule without a fresh registration and a design that isolates the roll
  and same-day-catalyst confounds first.

- **A pass-close-to-the-base-rate registration on a tenor already known to be tailing
  (FT-jpx-market-closure-2026-09-23-1)** — added 2026-09-24 from the
  [jpx-market-closure-2026-09-23 close-out](events/jpx-market-closure-2026-09-23.md). The test
  registered that the 2026-09-23 5-Year note would clear its own last-12-print indirect floor
  (59.24%) — disclosed at registration as "close to the base rate" (11 of the last 12 prints had
  cleared it) with the kill, not the pass, carrying the information. It printed **54.31%** indirect,
  4.93pp under the floor and a new 12-print low, on the highest stop (5.033%), the widest tail
  (+3.1bp) and the lowest bid-to-cover (2.21) of the tracked series — the sibling
  [treasury-5y-note-2026-09-23 close-out](events/treasury-5y-note-2026-09-23.md) independently
  attributes the miss to a +3.1bp tail into the 2026-09-16 FOMC's hawkish 25bp hike. **What this
  does and does not refute:** nothing about the parent hypothesis — the test existed to check
  whether a dark Tokyo cash market is an *available explanation* for a soft print, and the parent
  document's own registered basis for refusing that explanation (zero 5-Year and zero FRN auctions
  on this holiday class in 16 instances since 2016) is about historical precedent, not about any
  given print's level, so the kill does not touch it. What the kill does confirm is the test's own
  disclosed weakness: a floor cleared by 11 of 12 prior prints is a low bar, and this auction's own
  demand deterioration (already flagged by the sibling ledger across five pulses) was the more
  likely source of a miss than any genuine new information. Do not re-propose an auction-print
  threshold registered against a tenor's own base rate as informative on the pass side; size the
  threshold to what would actually discriminate a real effect from ordinary tail risk.

- **A "noise, but the one metric that leans" registration, scored on the same 5-Year print that
  killed the sibling above (FT-jpx-market-closure-2026-09-21-2)** — added 2026-09-26 from the
  [jpx-market-closure-2026-09-21 close-out](events/jpx-market-closure-2026-09-21.md). The test
  registered that both dark-Tokyo auctions in the 09-21→09-23 block would print bid-to-cover
  inside their own last-12 range (2-Year ≥2.44, 5-Year ≥2.28) — disclosed at registration as the
  one metric of five that leaned at t=−1.832, short of significance, against an otherwise-clean
  auction-null replication (indirect t=+0.855, n=37 across all Japanese-holiday auctions since
  2016). The 2026-09-22 2-Year (CUSIP 91282CRP8) cleared its floor at 2.63; the 2026-09-23 5-Year
  (CUSIP 91282CRN3) printed **2.21**, below its own 2.28 floor and a new 12-print low — the same
  print, independently fetched, that killed `FT-jpx-market-closure-2026-09-23-1` above. **What
  this does and does not refute:** the parent aggregate null (auction demand is not measurably
  different when Tokyo is dark) is unaffected — it rests on 37 auctions' worth of replication, not
  one print's cover ratio — but the one metric flagged as the auction-null's single soft spot at
  registration is now the one that broke, on the same tenor and the same session both sibling
  close-outs independently attribute to a +3.1bp tail into the 2026-09-16 FOMC's hawkish 25bp hike
  rather than to Japanese demand. Do not re-propose a Tokyo-absence auction-demand effect from this
  print without controlling for the FOMC-surprise confound both sibling ledgers already named.

- **A quarterly NIIP valuation model regressed on two equity returns, scored on its first
  out-of-sample print (FT-intl-transactions-q2-2026-09-24-2)** — added 2026-09-26 from the
  [intl-transactions-q2-2026-09-24 close-out](events/intl-transactions-q2-2026-09-24.md). Fit on
  16 quarters (2022Q2–2026Q1) of FRED `IIPUSNETIQ` decomposed into current-account flow and a
  valuation residual, `valuation ≈ 18.0 − 161.4×SPX% + 104.0×EFA%` reached R² 0.849 and LOO RMSE
  $390B, and was registered predicting end-Q2 2026 NIIP in −$22.63T…−$23.41T off SPX +14.87% / EFA
  +8.64%. The actual print landed at **−$22.42T** — outside the band on the low-magnitude side,
  $210B short of its own near edge. **What this does and does not refute:** the model's *sign* held
  (US equities outperforming foreign equities worsens the NIIP, and it did worsen from −$21.27T) —
  the "improves from −$21.27T" kill switch did not separately fire — but the *magnitude* missed by
  $578.8B, roughly 1.5× the model's own cross-validated error (implied actual valuation −$905.2B vs
  predicted −$1,484B). An n=16 in-sample fit with R² 0.849 produced a first live forecast outside
  its own ±1-RMSE interval — the honest-limits section that registered it flagged exactly this risk
  ("2026-09-24 is its first real test... medium confidence is doing real work"). Do not re-propose
  the SPX+EFA two-regressor NIIP valuation model as calibrated without either widening its interval
  past ±1 LOO RMSE or re-fitting on a sample that includes this miss — one out-of-sample point is
  not enough to diagnose whether the SPX coefficient is too large, the EFA proxy is too narrow, or
  both, and the close-out deliberately left Leg 4 unedited (append-only) rather than patch it here.

- **A four-quarter comp trend read as a persisting regime (FT-costco-q4-fy2026-2026-09-24-1)** —
  added 2026-09-26 from the [costco-q4-fy2026-2026-09-24 close-out](events/costco-q4-fy2026-2026-09-24.md).
  It predicted Costco's comparable-ticket-minus-traffic inversion — four straight quarters widening,
  Q4 FY25 −1.1pp → Q1 FY26 +0.1 → Q2 +0.4 → Q3 +4.9pp — would persist into Q4 FY2026 at ≥2.5pp.
  The 2026-09-24 release (SEC 8-K Exhibit 99.2) printed Total Company adjusted comparable ticket
  **+3.3%** against adjusted comparable traffic **+3.3%**: spread **0.0pp**, a full reversal past
  even the Q1/Q2 FY26 baseline the kill switch named as the retreat case. **A four-point monotone
  run is not a regime.** Nothing about the underlying mechanism was mismeasured — the four prior
  quarters really did widen, and the widening really did coincide with a margin hit (Q3's −21bps) —
  but a trend that has run exactly as long as the disclosure history available to test it (Costco
  began reporting the adjusted split only in FY2025) carries no base rate to size a forecast against.
  Do not re-propose "quarter N+1 continues quarter N's comp-line trend" for a metric with fewer than
  ~8 prior observations without first checking whether the trend's own drivers (here, gasoline
  wedge width and bullion/big-ticket mix, both named as live rivals at registration) reversed
  in-quarter. **One detail that must travel with the kill:** the parent stance — stand aside on
  COST, both directions — was never contingent on this read-through and does not change; the kill
  retires only the `retail-sales-2026-10-15` macro read-through this event existed to supply, not
  the no-trade verdict on the name itself.

- **A same-month import-permit series read as a same-signed bridge to the customs print, killed on
  its first out-of-sample month (FT-steel-imports-preliminary-2026-09-24-3)** — added 2026-09-26
  from the
  [steel-imports-preliminary-2026-09-24 close-out](events/steel-imports-preliminary-2026-09-24.md).
  AISI's SIMA release of 2026-09-10 put August 2026 import permits at 2,499,000 net tons, **+8.9%**
  from July's 2,294,000 — rising into the month the n=3 Aug/Jul seasonal (mean ratio 0.920)
  predicted a **fall**. Two independent bridges (a level bridge off the permit/actual ratio, a
  growth bridge off the permit growth rate) agreed on a point estimate of **2.25 Mmt**, registered
  as a band of 2.15–2.40 Mmt explicitly mutually exclusive with the seasonal's own 1.8–2.1 Mmt
  prediction. The actual print (`steelp_2608.pdf`, CB26-156) came in at **2.13 Mmt** (2,129,076 t)
  — below the permit bridge's 2.15 floor, and inside the seasonal's band at the release's own 0.1
  Mmt precision. **What this does and does not refute:** AISI's own YTD permit level corroborated
  the Census YTD figure closely (12.30 Mmt estimated vs 12.32 Mmt actual) in the same close-out, so
  the permit series is not worthless as a level indicator — what failed is reading one month's
  **permit growth rate** as a leading indicator of that same month's **customs tonnage**, exactly
  the substitution AISI's own explanatory note warns against ("permit tonnages may understate or
  overstate actual import volumes"). Do not re-propose an AISI permit-growth bridge to a Census
  customs print without a multi-month calibration first — n=1 killed on its first live test, same
  shape as the long-end and housing-starts kills above.

- **An event-loaded collection window producing a larger UMich prelim→final revision
  (FT-55-umich-sep-revision)** — added 2026-09-26 from the
  [umich-sentiment-final-2026-09-25 close-out](events/umich-sentiment-final-2026-09-25.md). The
  September final's exclusive 09-08 → 09-21 collection window carried PPI, CPI, a 20Y auction, a
  **realized** 25bp FOMC hike, retail sales and triple-witching opex — the single most event-loaded
  window this calendar has logged for this print, and the base case (aggregator-grade at n=4)
  argued it would produce a revision exceeding the +0.6/+0.7/+0.8 Jun/Jul/Aug cluster. The actual
  revision was **48.1 − 47.8 = +0.3**, smaller than all three, and inside the `|Δ| ≤ 0.8` kill bar.
  **What this does and does not refute:** the prelim→final revision base rate itself stands (n=24,
  median `|Δ| = 1.00`, measured directly from mql5's own release table) — what dies is the specific
  causal claim that a heavier in-window macro corridor mechanically produces a *larger* revision. Do
  not re-propose "more in-window macro events ⇒ bigger revision" for this or a similar survey
  without a second confirming instance; n=1 killed on its first test, same shape as the long-end and
  housing-starts kills above.

- **A product-launch keynote's historical no-footprint base rate, applied without conditioning on
  the specific keynote's own content (FT-meta-connect-2026-09-23-1)** — added 2026-09-28 from the
  [meta-connect-2026-09-23 close-out](events/meta-connect-2026-09-23.md). The registered prediction
  (n=7 Meta Connect keynotes, 2019–2025, D-1→D+1 excess vs QQQ **−0.85% mean, win 2/7**, no edge
  either direction) was that the 2026 reaction day would land inside META's own ordinary **−2.42% /
  +2.54%** band. It landed at **+6.42% excess**, and the move cleared this ledger's own separability
  bar: SPY, SMH and NVDA were flat-to-down the same session and the 10Y yield rose (ruling out a
  broad-market or Trump–Xi-summit read), while KeyBanc, Cantor Fitzgerald and JPMorgan all raised
  price targets same-day, dated and naming the keynote's own reveals — a shipping **$1,299** VR
  Glasses line and the **Muse Charm** pendant — as the reason. **What this does and does not
  refute:** the n=7 historical base rate itself is unchanged and re-runnable; what dies is treating
  it as a floor rather than a prior. The seven prior keynotes were dominated by iterative hardware
  (Quest revisions, incremental Ray-Ban updates); 2026 paired a concrete, priced hardware reveal with
  an already-monetizing AI agent (Muse) the keynote could point to directly — the variable an n=7
  average of mostly-incremental years could not see. Do not re-propose "keynotes don't move this
  name" for a future product-launch event without first checking whether that keynote's own slate is
  incremental or a genuine step-change — the same discipline the AAPL launch close-out's "a converged
  rumor band is not a narrow distribution" lesson already banked for the *pricing* half of a launch.

- **The CPI/PCE wedge read as mostly outside BEA's own targeted deflators, tested against the
  revision's actually-published size (FT-pce-2026-09-30-3)** — added 2026-10-01 from the
  [pce-2026-09-30 close-out](events/pce-2026-09-30.md). Registered 2026-09-15 on August core CPI
  printing **2.4%** against a core-PCE nowcast of **3.40%** — a ~100bp inverted wedge — with the
  hypothesis that BEA's three re-deflated components (portfolio management, legal services, computer
  software), sized at **-13 to -30bp** by every street estimate on the record, could not explain a
  gap that large, so the wedge should stay **≥75bp** (core PCE ≥3.15%) even after the revision.
  August core PCE printed **3.0%** — a **60bp** wedge, below the registered floor. CNBC (citing BEA)
  put the named revision's own effect at **-0.36pp**, within 4bp of the full nowcast-to-print gap
  (3.40% → 3.00%) — so the three targeted components explain nearly all of it, not merely a fraction.
  **What this does and does not refute:** the ~100bp wedge itself was real and printed, not a model
  artifact (this ledger's own 09-15 row already confirmed that on an out-of-sample nowcast check);
  what dies is the inference that a measurement story limited to three named components was too small
  to carry a gap that size. Do not re-propose "a narrowly-scoped methodology fix can't explain a
  wide, qualitatively-different cross-series wedge" without first sizing the fix's own realized effect
  against the wedge — the street's pre-print range (-13 to -30bp) undersold this one by 6-23bp, and
  the gap it was meant to close was exactly as large as that undersell implies.

- **A fixed-band spread kill switch, tested against the series it was written for
  (FT-pmms-2026-10-01-1)** — added 2026-10-02 from the
  [pmms-2026-10-01 close-out](events/pmms-2026-10-01.md). Registered 2026-09-16: the PMMS 30-year
  average modelled as the window-average CMT 10Y plus a trailing spread (36 paired 2026 weeks, mean
  1.967pp, last-13-week mean 1.987pp, sd 0.019), with the kill switch naming a trailing-13-week
  spread outside **1.94–2.04pp** as a regime break distinct from a point-error miss. The 2026-10-01
  print landed at 7.28% against a 7.215% projection ((09-24…09-30 average 10Y 5.228%) + 1.987pp) —
  a 6.5bp miss, inside the point forecast's own ±10bp tolerance. But the realized spread, 2.052pp,
  printed outside the registered band for the first time in the sample, after two prior
  post-registration prints (09-17: 1.972pp; 09-24: 2.034pp) that both stayed inside it — three
  straight readings drifting 1.972 → 2.034 → 2.052pp. **What this does and does not refute:** the
  transmission mechanism — PMMS lags the 10Y plus a roughly stable spread — is not refuted; the
  point forecast it produces is still accurate to 6.5bp. What's refuted is the band's stationarity
  assumption at the precision it was fixed to: the spread is drifting wider as the level rises, not
  holding flat. Do not re-propose a fixed-width spread-band kill switch for this series without
  first widening it to the trend's own drift rate, or re-deriving it from a shorter trailing window
  that can track a live widening regime.

- **The East-West pipeline read as still impaired on the day of a quota meeting, three weeks after a
  5-6 week repair estimate (FT-opec-plus-meeting-2026-10-04-3)** — added 2026-10-06 from the
  [opec-plus-meeting-2026-10-04 close-out](events/opec-plus-meeting-2026-10-04.md). Registered
  2026-09-15 on a Middle East Eye repair estimate of 5-6 weeks (restoration 10-15 to 10-22) after
  drones from Iraq hit the line on 09-10, with the counter-case (an April 2026 hit restored in three
  days) named and under-weighted. Aramco restarted the line **09-22** and Bloomberg (2026-10-02)
  reported ~**6 mb/d** pumped through the 7 mb/d conduit, above 80% of capacity, ~4.5 mb/d exportable
  - above both the 4-5 mb/d pre-attack flow and the ~4 mb/d target quoted on 09-22. **What must
  travel with the kill:** a single-sourced Bloomberg read (unnamed person; no Aramco/SPA primary
  reachable), and the parent stand-aside never depended on it. What breaks is the reflex of dating a
  Gulf repair off a first estimate: the next ledger carrying a press repair window should register
  the fast-restart branch as the base case until the line's own history (restored in three days in
  April, in about twelve here) says otherwise.

- **ASHE's April pay growth lands within the monthly AWE gap range, i.e. 2.0–4.0% (FT-uk-ashe-earnings-2026-10-22-1)** — added 2026-10-23 from the
  [uk-ashe-earnings-2026-10-22 close-out](events/uk-ashe-earnings-2026-10-22.md). Registered 2026-10-16 on a
  four-edition ASHE−AWE gap of −1.4 to +0.5pp (2022–2025) applied to April 2026 AWE regular pay of +3.4%, with
  a kill at 4.5% or higher. ONS printed **+5.8%** (£811.20 vs £766.60) on 2026-10-22 while AWE for the same
  April still read +3.4%: a gap of **+2.4pp**, outside the range. **What it does and does not refute:** the
  date, the three-bulletin release and the stand-aside (no tracked symbol) are untouched. What breaks is the
  assumption that a four-point gap range transfers to the next edition. Do not re-propose a fixed ASHE
  headline band built from the monthly series without a longer gap history, or a reason the 2026 gap was
  special (sample size, NLW bunching and the median-vs-mean difference are untested candidates).

- **A UMich final lands within 1.0 point of its preliminary after a second loaded back half
  (FT-umich-sentiment-final-2026-10-23-1)** — added 2026-10-25 from the
  [umich-sentiment-final-2026-10-23 close-out](events/umich-sentiment-final-2026-10-23.md). Registered
  2026-10-09 on a 48.0% base rate of \|Δ\| ≥ 1.0 (n=25) plus September's +0.3, with a kill at \|Δ\| ≥ 1.0.
  The October prelim printed **46.3** and the publisher's final **48.0**: \|Δ\| = **1.7**, upward, through a
  window that held a hot CPI (3.7% y/y) and Brent running to $109. **What it does and does not refute:**
  the 48% base rate and "direction is not called" stand. What breaks is reading September's +0.3 as
  evidence that back-half event load stops moving the final: two consecutive finals, one +0.3 and one
  +1.7, are consistent with a coin flip on size. Do not re-propose a small-revision call for a UMich final
  on event-load grounds; n=1 killed on its first test, the mirror of the FT-55 kill above.

- **"The CPS/HVS Q3 headline is a non-finding: Census calls the q/q rental vacancy change 'not statistically different' or 'virtually the same' (FT-housing-vacancies-q3-2026-10-28-1)"** — added 2026-10-30 from the
  [housing-vacancies-q3-2026-10-28 close-out](events/housing-vacancies-q3-2026-10-28.md). Registered 2026-09-06 on a ±0.245pp
  margin of error against a 0.20pp median q/q move. CB26-161 printed rental vacancy **7.6%** against 7.3% and called it "higher than":
  **+0.3pp** cleared the publisher's test, short of the ~0.4pp the kill switch assumed. **What it does and does not refute:** the
  naive difference band over-stated the true one (positively correlated CPS quarters, as the registration said), and Q3 is the
  seasonal-high quarter (median Q2→Q3 +0.25pp, unadjusted series) so a 0.3pp rise is also the seasonal default. Do not register a
  "this series' quarterly change will read as noise" call off the level's margin of error; test the publisher's difference language.

- **"The GX cover ratio measures MOF's offering size, so competitive bids stay inside ¥1,045-1,412bn (FT-jgb-climate-transition-5y-auction-2026-11-02-5)"** — added 2026-11-03 from the
  [jgb-climate-transition-5y-auction-2026-11-02 close-out](events/jgb-climate-transition-5y-auction-2026-11-02.md). Registered 2026-09-09 off ten
  non-inaugural GX prints at a near-constant ¥1,115.3bn (cv 12.3%) while the offering fell ¥350bn to ¥250bn. The eleventh drew **¥959.9bn**
  (cover 3.84), the lowest of the 5-year line. Do not register a "bid volume is constant, so cover is arithmetic" claim off a range fitted to
  prints at larger offerings; the ¥250bn prints (¥1,155.6bn, ¥875.9bn, ¥959.9bn) sit below it.

- **"The election night lifts the AI-infra basket: EW NVDA/CRWV/NBIS/MU/AVGO/AMD beats QQQ by more than +3.81pp over the three sessions after the result" (FT-midterm-elections-2026-11-03-3)** — added 2026-11-09 from the
  [midterm-elections-2026-11-03 close-out](events/midterm-elections-2026-11-03.md). The basket lost **12.68%** against QQQ's **4.26%** (excess **−8.42pp**, 11-03 → 11-06), with the AMD print confound not rescuing it (AMD was the smallest loser). Do not register a
  "removed political overhang" lift off a result whose own winners campaigned on the overhang: Democrats took both chambers and the Texas governor's race on a pledge to halt new data centers,
  and the power sleeve fell −10.65% on 11-04 alone while the S&P rose 1.58%.

- **"The $42B-era indirect-share floor of 61.7% holds on the November 10-Year new issue (FT-treasury-10y-note-2026-11-10-5)"** — added 2026-11-12 from the
  [treasury-10y-note-2026-11-10 close-out](events/treasury-10y-note-2026-11-10.md). The 11-10 auction printed indirect **61.23%** of competitive awards, 0.47pp under a floor that was simply the minimum of 11 prior prints (2024-11-05). Direct bidders took 29.0% and dealers 9.77%, so end-investor demand held. Do not register a floor equal to a small sample's own minimum; the next print is a coin flip against it.

- **"No Continuing Common Unitholder launches a registered secondary within eight sessions of an Up-C lockup expiry while the stock sits 44% under its IPO price" (FT-qnt-lockup-expiry-2026-11-30-2)** — added 2026-12-10 from the
  [qnt-lockup-expiry-2026-11-30 ledger](events/qnt-lockup-expiry-2026-11-30.md). Quantinuum filed an S-1 on 2026-12-04 registering up to 124.6M Honeywell-entity shares (2.9x its Class A float) for resale, three sessions after the unlock.
  The registration read a depressed price as the reason a holder would wait; QNT then ran +52% in four sessions to $56.15, 6.4% under the $60 IPO price, and the filing followed. Do not register "no registered sale" off the
  price level on the registration date: a holder's resale decision is conditional on price, and a +50% run inside the window moves the premise the bet rests on.

- **"A company that missed two lines of its own last guide meets the floors of its next one: Lennar's Q4 new orders ≥19,500 and gross margin ≥15.5% (FT-lennar-q4-fy2026-2026-12-16-1)"** — added 2026-12-18 from the
  [lennar-q4-fy2026-2026-12-16 close-out](events/lennar-q4-fy2026-2026-12-16.md). The release (SEC 8-K ex. 99.1) printed new orders **15,954** (18.2% under the floor) and gross margin **12.2%** (14.4% before impairments, still under), with deliveries **19,448** against 22,000–23,000 and a Q1 guide of ~16,000 orders at ~11% margin. The company named the cause itself: mortgage rates rose through the quarter after the guide was set on 2026-09-16.
  Do not register "the next guide's floor holds" for a quarter whose input rate path is moving against the guide; a guide issued 91 days earlier is a ceiling in a deteriorating market, and one near-miss (Q3, 121 homes on orders) was the warning, not a base rate. Register a distance-to-floor band, or a test of the direction of the next guide, instead.

- **"The account of a meeting that ACTED escalates the Nikkei: after a 'Change in the Guideline for Money Market Operations' on 12-18, the 12-28 Nikkei |move| exceeds the 1.098% acting-SoO median (FT-boj-summary-of-opinions-2026-12-28-2)"** — added 2026-12-29 from the
  [boj-summary-of-opinions-2026-12-28 close-out](events/boj-summary-of-opinions-2026-12-28.md). The 12-18 meeting acted, and the Nikkei 225 closed **-0.494%** (60,245.04 to 59,947.27; open -0.24%), 0.45x the line, in the Dec 26-31 dead week. Do not register a median-split threshold from the 86-release cut as a single-session test; the dead-week control (0.687% Nikkei baseline) was already larger than this move, and one session cannot separate a Tokyo premium from the calendar.

## Portfolio-level critique — what no single-symbol view sees

1. **Multiple testing.** ~40–70 statistical looks across eight tickers; the family-corrected bar
   is ~0.001. What clears it: MSFT S3 (p=3.4e-4, and pre-registered from NVDA, which blunts the
   penalty) and GOOG S3 (p=0.0014, at the line). GOOG's run-up sits at the bar. Everything else is
   indistinguishable from the battery's expected false positives.
2. **Eight slots, one trade.** Peers rally over each other's pre-print windows in *every* study;
   QQQ itself ran +3.7% over GOOG's windows. Running multiple S1-family longs is one leveraged
   AI-beta bet, not diversification.
3. **Regime concentration.** Every intraday number rests on one 2023–26 bull regime; the n=14
   modern earnings cells vanish or invert in 2020–22 on symbol after symbol.
4. **Decay.** Wherever per-event sequences were inspected, edges decay monotonically toward zero
   (CRWV's fade −11.4→−3.6; MSFT's D-10 run-up by era). Pooled means overstate forward
   expectation, sometimes ~2×. Size to the most recent era, not the pool.
5. **Pipeline integrity (instrument debt, must fix before the next sweep).** Two of eight event
   lists were corrupted: MRVL's quarter-dedup kept a pre-market 8-K and an investor-day filing
   while dropping two real prints; CRWV's newest print was filed **midday**, breaking the
   after-close reaction template silently. Separately, the forward-window guard excludes the
   newest print on five of eight tickers — blinding each study to its freshest out-of-sample
   point. The red teams caught all three; the instrument did not.

## Time-sensitive (as of 2026-08-12 — expired)

Every window below closed by 2026-09-10; this section is the record of what the sweep advised that
day, not current guidance. The MRVL, AVGO, CRWV and META follow-ups are registered as FT-1 … FT-4 in
[`forward-tests/legacy.md`](forward-tests/legacy.md), where they are scored.

- **CRWV printed yesterday** (8-K filed midday 2026-08-11 — not in the study's n=4). Today is the
  D+1 window where all four *prior* prints were ugly — but the first post-print hours ran green
  (+2.42%), already against the shelved bleed hypothesis. **Do nothing; score the free
  out-of-sample experiment** when the D+6/D+11 windows close (~Aug 19 / ~Aug 26).
- **MRVL** — print est. **2026-08-27** (cadence estimate; confirm vs IR). Today is ~D-11. The
  shelved late-week window opens ~Aug 20: log it as forward-test observation #1, zero size. Any
  MRVL position flat by the Aug-26 close per S2.
- **AVGO** — print est. **2026-09-03**, honest window Aug 27–Sep 10 (83–98-day cadence spread —
  an estimated D-5 entry could land *after* the real print; confirm the date this week). S2
  applies with feeling: the last AVGO print gapped −14.66%.
- **NVDA** — print est. ~Aug 26 (unconfirmed). The peer evidence says part of NVDA's celebrated
  run-up is sector seasonality: keep existing paper size, do **not** scale up on the cross-ticker
  "confirmation," flat by D-1 per S2.
- **AAPL / META** — post-print windows from the late-July prints close ~Aug 14 / ~Aug 27; no
  action, log outcomes as forward-test data.

## Honest limits

Same as the parent studies, sharpened: n=14 modern-era cells everywhere (n=4 on CRWV — anecdote,
not evidence); one intraday regime; SEC filing dates stand in for announcement times (and midday
filings break the template, per the pipeline finding); estimated print dates are estimates. The
red-team layer caught two corrupted event lists and several researcher overstatements — treat any
number in this doc that lacks a control clause with suspicion, and prefer the per-symbol journals
for the full attack transcripts.

- **"A low-impact G.17 morning ranges under the unconditional 2014-05+ p75 (1.332%) of SPY's close" (FT-industrial-production-2026-11-17-2)** — added 2026-11-18 from the [industrial-production-2026-11-17 close-out](events/industrial-production-2026-11-17.md). Registered 2026-09-06 on 11 of 11 November G.17 sessions under 1.30%; 11-17 ranged **1.742%** (gap −0.21%) with VIX 19.30 → 22.91 the day before and 25.46 at the close. Second same-shape kill in a month, after the 10-16 entry above. Do not register an unconditional range bar for a G.17 print; condition on the prior-day VIX or skip the test.

- **"ITB's session range on an FOMC-minutes day stays under the unconditional 2014+ p75 (2.504%) with no regime condition (FT-pending-home-sales-2026-11-18-2)"** — added 2026-11-20 from the [pending-home-sales-2026-11-18 close-out](events/pending-home-sales-2026-11-18.md). ITB ranged **3.407%** on 11-18 (O 91.28 / H 93.62 / L 90.51) after a 25.46 VIX close the day before. Do not register an unconditional ITB range line on a day whose prior VIX close is ≥ 24: that cohort breaches 2.504% on 66.3% of sessions (n=469), so the line fires on regime alone. The regime-conditional sibling (< 4.062%, FT-…-4) passed. n=1 on the minutes-day claim itself, which the 104-session baseline (p=0.965) does not lose.

- **"The SPF's 10-year headline CPI projection stays inside a ±0.15pp band of the prior edition: 2.15-2.45% on 2026-11-16 (FT-survey-of-professional-forecasters-q4-2026-11-16-3)"** — added 2026-11-20 from the [survey-of-professional-forecasters-q4-2026-11-16 close-out](events/survey-of-professional-forecasters-q4-2026-11-16.md). The Q4 2026 edition printed **2.49%** (previous 2.30%, **+0.19pp**) after a hot October CPI that landed before the panel's 11-11 deadline, against a 24-year mean quarterly move of 0.062pp; 89 of 94 historical moves sat inside the band, so 92% was reasonable and one observation killed it.
  Do not treat the survey's 10-year line as a frozen anchor in a quarter that follows a headline CPI step; the 10-year breakeven moved 4bp (T10YIE 2.24 to 2.20) on the same release day, so this kills the "anchor" call and not the "tape is unmoved" one.

- **"Calendar proximity between super-long JGB auctions does not damage demand: at most one of November 2026's three super-long auctions prints weak on its own tenor's threshold (FT-jgb-30y-auction-2026-11-10-2)"** — added 2026-11-30 from the [jgb-30y-auction-2026-11-10 forward-test scoring](events/jgb-30y-auction-2026-11-10.md). Two of three printed weak: 30Y 11-10 tail **2.4bp** (≥ 1.69bp) and 20Y 11-18 tail **2.6bp** (≥ 2.00bp); the 40Y 11-25 cover of **2.625x** was not below 2.5x. Do not re-register the "at most one weak" line for a crowded super-long month without a fresh calibration; the 200-auction correlation null (t = −0.70) still stands, so this is one month's tails, not a proven congestion effect.

- **"A payrolls-day M3-2 print keeps the payrolls-day dispersion, and the Monday after is quieter" (FT-m3-full-report-2026-10-02-2, -3)** — added 2026-12-02 from the
  [m3-full-report-2026-10-02 forward-test scoring](events/m3-full-report-2026-10-02.md). SPY ranged **0.715%** on payrolls day 2026-10-02 (threshold 1.076%) and **0.901%** on Monday 10-05
  (ISM Services). Do not carry the n=11 payrolls-day cohort median as a session-range forecast, and do not register "decay into the next session" when a high-tier print sits on that next
  session. Also dead: **"the 10-02 `ContribArchives` vintage is absent" (FT-1)** — the tab holds internal-update dates; a contrast between posted and unposted must read `PostedUpdates`.

- **"The S&P Global Investment Manager Index releases on the Tuesday eight days after the month's first Monday, and its field window is Mon–Thu of that first-Monday week (FT-sp-global-investment-manager-index-2026-12-15-1, -3)"** — added 2026-12-09 from the [sp-global-investment-manager-index-2026-12-15 close-out](events/sp-global-investment-manager-index-2026-12-15.md). December 2026 released **Tuesday 12-08** (not 12-15) with data *"collected 1-4 December 2026"*, after the rule had gone 12 for 12 across 34 months. The month's first day was a Tuesday, and both the date and the window sat in the week *before* the first Monday (12-07). Do not derive an IMI date from this rule for a month that opens on a Tuesday; read the publisher's `ReleaseDates` listing (`[today+2, today+28]`) and label anything beyond it `estimate`. The registered time claim (1000 EST / 1500 UTC) held.

- **"On a vintage shared with wholesale trade, the inventories line moves more than the residential line (FT-existing-home-sales-2026-12-09-2)"** — added 2026-12-10 from the [existing-home-sales-2026-12-09 close-out](events/existing-home-sales-2026-12-09.md). The 12-09 vintage moved inventories **+0.0084pp** and residential **−0.0981pp**; the wholesale half was quiet. Do not register a "which line moves more" test off two class medians when one co-release can print near zero; register each line against its own threshold. One vintage.

- **"ITB's 10:00–11:00 hour is under 28.7% of a decision-day session range (FT-existing-home-sales-2026-12-09-3)"** — added 2026-12-10 from the [existing-home-sales-2026-12-09 close-out](events/existing-home-sales-2026-12-09.md). The hour held at least **45.1%** of the day's range (1.825 of at most 4.0457; the feed ended 13:43 ET). Do not carry the 2023–26 decision-day hourly share (n=24) to a single date without conditioning on the regime and on a release in that hour; one session.

- **"November 2026's DTS cash interest on Treasury securities lands at $85–101B, from mid-month coupon growth alone (FT-mts-november-2026-12-10-4)"** — added 2026-12-11 from the [mts-november-2026-12-10 close-out](events/mts-november-2026-12-10.md). The DTS total was **$147.68B** ($33.46B on 11-02, $87.36B on 11-16, $26.79B on 11-30): October 31 was a Saturday, so its month-end coupon paid on 11-02, and November 30 was a Monday, so its own paid in-month; Nov-25 had neither. Do not band a DTS cash line for a month without first rolling the 15th and month-end coupon dates for weekends; one observation, and the corrected twin (FT-5, $140–170B) passed.

- **"The AVGO reaction session is event-sized: the close-to-close move exceeds 8.0% either way (FT-avgo-2026-12-09-print-1)"** — added 2026-12-11 from the [avgo-2026-12-09-print close-out](events/avgo-2026-12-09-print.md). The 12-10 close printed **+1.99%** ($316.37 → $322.66) after a +2.40% gap and a +9.27% intraday high that faded.
  Do not carry ">8% on the close" forward as a per-print call from the 7-of-12 base rate alone; one print, and the registration already said a lone kill on a modest gap is weak evidence about the distribution.

- **"November steel imports follow the n=3 Nov/Oct seasonal down to 1.6–1.8 Mmt (FT-steel-imports-preliminary-2026-12-22-1)"** — added 2026-12-27 from the [steel-imports-preliminary-2026-12-22 close-out](events/steel-imports-preliminary-2026-12-22.md). The print (`steelp_2611.pdf`, CB26-207) came in at **2.0 Mmt** (2,002,423 t) against October's final **2,038,015 t**, a preliminary-over-final ratio of **0.983** where the sample's final-over-final ratios were 0.863–0.947 (mean 0.911); the same series' year-to-date forecast (FT-2, 18.8 Mmt) held, so the level was right and the monthly shape was not.
  Do not re-propose a month-over-month seasonal for this series from three years of ratios, one of which sits inside a tariff shock; one print, and the 09-24 edition's August seasonal passed on the same method.
