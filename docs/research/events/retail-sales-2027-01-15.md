# Retail Sales — advance monthly (Dec 2026) — retail-sales-2027-01-15

**Kind:** macro-print · **Date:** 2027-01-15 (confirmed, CENSUS: census.gov/retail/release_schedule.html — "December 2026 | January 15, 2027", 8:30 am, fetched direct 2026-12-16) · **Impact:** high
**Last assessed:** 2026-12-16
<!-- probe-ref: {"symbols":{},"vix":25.4,"daysBand":"high:21+","adjacentIds":["cpi-2027-01-13","csqr-lockup-expiry-2027-01-11","eia-steo-2027-01-12","fomc-blackout-start-2027-01-16","industrial-production-2027-01-15","meta-2027-01-20-print","mlk-market-closure-2027-01-18","mts-december-2026-2027-01-13","opex-2027-01-15","ppi-2027-01-14","tic-monthly-2027-01-19","treasury-10y-note-2027-01-12","treasury-20y-bond-2027-01-20","treasury-30y-bond-2027-01-13","treasury-3y-note-2027-01-11","treasury-coupon-announcement-2027-01-14","uk-cpi-2027-01-20","uk-gdp-monthly-2027-01-15","uk-labour-market-2027-01-19","uk-ppi-2027-01-20","us-china-truce-expiry-2027-01-10","vix-expiration-2027-01-20","wef-davos-annual-meeting-2027-01-18"],"adjacentStrongIds":["cpi-2027-01-13"],"screenStreak":0,"blocked":[]} -->

## At a glance

**TL;DR.** **The existence risk that dominated this chain is gone, so this is a number-only print, and
the number has a known headwind: the pump.** The stopgap signed **2026-12-12** funds most agencies to
**2027-03-19** ([cr-expiry](cr-expiry-2026-12-11.md)), so nothing can delay a release the Census
schedule dates **2027-01-15, 8:30 ET (confirmed)**. What is left is arithmetic. Regular gasoline
(EIA weekly) averages **$3.43 so far in December against $3.82 in November, −10.2%**, where the
seasonal factors expect a fall of about **−3.0%** (8 of the last 10 Decembers fell). Gasoline
stations were **9.2%** of October sales and the series is *not* price-adjusted, so the excess fall is
worth about **−0.66pp** on the headline at no demand content (estimate-labeled). In the four
Decembers where the pump fell 5% or more, the headline median was **−0.58%**, against **+0.70%** in
the other six (n=4 and n=6, revised data, a pattern and not a law). Read the **control group**.
Nothing here is a trade.

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today (D-30) | **Stand aside** | High | `symbols: []`, no December consensus exists yet (MARTS consensus publishes in the release week), no house playbook is macro-keyed. | A December street consensus publishing before **2027-01-05**, which would replace this structural read with a real surprise benchmark |
| This week | **Watch the pump, not the print** | Medium | December-to-date mean 3.43 vs November 3.82; the last two Mondays must average **≥ $3.98** (+17%) just to erase the excess fall. | EIA regular on **12-21 and 12-28** averaging ≥ **$3.98** |
| This month | **No new AAPL/AMZN consumer-adjacent overnights from 01-14 close to 01-15 open; read the control group** | Medium | CPI (01-13), PPI (01-14), this print and opex share three sessions; a gasoline-dragged headline will be reported as a consumer verdict. | A headline **≥ +0.4%** with gasoline stations negative (FT-2 kill), which would mean demand absorbed the drag |
| This quarter | **Hold no consumer-spending view past the 01-27 FOMC on one advance print** | Medium | Advance prints get revised (the next Census release, 02-17, revises December), and the FOMC blackout runs 01-16 to 01-28. | A December revision of **≥ 0.5pp** either way on **2027-02-17** |

**Call:** wait until 2027-01-15

**Signals & conditions** — the buy/sell/hold triggers:

- **Buy signal:** no — a macro print on `symbols: []` licenses no long, and a confirmed date adds no edge.
- **The existence branch is retired.** Funding runs to **2027-03-19** (signed 12-12, `NEWS:` secondary); a delay would need a new cause.
- **The pump tell, dated** — EIA Dec monthly mean vs Nov **3.820**; seasonal median **−2.99%**; so far **−10.2%**; scored through FT-1's void clause.
- **Gasoline stations negative in the advance report** is the near-mechanical call: **FT-retail-sales-2027-01-15-1**.
- **A headline of +0.3% or lower** is the lean the arithmetic gives, not a forecast: **FT-retail-sales-2027-01-15-2**.
- **Never** — a directional lean into the print; estimates widen caution, never trigger action.
- **Watch (dated)** — jobs **01-08** · CPI **01-13** · PPI **01-14** · **this print 01-15, 08:30 ET** with opex · FOMC blackout **01-16** · FOMC **01-27**.

## Initial research

### The question

