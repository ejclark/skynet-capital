# Conference Board Consumer Confidence (Dec 2026) — consumer-confidence-2026-12-22

**Kind:** macro-print · **Date:** 2026-12-22 (estimate, EST: derived 2026-09-06 from five sourced December editions — 2021-12-22, 2022-12-21, 2023-12-20, 2024-12-23, 2025-12-23 — none of which fell on the publisher's stated "last Tuesday of every month" and only one of which was a Tuesday; the best fit points at 2026-12-23 and the empirical window is 12-21→12-23, so the id's 12-22 is the middle of that window, ±1 day) · **Impact:** medium
**Last assessed:** 2026-09-06
<!-- probe-ref: {"symbols":{},"vix":14.53,"daysBand":"medium:31+","adjacentIds":["boj-decision-2026-12-18","boj-minutes-2026-12-23","christmas-eve-half-day-2026-12-24","durable-goods-2026-12-23","ecb-decision-2026-12-17","gdp-q3-2026-third-2026-12-23","housing-starts-2026-12-17","import-export-prices-2026-12-17","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","japan-cpi-tokyo-flash-2026-12-25","new-home-sales-2026-12-23","opex-2026-12-18","pce-2026-12-23","pending-home-sales-2026-12-17","puct-batch-zero-report-open-meeting-2026-12-17"],"screenStreak":0,"blocked":[{"url":"https://www.congress.gov/bill/119th-congress/house-bill/6500","status":"403","at":"2026-09-06"},{"url":"https://www.conference-board.org/topics/consumer-confidence/press/CCI-Dec-2025","status":"200-SERVED-CURRENT-EDITION","at":"2026-09-06"},{"url":"https://www.conference-board.org/topics/consumer-confidence/press/CCI-Dec-2021","status":"200-SERVED-CURRENT-EDITION","at":"2026-09-06"}]} -->

## At a glance

**TL;DR.** **The date on this entry is derived from a rule that does not exist, but it barely matters —
and the reason it barely matters is the finding.** The proposal that created this id put it at 12-22
as "the fourth Tuesday" off two precedents. Widened to **five sourced December editions**, no Tuesday
rule survives: **Dec-2021 Wed 12-22 · Dec-2022 Wed 12-21 · Dec-2023 Wed 12-20 · Dec-2024 Mon 12-23 ·
Dec-2025 Tue 12-23** — one Tuesday in five, and never the last Tuesday. The date is a **12-21→12-23
window**; best fit is **12-23**. What *is* firm is the **field cut-off: December 16 on all three
editions that state one** (2021, 2024, 2025) — a fixed calendar date, not the floating 7–9 day lag the
11-24 sibling derived from two points. So on any date in the window the panel closes **12-16**, which
makes this **the first Conference Board survey to close after the 12-09 FOMC, after the 12-10 CPI and
across the 12-11 funding cliff** — the mirror of its sibling, which was the *last* read before the
meeting. Second finding, a correction: the series' celebrated tape null **does not cover this print**.
The sibling's n=68 study used the last Tuesday of December — an **FHFA day, not a CB day** — so it
measured five days this print does not sit on and missed the five it does. Re-run on the corrected
set the null **survives** (0 of 7 at p<0.05) but loses its uniformity: SPY **p 0.184 → 0.547**, QQQ
flips to *wider*. The five actual December CB days lean **wider** (SPY median **1.232% vs 0.978%**),
n=5, untestable. So: stand aside — but on *nothing to act on*, not on *measured quiet*. Date
**estimate**; `symbols: []`; **0** macro-keyed playbooks.

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today (D-107) | **Stand aside** | High | `symbols: []`, D-107, the December panel does not open for twelve weeks, and a re-grep of `trade-playbooks.md` and `multi-symbol-sweep.md` for any macro- or sentiment-keyed playbook returns **0 hits** today. Nothing dated exists to act on. | A macro-keyed house playbook landing in `docs/plans/trade-playbooks.md` before **2026-12-22** — none exists today |
| This week | **Stand aside — the series' live question is the 09-29 print, not this one** | High | The current edition is **August 2026, released 08-25**: headline **89.4** (from 90.2), Present Situation **121.2**, Expectations **68.2**, cut-off **Aug 3–16**. VIX **14.53**, S&P **7,718.60**, Brent **$96.28** (2026-09-04 closes). | The Conference Board naming a December 2026 date before **2026-11-30**, which settles the window this doc leaves open |
| This month | **Do not inherit the sibling's null for this print — it was measured on the wrong days** | High | The n=68 set used the last Tuesday of December (**2021-12-28 · 2022-12-27 · 2023-12-26 · 2024-12-31 · 2025-12-30**) — all FHFA days, none a CB day — and omitted **2021-12-22 · 2022-12-21 · 2023-12-20 · 2024-12-23 · 2025-12-23**. Corrected: still 0 of 7 at p<0.05, but SPY **0.942 vs 0.978** (p=**0.5474**) and QQQ **1.416 vs 1.375** — *wider*, not narrower. | Any of the seven printing a release-day median session range **differing from baseline at p<0.05** on a re-run of the corrected set after **2026-12-31** |
| This quarter | **Watch the cut-off, not the date — and stay flat through the 12-18 → 12-24 corridor** | Medium | A **12-16** cut-off puts the **12-09 FOMC**, **12-10 CPI** and **12-11 CR expiry** inside the field window and the holiday season behind it, so the buying-plans lines describe a season already spent. The corridor runs quad-witching **12-18**, this print **12-22**, a five-print **12-23** (PCE + durables + Q3 third GDP + new home sales + BoJ minutes), a **12-24** half day, **12-25** closed. | The Conference Board publishing a December 2026 cut-off other than **12-16**, which breaks the fixed-date finding every claim in this row rests on |

**Signals & conditions** — the buy/sell/hold triggers:

- **No buy signal and no sell signal exists off this event.** `symbols: []`, 0 macro-keyed playbooks,
  and the release-day tape for this specific slot is *unmeasured* rather than quiet.
- **The Conference Board names a December 2026 date** → adopt it verbatim; **do not** assume 12-29,
  and do not file a competing id. Registered as **FT-consumer-confidence-2026-12-22-1**.
- **A stated cut-off other than 12-16** → the fixed-cut-off finding fails and legs 3–4 need re-deriving.
- **A funding lapse on 12-11 that is still running on 12-16** → this becomes the first sentiment read
  taken inside the lapse, and the 10-27 sibling's promoted-read framing revives for this print.
- **Expectations back above 80** → the Board's own recession threshold, breached since Feb 2025 and at
  **68.2** in August, clears; the late-cycle framing this whole series carries dies.
- **Expectations below ~62** → deterioration is accelerating, and it would be the first reading taken
  after the December FOMC saw the same consumer.
- **Buying-plans lines weaken on a post-season panel** → a *backward* read on holiday retail, not a
  forward one. A reading aid, never a position.
- **Do not spend sessions hunting a consensus.** Withheld under Conference Board publication
  restrictions — structural, established by the 09-29 sibling, not re-spent here.
- **Watch (dated):** FOMC **09-16** · CB print **09-29** · CPI **10-14** · FOMC **10-28** · midterms
  **11-03** (est.) · CB print **11-24** (est.) · **FOMC 12-09** · **CPI 12-10** · **CR expiry 12-11**
  (est.) · retail sales **12-16** = the likely cut-off · **opex 12-18** · **this print 12-22** (est.,
  ±1 day) · the five-print **12-23** stack · half day **12-24** (est.) · FHFA HPI **12-29**.

## Initial research

### The question, plainly

The 11-24 sibling proposed this id at 12-22 and said in its own `notes` that the date "is the honest
problem." So: **is 12-22 right?** Is there anything about the *December* edition that the four
siblings (08-25, 09-29, 10-27, 11-24) have not already covered? Does the series' hard-won
no-tape-effect null — seven instruments, n=68, zero hits — actually **cover this print**, which is the
one edition each year that does not share its day with FHFA HPI? And what should a paper book holding
NVDA MRVL AVGO CRWV MSFT GOOG META AAPL AMZN do about it?

