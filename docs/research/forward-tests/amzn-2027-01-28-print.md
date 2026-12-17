# Forward tests — amzn-2027-01-28-print

<!-- One event's pre-registered hypotheses, written ONLY by the lane that owns
     docs/research/events/amzn-2027-01-28-print.md — never by a sibling lane, which is what lets every
     research PR merge without touching a shared file (issue #1449). The register at
     ../forward-tests.md is composed from these files; never add a row there. Ids are
     FT-amzn-2027-01-28-print-<n>, <n> counting up within this file. Rows append only; the Outcome
     column is the one cell the close-out fills. -->

| # | Hypothesis | Prediction | Kill switch | Score by | Outcome |
|---|---|---|---|---|---|
| FT-amzn-2027-01-28-print-1 | **The Q4 print runs 14 weeks after Q3, so the 13-week 2027-01-28 estimate is a week early** — registered **2026-12-07 at D-52** of the `estimate`-dated [amzn-2027-01-28-print](../events/amzn-2027-01-28-print.md). Basis: SEC EDGAR Item 2.02 8-K dates (`data.sec.gov/submissions/CIK0001018724.json`, fetched direct 2026-12-07) — Q4 prints 2024-02-01, 2025-02-06 and 2026-02-05, each exactly 98 days after the preceding Q3 print. | Amazon's Q4 2026 results 8-K (Item 2.02) is filed on **Thu 2027-02-04** (after the close). Scored from EDGAR's filing date, not from the calendar. | The 8-K is filed on any other date (a miss, even by a day, kills it; the calendar's 01-28 point estimate winning would also kill it). | 2027-02-12 | _open_ |
| FT-amzn-2027-01-28-print-2 | **The Q4 print gaps ≥4% either way** — registered **2026-12-07 at D-52**. Basis: 8 of AMZN's last 12 prints (2024-02-01 .. 2026-10-29) gapped ≥4% close-D → open-D+1 (+6.2, −9.4, +6.8, −7.2, +12.2, −9.0, +12.5, −4.6%; Yahoo daily bars, hand-computed 2026-12-07); `earnings-cycle.mjs` modern-era p10 −7.22% / p90 +12.22% (n=16). Registered to calibrate how big the S2 flat-across guard must be, **not** as a trade. | |close D → open D+1| ≥ **4.0%** on AMZN's Q4 2026 print, measured by re-running `earnings-cycle.mjs AMZN` on a busted cache after the print. Prior at 8/12 = 67%. | A gap under 4% in size scores a miss; two misses in the next three prints (this one counts first) lowers the guard's sizing assumption, it does not touch the no-positioning stance. | 2027-02-12 | _open_ |
