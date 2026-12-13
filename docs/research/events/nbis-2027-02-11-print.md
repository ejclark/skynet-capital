# NBIS earnings print (Q4 2026) — nbis-2027-02-11-print

**Kind:** earnings · **Date:** 2027-02-11 (estimate, EST: auto cadence — 13 weeks after the 2026-11-12 print; no Nebius notice yet, checked 2026-12-13) · **Impact:** critical
**Last assessed:** 2026-12-13
<!-- probe-ref: {"symbols":{"NBIS":84.29},"vix":23.25,"daysBand":"critical:21+","adjacentIds":["eia-steo-2027-02-09","survey-of-professional-forecasters-q1-2027-02-12","uk-gdp-quarterly-first-2027-02-12","uk-labour-market-2027-02-16","washingtons-birthday-market-closure-2027-02-15"],"adjacentStrongIds":[],"screenStreak":0,"blocked":[{"url":"https://cdn-api.cboe.com/api/global/delayed_quotes/options/NBIS.json","status":"403","at":"2026-12-13"}]} -->

## At a glance

**TL;DR.** *(D-60 initial research, 2026-12-13; prices are the 2026-12-11 close, the last session before this run.)* **Stand aside:
hold no unhedged paper NBIS position through the print, and treat the date as unconfirmed.** The **2027-02-11** date is an
**estimate** (13 weeks after the last print; Nebius has not yet posted a notice, and its last two notices came 10–13 days ahead, so
expect one around late January). Since the last print the stock has fallen from $128.64 (11-12 close) to **$84.29**, **−34%**, and
**−70%** from its 90-day high; its 20-day realized volatility is **~149% annualized** (9.4% a day). NBIS has moved a mean **12.6%**
on print day over eight prints, in both directions. The next print is the first to carry the **2027 outlook** the November print
set ($12–13B revenue, $40–45B capex) and the question is financing and timing, not demand. The house has no study that prices
NBIS options history, and the Cboe chain was blocked from this runner, so no implied move is quoted here.

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today | Stand aside | high | −34% since the print, 149% annualized vol; the dip-bounce pair on NBIS is "observe, size zero" | A clean-control NBIS dip study clearing the ~3.5 t bar (it is 2.2), due for re-research 2027-01-15 |
| This week (to 12-18) | Stand aside | medium | Falling tape with VIX at 23.3 (26.2 on 12-10); CRWV and NVDA also sliding | NBIS closing 12-18 above $100 (the 12-09 level) with VIX under 20: the slide has reversed |
| This month (to 01-13) | Stand aside | medium | Nothing dated for NBIS inside it; the hyperscaler capex prints (01-27/28) land after | A Nebius 6-K or notice moving the print date into January |
| This quarter (the print, 02-11 estimate) | Flat through the 02-10 close; wait | low | S2: print gaps are fat-tailed coin flips; date is an estimate, so the window is 02-04 to 02-25 | The Nebius notice confirming a date outside the window (re-date; stance holds) or ≥3 more prints with a repriced gap regime (check 2027-03-01) |

**Call:** wait until 2027-02-11

**Signals & conditions** — the buy/sell/hold triggers:

- **Buy signal:** no — S1 pre-print positioning is kill-listed beyond NVDA, the dip-bounce pair sits at size zero, and a −70% drawdown with 149% vol is not itself an entry.
- Date is **estimate** until Nebius posts its notice (expect ~02-01); every date-keyed action here waits for that notice. Estimates only widen caution.
- Read the hyperscaler capex prints first (META 01-20, MSFT/GOOG 01-27, AMZN 01-28, all **estimate**): they are the demand read-across before NBIS reports.
- CRWV (02-25) and NVDA (02-24) both print **after** NBIS, so no peer print comes before it except Cerebras-style names already past.
- After the print, the questions are the 2027 guide ($12–13B revenue / $40–45B capex), financing terms, and whether Q4 revenue landed near the low-end ~$1.04B.

## Initial research

### The question

Nebius is expected to report Q4 and full-year 2026 results around **2027-02-11** (estimate). Should a paper book hold NBIS through it, and
what changed since the last assessment? One-line verdict: **no position through the print, and no new reason to own the name now** — the
stock has lost a third of its value since the November print, its tape is more violent than before it, and the date is not yet
Nebius's own.

### Method

