import { spawnSync } from "node:child_process";
import { advisoryScan } from "../support/advisory-scan.js";

// The placement check (scripts/crawl/placement.mjs, plan #8005 slice 2) over this branch against
// its merge base with origin/main. Two halves, two classes (docs/COACHES.md → "A gate is a momentum
// breaker unless it protects a constraint"), the same split journey-coverage.spec.ts makes:
//   - BLOCKING: a new screen's triage row names its IA home, or says `undecided`. This check and the
//     census read `home` as a contract. Only what this branch adds is judged, so standing debt never
//     fails an unrelated branch.
//   - ADVISORY: a homeless part, an unread API route, a label collision, or a census count above
//     cohesion-budget.json prints here and never fails the suite.
// The rules are pinned over fixtures in tests/scripts/crawl-placement.spec.ts; `ship.sh open` prints
// the same verdict before the push, where the builder can still place the thing in one line.

/** The new screens with no home; none when there is no base to read or no tree it can parse. */
function stops(): string[] {
  const run = spawnSync("node", ["scripts/crawl/placement.mjs", "--json"], { encoding: "utf8" });
  return run.stdout.trim().startsWith("{") ? JSON.parse(run.stdout).stops : [];
}

describe("IA placement", () => {
  it("gives every new screen an IA home in docs/members/triage.json", () => {
    expect(
      stops(),
      "a new screen names its home: add `home` (a docs/IA.md §5 group) to its row in docs/members/triage.json, or `verdict: undecided` while its place is an open question",
    ).toEqual([]);
  });

  it("names each other addition's IA group, or flags it, without blocking CI (advisory)", () => {
    advisoryScan("scripts/crawl/placement.mjs");
  });
});