**One-line verdict:** the date's *mechanism* is refuted and its *answer* is off by about a day, and
neither matters — because the field cut-off is a fixed **December 16**, which makes this the first
Conference Board panel to close after the December FOMC, after the December CPI and across the funding
cliff; meanwhile the series' null turns out to have been measured on five days that are FHFA's and not
this print's, so the stand-aside here rests on *nothing to act on* rather than on *measured quiet*.

### Method

Macro-print mode per [`EVENT-RESEARCH.md`](../../process/EVENT-RESEARCH.md) — `symbols: []`, so no
symbol-keyed instrument applies, `earnings-cycle.mjs` / `intraday-edges.mjs` were not run and the
cache-busting rule has no target. **Five Conference Board sources fetched today (2026-09-06):**
`conference-board.org/topics/consumer-confidence` (HTTP 200 — the cadence sentence, the named next
release, the August 2026 values and cut-off), and the December editions `CCI-Dec-2024` (HTTP 200,
dated December 23, 2024, cut-off December 16), `CCI-Dec-2023` (HTTP 200, dated December 20, 2023) and
`CCI-Dec-2022` (HTTP 200, dated December 21, 2022). **Two slugs failed in a way worth naming
separately from a block:** `CCI-Dec-2025` and `CCI-Dec-2021` returned **HTTP 200 while serving the
*current* August 2026 edition** — a silent substitution, not an error, and the exact failure mode that
would have let a careless session record two fabricated December dates. Both are recorded in
`probe-ref.blocked` as `200-SERVED-CURRENT-EDITION`, and those two dates instead rest on **PRNewswire
datelines** — the Board's own distribution wire — fetched today at HTTP 200: *"December 22, 2021,
10:00 ET"* (cut-off December 16, 2021) and *"December 23, 2025, 10:00 ET"* (cut-off December 16,
2025). **The tape study is this session's own work and was deliberately built to be falsifiable
against the sibling's:** daily OHLC for SPY, QQQ, XLY, XRT, AMZN, AAPL and ^VIX from the Yahoo chart
endpoint for 2020-12-01 → 2026-09-05, session range `(high − low) / open`, two-sided Mann-Whitney U
with tie correction. Run first on the sibling's own set (the last Tuesday of every month, 2021-01 →
2026-08), it **reproduces that ledger's published figures to three decimals** — SPY 0.904 vs 0.981,
p 0.1843 against its 0.1876; QQQ 1.353; XLY 1.291; XRT 1.669; AMZN 2.169; AAPL 1.762; VIX 17.76 —
which is what licenses the corrected re-run in leg 5 as a like-for-like comparison rather than a
different pipeline disagreeing. **One fetch failed and is recorded, not substituted:** congress.gov
H.R.6500 **403** — so the CR facts below are carried at the secondary fidelity the
[`consumer-confidence-2026-11-24`](consumer-confidence-2026-11-24.md) and
[`consumer-confidence-2026-09-29`](consumer-confidence-2026-09-29.md) siblings established, explicitly
labelled, and not re-asserted as primary. Market readings are Yahoo daily closes for **2026-09-04**:
VIX **14.53**, S&P 500 **7,718.60**, SPY **770.19**, Brent (BZ=F) **$96.28**. All four siblings are
read as inputs and cited, never silently restated.

### Conviction legs, tested

1. **The publisher's stated cadence rule is false in December — REFUTED on five consecutive editions,
   not two.** `conference-board.org` states verbatim, fetched today: **"The Conference Board publishes
   the Consumer Confidence Index® at 10 a.m. ET on the last Tuesday of every month,"** and names only
   **"Tuesday, September 29th at 10 AM ET."** December is not named. The record:

   | Edition | Released | Weekday | Last Tuesday of that December | Days before Christmas | Source |
   |---|---|---|---|---|---|
   | Dec 2021 | 2021-12-22 | **Wed** | 12-28 | 3 | PRNewswire dateline, HTTP 200 |
   | Dec 2022 | 2022-12-21 | **Wed** | 12-27 | 4 | conference-board.org `CCI-Dec-2022`, HTTP 200 |
   | Dec 2023 | 2023-12-20 | **Wed** | 12-26 | 5 | conference-board.org `CCI-Dec-2023`, HTTP 200 |
   | Dec 2024 | 2024-12-23 | **Mon** | 12-31 | 2 | conference-board.org `CCI-Dec-2024`, HTTP 200 |
   | Dec 2025 | 2025-12-23 | **Tue** | 12-30 | 2 | PRNewswire dateline, HTTP 200 |

   **Five for five off the last Tuesday, and four of five not even a Tuesday.** The 11-24 sibling
   reached the same conclusion from Dec-2024 plus a snippet; three additional primaries make it a
   settled property of the series rather than an exception observed twice.

2. **The proposal's "fourth Tuesday" mechanism does not survive — REFUTED; the fit points at 12-23,
   and the defensible statement is a window.** The proposal that created this id derived 12-22 as the
   fourth Tuesday. Dec-2023 was a **Wednesday** and Dec-2024 a **Monday**, so no Tuesday rule of any
   kind fits. The rule that does fit all five is **"the latest Monday, Tuesday or Wednesday strictly
   before December 24"** — it reproduces 2021-12-22, 2022-12-21, 2023-12-20, 2024-12-23 and
   2025-12-23 exactly, and applied to 2026 (Christmas Eve is Thursday 12-24) gives **Wednesday
   2026-12-23**. **The honest weight to put on that:** it is a rule fitted post-hoc to five points
   with freedom over the weekday set, which is close to the worst evidential shape there is, and it is
   offered as the best available point estimate rather than a discovered mechanism. The claim that
   *is* robust is the empirical one — every edition landed **2 to 5 days before Christmas**, which for
   2026 is the window **12-21 → 12-23**. **What this doc deliberately does not do:** file a competing
   `consumer-confidence-2026-12-23` id. Those three dates are one real-world print; a second entry
   would be calendar pollution, and the Board names each date about a month ahead, so late November
   settles it for free. The id keeps **12-22**, the middle of the window, explicitly ±1 day.
   Registered as **FT-consumer-confidence-2026-12-22-1**.

3. **The field cut-off is a fixed December 16, not a floating lag — SUPPORTED, and this is the finding
   that makes leg 2's ambiguity harmless.** Three of the five editions state a cut-off, and all three
   state the same calendar date: **December 16, 2021** · **December 16, 2024** · **December 16, 2025**.
   The *lag* to release therefore varies (6, 7 and 7 days) while the *date* does not — which inverts
   the 11-24 sibling's derivation, honestly built from two points across different months as "cut-off
   runs 7–9 days pre-release." In December the lag is the derived quantity and the cut-off is the
   fixed one. **Consequence:** on any date in the 12-21→12-23 window, the December 2026 panel closes
   **2026-12-16** and runs from roughly **2026-12-01**. The date debate in legs 1–2 is calendar
   hygiene; it does not touch a single claim about what this survey will have seen.

4. **A 12-16 cut-off makes this the first consumer read after the December FOMC and across the funding
   cliff — SUPPORTED, structurally, and it is the exact mirror of the 11-24 sibling.** Inside the
   implied ~12-01 → 12-16 field window sit **FOMC 12-09** (`confirmed`), **CPI 12-10** (`confirmed`),
   the **CR expiry / government funding deadline 12-11** (both `estimate`), **PPI 12-15**
   (`confirmed`) and **retail sales 12-16** (`confirmed`, the boundary day). The sibling's claim was
   that 11-24 is the **last** Conference Board datapoint to exist before the committee meets; this
   print is the **first** to exist after it — and unlike the Beige Book, whose district cut-off
   precedes it, this panel genuinely spans the decision. **Two further consequences of the same
   window.** It reads the holiday season **retrospectively**: Black Friday (11-27), Cyber Monday and
   roughly three weeks of December trading are all behind the cut-off, so the six-month buying-plans
   lines describe a season largely spent — the precise mirror of the sibling's pre-Black-Friday slot,
   where they described a season not yet begun. And it is the **last consumer-confidence datapoint of
   2026**, published nine days before the **12-30 FOMC minutes**. **The narrow reading, stated:** this
   is a claim about what the panel *saw*, not evidence that anyone trades it.

