# Treasury December coupon announcement (3-Year new issue + 10-Year and 30-Year reopenings + three bills) — treasury-coupon-announcement-2026-12-03

**Kind:** rates · **Date:** 2026-12-03 (estimate, EST: treasury.gov Tentative Schedule of Treasury Auctions PDF, re-fetched by plain curl 2026-09-09, HTTP 200, 17,195 bytes, `CreationDate` 2026-08-04, text layer inflated per page and rows rebuilt from `Tm` coordinates — SIX page-3 rows carry announce date `Thursday, December 03, 2026`; stays `estimate` because a tentative schedule is tentative by construction and this lane may not self-confirm an event discovered in-sweep) · **Impact:** medium
**Last assessed:** 2026-09-09
<!-- probe-ref: {"symbols":{},"vix":15.72,"daysBand":"medium:31+","adjacentIds":["adp-employment-2026-12-02","aws-reinvent-2026","chicago-pmi-2026-11-30","construction-spending-2026-12-01","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","eia-steo-2026-12-08","fomc-blackout-start-2026-11-28","georgia-senate-runoff-2026-12-01","intl-trade-full-report-2026-12-08","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-balance-of-payments-2026-12-08","jobs-2026-12-04","jolts-2026-12-01","m3-full-report-2026-12-03","msft-annual-meeting-2026-12-08","pjm-reliability-backstop-results-2026-12-02","productivity-costs-q3-revised-2026-12-08","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sp-rebalance-proforma-2026-12-04","treasury-10y-note-2026-12-08","treasury-3y-note-2026-12-07"],"screenStreak":0,"blocked":[]} -->

## At a glance

**TL;DR.** **The proposal that created this event named the wrong sizes, and fixing that is this
document's job.** It wrote *"Expect $58B/$42B/$25B"* — those are the **new-issue** sizes. The
tentative schedule flags the December 10-Year and 30-Year with **`R`**: they are **reopenings**, and
in the modern grid a reopening runs below its own new issue, **$39B for 21 consecutive 10-Year
reopenings since 2024-03-12** and **$22B for 21 consecutive 30-Year reopenings since 2024-03-13**,
zero deviations in either (`auctions_query`, pulled this session). The correct expectation is
**$58B / $39B / $22B**, and Treasury's own August refunding table displays that split twice. Second
correction: **six securities, not three** — the 13-Week, 26-Week and 6-Week bills carry the same
`Thursday, December 03, 2026` announce date. What that leaves is the calendar's **most
information-free coupon announcement**, and it is measured rather than asserted: the two prior
Decembers (**2024-12-05** and **2025-12-04**) are exact six-security twins, and the 2025 one printed
**every single number unchanged** from the week before it. The **only** leg that has ever moved at a
December announcement is the **6-week bill** — cut $5B in 2024, unmoved in 2025, so **1 of 2**. Date
is `estimate`, `symbols: []`, no house playbook is rates-keyed. Nothing here is a trade.

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today (2026-09-09, D-85) | **Stand aside** | High | Nothing dated between now and **2026-11-04** can reach any number this event publishes. `sb0590` (re-read this session, HTTP 200) ends its size table at **Oct-26** and states in writing *"The next quarterly refunding announcement will take place on Wednesday, November 4, 2026"* — that statement sets the December sizes **29 days** before 12-03 publishes them. Treasury's press index carries nothing issuance-related since 08-05; its newest item, **2026-09-08**, is an Iran sanctions action. | Treasury running an off-cycle coupon-size change or a CMB **before 2026-11-04** — 2026 has seen exactly **one** CMB in 301 auctions (2026-05-21, 27-Day, $25B) and no coupon change at all |
| This week | **Stand aside — this event has no channel open** | High | The **09-10** announcement in this corridor sits inside `sb0590`'s published Sep-26 row (`69 58 70 44 39 13 22 28`); it carries no December information. The next document that does is 56 days out. | The **2026-09-10** or **2026-09-17** announcement printing a size off `sb0590`'s published rows — the grid would be broken 84 days before this event reads it |
| This month | **Watch the October bill ramp, and the 10-15 / 10-22 announcements — don't act** | Medium | `sb0590` pre-announces *"In October, Treasury anticipates increasing auction sizes across the bill curve"*, and the December short-bill taper starts from wherever that ramp ends. 10-15 and 10-22 are the **last two** announcements `sb0590` covers, so a deviation there is the earliest dated tell the coupon path is turning. | Either October announcement printing a coupon size off `sb0590`'s Oct-26 row (`69 58 70 44 39 13 22 30`) — this doc's coupon calls get re-derived, not patched |
| This quarter | **Read 12-03 as a scheduled nil on five of six legs — and correct any doc still carrying $42B/$25B for December** | High on the coupons, low on the 6-week | Five legs are pinned by base rates with no deviation (3Y $58B ×30, 10Y R $39B ×21, 30Y R $22B ×21, 13-week and 26-week flat through **both** prior Decembers). The **6-week** is the one live number and its base rate is a coin flip. | The **2026-11-04** refunding publishing a Dec-26 **10-Year cell other than 39 or 30-Year cell other than 22** — the first nominal coupon size change since April 2024, and it kills [`FT-…-12-03-1`](../forward-tests/treasury-coupon-announcement-2026-12-03.md) 29 days before the announcement it predicts |

**Signals & conditions** — the buy/sell/hold triggers:

- **Never a directional bet on an announcement.** `symbols: []`, date `estimate`, no rates-keyed house playbook.
- **The correction, quotable with its base rate:** December's 10-Year and 30-Year are **reopenings** —
  **$39B** (21/21 since 2024-03-12) and **$22B** (21/21 since 2024-03-13), not $42B/$25B.
- **The 3-Year is the only genuinely new CUSIP.** It is a new issue every month (`reopening: "No"` on
  all 45 rows since 2023); the 10-Year and 30-Year reopen the **November refunding's own** securities.
- **The 6-week bill is the only number that can carry information**, and its direction is down into the
  **December 15 corporate tax date**: 2024 ran 80 → 75 → 70 → 65 across the December announcements;
  2025 cut 95 → 85 → 75 in late November and then held flat through 12-30.
- **13-week and 26-week are pinned, 2 of 2 prior Decembers** — $81B/$72B flat through December 2024,
  $86B/$77B flat for twelve straight auctions through 2025-12-29. Currently $92B/$79B since 2026-06-29.
- **The FOMC straddle is structurally rare and measurably inert.** Only **3 of 45** coupon blocks since
  2023-01 were straddled by an FOMC decision (2 of them SEP meetings); the three 30-Year legs that
  auctioned the day after scored **+1.45σ, −0.88σ, −1.78σ** on bid-to-cover. No signal — see leg 6.
- **2026-11-04 is the whole risk, and it is one date.** Borrowing estimates **11-02**, refunding **11-04**.
- **Watch (dated):** announcements **09-10** · **10-15** · **10-22** · bills-only **10-29** · borrowing
  estimates **11-02** · **refunding 11-04 (the Dec-26 row appears here)** · Nov announcements **11-12**
  and **11-19** · Thanksgiving-shifted bill announcement **11-25** · **this announcement 12-03** ·
  3Y **12-07** · 10Y **12-08** · **FOMC + SEP 12-09** · 30Y **12-10** · **CR expiry 12-11**.

## Initial research

### The question, plainly

This event reached the calendar as a proposal written by another lane, and that proposal ends with a
number: *"Expect $58B/$42B/$25B."* The same paragraph correctly records that the schedule marks the
10-Year and 30-Year with `R`. Those two facts contradict each other, because a reopening and a new
issue have never been the same size in the modern grid. So the question this document has to answer
first is not *what will 12-03 say* but **which of the proposal's two halves is right** — and then, once
that is settled, the question the series actually cares about: *given that the 2026-11-04 refunding
publishes these numbers 29 days early, is anything left in this release at all?*

**One-line verdict:** the `R` flags are right and the numbers are wrong — **$58B / $39B / $22B** —
and once corrected, 12-03 is the **most information-free announcement in the series**, with exactly
one live number in it (the 6-week bill) and exactly one genuinely-unknowable field (the 3-Year CUSIP).

### Method

Rates mode per [`EVENT-RESEARCH.md`](../../process/EVENT-RESEARCH.md). `symbols: []`, so no
symbol-keyed instrument applies — `earnings-cycle.mjs` and `intraday-edges.mjs` have no target and the
mandated cache bust has nothing to bust (recorded rather than skipped silently). This event existed
only as `proposals/treasury-coupon-announcement-2026-12-03.from-treasury-3y-note-2026-12-07.json`
(2026-09-09); that single proposal was read in full first, and this session writes the canonical
`src/domain/market-events/treasury-coupon-announcement-2026-12-03.json` itself. Everything
quantitative below is **primary and fetched this session (2026-09-09)**, never from memory and never
from a sibling ledger's summary:

- **The dates and composition** — `home.treasury.gov/system/files/221/Tentative-Auction-Schedule.pdf`,
  plain curl (HTTP 200, 17,195 bytes). Four FlateDecode streams inflated, text re-tokenised into
  `(type, announce, auction, settle)` rows by `Tm` coordinate, 236 rows recovered.
- **The base rates** — `api.fiscaldata.treasury.gov` `auctions_query`, six pulls: all Note/Bond rows
  since 2023-01-01 (399); all 2026 bills (226); Oct-2024→Feb-2026 bills (115) and Jun→Dec-2025 bills;
  everything announced 2025-12-01→06 (10 rows); and every auction under $500M since 2012 (12).
- **The guidance** — `home.treasury.gov/news/press-releases/sb0590`, fetched direct (HTTP 200, 75,575
  bytes), tag-stripped and read in full, specifically to establish what it does **not** cover.
- **The FOMC dates** — `federalreserve.gov/monetarypolicy/fomccalendars.htm` (HTTP 200, 164,831 bytes),
  tag-stripped; meeting dates and SEP asterisks read for 2023 through 2027.
- **The tape** — Treasury's own 2026 daily par-yield CSV (HTTP 200, 172 rows) and Yahoo `^VIX`.
- **The press check** — `home.treasury.gov/news/press-releases` index (HTTP 200, 71,184 bytes).

All sources returned HTTP 200; **nothing was blocked this session** (`probe-ref.blocked` is empty).

### Conviction legs, tested

**1. The event fires 2026-12-03 and publishes SIX securities, not three — SUPPORTED, and this is the
first correction to the proposal that created it.** The page-3 rows carrying announce date
`Thursday, December 03, 2026`:

| Security | Auction | Settlement |
|---|---|---|
| `13-Week BILL` | Monday, December 07, 2026 | Thursday, December 10, 2026 |
| `26-Week BILL` | Monday, December 07, 2026 | Thursday, December 10, 2026 |
| `6-Week BILL` | Tuesday, December 08, 2026 | Thursday, December 10, 2026 |
| `3-Year NOTE` — **no `R`, a new issue** | Monday, December 07, 2026 | Tuesday, December 15, 2026 |
| `10-Year NOTE / R` — **reopening** | Tuesday, December 08, 2026 | Tuesday, December 15, 2026 |
| `30-Year BOND / R` — **reopening** | Thursday, December 10, 2026 | Tuesday, December 15, 2026 |

