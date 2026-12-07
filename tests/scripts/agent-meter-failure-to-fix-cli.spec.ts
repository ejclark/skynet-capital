import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "@rstest/core";
import { at, MIN } from "../support/failure-to-fix-fixtures.js";
import { hermeticGitEnv } from "../support/hermetic-git.js";

// The wiring: the CLI end to end with a fake `gh` on PATH and a real temp git repo, because a run
// of pure functions alone misses the format string, the search queries and the ledger write.
describe("npm run meter -- --failure-to-fix", () => {
  let dir: string;
  let env: NodeJS.ProcessEnv;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "agent-meter-ftf-"));
    const fixtures = join(dir, "fixtures");
    mkdirSync(fixtures);
    mkdirSync(join(dir, "bin"));
    mkdirSync(join(dir, "repo"));
    const git = (args: string[], date?: string) =>
      execFileSync("git", args, {
        cwd: join(dir, "repo"),
        env: {
          ...hermeticGitEnv(),
          GIT_AUTHOR_NAME: "t",
          GIT_AUTHOR_EMAIL: "t@example.test",
          GIT_COMMITTER_NAME: "t",
          GIT_COMMITTER_EMAIL: "t@example.test",
          ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}),
        },
      });
    git(["init", "-q", "-b", "main"]);
    const land = (message: string, date: string) =>
      git(["-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", message], date);
    land("feat: the defect lands (#6327)", "2026-10-27T01:00:00Z");
    land("fix: the defect goes (#6537)\n\n- Closes #6530\n- Closes #60", "2026-10-30T13:31:18Z");
    git(["update-ref", "refs/remotes/origin/main", "HEAD"]);

    writeFileSync(
      join(fixtures, "pipeline.json"),
      JSON.stringify({
        workflow_runs: [
          {
            id: 32,
            event: "push",
            head_branch: "main",
            created_at: "2026-10-30T13:32:00Z",
            run_started_at: "2026-10-30T13:32:00Z",
            updated_at: "2026-10-30T13:50:00Z",
            conclusion: "success",
          },
          {
            id: 31,
            event: "push",
            head_branch: "main",
            created_at: "2026-10-30T12:00:00Z",
            run_started_at: "2026-10-30T12:00:00Z",
            updated_at: "2026-10-30T12:20:00Z",
            conclusion: "failure",
          },
          {
            id: 30,
            event: "push",
            head_branch: "main",
            created_at: "2026-10-30T11:00:00Z",
            run_started_at: "2026-10-30T11:00:00Z",
            updated_at: "2026-10-30T11:20:00Z",
            conclusion: "success",
          },
        ],
      }),
    );
    writeFileSync(
      join(fixtures, "run31-jobs.json"),
      JSON.stringify({
        jobs: [
          {
            name: "release · deploy bots",
            conclusion: "failure",
            steps: [{ name: "smoke", conclusion: "failure" }],
          },
        ],
      }),
    );
    writeFileSync(
      join(fixtures, "capsules.json"),
      JSON.stringify({
        items: [
          {
            number: 60,
            title: "[ci] Pipeline — release · deploy bots",
            created_at: "2026-10-30T12:25:00Z",
            closed_at: "2026-10-30T13:31:20Z",
            state_reason: "completed",
            body: "| **Run** | [31](https://example.test/31) |",
          },
          {
            number: 61,
            title: "[ci] Moneypenny Events — route",
            created_at: "2026-10-30T12:25:00Z",
            closed_at: null,
            body: "| **Run** | [99](https://example.test/99) |",
          },
        ],
      }),
    );
    writeFileSync(
      join(fixtures, "fitness.json"),
      JSON.stringify({
        items: [
          {
            number: 6501,
            title: "[fitness] alerts-reach-owner",
            created_at: "2026-10-30T09:12:00Z",
            closed_at: null,
            state_reason: null,
          },
          {
            number: 6502,
            title: "[fitness] cannot read the bots app",
            created_at: "2026-10-30T09:12:00Z",
            closed_at: null,
            state_reason: null,
          },
        ],
      }),
    );
    writeFileSync(
      join(fixtures, "audit.json"),
      JSON.stringify({
        items: [
          {
            number: 6530,
            created_at: "2026-10-30T13:10:03Z",
            closed_at: "2026-10-30T13:31:20Z",
            state_reason: "completed",
            body: "| **Found by** | Post-merge audit |\n| **Introduced in** | #6327 · `a.mjs:400` |",
          },
        ],
      }),
    );
    writeFileSync(
      join(dir, "bin", "gh"),
      [
        "#!/bin/bash",
        `F="${fixtures}"`,
        'for p in "$@"; do :; done',
        'echo "$p" >> "$F/calls.log"',
        'case "$p" in',
        '  *pipeline.yml/runs*) cat "$F/pipeline.json" ;;',
        '  */actions/runs/31/jobs*) cat "$F/run31-jobs.json" ;;',
        '  search/issues*label%3Aci-failure*) cat "$F/capsules.json" ;;',
        '  search/issues*%5Bfitness%5D*) cat "$F/fitness.json" ;;',
        '  search/issues*Introduced*) cat "$F/audit.json" ;;',
        '  *) echo "fake gh: no route for $p" >&2; exit 1 ;;',
        "esac",
      ].join("\n"),
    );
    chmodSync(join(dir, "bin", "gh"), 0o755);
    env = {
      ...hermeticGitEnv(),
      PATH: `${join(dir, "bin")}:${process.env.PATH}`,
      AGENT_RUNS_DIR: join(dir, "runs"),
      AGENT_GIT_DIR: join(dir, "repo"),
    };
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const meter = (...extra: string[]) =>
    execFileSync(
      "node",
      [
        "scripts/agent-meter.mjs",
        "--failure-to-fix",
        "--since",
        "2026-10-27T05:00:00Z",
        "--until",
        "2026-11-01T00:00:00Z",
        ...extra,
      ],
      { cwd: process.cwd(), encoding: "utf8", env },
    );

  it("links a run, a capsule, a fix and a green run through the real format string", () => {
    const reading = JSON.parse(meter("--json"));
    expect(reading.sources.mainCi.episodes).toEqual([
      expect.objectContaining({
        id: "run 31",
        name: "release · deploy bots › smoke",
        capsule: 60,
        fix: 6537,
        lagMs: 5 * MIN,
        filedToFixMs: at("2026-10-30T13:31:18Z") - at("2026-10-30T12:25:00Z"),
        toVerifiedMs: 90 * MIN,
      }),
    ]);
    expect(reading.sources.mainCi.otherWorkflowCapsules).toBe(1);
    expect(reading.sources.contracts.stages.detectionLag.p50Min).toBeNull();
    expect(reading.sources.contracts.episodes).toHaveLength(1);
    expect(reading.sources.contracts.blind).toBe(1);
    expect(reading.sources.audit.episodes[0]).toMatchObject({ id: "#6530", fix: 6537 });
    expect(reading.sources.audit.stages.toVerified.n).toBe(1);
    expect(reading.rest.calls).toBeGreaterThan(0);
    expect(reading.commits).toBe("origin/main");
  });

  it("says so when a shallow checkout cut the history its links come from", () => {
    const shallow = join(dir, "shallow");
    execFileSync("git", ["clone", "-q", "--depth", "1", `file://${join(dir, "repo")}`, shallow], {
      env: hermeticGitEnv(),
    });
    const text = execFileSync(
      "node",
      [
        "scripts/agent-meter.mjs",
        "--failure-to-fix",
        "--since",
        "2026-10-27T05:00:00Z",
        "--until",
        "2026-11-01T00:00:00Z",
      ],
      { cwd: process.cwd(), encoding: "utf8", env: { ...env, AGENT_GIT_DIR: shallow } },
    );
    expect(text).toMatch(/shallow checkout: .*links read unknown/);
  });

  it("spends a job read once, then reads it from the meter's cache", () => {
    const callsOf = (log: string) => log.split("\n").filter((l) => l.includes("/jobs")).length;
    meter("--json");
    const calls = readFileSync(join(dir, "fixtures", "calls.log"), "utf8");
    expect(callsOf(calls)).toBe(1);
  });

  it("prints every stage by source, with unknown spelled out and its REST count", () => {
    const text = meter();
    expect(text).toMatch(/main CI, [^\n]*\n\s+detection lag: p50 5 min, p90 5 min \(n=1\)/);
    expect(text).toMatch(/\[fitness\] contracts[^\n]*\n\s+detection lag: unknown/);
    expect(text).toMatch(/post-merge audit[^\n]*\n\s+detection lag: p50 3\.5d/);
    expect(text).toMatch(/run 31 .*#60/);
    expect(text).toMatch(/rest calls this run: \d+/);
  });

  it("writes one ledger row a date through the ledger's own command", () => {
    const ledger = join(dir, "ledger");
    const out = meter("--write-ledger", "--ledger", ledger, "--date", "2026-11-01");
    expect(out).toMatch(/failure-to-verified-main-ci/);
    const [row] = readFileSync(join(ledger, "failure-to-verified-main-ci.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    expect(row).toMatchObject({ date: "2026-11-01", before: 90, after: 90 });
    expect(row.worth).toBeGreaterThan(0);
    expect(row.changed).toMatch(/audit/);
    expect(() =>
      execFileSync(
        "node",
        [
          "scripts/agent-meter.mjs",
          "--failure-to-fix",
          "--since",
          "2026-10-27T05:00:00Z",
          "--until",
          "2026-11-01T00:00:00Z",
          "--write-ledger",
          "--ledger",
          ledger,
          "--date",
          "2026-11-01",
        ],
        { cwd: process.cwd(), encoding: "utf8", env, stdio: "pipe" },
      ),
    ).toThrow(/already has a row/);
  });
});
