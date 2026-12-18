# Japan 20-Year JGB auction (issue 198 second reopening expected, ¥700bn anticipated) — jgb-20y-auction-2026-12-17

**Kind:** rates · **Date:** 2026-12-17 (estimate, EST: mof.go.jp December calendar `2612e.htm` fetched direct 2026-12-02, HTTP 200, 23,549 bytes, row reads `Dec. 17, 2026 | 20-year`; the size is **not yet announced** — the row carries no announcement link, and MOF announces "about one week prior") · **Impact:** low
**Last assessed:** 2026-12-02
<!-- probe-ref: {"symbols":{},"vix":19.26,"daysBand":"low:15+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-tankan-2026-12-14","consumer-confidence-2026-12-22","dpc-lockup-expiry-2026-12-21","ecb-decision-2026-12-17","empire-state-mfg-2026-12-15","g20-miami-2026-12-14","housing-starts-2026-12-17","import-export-prices-2026-12-17","industrial-production-2026-12-16","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","mtis-2026-12-16","nahb-hmi-2026-12-16","opex-2026-12-18","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","pjm-capacity-auction-2026-12","ppi-2026-12-15","puct-batch-zero-report-open-meeting-2026-12-17","retail-sales-2026-12-16","richmond-fed-business-surveys-2026-12-22","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","tic-monthly-2026-12-15","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-cpi-2026-12-16","uk-labour-market-2026-12-15","uk-ppi-2026-12-16","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18","vix-expiration-2026-12-16"],"adjacentStrongIds":["opex-2026-12-18","retail-sales-2026-12-16"],"screenStreak":0,"blocked":[]} -->

## At a glance

**TL;DR.** Japan sells the last 20-year bond of 2026 on **2026-12-17** (date and size both
**estimate**): expected to be the **second reopening** of issue 198, maturing 2046-09-20, at ¥700bn,
terms due about 12-10. **Nothing here is ours to trade** — no tracked symbol carries yen-rates
exposure and no file in `src/playbooks` mentions JGBs or the yen. Measured instead: **the size is as
safe as these things get** (unchanged between first and second reopening in 45 of 45 issues since
2015). **The sibling ledger's weak-print line is stale** — a tail at or above 2.0bp was the p90 of
the full history, but it fired on 15 of 47 auctions since 2023 (32%), so the **2.6bp tail on 11-18
was an ordinary draw, not buyer fatigue**; tail persistence is dead since 2023 (AR(1) −0.06,
t = −0.41). **There is no December or second-reopening edge** (tail +0.06bp, t = +0.30; cover −0.11x,
t = −1.09). The curve has rallied since 11-18: MOF's 20-year par yield read **3.625%** on 12-01
against 3.787% on 11-17.

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today (12-02, D-15) | **Stand aside** — nothing on this calendar is exposed to it | High | `symbols: []`, no playbook is rates- or yen-keyed, and the size is not announced | A tracked name (NVDA/AVGO/MRVL/CRWV) moving **>2%** on any session **2026-12-02 → 2026-12-17** that the tape attributes to a JGB or yen headline |
| This week | **Stand aside; the one dated thing is MOF's terms notice** (~12-10) | High | The size held in 45 of 45 comparable issues and the 30-year notice of 12-01 shows the same lockstep | MOF's notice, by **2026-12-11**, naming anything but a reopening of issue 198, about ¥700bn, maturing 2046-09-20 (**FT-jgb-20y-auction-2026-12-17-1**) |
| This month | **Score 12-17 against a one-in-three weak-print line, not a one-in-ten one** | Medium | 16 of 47 auctions since 2023 crossed cover <3.0x or tail ≥2.0bp (34%); 11-18's 2.6bp predicts nothing (AR(1) −0.06) | A 12-17 cover **<3.0x** or tail **≥2.0bp** — one draw, but a second in a row would reopen the persistence call (**FT-jgb-20y-auction-2026-12-17-2**, 2026-12-18) |
| This quarter | **No rates- or yen-keyed position; the decision that matters sits one day later, in the BoJ ledger** | Medium | The auction lands inside the BoE, ECB and Treasury-announcement day and the day before the BoJ decision | A house playbook gaining a JGB- or yen-keyed leg before **2026-12-31** (none mentions either in `src/playbooks` on 2026-12-02) |