Same class of correction the [11-12 sibling](treasury-coupon-announcement-2026-11-12.md) made
(*"FIVE securities, not two"*) and the [10-22 sibling](treasury-coupon-announcement-2026-10-22.md)
before it. It is load-bearing here for a different reason than there: it is what makes leg 4's
"every number is a repeat" claim checkable across the whole release rather than half of it.

**2. The proposal's sizes are wrong, and the `R` flags say so — SUPPORTED, n=21 and n=21, zero
deviations.** `auctions_query`, all Note/Bond rows since 2023-01-01 (399), grouped by `security_term`
and `reopening`:

| Leg | December 2026 status | Size | Consecutive | Last change |
|---|---|---|---|---|
| 3-Year | new issue (monthly) | **$58B** | **30** since 2024-04-09 | 2024-03-11 at $56B |
| 10-Year | **reopening** (`9-Year 11-Month`) | **$39B** | **21** since 2024-03-12 | 2024-01-10 at $37B |
| 30-Year | **reopening** (`29-Year 11-Month`) | **$22B** | **21** since 2024-03-13 | 2024-01-11 at $21B |

The proposal's $42B and $25B are the **new-issue** sizes — correct for a February/May/August/November
refunding month, wrong for December. `sb0590`'s own table shows the split twice: its refunding rows
read `... 42 16 25 ...` (May-26, Aug-26) and its mid-quarter rows `... 39 13 22 ...` (Jun-26, Jul-26,
Sep-26, Oct-26). **This is the correction most likely to propagate**, because "the December block is
3Y/10Y/30Y" is true and invites the refunding-month numbers by association.

**3. December's reopening CUSIPs are already determined; only the 3-Year's is unknowable — SUPPORTED,
and it narrows the proposal's claim rather than repeating it.** The proposal said the CUSIP *"does not
exist until this morning"*, true of the 3-Year and only the 3-Year: all 45 3-Year rows since 2023 carry
`reopening: "No"`, a fresh CUSIP every month. The other two reopen the **November refunding's own
securities** — the pattern is exact in every prior year (`91282CPJ4` sold new in November 2025, then
reopened 2025-12-09 and 2026-01-12; `912810UP1` likewise, 2025-12-11 and 2026-01-13). So of the six
CUSIPs this announcement publishes, five are mechanically derivable from the November block and the
weekly bill cycle, and one is not.

**4. Both prior Decembers are exact six-security twins, and the 2025 one printed nothing new —
SUPPORTED, and it is this document's central finding.** Pulling everything announced 2025-12-01→06
(`auctions_query`, 10 rows) gives the 2025-12-04 announcement in full:

| Security | Size | Auction |
|---|---|---|
| 3-Year | $58B | 2025-12-08 |
| 13-Week | $86B | 2025-12-08 |
| 26-Week | $77B | 2025-12-08 |
| 10-Year `R` (91282CPJ4) | $39B | 2025-12-09 |
| 6-Week | $75B | 2025-12-09 |
| 30-Year `R` (912810UP1) | $22B | 2025-12-11 |

**Every one of those six equalled its immediately preceding comparable print.** 13-week had been $86B
since 2025-10-14 and stayed $86B through 2025-12-29; 26-week $77B over the identical span; the 6-week
had already been cut to $75B at the 12-02 auction, so the 12-09 print was a repeat; the three coupons
were on their multi-year runs. The 2024-12-05 announcement is the same shape — 3-Year $58B (12-10),
13-Week $81B, 26-Week $72B, 10-Year `R` $39B (12-11), 30-Year `R` $22B (12-12) — with **one**
exception, which leg 5 owns.

**5. The 6-week is the only leg that has ever moved at a December announcement — SUPPORTED, and it is
1 of 2, stated as the coin flip it is.** The 2024-12-05 announcement sized the 42-Day (the 6-week's
label at the time — a method caveat, not a different security) at **$70B**, down from $75B the prior
week, on a taper that ran **80 (11-19) → 75 (12-03) → 70 (12-10) → 65 (12-17)** before rebounding to
$85B by 2025-01-07. 2025 did the same taper **earlier**: 95 (11-18) → 85 (11-25) → 75 (12-02), then
flat through 12-30, so its December announcement carried no change at all. The 4-week and 8-week take
the same December cut in both years (2025: 110 → 100 → 90 → 85 → 80; 2024: 95 → 85 → 80 → 75) but are
**not on this announcement** — the schedule announces them on Tuesdays, and the 12-03 pair was
announced 12-01. **2026's taper is already running ~2.5 months early** (6-week 95 → 85 → 75 across
08-25/09-01/09-08, exactly the September reduction `sb0590` pre-announced), and `sb0590` then promises
an October increase, so where the 6-week sits by December is genuinely open. That is the whole honest
unknown in this release, and it is one number.

**6. The FOMC straddle is structurally rare and measurably does nothing — MIXED (rare: yes; effect:
REFUTED), and it is registered here as a null rather than a story.** Grouping every 3Y/10Y/30Y block
since 2023-01 by announcement date gives **45 complete blocks**. Checking each against the Fed's own
meeting calendar (fetched this session; decision dates are the second day of each two-day meeting):
only **3** blocks had an FOMC decision fall strictly between the first and last auction —
**2024-06-12** (SEP), **2025-05-07**, **2025-12-10** (SEP). December 2026 will be the **fourth**, and
the **third** with a Summary of Economic Projections. The tempting story is that the 30-Year, which
auctions the day *after* the decision, pays for the uncertainty. It does not:

| Straddled block | 30Y leg | Bid-to-cover | z vs the $22B-era series |
|---|---|---|---|
| 2024-06-12 (SEP) | 2024-06-13 | 2.49 | **+1.45** |
| 2025-05-07 | 2025-05-08 | 2.31 | **−1.78** |
| 2025-12-10 (SEP) | 2025-12-11 | 2.36 | −0.88 |

Mean −0.40σ across a 3.2σ spread, n=3 — the two SEP cases sit on **opposite** sides of the mean. The
10-Year legs, which auction the day *before*, are equally silent (+1.29, +0.50, −0.06). The
configuration is rare; the consequence is not measurable, and no forward test is registered on it,
because n=3 with an inverted sign is not an effect waiting for confirmation. (The
[3-Year sibling](treasury-3y-note-2026-12-07.md) tests a **different** question on the same corridor —
concession rather than cover, on the 3-Year rather than the 30-Year, with n=213. This doc defers to it
and does not restate it.)

**7. A Thursday announce date is the mid-quarter tell, with one explainable exception — SUPPORTED,
n=45.** Classifying every 3-Year announcement since 2023 by whether the same date also announced a
10-Year *new issue*: **refunding announcements are Wednesday, 15 of 15**; **mid-quarter announcements
are Thursday, 29 of 30**. The single exception is **2024-07-03**, a Wednesday, displaced by the
Independence Day holiday. So the proposal's structural note is right and now has its number and its
exception attached. 2026-12-03 is a Thursday.

**8. Nothing has moved the guidance, and the press channel is clear — SUPPORTED, checked this session.**
`sb0590`'s NOMINAL COUPON AND FRN FINANCING paragraph still reads *"Treasury anticipates maintaining
nominal coupon and FRN auction sizes for at least the next several quarters,"* its size table still
ends at **Oct-26** (final row `Oct-26 69 58 70 44 39 13 22 30`), and its closing line names the next
refunding in writing: *"The next quarterly refunding announcement will take place on Wednesday,
November 4, 2026."* That last sentence is an independent **`TSY:`-grade primary** for
`treasury-refunding-2026-11-04`, currently tracked as `estimate` on a different lane's file — recorded
here as corroboration, not edited, per the one-file-per-owner rule. Treasury's press index (HTTP 200)
lists nothing issuance-related since the 08-05 refunding; its newest item, **2026-09-08**, is *"Treasury
Grounds Iranian Airlines with Sweeping Sanctions Action."*

**9. The grid does not respond to the tape — SUPPORTED, re-derived.** All **75** nominal coupon and FRN
auctions of 2026 in the pull took one of eight fixed sizes with zero deviations, across a 2026 10-Year
par-yield range that runs to **4.80** as of 09/08. `sb0590` names the shock absorber in its own words —
variations are met *"through changes in regular bill auction sizes and/or CMBs"* — and 2026 has run
**exactly one CMB** (2026-05-21, 27-Day, $25B) in 301 auctions. A rates selloff between now and
December cannot reach the coupon legs; it can reach the 6-week, which is the same sentence read the
other way.

**10. Checked and discarded as a non-finding — the $25M "extra" auction.** Both prior December
announcements carry a same-day curiosity: a **$25M 4-Day bill** announced and auctioned 2024-12-05, and
a **$25M 2-Day bill** announced and auctioned 2025-12-04. Two for two on a December announcement date
looks like a rule. It is not. Widening the query to every auction under $500M since 2012 returns
**exactly 12 rows**, all $25M, all announced and auctioned the same day, spread across Bills, Notes and
Bonds and across the calendar — 2016-08-17, 2017-04-07, 2018-01-19, 2019-06-21, 2019-12-06, 2020-07-10,
2020-12-17, 2021-12-02, 2022-07-14, 2023-08-17, plus the two above. Roughly annual, irregular in date
and type, **5 of 12 in December**, and no Treasury primary read this session names a mechanism. So it
is recorded as an artifact to expect-or-not, never as a prediction. Stating it is the point: the
2-for-2 version of this finding would have been wrong and would have looked rigorous.

**11. Current tape, recorded as the baseline the next pulse diffs against — no directional read.**
Treasury's 2026 par CSV (172 rows) ends **09/08**: 2Y **4.39** · 3Y **4.44** · 10Y **4.80** · 20Y
**5.26** · 30Y **5.25**. **VIX 15.72**, the 2026-09-08 close (fetched 2026-09-09 at 05:27 UTC, before
the US open, so no 09-09 print exists yet — stated rather than glossed), against **14.53** on 09-04:
**+1.19**, inside the 3-point threshold. The feed's **15.30** bar dated **09-07** is a Labor Day closure
artifact; **flagged and not adopted**, same as the siblings. At D-85 none of this is information about
December.

**12. No tracked name is exposed through this channel — SUPPORTED, inherited.** `symbols: []`. An
announcement of auction sizes has no equity transmission path; the duration channel that reaches this
calendar's names is the long-end *yield*, which the 12-07/12-08/12-10 **auctions** inform and this
announcement does not.

### What the conditions support

Nothing directional — the standard answer for a `symbols: []`, `estimate`-dated rates event. What the
conditions support is a **correction and a downgrade**. The correction: any document in this corpus
that carries $42B or $25B for December is wrong, and the seeding proposal is the one known instance.
The downgrade: after the 11-12 sibling correctly framed November as *"not the scheduled nil its
September and October siblings were,"* the natural next inference is that the unpublished-numbers
problem persists into December. It does not. November's coupon sizes were genuinely unpublished at
research time; December's will have been in writing for **29 days** by the time 12-03 fires, because
the same 11-04 statement covers Nov, Dec and Jan. On the bill side the asymmetry runs the same
direction: November's 13-week and 26-week sat in the middle of `sb0590`'s pre-announced October ramp,
while December's have been flat through **both** prior Decembers. December is where this series goes
quiet, and saying so plainly is more useful than manufacturing a live question out of it.

