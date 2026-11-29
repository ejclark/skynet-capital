# FOMC communications blackout begins (through 2026-12-10) — fomc-blackout-start-2026-11-28

**Kind:** macro-print · **Date:** 2026-11-28 (confirmed, FED: federalreserve.gov "FOMC Trading and External Communications Blackout Calendar" PDF — rule text re-fetched and decompressed 2026-08-31, applied to the confirmed Dec 8–9 FOMC) · **Impact:** medium
**Last assessed:** 2026-08-31
<!-- probe-ref: {"symbols":{},"vix":14.43,"daysBand":"medium:31+","adjacentIds":["aws-reinvent-2026","beige-book-2026-11-25","georgia-senate-runoff-2026-12-01","pce-2026-11-25"],"screenStreak":0} -->

## At a glance

**TL;DR.** This gate is neither September's nor October's. **The finding is that the blackout
outlives the decision by a full session, and the November CPI lands in that overhang.** The Fed
decides 2026-12-09 with a dot plot, holds a presser at 14:30 — and then CPI prints 08:30 on
**2026-12-10** while no FOMC participant may say a word until **Friday 2026-12-11**. In each of
2021, 2022, 2023 and 2024 the Committee saw the November CPI *before* deciding; 2025 missed it only
because the shutdown delayed the print, so **2026 is the first unforced miss in six years** (all
dates verified against BLS release archives today). Payrolls **12-04** also land inside the gate,
though that is an ordinary configuration, not the novelty. The fiscal risk narrowed on 2026-10-30: the CR was
enacted (H.R. 6500, signed 09-02) and runs to **2026-12-11**, the day after the gate lifts, so a
lapse can no longer delete jobs 12-04 or CPI 12-10 (`estimate`; a second CR is the press-expected
path, widens caution, licenses nothing). Date is **confirmed** — the Fed's blackout PDF was parsed 08-31.
No directional call. The one thing this doc adds to the calendar is a **one-session extension**.

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today | **Stand aside** — nothing to trade | High | D-29, no issuer, no printed number; a gate changes who may speak, not what anything is worth | An FOMC participant making on-record monetary-policy remarks on or after **2026-11-28**, which would mean the gate is not the constraint this doc rests on |
| This week | **No action here — Fed voices run 11-06 → 11-20 (Bowman, Waller, Barr, Jefferson, Warsh, Cook), all before the gate and none on 11-28** | High | The Board's November page (re-read 11-06) now lists Waller's *Economic Outlook* 11-10 plus Bowman, Barr and Jefferson 11-09 → 11-13, then silence to the gate; minutes 11-18 | Any FOMC participant speaking on the record between **2026-11-14** and the 11-28 gate start that changes the December hike read — the deadline moves from 11-25 to that date |
| This month | **Do not pre-position; December is two-sided (hike modal), so the closed channel matters** | Medium | The Fed hiked 09-16 and held 10-28 on a 10–2 vote with two hike dissents; press-relayed December hike odds are ~84–85% (not re-fetched) | Hike odds below ~40%, or cut odds off 0%, before **2026-11-28** — the two-sidedness that makes the gate matter goes away |
| This quarter | **Extend the December flat-or-defined-risk window by one session: 12-09 → 12-11, not 12-09 → 12-10** | Medium | The gate is still up when CPI prints **12-10**, so a print that contradicts the dots has no official interpreter until **12-11** | BLS moving the November CPI to on or before **2026-12-09**, or any FOMC participant speaking on **2026-12-10** — either restores the interpretation channel inside the print |

**Signals & conditions** — the buy/sell/hold triggers:

- **Deadline, not a trade** — anything needing a Fed voice resolves by the **2026-11-25** close; the Board's November page lists its last speech on **11-20** (re-read 11-13), 11-26 is closed and 11-27 is a 1 p.m. half session.
- **The one rule this doc adds** — flat or defined-risk **2026-12-09 → 2026-12-11**, one session past [`fomc-2026-12-09.md`](fomc-2026-12-09.md)'s own 12-09 → 12-10 window.
- **Never** — treat the gate itself as an entry signal; it has no issuer and prints no number.
- **The branch to pre-decide** — the CR cliff (`estimate`): the enacted CR funds to **12-11** (H.R. 6500, signed 09-02), so a lapse starts **12-12**, after jobs 12-04 and CPI 12-10; the 12-04 House date is dead. A second CR is the press-expected path.
- **Watch (dated)** — PCE + Beige Book **11-25** · half session **11-27** · gate falls **11-28** · jobs **12-04** · FOMC + dots **12-09** · CPI **12-10** · gate lifts end of **12-10** · first legal Fed voice **12-11** · PPI **12-15** · Dec-meeting minutes **12-30** (est).
- **Relevance kill** — hike odds back below ~40%, or cut odds off 0%, before **2026-11-28**: the two-sidedness that makes a closed interpretation channel matter goes away.

## Initial research

### The question, plainly

The blackout for the Dec 8–9 FOMC starts 2026-11-28. Its two siblings reached opposite conclusions —
[September](fomc-blackout-start-2026-09-05.md) called a no-short-vol window because top-tier data was
trapped inside the gate; [October](fomc-blackout-start-2026-10-17.md) explicitly refused to inherit
that rule because its corridor was empty. So the question is which shape December has, and whether
either existing rule transfers.

**One-line verdict:** neither. December's corridor is *fuller* than September's — it contains
payrolls, the decision itself and a CPI — but the exposure that fullness creates is already owned by
[`fomc-2026-12-09.md`](fomc-2026-12-09.md). What is genuinely this event's own is a scheduling
artifact nobody has priced: **the gate stays up for one full session after the decision, and the
November CPI lands in it.** Date **confirmed**; no directional call.

**Method:** sourced web research per [`EVENT-RESEARCH.md`](../../process/EVENT-RESEARCH.md) —
federalreserve.gov and bls.gov primaries fetched and parsed directly today (2026-08-31), the repo's
own calendar queried for the corridor, a six-year base rate built by probing BLS's release archive by
URL, VIX read from CBOE's own history file. No price instruments run: `symbols: []`, no issuer.

### Conviction legs, tested

1. **The date derives from a Fed primary source — flipped `estimate` → `confirmed`.** SUPPORTED.
   `fomc-blackout-period-calendar.pdf` was re-fetched today and its content streams inflated; the
   footnote states the policy verbatim: *"The blackout period will begin at 12:00 a.m. Eastern Time
   the second Saturday before a meeting and end at 11:59 p.m. Eastern Time the day after a meeting.
   For example, if the Committee meeting starts on a Tuesday, the blackout period will begin at the
   start of the Saturday that falls ten days earlier, and if the meeting ends on a Wednesday, the
   blackout period will end at the end of Thursday."* The FOMC calendar, re-fetched the same session,
   lists **December 8-9\*** with the asterisk footnoted *"Meeting associated with a Summary of
   Economic Projections."* Dec 8 2026 is a Tuesday and Dec 9 a Wednesday, so the source's own worked
   example applies with no judgment of mine: ten days earlier is **Saturday 2026-11-28**, and the end
   is the end of **Thursday 2026-12-10**. The calendar entry's standing note — that the date was
   arithmetic rather than a published row — is now closed.

