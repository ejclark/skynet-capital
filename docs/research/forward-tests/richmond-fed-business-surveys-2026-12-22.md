# Forward tests — richmond-fed-business-surveys-2026-12-22

<!-- One event's pre-registered hypotheses, written ONLY by the lane that owns
     docs/research/events/richmond-fed-business-surveys-2026-12-22.md — never by a sibling lane, which
     is what lets every research PR merge without touching a shared file (issue #1449). The register at
     ../forward-tests.md is composed from these files; never add a row there. Ids are
     FT-richmond-fed-business-surveys-2026-12-22-<n>, <n> counting up within this file. Rows append
     only; the Outcome column is the one cell the close-out fills.

     DELIBERATELY NOT REGISTERED: a release-hour tape test. Consumer Confidence (CB:, confirmed) is
     due the same 10:00 ET minute on 2026-12-22, so a percentile crossing in that hour cannot be
     assigned to this survey. An unfalsifiable test is worse than no test. -->

| # | Hypothesis | Prediction | Kill switch | Score by | Outcome |
|---|---|---|---|---|---|
| FT-richmond-fed-business-surveys-2026-12-22-1 | **The publisher keeps its own date** — registered **2026-12-07 at D-15** of the `confirmed` (`FRB:`) [richmond-fed-business-surveys-2026-12-22](../events/richmond-fed-business-surveys-2026-12-22.md). richmondfed.org's release table (fetched direct 2026-12-07) lists "December 2026 \| Tuesday, December 22, 2026", released "between 10:00 a.m. – 10:10 a.m." | The Richmond Fed's Manufacturing Survey page leads with a report dated **December 22, 2026**, and the data workbook `mfg_historicaldata.xlsx` carries a **2026-12-01** row for `sa_mfg_composite` by the score-by date. | The page leading with a December report dated any day other than 2026-12-22, or no 2026-12-01 workbook row by 2026-12-24. | 2026-12-24 | **pass** — scored 2026-12-27: richmondfed.org's Manufacturing Survey page leads with the report dated **December 22, 2026**, and the re-downloaded `mfg_historicaldata.xlsx` carries a 2026-12-01 `sa_mfg_composite` row (**4**). |
| FT-richmond-fed-business-surveys-2026-12-22-2 | **A base-rate band, not a level view** — registered **2026-12-07 at D-15** from the same ledger's leg 3. `sa_mfg_composite` (Richmond workbook, 397 monthly observations Nov-1993 → Nov-2026) moves within ±8 of the prior month in **75.5%** of months (**86.7%** over the latest 45). November 2026 printed **+3** (from −2). | The December 2026 SA manufacturing composite prints between **−5 and +11** inclusive (November **+3** ±8). Scored from the re-downloaded workbook, never from memory. | A December composite below −5 or above +11. One miss is one observation inside a 75.5% base rate, not a refutation of it. | 2026-12-24 | **pass** — scored 2026-12-27 from the re-downloaded workbook: the December 2026 SA manufacturing composite printed **4** (November 3, m/m +1), inside −5…+11. One in-band month is one observation, not a validation of the 75.5% base rate. |