### Honest limits

**Every coupon number here is a base rate, not a quotation** — no Treasury document names a December
size today, and legs 2 and 3 are structure, not a fetched field. **The tentative schedule is
tentative**, its PDF was created **2026-08-04**, three months before the refunding that can revise it,
and this lane may not self-confirm it. **The 6-week call is deliberately not a number**; n=2 on
December behaviour is two observations, and the 2026 taper is already running on a different clock
than either. **Leg 6's null is n=3** and is reported as an absence of evidence, not evidence of
absence — the honest claim is that the configuration is rare and that nobody should assume it costs
anything. **The base rates sit inside one policy regime** and one guidance sentence with a dated
review at 11-04. **The ~11:00 ET announcement time is unsourced convention**, inherited from the
sibling ledgers. **`original_security_term` is unreliable** — the 11-12 sibling's caveat holds and was
re-encountered here; December's reopenings must be identified by `security_term` + `reopening` + size,
never by label alone. **The `42-Day` → `6-Week` relabelling** between 2024 and 2025 is a naming change
in the same series and is treated as such, which is an interpretation the data does not itself assert.
**The `treasury-30y-bond-2026-12-10` event does not exist yet** except as another lane's proposal, so
leg 6's null has no owner to score it; it is recorded here and registered nowhere.

## Stance & kill switches

**Stance (date `estimate`; the coupon numbers are DEDUCED today and will be PUBLISHED 2026-11-04).**
This announcement is a **scheduled nil on five of its six legs**, and the correction it carries is
worth more than its forecast. Expect **3-Year new issue $58B**, **10-Year reopening $39B** and
**30-Year reopening $22B** — *not* the $58B/$42B/$25B the seeding proposal named, which mistook
reopening months for refunding months. Expect the **13-week and 26-week to print unchanged** from
their 2026-11-30 auctions, on a 2-of-2 December base rate and a 2026 run of eleven straight at
$92B/$79B. Expect the **6-week to be the only live number**, direction down into the December 15
corporate tax date, magnitude unpredictable because 2026's taper started in September rather than
late November. No position is or should be taken on any of it. The doc's durable outputs are three:
(a) **the size correction**, with `R` flags and two 21-length base rates behind it; (b) **the
information-content measurement** — the 2025-12-04 twin printed six numbers and every one was a
repeat, which is the strongest quantitative support this calendar has for calling any announcement a
nil; and (c) **two nulls reported as nulls** — the FOMC straddle (rare, n=3, no measurable demand
effect, inverted sign) and the $25M micro-auction (a 2-for-2 December pattern that dies at n=12).

**Forward tests registered** in
[`forward-tests/treasury-coupon-announcement-2026-12-03.md`](../forward-tests/treasury-coupon-announcement-2026-12-03.md):

- **`FT-treasury-coupon-announcement-2026-12-03-1`**, scoreable **2026-12-04** — the announcement
  publishes the **10-Year reopening at $39B and the 30-Year reopening at $22B**. This is the
  correction under test, not the grid-holds question the 11-12 sibling registered: that one asks
  whether a *new-issue* size survives the guidance boundary, this one asks whether the
  reopening/new-issue split itself is what December uses.
- **`FT-treasury-coupon-announcement-2026-12-03-2`**, scoreable **2026-12-04** — the **13-week and
  26-week print unchanged** from their 2026-11-30 auction sizes, and **if any of the six legs moves,
  it is the 6-week**. The weak leg is named in advance rather than discovered afterwards.

**Kill switches:**

- **The 2026-11-04 refunding publishing a Dec-26 10-Year cell other than 39, or 30-Year cell other
  than 22** — the first nominal coupon size change since April 2024. `FT-…-12-03-1` dies 29 days
  before the announcement it predicts, and every "December is settled" line here gets re-derived.
- **Treasury dropping or qualifying *"for at least the next several quarters"*** at 11-04 or before —
  the deducibility frame is conditional on that sentence. [`FT-39`](../forward-tests.md) owns the
  guidance-language channel; this doc defers to it and does not re-register it.
- **Either October announcement (10-15, 10-22) printing a size off `sb0590`'s Oct-26 row** — the
  earliest dated tell, inside the published window, that the path is turning.
- **A 13-week or 26-week size change at any announcement between 11-05 and 12-03** — the pinned-bill
  half of `FT-…-12-03-2` is a December regularity, not a law, and a November move would retire it
  before it scores.
- **Treasury revising the Tentative Auction Schedule at 11-04 so the December block no longer
  straddles the 12-09 FOMC, or moves off 12-03** — voids rather than kills; leg 6's rarity count and
  leg 7's Thursday rule both stop applying to this instance.
