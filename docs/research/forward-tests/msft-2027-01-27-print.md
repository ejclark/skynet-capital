# Forward tests — msft-2027-01-27-print

<!-- One event's pre-registered hypotheses, written ONLY by the lane that owns
     docs/research/events/msft-2027-01-27-print.md — never by a sibling lane, which is what lets every
     research PR merge without touching a shared file (issue #1449). The register at
     ../forward-tests.md is composed from these files; never add a row there. Ids are
     FT-msft-2027-01-27-print-<n>, <n> counting up within this file. Rows append only; the Outcome
     column is the one cell the close-out fills. -->

| # | Hypothesis | Prediction | Kill switch | Score by | Outcome |
|---|---|---|---|---|---|
| FT-msft-2027-01-27-print-1 | **"The reaction-day fade holds at the January print" — the S3 leg, observed (paper shorting is locked, so nothing is sold).** Registered **2026-12-07 at D-51** of the `estimate`-dated [msft-2027-01-27-print](../events/msft-2027-01-27-print.md). Fresh `earnings-cycle.mjs MSFT` run, modern era (2023+, n=16): open-to-close on the session after the print averaged **−0.92%**, win rate **13%** (2 green of 16), p10 −2.17%, p90 +2.61%; July 2026 was green (+3.01%), October 2026 red (−1.87%). The leg is on the sweep's kill list only for pre-print positioning, so this is a clean out-of-sample observation of the fade, not a re-proposal. | MSFT's open-to-close return on the first regular session after the release (D+1, the session after the after-close release as announced by Microsoft's IR/8-K) is **negative**, measured from Yahoo daily bars re-fetched after the score-by date. A paper-only observation, zero capital. | A **green** D+1 session (open-to-close above 0.00%) is one more green in the modern record and the leg's fade win rate moves to 3 of 17; a second consecutive green (July, then this) would put the S3 leg in doubt. **VOID** if Microsoft's release names a date after 2027-02-03, or the release is before the close. | 2027-02-05 | _open_ |