2. **The gate outlives the decision by one session, and the November CPI lands in the overhang.**
   SUPPORTED — this is the doc's headline, and it is the reason this event is not a duplicate of
   [`fomc-2026-12-09.md`](fomc-2026-12-09.md). BLS's own release schedule, fetched today with a full
   browser header set (the page 403s to plain fetchers), lists **"November 2026 | Dec. 10, 2026"** for
   the CPI. The decision is 12-09 at 14:00 with a 14:30 presser; the gate runs to 23:59 on 12-10. So
   the sequence is: dots published → presser → **~18.5 hours** → a fresh inflation print that the dots
   never saw → **a full session in which no participant may respond** → first legal Fed voice Friday
   **2026-12-11**. That configuration is unusual, and the base rate is verified rather than
   remembered — each row's CPI date was confirmed by fetching the BLS archive URL that encodes it
   (e.g. `news.release/archives/cpi_12112024.htm` returns "2024 M11 Results"), and each blackout start
   is the leg-1 rule applied to the meeting's own Tuesday:

   | Year | Dec FOMC | Blackout start (derived) | Nov-data CPI | Seen before the decision? |
   |---|---|---|---|---|
   | 2021 | Dec 14–15 | Sat Dec 4 | Dec 10 | Yes (inside the gate, before the vote) |
   | 2022 | Dec 13–14 | Sat Dec 3 | Dec 13 | Yes (morning of day 1) |
   | 2023 | Dec 12–13 | Sat Dec 2 | Dec 12 | Yes (morning of day 1) |
   | 2024 | Dec 17–18 | Sat Dec 7 | Dec 11 | Yes |
   | 2025 | Dec 9–10 | Sat Nov 29 | Dec 18 | **No** — shutdown-delayed |
   | 2026 | Dec 8–9 | **Sat Nov 28** | **Dec 10** | **No** — ordinary scheduling |

   Four straight years where the Committee had the November CPI in hand; 2025 lost it to the lapse;
   **2026 is the first unforced miss in the sample.** The consequence is not directional — it is that
   the 12-09 presser is the *only* official commentary this cycle, and it is delivered before the
   data that could contradict it, with the rebuttal channel shut for a session.

3. **Payrolls print inside the gate — real, but this is the ordinary configuration, not the news.**
   SUPPORTED, and deliberately not weighted. BLS's schedule (same fetch) lists **"November 2026 |
   Dec. 04, 2026"** for the Employment Situation — inside 11-28 → 12-10, and the last labor input the
   December SEP gets. But the same archive probe shows this is common: 2023's jobs report (Dec 8)
   also landed inside its gate; 2021 (Dec 3), 2022 (Dec 2) and 2024 (Dec 6) each missed by a single
   day; 2025's (Dec 16) came after the meeting entirely. An uninterpreted payrolls print into a
   dot-plot meeting is a recurring feature of the December calendar, so it belongs in the record but
   earns no special caution of its own.

4. **The run-up is a holiday half-week, and the November Board calendar lists no speeches at all.**
   SUPPORTED, with the caveat every calendar snapshot carries. federalreserve.gov's November 2026
   calendar, fetched today, contains exactly three non-statistical items: **FOMC Minutes 11-18**
   (14:00, Oct 27–28 meeting), the **Beige Book 11-25** (14:00), and the Thanksgiving holiday notice
   for **11-26** — no governor speech, no Board event, no president. The two final SEP inputs both
   land on **11-25**: `pce-2026-11-25` (08:30, confirmed, high — the last PCE the December FOMC ever
   sees) and the Beige Book, with nothing scheduled to interpret either. Then 11-26 is closed and
   11-27 a 1 p.m. early close, so the practical deadline for a Fed voice is the **11-25 close**, two
   sessions earlier than the gate itself implies. *Caveat:* the November page was last updated
   2025-11-03 and the December page 2025-06-24; the Board adds speeches on short notice and regional
   presidents appear on district sites, not here. This is the first leg the next pulse re-checks.

5. **Whichever CR is enacted, its expiry lands inside or on the edge of this gate.** SUPPORTED, and
   it is the largest tail in the corridor. The tracked `government-funding-deadline-2026-09-30` entry
   (`estimate`) records that the **House CR runs to 2026-12-04** (passed 07-21, 220–205) and the
   **Senate's to 2026-12-11** (passed 08-08, 90–6), with neither enacted as of its 08-29 check;
   corroborated today against NACo's and House Appropriations' own summaries. Both candidate dates
   fall in this window's corridor: **12-04 is jobs day and sits inside the gate**, **12-11 is the day
   after it lifts and the day after CPI**. The 2025 precedent recorded in that same entry is that BLS
   does not publish through a lapse — it skipped an Employment Situation and cancelled the October
   CPI outright. So a lapse at a 12-04 expiry plausibly removes **jobs 12-04** *and* **CPI 12-10** —
   both remaining checks on the dot plot — while the Committee is barred from commenting on the
   vacuum. Because the deadline entry is `estimate` and no CR is enacted, this widens caution and
   licenses nothing; the honest response is a pre-decided branch, not a position.

6. **What the gate actually contains, end to end — this is not October's empty corridor.**
   SUPPORTED (repo calendar query, 2026-11-28 → 2026-12-10). Inside: **AWS re:Invent 11-30 → 12-04**
   (AMZN, confirmed, medium — a corporate catalyst with no Fed interaction), the **Georgia Senate
   runoff 12-01** (`estimate`, conditional, and its own research collapsed the probability to a
   two-name ballot that clears 50% by arithmetic), **jobs 12-04**, **FOMC + SEP 12-08/09**, **CPI
   12-10**. October's window had eight consecutive sessions with no tracked event in them; December's
   has the year's two biggest macro prints plus the decision. September's *shape* substantially
   returns — but its rule still does not transfer, for the reason in leg 7.

7. **September's blanket "no short vol across the window" does not transfer; the honest version is a
   one-session extension of the FOMC doc's rule.** MIXED — and this is where the doc earns its keep.
   September's rule covered 09-05 → 09-16 because PPI and CPI were trapped inside a gate with the
   decision at the end. Here the analogous exposure is *already called*:
   [`fomc-2026-12-09.md`](fomc-2026-12-09.md) states the deployable rule as **"flat or defined-risk
   across the Dec 9–10 double print."** Blanketing 11-28 → 12-10 would be thirteen days of refusal to
   buy one session of coverage that doc lacks — a bad trade in attention, and duplicated governance
   besides. So the marginal, non-duplicative contribution is narrow and specific: **move that
   window's right edge from 12-10 to 12-11**, because the gate keeps the damping channel closed
   through the 12-10 close and the first permitted official response is Friday 12-11. Everything else
   about December's volatility setup belongs to the FOMC doc, not this one.

8. **Our exposure is inherited, not direct.** SUPPORTED. `symbols: []`. The sensitivity ranking is
   [`fomc-2026-12-09.md`](fomc-2026-12-09.md)'s and is unchanged by a communications gate: on a
   hawkish surprise, long-duration tech sold and the front end up, with CRWV the highest-beta
   expression among tracked names. Regime read as of today: the target range has been held at
   **3.50–3.75%**, July minutes carried **three dissents favouring an immediate increase**, forward
   curves price a year-end funds rate near **~3.90%** and prediction markets ~**67.5%** for at least
   one 2026 hike (press and prediction-market snapshots, checked 2026-08-31, drifting daily). Since
   **12-09 is the last FOMC of 2026**, whatever hike probability survives the September and October
   meetings lands on the one decision whose data checks this gate disarranges. VIX closed **14.43** on
   2026-08-28 (CBOE `VIX_History.csv`, fetched today) — cheap, and unchanged from the sibling docs.

### What plays the conditions support (date confirmed)

None directional. One deadline, one one-session rule extension, one branch to pre-decide:

- **A deadline, not a trade.** Anything depending on a Fed voice resolves by the **2026-11-25**
  close — not 11-27, because nothing is scheduled to speak in the half-week between.