- **An off-cycle issuance action** — a CMB or a coupon size changed between refundings — making supply
  a live variable for the first time in 2026. `sb0590` explicitly reserves **bill**-size and CMB
  flexibility, so a bill action does **not** fire this; only a coupon one does.

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-09-09 | D-85 | **Initial research. Canonical file written by this session** — the event existed only as `proposals/treasury-coupon-announcement-2026-12-03.from-treasury-3y-note-2026-12-07.json`, read in full first per EVENT-RESEARCH.md. **TWO corrections to that proposal, both derived from primaries this session.** (1) **Composition: SIX securities, not three.** The Tentative Auction Schedule PDF (plain curl, HTTP 200, 17,195 bytes, `CreationDate` 2026-08-04, four streams inflated and 236 rows rebuilt from `Tm` coordinates) carries on `Thursday, December 03, 2026`: `13-Week BILL` + `26-Week BILL` (auction Mon 12-07), `6-Week BILL` (auction Tue 12-08), `3-Year NOTE` — no `R` — (auction Mon 12-07, settle Tue 12-15), `10-Year NOTE / R` (auction Tue 12-08) and `30-Year BOND / R` (auction Thu 12-10). (2) **Sizes: the proposal's `$58B/$42B/$25B` is wrong.** $42B/$25B are new-issue sizes; the December 10-Year and 30-Year carry `R`. `auctions_query` (399 Note/Bond rows since 2023-01-01) gives **10-Year reopening $39B for 21 consecutive since 2024-03-12** (previous $37B, 2024-01-10) and **30-Year reopening $22B for 21 consecutive since 2024-03-13** (previous $21B, 2024-01-11), zero deviations; 3-Year new issue **$58B ×30 since 2024-04-09**. `sb0590`'s table shows the split twice (refunding rows `42 16 25`, mid-quarter rows `39 13 22`). **Central finding — December is the series' most information-free announcement, measured.** Everything announced 2025-12-01→06 (10 rows) gives the 2025-12-04 twin in full: 3Y $58B, 13-wk $86B, 26-wk $77B, 10Y `R` $39B (91282CPJ4), 6-wk $75B, 30Y `R` $22B (912810UP1) — **all six equalled their immediately preceding comparable print**. 2024-12-05 is the same six-security shape with one exception: its 42-Day leg printed **$70B, down from $75B**, on a taper 80→75→70→65 across December. So **13-week and 26-week are 2-for-2 flat through December** ($81/$72 in 2024, $86/$77 for twelve straight in 2025; currently $92B/$79B since 2026-06-29) and **the 6-week is 1-for-2 on carrying a change** — the release's only live number. 2026's taper already ran early (6-wk 95→85→75 across 08-25/09-01/09-08, the September reduction `sb0590` pre-announced), with an October increase promised. **CUSIP asymmetry narrowed:** only the 3-Year's is unknowable (all 45 rows `reopening: "No"`); the two reopenings reuse the November refunding's own securities, as `91282CPJ4`/`912810UP1` did in 2025. **FOMC straddle — rare, and REFUTED as an effect.** Grouping all 45 3Y/10Y/30Y blocks since 2023-01 against `federalreserve.gov`'s own calendar (HTTP 200, fetched this session; **2026-12-09 confirmed as a two-day meeting Dec 8–9 with an SEP asterisk**): only **3 of 45** were straddled — 2024-06-12 (SEP), 2025-05-07, 2025-12-10 (SEP) — making December 2026 the 4th and the 3rd SEP. Their 30-Year day-after legs scored **+1.45σ / −1.78σ / −0.88σ** on bid-to-cover against the $22B-era series (n=20, mean 2.409, σ 0.056); the 10-Year day-before legs +1.29 / +0.50 / −0.06. No signal, inverted sign, **no forward test registered on it**. **Announce-day rule quantified:** refunding announcements Wednesday **15/15**, mid-quarter Thursday **29/30**, the single exception 2024-07-03 displaced by Independence Day. **Checked and discarded as a non-finding:** both prior December announcements carry a same-day **$25M** micro-auction (4-Day 2024-12-05, 2-Day 2025-12-04) — but every auction under $500M since 2012 is **exactly 12 rows**, all $25M, all same-day announce-and-auction, across Bills/Notes/Bonds and across the calendar, 5 of 12 in December. Roughly annual and irregular, no primary naming a mechanism; recorded, not predicted. **Guidance re-read (HTTP 200, 75,575 bytes):** `sb0590` still ends at **Oct-26** (`69 58 70 44 39 13 22 30`), still carries *"for at least the next several quarters"*, and states in writing *"The next quarterly refunding announcement will take place on Wednesday, November 4, 2026"* — a **`TSY:`-grade primary corroborating `treasury-refunding-2026-11-04`**, recorded not edited (one file per owner). **Adjacency sweep — peers:** n/a, `symbols: []`. **Macro:** the 12-03 corridor is dense (25 tracked entries within ±5 days: ISM services 12-03, jobs 12-04, ISM manufacturing/JOLTS/Georgia runoff 12-01) but none of it reaches an announcement whose numbers were set 11-04; the only macro dates that do are **11-02 borrowing estimates → 11-04 refunding**. **Volatility:** **VIX 15.72**, the 09-08 close (fetched 05:27 UTC 09-09, pre-open, so no 09-09 print exists), vs **14.53** on 09-04 — **+1.19**, inside threshold; the **15.30** bar dated **09-07** is a Labor Day closure artifact, **flagged and not adopted**. **Rates:** Treasury's 2026 par CSV (172 rows) ends 09/08 — 2Y **4.39** · 3Y **4.44** · 10Y **4.80** · 20Y **5.26** · 30Y **5.25**. **Geopolitical:** Treasury's press index (HTTP 200, 71,184 bytes) has nothing issuance-related since 08-05; newest item **2026-09-08**, an Iran sanctions action. **Corroboration for a sibling:** the PDF carries its own line `Holiday - Thursday, November 26, 2026 - Thanksgiving Day`, a Treasury primary for `thanksgiving-market-closure-2026-11-26` (proposal-only today), and shows the 11-26 bill announcement displaced to **Wednesday 11-25**. **NO new dated adjacent event proposed** — every dated item this sweep surfaced (`treasury-3y-note-2026-12-07`, `treasury-10y-note-2026-12-08`, `treasury-30y-bond-2026-12-10`, `fomc-2026-12-09`, `cr-expiry-2026-12-11`, the Thanksgiving closure) is already canonical or already proposed by another lane; the only untracked rows in the corridor are the weekly 4-week/8-week bill auctions, which this calendar does not track individually. **`FT-…-12-03-1`** (10Y `R` $39B and 30Y `R` $22B, scores 2026-12-04) and **`FT-…-12-03-2`** (13-week and 26-week unchanged from their 11-30 prints; the 6-week named in advance as the leg most likely to move, scores 2026-12-04) **registered**. **All sources returned HTTP 200; nothing blocked this session.** | **Stance set** — a **scheduled nil on five of six legs**: **$58B / $39B / $22B**, correcting the seeding proposal's $42B/$25B; 13-week and 26-week pinned; the **6-week the only live number**. Two nulls reported as nulls (FOMC straddle, $25M micro-auction). Whole risk sits on **2026-11-04** | 2026-09-30 (medium, 31+ band: every 21d) |
| 2026-11-03 | D-30 | **Pulse (band `medium:31+` → `medium:8+`, 7d; first session since initial research at D-85).** **Date unchanged, stays `estimate`:** Tentative Auction Schedule re-fetched direct (HTTP 200, 17,195 bytes, sha256 `3b83706a…`, byte-identical to the 11-12 sibling's 10-09 to 10-27 fetches), so the six 12-03 rows stand as filed. **The 11-02 borrowing estimates printed (sb0675, plain curl, HTTP 200):** Oct–Dec **$618B** on **$850B** end-December cash, Jan–Mar 2027 **$800B** on **$1.000T** end-March cash; nothing on coupon sizes, so it neither clears nor trips kill switch 1. **Kill switch 3 cleared:** the last two announcements `sb0590` covers printed on the grid — fiscaldata `auctions_query` (HTTP 200): 10-01 announcement 3Y new issue **$58B**, 10Y `R` **$39B**, 30Y `R` **$22B**; 10-15 announcement 20Y reopening **$13B**, 5Y TIPS **$26B**; the 11-12 sibling read the 10-22 row (5Y $70B, 7Y $44B, 2Y FRN $30B) from treasurydirect. The API's newest auction is 10-22, so later announcements are unread here. **The bill ramp `sb0590` promised happened, and it moved the numbers the initial research anchored on:** 13-week **$95B** (was $92B), 26-week **$82B** (was $79B), 6-week **$95B** (was $75B on 09-08), 4W/8W $110B/$105B (auctions 10-19/10-20). `FT-…-12-03-2` is unaffected (it scores against the **11-30** auctions, not the old anchors), but the 6-week's December cut now starts from $95B, a higher base than either prior December. **Kill switch 4 (13W/26W change 11-05 → 12-03) is still ahead; nothing to read before 11-05.** **Whole risk is still tomorrow:** refunding **11-04** (confirmed, 08:30 ET) publishes the Dec-26 row. No `TSY:` text has moved: the *"at least the next several quarters"* sentence is unaltered in anything read, the Treasury press index (HTTP 200) newest items are sanctions actions, and the sibling ledger's `NEWS:`-grade dealer chatter (Citi $3B 20Y/30Y cut offset by bills; Deutsche *"coming suspension in 20-year issuance"*) is unchanged and not re-priced. A fresh search for an 11-04 preview found none (`NEWS:`, estimate): the latest dealer view is still that coupon increases start in early 2027. A **30Y cut at 11-04** is the live way `FT-…-12-03-1` dies; its odds are **unchanged, not re-priced**. **Tape:** ^TNX **4.954** (11-03) vs 4.894 on 11-02 and 4.80 (10Y par, 09-08); **VIX 20.54** (11-03 latest bar, Yahoo) vs 15.72 at the last row = **+4.8pt**, a regime step up from a sub-16 market (17.20 on 10-29, 19.42 on 10-30, 21.15 on 11-02); it changes what options-shaped plays cost and reaches this announcement not at all, because the grid has not responded to the tape in 67 of 67. **Peers:** n/a, `symbols: []`. **Macro dated ahead:** midterms **11-03**, refunding **11-04**, CPI **11-10**, then the 12-01 → 12-04 corridor (JOLTS, ISM, ADP, jobs 12-04). **Adjacency:** 32 tracked entries within ±5 days (25 at the last row); new since 09-09, all single-name or already-tracked and recorded, not assessed: `spcx-lockup-expiry-2026-12-08` (now a strong adjacent), `eroc-`/`pbls-lockup-expiry-2026-12-06`, `inio-`/`qnt-lockup-expiry-2026-11-30`, `opec-plus-meeting-2026-11-29`, `eurostat-hicp-flash-2026-12-01`, `jgb-2y-auction-2026-11-30`. `--on-date=2026-12-03` lists three (ISM services, M3, this event), so **no proposal filed** and nothing newly dated past the horizon seen. Conviction proposals and declared intents for this event: none pending. | **None.** $58B / $39B / $22B and the 13W/26W pin both stand; the 6-week remains the one live number, from a higher base. Verdict re-checked at the 11-04 refunding | 2026-11-10 (medium, `8+` band: every 7d) |
| 2026-11-10 | D-23 | **Pulse (band `medium:8+`, 7d; first full session since 11-03). Date unchanged, stays `estimate`:** Tentative Auction Schedule re-fetched direct (HTTP 200, 27,527 B, sha256 prefix `4cc365b5131b` — byte-identical to the 11-05 and 11-07 fetches the 11-12 sibling logged). Its string layer still carries every 12-03 row: `13-Week`/`26-Week BILL` (auction Mon 12-07, settle Thu 12-10), `6-Week BILL` (auction Tue 12-08), `3-Year NOTE` (no `R`; auction Mon 12-07, settle Tue 12-15), `10-Year NOTE / R` (auction Tue 12-08, settle Tue 12-15) and `30-Year BOND / R` (auction Thu 12-10, settle Tue 12-15), all `Thu, Dec 03, 2026` announce. The same PDF now shows the block's *preceding* bill announcements: 13W/26W (auction Mon 11-30) and 6W (Tue 12-01) announce **Wed 11-25**, Thanksgiving-shifted, which is where `FT-…-12-03-2`'s anchor sizes get set. **THE 11-04 REFUNDING HAS PRINTED — kill switch 1 CLEARED and the December coupon sizes are now PUBLISHED, not deduced.** Statement `sb0678` re-read here (HTTP 200, 75,358 B): the anticipated-size table (2Y 3Y 5Y 7Y 10Y 20Y 30Y FRN) carries **`Dec-26  69 58 70 44 39 13 22 28`**, i.e. 3Y **$58B**, 10Y **$39B**, 30Y **$22B** — exactly this doc's deduction and the correction to the seeding proposal's $42B/$25B (the **Nov-26** row is the refunding-month `69 58 70 44 42 16 25 28`; Sep-26/Oct-26/Jan-27 repeat the reopening shape). **Effect on `FT-…-12-03-1`:** its kill switch (a different number at the refunding) did not fire, but it is **not scored** (scores 2026-12-04), and a pass now also confirms a number Treasury already printed, so it is **weaker evidence for the "reopening half of the grid" inference than registered**; disclosed here, the registered text is not edited (same disclosure the 11-12 sibling made for its TIPS leg). **Guidance language:** *"anticipates maintaining nominal coupon and FRN auction sizes for the next several quarters"* — **"at least" dropped** (FT-39 owns the channel; kill switch 2 fired on the wording only). Sizes held and the Dec-26 cell is printed, so the deducibility frame survives; the dated-direction tell is the TBAC's *"increases in coupon auction sizes will be warranted later in FY27"* (FY27 ends 2026-09-30), about a later announcement, not this one. **3-Year new-issue leg tested early:** the **2026-11-09** 3Y auction (treasurydirect `auctioned`, HTTP 200) was **$58B**, bid-to-cover **2.53**, high yield **4.627%** — the same $58B the initial row counted for every 3Y since 2024-04-09 (the run's exact length is not recounted here); the December 3Y is a different auction and scores nowhere here. **Bill legs (the one live number) — carried forward, not re-forecast:** treasurydirect `announced` feed (HTTP 200) at the 11-05 announcement: 13W **$95B** · 26W **$82B** · 6W **$100B**, all unchanged from 10-29 (4W $115B · 8W $110B · 17W $75B at 11-03). The 11-12 announcement (13W/26W/6W for 11-16/11-17) is not yet printed, and `sb0678` says Treasury *"expects to maintain current auction sizes of benchmark bills into late November"*, *"potentially issuing a short-dated CMB … around the end of November"*, and reductions to shorter-dated bills during December. So `FT-…-12-03-2`'s anchors (the 11-30 auction sizes, set 11-25) are still unknown; the possible end-of-November CMB is undated and bill-side, so it is named here, not filed or counted as a kill-switch-6 fire. **Kill switches:** 1 clear · 2 fired on wording only · 3 clear · 4 clear by last print (13W/26W unchanged at the 11-05 announcement; 11-12 and 11-19 unread) · 5 not fired — no coupon change, no CMB · 6 not fired — no schedule move or off-cycle action. **Peers/macro:** n/a for peers, `symbols: []`. CPI (Oct data) is the 08:30 ET release of today, **not yet printed at this session's read (00:53 UTC)**; the jobs print (+165k, unemployment 4.1%, from the 11-06 row of the 11-12 sibling) is the only macro surprise since the last row here, and it moves rates, not announced sizes. **Volatility:** VIX Yahoo bar-close **19.92** on 11-09 vs 20.54 at the last row (**−0.62pt**, inside threshold); path 21.15 (11-02) · 20.83 · 16.61 (11-04 refunding day) · **28.18** (11-05) · 25.64 · **19.92**, the AI-build-worry spike of the sibling rows now mostly retraced. **Rates (Treasury par XML, primary, HTTP 200):** 11-04 2Y **4.58** · 10Y **4.90** · 20Y **5.30** · 30Y **5.28** → 11-09 2Y **4.56** · 10Y **4.88** · 20Y **5.29** · 30Y **5.26** (low of the window 11-05: 4.46/4.84/5.27/5.25) — rate level, not size. **Press stream:** Treasury press index (HTTP 200) newest items are the Bessent–He Lifeng call readout, scam-network sanctions, Opportunity Zones designations, the TBAC report and minutes — no issuance action. **Corridor:** 34 entries within ±5d (32 at the 11-03 row); new since: `challenger-job-cuts-2026-12-03` (low, same day) and `umich-sentiment-prelim-2026-12-04`, both already canonical, and `ism-manufacturing-2026-12-01` is now a strong (confirmed high) adjacent. `--on-date` read for 11-25, 11-30, 12-03 and 12-07 — every adjacent release is already on the calendar, **no proposals filed**. Beyond the 60-day horizon: nothing seen. `conviction-proposals --event` and `intents --event` both returned `[]`, so there is nothing to answer or cite. No forward test registered or scored: FT-1 and FT-2 (both score by 2026-12-04) stand. | None to the call: stand aside, coupon legs **$58B / $39B / $22B now published** (refunding Dec-26 row), bills the only open numbers (95/82/100 as last announced). FT-1's evidential weight reduced (disclosed above). | 2026-11-17 |
| 2026-11-17 | D-16 | **Pulse (band `medium:8+`, 7d; first full session since the 11-10 row; run ~Tue 11-17, so prices are the 11-16 close). Premise intact, no kill switch fired; no stance change.** (1) **Date unchanged, stays `estimate`:** Tentative Auction Schedule re-fetched direct (curl HTTP 200, 27,527 B, sha256 prefix `4cc365b5131b` — byte-identical to the 11-10 read), so the six 12-03 rows stand. treasurydirect `upcoming` (HTTP 200) lists the 11-17 (4W/8W/17W) and 11-19 blocks only — no 12-03 row exists yet, nothing announced early; the confirming primary is still the announcement itself. (2) **Coupon legs unchanged, still published:** the `sb0678` Dec-26 row `69 58 70 44 39 13 22 28` stands (3Y **$58B** · 10Y `R` **$39B** · 30Y `R` **$22B**); treasurydirect `announced` (HTTP 200) shows the 11-12 announcement as the only coupon action since the last row — 20Y **$16B** new issue, 10Y TIPS **$19B** reopening, both on the grid. `sb0678` still carries the 5Y TIPS Dec reopening at **$24B** (that is the 12-22 event's, not this one's). No coupon size change, no CMB, no off-cycle action. (3) **Bill reference (the one live number) — unchanged:** 11-12 announcement 13W **$95B** · 26W **$82B** · 6W **$100B**, all flat to 11-05 and 10-29; 11-10 bills 4W $115B · 8W $110B · 17W $75B. The 11-17 (4W/8W/17W) sizes are blank in `upcoming`, and the 11-19 announcement (13W/26W/6W for 11-23/11-24) is the next read. **Kill switch 4 is still ahead:** the 11-19 and 11-25 announcements set `FT-…-12-03-2`'s 11-30 anchors, and the `sb0678` end-of-November CMB is bill-side, undated and not announced. Standing refunding text on the December bill path is unchanged (*"expects to implement reductions to shorter-dated bill auction sizes during the month of December"*; January increases across the curve), re-read via web search of `sb0678`, not re-fetched here. (4) **Kill switches: 1 clear · 2 fired on wording only (as at 11-10) · 3 clear · 4 clear by last print · 5 not fired · 6 not fired.** (5) **Adjacency sweep.** *Peers:* n/a, `symbols: []`; the sibling supply prints are the datum — 30Y 11-12 $25B at **5.441%**, cover **2.36** (soft, per the 11-19 sibling's 11-14 row), 20Y $16B prints 11-18, 10Y TIPS 11-19, 2Y/5Y/7Y 11-23 to 11-25. *Macro:* October CPI (11-10) hot at headline +0.35% / core +0.30%; PPI printed 11-13 (not read here); retail sales 11-17, FOMC minutes 11-18 and PCE / GDP 11-25 are ahead, and none reaches a size Treasury already printed. *Rates (Treasury par XML, primary, HTTP 200):* 11-09 → 11-16 2Y **4.56 → 4.83** · 10Y **4.88 → 5.12** · 20Y **5.29 → 5.51** · 30Y **5.26 → 5.46** (11-13: 4.88/5.15/5.52/5.47), a +24bp 10Y selloff to the highest par readings in this ledger — a level move; the grid has not responded to the tape in 67 of 67, and Treasury's stated shock absorber is bills/CMBs, not coupons, so the only channel it reaches is the 6W/13W/26W legs and the 11-04 *"later in FY27"* increase language, not this announcement. *Volatility:* VIX Yahoo bar-close **22.91** on 11-16 vs **19.92** at the last row (**+2.99pt**, one tick inside the 3-pt threshold); path 19.46 (11-10) · 17.49 · 18.70 · 19.30 · **22.91** — re-spiking after the post-refunding retrace (28.18 on 11-05), with NVDA's confirmed print 11-18 inside the same window. It changes what options-shaped plays cost and reaches an announcement of sizes not at all. *Geopolitical / policy:* Treasury press index (HTTP 200) newest items carry nothing issuance-related (sanctions, Bessent readouts, Opportunity Zones, TIC); a web search for dealer commentary on December bills/CMB returned nothing newer than `sb0678` itself (`WEB:`, nothing to price). *Corridor:* 34 canonical entries within ±5d of 12-03 (35 less the `sp-global-investment-manager-index-2026-12-15` row, whose date sits outside the window): unchanged set since 11-10 except `challenger-job-cuts-2026-12-03` and `umich-sentiment-prelim-2026-12-04` (already on the calendar at the last row). `--on-date=2026-12-03` lists ISM services, M3, Challenger and this event; `--on-date=2026-11-25` lists the Thanksgiving-eve block (PCE, GDP second estimate, durable goods, Beige Book, 7Y note) — every adjacent release is already canonical, **no proposals filed**. Beyond the 60-day horizon: nothing seen. No forward test registered or scored: `FT-…-12-03-1` and `FT-…-12-03-2` (both score 2026-12-04) stand; FT-1's reduced evidential weight (the Dec-26 row is already printed) is as disclosed at 11-10. | None: stand aside; coupon legs **$58B / $39B / $22B published and unchanged**, bills the only open numbers (95/82/100 as last announced), December short-bill cuts still ahead | 2026-11-24 (medium, `8+` band: every 7d) |
| 2026-11-24 | D-9 | **Pulse (band `medium:8+`, 7d; first full session since the 11-17 row; run Tue 11-24, so prices are the 11-23 close). Premise intact, no kill switch fired; no stance change.** (1) **Date unchanged, stays `estimate`:** Tentative Auction Schedule re-fetched direct (curl HTTP 200, 27,527 B, sha256 prefix `4cc365b5131b`, byte-identical to the 11-10 and 11-17 reads), so the six 12-03 rows stand. treasurydirect `upcoming` (HTTP 200, 11 rows) lists only the 11-24 (4W/8W/17W) and 11-25 (13W/26W/6W) bill blocks and the 11-19 coupon block; no 12-03 row exists yet, and the confirming primary is still the announcement itself. (2) **Coupon legs: the 11-19 announcement printed on the grid.** treasurydirect `announced` (HTTP 200): 2Y **$69B**, 5Y **$70B**, 7Y **$44B**, all the Nov-26 row's sizes (a 1Y11M note at $28B and the 52W bill at $54B ride the same announcement and are not part of this event's block). The `sb0678` Dec-26 row `69 58 70 44 39 13 22 28` is untouched (3Y **$58B** · 10Y `R` **$39B** · 30Y `R` **$22B**). No coupon size change, so kill switch 5 is not fired. (3) **Bill legs, the one live number, MOVED and in the predicted direction:** 11-19 announcement (auctions 11-23/11-24) 13W **$95B** · 26W **$82B** unchanged for the fourth straight announcement (10-29, 11-05, 11-12, 11-19), **6W $90B, down from $100B** (11-12), the first cut off the ~$100B high with 4W/8W/17W at $115B/$110B/$75B as of the 11-17 announcement (the 11-24 announcement is not printed at this read). The 6W path is now 75 (09-08) → 95 (10-13) → 100 (11-05, 11-12) → **90 (11-19)**, which is exactly the *"reductions to shorter-dated bill auction sizes during the month of December"* `sb0678` named, starting a week early; `FT-…-12-03-2` (13W/26W flat vs 11-30, any move is the 6W) is **not scored** and its 6W-is-the-weak-leg framing now has a dated first step, not a change to a registered row. **Kill switch 4 (13W/26W change between 11-05 and 12-03) is clear at the last print; the 11-25 announcement (13W/26W/6W for 11-30/12-01) is the next and last read before 12-03 and sets FT-2's anchors.** (4) **Two cash management bills, bill-side:** a 9-Day CMB **$15B** (announced 11-18, auction 11-19, issued 11-24, **matures 12-03**, this event's own date) and, earlier, a 10-Day **$25B** (announced 10-21, auction 10-22, issued 10-26, matured 11-05); with the 27-Day $25B of 05-20 that is **3 CMBs in 2026**, not the *"exactly one"* the initial research counted on 09-09 (that count was true then and is stale now, disclosed, row not edited). `sb0678` explicitly reserves bill and CMB flexibility and flagged a possible short-dated CMB near end-November, so **kill switch 6 (coupon-side off-cycle action) is not fired**; a CMB maturing on 12-03 is the cash-bridge ahead of the 12-15 tax date and carries no coupon information. (5) **Kill switches: 1 clear · 2 fired on wording only (as at 11-10) · 3 clear · 4 clear by last print · 5 not fired · 6 not fired.** (6) **Adjacency sweep.** *Peers:* n/a, `symbols: []`; sibling supply datum: the 11-23 2Y / 11-24 5Y / 11-25 7Y block is the last supply read before 12-03 and none reaches a size already printed. *Macro:* FOMC minutes printed 11-18; Consumer Confidence today, then Beige Book, durable goods, GDP second estimate and PCE on **11-25** (all already on the calendar, none changes a Treasury size); the 12-01 to 12-04 corridor (JOLTS, ISM, ADP, jobs 12-04) and **FOMC + SEP 12-09** still ahead. *Rates (Treasury par XML, primary, HTTP 200):* 11-16 2Y **4.83** · 10Y **5.12** · 20Y **5.51** · 30Y **5.46** → 11-23 **4.63 / 4.92 / 5.33 / 5.29**, a **-20bp** 10Y rally off the ledger's highs (11-20: 4.63/4.92/5.34/5.31); rate level, not size, and the grid has not responded to the tape in 67 of 67. *Volatility:* VIX Yahoo bar-close **26.62** on 11-23 vs **22.91** at the last row (**+3.71pt, crossing the 3-pt regime threshold**); path 25.46 (11-17) · 24.56 · 28.44 (11-19) · **35.89 (11-20)** · 26.62; the 11-20 spike is the highest bar in this ledger (11-05 was 28.18), and a web search for its cause returned nothing dated 11-20 (`WEB:`, cause unread, not asserted). It changes what options-shaped plays cost and reaches an announcement of sizes not at all. *Geopolitical / policy:* a web search for December bill, CMB or coupon commentary returned only `sb0678` and the TBAC table (no dealer preview newer than the 11-04 refunding; `WEB:`, nothing to price). *Corridor:* 36 canonical entries within ±5d of 12-03 (34 at the 11-17 row); new since: `boe-dmp-2026-12-04` and `japan-gdp-q3-second-2026-12-08`, both already canonical and recorded, not assessed; `ism-services-2026-12-03` (confirmed high, same day) now counts as a strong adjacent. `--on-date=2026-12-03` lists ISM services, M3, Challenger and this event, and `--on-date=2026-11-25` lists nine entries, all canonical, so **no proposals filed**. Beyond the 60-day horizon: nothing seen. `conviction-proposals --event` and `intents --event` both returned `[]`, so there is nothing to answer or cite. No forward test registered or scored: `FT-…-12-03-1` and `FT-…-12-03-2` (both score 2026-12-04) stand. | None: stand aside; coupon legs **$58B / $39B / $22B published and unchanged**; the 6W has started its December cut ($100B to $90B), 13W/26W still flat at $95B/$82B pending the 11-25 announcement | 2026-12-01 (medium, `8+` band: every 7d) |
| 2026-11-26 | D-7 | **Pulse (band `medium:8+`, 7d; first full session since the 11-24 row; run Thu 11-26, Thanksgiving, markets closed, so prices are the 11-25 close). Premise intact, no kill switch fired; no stance change.** (1) **Date unchanged, stays `estimate`:** Tentative Auction Schedule re-fetched direct (curl HTTP 200, 27,527 B, sha256 prefix `4cc365b5131b`, byte-identical to the 11-10, 11-17 and 11-24 reads), so the six 12-03 rows stand. treasurydirect `upcoming` (HTTP 200) lists only the 11-25 bill block; no 12-03 row exists yet and the confirming primary is still the announcement itself. (2) **The 11-25 bill announcement PRINTED, and it sets `FT-…-12-03-2`'s anchors.** treasurydirect `announced` (HTTP 200), auctions Mon 11-30 and Tue 12-01: 13W **$95B** (CUSIP 912797WD5) and 26W **$82B** (912797XF9), **unchanged for the fifth straight announcement** (10-29, 11-05, 11-12, 11-19, 11-25), and 6W **$90B** (912797VT1), flat to the 11-19 announcement, so the 6W's first cut ($100B to $90B) has not yet extended. **Kill switch 4 (a 13W/26W change between 11-05 and 12-03) is now CLEAR by every print that can reach it:** the only announcement left before 12-03 is 12-03 itself, so FT-2 now reads *13W $95B and 26W $82B repeat at 12-03*; a move on 12-03 is a miss of the registered pin, a repeat is a pass, and the 6W is the leg free to move. (3) **Coupon legs unchanged, still published:** `sb0678` Dec-26 row `69 58 70 44 39 13 22 28` stands (3Y **$58B**, 10Y `R` **$39B**, 30Y `R` **$22B**). The 11-23/24/25 coupon block auctioned on the grid: 2Y **$69B** bid-to-cover 2.65 at **4.700%**, 5Y **$70B** 2.37 at **4.719%**, 7Y **$44B** 2.43 at **4.708%** (treasurydirect `auctioned`, HTTP 200); the 20Y 11-18 $16B printed 2.63 at 5.459%. Bills at the 11-23/24 auctions: 13W 2.74, 26W 2.60, 6W 2.88, 4W 2.64, 8W 2.86, 17W 3.01 bid-to-cover, all unremarkable. No CMB or coupon action announced since the 9-Day $15B that matures 12-03 (bill side, recorded 11-24), so kill switch 6 is not fired. **Kill switches: 1 clear · 2 fired on wording only (as at 11-10) · 3 clear · 4 clear · 5 not fired · 6 not fired.** (4) **Adjacency sweep.** *Peers:* n/a, `symbols: []`; the coupon-supply prints are the datum and sit inside the 11-24 row's read. *Macro:* GDP second estimate, PCE, durable goods and Beige Book all printed 11-25 and are on the calendar under their own ledgers (not re-read here, none reaches a size Treasury already printed); ahead of 12-03: JOLTS and ISM manufacturing 12-01, ADP 12-02, ISM services and Challenger on 12-03 itself, jobs 12-04, **FOMC + SEP 12-09** (blackout starts 11-28). *Rates (Treasury par XML, primary, HTTP 200):* 11-25 2Y **4.61** · 10Y **4.85** · 30Y **5.24** vs 11-23 **4.63 / 4.92 / 5.29** (-7bp on the 10Y in two sessions, ^TNX 4.848 Yahoo bar-close); rate level, not size, and the grid has not responded to the tape. *Volatility:* VIX Yahoo bar-close **28.29** on 11-25 vs **26.62** at the last row (+1.67pt, inside the 3-pt threshold; level still the high end of this ledger: 22.91 on 11-17, 28.44 on 11-19, **35.89 on 11-20**, 26.62 on 11-23, 26.36 on 11-24, 28.29 on 11-25). A web search for the cause of the 11-20 spike again found nothing dated 11-20 (`WEB:`, cause unread, not asserted); the only dated VIX event it found was the 11-05 AI-stock rout, already recorded. It changes what an options-shaped play costs and reaches an announcement of sizes not at all. *Geopolitical / policy:* the Treasury press index (HTTP 200) newest items are Iran-sanctions and scam-advisory actions (11-18 to 11-23), nothing on issuance, refunding or the Tentative Schedule. *Corridor:* 37 canonical entries within ±5d of 12-03 (36 at the 11-24 row); the one new id since is `sp-global-investment-manager-index-2026-12-15`'s file, already canonical and recorded, not assessed. `--on-date=2026-12-03` lists ISM services, M3, Challenger and this event, all canonical, so **no proposals filed**. Beyond the 60-day horizon: nothing seen. `conviction-proposals --event` and `intents --event` both returned `[]`, so there is nothing to answer or cite. No forward test registered or scored: `FT-…-12-03-1` and `FT-…-12-03-2` (both score 2026-12-04) stand. | None: stand aside; coupon legs **$58B / $39B / $22B published and unchanged**; 13W/26W pinned at $95B/$82B through the 11-25 announcement (FT-2's anchors), 6W $90B | 2026-12-01 (medium, `8+` band: every 7d, but the event is D-7 so the next pulse is the last before it) |
| 2026-11-28 | D-5 | **Pulse (band `medium:8+` → `medium:0+`, 2d; first full session since the 11-26 row; run Sat 11-28, so prices are the 11-27 half-session close). Premise intact, no kill switch fired; no stance change.** (1) **Date unchanged, stays `estimate`:** Tentative Auction Schedule re-fetched direct (curl HTTP 200, 27,527 B, sha256 prefix `4cc365b5131b`, byte-identical to the 11-10, 11-17, 11-24 and 11-26 reads), so the six 12-03 rows stand. **One new fact, and it matches the ledger's own prediction:** treasurydirect `upcoming` (HTTP 200, 12 rows, `updatedTimestamp` 2026-11-27T10:31) now carries all six rows under announce date **2026-12-03**, with CUSIPs already assigned and sizes blank: 13W `912797WK9` and 26W `912797VF1` (auction 12-07, issue 12-10), 6W `912797TM9` (auction 12-08, issue 12-10), 3Y `91282CSB8` (auction 12-07, issue 12-15, `reopening: No`), 10Y `91282CRX1` and 30Y `912810UY2` (auctions 12-08 and 12-10, issue 12-15, `reopening: Yes`, `originalIssueDate` **2026-11-16** for both, the November refunding's own securities). The initial research's claim that only the 3-Year's CUSIP is unknowable holds, and the 10Y/30Y reopening half of `FT-…-12-03-1` is again what the listing shows (term labels read 9-Year 11-Month and 29-Year 11-Month, as for any reopening). It is a listing of the schedule, not the announcement: no size is printed and the confirming primary is still the 12-03 release itself, so the date stays `estimate`. (2) **Coupon legs unchanged, still published:** `sb0678` Dec-26 row `69 58 70 44 39 13 22 28` stands (3Y **$58B**, 10Y `R` **$39B**, 30Y `R` **$22B**). treasurydirect `announced` (HTTP 200) shows no coupon or bill announcement since 11-25; Fri 11-27 carried none. (3) **Bill anchors unchanged:** 11-25 announcement 13W **$95B** (`912797WD5`), 26W **$82B** (`912797XF9`), 6W **$90B** (`912797VT1`); 4W $105B, 8W $100B, 17W $75B (11-24 announcement). The only announcement left before 12-03 is 12-03 itself, so `FT-…-12-03-2` reads *13W $95B and 26W $82B repeat*; the 6W is the leg free to move. (4) **Kill switches: 1 clear · 2 fired on wording only (as at 11-10) · 3 clear · 4 clear · 5 not fired · 6 not fired.** No CMB or coupon action announced; the 9-Day $15B CMB still matures 12-03. (5) **Adjacency sweep.** *Peers:* n/a, `symbols: []`. *Macro (since 11-26):* Thanksgiving closed 11-26, half session 11-27, nothing in this ledger's size channel; ahead of 12-03: JOLTS and ISM manufacturing 12-01, ADP 12-02, ISM services and Challenger on 12-03 itself, jobs 12-04, **FOMC + SEP 12-09** (blackout began 11-28). *Rates (Treasury par XML, primary, HTTP 200):* 11-25 2Y **4.61** · 10Y **4.85** · 30Y **5.24** → 11-27 **4.69 / 4.94 / 5.33** (+9bp on the 10Y; ^TNX 4.936 Yahoo bar-close); a level move that reaches no size Treasury already printed. *Volatility:* VIX Yahoo bar-close **23.81** on 11-27 vs **28.29** at the last row = **−4.48pt**, past the 3-pt threshold on the way **down** (26.80 on 11-26); easing from the 35.89 spike of 11-20, a lower price for any options-shaped play and no reach into an announcement of sizes. *Geopolitical / policy:* nothing read that touches issuance; no Treasury press item on refunding or the schedule was found. *Corridor:* 38 canonical entries within ±5d of 12-03 (37 at the 11-26 row); the new id is `bowman-oversight-testimony-2026-12-01`, a weaker adjacent, recorded and not assessed. `--on-date=2026-12-03` lists ISM services, M3, Challenger and this event, all canonical, so **no proposals filed**. Beyond the 60-day horizon: nothing seen. `conviction-proposals --event` and `intents --event` both returned `[]`, so there is nothing to answer or cite. No forward test registered or scored: `FT-…-12-03-1` and `FT-…-12-03-2` (both score 2026-12-04) stand. | None: stand aside; coupon legs **$58B / $39B / $22B published and unchanged**; 13W/26W pinned at $95B/$82B (FT-2's anchors), 6W $90B; CUSIPs for all six legs now listed, sizes still blank | 2026-12-02 (medium, `0+` band: every 2d; the pulse after it is the day of the release) |
| 2026-11-30 | D-3 | **Deterministic screen (no Claude session).** Readings — VIX 23.8 (+0.0pt since last), band unchanged (medium:0+), 38 adjacent event(s) tracked. Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-12-02 |
| 2026-12-02 | D-1 | **Pulse (band `medium:0+`, 2d; first full session since the 11-28 row; run Wed 12-02, so prices are the 12-01 close). Premise intact, no kill switch fired; no stance change.** (1) **Date unchanged, stays `estimate`:** Tentative Auction Schedule re-fetched direct (curl HTTP 200, 27,527 B, sha256 prefix `4cc365b5131b`, byte-identical to every read since 11-10), so the six 12-03 rows stand. treasurydirect `upcoming` (HTTP 200, 9 rows) still lists all six 12-03 rows with the 11-27T10:31 timestamp and sizes blank (13W `912797WK9`, 26W `912797VF1`, 6W `912797TM9`, 3Y `91282CSB8` `reopening: No`, 10Y `91282CRX1` and 30Y `912810UY2` `reopening: Yes`); it is a listing, not the announcement, so the confirming primary is still the 12-03 release. (2) **The 12-01 bill announcement PRINTED and it is a tell for the 6W leg:** treasurydirect `announced` (HTTP 200), auctions Tue 12-08: 4W **$100B** (was $105B), 8W **$95B** (was $100B), 17W **$75B** (unchanged). The short bills stepped **down $5B** one announcement before the 12-15 corporate tax date, the same seasonal taper `FT-…-12-03-2` names as the reason the 6W is the live leg; 13W/26W are not part of that block and their anchors stand at **$95B / $82B**, 6W **$90B** (11-25 announcement). Reads as support for "if any leg moves, it is the 6-week" (direction down), not as a change to the call. (3) **Coupon legs unchanged, still published:** `sb0678` Dec-26 row **3Y $58B · 10Y `R` $39B · 30Y `R` $22B**; no coupon or CMB action in `announced` since the 11-19 block. (4) **Kill switches: 1 clear · 2 fired on wording only (as at 11-10) · 3 clear · 4 clear · 5 not fired · 6 not fired.** (5) **Adjacency sweep.** *Peers:* n/a, `symbols: []`. *Macro:* ISM manufacturing printed 12-01 (55.4 per its own close-out) and TLT had its largest move of 2026 that day; JOLTS also 12-01; ahead: ADP 12-02, ISM services + Challenger on 12-03 itself, jobs 12-04, **FOMC + SEP 12-09** (blackout since 11-28). *Rates (Yahoo bar-close, not primary; Treasury par XML URL returned 404 from this runner):* ^TNX 10Y 4.848 (11-25) → 4.936 (11-27) → 4.923 (11-30) → **5.054 (12-01, +13bp on the day)**; ^TYX 30Y 5.301 → **5.415**; ^FVX 5Y 4.756 → **4.887**; ^IRX 13W 4.207. A level move, not a size move: Treasury printed the sizes on 11-04 and a 10Y at 5.05 does not reach them (kill 1 stays clear); it does raise the odds the 12-08/12-10 auctions get read as a demand test, which is the 10Y/30Y siblings' ledgers' question, not this one's. *Volatility:* VIX Yahoo bar-close **19.26** on 12-01 vs **23.81** at the last full row = **−4.55pt**, past the 3-pt threshold on the way down (21.96 on 11-30); eases the price of any options-shaped play, no reach into an announcement of sizes. *Geopolitical / policy:* a standard web search surfaced no Treasury press item on issuance, the schedule or a buyback change this week; nothing read touches the size channel. *Corridor:* `--on-date` over 11-28 to 12-08 returns the same 38 canonical ids as the 11-30 pair, none new. `--on-date=2026-12-03` lists ISM services, M3, Challenger and this event, all canonical, so **no proposals filed**. Beyond the 60-day horizon: nothing seen. `conviction-proposals --event` and `intents --event` both returned `[]`, nothing to answer or cite. No forward test registered or scored: `FT-…-12-03-1` and `FT-…-12-03-2` (both score 2026-12-04) stand; **the release is tomorrow 11:00 ET (convention, unsourced)**. | None: stand aside; coupon legs **$58B / $39B / $22B published and unchanged**; 13W/26W pinned at $95B/$82B, 6W $90B with the 12-01 short-bill step-down as a supportive tell | 2026-12-03 (the day of the release; the close-out scores the two forward tests from the 12-03 announcement) |