5. **The series' measured tape null does not cover this print — its release-day set was mislabeled in
   exactly the five days that are this edition's own slot. MIXED: the call survives, one of its
   supporting claims does not.** The 11-24 sibling built the strongest evidence in this series — n=68,
   seven instruments, zero hits at p<0.05 — on "the last Tuesday of each month from 2021-01 through
   2026-08," reasoning that the Conference Board and FHFA both key on the last Tuesday. Leg 1 is
   precisely the case where that stops being true. Its set therefore **contains five days the
   Conference Board did not release on** — 2021-12-28, 2022-12-27, 2023-12-26, 2024-12-31,
   2025-12-30, all FHFA days — and **omits the five it did**: 2021-12-22, 2022-12-21, 2023-12-20,
   2024-12-23, 2025-12-23. Re-run with those five swapped, on the same pipeline that reproduces the
   sibling's own numbers to three decimals:

   | Instrument | Sibling's set (median rel / base, p) | **Corrected set** (median rel / base, p) |
   |---|---|---|
   | SPY | 0.904 / 0.982, p=0.1843 | **0.942 / 0.978, p=0.5474** |
   | QQQ | 1.353 / 1.375, p=0.3915 | **1.416 / 1.375, p=0.7561** |
   | XLY | 1.291 / 1.448, p=0.1626 | **1.354 / 1.447, p=0.3803** |
   | XRT | 1.669 / 1.841, p=0.2405 | **1.690 / 1.840, p=0.2916** |
   | AMZN | 2.169 / 2.274, p=0.6108 | **2.188 / 2.272, p=0.7871** |
   | AAPL | 1.762 / 1.862, p=0.4041 | **1.796 / 1.862, p=0.5796** |
   | VIX close | 17.760 / 17.990, p=0.7952 | **17.985 / 17.990, p=0.7861** |

   **What survives: the no-trade call.** Still **0 of 7 at p<0.05**, and the corrected p-values are
   uniformly *larger* — the null is, if anything, more null. **What does not survive: the flourish.**
   The sibling's memorable line was that all seven point the same way, release days being *narrower*,
   "which is the wrong sign for a 'the survey adds variance' story." On the corrected set **QQQ's
   median flips to wider** (1.416 vs 1.375) and the SPY tail goes with it (p75 **1.555 vs 1.418**,
   against the sibling's 1.490). Seven-of-seven directional agreement was an artifact of which five
   December days were in the sample. **This is a correction to a supporting claim, not to a verdict** —
   the sibling's stand-aside was right and is right for the same reason it always was.

6. **The December slot itself is unmeasured, the five days that exist lean *wider*, and the obvious
   calendar explanation fails its own test — MIXED, deliberately not claimed.** Because December is
   the one month the two publishers separate (FHFA holds the last Tuesday — the tracked
   `fhfa-hpi-2026-12-29` sits a week after this print), the December CB days are the **only
   de-confounded read of this release's own tape effect** that exists. There are five of them:

   | | 2021-12-22 | 2022-12-21 | 2023-12-20 | 2024-12-23 | 2025-12-23 | median | baseline median |
   |---|---|---|---|---|---|---|---|
   | SPY range | 1.130% | 1.232% | 1.705% | 1.293% | 0.633% | **1.232%** | 0.978% |
   | SPY close-to-close | +1.00% | +1.50% | −1.39% | +0.60% | +0.46% | +0.60% | — |
   | VIX close | 18.63 | 20.07 | 13.67 | 16.78 | 14.00 | **16.78** | 17.99 |

   Four of five sit above the baseline median range, and the median is **26% wider**. **n=5 supports
   no test and this doc runs none** — it is reported because it is the opposite of what the inherited
   null would lead a reader to expect, and because a reader who assumed the null covered this print
   would be assuming something nobody has measured. **The tempting explanation also fails.** "It is
   Christmas week, the tape is thin" predicts the neighbouring sessions behave the same way; they do
   not — all Dec 21–24 sessions 2021-2025 (n=13) run a SPY median range of **0.985% vs a 0.975%
   baseline, p=0.9587**, indistinguishable. So the five wide days are not a holiday-week property, and
   with n=5 the honest verdict is **noise until shown otherwise**. Registered as
   **FT-consumer-confidence-2026-12-22-2**.

7. **Volatility in this window is directionally lower and not established — SUPPORTED only as a cost
   observation.** VIX on the five December CB days runs a median **16.78** against a **17.99**
   baseline, and the Dec 21–24 corridor runs **16.78 vs 17.995** at **p=0.1153** — the familiar
   holiday vol crush, visible but not significant at n=13. **The only legitimate use of this** is
   pricing: anything options-shaped in the 12-18 → 12-24 corridor is bought cheaper and sold cheaper
   than the annual average. That is a statement about **cost**, never about entry, and no entry
   follows from it here.

8. **The corridor repeats the sibling's shape exactly, with two differences that matter — SUPPORTED.**
   Sixteen tracked events sit within five days of 12-22: **12-17** ECB decision + housing starts +
   pending home sales + import/export prices + the PUCT batch-zero meeting · **12-18** **quad-witching
   opex** (`high`) + BoJ decision + Japan CPI + Q3 international transactions · weekend · **12-22 this
   print** · **12-23 stacks five** — **PCE** (`high`) + durable goods + **Q3 third-estimate GDP** +
   new home sales + BoJ minutes · **12-24** a half day · **12-25** closed (Tokyo CPI flash prints into
   it). The echo of 11-24 is near-exact: a second-tier survey sitting the day before a five-print
   pre-holiday Wednesday, into a shortened week. **The two differences.** This corridor follows
   **quad-witching by two sessions**, so December-expiry dealer positioning has just rolled off — a
   structural reason for the corridor's tape to behave unlike November's, and a candidate explanation
   for leg 6 that this doc does not have the sample to test. And it sits in **the thinnest liquidity
   of the year**, not merely of the quarter. If the release slips to **12-23** as leg 2's fit
   suggests, it lands *inside* the five-print stack rather than the day before it — which changes its
   salience completely and changes the call not at all.

9. **The funding cliff is the one genuinely live conditional, and it is a structure, not a direction —
   SUPPORTED.** The CR signed **2026-09-02** funds agencies through **2026-12-11**; the tracked
   `cr-expiry-2026-12-11` and `government-funding-deadline-2026-12-11` are both `estimate` and both
   `high` impact. **Carried at secondary fidelity:** congress.gov H.R.6500 **403**'d again today
   (recorded in `probe-ref.blocked`), so this rests on the 11-24 and 09-29 siblings' independently
   sourced rows, not on a primary this session read. The structure is symmetric and worth stating
   before the fact: a lapse beginning **12-11** would still be running when the panel closes **12-16**,
   making this **the first sentiment reading taken inside it** — and if federal statistical agencies
   go dark, the 10-27 sibling's "promoted read" framing (a private survey filling a federal data
   blackout) revives for *this* print, having missed the November one. Averted, the panel captures the
   relief instead. **Neither branch is a trade** — both are reasons the December edition is worth
   *reading*, which is the only thing this series has ever been worth.

10. **Tracked-name sensitivity is the thinnest of the series — SUPPORTED.** `symbols: []`. Only
    **AAPL** and **AMZN** carry direct consumer exposure and neither reports anywhere near 12-22;
    both are inside leg 5's corrected null (p=0.5796, p=0.7871) and their December-slot ranges are
    unremarkable. A re-grep of `docs/plans/trade-playbooks.md` and
    [`multi-symbol-sweep.md`](../multi-symbol-sweep.md) for any macro- or sentiment-keyed playbook
    returns **0 hits** today, as it has for every sibling. The other seven names feel this only
    through the shared rate-path channel, which the **12-09** FOMC owns and this print post-dates.

### What the conditions support