**Call:** wait until 2026-12-17

**Signals & conditions** — the buy/sell/hold triggers:

- **Buy signal:** no — `symbols: []`; nothing here licenses a position, and the date and size are estimates.
- **Never** — no entry, exit or hedge is keyed to this auction or to the 2026-12-17 session.
- **Terms** — expect MOF's notice ~**12-10**: reopening of the October issue, ¥700bn, matures 2046-09-20.
- **Weak print** — cover below **3.0x** *or* tail at or above **2.0bp**; base rate **34%** since 2023, not ~10%.
- **Strong print** — cover at or above **4.2x** with a tail under **0.6bp** (sibling's line, unchanged).
- **Do not carry 11-18 forward** — tail AR(1) since 2023 is **−0.06** (t −0.41); only the 2015+ sample shows +0.17.
- **Do not credit December or the second reopening** — tail +0.09bp (t +0.20, n = 11) and +0.06bp (t +0.30, n = 47).
- **Recent prints (cover · tail)** — 3.98 · 1.5 (08-20) · 4.01 · 1.3 (09-15) · 5.84 · 0.6 (10-20) · 3.64 · 2.6 (11-18).
- **Curve (MOF par, 12-01)** — 10Y **2.724%** · 20Y **3.625%** · 25Y **3.935%** · 30Y **3.937%** · 40Y **4.035%**.
- **Watch (dated)** — 10Y JGB **Dec 3** (¥2,600bn) · 30Y JGB **Dec 8** (proposed here) · **FOMC Dec 9** · terms
  **~Dec 10** · **BoJ Tankan Dec 14** · **this auction Dec 17** · BoE and ECB **Dec 17** · **BoJ Dec 18** (est).

## Initial research

### The question, plainly

Is there anything to learn, or to trade, in the last 20-year JGB sale of 2026? It arrived as a
proposal from the [`jgb-20y-auction-2026-11-18`](jgb-20y-auction-2026-11-18.md) pulse with one stated
reason: it is the 20-year's second reopening, one day before the BoJ decision, and it now sits inside
the 30-day horizon. The sibling ledger closed out on 2026-11-19 with all five forward tests passed,
a weak-by-the-tail print (2.6bp) and no transmission to the US 20-year.

**Verdict: stand aside, as the family has every time.** The research earns its keep by correcting one
number the siblings still carry (the weak-print base rate) and by pinning the size so the terms notice
can be scored mechanically.

### Method and sources

- **MOF calendar** `calendar/2612e.htm` (HTTP 200, 23,549 B, fetched direct 2026-12-02): the 12-17
  20-year row has no announcement link; the 12-03 10-year and 12-08 30-year rows do. The page's own
  note: "Each issue amount will be announced about one week prior to each auction date."
- **MOF notices** `announcement/auct20261126e.htm` (10-year, 12-03, about ¥2,600bn) and
  `auct20261201e.htm` (30-year, 12-08, about ¥600bn, "a reopening issue of the October 2026 issue"),
  both HTTP 200, direct, 2026-12-02.
- **MOF Auction Results workbook** (`past_auction_results/Auction_Results_for_JGBs.xls`, 494,592 B,
  parsed 2026-12-02 with `xlrd`): 345 twenty-year auctions to **2026-10-20**. The 11-18 row is not yet
  in it, so it is added by hand from MOF's result page `calendar/eresul/eresul20261118.htm` (HTTP 200,
  18,553 B, read direct 2026-12-02): bids ¥1,914.0bn, accepted ¥525.8bn, yield at the lowest accepted
  price 3.782%, at the average price 3.756%. Cover = bids ÷ accepted; tail = lowest-accepted minus
  average yield; position = rank of the auction inside its issue number.
- **MOF par yields** `reference/interest_rate/jgbcme.csv` (current month, HTTP 200, direct 2026-12-02):
  the 12-01 row. The 11-17 comparator is the sibling ledger's own read of the same file.