**Rules.** Rows append only — editing a past row is falsification. Keep a row terse: it is a note to
the next session, not an essay. The adjacency sweep (peer prints · macro surprises · VIX regime ·
geopolitical · event tape; see EVENT-RESEARCH.md) runs in every row; a dated adjacent event found gets
proposed as a new `src/domain/market-events/proposals/<id>.from-treasury-coupon-announcement-2026-12-03.json`
(`status: "estimate"`) in the same PR. Close-out fills `## Outcome` below from re-run instrument data
(cache busted first), never from memory.

**Last assessed:** 2026-11-03
<!-- probe-ref: {"symbols":{},"vix":20.54,"daysBand":"medium:8+","adjacentIds":["adp-employment-2026-12-02","aws-reinvent-2026","chicago-pmi-2026-11-30","construction-spending-2026-12-01","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","eia-steo-2026-12-08","eroc-lockup-expiry-2026-12-06","eurostat-hicp-flash-2026-12-01","fomc-blackout-start-2026-11-28","georgia-senate-runoff-2026-12-01","inio-lockup-expiry-2026-11-30","intl-trade-full-report-2026-12-08","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-balance-of-payments-2026-12-08","jgb-2y-auction-2026-11-30","jobs-2026-12-04","jolts-2026-12-01","m3-full-report-2026-12-03","msft-annual-meeting-2026-12-08","opec-plus-meeting-2026-11-29","pbls-lockup-expiry-2026-12-06","productivity-costs-q3-revised-2026-12-08","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sp-rebalance-proforma-2026-12-04","spcx-lockup-expiry-2026-12-08","treasury-10y-note-2026-12-08","treasury-3y-note-2026-12-07"],"adjacentStrongIds":["jobs-2026-12-04","spcx-lockup-expiry-2026-12-08"],"screenStreak":0,"blocked":[]} -->