**A refusal, a correction the calendar should *not* act on yet, and a reading order.** The refusal is
unchanged from the whole series and is load-bearing: **nothing is opened, closed or sized off this
print**, and the standing instruction for the corridor is to be **flat through 12-18 → 12-24**, the
thinnest liquidity of the year carrying quad-witching, a five-print Wednesday and a half day. What has
changed is the *reason*: the refusal here rests on `symbols: []`, zero macro-keyed playbooks and a
D-107 horizon — **not** on the sibling's measured quiet, which leg 5 shows was measured on days this
print does not sit on. The correction is legs 1–2: the id's date is a **window**, the best fit is
**12-23**, and the right response is to adopt the Board's own next-release line when it appears in
late November rather than to file a competing id now. The reading order when it lands: the **cut-off
date** first (it validates or breaks leg 3, on which legs 4 and 9 depend), the **Expectations** level
against the Board's own 80.0 threshold second, the **subcomponent split** third — the first look at
the consumer after the December FOMC — and the headline last.

### Honest limits

**The date is `estimate` and the rule behind it is fitted, not discovered** — five points, freedom over
the weekday set, and a post-hoc fit is the weakest evidential shape available; the window 12-21→12-23
is the part worth trusting. **Two December editions rest on wire datelines rather than the publisher's
own page**, because `CCI-Dec-2025` and `CCI-Dec-2021` returned HTTP 200 while serving the current
August 2026 edition — a silent substitution that a less suspicious session would have recorded as two
fabricated dates, which is why it is in `probe-ref.blocked` under its own status rather than folded in
with the 403s. **The 12-16 cut-off is three observations**, and two of the five editions state no
cut-off at all; leg 3 would be broken by a single December publishing a different one. **Leg 6 is n=5
and is reported, not tested** — it says the December slot is *unmeasured*, which is a weaker and more
honest claim than either "quiet" or "wide." **Leg 5 corrects a sibling's supporting claim, not its
verdict**, and the correction cuts in the direction of *less* signal, not more. **The CR facts are
secondary-sourced** after a repeat 403. **No December consensus exists and structurally will not**
(Conference Board publication restrictions), so there is no measurable surprise gap. And the **December
FOMC outcome, the CPI print and the funding outcome are all unknown at D-107** — legs 4 and 9 are about
what the panel will have *seen*, and no part of this doc depends on what any of them says.

## Stance & kill switches

**Stance (date `estimate`, ±1 day; not primary-verified).** Treat the December 2026 Conference Board
edition as a **medium-impact second-tier print that is regime information and never a trading event**.
**No position is opened, closed or sized off it**, and the standing instruction for the corridor is to
be **flat through 12-18 → 12-24**. Two things distinguish this stance from its four siblings'. First,
the refusal is **not** inherited from the series' measured null: leg 5 shows that null was computed on
the last Tuesday of December, which is FHFA's day and not this print's, and the five days that are
this print's slot lean *wider* at n=5 — so the honest position is that **this specific release day is
unmeasured**, and the stand-aside rests on there being nothing to act on rather than on proven quiet.
Second, the edition's information content is now pinned to a **fixed 12-16 field cut-off** rather than
to its uncertain release date: this is the **first Conference Board panel to close after the 12-09
FOMC, after the 12-10 CPI and across the 12-11 funding cliff**, and it reads the holiday season
retrospectively. Base case for the print itself (**Low** confidence — no consensus exists or will):
the December panel is dominated by the funding outcome and the post-FOMC rate path rather than by the
holiday season it nominally covers, and **Expectations stays below the Board's own 80.0 recession
threshold**, unbroken since February 2025 and at **68.2** in August. Date handling is explicit: the id
keeps **12-22**, the window is **12-21→12-23**, the fit says **12-23**, and the resolution is the
Board's own next-release line in late November — **not** a competing calendar id. Two predictions are
registered in
[`forward-tests/consumer-confidence-2026-12-22.md`](../forward-tests/consumer-confidence-2026-12-22.md).

**Kill switches:**

- **The Conference Board names a December 2026 date** — adopt it verbatim and rewrite every date-keyed
  line here. If it is **12-29**, legs 1–2 are wrong and the naive last-Tuesday rule was right all
  along despite five contrary editions. Registered as **FT-consumer-confidence-2026-12-22-1**.
- **The December 2026 edition states a cut-off other than 12-16** — leg 3 fails, and legs 4 and 9,
  which rest entirely on what the field window contains, need re-deriving from scratch.
- **The corrected n=68 set prints any of the seven instruments differing from baseline at p<0.05 on a
  re-run after 2026-12-31** — the null leg 5 preserved breaks, and the series' refusal needs a new
  foundation. Registered as **FT-consumer-confidence-2026-12-22-2**.
- **A December CB release day prints a SPY session range at or below the baseline median** — leg 6's
  wide-lean gets its sixth observation pointing the other way, and the "unmeasured" verdict resolves
  toward the inherited null rather than away from it.
- **A funding lapse begins 12-11 and is still running on 12-16** — this becomes the first sentiment
  read taken inside a lapse, and the 10-27 sibling's promoted-read framing revives for this print.
- **Expectations back above 80** — the Board's own recession-signal threshold, breached since February
  2025, clears; the late-cycle framing this whole series carries dies.
- **Expectations below ~62** — deterioration is accelerating, in the first panel to see the consumer
  after the December FOMC; escalate ahead of the banded pulse rather than waiting.