- **The extension.** Flat or defined-risk **12-09 → 12-11**, one session wider than
  [`fomc-2026-12-09.md`](fomc-2026-12-09.md)'s window, purely because the gate outlasts the decision.
- **Pre-decide the CR branch** before the enacted CR's expiry is known. If funding lapses at a 12-04
  expiry, treat the 12-09 dots as a decision taken on data that will not be checked — and write down
  *then* what changes, rather than forming the view mid-gate with no print and no Fed voice.

Explicitly **not** carried over: September's thirteen-day blanket no-short-vol window (its coverage
duplicates the FOMC doc), and October's "the corridor is empty" conclusion (it is plainly false here).

### Honest limits

Leg 4 is a calendar snapshot published a year in advance — speeches get added late and regional
presidents are not listed — so "no scheduled Fed voice" is a statement about today's schedule only.
On the date: I decoded the PDF's **rule text and worked example**, not the shaded cells of its 2026
grid (the graphics layer does not decode), but the worked example covers a Tuesday-start/Wednesday-end
meeting, which is exactly this configuration, so the derivation is the source's rather than mine.
Leg 5 rests on one lapse precedent (2025) and on two *unenacted* CRs whose dates can move in
conference. The leg-2 table is six years verified by archive-URL existence — it establishes that the
configuration is unusual, not how it resolves; n=6 supports no probability estimate, and I found no
study measuring what a post-decision CPI does inside a live blackout. Rate-odds and forward-curve
figures are press/prediction-market snapshots that drift daily. "Inside the gate" throughout is a
statement about **our** nine-name calendar, not the tape — December carries broad-market catalysts
this book does not track.

## Stance & kill switches

**Stance (date confirmed):** the December blackout is **neither September's refusal window nor
October's empty corridor**. Its own contribution is exactly three things: a **deadline at the
2026-11-25 close** (the last day anything is scheduled to speak, two sessions before the gate); a
**one-session extension** of [`fomc-2026-12-09.md`](fomc-2026-12-09.md)'s flat-or-defined-risk rule,
from 12-09 → 12-10 out to **2026-12-11**, because the November CPI prints 12-10 into a gate that is
still up; and a **pre-decided branch** for the funding cliff that both candidate CR end-dates put
inside or on the edge of this window (`estimate` — caution only, never an entry). No directional call
and no size. Everything about the December decision's own volatility remains that doc's call.

**2026-10-30 amendment (the row of the same date is the receipt):** the funding-cliff branch narrows. The
CR was enacted to **12-11**, so a lapse can no longer remove jobs 12-04 or CPI 12-10 inside the gate; it
would start the day after the gate lifts. The deadline, the one-session extension and the date are
unchanged. The vol-premise kill (VIX above ~20) is borderline, not fired (see the row).

**2026-11-06 amendment (the row of the same date is the receipt):** the **vol-premise kill FIRED**: VIX closed
**28.18** on 11-05 (16.61 on 11-04), above the ~20 bar before 12-09. Vol is no longer cheap, so the premise that
a *refusal to sell vol* has a mispricing behind it is retired; what survives is the **defined-risk caution**
only, now with expensive hedges. The one-session extension (flat or defined-risk through **12-11**), the
11-25 deadline and the date are unchanged. Still no directional call and no size.

**2026-11-13 amendment (the row of the same date is the receipt):** the Board's November page now lists Warsh
(11-16), Waller (11-17, 11-20), Barr (11-16, 11-18, 11-19) and Cook (11-20), so the last scheduled Fed voice
is **11-20**, not 11-13. The 11-25 deadline, the 12-11 extension and the date are unchanged; the vol-premise
kill stays fired (VIX 18.70 on 11-12 does not un-fire it). Still no directional call and no size.

**Kill switches:**

- **Date kill:** federalreserve.gov publishing, or credible reporting showing, a blackout start other
  than 2026-11-28 for the Dec 8–9 meeting — or that meeting's date moving. Either breaks leg 1 and
  returns this entry to `estimate`. Score by **2026-11-28**.
- **Overhang kill (the headline):** BLS rescheduling the November CPI to on or before **2026-12-09**.
  The one-session extension loses its subject entirely and this reverts to October's reading. Re-check
  every pulse against bls.gov's CPI schedule.
- **Channel kill:** any FOMC participant making on-record monetary-policy remarks between
  **2026-11-28** and **2026-12-10**, other than the 12-09 statement and presser. The gate would be
  more porous than the rule implies and both the deadline and the extension would be wrong.
- **Branch kill:** full-year FY2027 appropriations enacted, or an enacted CR whose expiry falls
  outside **2026-11-28 → 2026-12-11**. The cliff leaves this corridor and leg 5 retires.
- **Vol-premise kill:** VIX above ~20 before **2026-12-09**. The extension rests on volatility being
  cheap into an unattended-print session; if it has already repriced, the window is priced rather than
  mispriced and a refusal-to-sell-vol rule has no premise.
- **Relevance kill:** hike odds falling back below ~40%, or cut odds moving off 0%, before
  **2026-11-28** — either resolves the two-sidedness that makes a closed interpretation channel matter
  at all, and this reverts to the ordinary technical it usually is.

