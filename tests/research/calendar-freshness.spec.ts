import { UPCOMING_PRINTS } from "../../src/domain/earnings-calendar.js";
import { G1_GOOG, S1_NVDA } from "../../src/playbooks/registry.js";
import { STALE_GRACE_DAYS, staleSymbols } from "../../src/research/print-date-refresh.js";

/**
 * THE LIVE CHECK (#4479): the committed calendar, read against today's real date. Deliberately on
 * the wall clock — the failure it exists for is time passing with nobody refreshing the table.
 *
 * Armed S1-NVDA and G1-GOOG open a window only on a print the calendar holds. From 2026-11-23 the
 * weekday refresh (.github/workflows/print-dates.yml) computed GOOG's next estimate every day and
 * then failed its push; the red run went unwatched and G1 sat dark with no next print for five
 * weeks. This spec turns that silence into a red `verify` on every pull request whose check runs a
 * week after a playbook symbol's last print passes with nothing ahead (STALE_GRACE_DAYS gives the
 * weekday refresh room to land its PR first). `verify` is pull-request-only, so `main` itself never goes
 * red on this and no lane is woken: the signal is the next PR's red check, which blocks its merge
 * until someone refreshes (#8994, tests/arch/workflows.spec.ts).
 *
 * Fix it by refreshing, not by editing this spec: `npm run confirm:print-dates` adds the cadence
 * estimate (no network needed for that half), and the earnings-calendar refresh workflow's last run
 * says why the scheduled one did not.
 */
describe("the committed earnings calendar is current (#4479)", () => {
  const today = new Date().toISOString().slice(0, 10);
  const symbols = [...S1_NVDA.symbols, ...G1_GOOG.symbols];

  it(`has a next print for every playbook symbol within ${STALE_GRACE_DAYS} days of the last`, () => {
    const stale = staleSymbols(UPCOMING_PRINTS, symbols, today).map((s) =>
      s.lastPrint === null
        ? `${s.symbol}: no row at all — date one by hand from IR`
        : `${s.symbol}: nothing ahead for ${s.daysWithoutNext} days since its ${s.lastPrint} print — run \`npm run confirm:print-dates\` and check the earnings-calendar refresh workflow's last run`,
    );
    expect(stale).toEqual([]);
  });
});