**Last assessed:** 2026-11-10
<!-- probe-ref: {"symbols":{},"vix":19.92,"daysBand":"medium:8+","adjacentIds":["adp-employment-2026-12-02","aws-reinvent-2026","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","construction-spending-2026-12-01","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","eia-steo-2026-12-08","eroc-lockup-expiry-2026-12-06","eurostat-hicp-flash-2026-12-01","fomc-blackout-start-2026-11-28","georgia-senate-runoff-2026-12-01","inio-lockup-expiry-2026-11-30","intl-trade-full-report-2026-12-08","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-balance-of-payments-2026-12-08","jgb-2y-auction-2026-11-30","jobs-2026-12-04","jolts-2026-12-01","m3-full-report-2026-12-03","msft-annual-meeting-2026-12-08","opec-plus-meeting-2026-11-29","pbls-lockup-expiry-2026-12-06","productivity-costs-q3-revised-2026-12-08","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sp-rebalance-proforma-2026-12-04","spcx-lockup-expiry-2026-12-08","treasury-10y-note-2026-12-08","treasury-3y-note-2026-12-07","umich-sentiment-prelim-2026-12-04"],"adjacentStrongIds":["ism-manufacturing-2026-12-01","jobs-2026-12-04","spcx-lockup-expiry-2026-12-08"],"screenStreak":0,"blocked":[]} -->