No forward test registered in [`forward-tests.md`](../forward-tests.md) at D-89 — the stance takes no
position sized to any of the above, and both a scheduling deadline and a one-session widening of
another doc's refusal are rules rather than scoreable market predictions (the same reason both
sibling blackout docs registered none).

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-08-31 | D-89 | Initial research banked (above). **Date flipped `estimate` → `confirmed`**: the Fed's blackout-calendar PDF was re-fetched and inflated today, its footnote states the rule verbatim, and Dec 8–9 is the Tue-start/Wed-end case of the source's own worked example → **gate 2026-11-28 → end of 2026-12-10**; the FOMC calendar re-fetched the same session lists **December 8-9\*** (asterisk = SEP meeting). **Headline finding: the gate outlives the decision by one session and the November CPI lands in the overhang** — BLS primary gives CPI **12-10** (08:30) against a **12-09** decision, so the first legal Fed response to it is **12-11**. Verified base rate from BLS release archives: 2021 (CPI 12-10 / FOMC 12-14–15), 2022 (12-13 / 12-13–14), 2023 (12-12 / 12-12–13) and 2024 (12-11 / 12-17–18) all had the print **before** the vote; 2025 missed it only via shutdown delay (12-18 / 12-09–10); **2026 is the first unforced miss in the sample.** Adjacency sweep: **peers** — none, `symbols: []`, ranking inherited from [`fomc-2026-12-09.md`](fomc-2026-12-09.md) (hawkish → long-duration tech sold, front end up, CRWV highest beta). **Macro** — range held 3.50–3.75%, July minutes carried three dissents for an immediate hike, forward curves ~3.90% year-end, prediction markets ~67.5% for at least one 2026 hike (snapshots, 08-31); 12-09 is the last 2026 meeting, so the residual lands there. **Volatility** — VIX **14.43** at the 08-28 close (CBOE history file, fetched today), unchanged from the sibling docs. **Geopolitical/policy** — the CR cliff is the corridor's largest tail: House CR to **12-04**, Senate CR to **12-11**, neither enacted (repo entry checked 08-29, corroborated today), so whichever passes expires inside or on the edge of this gate, and a 12-04 lapse plausibly deletes **jobs 12-04 and CPI 12-10** on the 2025 precedent. **Event tape** — federalreserve.gov's November calendar lists **no speeches at all** (only minutes 11-18, Beige Book 11-25, Thanksgiving 11-26), so with 11-26 closed and 11-27 a half session the practical deadline is the **11-25 close**; jobs 12-04 inside the gate is real but ordinary (2023 did the same). **One new dated adjacency proposed to `market-events.ts` as `estimate`**: **`fomc-minutes-2026-12-30`** (14:00, minutes of the Dec 8–9 meeting), off federalreserve.gov's December 2026 calendar fetched today. | — (stance set: a deadline at the 2026-11-25 close, a **one-session extension** of the FOMC doc's flat-or-defined-risk window to **2026-12-11**, and a pre-decided CR branch; September's blanket window rule and October's empty-corridor read are both explicitly refused; no directional position) | 2026-09-21 (medium, 31+d band: every 21d) |
| 2026-10-30 | D-29 | **Pulse; the band moved (`medium:31+` to `medium:8+`, 21d to 7d); material on the band, VIX +5.0pt and new strong neighbour `gdp-q3-2026-second-2026-11-25`.** **Overhang (headline):** BLS CPI schedule re-read direct (WebFetch, 10-30): **November CPI Dec. 10, 08:30**, October CPI Nov. 10; kill not fired. **Funding:** the 08-31 branch resolved narrower: H.R. 6500 signed **09-02** (House 370-48), funds to **12-11** (AACOM, iHeart, Fox); the 12-04 House date is dead, so no lapse can delete jobs 12-04 or CPI 12-10, and the cliff now sits the day after the gate lifts (`estimate`; a second CR is press-expected, nothing late-Oct found). Branch kill read strictly (expiry outside 11-28 to 12-11) is not fired. **Channel:** Board November page (fetched direct, stamped last-updated 2025-11-03) lists a **Bowman speech 11-06 12:15** the 08-31 read did not report; unresolved whether the page changed or the first read missed it. It is before the 11-25 deadline, so the deadline stands. December page: FOMC 12-08/09, presser 12-09 14:30, minutes 12-30, no speakers. **Rates:** Fed hiked 09-16 to 3.75-4.00; **10-28 hold, 10-2, Cook and Hammack for a hike** (federalreserve.gov, direct); sibling ledgers carry December hike ~84-85% (press-relayed, not re-fetched), so the relevance kill is not fired. **Vol:** VIX **19.42** (10-30 Yahoo bar, scanner reads it as close; the jobs-11-06 sibling saw 21.89 intraday) vs 14.43 on 08-31; the vol-premise kill (above ~20 before 12-09) is borderline, not scored fired; a close above 20 fires it, and cheap vol is already retired in the 10-17 siblings. **Neighbours:** GDP Q3 second estimate joins PCE and Beige Book on **11-25**, the deadline day. **Peers:** n/a (`symbols: []`). Nothing proposed: every dated neighbour is already on the calendar. No conviction proposals; no forward test, as before. | Narrowed the CR branch only (Stance amendment); deadline, extension and date unchanged | 2026-11-06 (medium, 8+d band: every 7d) |
| 2026-11-06 | D-22 | **Pulse (interval elapsed; run 08:06 UTC, before the 08:30 ET jobs print, so no October jobs actual exists here). Vol-premise kill FIRED.** **Date and overhang:** BLS CPI schedule re-read via WebFetch: **October CPI Nov. 10, November CPI Dec. 10, 08:30**; overhang kill not fired. Fed December page (WebFetch, stamped last-updated 2025-06-24): FOMC **12-08/09**, presser 12-09 14:30, minutes 12-30; date kill not fired. **Channel:** the Board's November page (stamped 2025-11-03) now lists Bowman 11-06, 11-09, 11-10 (x2), 11-13, Waller *Economic Outlook* 11-10, Barr 11-12 and Jefferson 11-13, so the 10-30 row's single-speech read was incomplete; all fall before the 11-25 deadline, none inside 11-28 to 12-10, channel kill not fired. **Vol (the finding):** Yahoo daily bar, VIX close 11-05 **28.18** (16.61 on 11-04, 19.42 on 10-30), SPX -4.36%, QQQ -6.49%, 10Y 4.837% (yields down, a risk-off tape, per sibling ledgers); the 10-30 row said a close above 20 fires the vol-premise kill, so it **fires**. See Stance amendment. **Rates:** December hike odds ~66-69% (Kitco, relayed by the jobs-11-06 ledger, not CME, not re-fetched) from ~84% on 11-04; no source shows cut odds off 0%, so the relevance kill (hike odds below ~40%, or cut odds off 0%) is not fired but is nearer. **Funding:** a search for a second-CR or December appropriations fact found only pre-2026 decoys; the enacted CR to 12-11 stands (carried from the 10-30 row), branch kill not fired. **Peers:** n/a (`symbols: []`). **Neighbours:** corridor now adds `eurostat-hicp-flash-2026-12-01`, `industrial-production-annual-revision-2026-11-24` and `opec-plus-meeting-2026-11-29`; all already tracked, nothing proposed. Declared intents and conviction proposals: both `[]`. No forward test, as before. | Vol-premise kill fired: the vol-is-cheap premise retired, defined-risk caution and the 12-11 extension kept (Stance amendment) | 2026-11-13 (medium, 8+d band: every 7d) |
| 2026-11-13 | D-15 | **Pulse (interval elapsed).** **Date/overhang:** BLS CPI schedule (WebFetch): **Oct CPI 11-10, Nov CPI Dec. 10 08:30**; overhang kill not fired. Fed December page (stamped 2025-06-24): FOMC **12-08/09**, presser 12-09 14:30, minutes 12-30, no speakers; date kill not fired. **Channel (finding):** the Board's November page (stamp 2025-11-03) now also lists **Chairman Warsh 11-16** (SF Fed conference remarks), **Waller 11-17 and 11-20**, **Barr 11-16, 11-18, 11-19** and **Cook 11-20** (Chile, "U.S. Economy in Global Context"); the 11-06 row said the last speech was 11-13. All sit before the 11-25 deadline and none inside 11-28 to 12-10, so channel kill not fired and the deadline stands, but the last *scheduled* policy-adjacent voice is now **11-20**, not 11-13. **Rates:** Oct CPI headline +0.4% vs +0.3% expected (search-grade); Dec hike odds ~85% (CME and Polymarket, relayed by press, not re-fetched; 66-69% on 11-06); Waller backs 25bp and would consider 50bp if monthly core stays near 0.3%; relevance kill not fired. **Vol:** VIX close **18.70** on 11-12 (Yahoo; 28.18 on 11-05, 19.92 on 11-09), back under 20, but the vol-premise kill fired on 11-05 and stays fired (one-way). **Funding:** the enacted CR still funds to **12-11**; no second CR found; branch kill not fired. **Peers:** n/a (`symbols: []`). **Neighbours:** new in the 5-day corridor, all already tracked: `ism-manufacturing-2026-12-01` (confirmed/high, now strong), `challenger-job-cuts-2026-12-03`, `china-ga-ge-sb-suspension-expiry-2026-11-27`; nothing proposed, nothing dated past the horizon found. Declared intents and conviction proposals: both `[]`. No forward test, as before. | Stance amendment (11-13): last scheduled Fed voice moved 11-13 to 11-20; deadline, extension, date unchanged | 2026-11-20 (medium, 8+d band: every 7d) |
| 2026-11-20 | D-8 | **Pulse (interval elapsed).** **Date/overhang:** BLS CPI schedule (WebFetch): **Oct CPI 11-10, Nov CPI Dec. 10 08:30**; overhang kill not fired. **Channel:** Fed November page (stamp 2025-11-03) re-read: last scheduled voice still **Cook 11-20** (Chile); nothing 11-28 to 12-10; Oct-meeting minutes released 11-18 (2:00 p.m.); channel kill not fired, 11-25 deadline stands. **Rates (search-grade, not re-fetched):** Dec hike odds ~88% (CME FedWatch via Bitcoin.com, 11-14), 25bp modal; Cook and Hammack dissented for a hike 10-28; minutes content not confirmed; relevance kill not fired. **Vol:** VIX **28.44** at the 11-19 close (scanner read; CBOE file shows 22.91 on 11-16, 25.46 on 11-17, 24.56 on 11-18; 18.70 on 11-12), a second leg up; vol-premise kill stays fired (one-way), hedges dear. **Funding:** enacted CR funds to **12-11** (H.R. 6500); no second CR found; branch kill not fired. **Peers:** n/a (`symbols: []`). **Neighbours:** new in corridor `ism-services-2026-12-03` (already tracked); nothing proposed, nothing past the horizon found. Declared intents and conviction proposals: both `[]`. No forward test. | None: date, 11-25 deadline and 12-11 extension unchanged | 2026-11-27 (medium, 8+d band: every 7d) |
| 2026-11-22 | D-6 | **Pulse (interval elapsed; band now `medium:0+`, 2d).** **Date/overhang:** BLS CPI schedule (WebFetch): **Nov CPI Dec. 10 08:30**; overhang kill not fired. **Channel:** Fed November events page (stamp 2025-11-03) re-read: last speeches **Waller 11-20 08:25 (welcoming remarks) and Cook 11-20 12:15**; nothing listed 11-21 to 12-10 (Beige Book 11-25 14:00 only); channel kill not fired, 11-25 deadline stands, no voice now scheduled before it. **Rates (search-grade, not re-fetched):** Dec hike odds ~90%+ for 25bp (Trading Economics 11-17; Motley Fool cites CME 100% on 11-12); relevance kill not fired. **Vol:** VIX close **35.89** on 11-20 (Yahoo; 28.44 on 11-19, 24.56 on 11-18, 28.18 on 11-05), a new high on this ledger; vol-premise kill stays fired (one-way), hedges dearer still. **Funding:** enacted CR funds to **12-11** (H.R. 6500); no second CR found; branch kill not fired. **Peers:** n/a (`symbols: []`). **Neighbours:** new in corridor `boe-dmp-2026-12-04`, `jobs-2026-12-04`, `umich-sentiment-prelim-2026-12-04`, `sp-rebalance-proforma-2026-12-04` (all already tracked); nothing proposed, nothing past the horizon found. Declared intents and conviction proposals: both `[]`. No forward test. | None: date, 11-25 deadline and 12-11 extension unchanged | 2026-11-24 (medium, 0+d band: every 2d) |
| 2026-11-24 | D-4 | **Pulse (interval elapsed; band `medium:0+`, 2d).** **Date/overhang:** BLS CPI schedule (WebFetch, plain curl 403): **Nov CPI Dec. 10, 08:30**, no change notes; overhang kill not fired. **Channel:** Fed November events page (curl, 200) re-read: last speeches **Waller 11-20 08:25, Cook 11-20 12:15**, then only minutes 11-18 and Beige Book 11-25 14:00; December page: FOMC 12-08/09, minutes 12-30; nothing listed 11-21 to 12-10; channel kill not fired, 11-25 deadline stands. **Rates (search-grade, undated Benzinga snippet: FedWatch 71.4% hike, not current, not re-fetched):** carried ~85-90% 25bp from 11-22; relevance kill not fired. **Vol:** CBOE file ends 11-20, VIX close **35.89** (intraday high 40.03; 28.44 on 11-19); no 11-23 bar yet, vol-premise kill stays fired (one-way). **Funding:** enacted CR funds to **12-11**; no second CR found; branch kill not fired. **Peers:** n/a (`symbols: []`). **Neighbours:** corridor unchanged, all already tracked; nothing proposed, nothing past the horizon found. Declared intents and conviction proposals: both `[]`. No forward test. | None: date, 11-25 deadline and 12-11 extension unchanged | 2026-11-26 (medium, 0+d band: every 2d) |
| 2026-11-26 | D-2 | **Pulse (interval elapsed; band `medium:0+`, 2d; Thanksgiving, US markets closed).** **Date/overhang:** BLS CPI schedule (WebFetch; plain curl 403): **Nov CPI Dec. 10, 08:30**, no change notes; overhang kill not fired. **Channel — new:** Fed December page (curl, 200) lists **Bowman testimony 12-01 10:00, House Financial Services, "Oversight of Prudential Regulators"** (supervision, not policy; inside the gate; earlier rows read 11-21 to 12-10 as empty). The Fed blackout PDF and policy page returned 404 today, so its exemptions are unverified here and the confirmed date rests on the 08-31 parse. Channel kill not fired (no on-record policy remarks on/after 11-28 yet); 11-25 deadline passed with the November page unchanged. **Data (search-grade, CNBC/FXStreet 11-25):** Oct PCE headline 3.8%, core 3.3% (+0.1 vs consensus); Dec 25bp hike priced ~fully, Jan ~60%; relevance kill not fired. Waller (pre-gate) floated 25-50bp depending on CPI/PPI, which sharpens the 12-10 overhang. **Vol:** CBOE VIX close **26.36** (11-24; 35.89 on 11-20, -9.5pt), no 11-25 bar; vol-premise kill stays fired (one-way). **Funding:** CR to 12-11, no second CR found. **Peers:** n/a. **Neighbours:** all tracked; one proposed, `bowman-oversight-testimony-2026-12-01` (estimate). Declared intents and conviction proposals: both `[]`. No forward test. | None: date, 12-11 extension unchanged; Bowman 12-01 is a watch item | 2026-11-28 (medium, 0+d band: every 2d) |
| 2026-11-28 | D-0 | **Deterministic screen (no Claude session).** Readings — VIX 23.8 (-2.6pt since last), band unchanged (medium:0+), 48 adjacent event(s) tracked, new in corridor since last pulse: `bowman-oversight-testimony-2026-12-01` (recorded, not assessed). Nothing tracked crossed its threshold. | — (screen; no assessment made) | 2026-11-30 |
| 2026-11-29 | D+1 | **Close-out row: scoring is in [`## Outcome`](#outcome), from data fetched this session (no instrument applies, `symbols: []`).** Date supported: Board Dec page still lists FOMC 12-08/09, presser 12-09 14:30, minutes 12-30. Deadline supported: last voices Waller and Cook 11-20. **Overhang kill not fired:** BLS Nov CPI **Dec. 10 08:30**, no change notes. Channel kill not fired, one day of scope; only gate-period voice is Bowman 12-01 testimony (supervision). **Vol:** VIX **23.81** (11-27, half session; 35.89 on 11-20, 28.29 on 11-25), still above 20, vol-premise kill stays fired; SPX 7,297.49, 10Y 4.94%. **Funding:** CR to 12-11, no second CR found. Rates not re-fetched. **Peers:** n/a. No new dated adjacency; nothing past the horizon found. Conviction proposals and declared intents: both `[]`. No forward test registered, none to score. | Unchanged and closed: no directional call, 12-11 extension stands | none (closed; `## Outcome` filled) |

**Rules.** Rows append only — editing a past row is falsification. Keep a row terse (the lint
notes any row past ~1,200 chars): it is a note to the next session, not an essay, and a stance
*change* earns its sentence in the Stance section with the row as its receipt. The adjacency sweep (peer
prints · macro surprises · VIX regime · geopolitical · event tape; see EVENT-RESEARCH.md) runs in
every row; a dated adjacent event found gets proposed to `market-events.ts` as an `estimate` in
the same PR. Close-out fills `## Outcome` below from re-run instrument data (cache busted first),
never from memory — after which this doc goes quiet.

**Last assessed:** 2026-10-30
<!-- probe-ref: {"symbols":{},"vix":19.42,"daysBand":"medium:8+","adjacentIds":["adp-employment-2026-12-02","advance-economic-indicators-2026-11-27","aws-reinvent-2026","beige-book-2026-11-25","case-shiller-hpi-2026-11-24","chicago-pmi-2026-11-30","construction-spending-2026-12-01","consumer-confidence-2026-11-24","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","durable-goods-2026-11-25","fhfa-hpi-2026-11-24","gdp-q3-2026-second-2026-11-25","georgia-senate-runoff-2026-12-01","inio-lockup-expiry-2026-11-30","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-cpi-tokyo-flash-2026-11-27","jgb-2y-auction-2026-11-30","jgb-40y-auction-2026-11-25","jgb-liquidity-enhancement-5-11y-2026-11-27","jolts-2026-12-01","jpx-market-closure-2026-11-23","m3-full-report-2026-12-03","new-home-sales-2026-11-25","ofgem-price-cap-announcement-2026-11-25","pce-2026-11-25","philly-fed-nbos-2026-11-24","philly-fed-price-inflation-expectations-q4-2026-11-25","pjm-reliability-backstop-results-2026-12-02","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sifma-bond-early-close-2026-11-27","sp-global-flash-us-pmi-2026-11-23","thanksgiving-half-day-2026-11-27","thanksgiving-market-closure-2026-11-26","treasury-2y-frn-2026-11-24","treasury-2y-note-2026-11-23","treasury-5y-note-2026-11-24","treasury-7y-note-2026-11-25","treasury-coupon-announcement-2026-12-03"],"adjacentStrongIds":["gdp-q3-2026-second-2026-11-25","pce-2026-11-25"],"screenStreak":0} -->

**Last assessed:** 2026-11-06
<!-- probe-ref: {"symbols":{},"vix":28.18,"daysBand":"medium:8+","adjacentIds":["adp-employment-2026-12-02","advance-economic-indicators-2026-11-27","aws-reinvent-2026","beige-book-2026-11-25","case-shiller-hpi-2026-11-24","chicago-pmi-2026-11-30","construction-spending-2026-12-01","consumer-confidence-2026-11-24","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","durable-goods-2026-11-25","eurostat-hicp-flash-2026-12-01","fhfa-hpi-2026-11-24","gdp-q3-2026-second-2026-11-25","georgia-senate-runoff-2026-12-01","industrial-production-annual-revision-2026-11-24","inio-lockup-expiry-2026-11-30","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-cpi-tokyo-flash-2026-11-27","jgb-2y-auction-2026-11-30","jgb-40y-auction-2026-11-25","jgb-liquidity-enhancement-5-11y-2026-11-27","jolts-2026-12-01","jpx-market-closure-2026-11-23","m3-full-report-2026-12-03","new-home-sales-2026-11-25","ofgem-price-cap-announcement-2026-11-25","opec-plus-meeting-2026-11-29","pce-2026-11-25","philly-fed-nbos-2026-11-24","philly-fed-price-inflation-expectations-q4-2026-11-25","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sifma-bond-early-close-2026-11-27","sp-global-flash-us-pmi-2026-11-23","thanksgiving-half-day-2026-11-27","thanksgiving-market-closure-2026-11-26","treasury-2y-frn-2026-11-24","treasury-2y-note-2026-11-23","treasury-5y-note-2026-11-24","treasury-7y-note-2026-11-25","treasury-coupon-announcement-2026-12-03"],"adjacentStrongIds":["gdp-q3-2026-second-2026-11-25","pce-2026-11-25"],"screenStreak":0} -->

**Last assessed:** 2026-11-13
<!-- probe-ref: {"symbols":{},"vix":18.7,"daysBand":"medium:8+","adjacentIds":["adp-employment-2026-12-02","advance-economic-indicators-2026-11-27","aws-reinvent-2026","beige-book-2026-11-25","case-shiller-hpi-2026-11-24","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","china-ga-ge-sb-suspension-expiry-2026-11-27","construction-spending-2026-12-01","consumer-confidence-2026-11-24","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","durable-goods-2026-11-25","fhfa-hpi-2026-11-24","gdp-q3-2026-second-2026-11-25","georgia-senate-runoff-2026-12-01","industrial-production-annual-revision-2026-11-24","inio-lockup-expiry-2026-11-30","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-cpi-tokyo-flash-2026-11-27","jgb-2y-auction-2026-11-30","jgb-40y-auction-2026-11-25","jgb-liquidity-enhancement-5-11y-2026-11-27","jolts-2026-12-01","jpx-market-closure-2026-11-23","m3-full-report-2026-12-03","new-home-sales-2026-11-25","ofgem-price-cap-announcement-2026-11-25","opec-plus-meeting-2026-11-29","pce-2026-11-25","philly-fed-nbos-2026-11-24","philly-fed-price-inflation-expectations-q4-2026-11-25","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sifma-bond-early-close-2026-11-27","sp-global-flash-us-pmi-2026-11-23","thanksgiving-half-day-2026-11-27","thanksgiving-market-closure-2026-11-26","treasury-2y-frn-2026-11-24","treasury-2y-note-2026-11-23","treasury-5y-note-2026-11-24","treasury-7y-note-2026-11-25","treasury-coupon-announcement-2026-12-03"],"adjacentStrongIds":["gdp-q3-2026-second-2026-11-25","ism-manufacturing-2026-12-01","pce-2026-11-25"],"screenStreak":0} -->

**Last assessed:** 2026-11-20
<!-- probe-ref: {"symbols":{},"vix":28.44,"daysBand":"medium:8+","adjacentIds":["adp-employment-2026-12-02","advance-economic-indicators-2026-11-27","aws-reinvent-2026","beige-book-2026-11-25","case-shiller-hpi-2026-11-24","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","china-ga-ge-sb-suspension-expiry-2026-11-27","construction-spending-2026-12-01","consumer-confidence-2026-11-24","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","durable-goods-2026-11-25","eurostat-hicp-flash-2026-12-01","fhfa-hpi-2026-11-24","gdp-q3-2026-second-2026-11-25","georgia-senate-runoff-2026-12-01","industrial-production-annual-revision-2026-11-24","inio-lockup-expiry-2026-11-30","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-cpi-tokyo-flash-2026-11-27","jgb-2y-auction-2026-11-30","jgb-40y-auction-2026-11-25","jgb-liquidity-enhancement-5-11y-2026-11-27","jolts-2026-12-01","jpx-market-closure-2026-11-23","m3-full-report-2026-12-03","new-home-sales-2026-11-25","ofgem-price-cap-announcement-2026-11-25","opec-plus-meeting-2026-11-29","pce-2026-11-25","philly-fed-nbos-2026-11-24","philly-fed-price-inflation-expectations-q4-2026-11-25","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sifma-bond-early-close-2026-11-27","sp-global-flash-us-pmi-2026-11-23","thanksgiving-half-day-2026-11-27","thanksgiving-market-closure-2026-11-26","treasury-2y-frn-2026-11-24","treasury-2y-note-2026-11-23","treasury-5y-note-2026-11-24","treasury-7y-note-2026-11-25","treasury-coupon-announcement-2026-12-03"],"adjacentStrongIds":["gdp-q3-2026-second-2026-11-25","ism-manufacturing-2026-12-01","ism-services-2026-12-03","pce-2026-11-25"],"screenStreak":0} -->

**Last assessed:** 2026-11-22
<!-- probe-ref: {"symbols":{},"vix":35.89,"daysBand":"medium:0+","adjacentIds":["adp-employment-2026-12-02","advance-economic-indicators-2026-11-27","aws-reinvent-2026","beige-book-2026-11-25","case-shiller-hpi-2026-11-24","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","china-ga-ge-sb-suspension-expiry-2026-11-27","construction-spending-2026-12-01","consumer-confidence-2026-11-24","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","durable-goods-2026-11-25","eurostat-hicp-flash-2026-12-01","fhfa-hpi-2026-11-24","gdp-q3-2026-second-2026-11-25","georgia-senate-runoff-2026-12-01","industrial-production-annual-revision-2026-11-24","inio-lockup-expiry-2026-11-30","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-cpi-tokyo-flash-2026-11-27","jgb-2y-auction-2026-11-30","jgb-40y-auction-2026-11-25","jgb-liquidity-enhancement-5-11y-2026-11-27","jolts-2026-12-01","jpx-market-closure-2026-11-23","m3-full-report-2026-12-03","new-home-sales-2026-11-25","ofgem-price-cap-announcement-2026-11-25","opec-plus-meeting-2026-11-29","pce-2026-11-25","philly-fed-nbos-2026-11-24","philly-fed-price-inflation-expectations-q4-2026-11-25","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sifma-bond-early-close-2026-11-27","sp-global-flash-us-pmi-2026-11-23","thanksgiving-half-day-2026-11-27","thanksgiving-market-closure-2026-11-26","treasury-2y-frn-2026-11-24","treasury-2y-note-2026-11-23","treasury-5y-note-2026-11-24","treasury-7y-note-2026-11-25","treasury-coupon-announcement-2026-12-03"],"adjacentStrongIds":["gdp-q3-2026-second-2026-11-25","ism-manufacturing-2026-12-01","ism-services-2026-12-03","pce-2026-11-25"],"screenStreak":0} -->

**Last assessed:** 2026-11-24
<!-- probe-ref: {"symbols":{},"vix":35.89,"daysBand":"medium:0+","adjacentIds":["adp-employment-2026-12-02","advance-economic-indicators-2026-11-27","aws-reinvent-2026","beige-book-2026-11-25","case-shiller-hpi-2026-11-24","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","china-ga-ge-sb-suspension-expiry-2026-11-27","construction-spending-2026-12-01","consumer-confidence-2026-11-24","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","durable-goods-2026-11-25","eurostat-hicp-flash-2026-12-01","fhfa-hpi-2026-11-24","gdp-q3-2026-second-2026-11-25","georgia-senate-runoff-2026-12-01","industrial-production-annual-revision-2026-11-24","inio-lockup-expiry-2026-11-30","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-cpi-tokyo-flash-2026-11-27","jgb-2y-auction-2026-11-30","jgb-40y-auction-2026-11-25","jgb-liquidity-enhancement-5-11y-2026-11-27","jolts-2026-12-01","jpx-market-closure-2026-11-23","m3-full-report-2026-12-03","new-home-sales-2026-11-25","ofgem-price-cap-announcement-2026-11-25","opec-plus-meeting-2026-11-29","pce-2026-11-25","philly-fed-nbos-2026-11-24","philly-fed-price-inflation-expectations-q4-2026-11-25","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sifma-bond-early-close-2026-11-27","sp-global-flash-us-pmi-2026-11-23","thanksgiving-half-day-2026-11-27","thanksgiving-market-closure-2026-11-26","treasury-2y-frn-2026-11-24","treasury-2y-note-2026-11-23","treasury-5y-note-2026-11-24","treasury-7y-note-2026-11-25","treasury-coupon-announcement-2026-12-03"],"adjacentStrongIds":["gdp-q3-2026-second-2026-11-25","ism-manufacturing-2026-12-01","ism-services-2026-12-03","pce-2026-11-25"],"screenStreak":0} -->

**Last assessed:** 2026-11-26
<!-- probe-ref: {"symbols":{},"vix":26.36,"daysBand":"medium:0+","adjacentIds":["adp-employment-2026-12-02","advance-economic-indicators-2026-11-27","aws-reinvent-2026","beige-book-2026-11-25","case-shiller-hpi-2026-11-24","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","china-ga-ge-sb-suspension-expiry-2026-11-27","construction-spending-2026-12-01","consumer-confidence-2026-11-24","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","durable-goods-2026-11-25","eurostat-hicp-flash-2026-12-01","fhfa-hpi-2026-11-24","gdp-q3-2026-second-2026-11-25","georgia-senate-runoff-2026-12-01","industrial-production-annual-revision-2026-11-24","inio-lockup-expiry-2026-11-30","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-cpi-tokyo-flash-2026-11-27","jgb-2y-auction-2026-11-30","jgb-40y-auction-2026-11-25","jgb-liquidity-enhancement-5-11y-2026-11-27","jolts-2026-12-01","jpx-market-closure-2026-11-23","m3-full-report-2026-12-03","new-home-sales-2026-11-25","ofgem-price-cap-announcement-2026-11-25","opec-plus-meeting-2026-11-29","pce-2026-11-25","philly-fed-nbos-2026-11-24","philly-fed-price-inflation-expectations-q4-2026-11-25","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sifma-bond-early-close-2026-11-27","sp-global-flash-us-pmi-2026-11-23","thanksgiving-half-day-2026-11-27","thanksgiving-market-closure-2026-11-26","treasury-2y-frn-2026-11-24","treasury-2y-note-2026-11-23","treasury-5y-note-2026-11-24","treasury-7y-note-2026-11-25","treasury-coupon-announcement-2026-12-03"],"adjacentStrongIds":["gdp-q3-2026-second-2026-11-25","ism-manufacturing-2026-12-01","ism-services-2026-12-03","pce-2026-11-25"],"screenStreak":0,"blocked":[{"url":"https://www.federalreserve.gov/monetarypolicy/files/fomc-blackout-period-calendar.pdf","status":404,"at":"2026-11-26"},{"url":"https://www.federalreserve.gov/monetarypolicy/fomc-blackout-period-calendar.htm","status":404,"at":"2026-11-26"},{"url":"https://www.bls.gov/schedule/news_release/cpi.htm","status":403,"at":"2026-11-26"}]} -->

**Last assessed:** 2026-11-28
<!-- probe-ref: {"symbols":{},"vix":23.81,"daysBand":"medium:0+","adjacentIds":["adp-employment-2026-12-02","advance-economic-indicators-2026-11-27","aws-reinvent-2026","beige-book-2026-11-25","bowman-oversight-testimony-2026-12-01","case-shiller-hpi-2026-11-24","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","china-ga-ge-sb-suspension-expiry-2026-11-27","construction-spending-2026-12-01","consumer-confidence-2026-11-24","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","durable-goods-2026-11-25","eurostat-hicp-flash-2026-12-01","fhfa-hpi-2026-11-24","gdp-q3-2026-second-2026-11-25","georgia-senate-runoff-2026-12-01","industrial-production-annual-revision-2026-11-24","inio-lockup-expiry-2026-11-30","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-cpi-tokyo-flash-2026-11-27","jgb-2y-auction-2026-11-30","jgb-40y-auction-2026-11-25","jgb-liquidity-enhancement-5-11y-2026-11-27","jolts-2026-12-01","jpx-market-closure-2026-11-23","m3-full-report-2026-12-03","new-home-sales-2026-11-25","ofgem-price-cap-announcement-2026-11-25","opec-plus-meeting-2026-11-29","pce-2026-11-25","philly-fed-nbos-2026-11-24","philly-fed-price-inflation-expectations-q4-2026-11-25","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sifma-bond-early-close-2026-11-27","sp-global-flash-us-pmi-2026-11-23","thanksgiving-half-day-2026-11-27","thanksgiving-market-closure-2026-11-26","treasury-2y-frn-2026-11-24","treasury-2y-note-2026-11-23","treasury-5y-note-2026-11-24","treasury-7y-note-2026-11-25","treasury-coupon-announcement-2026-12-03"],"adjacentStrongIds":["gdp-q3-2026-second-2026-11-25","ism-manufacturing-2026-12-01","ism-services-2026-12-03","pce-2026-11-25"],"screenStreak":1} -->

## Outcome

**Close-out (written 2026-11-29, D+1: the gate fell 12:00 a.m. ET Saturday 11-28; zero trading sessions
have elapsed inside it, so every kill that needs the window is clean-so-far, not closed.)**

**Sourcing.** `macro-print`, `symbols: []`: `earnings-cycle.mjs` / `intraday-edges.mjs` have no target,
so their caches were busted per the standing rule and nothing was re-run. Every level is a fresh Yahoo
daily-bar pull this session; every Fed fact is the Board's November and December event pages fetched
today (HTTP 200); the BLS CPI schedule was read by WebFetch (plain curl 403). The Fed blackout PDF and
policy page still return **404** (blocked since the 11-26 row), so the confirmed date rests on the
2026-08-31 parse of the PDF, as it has since.

| Series | Last bar | Close | Prior bar |
|---|---|---|---|
| `^VIX` | 2026-11-27 (half session) | **23.81** | 26.80 (11-26, Thanksgiving: a holiday value, no equity session) |
| `^GSPC` | 2026-11-27 | 7,297.49 (**+1.60%** on 11-25) | 7,182.78 (11-25) |
| `^TNX` (10Y) | 2026-11-27 | 4.94% | 4.85% (11-25) |

11-28 is a Saturday and 11-29 a Sunday: **no tape exists inside the gate yet.** The first session in it
is Monday 11-30. VIX has come off the 35.89 high (11-20) to 23.81 but is still above the ~20 bar.

**Scored: the date leg, SUPPORTED, now unfireable.** The gate began 11-28. The Board's December page,
re-fetched today, still lists the FOMC two-day meeting **Dec 8-9**, the 2:00 p.m. statement and the
2:30 p.m. press conference on 12-09, and minutes on 12-30. Entry stays `confirmed`.

**Scored: the deadline (11-25 close), SUPPORTED.** The Board's November page lists nothing after the
Waller (8:25 a.m.) and Cook (12:15 p.m.) speeches of **11-20**; the Beige Book 11-25 was the only
scheduled item between. The rule "finish Fed-dependent work by the 11-25 close" held as written.

**Scored: the kill switches.**

- **Date kill: did not fire.** Unfireable from here.
- **Overhang kill (the headline): did not fire.** BLS CPI page, read today: **November CPI Dec. 10, 8:30
  AM, no change notes** (BLS says changes usually land a week or more ahead). The CPI still prints ~18.5
  hours after the 12-09 presser, inside the gate. Last re-check is 12-03; a move would need to land
  before then.
- **Channel kill: did not fire, scope one calendar day.** No on-record monetary-policy remark by an FOMC
  participant on or after 11-28 is listed on the Board calendar. The only dated Fed voice inside the
  gate is **Bowman, 12-01 10:00, House Financial Services testimony on prudential-regulator oversight**
  (supervision, not policy). Clean-so-far: the gate runs 11 more days, regional-president appearances
  live on district sites the Board calendar does not carry, and a search this session found no
  gate-period remark (nothing dated after 11-20 surfaced).
- **Branch kill: did not fire.** Search-grade (undated aggregator hits only): H.R. 6500 still funds to
  **12-11**, signed in September; one outlet relays Goldman expecting a temporary extension. No second CR
  and no full-year FY2027 bill found. A lapse starts 12-12, the day after the gate lifts.
- **Vol-premise kill: fired 11-05 and stays fired (one-way).** VIX has fallen from 35.89 to 23.81 but
  never returned to the pre-gate cheapness the premise needed; it stays above ~20.
- **Relevance kill: did not fire (not re-pulled).** The last readings in the ledger carry the December
  25bp hike priced ~fully (CNBC/FXStreet, 11-25); an Axios piece of 11-18 has Waller floating a more
  aggressive move, with two hawkish regional presidents named. No source this session shows hike odds
  below ~40% or cut odds off 0%; this is search-grade and was not re-fetched from CME.

**The call, scored.** The stance set no directional call and no sized position, so there is nothing to
score as a P/L. What it asked for held: the deadline stood, the date and the overhang are intact, and the
12-09 to **12-11** flat-or-defined-risk extension is untouched and **still ahead of us**. No forward test
was ever registered for this event (rules, not market predictions), so no `FT-` row exists to score and no
conviction proposal or declared intent names it.

**What this close-out cannot settle.** The window's own exposure (CPI 12-10 into a live gate, the 12-04
jobs print, hedge cost into 12-09) has not happened; the gate's start was the event, and it was a
calendar fact. The channel kill and the overhang kill carry live exposure to 12-10 and are owned by
[`fomc-2026-12-09.md`](fomc-2026-12-09.md) and `cpi-2026-12-10` from here.

