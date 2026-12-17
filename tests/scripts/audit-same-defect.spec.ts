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

  // #9011. A summary that names its function and file shares those words with any other summary at
  // the same place, so two different claims about one function passed the word test on the place's
  // own words. Each pair below folded on main: the first shares 7 of 11 words, the second 6 of 11.
  it.each([
    {
      name: "a visibility claim and a cost claim on botPlaybookOf",
      correctness: {
        severity: "high",
        file: "src/server/desk-json-routes.ts",
        line: 96,
        summary:
          "`botPlaybookOf` in src/server/desk-json-routes.ts leaks the playbook to non-owners",
        failure_scenario: "a non-owner reads a bot's Activity and sees which playbook placed it",
      },
      performance: {
        severity: "medium",
        file: "src/server/desk-json-routes.ts",
        line: 97,
        summary: "`botPlaybookOf` in src/server/desk-json-routes.ts queries each order uncached",
        failure_scenario: "a ledger of 5,000 orders runs 5,000 lookups on every member's read",
      },
    },
    {
      name: "a null claim and a re-read claim on loadLedger",
      correctness: {
        severity: "medium",
        file: "src/server/wire.ts",
        line: 120,
        summary: "`loadLedger` in src/server/wire.ts returns null on an empty ledger",
        failure_scenario: "a member with no trades gets null where the caller expects an array",
      },
      performance: {
        severity: "medium",
        file: "src/server/wire.ts",
        line: 121,
        summary: "`loadLedger` in src/server/wire.ts re-reads the full ledger on every request",
        failure_scenario: "each GET reads the whole ledger file from disk",
      },
    },
    // #9257. Stemmed, these two shared return, every, bot and order, 4 of 7, and folded. `listBots`
    // names bots, so its camelCase pieces are place words, as a snake_case name's always were.
    {
      name: "a visibility claim and a cost claim on listBots",
      correctness: {
        severity: "medium",
        file: "src/server/desk-json-routes.ts",
        line: 40,
        summary: "`listBots` returns every bot's orders to non-owners",
        failure_scenario: "a non-owner lists the bots and sees another member's open orders",
      },
      performance: {
        severity: "medium",
        file: "src/server/desk-json-routes.ts",
        line: 41,
        summary: "`listBots` returns every order for every bot on each request",
        failure_scenario: "50 bots with 2,000 orders each serialise 100,000 orders per poll",
      },
    },
    // #9257. "notes" stemmed to "not", so a negation counted as a word shared with a note.
    {
      name: "a missing flush and a logging cost on flushQueue",
      correctness: {
        severity: "high",
        file: "src/server/wire.ts",
        line: 120,
        summary: "`flushQueue` does not flush pending fills on shutdown",
        failure_scenario: "a deploy stops the server and the queued fills are lost",
      },
      performance: {
        severity: "medium",
        file: "src/server/wire.ts",
        line: 121,
        summary: "`flushQueue` notes pending fills on shutdown",
        failure_scenario: "a queue of 10,000 fills writes 10,000 log lines before exit",
      },
    },
  ])("keeps $name as two findings, each with its own refuters", async (pair) => {
    const { calls, result } = await runWorkflow(
      "post-merge-audit",
      { prs: [9011] },
      replyFor(
        { correctness: [pair.correctness], performance: [pair.performance] },
        "nothing refutes",
      ),
    );
    expect(traces(calls)).toHaveLength(2);
    expect(result?.confirmed).toEqual([
      expect.objectContaining({ lens: "correctness", line: pair.correctness.line }),
      expect.objectContaining({ lens: "performance", line: pair.performance.line }),
    ]);
    expect(result?.low).toEqual([]);
  });

  // #9011, the other direction. Two lenses telling one defect in their own words matched only 4 of
  // their words on main ("recomputes" against "recomputed", "blocks" against "blocking"), so one
  // leaderboard recompute paid two refuter pairs and was filed twice. Stemmed, they fold.
  it("folds one defect told in two inflections, so it pays its refuters once", async () => {
    const recompute = {
      severity: "high",
      file: "src/observatory/leaderboard.ts",
      line: 40,
      summary: "leaderboard recomputes all standings on every fill and blocks the request",
      failure_scenario: "a fill arrives and the member's request waits on the full recompute",
    };
    const retold = {
      severity: "medium",
      file: "src/observatory/leaderboard.ts",
      line: 41,
      summary: "every fill recomputed the full leaderboard standing, blocking each request",
      failure_scenario: "200 members and 50 fills a minute recompute 10,000 rows a minute",
    };
    const { calls, result } = await runWorkflow(
      "post-merge-audit",
      { prs: [9011] },
      replyFor({ correctness: [recompute], performance: [retold] }, "nothing refutes"),
    );
    expect(traces(calls)).toHaveLength(1);
    expect(result?.confirmed).toEqual([expect.objectContaining({ lens: "correctness", line: 40 })]);
    expect(result?.low).toEqual([
      expect.objectContaining({ lens: "performance", line: 41, sameAs: "correctness" }),
    ]);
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
