import { describe, expect, it } from "@rstest/core";
import { type Reply, runWorkflow } from "../support/run-workflow";

// #6722. The audit folds two lenses' reports at one place so one defect pays its refuters once
// (#6600). The place alone is not the defect: the performance lens is told another reviewer owns
// correctness, so its report beside a correctness report is usually a different claim. Folded on
// place alone, it landed in the unverified lows, was never refuted or filed, and was missing from
// the lens's numbers. These pin the claim check on top of the place rule, and the per-lens tally.

const correctness = {
  severity: "medium",
  file: "src/server/wire.ts",
  line: 120,
  summary: "readWire returns the stale cached frame after a reconnect",
  failure_scenario: "reconnect, then read: the old frame comes back",
};
const performance = {
  severity: "high",
  file: "src/server/wire.ts",
  line: 122,
  summary: "every request re-parses the full wire config synchronously on the event loop",
  failure_scenario: "100 requests a second spend 40ms each blocked on the parse",
};

/** The stub refutes every claim whose prompt carries `refute`, and upholds the rest. */
const replyFor =
  (reports: { correctness: object[]; performance: object[] }, refute: string): Reply =>
  (prompt, { label }) => {
    if (label === "work-mode")
      return { found: true, dispatch: true, position: "normal", grindWidth: 200 };
    if (label?.startsWith("triage"))
      return { merged: true, files: ["src/server/wire.ts"], protected: false };
    if (label?.includes("performance")) return { merged: true, findings: reports.performance };
    if (label?.startsWith("review")) return { merged: true, findings: reports.correctness };
    return { refuted: prompt.includes(refute), evidence: "e" };
  };

const traces = (calls: { opts: { label?: string } }[]) =>
  calls.filter((c) => c.opts.label?.startsWith("trace"));

describe("the audit's same-defect fold", () => {
  it("gives a different claim at the same place its own refuters, and files it when they fail", async () => {
    const { calls, result } = await runWorkflow(
      "post-merge-audit",
      { prs: [6600] },
      replyFor({ correctness: [correctness], performance: [performance] }, correctness.summary),
    );
    expect(traces(calls)).toHaveLength(2);
    expect(result?.refuted).toEqual([expect.objectContaining({ lens: "correctness", line: 120 })]);
    expect(result?.confirmed).toEqual([
      expect.objectContaining({ lens: "performance", line: 122 }),
    ]);
    expect(result?.low).toEqual([]);
    expect(result?.lenses).toEqual({
      correctness: { prs: 1, confirmed: 0, refuted: 1, folded: 0, low: 0 },
      performance: { prs: 1, confirmed: 1, refuted: 0, folded: 0, low: 0 },
    });
  });

  it("still folds the same claim at the same place, and counts it under its own lens", async () => {
    const repeated = {
      ...performance,
      summary: "readWire returns the stale cached frame after a reconnect, costing a re-fetch",
    };
    const { calls, result } = await runWorkflow(
      "post-merge-audit",
      { prs: [6600] },
      replyFor({ correctness: [correctness], performance: [repeated] }, "nothing refutes"),
    );
    expect(traces(calls)).toHaveLength(1);
    expect(result?.low).toEqual([
      expect.objectContaining({ lens: "performance", sameAs: "correctness" }),
    ]);
    // The fold shares the verdict of the report it folded into, so the lens's rate still sees it.
    expect(result?.lenses).toEqual({
      correctness: { prs: 1, confirmed: 1, refuted: 0, folded: 0, low: 0 },
      performance: { prs: 1, confirmed: 1, refuted: 0, folded: 1, low: 0 },
    });
  });

  it("counts a lens that reviewed a PR and found nothing, so its per-PR rate has a denominator", async () => {
    const { result } = await runWorkflow(
      "post-merge-audit",
      { prs: [6600] },
      replyFor({ correctness: [], performance: [] }, "nothing refutes"),
    );
    expect(result?.lenses).toEqual({
      correctness: { prs: 1, confirmed: 0, refuted: 0, folded: 0, low: 0 },
      performance: { prs: 1, confirmed: 0, refuted: 0, folded: 0, low: 0 },
    });
  });
});