What does the December advance retail print (published 2027-01-15) contain that the market will misread, and which of its inputs can already be measured, 30 days out?

### One-line verdict

No publication risk remains; the live distortion is a falling pump price that the seasonal factors only half expect, which pushes the headline down with no demand content, so read the control group and take no position.

### Method

- **Date** re-read at the Census primary, two pages (release schedule, 2027 indicator calendar), fetched direct 2026-12-16.
- **Funding** read from the sibling [cr-expiry](cr-expiry-2026-12-11.md) close-out, not re-derived.
- **Gasoline** from FRED's redistribution of EIA weekly regular (GASREGW), grouped by calendar month; **retail levels** from FRED's RSAFS and RSGASS (revised Census levels, not advance estimates).
- **Chain context** from the sibling ledgers [12-16](retail-sales-2026-12-16.md), [11-17](retail-sales-2026-11-17.md), [CPI 01-13](cpi-2027-01-13.md) and [FOMC 01-27](fomc-2027-01-27.md).
- No instrument script applies: `symbols: []`, so `earnings-cycle` and `intraday-edges` were not run.

### Leg 1 — the date is right — SUPPORTED

Census's release schedule lists the Advance Monthly Retail Trade Report for December 2026 on **January 15, 2027, 8:30 am**, with no delay or lapse note; the 2027 Economic Indicator Calendar agrees and lists January data on **February 17, 2027**. The calendar entry arrived as an `estimate` from an adjacent sweep ([proposal](../../../src/domain/market-events/proposals/retail-sales-2027-01-15.from-opex-2027-01-15.json)); this lane re-read the primary and promoted it to `confirmed`, `CENSUS:`.

### Leg 2 — the funding branch is retired — SUPPORTED, secondary-sourced

The [12-12 signing](cr-expiry-2026-12-11.md) (Senate 82-14 late 12-11, funding most agencies to **2027-03-19**) leaves no lapse before this release; the 2025 precedent (November-2025 data slipped about 28 days) cannot recur here. The signing rests on press, not a bill-level primary, so this leg is graded on the same footing the sibling ledger gave it. The next cliff, 03-19, is past the research horizon and is not proposed.

### Leg 3 — the gasoline channel is a drag, and it is measured — SUPPORTED

EIA weekly regular: 11/30 **3.505**, 12/07 **3.464**, 12/14 **3.393**. December-to-date mean **3.4285** vs November **3.820** is **−10.2%**. Across 2016 to 2025 the December-vs-November monthly-mean change was negative in **8 of 10** years, median **−2.99%** (2018 −10.64, 2022 −12.89, 2023 −5.55, 2025 −5.09), so the seasonal factors embed roughly a −3% fall. Gasoline stations were **$68,608M of $748,220M = 9.17%** of October sales. The excess fall of about 7.3 points times that weight is **−0.66pp** on the headline, mechanically (estimate-labeled). To erase it, the 12/21 and 12/28 Mondays would have to average **≥ $3.98**; if both merely returned to the November mean the month would still be −5.1%. MARTS is, in Census's own words, not adjusted for price changes.

### Leg 4 — the base rate says a pump-led December reads soft — MIXED

December headline m/m, FRED RSAFS (revised levels), 2015 to 2025: median **+0.32%**, 3 of 11 negative (2018 −1.92, 2021 −0.68, 2022 −1.23). Grouped by the pump: years with a December gasoline fall of **5% or more** (2018, 2022, 2023, 2025) show headlines **−1.92, −1.23, +0.08, +0.11**, median **−0.58%**; the other six years median **+0.70%**. MIXED because n=4 vs n=6, two of the four bad years carry other causes (2018's shutdown-and-selloff December, 2022's inflation fade), and these are revised levels, not what printed. The last December advance was **0.0% vs +0.4% expected**, control group **−0.1%**, released late (2026-02-10) after the 2025 shutdown (`NEWS:` search-relayed, sources disagree on the gasoline line).

### Leg 5 — private demand reads are firm but are not this series — SUPPORTED, weakly

The CNBC/NRF Retail Monitor (card data, core retail ex autos, gas and restaurants, published **2026-12-10**) had November **+0.29% m/m, +3.26% y/y**, October +0.26%, and NRF counted a record 219.7M Thanksgiving-to-Cyber-Monday shoppers. It is nominal, card-based and not Census-adjusted; it shows no collapse in the control-group economy, which is the part of December this doc cannot price from gasoline. The December Monitor's date is a habit, not an announced date, and is not filed.

### Leg 6 — the corridor — SUPPORTED

Strong adjacent: **CPI 01-13** (confirmed, high). Others within five days are all medium or lower: PPI 01-14, the 10Y and 30Y reopenings, **opex 01-15 (same morning)**, industrial production 01-15, UK GDP 01-15, the FOMC blackout from **01-16**, and the US-China truce expiry 01-10 (estimate, high). The December FOMC hiked 25bp to 4.00-4.25% with a +50bp 2027 median dot ([fomc ledger](fomc-2026-12-09.md)), so a print read as strong or weak lands in a tightening cycle with the Fed unable to speak for the next 13 days. That reaction function is inherited, estimate-labeled, and not re-measured here.

