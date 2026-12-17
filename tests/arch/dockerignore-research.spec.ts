import { readFileSync } from "node:fs";
import { join } from "node:path";
import dockerignore from "@balena/dockerignore";

/**
 * Deploy-packaging guard for the research surface (docs/plans/research-lab.md).
 *
 * The `/research` route reads its content as markdown from `docs/research/` at REQUEST time
 * (src/server/research-service.ts) — so those files must survive `.dockerignore` and land in the
 * production image. They nearly didn't: a bare `docs` exclusion silently emptied every `/research`
 * page in prod while every test (temp-dir fixtures) and every local screenshot (full checkout)
 * stayed green. This spec closes that gap by matching the real files against the real
 * `.dockerignore` with docker's own semantics — the check the earlier miss lacked.
 */
const ROOT = join(__dirname, "..", "..");

function ignorer() {
  const patterns = readFileSync(join(ROOT, ".dockerignore"), "utf8").split("\n");
  return dockerignore().add(patterns);
}
const included = (p: string) => !ignorer().ignores(p);

describe("dockerignore — research shelf ships to prod", () => {
  it("keeps the docs/research markdown the /research route reads at runtime", () => {
    // The exact files the live pages depend on — event ledgers and studies.
    for (const p of [
      "docs/research/events/nvda-2026-08-26-print.md",
      "docs/research/events/crwv-2026-11-10-print.md",
      "docs/research/nvda-aug-2026-print.md",
      "docs/research/multi-symbol-sweep.md",
      "docs/research/convictions/ai-dip-2026-10.md",
      "docs/research/forward-tests.md",
      "docs/research/forward-tests/legacy.md",
      "docs/research/forward-tests/fomc-2026-10-28.md",
    ]) {
      expect({ path: p, included: included(p) }).toEqual({ path: p, included: true });
    }
  });

  it("keeps the docs/week-plans proposal the /api/week-plan route reads at runtime (#9532)", () => {
    // src/server/week-plan.ts reads docs/week-plans/<week>.json from the image's working tree; a
    // miss answers 404 "No week has been planned yet." on the deployed /app/week page.
    for (const p of ["docs/week-plans/2026-12-15.json", "docs/week-plans/2026-12-22.json"]) {
      expect({ path: p, included: included(p) }).toEqual({ path: p, included: true });
    }
  });

  it("still excludes the rest of docs/ and root markdown (image stays lean)", () => {
    for (const p of [
      "docs/plans/research-lab.md",
      "docs/BRAND.md",
      "docs/ENGINEERING.md",
      "docs/newsletters/2026-12-15.md",
      "README.md",
    ]) {
      expect({ path: p, included: included(p) }).toEqual({ path: p, included: false });
    }
  });
});