**Last assessed:** 2026-11-17
<!-- probe-ref: {"symbols":{},"vix":22.91,"daysBand":"medium:8+","adjacentIds":["adp-employment-2026-12-02","aws-reinvent-2026","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","construction-spending-2026-12-01","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","eia-steo-2026-12-08","eroc-lockup-expiry-2026-12-06","eurostat-hicp-flash-2026-12-01","fomc-blackout-start-2026-11-28","georgia-senate-runoff-2026-12-01","inio-lockup-expiry-2026-11-30","intl-trade-full-report-2026-12-08","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-balance-of-payments-2026-12-08","jgb-2y-auction-2026-11-30","jobs-2026-12-04","jolts-2026-12-01","m3-full-report-2026-12-03","msft-annual-meeting-2026-12-08","opec-plus-meeting-2026-11-29","pbls-lockup-expiry-2026-12-06","productivity-costs-q3-revised-2026-12-08","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sp-rebalance-proforma-2026-12-04","spcx-lockup-expiry-2026-12-08","treasury-10y-note-2026-12-08","treasury-3y-note-2026-12-07","umich-sentiment-prelim-2026-12-04"],"adjacentStrongIds":["ism-manufacturing-2026-12-01","jobs-2026-12-04","spcx-lockup-expiry-2026-12-08"],"screenStreak":0,"blocked":[]} -->

**Last assessed:** 2026-11-24
<!-- probe-ref: {"symbols":{},"vix":26.62,"daysBand":"medium:8+","adjacentIds":["adp-employment-2026-12-02","aws-reinvent-2026","boe-dmp-2026-12-04","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","construction-spending-2026-12-01","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","eia-steo-2026-12-08","eroc-lockup-expiry-2026-12-06","eurostat-hicp-flash-2026-12-01","fomc-blackout-start-2026-11-28","georgia-senate-runoff-2026-12-01","inio-lockup-expiry-2026-11-30","intl-trade-full-report-2026-12-08","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-balance-of-payments-2026-12-08","japan-gdp-q3-second-2026-12-08","jgb-2y-auction-2026-11-30","jobs-2026-12-04","jolts-2026-12-01","m3-full-report-2026-12-03","msft-annual-meeting-2026-12-08","opec-plus-meeting-2026-11-29","pbls-lockup-expiry-2026-12-06","productivity-costs-q3-revised-2026-12-08","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sp-rebalance-proforma-2026-12-04","spcx-lockup-expiry-2026-12-08","treasury-10y-note-2026-12-08","treasury-3y-note-2026-12-07","umich-sentiment-prelim-2026-12-04"],"adjacentStrongIds":["ism-manufacturing-2026-12-01","ism-services-2026-12-03","jobs-2026-12-04","spcx-lockup-expiry-2026-12-08"],"screenStreak":0,"blocked":[]} -->

**Last assessed:** 2026-11-26
<!-- probe-ref: {"symbols":{},"vix":28.29,"daysBand":"medium:8+","adjacentIds":["adp-employment-2026-12-02","aws-reinvent-2026","boe-dmp-2026-12-04","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","construction-spending-2026-12-01","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","eia-steo-2026-12-08","eroc-lockup-expiry-2026-12-06","eurostat-hicp-flash-2026-12-01","fomc-blackout-start-2026-11-28","georgia-senate-runoff-2026-12-01","inio-lockup-expiry-2026-11-30","intl-trade-full-report-2026-12-08","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-balance-of-payments-2026-12-08","japan-gdp-q3-second-2026-12-08","jgb-2y-auction-2026-11-30","jobs-2026-12-04","jolts-2026-12-01","m3-full-report-2026-12-03","msft-annual-meeting-2026-12-08","opec-plus-meeting-2026-11-29","pbls-lockup-expiry-2026-12-06","productivity-costs-q3-revised-2026-12-08","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sp-global-investment-manager-index-2026-12-15","sp-rebalance-proforma-2026-12-04","spcx-lockup-expiry-2026-12-08","treasury-10y-note-2026-12-08","treasury-3y-note-2026-12-07","umich-sentiment-prelim-2026-12-04"],"adjacentStrongIds":["ism-manufacturing-2026-12-01","ism-services-2026-12-03","jobs-2026-12-04","spcx-lockup-expiry-2026-12-08"],"screenStreak":0,"blocked":[]} -->