1. **Date, primary and secondary.** The calendar entry is a 13-week cadence estimate (`src/domain/earnings-calendar.ts`, window 02-04 to
   02-25). Nebius's newsroom (nebius.com/newsroom, read 2026-12-13) lists no Q4 2026 results notice; its last items are the 12-08
   Cloudflare partnership, 12-01 partner-ecosystem release and 11-30 conferences notice. Precedent for timing: the Q3 notice was posted
   2026-10-30 for 11-12 (13 days ahead) and the Q4 2025 notice 2026-02-02 for 02-12 (10 days ahead; NEWS, search result). The prior
   year's Q4 print was Thursday **2026-02-12**, and 2027-02-11 is also a Thursday. Nothing contradicts the estimate; nothing confirms it.
2. **Tape.** Yahoo daily adjusted closes (chart API, fetched 2026-12-13, through the 12-11 close) for NBIS, CRWV, NVDA, QQQ and ^VIX.
   Realized vol, drawdown and the CRWV correlation are this lane's own arithmetic from those bars.
3. **House knowledge.** `npm run research:dossier -- NBIS` (assembled 2026-12-12): one pair, `NBIS-DIP-BOUNCE` (observe, size zero,
   re-research by 2027-01-15); no open forward tests naming NBIS; no conviction record steers a pair on it.
4. **Instruments not run, by design.** `earnings-cycle.mjs`/`intraday-edges.mjs` fail on a 6-K filer (recorded at the 2026-11-16 close-out
   of the prior print; not re-run here, no new reason to expect a change). The eight-print record is carried from that ledger.
5. **Options: blocked.** The Cboe delayed-quote endpoint (`cdn-api.cboe.com`) returned **403** to this runner on 2026-12-13 and the older
   host redirects into it; Yahoo's options API needs a crumb. So **no implied move is quoted**, and `probe-ref.blocked` records the 403.

### Where it stands now (tape to the 2026-12-11 close)

| | 11-12 (print) | 11-13 | 12-03 (rebound high) | 12-11 |
|---|---|---|---|---|
| NBIS close | $128.64 | $115.88 | $114.85 | **$84.29** |
| vs print-day close | — | −9.9% | −10.7% | **−34.5%** |