- **A macro- or sentiment-keyed playbook lands in `docs/plans/trade-playbooks.md`** — the "0 hits"
  premise under every stand-aside call here stops being true, and the calls need re-derivation against
  an actual playbook.

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-09-06 | D-107 | Initial research banked (above); **canonical `src/domain/market-events/consumer-confidence-2026-12-22.json` written this PR** after reading the one prior proposal (`proposals/consumer-confidence-2026-12-22.from-consumer-confidence-2026-11-24.json`), now inert. **Date stays `estimate` and its mechanism is REFUTED:** five sourced December editions — **2021-12-22 Wed · 2022-12-21 Wed · 2023-12-20 Wed · 2024-12-23 Mon · 2025-12-23 Tue** — are five-for-five off the publisher's stated last Tuesday and four-of-five not even Tuesdays, so the proposal's "fourth Tuesday" derivation fails. Best fit (latest Mon/Tue/Wed before Dec 24) → **2026-12-23**; robust claim is the window **12-21→12-23**; id keeps 12-22 as its middle. **No competing id filed** — one real print. **Cut-off is FIXED at Dec 16** (2021, 2024, 2025 all state it), not the 7–9 day floating lag derived from two points; lag varies 6/7/7. **Consequence:** panel runs ~12-01→12-16 on any date in the window, so it is the **first CB survey to close after FOMC 12-09, CPI 12-10 and the CR expiry 12-11**, and it reads the holiday season retrospectively — the mirror of the 11-24 sibling. **Sibling's n=68 null CORRECTED:** its set used the last Tuesday of December (**2021-12-28 · 2022-12-27 · 2023-12-26 · 2024-12-31 · 2025-12-30**, all FHFA days) and omitted the five actual CB days; pipeline first **reproduced the sibling's published figures to three decimals** (SPY 0.904/0.981 p=0.1843 vs its 0.1876; VIX 17.76), then re-ran corrected: SPY **0.942/0.978 p=0.5474**, QQQ **1.416/1.375** (*wider*), XLY 1.354/1.447 (0.3803), XRT 1.690/1.840 (0.2916), AMZN 2.188/2.272 (0.7871), AAPL 1.796/1.862 (0.5796), VIX 17.985/17.990 (0.7861). **Call survives (0 of 7 at p<0.05, p-values uniformly larger); the "all seven narrower" flourish does not.** **December slot is de-confounded but unmeasured:** the 5 CB December days run SPY ranges 1.130/1.232/1.705/1.293/0.633 (median **1.232 vs 0.978 baseline**, 4 of 5 wider), c2c +1.00/+1.50/−1.39/+0.60/+0.46; the holiday explanation fails its own test — Dec 21-24 sessions n=13 run SPY **0.985 vs 0.975, p=0.9587**. n=5, reported not tested. VIX: Dec CB days median **16.78 vs 17.99**; corridor 16.78/17.995 p=0.1153 — a cost observation only. Adjacency sweep — **peers:** n/a, `symbols: []`. **Macro surprises:** none new this session; CR signed **09-02** funding through **12-11** carried at secondary fidelity after congress.gov H.R.6500 **403**'d again (recorded in `probe-ref.blocked`). **Volatility regime:** VIX **14.53**, S&P **7,718.60**, SPY **770.19**, Brent **$96.28** (all 2026-09-04 closes) — baseline set. **Geopolitical:** unchanged from the 11-24 sibling; Brent elevated, pass-through belongs to nearer prints. **Event tape:** no December consensus exists or is publishable (CB publication restrictions). **Sourcing failure worth naming:** `CCI-Dec-2025` and `CCI-Dec-2021` returned **HTTP 200 serving the current August 2026 edition** — silent substitution, recorded as `200-SERVED-CURRENT-EDITION`; both dates rest on PRNewswire datelines instead. **No new dated adjacency found → no proposal filed** (all 16 corridor events already tracked). **Corridor:** ECB + housing starts + pending home sales + import/export 12-17 · **quad-witching opex** + BoJ + Japan CPI 12-18 · **this print 12-22** · PCE + durables + Q3 third GDP + new home sales + BoJ minutes **12-23** · half day 12-24 · closed 12-25 · **FHFA HPI 12-29** (the de-bundling). Two forward tests registered: **FT-consumer-confidence-2026-12-22-1/-2**. | — (stance set) | 2026-09-27 (medium, ≥31d band: every 21d) |
| 2026-11-22 | D-30 | **Full session (interval elapsed; first row since the 09-06 initial, a 77-day gap; band `medium:31+` → `medium:8+`, VIX 14.53 → 35.89); the call holds, nothing here is a trade.** **Date:** conference-board.org/topics/consumer-confidence fetched direct (HTTP 200, 333,785 B) still states *"The next release is Tuesday, November 24th at 10 AM ET"*, last-Tuesday sentence unchanged, December unnamed; FT-1 stays open, 12-22 stays `estimate` (±1 day, window 12-21→12-23). **Since 09-06 (read via siblings, not re-derived):** Sep headline 81.9 → Oct **91.7**, Expectations 63.6 → **72.6** (field Oct 1-21); UMich final **51.5** (11-20, expectations 52.9). 11-05 selloff, hot jobs, hot CPI; S&P 7,718.60 (09-04) → **6,910.39** (11-20, −8.6% from 11-13), VIX **35.89**, 10y 4.92%, 12-09 hike ~86% priced with a hold branch back (13.6%, [`fomc-2026-12-09`](fomc-2026-12-09.md), 11-22 row). **Sourcing:** Yahoo chart **429** from this runner on both hosts and stooq sits behind a JS challenge, so the tape above is the sibling ledgers' same-day closes, secondary, recorded in `probe-ref.blocked`. **What changed for THIS print:** its ~12-01→12-16 panel opens after the 11-20 break and spans the 12-09 FOMC, so it is the first CB read taken *after* the rout, not a pre-rout one as 11-24's is; leg 3's fixed 12-16 cut-off is untested until 11-24 states its own. FT-2's release-day range comparison will be read in a VIX-30s regime, not the 14-20 band the five December days were measured in, so FT-2 is harder to score cleanly, and no row is rewritten. **Funding (web search, secondary):** no deal or new stopgap found; 12-11 deadline pending, lame-duck Congress after Democratic midterm gains; the funding ledger's 11-21 row (Semafor, Fox, fetched) puts it at 7+ Democratic Senate votes needed, most expecting another CR, leadership race ends 12-01. Branch not yet resolved, kill switch for a lapse running on 12-16 not fired. **Peers:** none (`symbols: []`). **Consensus:** none (CB restrictions). **Sweep:** `--on-date=2026-12-22` lists 6 (this, steel imports, 5y TIPS, three UK ONS releases), all tracked; corridor now 34 ids (was 16), new ones are BoE 12-17, S&P rebalance 12-21, DPC lockup 12-21, BSP lockup 12-27, Treasury auctions and UK items, all already calendar entries; strong: opex 12-18, PCE 12-23. Nothing dated and un-tracked, so no proposal; nothing past the horizon worth noting. `conviction-proposals.mjs --event` and `intents.mjs --event` both printed `[]`. No forward test added (FT-1/2 cover it). | — (stance holds; stand aside, flat through 12-18 → 12-24) | 2026-11-29 (medium, band `medium:8+`: every 7d) |
| 2026-11-29 | D-23 | **Full session (interval elapsed; screen-material on `vix-regime-change:-12.1pt`, 35.89 → 23.81; the call holds, nothing here is a trade).** **Date — CONFIRMED (`CB:`):** conference-board.org/topics/consumer-confidence fetched direct (HTTP 200 after a 301, 333,489 B) now says *"The next release is Tuesday, December 22nd at 10 AM ET."* — kill switch 1 resolved: the id's 12-22 stands and the best-fit 12-23 was wrong by a day; `src/domain/market-events/consumer-confidence-2026-12-22.json` flips `estimate` → `confirmed` in this PR (the 11-24 close-out left that flip to this id). **FT-1** (window 12-21→12-23) is inside its prediction but stays open: a schedule is not the publication, score-by 2027-01-05. **Sibling print (11-24, 11-25 close-out):** headline **103.3** (+11.4), Expectations **83.6** (back over 80), field **Nov 1–17**, so the Nov cut-off was a Tuesday 7 days before release; leg 3's Dec 16 (6 days) is still unstated and untested. SPY range on 11-24 **1.229%** at VIX 26 (FT-1 sibling pass), which makes this event's FT-2 range bar (>0.978%) easier to clear in a VIX-20s regime, not a stronger test; no row is rewritten. **Tape (Yahoo direct, 11-27 close):** VIX **23.81** (28.29 on 11-25), S&P 500 **7,297.49** (7,182.78 on 11-25; 6,910.39 low on 11-20); hike for 12-09 ~99.8% priced on 11-24 ([`fomc-2026-12-09`](fomc-2026-12-09.md), secondary). Funding: no deal found by the 11-24 funding row; 12-11 pending. **Peers:** none (`symbols: []`). **Consensus:** none (CB restrictions). **Sweep:** `--on-date=2026-12-22` lists 6, all tracked; corridor 33 ids, strong: opex 12-18, PCE 12-23; nothing new, nothing past the horizon worth noting, no proposal. `conviction-proposals.mjs --event` and `intents.mjs --event` both `[]`. | — (stance holds; stand aside, flat through 12-18 → 12-24; date now confirmed) | 2026-12-06 (medium, band `medium:8+`: every 7d) |
| 2026-12-06 | D-16 | **Deterministic screen (no Claude session).** Readings — VIX 21.7 (-2.1pt since last), band unchanged (medium:8+), 34 adjacent event(s) tracked, new in corridor since last pulse: `richmond-fed-business-surveys-2026-12-22` (recorded, not assessed). Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-13 |
| 2026-12-13 | D-9 | **Deterministic screen (no Claude session).** Readings — VIX 23.3 (+1.6pt since last), band unchanged (medium:8+), 34 adjacent event(s) tracked. Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-20 |
| 2026-12-15 | D-7 | **Full session (interval elapsed; band `medium:8+`, 7d; the call holds, nothing here is a trade).** **Date:** conference-board.org/topics/consumer-confidence fetched direct (HTTP 200, 333,616 B) still says *"The next release is Tuesday, December 22nd at 10 AM ET."* (`CB:` confirmed unchanged); it states only the **November** cutoff (Nov 17), no December one, so leg 3's fixed Dec 16 cut-off stays untested and FT-1/-2 stay open. **Since 11-29 (secondary via sibling ledgers, re-read):** UMich Dec prelim **55.7** (12-04, interviews Nov 17-Dec 1); FOMC 12-09 hiked 25bp to **4.00-4.25%**, 12-0, 2027 median +50bp to 4.6; CPI 12-10 in line (core +0.2% m/m) yet S&P **-2.91%** and VIX 20.73 → **26.23** on AI-financing fears; funding: House 344-74 (12-09), Senate passed the stopgap through **2027-03-19** on 12-11 (82-14 in the NPR/Bloomberg Government reads; the cloture vote was 85-14), signature not confirmed by anything read, so no lapse in the 12-01→12-16 window as far as found. **Tape (Yahoo closes):** VIX **24.61** (12-14; 23.25 on 12-11), S&P 500 **6,984.58** (7,066.17 on 12-11, 7,258.07 on 12-09), SPY **697.43**. So the panel field window (~12-01→12-16) spans a hike, a -4% two-day slide and a resolved funding cliff; FT-2's range bar (>0.978%) is again read in a VIX-mid-20s regime, no row rewritten. **Peers:** none (`symbols: []`). **Consensus:** none (CB restrictions). **Sweep:** `--on-date=2026-12-22` lists 7, all tracked; corridor 34 ids, strong: opex 12-18, PCE 12-23. **Proposed (1):** `umich-sentiment-final-2026-12-18` (UMich release-dates PDF read direct: *"December 18 / December Final"*), `estimate`, low, D-3, inside the horizon. Nothing past the horizon worth noting. `conviction-proposals.mjs --event` and `intents.mjs --event` both `[]`. No forward test added (FT-1/2 cover it). | — (stance holds; stand aside, flat through 12-18 → 12-24) | 2026-12-22 (release day; medium, band `medium:8+`: every 7d) |
| 2026-12-17 | D-5 | **Full session (interval elapsed; band `medium:8+` → `medium:0+`, 2d; the call holds, nothing here is a trade).** **Date:** conference-board.org/topics/consumer-confidence fetched direct (HTTP 200, 332,778 B) still says *"The next release is Tuesday, December 22nd at 10 AM ET."* (`CB:` unchanged); it states only the November cutoff (Nov 17), no December one, so leg 3's 12-16 cut-off stays untested and FT-1/-2 stay open. **Since 12-15:** funding closed out — Trump signed the stopgap **12-12**, agencies funded through **2027-03-19** (secondary, several outlets), so no lapse touched the 12-01→12-16 panel and the "signature not confirmed" gap in the last row is shut. Retail sales (12-16, secondary): headline flat at $748.7B, ex-gas +0.5%, control +0.7%. **Tape (Yahoo closes):** VIX **23.77** (12-16; 25.40 on 12-15), SPY **696.15** (+1.10% on 12-16; 688.57 on 12-15), S&P 500 6,893.46 (12-15), 10y **4.89%**. FT-2's range bar (>0.978%) is again read in a VIX-20s regime, no row rewritten. **Peers:** none (`symbols: []`). **Consensus:** none (CB restrictions). **Sweep:** `--on-date=2026-12-22` lists 7, all tracked; `umich-sentiment-final-2026-12-18` (my 12-15 proposal) already canonical; no new proposal, nothing past the horizon worth noting. `conviction-proposals.mjs --event` and `intents.mjs --event` both `[]`. No forward test added (FT-1/2 cover it). | — (stance holds; stand aside, flat through 12-18 → 12-24) | 2026-12-19 (medium, band `medium:0+`: every 2d) |
| 2026-12-17 | D-5 | **Full session (interval elapsed; band `medium:8+` → `medium:0+`, 2d; the call holds, nothing here is a trade).** **Date:** conference-board.org/topics/consumer-confidence fetched direct (HTTP 200, 332,766 B) still says *"The next release is Tuesday, December 22nd at 10 AM ET."* (`CB:` unchanged); one aggregator calendar (financecalendar.com) shows 12-29 as "unconfirmed", outranked by the primary and not acted on. Page states only the Nov 17 cutoff, so the Dec 16 cut-off stays untested; FT-1/-2 open. **Tape (Yahoo closes):** VIX 25.40 (12-15) → **23.77** (12-16); SPY 688.57 → **696.15** (+1.1%), S&P 6,893.46 on 12-15 (12-16 close not served). The 12-01→12-16 panel closes after a -5% slide and a partial rebound; FT-2's range bar is read in a VIX-mid-20s regime, no row rewritten. **Peers:** none (`symbols: []`). **Consensus:** none published (CB restrictions). **Sweep:** `--on-date=2026-12-22` lists 7, all tracked; corridor now 36 ids, new since 12-15: `mu-2026-12-16-print` and `umich-sentiment-final-2026-12-18` (my 12-15 proposal, loaded); strong: opex 12-18, PCE 12-23. Nothing dated and un-tracked, so no proposal. `conviction-proposals.mjs --event` and `intents.mjs --event` both `[]`. No forward test added. | — (stance holds; stand aside, flat through 12-18 → 12-24) | 2026-12-19 (medium, band `medium:0+`: every 2d) |
| 2026-12-19 | D-3 | **Full session (interval elapsed; band `medium:0+`, 2d; the call holds, nothing here is a trade).** **Date:** conference-board.org/topics/consumer-confidence fetched direct (HTTP 200, 332,723 B) still says *"The next release is Tuesday, December 22nd at 10 AM ET."* (`CB:` unchanged); it states only the Nov 17 cutoff, no December one, so the 12-16 cut-off stays untested; FT-1/-2 open. **Regime shift since 12-17 row (Yahoo closes, 12-18):** VIX **23.77 → 17.39** (-6.4pt, via 20.38 on 12-17); SPY **696.15 → 727.39** (+3.30% on 12-17, +1.15% on 12-18); S&P 500 6,974.08 → **7,301.33**. Cause not verified (two searches found no 12-17/18 recap; MU printed after the 12-17 close, reaction unread). For THIS print the panel closed 12-16, before the rebound, so the sentiment read predates a +4.7% two-day rally; FT-2's range bar (>0.978%) now faces a VIX-high-teens regime closer to the 14-20 band it was measured in. No row rewritten. **Peers:** none (`symbols: []`). **Consensus:** none (CB restrictions). **Sweep:** `--on-date=2026-12-22` lists 7, all tracked; corridor unchanged, strong: opex 12-18 (passed), PCE 12-23; nothing new, nothing past the horizon worth noting, no proposal. `conviction-proposals.mjs --event` and `intents.mjs --event` both `[]`. No forward test added. | — (stance holds; stand aside, flat through 12-18 → 12-24) | 2026-12-21 (medium, band `medium:0+`: every 2d) |
| 2026-12-27 | D+5 | **Close-out (`event-passed-unscored`); `## Outcome` filled below from fresh Board text and Yahoo bars.** Released **12-22** (page: *"Updated: Tuesday, December 22, 2026"*): headline **92.2** (−10.2 from Nov revised 102.4), Present Situation 119.9, Expectations **73.8** (back under 80), cut-off **Dec 16** (kill switch not fired, leg 3 supported on 4 editions). SPY release-day range **0.619%** (below the 0.978% baseline, which is FT-2's range kill switch; December CB days now 6, 4 of 6 wider); 10:00 ET bar −0.11%. FT-1/-2 stay open to their score-by (2027-01-05 / 01-15). Next print **01-26**. **Sweep:** `--on-date=2026-12-23` lists 5, all tracked; nothing dated and un-tracked, so no proposal. | — (stance held; stand aside; assessment closed) | none; scanner re-opens 2027-01-05 (FT-1) |

**Rules.** Rows append only — editing a past row is falsification. Keep a row terse (the lint
notes any row past ~1,200 chars): it is a note to the next session, not an essay, and a stance
*change* earns its sentence in the Stance section with the row as its receipt. The adjacency sweep (peer
prints · macro surprises · VIX regime · geopolitical · event tape; see EVENT-RESEARCH.md) runs in
every row; a dated adjacent event found gets proposed as a new
`src/domain/market-events/proposals/<id>.from-consumer-confidence-2026-12-22.json` (`status: "estimate"`)
in the same PR — your own file, never another event's canonical one (#1717). Close-out fills
`## Outcome` below from re-run instrument data (cache busted first), never from memory — after which
this doc goes quiet.

## Outcome

**Close-out (2026-12-27, D+5; dispatched `event-passed-unscored` after the scanner's 12-21 due date).**
`symbols: []`, so macro-print mode: no `earnings-cycle` / `intraday-edges` target. The instrument cache
was busted per the lane's contract (`rm -rf node_modules/.cache/earnings-cycle
node_modules/.cache/intraday-edges`) and release and tape were re-fetched fresh today. Primary:
conference-board.org/topics/consumer-confidence fetched direct 2026-12-27 (HTTP 200, 332,906 B), headed
*"US Consumer Confidence Retreated in December,"* `Updated: Tuesday, December 22, 2026`. Tape: Yahoo
daily and 5m bars, direct.

**What printed: a retreat that gave back nearly all of November's surge, on a stand-aside ledger.**
Headline **92.2**, **−10.2** from November **revised down to 102.4** (first printed 103.3); Present
Situation **119.9** (−11.4); Expectations **73.8** (−9.2, so back under the Board's 80.0
recession-signal line it had cleared at 83.6 in November). Survey period **Dec 1–16**; *"The cutoff
date for the preliminary results was December 16."* The Board: *"Consumer confidence nearly reversed the
upswing seen in November… probably reflected equity market losses, higher interest rates signaled by
the Fed, persistent inflation, and perceptions of weakening"* labor conditions. Current business
conditions **+2.1%** (−3.0pp), jobs plentiful minus hard-to-get **+5.9%** (−6.3pp), net expected
business conditions **−2.2%** (−4.7pp), net expected labor market **−9.1%** (−7.1pp), net expected
household income steady at **+6.2%**. No consensus is in the Board's text (CB publication
restrictions), so the size of the miss against the Street is **not stated**; −10.2 is against the
prior print only. Next release per the same page: ***"Tuesday, January 26th at 10 AM ET."***

**Release-day tape (Yahoo, 2026-12-22).** SPY session range **0.619%** (close to close **−0.38%**,
731.48 → 728.70); the 10:00 ET 5m bar moved **−0.11%** and the next bar **−0.04%**; S&P 500
7,349.16 → **7,318.07** (−0.42%); VIX **17.35** (17.00 the session before); 10y **5.01%** (5.01% the
session before). No dated source attributes the day's move to this release, and none was searched for
beyond the Board's own text. The 12-23 five-print Wednesday then ran SPY range **1.082%** and the S&P
**+0.82%** (7,318.07 → 7,378.44): the stack, not this print, was the larger day.

**Scoring the standing calls.**

- **FT-consumer-confidence-2026-12-22-1: leading evidence, left open on purpose; scores 2027-01-05.**
  Its date prediction held: released **12-22**, inside the registered 12-21→12-23 window and **not**
  the naive last Tuesday 12-29. Its "single most likely date" **12-23 was wrong by a day** (12-22 was a
  Tuesday), and the post-hoc "latest Mon/Tue/Wed strictly before 12-24" rule, fitted to five points
  with freedom over the weekday set, **missed on its first out-of-sample point**. The weekday count is
  now 2 Tuesdays in 6 Decembers. The row's Score-by is 2027-01-05, so the Outcome cell stays as it is;
  the scanner re-opens it then.
- **FT-consumer-confidence-2026-12-22-2: one conjunct decided against it, not scored; scores
  2027-01-15.** The prediction is a conjunction. Its range leg: SPY on the release day printed
  **0.619%**, **below** the registered 0.978% baseline median, which is the row's own kill switch (so
  the December CB days are now 6, with **4 of 6** above baseline, median **1.181%** against 0.978%,
  still n=6 and untestable; the 5-of-6 the row hoped for cannot happen). This run's baseline
  (1,437 SPY sessions, 2020-12-01 → 2026-09-05) has median 0.973%, the same side. Its p-value leg (the
  corrected 68-day set re-run after 2026-12-31) has not been run and cannot be yet. Left open because
  the row says to score after 2027-01-15; the range conjunct is recorded here so that session does not
  have to rediscover it.
- **Stance, stand aside and flat through 12-18 → 12-24: nothing to score.** No position, trade or
  sizing existed (`symbols: []`; no sentiment-keyed playbook, re-grepped 2026-09-06).
- **Kill switches.** *A different release date (12-29):* did not fire. *A cut-off other than 12-16:*
  did **not** fire, so leg 3 is now **supported on four editions** (2021, 2024, 2025, 2026 all state
  Dec 16; lag 6 days this year). *A funding lapse running on 12-16:* did not fire (stopgap signed
  12-12 per the 12-17 row). *Expectations back above 80:* did not fire (73.8). *Expectations below
  ~62:* did not fire. *A macro/sentiment-keyed playbook lands in `trade-playbooks.md`:* not re-checked
  in this session; none was filed against this event.

**Cross-reads.** The 12-22 panel closed **12-16**, the day SPY was 696.15, before the 12-17/12-18
rebound (VIX 23.77 → 17.39), so it read a consumer at the bottom of the December slide. The 11-24
close-out's "first read of a post-rout mood" was this print, and it read as **mean reversion, not
continuation**: November's +11.4 became −10.2, which fits the one-month rebound-base framing the 11-24
ledger carried forward. UMich December final (12-18) was not re-read here.

**What to carry forward.** (1) The December date rule: two points off the Board's own stated line
beat any fitted weekday rule; adopt the Board's next-release line when it appears. (2) The 12-16
cut-off is a fixed December calendar date; four editions agree. (3) The next CB print is **01-26**
(`consumer-confidence-2027-01-26`, already calendar-tracked), and the 12-29 id
`consumer-confidence-2026-12-29` sits in the calendar from a date the Board never published; its owner
decides that, not this ledger. (4) The release-day SPY range, 0.619%, is the quietest of the six
December CB days and the only one below baseline.

**Last assessed:** 2026-11-22
<!-- probe-ref: {"symbols":{},"vix":35.89,"daysBand":"medium:8+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-minutes-2026-12-23","bsp-lockup-expiry-2026-12-27","christmas-eve-half-day-2026-12-24","christmas-market-closure-2026-12-25","dpc-lockup-expiry-2026-12-21","durable-goods-2026-12-23","ecb-decision-2026-12-17","gdp-q3-2026-third-2026-12-23","housing-starts-2026-12-17","import-export-prices-2026-12-17","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","japan-cpi-tokyo-flash-2026-12-25","jgb-20y-auction-2026-12-17","new-home-sales-2026-12-23","opex-2026-12-18","pce-2026-12-23","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","puct-batch-zero-report-open-meeting-2026-12-17","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","treasury-20y-bond-2026-12-23","treasury-2y-frn-2026-12-23","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","treasury-coupon-announcement-2026-12-24","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18"],"adjacentStrongIds":["opex-2026-12-18","pce-2026-12-23"],"screenStreak":0,"blocked":[{"url":"https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX","status":"429","at":"2026-11-22"},{"url":"https://query2.finance.yahoo.com/v8/finance/chart/%5EVIX","status":"429","at":"2026-11-22"},{"url":"https://stooq.com/q/d/l/?s=^vix&i=d","status":"JS-CHALLENGE","at":"2026-11-22"}]} -->

**Last assessed:** 2026-11-29
<!-- probe-ref: {"symbols":{},"vix":23.81,"daysBand":"medium:8+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-minutes-2026-12-23","christmas-eve-half-day-2026-12-24","christmas-market-closure-2026-12-25","dpc-lockup-expiry-2026-12-21","durable-goods-2026-12-23","ecb-decision-2026-12-17","gdp-q3-2026-third-2026-12-23","housing-starts-2026-12-17","import-export-prices-2026-12-17","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","japan-cpi-tokyo-flash-2026-12-25","jgb-20y-auction-2026-12-17","new-home-sales-2026-12-23","opex-2026-12-18","pce-2026-12-23","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","puct-batch-zero-report-open-meeting-2026-12-17","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","treasury-20y-bond-2026-12-23","treasury-2y-frn-2026-12-23","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","treasury-coupon-announcement-2026-12-24","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18"],"adjacentStrongIds":["opex-2026-12-18","pce-2026-12-23"],"screenStreak":0} -->

**Last assessed:** 2026-12-06
<!-- probe-ref: {"symbols":{},"vix":21.67,"daysBand":"medium:8+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-minutes-2026-12-23","christmas-eve-half-day-2026-12-24","christmas-market-closure-2026-12-25","dpc-lockup-expiry-2026-12-21","durable-goods-2026-12-23","ecb-decision-2026-12-17","gdp-q3-2026-third-2026-12-23","housing-starts-2026-12-17","import-export-prices-2026-12-17","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","japan-cpi-tokyo-flash-2026-12-25","jgb-20y-auction-2026-12-17","new-home-sales-2026-12-23","opex-2026-12-18","pce-2026-12-23","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","puct-batch-zero-report-open-meeting-2026-12-17","richmond-fed-business-surveys-2026-12-22","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","treasury-20y-bond-2026-12-23","treasury-2y-frn-2026-12-23","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","treasury-coupon-announcement-2026-12-24","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18"],"adjacentStrongIds":["opex-2026-12-18","pce-2026-12-23"],"screenStreak":1} -->

**Last assessed:** 2026-12-13
<!-- probe-ref: {"symbols":{},"vix":23.25,"daysBand":"medium:8+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-minutes-2026-12-23","christmas-eve-half-day-2026-12-24","christmas-market-closure-2026-12-25","dpc-lockup-expiry-2026-12-21","durable-goods-2026-12-23","ecb-decision-2026-12-17","gdp-q3-2026-third-2026-12-23","housing-starts-2026-12-17","import-export-prices-2026-12-17","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","japan-cpi-tokyo-flash-2026-12-25","jgb-20y-auction-2026-12-17","new-home-sales-2026-12-23","opex-2026-12-18","pce-2026-12-23","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","puct-batch-zero-report-open-meeting-2026-12-17","richmond-fed-business-surveys-2026-12-22","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","treasury-20y-bond-2026-12-23","treasury-2y-frn-2026-12-23","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","treasury-coupon-announcement-2026-12-24","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18"],"adjacentStrongIds":["opex-2026-12-18","pce-2026-12-23"],"screenStreak":2} -->

**Last assessed:** 2026-12-15
<!-- probe-ref: {"symbols":{},"vix":24.61,"daysBand":"medium:8+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-minutes-2026-12-23","christmas-eve-half-day-2026-12-24","christmas-market-closure-2026-12-25","dpc-lockup-expiry-2026-12-21","durable-goods-2026-12-23","ecb-decision-2026-12-17","gdp-q3-2026-third-2026-12-23","housing-starts-2026-12-17","import-export-prices-2026-12-17","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","japan-cpi-tokyo-flash-2026-12-25","jgb-20y-auction-2026-12-17","new-home-sales-2026-12-23","opex-2026-12-18","pce-2026-12-23","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","puct-batch-zero-report-open-meeting-2026-12-17","richmond-fed-business-surveys-2026-12-22","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","treasury-20y-bond-2026-12-23","treasury-2y-frn-2026-12-23","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","treasury-coupon-announcement-2026-12-24","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18"],"adjacentStrongIds":["opex-2026-12-18","pce-2026-12-23"],"screenStreak":0} -->

**Last assessed:** 2026-12-17
<!-- probe-ref: {"symbols":{},"vix":23.77,"daysBand":"medium:0+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-minutes-2026-12-23","christmas-eve-half-day-2026-12-24","christmas-market-closure-2026-12-25","dpc-lockup-expiry-2026-12-21","durable-goods-2026-12-23","ecb-decision-2026-12-17","gdp-q3-2026-third-2026-12-23","housing-starts-2026-12-17","import-export-prices-2026-12-17","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","japan-cpi-tokyo-flash-2026-12-25","jgb-20y-auction-2026-12-17","mu-2026-12-16-print","new-home-sales-2026-12-23","opex-2026-12-18","pce-2026-12-23","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","puct-batch-zero-report-open-meeting-2026-12-17","richmond-fed-business-surveys-2026-12-22","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","treasury-20y-bond-2026-12-23","treasury-2y-frn-2026-12-23","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","treasury-coupon-announcement-2026-12-24","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18","umich-sentiment-final-2026-12-18"],"adjacentStrongIds":["opex-2026-12-18","pce-2026-12-23"],"screenStreak":0} -->

**Last assessed:** 2026-12-17
<!-- probe-ref: {"symbols":{},"vix":23.77,"daysBand":"medium:0+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-minutes-2026-12-23","christmas-eve-half-day-2026-12-24","christmas-market-closure-2026-12-25","dpc-lockup-expiry-2026-12-21","durable-goods-2026-12-23","ecb-decision-2026-12-17","gdp-q3-2026-third-2026-12-23","housing-starts-2026-12-17","import-export-prices-2026-12-17","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","japan-cpi-tokyo-flash-2026-12-25","jgb-20y-auction-2026-12-17","mu-2026-12-16-print","new-home-sales-2026-12-23","opex-2026-12-18","pce-2026-12-23","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","puct-batch-zero-report-open-meeting-2026-12-17","richmond-fed-business-surveys-2026-12-22","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","treasury-20y-bond-2026-12-23","treasury-2y-frn-2026-12-23","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","treasury-coupon-announcement-2026-12-24","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18","umich-sentiment-final-2026-12-18"],"adjacentStrongIds":["opex-2026-12-18","pce-2026-12-23"],"screenStreak":0} -->

**Last assessed:** 2026-12-19
<!-- probe-ref: {"symbols":{},"vix":17.39,"daysBand":"medium:0+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-minutes-2026-12-23","christmas-eve-half-day-2026-12-24","christmas-market-closure-2026-12-25","dpc-lockup-expiry-2026-12-21","durable-goods-2026-12-23","ecb-decision-2026-12-17","gdp-q3-2026-third-2026-12-23","housing-starts-2026-12-17","import-export-prices-2026-12-17","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","japan-cpi-tokyo-flash-2026-12-25","jgb-20y-auction-2026-12-17","mu-2026-12-16-print","new-home-sales-2026-12-23","opex-2026-12-18","pce-2026-12-23","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","puct-batch-zero-report-open-meeting-2026-12-17","richmond-fed-business-surveys-2026-12-22","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","treasury-20y-bond-2026-12-23","treasury-2y-frn-2026-12-23","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","treasury-coupon-announcement-2026-12-24","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18","umich-sentiment-final-2026-12-18"],"adjacentStrongIds":["opex-2026-12-18","pce-2026-12-23"],"screenStreak":0} -->

**Last assessed:** 2026-12-27
<!-- probe-ref: {"symbols":{},"vix":14.82,"daysBand":"medium:0+","adjacentIds":["boe-decision-2026-12-17","boj-decision-2026-12-18","boj-minutes-2026-12-23","christmas-eve-half-day-2026-12-24","christmas-market-closure-2026-12-25","dpc-lockup-expiry-2026-12-21","durable-goods-2026-12-23","ecb-decision-2026-12-17","gdp-q3-2026-third-2026-12-23","housing-starts-2026-12-17","import-export-prices-2026-12-17","intl-transactions-q3-2026-12-18","japan-cpi-2026-12-18","japan-cpi-tokyo-flash-2026-12-25","jgb-20y-auction-2026-12-17","mu-2026-12-16-print","new-home-sales-2026-12-23","opex-2026-12-18","pce-2026-12-23","pending-home-sales-2026-12-17","philly-fed-mfg-2026-12-17","puct-batch-zero-report-open-meeting-2026-12-17","richmond-fed-business-surveys-2026-12-22","sp-quarterly-rebalance-effective-2026-12-21","steel-imports-preliminary-2026-12-22","treasury-20y-bond-2026-12-23","treasury-2y-frn-2026-12-23","treasury-5y-tips-2026-12-22","treasury-coupon-announcement-2026-12-17","treasury-coupon-announcement-2026-12-24","uk-balance-of-payments-2026-12-22","uk-consumer-confidence-2026-12-18","uk-public-sector-finances-2026-12-22","uk-quarterly-national-accounts-2026-12-22","uk-retail-sales-2026-12-18","umich-sentiment-final-2026-12-18"],"adjacentStrongIds":["opex-2026-12-18","pce-2026-12-23"],"screenStreak":0} -->
