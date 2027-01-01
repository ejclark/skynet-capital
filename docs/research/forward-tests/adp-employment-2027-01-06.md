# Forward tests — adp-employment-2027-01-06

<!-- One event's pre-registered hypotheses, written ONLY by the lane that owns
     docs/research/events/adp-employment-2027-01-06.md — never by a sibling lane, which is what lets every
     research PR merge without touching a shared file (issue #1449). The register at
     ../forward-tests.md is composed from these files; never add a row there. Ids are
     FT-adp-employment-2027-01-06-<n>, <n> counting up within this file. Rows append only; the Outcome
     column is the one cell the close-out fills. -->

| # | Hypothesis | Prediction | Kill switch | Score by | Outcome |
|---|---|---|---|---|---|
| FT-adp-employment-2027-01-06-1 | **The ADP day is an ordinary S&P session** — registered **2027-01-01** on the `estimate`-dated [adp-employment-2027-01-06](../events/adp-employment-2027-01-06.md). Carried null: 2026's ADP days had a 0.507% median absolute S&P move vs 0.510% all-day, and 2026-12-02 was −0.04%. `symbols: []`; one observation, never a position. | The S&P 500 close-to-close absolute move on the release day is **below 0.510%** (2026 all-day median) | Move **≥ 1.459%** (2026 p90), or the release date is not 2027-01-06 (then void, not failed) | 2027-01-07 | _open_ |
