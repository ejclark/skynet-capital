# NBIS earnings print — nbis-2027-02-11-print

**Kind:** earnings · **Date:** 2027-02-11 (estimate, EST: auto cadence — 13 weeks after the 2026-11-12 print; no Nebius date notice yet) · **Impact:** critical
**Last assessed:** 2026-12-13
<!-- probe-ref: {"symbols":{"NBIS":84.29},"vix":23.25,"daysBand":"critical:21+","adjacentIds":["cpi-2027-02-11","eia-steo-2027-02-09","survey-of-professional-forecasters-q1-2027-02-12","uk-gdp-quarterly-first-2027-02-12","uk-labour-market-2027-02-16","washingtons-birthday-market-closure-2027-02-15"],"adjacentStrongIds":[],"screenStreak":0,"blocked":[{"url":"https://cdn.cboe.com/api/global/delayed_quotes/options/NBIS.json","status":"403","at":"2026-12-13"},{"url":"https://cdn-api.cboe.com/api/global/delayed_quotes/options/NBIS.json","status":"403","at":"2026-12-13"},{"url":"https://query2.finance.yahoo.com/v7/finance/options/NBIS","status":"401","at":"2026-12-13"},{"url":"https://www.bls.gov/schedule/2027/02_sched.htm","status":"403","at":"2026-12-13"},{"url":"https://www.bls.gov/schedule/news_release/cpi.htm","status":"403","at":"2026-12-13"}]} -->

## At a glance

**TL;DR.** *(D-60 initial research, written Sunday 2026-12-13; price and VIX are the Friday 12-11 closes.)* **Stand aside: no paper NBIS position is
licensed through this print, and nothing about it needs a decision for weeks.** The date is an **estimate** (13 weeks after the last print; Nebius's
notice usually lands ~13 days before, so ~2027-01-29). NBIS closed **$84.29**, **−71%** from its $286.69 closing high and **−67%** from the
$259.20 close on the Q2 print, and **−35%** since the Q3 print (QQQ −7%). Its 20-day daily σ is **9.4%** (149% annualized), higher than six of
the eight pre-print reads on record, so the print has to beat an already-wild tape. **New and dated: US January CPI is scheduled for the same
morning, 2027-02-11 at 08:30 ET (estimate; read second-hand, BLS blocked)**, so a print-day move cannot be pinned on Nebius alone.
The one number to watch is **Q4 revenue of about $1.04B**, the figure that keeps the FY2026 guide's $3.0B floor.

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today | Stand aside | high | 60 days out, no confirmed date, no edge; the dip-bounce pair already trades NBIS at size zero | A Nebius 6-K or notice dating the print other than 2027-02-11 (re-date; stance holds), read at each pulse |
| This week (to 12-25) | Stand aside | medium | 148% annualized realized vol after +24% in three sessions (12-16..12-18, a market-wide chip rally); CoreWeave (60-day corr 0.90) still drives the tape and no Nebius catalyst is dated | NBIS closing 2026-12-24 below $85 (the whole bounce given back: the 12-18 rally was not a floor) or a Nebius 6-K/financing item. *(The prior 12-18 trigger, above $100 on VIX under 20, fired on 12-18: $106.17, VIX 17.39.)* |
| This month (to 2027-01-13) | Stand aside | medium | Nothing dated to trade: the date notice (~01-29) and the big-cap capex prints (META 01-20, MSFT/GOOG 01-27, AMZN 01-28, all estimates) come after | A new Nebius financing or capacity 6-K before 2027-01-13 (an unscheduled catalyst; stance re-read) |
| This quarter (the print, est. 02-11) | Flat through the 2027-02-10 close | medium | S2: print gaps are fat-tailed; 8 prints, mean \|D\| 12.6%, \|D-1→D+1\| 18.1%; CPI the same morning | ≥3 further prints showing a repriced gap regime *and* options over-pricing realized (earliest 2027-08; the Q4 print is one) |

**Call:** wait until 2027-02-11

**Signals & conditions** — the buy/sell/hold triggers:

- **Buy signal:** no — S1 pre-print positioning is kill-listed beyond NVDA, and NBIS's own eight run-ups have no edge (+15.4% in the last session preceded −25.1% over two).
- Flat through the 2027-02-10 close (S2, event **estimate**; widens caution, never licenses an entry); re-read the stance the day Nebius's date notice lands.
- If CPI really prints the same morning (**estimate**), a fade or chase of the open is unreadable twice over (E1 plus a macro print at 08:30).
- After the print, read Q4 revenue against **≈$1.04B**, the 2027 outlook ($12–13B revenue, $40–45B capex), and financing, not the dropped ARR figure.

## Initial research

### The question

Nebius reports Q4/FY2026 results on an estimated **2027-02-11** (critical impact). Should a paper book hold NBIS into it, and does anything
in the last month change the 2026-11-12 ledger's answer? One-line verdict: **no position through the print**; the new information is the
size of the drawdown, the vol regime, and a CPI collision, none of which is an edge.

### Method

1. **Date.** Calendar entry from `confirm-print-dates` (2026-12-07): 13 weeks after 11-12, window 02-04 to 02-25, `estimate`. Read the Nebius
   newsroom (`nebius.com/newsroom`, HTTP 200, 2026-12-13): no results-date notice yet. The last two notices came **13 days** ahead (Q4'25: 2026-01-30
   for 2026-02-12; Q3'26: 2026-10-30 for 11-12), so the notice is expected near 2027-01-29. The prior Q4 prints were Thursday 2025-02-20 and Thursday
   2026-02-12. Not enough to confirm: it stays an estimate.
2. **Filings.** SEC EDGAR submissions API (CIK 1513845, 2026-12-13): nothing since the two 6-Ks of 2026-11-12, only Forms 4, 144 and 13G. No
   financing, capacity or guidance filing since the Q3 print.
3. **Tape.** Yahoo daily bars (adjusted closes) for NBIS, QQQ, CRWV, NVDA, ^VIX, re-fetched 2026-12-13; an eight-print table rebuilt by a throwaway script,
   because the house instruments cannot run on a 6-K filer (named in the 2026-11-12 ledger: `earnings-cycle.mjs` reads 8-K Item 2.02s, `intraday-edges.mjs`
   gets Yahoo 422). Not re-run here; no S1/S3 verdict is claimed.
4. **Options: not read.** Cboe delayed quotes returned **403** on both hosts and Yahoo's chain **401** (crumb); all three are in `probe-ref.blocked`.
   There is **no implied-move reading** in this ledger and none is inferred.
5. **Guidance.** Re-read the Q3 CEO letter (6-K exhibit 99.2, accession 0001104659-26-126008, SEC EDGAR, 2026-12-13) for what the next print must clear.

### The eight prints, from the tape

| Print | D-1 → D | D-1 → D+1 | \|D\| in σ (20-day daily σ to D-1) | D+1 → D+6 |
|---|---|---|---|---|
| Q4'24 · 2025-02-20 | +3.2% | −11.1% | 0.30σ (σ 10.6%) | −18.4% |
| Q1'25 · 2025-05-20 | +4.2% | +3.6% | 0.79σ (5.3%) | −2.3% |
| Q2'25 · 2025-08-07 | +18.6% | +24.9% | 3.88σ (4.8%) | +4.1% |
| Q3'25 · 2025-11-11 | −7.0% | −14.2% | 1.23σ (5.7%) | +0.8% |
| Q4'25 · 2026-02-12 | +1.3% | +10.6% | 0.19σ (6.7%) | +2.7% |
| Q1'26 · 2026-05-13 | +15.7% | +23.5% | 2.63σ (6.0%) | −0.6% |
| Q2'26 · 2026-08-12 | +34.1% | +32.0% | 3.19σ (10.7%) | −13.7% |
| **Q3'26 · 2026-11-12** | **−16.8%** | **−25.1%** | **2.01σ (8.4%)** | **−29.8%** |

- **Size, not direction, again.** The 11-12 print is the second-largest two-session move of the eight and the first to fall on both days since Q3'25. The record is
  mean |D| **12.6%**, |D-1→D+1| **18.1%**, and |D| of at least 2σ in **4 of 8** (the latest only just, at 2.01σ). Q4 prints specifically: +3.2% and +1.3% on the day.
- **The big gap is not always a surprise in σ terms.** With σ now **9.4%**, a typical day moves about 7.5% and a 2σ day about 19%. The 12.6% mean print-day move
  is only ~1.3σ, so the print is not obviously larger than an ordinary day in this regime. That is a derived reading, n=8, not a finding.
- **The after-print week got worse.** D+1→D+6 on the last print was **−29.8%** (115.88 → 81.31), the worst of eight (prior worst −18.4%); five of eight are negative,
  mean about −7% (was −3.9% over seven). One observation under no control; no drift trade is claimed.
- **Run-up does not predict it** (now eight observations): the last print followed a single-day +15.4% rebound and fell −25.1% over two.

### Where it stands now

- **NBIS $84.29** (12-11 close; post-print low close **$81.31** on 11-20, the day the whole group fell: QQQ −5.7%, NVDA −14.0%, CRWV −12.0%, VIX 35.9). Since the print
  close ($128.64): **−34.5%**, QQQ −6.9%. Last ten closes: 95.33 · 103.64 · 102.32 · 114.85 · 101.65 · 93.71 · 92.54 · 100.11 · 90.23 · 84.29.
- **Vol regime:** 20-day daily σ **9.41%** (149% annualized), 60-day **7.90%**; VIX **23.25** (17.49 on the eve of the last print). Within the 8-print table only Q4'24 and Q2'26
  entered with a σ near 10%.
- **CoreWeave** is the tape: 60-day correlation **0.90**, same daily sign on **51 of 61** days (0.85 / 48 of 60 in November). CRWV $40.75; its Q4 print is an
  estimate for 2027-02-25, **after** this one, so the sympathy read does not precede NBIS this time (it did on 11-10).
- **No Nebius-specific news since the print** beyond partnership items on its newsroom (Cloudflare 12-08, a partner programme 12-01, an investor-conferences notice 11-30).
  The causes of the 11-20 and 12-04 / 12-10 drops were **not established** here: web searches returned only undated or unrelated articles, so the ledger names the tape and
  stops there.

### What the print has to clear (primary: Nebius Q3 CEO letter, 2026-11-12)

- **FY2026 revenue now "at the low end of $3.0–3.4B"**, adjusted EBITDA margin ca. 40%. Nine-month revenue is **$1,962.1M** (H1 $981.3M + Q3 $980.8M), so keeping the
  $3.0B floor needs **Q4 ≥ ≈$1,038M** (this lane's arithmetic), +6% on Q3. The letter attributes a slip to third-party capacity moving to the first half of 2027.
- **FY2026 capex now ≈$27B** (was $20–25B). **Contracted power:** 5 GW by year-end (from >4 GW). **RPO:** $38.7B. **ARR was $6.4B** at end-September.
- **ARR target moved and the metric retired.** The $7–9B December ARR guide became "above $7B for the month of **February**", and the company says it "no longer see[s] ARR as the right
  measure"; from 2027 it guides **revenue, pre-tax earnings and capacity**. So this print may not report ARR at all; do not wait for it.
- **2027 outlook:** revenue **$12–13B** (about 4× 2026), capex **$40–45B** (75–85% to be covered by prepayments and asset-backed financing), pre-tax breakeven in Q4 2027.
- **Read it as a financing story:** the open questions are the cost and timing of funding $40–45B of capex, not demand.

### Adjacency sweep (D-60)

- **The CPI collision (new).** January 2027 CPI is scheduled **Thursday 2027-02-11, 08:30 ET** per BLS's February calendar as quoted by a web search (secondary; bls.gov returned 403,
  recorded in `blocked`). It is not on the calendar; filed as a proposal, `proposals/cpi-2027-02-11.from-nbis-2027-02-11-print.json` (`estimate`, high). The
  Q3'26 print came before the open with an 8:00 ET call (confirmed then; earlier timings are not all verified), i.e. 30 minutes before CPI. FT-1 below is scored on size regardless and records the overlap.
- **Peers.** Calendar estimates: META 2027-01-20, MSFT and GOOG 01-27, AMZN 01-28 (hyperscaler capex read, all before this print); NVDA 02-24 and CRWV 02-25 (after).
- **Macro and other.** Jobs 2027-01-08 and 02-05, FOMC 01-27 are on the calendar. The 2026-12-10 CPI and the 12-11 funding-deadline outcomes were not read. EIA STEO 02-09,
  UK GDP and the Philadelphia Fed SPF 02-12 are low-impact neighbours. **Beyond the horizon, noted not filed:** nothing dated past 2027-02-11 is relevant here.
- **Proposals:** one filed (CPI above). `--on-date=2027-02-11` read before filing. `node scripts/conviction-proposals.mjs --event=nbis-2027-02-11-print` and
  `node scripts/intents.mjs --event=nbis-2027-02-11-print` both printed `[]`; no conviction proposal or declared intent names this event.
- **Dossier** (`npm run research:dossier -- NBIS`): the only pair is `NBIS-DIP-BOUNCE`, observe at size zero (t 2.2 vs ~3.5), re-research by 2027-01-15; no open NBIS forward test existed;
  two kill-list entries touch NBIS, neither a print-day test. Nothing registered below duplicates them.

### Honest limits

- No house instrument ran (6-K filer), so the table is hand-built, price-only, with **no control**; it supports "large and two-sided", nothing sharper.
- **No options read**: all three sources blocked, so the implied move and its comparison to realized is missing; the 11-12 ledger's one straddle read (13.5%) is the only one on file.
- Street consensus for Q4 was **not gathered** (no stable source found); the only bar used is the company's own guide.
- The date and the CPI date are both **estimates**; the CPI date is second-hand.
- Paper-only study position, not advice; every trading-adjacent line carries the event's estimate label.

## Stance & kill switches

**Stance (event date: estimate, auto cadence; nothing here licenses an entry).**

- **No unhedged paper NBIS through the print** (estimate) — S2, fat-tailed, two-sided, run-up uninformative; 8-print mean |D| 12.6%.
  *Killed by:* ≥3 further prints with a repriced gap regime and an options price that over-prices realized (earliest 2027-08); this print is one observation.
- **No pre-print directional entry** (estimate) — S1 is kill-listed outside NVDA and NBIS's eight windows show none.
  *Killed by:* a clean-control S1 run on NBIS, which needs the 6-K instrument fix.
- **No open-auction trade on the print day** (estimate) — E1, and 02-11's 08:30 CPI (estimate) doubles the noise. *Killed by:* a measured NBIS exception.
- **No directional read either way** (estimate) — a −67% drawdown is not a reversal signal, and a −35% month is not a momentum signal; neither has a test here.
- **No options structure proposed** (estimate) — no chain could be read today. *Killed by:* a registered NBIS implied-vs-realized study.
- **The dip-bounce pair stays at size zero** — [`NBIS-DIP-BOUNCE`](../intraday-dip-bounce-2026-10.md); its study excluded print day ±1 session, so it speaks to nothing here.

Two forward tests are registered in [`forward-tests/nbis-2027-02-11-print.md`](../forward-tests/nbis-2027-02-11-print.md): the print shock in σ units (`FT-…-1`)
and the FY2026 revenue floor (`FT-…-2`), both scored by 2027-03-01.

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-12-13 | D-60 | Initial research banked. Date still an **estimate** (no Nebius notice; the last two came 13 days ahead, so ~2027-01-29 expected). **NBIS $84.29** (12-11 close), −35% since the 11-12 print, −71% from the 52-week closing high; 20-day σ 9.4% (149% annualized), 60-day corr to CRWV 0.90; VIX 23.25. Eight-print table rebuilt (mean \|D\| 12.6%, ≥2σ in 4 of 8; D+1→D+6 of the last print −29.8%). Primary re-read of the Q3 letter: FY26 revenue at the low end of $3.0–3.4B, implied Q4 ≈$1.04B, capex ≈$27B, ARR retired as a metric, 2027 revenue $12–13B / capex $40–45B. No Nebius filing since 11-12 (EDGAR). Options not readable (Cboe 403, Yahoo 401). New: Jan CPI scheduled the same morning, 2027-02-11 08:30 ET (second-hand; proposal filed). No conviction proposals or declared intents name this event. | Initial stance: stand aside (S2/E1), `**Call:** wait` | 2026-12-16 |
| 2026-12-16 | D-57 | Date still an **estimate**: no Nebius notice (newsroom's latest item is 12-08, Cloudflare) and EDGAR shows only Forms 4/144/13G since the 11-12 6-Ks. **NBIS $85.57** (12-15 close; $84.29 at the last row, +1.5%) vs QQQ −2.2%, NVDA −6.5% ($119.22), CRWV +1.2%; 20-day σ 9.1% (145% annualized). **VIX 25.40** (+2.15, under the 3-point bar). Macro read now: the 12-10 Nov CPI (3.7% y/y) ran hot and the tape reacted (S&P about −2.9%, SOX −4.7%, VIX to 26.2, NBIS −9.9% that day, −6.6% the next) on AI-financing worries and Fed-hike bets (**NEWS**, secondary; figures differ by outlet). **Jan CPI on 2027-02-11 08:30 ET is now `confirmed`** (BLS, another lane's read), so the same-morning collision is confirmed; the print date is not. Options not re-read. Nothing proposed: every dated neighbour in the horizon is already on the calendar (`--on-date=2027-02-11`). No conviction proposal or declared intent names this event. | None: stand aside holds, `**Call:** wait until 2027-02-11`; the 12-18 "above $100 on VIX under 20" trigger is untouched ($85.57, VIX 25.4) | 2026-12-19 |
| 2026-12-19 | D-54 | Date still an **estimate**: no Nebius notice (newsroom's latest item 12-08) and EDGAR shows only Forms 4/144/13G since the 11-12 6-Ks (latest 12-03). **NBIS $106.17** (12-18 close; $85.57 at the last row, **+24.1%** in three sessions: +9.1%, +9.6%, +3.7%) vs QQQ +8.2%, NVDA +18.4% ($141.22), CRWV +34.6% ($55.51); 20-day σ 9.35% (148% annualized). **VIX 17.39** (−8.0, past the 3-point bar). The 12-17 leg was a market-wide chip rally (Nasdaq about +4%, SOX about +8.7%, Nvidia about +12%; reports of Anthropic chip financing, US-China chip-trade hopes; **NEWS**, secondary, figures differ), not a Nebius filing; the 12-16 and 12-18 legs' causes **not established**. Options not re-read. **The 12-18 trigger fired** (above $100 on VIX under 20), so waiting this week cost +24%. Nothing proposed: every dated neighbour is on the calendar (`--on-date=2027-02-11`: Jan CPI `confirmed`, 08:30 ET). No conviction proposal or declared intent names this event; nothing beyond the horizon relevant. | The "This week" call rolls to 12-25 (falsifier retired as fired); the print stance holds: stand aside, `**Call:** wait until 2027-02-11`. A +24% run-up is the S2 point (run-up does not predict the gap), not a signal | 2026-12-22 |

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

**Last assessed:** 2026-12-16
<!-- probe-ref: {"symbols":{"NBIS":85.57},"vix":25.4,"daysBand":"critical:21+","adjacentIds":["cpi-2027-02-11","eia-steo-2027-02-09","survey-of-professional-forecasters-q1-2027-02-12","uk-gdp-quarterly-first-2027-02-12","uk-labour-market-2027-02-16","washingtons-birthday-market-closure-2027-02-15"],"adjacentStrongIds":["cpi-2027-02-11"],"screenStreak":0} -->

**Last assessed:** 2026-12-19
<!-- probe-ref: {"symbols":{"NBIS":106.17},"vix":17.39,"daysBand":"critical:21+","adjacentIds":["cpi-2027-02-11","eia-steo-2027-02-09","survey-of-professional-forecasters-q1-2027-02-12","uk-gdp-quarterly-first-2027-02-12","uk-labour-market-2027-02-16","washingtons-birthday-market-closure-2027-02-15"],"adjacentStrongIds":["cpi-2027-02-11"],"screenStreak":0} -->