- **Drawdown:** −69.6% from the 90-day high ($277.68), −27.3% from the 11-13 close, and the low since the print was **$81.31** (11-20).
  A secondary source (Kalshi's quote page) gives a 52-week low of $73.52 on 2026-02-05, so the stock is within about 15% of it.
- **Volatility:** 20-day realized **149%** annualized (9.4% daily sd), 60-day 7.9% daily, 120-day mean absolute daily move **6.3%** (it
  was 5.4% at the November note). The tape is getting wilder, not calmer.
- **Co-movement:** correlation with CRWV over the last 60 sessions **0.91** (was 0.85); same sign on **51 of 60** days (85%, was 80%).
  CRWV closed $40.81 on 12-11 against $60.77 on 11-11. NVDA is $127.53 (from $156.4 on 12-01). The slide is sector-wide, not NBIS-only.
- **Regime:** VIX **23.25** on 12-11 (26.2 on 12-10, 18.4 on 12-02), against 20.61 at the November note.
- **Narrative (NEWS, search snippets, not read in full):** reports tie the slide to the Q3 trim, financing worries (debt reported more than
  tripled to $14.2B, share count up ~16% in nine months) and a wider neocloud sell-off. Not verified against filings here.

### What the print has to clear

Carried from the 2026-11-12 6-K (read at that close-out): FY2026 revenue "at the low end" of $3.0–3.4B, which with nine-month revenue
$1,962.1M implies **Q4 ≈ $1.04B** (that lane's arithmetic) against a street figure near $1.43B at the time. First **2027 outlook**:
revenue **$12–13B**, capex **$40–45B** (75–85% to be covered by prepayments and investment-grade asset-backed financing), pre-tax
breakeven by end-2027. So the Q4 print is the first read on whether the 2027 ramp is on schedule, and a second delay of the kind
November's letter described would land on a stock already down a third. Street Q4 estimates were not refreshed in this run.

### Adjacency sweep (D-60)

- **Peers:** NVDA **2027-02-24** and CRWV **2027-02-25** (both estimate, own ledgers) print **after** NBIS: no peer print before it.
  The read-across before 02-11 is the hyperscaler cluster (META 01-20, MSFT and GOOG 01-27, AMZN 01-28, all estimate) and CRWV's tape.
- **Macro:** FOMC 2027-01-27 (estimate), jobs 2027-02-05 (confirmed, high), the January CPI print is not on the calendar inside the
  horizon. Corridor inside ±5 days of 02-11 is thin and low impact (EIA STEO 02-09, SPF and UK GDP 02-12, market closed 02-15).
- **Volatility:** VIX 23.25, up from 20.61 at the last note; options cost more, direction no clearer.
- **Geopolitical/policy:** nothing specific to NBIS found this run; the US–China tariff truce item was not re-checked.
- **Date hunt:** `--on-date=2027-02-11` shows only this entry. No competing date source found.
- **Proposals:** none. Everything dated and in the horizon is already on the calendar; items past it (CRWV, NVDA prints) are tracked.
- **Conviction proposals and declared intents:** `conviction-proposals.mjs --event=nbis-2027-02-11-print` and `intents.mjs
  --event=nbis-2027-02-11-print` both print `[]`: none to answer, none to cite.

### Honest limits

- The eight-print reaction record is price-only with no peer or base-rate control; it supports "large and two-sided", nothing sharper.
- No implied move (options source blocked); no refreshed street estimates; narrative lines are search snippets.
- The print date is an **estimate**; this whole sheet is a study position, not advice, and paper only.

## Stance & kill switches

**Stance (event date: estimate, cadence rule, unconfirmed).**

- **No unhedged paper NBIS through the print** (estimate) — S2: fat-tailed, two-sided; eight-print mean |D| 12.6%, now with higher
  realized vol. *Killed by:* the kill-list bar only (≥3 new prints with a repriced gap regime and clean controls).
- **No pre-print directional entry** (estimate) — S1 is kill-listed outside NVDA, and a −70% drawdown is not a signal the house has tested.
  *Killed by:* a clean-control S1 or dip run on NBIS that clears its bar.
- **No open-auction trade on the print day** (estimate) — E1. *Killed by:* a measured exception on NBIS.
- **No options structure proposed** (estimate) — no implied-vs-realized study exists and no chain was readable. *Killed by:* a registered
  study of NBIS's implied-vs-realized history.
- **The dip-bounce pair stays at size zero** — [`NBIS-DIP-BOUNCE`](../intraday-dip-bounce-2026-10.md), t 2.2 vs a ~3.5 bar; it is due for
  re-research by 2027-01-15, which owns any change.

Two forward tests are registered in [`forward-tests/nbis-2027-02-11-print.md`](../forward-tests/nbis-2027-02-11-print.md): the notice
timing (`FT-…-1`) and the print-day size (`FT-…-2`).

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-12-13 | D-60 | Initial research banked. Date still **estimate**: no Q4 notice on nebius.com/newsroom; prior notices came 10–13 days ahead (expect ~02-01). Tape to 12-11: NBIS $84.29 (−34.5% vs the 11-12 print close, −69.6% vs 90d high), 20d realized vol 149%, corr to CRWV 0.91 (51/60 same sign), VIX 23.25, NVDA $127.53, CRWV $40.81. Options chain blocked (Cboe 403, recorded) so no implied move. Prior-print carry: 8 prints, mean \|D\| 12.6%; 2027 guide $12–13B rev / $40–45B capex; Q4 implied ≈ $1.04B. Adjacency: hyperscaler prints 01-20..01-28 (est) precede it; NVDA 02-24 and CRWV 02-25 follow it; none proposed. No conviction proposals or declared intents name this event. | Initial stance: stand aside (S2/E1), `**Call:** wait` | 2026-12-16 |

**Rules.** Rows append only — editing a past row is falsification. Keep a row terse (the lint
notes any row past ~1,200 chars): it is a note to the next session, not an essay, and a stance
*change* earns its sentence in the Stance section with the row as its receipt. The adjacency sweep (peer
prints · macro surprises · VIX regime · geopolitical · event tape; see EVENT-RESEARCH.md) runs in
every row; a dated adjacent event found **inside the research horizon**
(`assessment-cadence.json`'s `horizon`: nothing past `maxDaysOut`, and past `allImpactsWithinDays` only critical/high) gets proposed as a new
`src/domain/market-events/proposals/<id>.from-<this-event-id>.json` (`status: "estimate"`) in the
same PR — your own file, never another event's canonical one (#1717). One past the horizon is named
in the row instead (#2946): it can never become due, so a calendar file for it is clutter, while
prose in a row is free. Close-out fills `## Outcome` below from re-run instrument data (cache busted
first), never from memory. After that the assessment is closed; the doc reopens only to score a
registered forward test whose `Score by` has arrived (`forward-test-due`).
