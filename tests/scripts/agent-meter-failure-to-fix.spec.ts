import { describe, expect, it } from "@rstest/core";
// @ts-expect-error plain .mjs script, no declarations
import { defectsFromIssues, introducedIn } from "../../scripts/agent-meter/defects.mjs";
import {
  auditEpisodes,
  closersIn,
  contractEpisodes,
  formatStage,
  LOG_FORMAT,
  ledgerArgs,
  parseCommitLog,
  stagesOf,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/agent-meter/failure-to-fix.mjs";
// @ts-expect-error plain .mjs script, no declarations
import { auditBugIssues, defectIssues, searchIssues } from "../../scripts/agent-meter/github.mjs";
// @ts-expect-error plain .mjs script, no declarations
import { failureToFix } from "../../scripts/agent-meter/render.mjs";
import { at, commit, log, MIN, window } from "../support/failure-to-fix-fixtures.js";

// THE ONE OUTCOME NOTHING MEASURED (#6470). Eric asked for faster verification and problem
// resolution, and docs/process/PILLARS.md calls detection lag the measure of the measures, yet every
// stored number stopped at the merge. The three stages are read per failure and by source, and the
// rule these specs hold hardest is that a missing link reads unknown: a lag of 0 from a missing
// filing time would read as the best number on the page.
// The main CI streaks live in agent-meter-failure-to-fix-main-ci.spec.ts and the CLI end to end in
// agent-meter-failure-to-fix-cli.spec.ts; the shared fixtures in tests/support/failure-to-fix-fixtures.ts.

describe("the merged commits a failure is linked through", () => {
  it("reads a squash merge's PR, its merge time, and every issue its body closes", () => {
    const commits = parseCommitLog(
      log(
        commit(
          "fix(ticket): a cancelled order reads cancel requested (#6539)",
          "## Summary\n- Closes #6529\n- fixes: #6530, and part of #6470",
          "2026-11-01T13:31:18Z",
        ),
        commit("docs: no PR number", "", "2026-11-01T13:00:00Z"),
      ),
    );
    expect(commits.mergedAtByPr.get(6539)).toBe(at("2026-11-01T13:31:18Z"));
    expect(commits.closersOf(6529)).toEqual([{ pr: 6539, at: at("2026-11-01T13:31:18Z") }]);
    expect(commits.closersOf(6530)).toEqual([{ pr: 6539, at: at("2026-11-01T13:31:18Z") }]);
    expect(commits.closersOf(6470)).toEqual([]);
  });

  it("does not read a closing word inside another word, or a bare mention, as a fix", () => {
    expect(closersIn("prefixes #12, encloses #13, mentions #14")).toEqual([]);
    expect(closersIn("Closes #1\nResolved #2\nCLOSED #3")).toEqual([1, 2, 3]);
  });

  it("asks git for the three fields the parser splits on", () => {
    expect(LOG_FORMAT).toBe("%ct%x1f%s%x1f%b%x1e");
  });
});

describe("the Introduced in cell", () => {
  it("reads every PR it names, and marks 'before #N' as a floor", () => {
    expect(introducedIn("| **Introduced in** | #6327 · `scripts/a.mjs:400` |")).toEqual({
      prs: [6327],
      floor: false,
    });
    expect(
      introducedIn("| **Introduced in** | #6036, #6089 · `a.mjs:1` · #6288 · `b.ts:2` |"),
    ).toEqual({ prs: [6036, 6089, 6288], floor: false });
    // #6529's real cell. The old field regex missed it, so a confirmed defect went uncounted.
    expect(
      introducedIn(
        "| **Introduced in** | before #6335, and it defeats that PR's outcome · `a.ts:30` |",
      ),
    ).toEqual({ prs: [6335], floor: true });
    expect(introducedIn("no such field")).toBeNull();
    // A plan issue describing the audit's format quotes the template. It names no PR.
    expect(introducedIn("| **Introduced in** | #N … |")).toBeNull();
  });

  it("counts a 'before #N' finding as confirmed without blaming #N for it", () => {
    const issue = (cell: string) => ({
      created_at: "2026-11-01T13:00:00Z",
      body: `| **Found by** | Post-merge audit 2026-11-01; two refuters |\n| **Introduced in** | ${cell} |`,
    });
    const out = defectsFromIssues(
      [issue("before #6335, and it defeats that PR's outcome"), issue("#6327 · `a.mjs:1`")],
      at("2026-11-01T00:00:00Z"),
      at("2026-11-02T00:00:00Z"),
    );
    expect(out.confirmed).toBe(2);
    expect(out.prsWithDefect).toBe(1);
  });
});

describe("the issue searches", () => {
  const paged = (sizes: number[]) => {
    const paths: string[] = [];
    return {
      paths,
      api: (path: string) => {
        paths.push(path);
        return { items: Array.from({ length: sizes[paths.length - 1] ?? 0 }, (_, i) => ({ i })) };
      },
    };
  };

  it("pages until a short page, so a busy window is not cut at an arbitrary count", () => {
    const rest = paged([100, 100, 100, 100, 7]);
    expect(searchIssues(rest, "x")).toHaveLength(407);
    expect(rest.paths).toHaveLength(5);
  });

  it("asks for issues only, so a PR quoting the two fields is not a finding", () => {
    const rest = paged([0]);
    defectIssues(rest, at("2026-11-01T00:00:00Z"));
    expect(decodeURIComponent(rest.paths[0] ?? "")).toContain("is:issue");
  });

  // #8572: the filer's issues carry `### Found in PR #N` and no Introduced in cell.
  it("finds the audit's bug issues in both shapes, each once", () => {
    const paths: string[] = [];
    const rest = {
      api: (path: string) => {
        paths.push(decodeURIComponent(path));
        return {
          items: path.includes("Introduced")
            ? [{ number: 1 }, { number: 2 }]
            : [{ number: 2 }, { number: 3 }],
        };
      },
    };
    const found = auditBugIssues(rest, at("2026-11-01T00:00:00Z"));
    expect(found.map((i: { number: number }) => i.number)).toEqual([1, 2, 3]);
    expect(paths.some((p) => p.includes('"Found in PR" in:body is:issue'))).toBe(true);
  });
});

describe("[fitness] contracts", () => {
  const issue = (over = {}) => ({
    number: 6501,
    title: "[fitness] alerts-reach-owner",
    created_at: "2026-10-10T09:12:00Z",
    closed_at: null,
    state_reason: null,
    ...over,
  });

  it("gives no detection lag: the failing read files the issue, so a 0 would be a claim", () => {
    const [ep] = contractEpisodes([issue()], parseCommitLog(""), window);
    expect(ep.lagMs).toBeNull();
    expect(ep.toVerifiedMs).toBeNull();
    expect(ep.filedToFixMs).toBeNull();
  });

  it("verifies when the passing contract closes the issue, and links a fix that names it", () => {
    const commits = parseCommitLog(
      log(commit("fix(bots): x (#700)", "Closes #6501", "2026-10-10T10:12:00Z")),
    );
    const [ep] = contractEpisodes([issue({ closed_at: "2026-10-10T10:42:00Z" })], commits, window);
    expect(ep.filedToFixMs).toBe(60 * MIN);
    expect(ep.toVerifiedMs).toBe(90 * MIN);
  });

  it("leaves out PRs, blind-source issues, closed-as-not-planned verification, and other dates", () => {
    const commits = parseCommitLog("");
    expect(
      contractEpisodes(
        [
          issue({ pull_request: {} }),
          issue({ title: "[fitness] cannot read fly" }),
          issue({ title: "feat(fitness): correct first" }),
          issue({ created_at: "2026-09-10T09:12:00Z" }),
        ],
        commits,
        window,
      ),
    ).toEqual([]);
    const [dropped] = contractEpisodes(
      [issue({ closed_at: "2026-10-10T10:42:00Z", state_reason: "not_planned" })],
      commits,
      window,
    );
    expect(dropped.toVerifiedMs).toBeNull();
  });
});

describe("post-merge audit findings: the time a defect sat on main", () => {
  const finding = (number: number, introduced: string, created: string, over = {}) => ({
    number,
    created_at: created,
    closed_at: "2026-11-01T13:31:20Z",
    state_reason: "completed",
    body: `| **Found by** | Post-merge audit; two refuters |\n| **Introduced in** | ${introduced} |`,
    ...over,
  });

  it("runs from the Introduced in PR's merge to the fix's merge (#6530's shape)", () => {
    const commits = parseCommitLog(
      log(
        commit("fix(moneypenny): a slice (#6537)", "- Closes #6530", "2026-11-01T13:31:18Z"),
        commit("feat(moneypenny): continuation (#6327)", "", "2026-10-27T01:00:00Z"),
      ),
    );
    const [ep] = auditEpisodes(
      [finding(6530, "#6327 · `a.mjs:400`", "2026-11-01T13:10:03Z")],
      commits,
      { sinceMs: window.sinceMs, untilMs: at("2026-11-02T00:00:00Z") },
    );
    expect(ep).toMatchObject({ id: "#6530", fix: 6537, floor: false });
    expect(ep.lagMs).toBe(at("2026-11-01T13:10:03Z") - at("2026-10-27T01:00:00Z"));
    expect(ep.filedToFixMs).toBe(at("2026-11-01T13:31:18Z") - at("2026-11-01T13:10:03Z"));
    expect(ep.toVerifiedMs).toBe(at("2026-11-01T13:31:18Z") - at("2026-10-27T01:00:00Z"));
  });

  it("starts at the earliest PR the cell names, since the defect existed from that merge", () => {
    const commits = parseCommitLog(
      log(
        commit("feat: b (#6089)", "", "2026-10-20T00:00:00Z"),
        commit("feat: a (#6036)", "", "2026-10-10T00:00:00Z"),
      ),
    );
    const [ep] = auditEpisodes(
      [finding(1, "#6036, #6089", "2026-10-21T00:00:00Z")],
      commits,
      window,
    );
    expect(ep.lagMs).toBe(11 * 24 * 60 * MIN);
  });

  it("marks 'before #N' as a floor: the defect sat at least that long", () => {
    const commits = parseCommitLog(log(commit("feat: a (#6335)", "", "2026-10-20T00:00:00Z")));
    const [ep] = auditEpisodes(
      [finding(6529, "before #6335, and it defeats", "2026-10-21T00:00:00Z")],
      commits,
      window,
    );
    expect(ep.floor).toBe(true);
    expect(ep.lagMs).toBe(24 * 60 * MIN);
  });

  it("reads unknown when the PR is not in the log, or nothing closed the finding", () => {
    const [ep] = auditEpisodes(
      [finding(1, "#6036", "2026-10-21T00:00:00Z")],
      parseCommitLog(""),
      window,
    );
    expect(ep.lagMs).toBeNull();
    expect(ep.filedToFixMs).toBeNull();
    expect(ep.toVerifiedMs).toBeNull();
  });

  it("leaves out a PR that quotes the field, and an issue without both fields", () => {
    expect(
      auditEpisodes(
        [
          finding(1, "#6036", "2026-10-21T00:00:00Z", { pull_request: {} }),
          finding(2, "#6036", "2026-10-21T00:00:00Z", { body: "**Introduced in** | #1" }),
        ],
        parseCommitLog(""),
        window,
      ),
    ).toEqual([]);
  });
});

describe("the three stages of a source", () => {
  it("gives p50 and p90 over the known spans and counts the unknown ones", () => {
    const stages = stagesOf([
      { lagMs: 10 * MIN, filedToFixMs: null, toVerifiedMs: 20 * MIN },
      { lagMs: 30 * MIN, filedToFixMs: null, toVerifiedMs: 40 * MIN },
      { lagMs: null, filedToFixMs: null, toVerifiedMs: null },
    ]);
    expect(stages.detectionLag).toEqual({ n: 2, unknown: 1, p50Min: 30, p90Min: 30 });
    expect(stagesOf([{ lagMs: 14000 }]).detectionLag.p50Min).toBe(0.23);
    expect(stages.filedToFix).toEqual({ n: 0, unknown: 3, p50Min: null, p90Min: null });
  });

  it("prints unknown, never zero, when no failure in the source has the link", () => {
    expect(formatStage("detection lag", { n: 0, unknown: 3, p50Min: null, p90Min: null })).toBe(
      "detection lag: unknown (no failure of 3 has the link)",
    );
    expect(formatStage("detection lag", { n: 2, unknown: 1, p50Min: 30, p90Min: 150 })).toBe(
      "detection lag: p50 30 min, p90 2.5h (n=2, 1 unknown)",
    );
    expect(formatStage("detection lag", { n: 1, unknown: 0, p50Min: 4320, p90Min: 4320 })).toBe(
      "detection lag: p50 3.0d, p90 3.0d (n=1)",
    );
    expect(formatStage("lag", { n: 1, unknown: 0, p50Min: 0.23, p90Min: 0.23 })).toBe(
      "lag: p50 14 s, p90 14 s (n=1)",
    );
    expect(formatStage("x", { n: 0, unknown: 0, p50Min: null, p90Min: null })).toBe(
      "x: unknown (no failure in the window)",
    );
  });
});

describe("a failure's own row", () => {
  it("does not say fix unknown beside a fix time it knows", () => {
    const episode = {
      id: "run 3",
      name: "verify › test",
      failedAt: "2026-10-10T09:10:00.000Z",
      fixedAt: "2026-10-10T10:00:00.000Z",
      fix: null,
      lagMs: null,
      filedToFixMs: 12 * MIN,
      toVerifiedMs: 60 * MIN,
    };
    const source = { episodes: [episode], stages: stagesOf([episode]) };
    const text = failureToFix(
      { commits: "origin/main", sources: { mainCi: source, contracts: source, audit: source } },
      { perFailure: true },
    ).join("\n");
    expect(text).toContain("fix merged, no PR number");
    expect(text).not.toContain("fix unknown");
  });
});

describe("the ledger row", () => {
  const reading = {
    window: { until: "2026-11-01T00:00:00Z", hours: 720 },
    sources: {
      mainCi: {
        ledger: { n: 14, unknown: 1, p50Min: 42, p90Min: 300, floors: 0 },
        stages: {
          toVerified: { n: 14, unknown: 1, p50Min: 42, p90Min: 300 },
          detectionLag: { n: 2, unknown: 12, p50Min: 4, p90Min: 9 },
          filedToFix: { n: 0, unknown: 14, p50Min: null, p90Min: null },
        },
      },
      contracts: {
        stages: {
          toVerified: { n: 0, unknown: 1, p50Min: null, p90Min: null },
          detectionLag: { n: 0, unknown: 1, p50Min: null, p90Min: null },
          filedToFix: { n: 0, unknown: 1, p50Min: null, p90Min: null },
        },
      },
      audit: {
        stages: {
          toVerified: { n: 20, unknown: 4, p50Min: 3000, p90Min: 9000 },
          detectionLag: { n: 20, unknown: 4, p50Min: 2900, p90Min: 8000 },
          filedToFix: { n: 20, unknown: 4, p50Min: 20, p90Min: 140 },
        },
      },
    },
  };

  it("writes a baseline with its worth when the loop has no rows, and an iteration after", () => {
    const first = ledgerArgs(reading, [], "2026-11-01");
    expect(first).toEqual(expect.arrayContaining(["--baseline", "42", "--worth"]));
    expect(first.join(" ")).toMatch(/audit.*p50 2\.1d/);
    expect(first.join(" ")).toMatch(/contracts.*unknown/);
    const next = ledgerArgs(reading, [{ date: "2026-10-25", after: 50 }], "2026-11-01");
    expect(next).toEqual(expect.arrayContaining(["--after", "42", "--usd", "unknown"]));
    expect(next).not.toContain("--baseline");
  });

  it("refuses to write a number that is not there, and a second row on one date", () => {
    const blank = {
      ...reading,
      sources: {
        ...reading.sources,
        mainCi: {
          ledger: { n: 0, unknown: 3, p50Min: null, p90Min: null, floors: 0 },
          stages: {
            ...reading.sources.mainCi.stages,
            toVerified: { n: 0, unknown: 3, p50Min: null, p90Min: null },
          },
        },
      },
    };
    expect(() => ledgerArgs(blank, [], "2026-11-01")).toThrow(/no main CI reading/);
    expect(() => ledgerArgs(reading, [{ date: "2026-11-01", after: 50 }], "2026-11-01")).toThrow(
      /already has a row/,
    );
  });

  // The floor cases (a streak still red, an outage alone) live in meter-partial-input.spec.ts
  // (#6694), with the other rows that read part of their input.
  it("says nothing about a floor when every streak went green inside the window", () => {
    expect(ledgerArgs(reading, [], "2026-11-01").join(" ")).not.toContain("floor:");
  });
});
