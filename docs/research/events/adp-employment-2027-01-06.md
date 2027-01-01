# ADP National Employment Report (Dec 2026 data) — adp-employment-2027-01-06

**Kind:** macro-print · **Date:** 2027-01-06 (estimate, EST: first-Wednesday and two-sessions-before-payrolls cadence rules, both agree; benzinga.com and financecalendar.com list 01-06 08:15 ET, and financecalendar says ADP has not confirmed it. ADP's own body sentence naming the date was not read) · **Impact:** medium
**Last assessed:** 2027-01-01
<!-- probe-ref: {"symbols":{},"vix":17.69,"daysBand":"medium:0+","adjacentIds":["challenger-job-cuts-2027-01-07","congress-120th-convenes-2027-01-03","ism-manufacturing-2027-01-05","ism-services-2027-01-07","jobs-2027-01-08","treasury-coupon-announcement-2027-01-07","us-china-truce-expiry-2027-01-10"],"adjacentStrongIds":["ism-manufacturing-2027-01-05","ism-services-2027-01-07","jobs-2027-01-08"],"screenStreak":0,"blocked":[{"url":"https://www.morningstar.com/news/pr-newswire/20261222ny25171/adp-national-employment-report-preliminary-estimate-for-december-5-2026","status":"403","at":"2027-01-01"},{"url":"https://mediacenter.adp.com/press-releases","status":"403","at":"2027-01-01"}]} -->

## At a glance

**TL;DR.** **Stand aside on the December-data ADP release.** The date, 2027-01-06 at 08:15 ET, is an
`estimate`: two cadence rules and two calendar sites agree, but ADP's own sentence naming it was not
read. The print is a labor read one day after ISM Manufacturing and two sessions before the
`confirmed` BLS payrolls on 01-08, so it is context, not a trade. The last two editions in the
sibling ledger were ordinary tape days (11-data **+76k**, in line, S&P **−0.04%**; 2026's nine
earlier ADP days had a median absolute S&P move of **0.507%** against **0.510%** for all sessions),
and no house playbook is macro-keyed. One thing to watch: the prior month was revised **86k → 67k**,
so a second large revision would be the story, not the headline.

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today | Stand aside | High | `estimate`-dated, `symbols: []`, no December consensus found, no macro-keyed playbook. | Nothing dated today; a house playbook gaining a macro trigger |
| This week | Stand aside; read the print as input to 01-08 payrolls | Medium | 01-05 ISM-mfg, 01-06 this print, 01-07 Challenger and ISM-services, 01-08 payrolls stack a labor corridor where no single release is attributable. | A 2027-01-06 S&P close-to-close move ≥ 1.459% (2026's p90) with no other dated driver |
| This month | Stand aside | Medium | Payrolls 01-08 then CPI are the rate-path events; ADP has not led BLS in this ledger set. | A 2027-01-08 payrolls print that lands within 10k of the ADP December headline while the tape moves ≥ 1% on 01-06 |
| This quarter | Stand aside | Low | Too far out to hold a view; the 10-year is near 5.2% and VIX is mid-teens. | A 2027-01-06 release with benchmark or revision language that changes the series' level |

**Call:** wait until 2027-01-06

**Signals & conditions** — the buy/sell/hold triggers:

- **Buy signal:** no — `estimate` date, `symbols: []`, no playbook keyed to ADP; research is not action.
- **Size is not the signal.** The last December edition missed by 72k (2025-12-03) and the S&P moved +0.30%.
- **Watch the revision.** October was cut 86k → 67k on 12-02 (secondary); a repeat is data-quality news.
- **Watch the date.** ADP's November-release body line would promote this to `confirmed` (`IR:`).
- **Watch (dated):** ISM-mfg **01-05** (est) · this print **01-06** (est) · Challenger, ISM-services,
  Treasury coupon announcement **01-07** · payrolls **01-08** (`confirmed`).

## Initial research

### The question, plainly

What should be expected from ADP's December 2026 National Employment Report, and does it deserve
anything beyond a note, given the generic ADP work is banked in sibling ledgers
([12-02](adp-employment-2026-12-02.md), [11-04](adp-employment-2026-11-04.md)) and the
[`jobs-2027-01-08`](jobs-2027-01-08.md) payrolls print it previews?

**One-line verdict:** an ordinary, low-attribution edition — stand aside, carry the level into
payrolls, register one narrow forward test on the tape.

### Method

Macro-print mode per [`EVENT-RESEARCH.md`](../../process/EVENT-RESEARCH.md): `symbols: []`, so
`earnings-cycle.mjs` and `intraday-edges.mjs` carry no target and there is no instrument cache to
bust. Sources, each dated **2027-01-01**: ADP's press index `mediacenter.adp.com/press-releases`
(WebFetch, HTTP 200 through that tool; plain curl and the Morningstar mirror of the 12-22 Pulse
returned **403**, recorded in `probe-ref.blocked`); web search for the date and consensus; Yahoo
daily closes for the tape. Comparison baselines are **carried from the 12-02 sibling ledger**, not
re-derived here: 2026 ADP-day median 0.507%, all-day median 0.510% (231 sessions), p90 1.459%.

### Conviction legs, tested

**1. The date — MIXED (an estimate, with a soft chain).** 2027-01-01 is a Friday, so the first
Wednesday is **01-06**, and it sits two sessions before the BLS-`confirmed` 01-08 payrolls Friday.
Both rules hold every year in this series. Benzinga's ADP page lists 2027-01-06 and financecalendar
lists 01-06 08:15 ET while stating ADP has not confirmed it (`NEWS:`). ADP's index lists the
**2026-12-02** November release as the newest NER, but the page text was truncated and its
next-date sentence was not read. The promotion path is the one this series used for the 11-04 and
12-02 editions: ADP names its next date inside the body of the current release. The header stays
`estimate`.

**2. No December consensus exists at D-5 — SUPPORTED (a gap).** Search found no December-2026 ADP
forecast. Benzinga's 80k "forecast" sits beside a 76k "actual" and is the **November** consensus
carried forward, the artifact the sibling ledgers flagged. Expect a placeholder before a survey.

**3. The freshest ADP reads — SUPPORTED, secondary-grade.** November **+76,000** (ADP's 12-02
headline, in its index; Dow Jones ~75k, Reuters ~80k, `NEWS:`), October revised **86k → 67k**
(`NEWS:`, political.org relay of Reuters). ADP's weekly NER Pulse of **12-22** (title in ADP's
index, `IR:`) is reported at **+4,750 jobs/week** for the four weeks to 12-05 (search snippet,
`NEWS:`; the page 403'd), well under November's 23,750/week read for the four weeks to 10-31. It
lags the monthly by about two weeks and is a weak guide at best.

**4. The reaction function — SUPPORTED as a null, carried.** The 12-02 ledger measured nine 2026
ADP days at a median absolute S&P move of 0.507% (4 of 9 above the all-day median) and then scored the
2026-12-02 edition at **−0.04%** on an in-line print. The prior December
(**2025-12-03**: −32k vs +40k, S&P +0.30%, Russell +1.91%) and the January-2026 edition
(**2026-01-07**: +41k vs ~47-50k expected, S&P −0.344%) do not contradict it. No new measurement is
made here.

**5. The tape going in — context only.** Yahoo daily closes, 2026-12-31 (last session of the year):
S&P 500 **7,265.61** (−0.89% on the day, from 7,331.44; −2.2% from the 12-24 close of 7,430.93),
Russell 2000 **2,621.44** (−0.90%), VIX **17.69** (from 15.43 on 12-28), 10-year `^TNX` **5.200%**
(+14.4bp on the day, from 5.056). A 14bp one-day yield move is large against the sibling ledger's
2.80bp median daily change. So the edition prints into a rising-yield, rising-vol tape: the same
print would be read against a higher rate baseline than December's, with no measured effect on the
null. No tracked name is scored here.

**6. The corridor — SUPPORTED, from this calendar.** Tracked ids within five days: ISM
Manufacturing 01-05 (`estimate`), Challenger and ISM Services 01-07, the Treasury coupon
announcement 01-07, `jobs-2027-01-08` (`confirmed`), the 120th Congress convening 01-03, and the
US-China truce expiry 01-10. Nothing tracked shares the 01-06 morning, so this is not an
attribution-refused edition like 11-04; but the neighbours mean a 01-06 move may be shared with
ISM-mfg's follow-through and the payrolls run-up. No further dated item inside the horizon was found,
so no proposal is filed.

### What the conditions support

Nothing directional. No house playbook (S1/S2/E1/S3/S4 + G1) is macro-keyed, and the date is an
`estimate`. The contribution here is one registered tape test (FT-1) and a carried-forward level.

### Honest limits

- **The date is not primary-confirmed.** ADP's index and body were partly unreadable (403 and a
  truncated page), so the chain is cadence rules plus two secondaries.
- **Everything on the reaction function is carried** from the 12-02 ledger; no new ADP-day
  computation was run.
- **The Pulse and the revision figures are `NEWS:`-grade** (snippets and a Reuters relay).
- **Yahoo closes for 2026-12-31 are the last complete session**; 2027-01-01 is a market holiday.
- **Year-end is a thin, rebalancing-heavy window**; the 12-31 moves may owe more to flows than news.

## Stance & kill switches

**Stance (date `estimate`).** Stand aside on the 2027-01-06 08:15 ET ADP release. No directional
macro position and no rate-sensitive paper entry off this print in either direction; carry the
December level and the October revision into [`jobs-2027-01-08`](jobs-2027-01-08.md). Estimates
widen caution and never license action. One test is registered: **FT-adp-employment-2027-01-06-1**,
that the print's session is an ordinary one for the S&P.

**Kill switches:**

- **ADP's 12-02 release body, or a later ADP notice, names a date other than 01-06** — the
  premise breaks; re-date the event and re-screen. The body naming 01-06 is the promotion trigger:
  flip to `confirmed` with an `IR:` source at the next pulse.
- **The 01-06 S&P close-to-close move is ≥ 1.459%** (2026's p90) — the null fails; re-argue the
  sibling ledgers' framing rather than patch. Scored as FT-1.
- **The release carries QCEW or benchmark language, or revises November by more than 15k** — the
  "ordinary edition" premise breaks (the 12-02 edition's −19k October revision is the precedent).
- **The 01-08 BLS payrolls print is delayed or cancelled** — this ADP becomes the labor read of
  record, as it was on 2025-12-03.
- **A published December ADP consensus appears** — note whether it is a survey or the prior print
  restated (the Benzinga 80k is the latter).

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2027-01-01 | D-5 | Initial research banked (above). **Date: `estimate`.** Rules (first Wednesday; two sessions before payrolls 01-08 `confirmed`) hold; benzinga.com and financecalendar.com list 01-06 08:15 ET (`NEWS:`), the latter says ADP has not confirmed; ADP's index lists the 12-02 November release (**+76k**, `IR:` title) but the next-date sentence was not read (page truncated; curl and the 12-22 Pulse mirror 403'd, in `probe-ref.blocked`). **No December consensus**; the Benzinga 80k is November's. October revised 86k → 67k (`NEWS:`); 12-22 Pulse +4,750/week to 12-05 (`NEWS:`). **Adjacency sweep.** *Peers:* n/a. *Macro:* December FOMC +25bp (12-09) per sibling ledgers; payrolls Nov −6k per the challenger ledger's sweep. *VIX:* 15.43 (12-28) → 17.69 (12-31), up 2.3pt on the last two sessions. *Tape:* S&P 7,265.61 (−0.89%), 10-year 5.200% (+14.4bp, the largest one-day move in the window), Russell 2,621.44. *Geopolitical:* US-China truce expiry 01-10 (tracked). *Proposals:* none. The proposal from the Challenger ledger is now this canonical file (proposal retired). Registered FT-adp-employment-2027-01-06-1. | Initial stance set: stand aside | 2027-01-03 (2d band) |

**Rules.** Rows append only — editing a past row is falsification. The adjacency sweep runs in every
row; a dated adjacent event inside the horizon is proposed as
`src/domain/market-events/proposals/<id>.from-adp-employment-2027-01-06.json`, and one past the
horizon is named in the row. Close-out fills `## Outcome` from re-run instrument data, never from
memory.

**Last assessed:** 2027-01-01
<!-- probe-ref: {"symbols":{},"vix":17.69,"daysBand":"medium:0+","adjacentIds":["challenger-job-cuts-2027-01-07","congress-120th-convenes-2027-01-03","ism-manufacturing-2027-01-05","ism-services-2027-01-07","jobs-2027-01-08","treasury-coupon-announcement-2027-01-07","us-china-truce-expiry-2027-01-10"],"adjacentStrongIds":["ism-manufacturing-2027-01-05","ism-services-2027-01-07","jobs-2027-01-08"],"screenStreak":0,"blocked":[{"url":"https://www.morningstar.com/news/pr-newswire/20261222ny25171/adp-national-employment-report-preliminary-estimate-for-december-5-2026","status":"403","at":"2027-01-01"},{"url":"https://mediacenter.adp.com/press-releases","status":"403","at":"2027-01-01"}]} -->