- **Secondary, labelled so:** VIX 19.26 and USD/JPY 160.81 from Yahoo's chart endpoint, last session
  at 2026-12-01 21:15 UTC (USD/JPY's prior four closes ran 159.21 → 159.61). The VIX read is down from
  26.4 on the BoJ ledger's 11-25 screen.
- **Not established:** current BoJ December pricing. Two web searches returned only 2025 coverage, so
  nothing below leans on a hike probability; the BoJ ledger owns that call.

### Leg 1 — date and size: SUPPORTED, both stay `estimate`

The date is MOF's own. The size is the base case: the 20-year has been ¥700bn since 2026-04-14, and
the 11-18 sale issued ¥699.6bn. This lane cannot self-confirm (no confirmed-prefix slot for a foreign
debt office), so both stay `estimate`; that widens caution and licenses nothing.

### Leg 2 — second reopening of issue 198: SUPPORTED, registered as FT-1

MOF's three-auction cycle (new issue, then two reopenings) puts 12-17 as issue 198's second reopening.
Across 45 issues since 2015 the offering size never changed between the second and third auction, and
across 33 issues since 2018 with three auctions none changed inside the issue. The 30-year's 12-01
notice shows the lockstep with the 20-year holding: its 12-08 sale is the second reopening of the
October issue, so a 160th consecutive month-matched pair is on track (the 159th was 11-10 / 11-18).

### Leg 3 — the weak-print line: MIXED, the line moves, the stance does not

The sibling ledger defined weak as cover under 3.0x or a tail at or above 2.0bp, the p90 of 343
auctions. In the current regime that line is crossed far more often:

| Window | Auctions | Tail ≥2.0bp | Cover <3.0x | Either |
|---|---|---|---|---|
| 2015 → 2026-11-18 | 143 | 17 (12%) | 17 (12%) | 26 (18%) |
| 2023 → 2026-11-18 | 47 | 15 (32%) | 8 (17%) | 16 (34%) |
| 2025-04 → 2026-11-18 | 20 | 7 (35%) | 3 (15%) | 7 (35%) |

Persistence of the tail
itself: AR(1) **+0.17 (t = +1.99)** on 2015+, **−0.06 (t = −0.41)** on the 46 pairs since 2023; the 16
tails of 2.0bp or more since 2015 were followed by another in 3 cases (19%) against 12% unconditional.
So 11-18's 2.6bp is a weak print by the letter and tells us almost nothing about 12-17. The sibling
ledger's cover-persistence finding (+0.03 from 2023) points the same way.

### Leg 4 — a December or second-reopening edge: REFUTED

Every December 20-year sale since 2018 has been a second reopening, so the two ideas are nearly one.
Second reopening against the rest, 2015+ (n = 47 vs 96): tail **+0.06bp (t = +0.30)**, cover **−0.11x
(t = −1.09)**; from 2023 the tail difference is 0.00. December against other months, 2015+ (n = 11):
tail **+0.09bp (t = +0.20)**, cover **−0.15x (t = −0.82)**. One tail in that set is large (2023-12-14,
5.3bp, cover 2.58x) and it is one draw; the December median tail is 0.4bp. Welch t, unadjusted for
clustering by issue, so these overstate precision.

### Leg 5 — no price channel: SUPPORTED by the sibling, not re-run

Reused, not re-derived: the sibling's 279-auction match found no JGB-tail transmission to the US
20-year, and on 11-18 itself a 2.6bp tail was followed by a **6bp rally** in the US 20-year (sibling
close-out, 2026-11-19). No tracked symbol carries yen-rates exposure.

### Leg 6 — context only

MOF par yields on 12-01 against the sibling's 11-17 read: 20-year **3.625% vs 3.787%** (−16bp), and the
20s25s gap is **+31bp** (3.935 − 3.625) against +30.1bp on 11-17. Short end: 1-year 1.678%, 2-year
1.810%. USD/JPY at 160.81 is the highest of five closes. None of this is keyed to a play; it is the
tape the 12-17 print will be read against, and a 16bp rally into the auction is the setting for a
cover that is not stretched.

### Honest limits

The workbook stops at 2026-10-20 and 11-18 is hand-added from the result page, so every
"since 2023" count carries one manually entered row. Position is inferred from issue-number order, not
read from a field. The Welch t-statistics ignore clustering by issue and so overstate precision.
Nothing about BoJ December pricing was established this session. The `2612e.htm` calendar "may be
changed or added", so the date is an estimate until a result page exists.

## Stance & kill switches

**Stance (2026-12-02, D-15; date and size both `estimate`).** **Stand aside.** No entry, exit or hedge
is keyed to the 2026-12-17 auction or session. Three reading rules attach to the day:

- **Read 11-18 as one draw.** Tail persistence since 2023 is −0.06 (t −0.41).
- **Use the recalibrated line** — about **1 in 3** modern auctions is weak by the sibling's letter.
- **Do not trade the pairing.** The auction sits inside the BoE, ECB and Treasury-announcement day and
  one day before the BoJ decision; the BoJ ledger owns that question.

**Kill switches.**

1. **The no-price-channel premise breaks** — a tracked name moves **>2%** on a session between
   **2026-12-02** and **2026-12-17** that the tape attributes to a JGB or yen headline. This document
   is rebuilt, not patched.
2. **The issuance rhythm breaks** — MOF's ~12-10 notice names other than a reopening of issue 198,
   about ¥700bn, maturing 2046-09-20 (**FT-jgb-20y-auction-2026-12-17-1**).
3. **The persistence call is wrong** — the 12-17 tail is **≥2.0bp**, the second in a row after
   11-18's 2.6bp; that would reopen the persistence call (**FT-jgb-20y-auction-2026-12-17-2**,
   score by 2026-12-18). One miss alone is a draw at a 1-in-3 base rate.

