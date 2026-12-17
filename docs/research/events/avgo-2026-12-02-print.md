# AVGO earnings print (estimated 2026-12-02) — avgo-2026-12-02-print

**Kind:** earnings · **Date:** 2026-12-02 (estimate, EST: auto cadence — 13 weeks after the 2026-09-02 print; Broadcom's own notice dates the real print 2026-12-09) · **Impact:** critical
**Last assessed:** 2026-12-07
<!-- probe-ref: {"symbols":{"AVGO":317.18},"vix":21.67,"daysBand":"critical:0+","adjacentIds":["ecb-quiet-period-start-2026-12-09","existing-home-sales-2026-12-09","fomc-2026-12-09","wholesale-trade-2026-12-09"],"adjacentStrongIds":["fomc-2026-12-09"],"screenStreak":0,"blocked":[{"url":"https://investors.broadcom.com/news-releases/news-release-details/broadcom-inc-announce-fourth-quarter-and-fiscal-year-2026","status":"403","at":"2026-12-07"}]} -->

## At a glance

**TL;DR.** *(Close-out, 2026-12-07.)* **Nothing happened on 2026-12-02 to score.** That date was the
earnings calendar's own 13-week cadence guess (`unconfirmed`), and Broadcom's announcement of its
Q4 FY2026 results names **Wednesday 2026-12-09, after the close**. The real print is **two days
away, not five days past**. Treat 12-09 as the operative print night: stay flat through it (S2),
and treat that date as an **estimate** until the calendar row itself is corrected. AVGO fell
**−7.83%** on Fri 12-04 (close **$317.18**, from $344.08) with no print and no peer print in that
window found; the cause is not established here.

| Horizon | Call | Confidence | Why | Proves it wrong |
|---|---|---|---|---|
| Today (2026-12-07) | **Flat through the print; no position** | High | The print is 12-09 AMC (estimate label, Broadcom notice read 2026-12-07) and S2 stands | Broadcom moving the date again before 2026-12-09 |
| This week | **Stand aside through 2026-12-10** | High | FOMC decision the same day (confirmed); the straddle record on this name is under-pricing | A registered AVGO post-print study clearing base-rate and peer controls before 2026-12-10 |
| This month | **Nothing pre-committed** | Medium | The gap-hold is kill-listed and the FT-2 late-week bid is killed | ≥3 new prints showing a repriced gap regime |
| This quarter | **XPV stays event risk, not a thesis** | Medium | No guarantee disclosure found at the last close-out; unchanged by this entry | Broadcom quantifying or capping the guarantees in a filing |

**Call:** wait until 2026-12-10

**Signals & conditions** — the buy/sell/hold triggers:

- **Buy signal:** no — the print is undated in the calendar and unread; an estimate never licenses an entry.
- **The calendar row is wrong** — `earnings-calendar.ts` still carries AVGO at 2026-12-02; once that date is past, the S2 flat-through-print guard stops seeing this print. The fix is a protected edit this lane may not make.
- **Never** — hold unhedged AVGO through the print for the gap (kill list #5).
- **Watch (dated)** — Broadcom's release and call **2026-12-09 AMC** (estimate label) · FOMC decision **2026-12-09** (confirmed).

## Initial research

**The question.** Did the AVGO print land on 2026-12-02, and how did it score against the stance?

**One-line verdict.** It did not land. This entry is the calendar's cadence estimate, not a company
announcement, and no close-out can be scored from a print that has not happened.

**What was checked (2026-12-07).**

- A search for Broadcom's Q4 FY2026 announcement returned the notice *"Broadcom Inc. to Announce
  Fourth Quarter and Fiscal Year 2026 Financial Results on Wednesday, December 9, 2026"*, with the
  call at 2:00 p.m. PT (index text, not read on the page).
- A direct fetch of
  [broadcom.com/company/news/financial-releases/64671](https://broadcom.com/company/news/financial-releases/64671)
  (HTTP 200) lists that headline, dated **Nov 9, 2026**. The investor-relations page returned 403
  and is recorded under `blocked` in the probe-ref line, so the date carries `estimate`, not `IR:`.
- Daily closes (Yahoo chart API, fetched 2026-12-07): AVGO $324.30 (11-30), $341.86 (12-01),
  $340.36 (12-02), $344.08 (12-03), $317.18 (12-04); VIX 21.96, 19.26, 18.38, 18.46, 21.67. No
  gap or volume pattern on 12-02 resembles a print reaction.
- The instruments (`earnings-cycle`, `intraday-edges`) were not re-run: their event list is built
  from the calendar, which would score a window around a date that never held a print.
- No registered forward test exists for this id (no fragment under `forward-tests/`), no conviction
  proposal and no declared intent names it, so nothing was left to score.

**Honest limits.** The −7.83% on 12-04 is a price fact only; the cause was not researched. The
12-09 date is Broadcom's own, read second-hand through a listing headline, and stays an estimate.

## Stance & kill switches

**Stance (date: estimate).** No position into the print, flat by the 2026-12-09 close, exactly as
the 2026-09-02 ledger set it. The only new information is the date.

- *"The print is 12-09"* dies if Broadcom revises the date; re-read the release page before 12-09.
- *"S2 flat-through-print"* dies only at the kill-list bar in
  [`multi-symbol-sweep.md`](../multi-symbol-sweep.md).

## Assessment ledger

| Date | Days out | New info / adjacency findings | Stance change | Next check due |
|---|---|---|---|---|
| 2026-12-07 | D+5 on the calendar's date, D-2 on Broadcom's | Close-out dispatch (`event-passed-unscored`) found no print: Broadcom's notice dates Q4 FY26 results **2026-12-09 AMC** (estimate label; IR page 403). AVGO −7.83% on 12-04 to $317.18, no print; VIX 21.67 (up from 18.46). FOMC 12-09 confirmed, same day. The earnings-calendar row still reads 12-02, so the flat-through-print guard will not see the real print once 12-02 is past; the correction is a protected edit, raised on the PR. Peer prints, CPI and export-control news were not swept: a close-out of a print that never happened has no tape to attribute. Year-ahead dates past the horizon not seen. | — (stance carried from the 2026-09-02 ledger) | 2026-12-10 |

Rules. Append-only; a later row never edits an earlier one.

## Outcome

**VOID — the print did not occur on 2026-12-02.** The entry was an auto-cadence estimate; Broadcom
announced 2026-12-09 after the close. Nothing is scored, no forward test existed, and no
conclusion about the stance is drawn from the 12-02 session. The real print has no event entry
yet because earnings are derived from `earnings-calendar.ts`, which this lane cannot edit; it
needs that row corrected to 2026-12-09, then its own close-out.

**Last assessed:** 2026-12-07
<!-- probe-ref: {"symbols":{"AVGO":317.18},"vix":21.67,"daysBand":"critical:0+","adjacentIds":["ecb-quiet-period-start-2026-12-09","existing-home-sales-2026-12-09","fomc-2026-12-09","wholesale-trade-2026-12-09"],"adjacentStrongIds":["fomc-2026-12-09"],"screenStreak":0,"blocked":[{"url":"https://investors.broadcom.com/news-releases/news-release-details/broadcom-inc-announce-fourth-quarter-and-fiscal-year-2026","status":"403","at":"2026-12-07"}]} -->
