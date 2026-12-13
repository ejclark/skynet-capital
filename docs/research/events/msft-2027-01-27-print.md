# MSFT earnings print — msft-2027-01-27-print

**Kind:** earnings · **Date:** 2027-01-27 (estimate, auto cadence — 13 weeks after the 2026-10-28 print; Microsoft has not yet announced the date) · **Impact:** critical
**Last assessed:** 2026-12-07
<!-- probe-ref: {"symbols":{"MSFT":450.0},"vix":21.67,"daysBand":"critical:21+","adjacentIds":["amzn-2027-01-28-print","boj-decision-2027-01-22","boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","goog-2027-01-27-print","ism-manufacturing-2027-02-01","japan-cpi-2027-01-22","japan-cpi-tokyo-flash-2027-01-29","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01","uk-retail-sales-2027-01-22"],"adjacentStrongIds":[],"screenStreak":0,"blocked":[]} -->

## At a glance

**TL;DR.** No MSFT position and no pre-print entry at any horizon: the print is **D-51 and its date is an estimate**, and every line here inherits that label. The stock is the new fact since the last print. MSFT closed **$450.00** on 2026-12-04, **−19.0%** from its 2026-11-04 high of $555.80 and **−15.3%** from the 2026-10-28 print-day close ($531.01), after losing 3.7% on Friday on secondary reports that OpenAI revenue has stalled near $50B. That does not re-open anything: the pre-print run-up (S1 and the D-10 window) is killed on this symbol and the controls re-ran the same way today (D-20 run-up: P=0.1281, not significant; GOOG, AMZN and META out-run MSFT over MSFT's own windows). The guard is the whole stance: flat before the release and through the next session. This print has a second contaminant the October one did not: the **January FOMC decision (est. 2027-01-27, 14:00 ET)** lands about two hours before the after-close release, and GOOG (est. same day) and AMZN (est. 2027-01-28) share the reaction window. Fade (S3) stays blocked on the shorting lock; the modern reaction-day fade is red in 14 of 16 prints, and one forward test registers it for this print (paper only, zero capital).

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today | **Stand aside** — no pre-print play exists | High | S1 and the D-10 run-up are killed on MSFT; today's fresh run did not re-open them, and a −19% drawdown is not a dated signal | ≥3 new prints showing a repriced gap regime, by 2027-04-30 |
| This week | **Watch for Microsoft's date release; do nothing else** | Medium | Microsoft announced the last two dates 21 days ahead (2026-10-07 for 10-28; 2026-01-07 for 2026-01-28), so the Q2 release should land about **2027-01-06**. The estimate is a Wednesday-after-the-close pattern, not a source | Microsoft naming any date other than **2027-01-27** after the close, which moves every D-count |
| This month | **No position; do not buy the dip into the print** | Medium | The record gives no pre-print edge on MSFT (modern D-20 run-up wins 12 of 16 against a 58% base rate, P=0.1281), peers run harder over MSFT's own windows, and a self-raised bar (Azure guide 49–50% cc, secondary) means a beat is expected rather than a surprise | The 2026-12-04 level holding with a beat priced in: MSFT closing above **$531.01** (the 10-28 close) before 2027-01-22 would make the "pre-paid beat" leg's premise live again |
| This quarter | **Flat before the print release and through the next session (S2); S3 stays blocked** | High | Print-day tails are fat (last 8 reactions: −6.2, +7.6, +4.0, −2.9, −10.0, −3.9, +15.5, −0.2%, mean |move| 6.3%), the FOMC statement owns the same afternoon (estimate), and a no-alpha guard needs no edge | A confirmed date that moves the print away from the FOMC and AMZN or GOOG, which would lessen the contamination but not open a trade |

**Call:** wait until 2027-01-27

**Signals & conditions** — the buy/sell/hold triggers:

- **Buy signal:** no — no pre-print entry exists on MSFT (S1 and the D-10 run-up killed); a −19% drawdown is context, not a trigger, and the print date is an **estimate**.
- **Never** — hold MSFT through the print (S2): flat before the release and through the following close. The window is **2027-01-26..01-29** while the date is an estimate.
- **Never** — read a post-print gap as signal without the session: the modern open→close fade is red in 14 of 16 prints (mean −0.92%), and the latest two reaction days went opposite ways (July +3.0%, October −1.9%).
- **Never** — treat the OpenAI-revenue headlines as a dated catalyst; they are secondary coverage of a report, with no Microsoft figure attached.
- **Watch (dated)** — Microsoft's date release **est. 2027-01-06** · BoJ decision **2027-01-22** (estimate) · FOMC decision **2027-01-27** 14:00 ET (estimate; Fed calendar not re-read this session) · GOOG print **est. 2027-01-27** · AMZN print **est. 2027-01-28** · META print **est. 2027-01-20** (outside the 5-day corridor) · ISM manufacturing **2027-02-01** (estimate).
- **Re-keys everything if** — Microsoft's release names a date other than 2027-01-27, or the FOMC date is not 2027-01-27 (both estimates).

## Initial research

**The question.** MSFT prints fiscal Q2 FY27 in about 7 weeks (date **estimate**, D-51). What is likely to happen, how will the market react, and does any house playbook license a position?

**One-line verdict.** Guards only. MSFT is a killed-alpha symbol for pre-print positioning, S3 is blocked on the shorting lock, and the reaction window is crowded (FOMC the same afternoon, GOOG the same day, AMZN the next). What is new is the price level, not a signal.

**Method.** `npm run research:dossier -- MSFT` read first (assembled 2026-12-06): no live forward test names this print, no conviction proposal and no declared intent names it (`conviction-proposals.mjs` and `intents.mjs` both print `[]` for this id), and the kill list carries S1, the D-10 run-up, S4 and the Ignite-week test. Then `earnings-cycle.mjs MSFT --bench QQQ --peers GOOG,AMZN,META` (89 prints, 2004-10-21..2026-10-28, price history to 2026-12-04) and `intraday-edges.mjs MSFT` (718 sessions, 2024-01-09..2026-12-04), both run cold after clearing the cache on 2026-12-07. Unlike the last cycle, the instrument now contains the July and October 2026 prints, so the modern era is n=16 with no hole. Per-print tape (gap, fade, reaction, QQQ reaction) was computed from the same cached Yahoo daily bars. A second cold pull of Yahoo bars returned HTTP 429, so the cached bars (cold-fetched in this session) are the source of every price here. VIX comes from Cboe's own history file.

**Conviction legs, tested.**

- **"Pre-print positioning pays on MSFT" — REFUTED (kill list, standing).** Fresh run, modern era (n=16): D-20 run-up mean +3.13%, win 75%, against a 58% win rate for every 20-day window in the era; P(12 of 16 | base rate) = 0.1281, not significant. Where the run-up happens: D-20→D-10 +1.53%, D-10→D-5 +1.17%, D-5→D +0.49% (win 50%). The D-5→D leg has no edge (excess +0.03%). Peers over MSFT's own windows: GOOG +5.02% (81%), AMZN +3.73% (75%), META +2.95% (69%) — a sector effect, not MSFT's. The last three D-5 run-ups were −1.95% (April), +0.05% (July) and −0.36% (October): no drift into any of the three most recent prints. Nothing new meets the re-proposal bar.
- **"Never hold the print" (S2) — SUPPORTED, universal.** Modern gap: mean +1.03%, median −0.40%, win 44%, p10 −3.97%, p90 +9.07%. The last eight close-to-close reactions were −6.18%, +7.63%, +3.95%, −2.92%, −9.99%, −3.93%, +15.51%, −0.16% (QQQ moved −1.42% on the latest one, so its MSFT-minus-QQQ read flips sign). Mean absolute move 6.3%, median 5.1%. A fat-tailed coin flip is exactly what S2 exists to refuse.
- **"Reaction-day fade" (S3) — SUPPORTED on the record, BLOCKED on the shorting lock.** Modern open→close on D+1: mean −0.92%, win 13% (2 green of 16), p10 −2.17%, p90 +2.61%; all-era mean −0.49%, win 33%. The two green sessions are the July print (+3.01%) and one earlier. October's was red (−1.87%), so the "second consecutive green" trigger that would kill the leg did not fire. Nothing can be sold here (paper shorting locked), so the leg registers as an observation, not a position.
- **"S4 / intraday structure" — REFUTED for round-trips, SUPPORTED as execution shape.** Every timing strategy loses to buy-and-hold net of 5bps (best breakeven 2.5bps); the 09:30 bar carries 30.2% of daily volatility at −0.007% mean first-hour return, so defer non-urgent entries past the open (E1).
- **"The pre-paid beat" — MIXED, and weaker than at the last print.** The leg says a self-raised bar makes a beat unsurprising: 3 supporting (NVDA, AVGO, ORCL) / 1 against (MSFT's own July print) at n=4, with October ambiguous (closed −0.16% but +1.25pt over QQQ). It assumed a stock that had run into the print. MSFT has not: it is down 15.3% since the October close, so less of the January beat is "paid" than in July or October. That cuts against reading the setup as a short and against a long; it argues for no stance.
- **"The fundamental bar" — SUPPORTED as context (not a trade).** October (SEC 8-K, accession 0001193125-26-436122, read at that close-out): revenue $92.3B (+19%), Azure +48%, commercial RPO $677B (+73%). The FY27-Q2 guide, from call coverage (secondary, not checked against the transcript): revenue about **$96.0–97.1B**, Azure **+49–50% cc** against a 45.1% StreetAccount consensus, M365 commercial cloud ~+19% cc, capex above **$50B** in the quarter. The bar was raised again, and capacity ("demand exceeds supply") is the stated limit. Compare the last January print (2026-01-28): a −9.99% reaction after an +8.45% run-up into it.

**What moved since the last print (secondary coverage; none of it read from a primary).** Reports on 2026-12-04 attribute the day's drop to a Wall Street Journal report that OpenAI's annualized revenue has stalled near $50B for about two months, roughly 20% under an internal Q4 target, against Microsoft's roughly 27% stake and a $250B Azure purchase commitment announced in October 2025. Coverage is explicit that the drop does not show Microsoft lost revenue or that OpenAI cut the commitment. The same day carried a November payrolls figure of −6,000 against +90,000 expected (one source, carried not verified), and one outlet says the European Commission is set to designate Azure a gatekeeper under the Digital Markets Act this month (single source, unconfirmed). Closing prices disagree across outlets ($449.73 to $459.26); the Yahoo daily bar's $450.00 is carried.

**Macro and volatility context.** VIX closes (Cboe): 11-27 **23.81**, 11-30 21.96, 12-01 19.26, 12-02 18.38, 12-03 18.46, 12-04 **21.67**, so the index jumped 3.2 points on the MSFT-led session. QQQ is −5.4% over 21 sessions; MSFT is −19.0% from its high on the same window, so most of the drop is stock-specific. GOOG −1.9%, META −0.7%, AMZN −4.3% over the 21 sessions. The January FOMC (meeting Jan 26–27, no SEP, **estimate** in our calendar) puts the statement at 14:00 ET on the same day as the print.

**What the conditions support.** Guards only, sized zero: S2 (flat through 2027-01-26..01-29), E1 (execution hygiene), and observation — one forward test (below). **Honest limits.** The modern cells are n=16 and the gap and fade cells are fat-tailed (a p10 to p90 gap range of −3.97% to +9.07%); the date is a cadence estimate; one intraday regime (2024–26); the secondary price and report figures above are carried as reported, not verified; today's tape reflects a single session of news-driven selling that may fade or extend before the print.

## Stance & kill switches

**Stance (date is an estimate — every statement below inherits that label).** No position, no pre-print entry at any horizon. S1 and the D-10 run-up are killed on MSFT and stay killed. S2 with the estimate-widened window: any paper MSFT exposure flat by the **2027-01-26** close and flat through the **2027-01-29** close until Microsoft's date release confirms the day. S3 fade is blocked on the shorting lock; the forward test records what the reaction session does. A drawdown into the print is context and, with the beat already raised twice, argues for *more* caution about any dip-buy story, never an entry.

**Kill switches.**

- *Date leg:* Microsoft's IR/press release (expected about 2027-01-06) names a date other than 2027-01-27 or a time other than after the close → every D-count and the guard window re-key. Flipping the calendar entry to `confirmed` needs that primary (`IR:`), and this lane does not edit calendar entries.
- *Pre-print leg:* MSFT closes above **$531.01** (the 2026-10-28 print-day close) before 2027-01-22 → the "pre-paid beat" premise is live again and the "this month" call is re-read.
- *Regime leg:* three more prints showing a repriced gap regime (by 2027-04-30) → S2's sizing is re-read.
- *Contamination leg:* the Fed's own calendar (not read here) disagrees with 2027-01-27 for the January decision → the FOMC-same-day framing drops out.
- *Forward test:* `FT-msft-2027-01-27-print-1` (registered below), score by 2027-02-05.

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-12-07 | D-51 | **Initial research.** Dossier, earnings-cycle and intraday-edges run cold; first MSFT print with the July and October prints in-sample (modern n=16). **Date:** estimate — no Microsoft release yet (Microsoft announced the last two dates 21 days ahead; expect about 2027-01-06). **Price:** MSFT $450.00 (12-04 bar close), −19.0% from the 11-04 high $555.80, −15.3% from the 10-28 close $531.01, −8.7% in 5 sessions; QQQ $654.41 (−5.4% over 21 sessions). Secondary coverage ties 12-04 (−3.66%) to a WSJ report on stalled OpenAI revenue (~$50B annualized). **Peers:** no peer print since the last row; META est. 01-20, GOOG est. 01-27, AMZN est. 01-28 (all estimates). 21-session moves: GOOG −1.9%, META −0.7%, AMZN −4.3%. **Macro:** January FOMC est. 01-27 14:00 ET, same afternoon as the print; November payrolls −6,000 vs +90,000 expected (one source). **VIX:** 21.67 (12-04, Cboe) vs 18.46 (12-03), 23.81 (11-27). **Geopolitical/policy:** a single-source report that the EU will designate Azure under the DMA this month, unconfirmed. **Beyond the horizon, named not filed:** nothing dated past 60 days found. **Declared intents and conviction proposals:** none name this event. Registered `FT-msft-2027-01-27-print-1`. | Initial stance: stand aside, S2 flat 01-26..01-29, S3 blocked, no dip-buy | 2026-12-10 |
| 2026-12-10 | D-48 | **Deterministic screen (no Claude session).** Readings — MSFT $457.89 (1.8% since last), VIX 20.7 (-0.9pt since last), band unchanged (critical:21+), 18 adjacent event(s) tracked. Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-13 |
| 2026-12-13 | D-45 | **Deterministic screen (no Claude session).** Readings — MSFT $439.91 (-3.9% since last), VIX 23.3 (+2.5pt since last), band unchanged (critical:21+), 18 adjacent event(s) tracked. Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-16 |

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
<!-- probe-ref: {"symbols":{"MSFT":457.89},"vix":20.73,"daysBand":"critical:21+","adjacentIds":["amzn-2027-01-28-print","boj-decision-2027-01-22","boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","goog-2027-01-27-print","ism-manufacturing-2027-02-01","japan-cpi-2027-01-22","japan-cpi-tokyo-flash-2027-01-29","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01","uk-retail-sales-2027-01-22"],"adjacentStrongIds":[],"screenStreak":1} -->

**Last assessed:** 2026-12-13
<!-- probe-ref: {"symbols":{"MSFT":439.91},"vix":23.25,"daysBand":"critical:21+","adjacentIds":["amzn-2027-01-28-print","boj-decision-2027-01-22","boj-summary-of-opinions-2027-02-01","consumer-confidence-2027-01-26","fhfa-hpi-2027-01-26","fomc-2027-01-27","goog-2027-01-27-print","ism-manufacturing-2027-02-01","japan-cpi-2027-01-22","japan-cpi-tokyo-flash-2027-01-29","norway-gpfg-bond-expert-group-2027-01-25","sloos-2027-02-01","treasury-2y-frn-2027-01-27","treasury-2y-note-2027-01-25","treasury-5y-note-2027-01-26","treasury-7y-note-2027-01-28","treasury-borrowing-estimates-2027-02-01","uk-retail-sales-2027-01-22"],"adjacentStrongIds":[],"screenStreak":2} -->
