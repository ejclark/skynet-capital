# Forward tests — toll-brothers-q4-fy2026-2026-12-07

<!-- One event's pre-registered hypotheses, written ONLY by the lane that owns
     docs/research/events/toll-brothers-q4-fy2026-2026-12-07.md — never by a sibling lane, which is what
     lets every research PR merge without touching a shared file (issue #1449). The register at
     ../forward-tests.md is composed from these files; never add a row there. Ids are
     FT-toll-brothers-q4-fy2026-2026-12-07-<n>, <n> counting up within this file. Rows append only; the
     Outcome column is the one cell the close-out fills. -->

Registered by [`events/toll-brothers-q4-fy2026-2026-12-07.md`](../events/toll-brothers-q4-fy2026-2026-12-07.md)'s
initial research, 2026-12-03. **No row proposes a trade, and none is a call on the gap's sign** — the
parent stance is stand-aside on every horizon and the gap direction is not significant (t = 0.20).
All score by 2026-12-10, inside this event's `closeOutWithinDays: 6`, so its own close-out can fill them.
`-2` and `-3` are the same two mechanisms the Lennar Q4 fragment registers for Lennar's own print; they are
scored on Toll's bars, so they are a separate observation, not a duplicate.

| # | Hypothesis | Prediction | Kill switch | Score by | Outcome |
|---|---|---|---|---|---|
| FT-toll-brothers-q4-fy2026-2026-12-07-1 | **Toll's own Q4 guide is a floor it can meet.** Guide, from the Q3 release of 2026-08-18: Q4 deliveries **3,450–3,550**, adjusted home-sales gross margin **26.00%**. | The Q4 release (read direct on investors.tollbrothers.com) reports **deliveries ≥ 3,450** **and** adjusted home-sales gross margin **≥ 26.0%**. | Deliveries **< 3,450**, or adjusted margin **< 26.0%**, kills it — luxury would be missing its own floors, as Lennar did in Q3. | 2026-12-10 | **kill** — scored 2026-12-10 from the company's 8-K ex. 99.1 (`SEC:`): deliveries **3,432 < 3,450** and adjusted home-sales gross margin **25.3% < 26.0%**; both floors missed, as the kill switch named. |
| FT-toll-brothers-q4-fy2026-2026-12-07-2 | **The overnight gap, not the session, is the larger half of TOL's reaction day.** Base rate measured this session on the 15 modern-era prints: \|gap\| > \|open→close session\| on **10 of 15** (67%). | On 2026-12-08, **\|open gap\| > \|open→close session move\|** (gap = 2026-12-07 close → 12-08 open; session = 12-08 open → close, split/dividend-adjusted bars re-run after the cache is busted). | The prediction **misses** if \|session\| ≥ \|gap\|. The hypothesis **dies** if \|session\| ≥ **2×**\|gap\| — the reaction day is an intraday trend, which would put TOL inside S3's scope. | 2026-12-10 | **pass** — scored 2026-12-10 on re-run adjusted bars: \|gap\| **4.77%** (close 12-07 → open 12-08) > \|session\| **0.75%**; the 2x kill did not fire. |
| FT-toll-brothers-q4-fy2026-2026-12-07-3 | **TOL's reaction-day gap is mostly its own, not the sector's.** Measured this session on the 15 modern-era prints: TOL's open gap minus ITB's same-morning open gap is **\|·\| > 1.0pp on 12 of 15** (mean \|·\| 2.53pp). In-sample derivation; the 16th print is the test. | On 2026-12-08, **\|TOL open gap − ITB open gap\| > 1.0 percentage point** (each = 2026-12-07 close → 12-08 open, adjusted bars). | A residual **≤ 1.0pp** kills it: on a session carrying the SPCX lock-up release and the 10-year auction ahead of FOMC, the market would then be what moved TOL, and the "this print is its own repricing" framing would be retired. | 2026-12-10 | **pass** — scored 2026-12-10: TOL gap **−4.77%** vs ITB **−0.64%**, residual **4.13pp** > 1.0pp. |