**Answered inputs.** `node scripts/conviction-proposals.mjs --event=jgb-20y-auction-2026-12-17`
printed `[]` (nothing to register or decline); `node scripts/intents.mjs --event=...` printed `[]`
(no declared intent names this event).

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-12-02 | D-15 | Initial research banked (above); canonical `src/domain/market-events/jgb-20y-auction-2026-12-17.json` written from the 11-18 pulse's proposal, now shadowed. *Terms:* MOF `2612e.htm` direct — no 20-year announcement link yet (due ~12-10, est); 12-01 notice puts 12-08 30-year at ¥600bn, reopening of the October issue. *Print history:* 11-18 re-read on MOF's result page, cover **3.640x**, tail **2.6bp**; weak-print base rate **34%** since 2023 (**FT-1**, **FT-2** registered). *Adjacency:* VIX **19.26** (Yahoo, 12-01) vs 26.4 on the 11-25 screen; USD/JPY **160.81**; MOF 20Y par **3.625%** (3.787 on 11-17). Peer prints, CPI/FOMC surprises and geopolitics: none that touches a tracked name; BoJ December pricing not established (searches returned 2025 coverage only). *Proposed in this PR:* `jgb-30y-auction-2026-12-08` (the DiD control leg, MOF notice 12-01). *Named, not filed:* 10Y 12-03, 5Y 12-10, LE 5-11y 12-15, LE 11-39y 12-22, 2Y 12-24 — same-family, no pair role. Intents and conviction proposals: none. | Initial stance: stand aside | 2026-12-17 |
| 2026-12-09 | D-8 | Pulse. *Terms:* MOF `2612e.htm` direct (HTTP 200, 24,504 B) — the 12-17 20-year row still has no announcement link (due ~12-10, est); **FT-1** stays open to 12-11. *Sibling print:* 30Y 12-08 (MOF `eresul20261208.htm`) cover **4.43x** (2,051.3/462.8), tail **1.3bp** — a clean 30Y print, no read-through to the 20Y. *Curve (MOF par, 12-07):* 20Y **3.701%** (3.625 on 12-01), 20s30s **+31.8bp**, 10Y 2.771%. *Vol:* VIX **21.83** (12-08 close, the scan's reading; 23.26 on 12-07 per Cboe) vs 19.26 at 12-02, +2.6, under the 3-pt line. Yahoo returned 429 for USD/JPY; not re-read (160.33 per the 30Y ledger). *Macro/geo:* FOMC 12-09 and CPI 12-10 not yet printed; BoJ December pricing still not established (search returned 2025 coverage only). Peer prints, geopolitics: none touching a tracked name. *Beyond horizon:* none. Proposed: none. Intents and conviction proposals: `[]`. | — (stance holds: stand aside) | 2026-12-17 |
| 2026-12-16 | D-1 | Pulse. *Terms (primary):* MOF notice `auct20261210e.htm`, direct HTTP 200 — auction 12-17, issue 12-18, maturity **2046-09-20**, **about ¥700bn**, "a reopening issue of the October 2026 issue"; the `2612e.htm` 12-17 row now links it. **FT-1 scores pass** (Outcome cell filled); date and size stay `estimate` (no confirmed-prefix slot for a foreign debt office). *Sibling prints (MOF result pages, direct):* 10Y 12-03 cover **3.30x** (6,606.0/1,999.8), tail **1.8bp**; 5Y 12-10 cover **3.41x** (6,464.8/1,896.3), tail **1.4bp**. *Curve (MOF par, 12-15):* 20Y **3.535%** vs 3.701 on 12-07 (**−16.6bp**), 20s30s **+34.4bp**, 10Y 2.621%. *Vol:* VIX **25.40** (12-15 close, Yahoo) vs 21.83 at the last row, **+3.6**, over the 3-pt line (26.23 on 12-10, the CPI-day equity rout per the CPI ledger). USD/JPY **161.81** (12-16). *Macro/geo:* Tankan 12-14 large-mfg DI **+27** vs +21 forecast (Tankan ledger); BoJ December pricing still not established. No tracked name moved on a JGB or yen headline, so kill 1 has not fired. FT-2 stays open to 12-18 on the unchanged 3.0x / 2.0bp line. Beyond horizon: none. Proposed: none. Intents and conviction proposals: `[]`. | — (stance holds: stand aside) | 2026-12-18 (close-out) |
| 2026-12-18 | D+1 | **Close-out** (see `## Outcome`). MOF result page `eresul20261217.htm`, direct HTTP 200: cover **3.731x** (1,984.0/531.7), tail **1.9bp** (3.525 − 3.506), total issued ¥699.4bn. **FT-2 scores pass** by 0.1bp on the tail leg. Strong-print line missed on both legs. *Adjacency:* MOF 20Y par **3.593%** (3.514 on 12-16, +7.9bp); US 20Y **5.41%** (5.33, +8bp), US 2Y +10bp the same day; VIX **20.38** (12-17 close, Yahoo) vs 25.40 at the last row, −5.0; USD/JPY **162.14** (12-17), 161.58 (12-18 intraday). BoJ decision 12-18 not read. Beyond horizon: none. Proposed: none. Intents and conviction proposals: `[]`. | — (closed out; stance held: stand aside) | — (closed) |

**Rules.** Rows append only — editing a past row is falsification. Keep a row terse (the lint
notes any row past ~1,200 chars): it is a note to the next session, not an essay, and a stance
*change* earns its sentence in the Stance section with the row as its receipt. The adjacency sweep (peer
prints · macro surprises · VIX regime · geopolitical · event tape; see EVENT-RESEARCH.md) runs in
every row; a dated adjacent event found inside the research horizon gets proposed as a new
`src/domain/market-events/proposals/<id>.from-jgb-20y-auction-2026-12-17.json` (`status: "estimate"`) in the
same PR — your own file, never another event's canonical one (#1717). One past the horizon is named
in the row instead (#2946). Close-out fills `## Outcome` below from re-run instrument data (cache
busted first), never from memory — after which this doc goes quiet.

**Last assessed:** 2026-12-09
<!-- probe-ref: {"symbols":{},"vix":21.83,"daysBand":"low:0+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-tankan-2026-12-14","consumer-confidence-2026-12-22","dpc-lockup-expiry-2026-12-21","ecb-decision-2026-12-17","empire-state-mfg-2026-12-15","g20-miami-2026-12-14","housing-starts-2026-12-17","import-export-prices-2026-12-17","industrial-production-2026-12-16","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","lennar-q4-fy2026-2026-12-16","mtis-2026-12-16","mu-2026-12-16-print","nahb-hmi-2026-12-16","opex-2026-12-18","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","pjm-capacity-auction-2026-12","ppi-2026-12-15","puct-batch-zero-report-open-meeting-2026-12-17","retail-sales-2026-12-16","richmond-fed-business-surveys-2026-12-22","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","tic-monthly-2026-12-15","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-cpi-2026-12-16","uk-labour-market-2026-12-15","uk-ppi-2026-12-16","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18","vix-expiration-2026-12-16"],"adjacentStrongIds":["opex-2026-12-18","retail-sales-2026-12-16"],"screenStreak":0,"blocked":[{"url":"https://query1.finance.yahoo.com/v8/finance/chart/JPY%3DX","status":429,"at":"2026-12-09"}]} -->

