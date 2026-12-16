# Forward tests — spcx-lockup-expiry-2026-12-08

<!-- One event's pre-registered hypotheses, written ONLY by the lane that owns
     docs/research/events/spcx-lockup-expiry-2026-12-08.md — never by a sibling lane, which is
     what lets every research PR merge without touching a shared file (issue #1449). The register at
     ../forward-tests.md is composed from these files; never add a row there. Ids are
     FT-spcx-lockup-expiry-2026-12-08-<n>, <n> counting up within this file. Rows append only;
     the Outcome column is the one cell the close-out fills. -->

| # | Hypothesis | Prediction | Kill switch | Score by | Outcome |
|---|---|---|---|---|---|
| FT-spcx-lockup-expiry-2026-12-08-1 | The Dec 8 stage (up to 797.6M shares, confirmed date, [ledger](../events/spcx-lockup-expiry-2026-12-08.md)) does not produce an abnormal pullback: the first sale session is Dec 8 or Dec 9 (filing wording gap), so read both. | SPCX's summed close-to-close return over Dec 8 and Dec 9 minus SPY's over the same two sessions is above −6% (about 1.3σ of a two-day move at 52% realized vol). SPY, not QQQ: SPCX joined the Nasdaq-100 on 2026-07-07. Scored from re-run Yahoo daily bars. | Excess return ≤ −6% over Dec 8–9 | 2026-12-16 | **pass** (scored 2026-12-16) — Dec 7 close 128.20 → Dec 9 close 137.98 = +7.63%; SPY 721.14 → 724.75 = +0.50%; excess **+7.13pp**, far above the −6% kill line (Dec 8 +4.95pp, Dec 9 about +2.1pp). The stage showed no pullback on either candidate first-sale session. Yahoo daily bars re-fetched 2026-12-16. |
| FT-spcx-lockup-expiry-2026-12-08-2 | A smaller stage trades smaller: Dec 8 (797.6M) moves SPCX by less than the ~Oct 22 stage (~1.3B, estimate) did. | \|SPCX excess return vs SPY summed over Dec 8–9\| is smaller than \|the same over Oct 22–23\|. If the Oct 22 release is dated differently once Q3 results are out, use its first two sale sessions per the filing. Scored from re-run Yahoo daily bars. | Dec 8–9 absolute excess return ≥ Oct 22–23's | 2026-12-16 | **kill** (scored 2026-12-16) — |Dec 8–9 excess| **7.13pp** ≥ |Oct 22–23 excess| **5.72pp** (Oct 21 close 159.31 → Oct 23 close 147.49 = −7.42%, SPY −1.70%, as scored in the Oct ledger). The smaller stage did not trade smaller, but the sign was the opposite of supply pressure: SPCX *rose* 7.63% on Dec 8–9 with stage-day volume 0.86× ADV. Dec 9 volume was 119.5M (1.29× the 93.0M 20d ADV the ledger used). Yahoo daily bars re-fetched 2026-12-16. |