### Leg 7 — tracked-name sensitivity — SUPPORTED, estimate-labeled, inherited

`symbols: []`. AAPL and AMZN carry direct consumer exposure, inherited from the [12-16 ledger](retail-sales-2026-12-16.md), as an estimate-labeled ranking and not a measurement.

### What the conditions support

Nothing directional. No house playbook is macro-keyed. What travels is S2's shape on a known-date variance event: no new AAPL/AMZN consumer-adjacent exposure sized around the 08:30 print, and no overnight into 01-15 on the strength of a view about the consumer. The deployable content is a reading rule: the pump is a headline drag with no demand content, so read the control group, and score the gasoline line, not the story.

### Honest limits

D-30. **The November advance (published 2026-12-16, today) was not read**: searches returned no Census coverage of it, so this doc starts from October's revised level, and the November revision lands inside this print. **No December consensus exists** (MARTS convention). **Two of four December EIA Mondays have printed**, so the gas leg is a trajectory, not a month. **The gasoline mapping is mechanical**: station sales are price times volume, and volume can offset. **Leg 4 is n=4 vs n=6 on revised data**; advance prints differ. The dollar levels are FRED's redistribution of Census, one remove from the source. **The Dec-2025 advance detail is search-relayed** and its sources disagree.

**Discarded as undated.** The December CNBC/NRF Retail Monitor, Mastercard SpendingPulse's holiday report (the 2025 edition ran 12-23) and Adobe's season tally are habits without announced 2026 dates; no calendar entry filed. **Past the horizon:** the Census January-data advance on **2027-02-17** (high impact, D-63) is named here and not proposed, as it can never become due from this sweep. Empire State and import/export prices likely share the week but are not on the Census page or confirmed, and are low-impact; none proposed.

## Stance & kill switches

**Stance (date `confirmed`, Census primary fetched 2026-12-16).** Treat 2027-01-15 08:30 ET as a high-impact known-date variance event with **no directional macro position** and no new AAPL/AMZN consumer-adjacent exposure sized around it. The publication risk that defined the prior prints is retired. What remains is a price: gasoline stations are about 9.2% of a series not adjusted for price, December pump prices are running about 10% below November against a seasonal that expects about 3%, and that excess is worth roughly **−0.66pp** on the headline (estimate-labeled). The base case is that it prints on schedule, the headline is soft on the pump, and the control group carries the demand read.

**Kill switches:**

- **EIA regular on 12-21 and 12-28 averaging ≥ $3.98** removes the excess fall and the drag; the gas leg and FT-1's premise would be re-argued.
- **A delay of the release past 01-15** (a new shutdown cause, a Census notice) would void both forward tests; none is expected before 03-19.
- **A December street consensus published before 2027-01-05** replaces this structural read with a surprise benchmark.
- **The 2026-12-16 November advance, once read, showing a control group below −0.3%** would make this a recession read where composition arguments stop mattering.
- **Headline ≥ +0.4% with gasoline stations negative** on 2027-01-15 is the kill for FT-2: demand absorbed the drag.

Registered as **FT-retail-sales-2027-01-15-1** and **-2**.

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-12-16 | D-30 | Initial research banked (above). **Date:** Census release schedule and 2027 indicator calendar fetched direct (HTTP 200): Dec data **January 15, 2027, 8:30 am**, January data February 17 — promoted `estimate` to `confirmed`, `CENSUS:`; the opex-2027-01-15 proposal is now shadowed. **Funding:** signed 12-12 to 2027-03-19 per [cr-expiry](cr-expiry-2026-12-11.md), no lapse branch. **Gas (FRED GASREGW, direct):** 12/07 3.464, 12/14 **3.393**; Dec-to-date mean 3.4285 vs Nov 3.820 = **−10.2%** vs a **−2.99%** 10-year median; about **−0.66pp** headline drag at 9.17% weight (estimate-labeled). **Base rate:** Dec headline m/m median +0.32% (3 of 11 negative), median −0.58% in the four years with gas down 5% or more. **Tape:** VIX **25.4** (12-16 screen, FRED 12-14 24.61); `symbols: []`. **Private read:** NRF Monitor Nov +0.29% m/m (12-10). **Not read:** today's November advance. **Corridor:** `--on-date` read for 01-10 to 01-20, 23 ids, strong set `cpi-2027-01-13`; nothing new in the horizon, none proposed. **Conviction proposals / declared intents:** both `[]`. | Initial stance: stand aside; read the control group; estimate-labeled caution only | 2026-12-23 (high, 21+d band: every 7d) |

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