**Last assessed:** 2026-12-16
<!-- probe-ref: {"symbols":{},"vix":25.4,"daysBand":"low:0+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-tankan-2026-12-14","consumer-confidence-2026-12-22","dpc-lockup-expiry-2026-12-21","ecb-decision-2026-12-17","empire-state-mfg-2026-12-15","g20-miami-2026-12-14","housing-starts-2026-12-17","import-export-prices-2026-12-17","industrial-production-2026-12-16","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","lennar-q4-fy2026-2026-12-16","mtis-2026-12-16","mu-2026-12-16-print","nahb-hmi-2026-12-16","opex-2026-12-18","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","pjm-capacity-auction-2026-12","ppi-2026-12-15","puct-batch-zero-report-open-meeting-2026-12-17","retail-sales-2026-12-16","richmond-fed-business-surveys-2026-12-22","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","tic-monthly-2026-12-15","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-cpi-2026-12-16","uk-labour-market-2026-12-15","uk-ppi-2026-12-16","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18","umich-sentiment-final-2026-12-18","vix-expiration-2026-12-16"],"adjacentStrongIds":["opex-2026-12-18","retail-sales-2026-12-16"],"screenStreak":0,"blocked":[]} -->

## Outcome

**Close-out (2026-12-18, D+1, inside `closeOutWithinDays`).** Rates mode runs no `earnings-cycle` /
`intraday-edges` instrument (`symbols: []` by design), so "re-run instrument data" means every number
below was re-fetched from a primary this session, after the mandated cache bust (`rm -rf
node_modules/.cache/earnings-cycle node_modules/.cache/intraday-edges`): MOF's result page, MOF's
Auction Results workbook (494,592 B, re-downloaded and re-parsed; it ends 2026-10-20, so the 11-18 row
is the sibling's hand-added one and 12-17 is added from its result page), MOF's December par-yield CSV
and Treasury's daily par curve. VIX, USD/JPY and the four tracked names come from Yahoo's chart
endpoint and are secondary. No fetch of a cited source failed (`probe-ref.blocked` is empty). Date and
size stay `estimate` on this lane's no-self-confirm limit.

**The verdict: stand-aside was right and cost nothing; FT-2 passes, by 0.1bp.** The auction cleared
on the right side of the weak-print line on both legs: cover **3.73x** against 3.0x, tail **1.9bp**
against 2.0bp. The tail was one tick from the line, so this is a pass by the letter and not a
comfortable one. The persistence call is not reopened: the 12-17 tail is not a second consecutive
tail at or above 2.0bp.

### What Japan sold, MOF's own result page

`policy/jgbs/auction/calendar/eresul/eresul20261217.htm`, fetched direct 2026-12-18 (HTTP 200, 18,861
bytes; the `...e.htm` spelling used in FT-2's text is a 404, the page has no trailing `e`):

| Field | Value |
|---|---|
| Security · issue · coupon · maturity | 20-Year · **198** · **3.8%** · **9/20/2046** |
| Auction / issue date | **12/17/2026** / **12/18/2026** |
| Competitive bids · accepted | **¥1,984.0bn** · **¥531.7bn** |
| **Bid-to-cover** | **3.731x** (1,984.0 / 531.7), 72nd percentile of 347 prior prints (11-18 included) |
| Lowest accepted price · **yield** | 103.20 · **3.525%** |
| Weighted average price · **yield** | 103.42 · **3.506%** |
| **Tail** | **1.9bp** (3.525 − 3.506; my arithmetic, MOF prints the two yields) |
| Allotment at the low | **98.5915%** (64.9193% on 11-18) |
| Non-price-competitive Ⅰ | **¥167.7bn** (Ⅱ: none) |
| **Total issued** | **¥699.4bn**, the announced "about ¥700bn" |

**Weak-print and strong-print tests, stated exactly.** Weak was cover under 3.0x *or* tail at or above
2.0bp: neither leg fired (3.73x; 1.9bp). Strong was cover at or above 4.2x with a tail under 0.6bp:
both legs missed. The tail is **40 of 347** prior prints or worse (88th percentile), against a median of
0.6bp; the median cover is 3.32x. So this was a middling, slightly-above-median bid with a tail well
inside the regime's norm. The 98.6% allotment at the low is descriptive only: nearly every bid at the
lowest accepted price was filled, and no prediction here rests on it. Siblings: 10Y 12-03 1.8bp, 5Y
12-10 1.4bp, 30Y 12-08 1.3bp, so a 20Y tail of 1.9bp is in line with the month's tails across the curve.

### Scores

| Row | Verdict | Receipt |
|---|---|---|
| FT-jgb-20y-auction-2026-12-17-1 | **pass** (scored 2026-12-16) | MOF's own notice `auct20261210e.htm`; the result page now agrees: issue 198, 9/20/2046, ¥699.4bn issued |
| FT-jgb-20y-auction-2026-12-17-2 | **pass** (scored 2026-12-18) | cover 3.731x ≥ 3.0x **and** tail 1.9bp < 2.0bp, MOF `eresul20261217.htm`. Nothing for the kill list. |

Base-rate honesty: the registered read was a calibration check at roughly 2 in 3, not an edge, and one
passing draw does not move it. Since 2023 the weak-print line is now crossed on 16 of 48 auctions (33%).

### Did anything transmit, and did a kill switch fire?

- **Kill 1 (no price channel): not shown to fire, but not cleanly cleared.** The tracked names moved
  more than 2% on many sessions between 12-02 and 12-17 (NVDA −7.8% on 12-04, −5.5% on 12-10, +11.8% on
  12-17; AVGO −7.8% on 12-04 and +7.9% on 12-17; MRVL +11.0% and CRWV +9.4% on 12-17; Yahoo daily bars).
  I found no JGB or yen headline attached to any of them in the repo's own ledgers or the notes I read,
  and I did not establish what drove 12-17. That is absence of attribution, not attribution to
  something else, so the kill stands un-fired on the evidence in hand and no further.
- **Rates, coincident not causal.** MOF's 20Y par yield rose to **3.593%** on 12-17 from 3.514% (+7.9bp)
  and the US 20Y rose to **5.41%** from 5.33% (+8bp), with the US 2Y up 10bp (4.71 → 4.81) the same day.
  A 10bp front-end move is not something a 20-year JGB sale explains, so I read it as one global move and
  re-ran no transmission test (the sibling's 279-auction match is the standing read). A single day cannot
  separate the two.
- **Kill 2 and kill 3: did not fire.** MOF's notice matched on terms (FT-1) and the tail stayed under 2.0bp.

### Honest limits

The workbook stops at 2026-10-20, so the 11-18 and 12-17 rows are entered by hand from result pages and
every percentile above carries two manual rows. MOF's par yields and an auction's accepted yields are
different measures, so the +7.9bp par move on 12-17 is not the auction's own yield change. Yahoo's VIX,
FX and equity bars are secondary, and the 12-18 USD/JPY bar was intraday. I did not read the BoJ
decision of 12-18 (its ledger owns it). Cover is bids over accepted, the convention the sibling used.

**What a person still had to do (loop census).** Nothing in the scoring. The one manual stage was
adding the post-workbook auction rows by hand; the workbook lags a month, so the percentile is
re-derivable only after MOF refreshes it.

**Last assessed:** 2026-12-18
<!-- probe-ref: {"symbols":{},"vix":20.38,"daysBand":"low:0+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-tankan-2026-12-14","consumer-confidence-2026-12-22","dpc-lockup-expiry-2026-12-21","ecb-decision-2026-12-17","empire-state-mfg-2026-12-15","g20-miami-2026-12-14","housing-starts-2026-12-17","import-export-prices-2026-12-17","industrial-production-2026-12-16","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","lennar-q4-fy2026-2026-12-16","mtis-2026-12-16","mu-2026-12-16-print","nahb-hmi-2026-12-16","opex-2026-12-18","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","pjm-capacity-auction-2026-12","ppi-2026-12-15","puct-batch-zero-report-open-meeting-2026-12-17","retail-sales-2026-12-16","richmond-fed-business-surveys-2026-12-22","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","tic-monthly-2026-12-15","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-cpi-2026-12-16","uk-labour-market-2026-12-15","uk-ppi-2026-12-16","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18","umich-sentiment-final-2026-12-18","vix-expiration-2026-12-16"],"adjacentStrongIds":["opex-2026-12-18","retail-sales-2026-12-16"],"screenStreak":0,"blocked":[]} -->