**Last assessed:** 2026-11-29
<!-- probe-ref: {"symbols":{},"vix":23.81,"daysBand":"medium:0+","adjacentIds":["adp-employment-2026-12-02","advance-economic-indicators-2026-11-27","aws-reinvent-2026","beige-book-2026-11-25","bowman-oversight-testimony-2026-12-01","case-shiller-hpi-2026-11-24","challenger-job-cuts-2026-12-03","chicago-pmi-2026-11-30","china-ga-ge-sb-suspension-expiry-2026-11-27","construction-spending-2026-12-01","consumer-confidence-2026-11-24","cyber-monday-2026-11-30","dallas-fed-mfg-2026-11-30","dallas-fed-tssos-2026-12-01","durable-goods-2026-11-25","eurostat-hicp-flash-2026-12-01","fhfa-hpi-2026-11-24","gdp-q3-2026-second-2026-11-25","georgia-senate-runoff-2026-12-01","industrial-production-annual-revision-2026-11-24","inio-lockup-expiry-2026-11-30","ism-manufacturing-2026-12-01","ism-services-2026-12-03","japan-cpi-tokyo-flash-2026-11-27","jgb-2y-auction-2026-11-30","jgb-40y-auction-2026-11-25","jgb-liquidity-enhancement-5-11y-2026-11-27","jolts-2026-12-01","jpx-market-closure-2026-11-23","m3-full-report-2026-12-03","new-home-sales-2026-11-25","ofgem-price-cap-announcement-2026-11-25","opec-plus-meeting-2026-11-29","pce-2026-11-25","philly-fed-nbos-2026-11-24","philly-fed-price-inflation-expectations-q4-2026-11-25","qnt-lockup-expiry-2026-11-30","russell-recon-lockdown-2026-11-30","russell-style-month-end-capping-effective-2026-11-30","sifma-bond-early-close-2026-11-27","sp-global-flash-us-pmi-2026-11-23","thanksgiving-half-day-2026-11-27","thanksgiving-market-closure-2026-11-26","treasury-2y-frn-2026-11-24","treasury-2y-note-2026-11-23","treasury-5y-note-2026-11-24","treasury-7y-note-2026-11-25","treasury-coupon-announcement-2026-12-03"],"adjacentStrongIds":["gdp-q3-2026-second-2026-11-25","ism-manufacturing-2026-12-01","ism-services-2026-12-03","pce-2026-11-25"],"screenStreak":0} -->