**Last assessed:** 2026-11-28
<!-- probe-ref: {"symbols":{},"vix":23.81,"daysBand":"medium:0+","adjacentIds":["adp-employment-2026-12-02","aws-reinvent-2026","boe-dmp-2026-12-04","bowman-oversight-testimony-2026-12-01","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","construction-spending-2026-12-01","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","eia-steo-2026-12-08","eroc-lockup-expiry-2026-12-06","eurostat-hicp-flash-2026-12-01","fomc-blackout-start-2026-11-28","georgia-senate-runoff-2026-12-01","inio-lockup-expiry-2026-11-30","intl-trade-full-report-2026-12-08","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-balance-of-payments-2026-12-08","japan-gdp-q3-second-2026-12-08","jgb-2y-auction-2026-11-30","jobs-2026-12-04","jolts-2026-12-01","m3-full-report-2026-12-03","msft-annual-meeting-2026-12-08","opec-plus-meeting-2026-11-29","pbls-lockup-expiry-2026-12-06","productivity-costs-q3-revised-2026-12-08","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sp-global-investment-manager-index-2026-12-15","sp-rebalance-proforma-2026-12-04","spcx-lockup-expiry-2026-12-08","treasury-10y-note-2026-12-08","treasury-3y-note-2026-12-07","umich-sentiment-prelim-2026-12-04"],"adjacentStrongIds":["ism-manufacturing-2026-12-01","ism-services-2026-12-03","jobs-2026-12-04","spcx-lockup-expiry-2026-12-08"],"screenStreak":0,"blocked":[]} -->

**Last assessed:** 2026-11-30
<!-- probe-ref: {"symbols":{},"vix":23.81,"daysBand":"medium:0+","adjacentIds":["adp-employment-2026-12-02","aws-reinvent-2026","boe-dmp-2026-12-04","bowman-oversight-testimony-2026-12-01","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","construction-spending-2026-12-01","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","eia-steo-2026-12-08","eroc-lockup-expiry-2026-12-06","eurostat-hicp-flash-2026-12-01","fomc-blackout-start-2026-11-28","georgia-senate-runoff-2026-12-01","inio-lockup-expiry-2026-11-30","intl-trade-full-report-2026-12-08","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-balance-of-payments-2026-12-08","japan-gdp-q3-second-2026-12-08","jgb-2y-auction-2026-11-30","jobs-2026-12-04","jolts-2026-12-01","m3-full-report-2026-12-03","msft-annual-meeting-2026-12-08","opec-plus-meeting-2026-11-29","pbls-lockup-expiry-2026-12-06","productivity-costs-q3-revised-2026-12-08","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sp-global-investment-manager-index-2026-12-15","sp-rebalance-proforma-2026-12-04","spcx-lockup-expiry-2026-12-08","treasury-10y-note-2026-12-08","treasury-3y-note-2026-12-07","umich-sentiment-prelim-2026-12-04"],"adjacentStrongIds":["ism-manufacturing-2026-12-01","ism-services-2026-12-03","jobs-2026-12-04","spcx-lockup-expiry-2026-12-08"],"screenStreak":1} -->

**Last assessed:** 2026-12-02
<!-- probe-ref: {"symbols":{},"vix":19.26,"daysBand":"medium:0+","adjacentIds":["adp-employment-2026-12-02","aws-reinvent-2026","boe-dmp-2026-12-04","bowman-oversight-testimony-2026-12-01","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","construction-spending-2026-12-01","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","eia-steo-2026-12-08","eroc-lockup-expiry-2026-12-06","eurostat-hicp-flash-2026-12-01","fomc-blackout-start-2026-11-28","georgia-senate-runoff-2026-12-01","inio-lockup-expiry-2026-11-30","intl-trade-full-report-2026-12-08","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-balance-of-payments-2026-12-08","japan-gdp-q3-second-2026-12-08","jgb-2y-auction-2026-11-30","jobs-2026-12-04","jolts-2026-12-01","m3-full-report-2026-12-03","msft-annual-meeting-2026-12-08","opec-plus-meeting-2026-11-29","pbls-lockup-expiry-2026-12-06","productivity-costs-q3-revised-2026-12-08","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sp-global-investment-manager-index-2026-12-15","sp-rebalance-proforma-2026-12-04","spcx-lockup-expiry-2026-12-08","treasury-10y-note-2026-12-08","treasury-3y-note-2026-12-07","umich-sentiment-prelim-2026-12-04"],"adjacentStrongIds":["ism-manufacturing-2026-12-01","ism-services-2026-12-03","jobs-2026-12-04","spcx-lockup-expiry-2026-12-08"],"screenStreak":0,"blocked":[]} -->

## Outcome

**Assessed 2026-12-04 (D+1, inside the close-out window).** `rates` event, `symbols: []`: no
`earnings-cycle`/`intraday-edges` target applies, so the instrument cache bust
(`rm -rf node_modules/.cache/earnings-cycle node_modules/.cache/intraday-edges`) was run and had nothing to
clear (recorded, not skipped silently). Every number below is a fresh pull this session, never carried from a
prior row: treasurydirect `xml/A_20261203_1.xml` to `_6.xml` (HTTP 200; `_7` is a 404, so the announcement is
exactly six securities, as the Tentative Auction Schedule named), the `TA_WS/securities/announced` feed
(HTTP 200), fiscaldata `auctions_query` (HTTP 200, but its newest auction is 10-22, so it served only the
base-rate runs), Treasury's daily par-curve XML (HTTP 200) and Yahoo daily bars for `^VIX`/`^TNX`/`^TYX`.

### The announcement, re-pulled from the primary

| Security | CUSIP | Reopening? | Offering | Auction (competitive close, ET) | Issue/settle |
|---|---|---|---|---|---|
| 13-Week BILL | 912797WK9 | Yes | **$95B** | 2026-12-07, 11:30 AM | 2026-12-10 |
| 26-Week BILL | 912797VF1 | Yes | **$82B** | 2026-12-07, 11:30 AM | 2026-12-10 |
| **3-Year NOTE** | 91282CSB8 | **No, new issue** | **$58B** | 2026-12-07, 1:00 PM | 2026-12-15 |
| 6-Week BILL | 912797TM9 | Yes | **$90B** | 2026-12-08, 11:30 AM | 2026-12-10 |
| **9-Year 11-Month NOTE** (10-Year) | 91282CRX1 | **Yes, reopening** | **$39B** | 2026-12-08, 1:00 PM | 2026-12-15 |
| **29-Year 11-Month BOND** (30-Year) | 912810UY2 | **Yes, reopening** | **$22B** | 2026-12-10, 1:00 PM | 2026-12-15 |

All six carry `AnnouncementDate` 2026-12-03; the XML `Last-Modified` is 16:01:05 to 16:01:07 GMT (11:01 ET) and
the feed's `updatedTimestamp` runs 11:02:13 to 11:05:20 ET. The ~11:00 ET slot this ledger had marked as standing
convention and not separately sourced is now observed. Auction dates and times match the Tentative Schedule rows
the initial research read (12-07, 12-08, 12-10; settle 12-10 and 12-15).

### Forward tests

- **FT-1: pass** (scored in its fragment). 3-Year new issue **$58B**, 10-Year **reopening $39B**, 30-Year
  **reopening $22B**, all three settling 2026-12-15. The size correction the event existed to make held: the
  seeding proposal's $58B/$42B/$25B was wrong on both long legs. **Weak pass, disclosed:** the sizes were already
  published in `sb0678`'s Dec-26 row, so this confirms a published number.
- **FT-2: pass, with the second clause vacuous.** 13-Week **$95B** and 26-Week **$82B** equal their 11-30
  auctions, and no leg moved off its preceding comparable print, so the "if any leg moves it is the 6-week"
  clause was never exercised. **Disclosed:** the 6-Week printed **$90B**, a repeat of the 11-19 and 11-25
  announcements; its December base rate is now **1 move in 3** (2024 cut, 2025 repeat, 2026 repeat), not 1 in 2.
  The 12-01 short-bill step-down read as a "supportive tell" at the 12-02 pulse did not carry into the 6-Week.

### Stance vs. what printed

- **Five legs scheduled-nil, as called: now six of six.** The stance expected the 6-week to be "the only live
  number, direction down"; it was flat at $90B, so the announcement was a **full six-for-six repeat**, the same
  result as the 2025-12-04 twin and the second December in a row with no changed number. That adds a
  measurement to the information-content call: every number at both of the last two comparable announcements
  had already been published or already printed.
- **The 6-week's down move had already happened.** The stance called its direction down into the December 15
  tax date; the $100B to $90B cut landed on 11-19, two announcements before this one, so by 12-03 there was
  nothing left to cut. FT-2 only named the 6-week as the leg that would move *if any did*, so no registered
  test missed, but the stance's "only live number" framing overrated the leg.

### Kill switches, adjudicated

All clear. No coupon-size change at 11-04 (Dec-26 cells 3Y 58, 10Y `R` 39, 30Y `R` 22), no coupon or CMB action
between refundings, the "at least the next several quarters" frame unqualified in anything read, no 13W/26W
change at any announcement from 11-05 to 12-03, and the announcement date held at 12-03. The calendar file
stays `estimate`: this lane does not flip a date it discovered in-sweep, and the sibling closed outs left theirs
the same way.

### Market reading (context, not a score)

Treasury par, 12-02 to 12-03: 2Y **4.86 to 4.86** · 5Y **4.91 to 4.92** · 10Y **5.07 to 5.08** · 30Y **5.42 to
5.42**. `^TNX` closed 5.076 on both days and `^TYX` 5.425 to 5.418. A flat reaction on the day the block was
announced, as expected of a repeat; the 12-01 yield jump (10Y 4.92 to 5.05) preceded it and was not supply news.
`^VIX` **18.38 to 18.46**, down from 23.81 at the 11-28 row. The auctions themselves (3Y 12-07, 10Y 12-08, 30Y
12-10) belong to their own events' ledgers. Nothing here changes the call; `symbols: []`, no options leg.

### What the loop still asked a person to do (LEARNING-LOOP census)

Nothing manual in sense or verify: the announcement primaries, the feed and the par curve are all fetchable by
script. Both tests were scoreable the day after the release, so the scheduled score-by date worked as designed.

**Last assessed:** 2026-12-04
<!-- probe-ref: {"symbols":{},"vix":18.46,"daysBand":"medium:0+","adjacentIds":["adp-employment-2026-12-02","aws-reinvent-2026","boe-dmp-2026-12-04","bowman-oversight-testimony-2026-12-01","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","construction-spending-2026-12-01","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","eia-steo-2026-12-08","eroc-lockup-expiry-2026-12-06","eurostat-hicp-flash-2026-12-01","fomc-blackout-start-2026-11-28","georgia-senate-runoff-2026-12-01","inio-lockup-expiry-2026-11-30","intl-trade-full-report-2026-12-08","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-balance-of-payments-2026-12-08","japan-gdp-q3-second-2026-12-08","jgb-2y-auction-2026-11-30","jgb-30y-auction-2026-12-08","jobs-2026-12-04","jolts-2026-12-01","m3-full-report-2026-12-03","msft-annual-meeting-2026-12-08","opec-plus-meeting-2026-11-29","pbls-lockup-expiry-2026-12-06","productivity-costs-q3-revised-2026-12-08","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sp-global-investment-manager-index-2026-12-15","sp-rebalance-proforma-2026-12-04","spcx-lockup-expiry-2026-12-08","treasury-10y-note-2026-12-08","treasury-3y-note-2026-12-07","umich-sentiment-prelim-2026-12-04"],"adjacentStrongIds":["ism-manufacturing-2026-12-01","ism-services-2026-12-03","jobs-2026-12-04","spcx-lockup-expiry-2026-12-08"],"screenStreak":0,"blocked":[]} -->
