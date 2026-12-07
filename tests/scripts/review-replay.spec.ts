import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error — plain .mjs helper, no types.
import { casesFor, promptFor, scoreRun } from "../../scripts/review-replay.mjs";
import { hermeticGitEnv } from "../support/hermetic-git.js";
import { type Reply, runWorkflow } from "../support/run-workflow";

// No model runs here. The runner's job is to hand a reviewer the change and none of the answer, then
// count what came back honestly. These specs pin both halves on a fixture; what a real reviewer does
// with the prompt is only known from a real run.
const defect = (id: string, pr: number, facet: string, file: string, extra = {}) => ({
  id,
  pr,
  head: `h${pr}`,
  base: `b${pr}`,
  mergedOn: "2026-10-01",
  isControl: false,
  facet,
  defect: { file, line: 7, summary: `the answer for ${id}` },
  ...extra,
});
const control = (id: string, pr: number, cleanFor: string[], extra = {}) => ({
  id,
  pr,
  head: `h${pr}`,
  base: `b${pr}`,
  mergedOn: "2026-10-01",
  isControl: true,
  cleanFor,
  note: `the note for ${id}`,
  ...extra,
});
const SET = {
  facets: {},
  cases: [
    defect("P1", 1, "performance", "src/a.ts"),
    defect("P2", 2, "performance", "src/b.ts"),
    defect("P3", 3, "performance", "src/c.ts"),
    defect("P4", 3, "performance", "src/d.ts"),
    defect("S1", 4, "security", "src/s.ts"),
    defect("D1", 5, "correctness", "src/x.ts", { alsoFor: ["smells-and-patterns"] }),
    control("K1", 6, ["performance", "security"]),
    control("K2", 7, ["performance"]),
    control("K3", 8, ["security"], { trapFor: "performance" }),
  ],
};

const finding = (file: string, severity = "high", extra = {}) => ({
  severity,
  file,
  summary: "s",
  failure_scenario: "f",
  ...extra,
});

describe("which cases a lens runs on", () => {
  it("takes its own facet and its controls, one reviewer per PR, with a trap as a control", () => {
    const { facet, inputs } = casesFor(SET, "performance");
    expect(facet).toBe("performance");
    expect(inputs.map((i: { pr: number }) => i.pr)).toEqual([1, 2, 3, 6, 7, 8]);
    expect(inputs.find((i: { pr: number }) => i.pr === 3).caseIds).toEqual(["P3", "P4"]);
  });

  it("includes a case another facet lends it", () => {
    const { inputs } = casesFor(SET, "smells-and-patterns");
    expect(inputs.map((i: { caseIds: string[] }) => i.caseIds)).toEqual([["D1"]]);
  });

  it("narrows to named ids and refuses one it does not know", () => {
    expect(casesFor(SET, "performance", { ids: ["P1", "K1"] }).inputs).toHaveLength(2);
    expect(() => casesFor(SET, "performance", { ids: ["P1", "NOPE"] })).toThrow(/NOPE/);
    expect(() => casesFor(SET, "performance", { ids: ["S1"] })).toThrow(/S1/);
  });

  it("refuses a lens with no facet rather than guessing one", () => {
    expect(() => casesFor(SET, "vibes")).toThrow(/vibes/);
  });

  it("still prints one reviewer's prompt when the lens as a whole is wider than one run", () => {
    const wide = {
      facets: {},
      cases: Array.from({ length: 41 }, (_, i) => defect(`P${i}`, i, "performance", "src/a.ts")),
    };
    expect(promptFor(wide, "performance", "h40", "# Lens\n")).toContain("h40");
    expect(casesFor(wide, "performance", { ids: ["P40"] }).inputs).toHaveLength(1);
  });

  it("refuses more than 40 at once and never truncates", () => {
    const wide = {
      facets: {},
      cases: Array.from({ length: 41 }, (_, i) => defect(`P${i}`, i, "performance", "src/a.ts")),
    };
    expect(() => casesFor(wide, "performance")).toThrow(/41.*40/);
  });

  it("prices the run: one reviewer per PR plus the two lookups, at a 30k start", () => {
    const { price } = casesFor(SET, "performance");
    expect(price).toEqual({ reviewers: 6, lookups: 2, agents: 8, startTokens: 240_000 });
  });
});

describe("what a reviewer is told", () => {
  const LENS = [
    "# Lens",
    "",
    "**Whole read.** Spot it: a read. Fix: a fold. Not when: bounded. Real: #2355 read the history.",
    "",
    "**One ask.** Spot it: a loop. Fix: batch. Not when: paged. Real: `src/a.ts:9` asks per row",
    "and goes on a second line.",
    "",
    "## How to run it",
    "",
    "Read the budget table (#6232 at 262 ms).",
    "",
  ].join("\n");
  const prompt = promptFor(SET, "performance", "h3", LENS);

  it("names the shas and holds the lens's smells", () => {
    expect(prompt).toContain("h3");
    expect(prompt).toContain("b3");
    expect(prompt).toContain("**Whole read.**");
    expect(prompt).toContain("How to run it");
    expect(prompt).toContain("Read the budget table");
    expect(prompt).toContain("at 262 ms");
  });

  it("carries none of the answer, and no sign of a defect or a control", () => {
    expect(prompt).not.toMatch(/the answer for|the note for|src\/c\.ts|src\/d\.ts|control/i);
    const clean = promptFor(SET, "performance", "h6", LENS);
    expect(clean.replaceAll("h6", "h3").replaceAll("b6", "b3")).toBe(prompt);
  });

  // The lens's examples are drawn from this very set, so a lens read whole hands over the answer.
  it("strips the lens's real examples, which are drawn from these same cases", () => {
    expect(prompt).not.toContain("#2355");
    expect(prompt).not.toContain("src/a.ts:9");
    expect(prompt).not.toContain("second line");
    expect(prompt).not.toContain("Real:");
    expect(prompt).not.toContain("#6232");
  });

  it("closes the doors that lead to the answer, and says zero findings is normal", () => {
    expect(prompt).toContain("docs/LESSONS.md");
    expect(prompt).toMatch(/never.*GitHub/i);
    expect(prompt).toMatch(/zero findings is a normal answer/i);
    expect(prompt).toMatch(/concrete failure or cost/i);
  });

  it("asks for the file in the set's own form, repo-relative with no :line", () => {
    expect(prompt).toMatch(/repo-relative path.*never absolute, never with :line/);
  });

  // An empty answer from a reviewer that read nothing would score a control clean (#6723).
  it("tells a reviewer that cannot read the diff to return ran: false, never zero findings", () => {
    expect(prompt).toMatch(/cannot be read[^.]*, stop: return "ran": false and no findings/);
  });

  it("refuses a PR the lens does not run on", () => {
    expect(() => promptFor(SET, "performance", "h4", LENS)).toThrow(/h4/);
  });
});

describe("the score", () => {
  const score = (results: unknown[]) => scoreRun(SET, { lens: "performance", results });
  const none = (pr: number) => ({ pr, findings: [] });
  const all = [none(1), none(2), none(3), none(6), none(7), none(8)];
  const withRow = (row: { pr: number; findings?: unknown[]; returned?: boolean }) =>
    all.map((r) => (r.pr === row.pr ? row : r));

  it("counts a high or medium finding on the defect's file as a hit", () => {
    const { recall } = score(withRow({ pr: 1, findings: [finding("src/a.ts", "medium")] }));
    expect(recall).toMatchObject({ prs: 3, reviewed: 3, hit: 1 });
    expect(recall.hits[0]).toMatchObject({ pr: 1, caseIds: ["P1"] });
  });

  it("does not count a finding on another file, or a low one", () => {
    expect(score(withRow({ pr: 1, findings: [finding("src/z.ts")] })).recall.hit).toBe(0);
    const low = score(withRow({ pr: 1, findings: [finding("src/a.ts", "low")] })).recall;
    expect(low.hit).toBe(0);
    expect(low.lowOnly).toEqual([1]);
  });

  // A reviewer runs in its own worktree and often cites `file:line`; the set is repo-relative (#6719).
  it.each([
    ["absolute, from the reviewer's own worktree", "/tmp/wt/agent-1/src/a.ts"],
    ["with a :line suffix", "src/a.ts:368"],
    ["with a :line:col suffix", "src/a.ts:368:4"],
    ["absolute and with a :line suffix", "/home/runner/work/repo/src/a.ts:12"],
    ["with a leading ./", "./src/a.ts"],
  ])("counts the defect's file written %s as a hit", (_form, file) => {
    expect(score(withRow({ pr: 1, findings: [finding(file)] })).recall.hit).toBe(1);
  });

  it("does not count a file whose name only ends like the defect's", () => {
    for (const file of ["/tmp/wt/xsrc/a.ts", "lib/src/a.tsx", "other-src/a.ts:3"]) {
      expect(score(withRow({ pr: 1, findings: [finding(file)] })).recall.hit).toBe(0);
    }
  });

  it("counts a PR with two defects once", () => {
    const row = { pr: 3, findings: [finding("src/c.ts"), finding("src/d.ts")] };
    expect(score(withRow(row)).recall.hit).toBe(1);
    expect(score(withRow(row)).recall.prs).toBe(3);
  });

  it("drops a hit a reader marked as the wrong mechanism", () => {
    const row = { pr: 1, findings: [finding("src/a.ts", "high", { mechanism: false })] };
    expect(score(withRow(row)).recall.hit).toBe(0);
    expect(score(withRow(row)).recall.lowOnly).toEqual([]);
    expect(score(withRow(row)).recall.missed).toContain(1);
  });

  it("reads a reviewer that never returned as unknown, not as a miss or a clean control", () => {
    const { recall, controls } = score(
      all
        .filter((r) => r.pr !== 2)
        .map((r) => (r.pr === 7 ? { pr: 7, returned: false, findings: [] } : r)),
    );
    expect(recall.unknown).toEqual([2]);
    expect(recall.reviewed).toBe(2);
    expect(recall.missed).toEqual([1, 3]);
    expect(controls.unknown).toEqual([7]);
    expect(controls.clean).toBe(2);
  });

  it("counts a high or medium finding on a control against the lens, and not a low one", () => {
    const { controls } = score(
      withRow({ pr: 6, findings: [finding("src/k.ts"), finding("src/k.ts", "low")] }),
    );
    expect(controls.flagged).toHaveLength(1);
    expect(controls.flagged[0]).toMatchObject({ id: "K1", severity: "high" });
    expect(controls.clean).toBe(2);
  });

  it("sets a finding on a trap aside to be read, never counted either way", () => {
    const { controls } = score(withRow({ pr: 8, findings: [finding("src/k.ts")] }));
    expect(controls.flagged).toEqual([]);
    expect(controls.traps).toHaveLength(1);
    expect(controls.traps[0]).toMatchObject({ id: "K3" });
  });
});

describe("the labelled set", () => {
  const set = JSON.parse(readFileSync("docs/review/replay-set.json", "utf8"));

  it("gives every case a base and a head that look like full shas", () => {
    for (const row of set.cases) {
      expect(row.head, row.id).toMatch(/^[0-9a-f]{40}$/);
      expect(row.base, row.id).toMatch(/^[0-9a-f]{40}$/);
    }
  });

  it("gives every lens something to run on, and says how it could flatter one", () => {
    for (const lens of [
      "adversarial",
      "performance",
      "security",
      "context-loop",
      "reuse-composability",
      "smells-and-patterns",
      "information-architecture",
    ]) {
      expect(casesFor(set, lens).inputs.length, lens).toBeGreaterThan(0);
    }
    expect(set.howThisCouldFlatterALens.length).toBeGreaterThanOrEqual(9);
  });
});

describe("the command line", () => {
  const dir = mkdtempSync(join(tmpdir(), "review-replay-"));
  const setFile = join(dir, "set.json");
  writeFileSync(setFile, JSON.stringify(SET));
  const cli = (...args: string[]) =>
    spawnSync("node", ["scripts/review-replay.mjs", ...args], {
      encoding: "utf8",
      env: hermeticGitEnv(),
    });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("scores a workflow's return value read from a file", () => {
    const results = join(dir, "results.json");
    writeFileSync(
      results,
      JSON.stringify({
        lens: "performance",
        results: [{ pr: 1, findings: [finding("src/a.ts")] }],
      }),
    );
    const run = cli("score", "--results", results, "--set", setFile, "--json");
    expect(run.status).toBe(0);
    const report = JSON.parse(run.stdout);
    expect(report.lenses.performance.recall.hit).toBe(1);
    expect(report.lenses.performance.recall.unknown).toEqual([2, 3]);
  });

  it("scores two batches of one lens as one run", () => {
    const write = (name: string, pr: number) => {
      const file = join(dir, name);
      const results = [{ pr, findings: [finding(`src/${pr === 1 ? "a" : "b"}.ts`)] }];
      writeFileSync(file, JSON.stringify({ lens: "performance", results }));
      return file;
    };
    const files = `${write("one.json", 1)},${write("two.json", 2)}`;
    const run = cli("score", "--results", files, "--set", setFile, "--json");
    expect(JSON.parse(run.stdout).lenses.performance.recall.hit).toBe(2);
  });

  // Two lenses can share a facet (adversarial and pre-merge both read correctness).
  it("scores two lenses on one facet side by side, never one over the other", () => {
    const write = (name: string, lens: string) => {
      const file = join(dir, name);
      writeFileSync(file, JSON.stringify({ lens, results: [{ pr: 5, findings: [] }] }));
      return file;
    };
    const files = `${write("adv.json", "adversarial")},${write("pm.json", "pre-merge")}`;
    const run = cli("score", "--results", files, "--set", setFile, "--json");
    expect(Object.keys(JSON.parse(run.stdout).lenses).sort()).toEqual(["adversarial", "pre-merge"]);
  });

  it("refuses a results file it cannot read", () => {
    expect(cli("score", "--results", join(dir, "absent.json"), "--set", setFile).status).toBe(2);
  });

  it("fails a set whose head does not resolve, the fault the first draft of this one had", () => {
    const broken = join(dir, "broken.json");
    writeFileSync(broken, JSON.stringify({ cases: [defect("X1", 1, "performance", "src/a.ts")] }));
    const run = cli("check", "--set", broken);
    if (run.status === 2) expect(run.stderr).toContain("shallow");
    else {
      expect(run.status).toBe(1);
      expect(run.stderr).toContain("X1");
    }
  });

  it("checks every sha in the real set resolves and fits its PR, or says it cannot tell", () => {
    const run = cli("check");
    if (run.status === 2) expect(run.stderr).toContain("shallow");
    else expect(run.stdout + run.stderr).toContain("69 of 69");
    expect(run.status === 0 || run.status === 2).toBe(true);
  });
});

// The gate a run passes before any reviewer starts (#6723). A cloud session starts in a shallow clone,
// where `git diff base head` fails for an older sha ("bad object"), while `prompt` used to exit 0 and
// a reviewer that then read nothing came back as clean. These run the real CLI against a throwaway
// repo and a depth-1 clone of it, so the refusal is pinned on the clone a cloud session really has.
describe("the command line, in a clone that holds the shas and one that does not", () => {
  const root = mkdtempSync(join(tmpdir(), "review-replay-git-"));
  const env = hermeticGitEnv();
  const git = (cwd: string, ...args: string[]) => {
    const run = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
      cwd,
      encoding: "utf8",
      env,
    });
    if (run.status !== 0) throw new Error(`git ${args[0]}: ${run.stderr}`);
    return run.stdout.trim();
  };
  const full = join(root, "full");
  const shallow = join(root, "shallow");
  git(root, "init", "-q", full);
  const commit = (name: string) => {
    writeFileSync(join(full, "a.ts"), `export const v = "${name}";\n`);
    git(full, "add", "a.ts");
    git(full, "commit", "-q", "-m", name);
    return git(full, "rev-parse", "HEAD");
  };
  const one = commit("one");
  const two = commit("two");
  const three = commit("three");
  git(root, "clone", "-q", "--depth", "1", `file://${full}`, shallow);
  const setFile = join(root, "set.json");
  const lensFile = join(root, "lens.md");
  writeFileSync(lensFile, "# Lens\n");
  writeFileSync(
    setFile,
    JSON.stringify({
      cases: [
        defect("P1", 1, "performance", "a.ts", { base: one, head: two }),
        defect("P2", 2, "performance", "a.ts", { base: two, head: three }),
      ],
    }),
  );
  const script = join(process.cwd(), "scripts/review-replay.mjs");
  const cli = (cwd: string, ...args: string[]) =>
    spawnSync("node", [script, ...args, "--set", setFile], { cwd, encoding: "utf8", env });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("prints the cases as JSON a workflow can read back, where every sha resolves", () => {
    const run = cli(full, "cases", "--lens", "performance");
    expect(run.status).toBe(0);
    expect(JSON.parse(run.stdout).inputs).toHaveLength(2);
  });

  it("refuses the cases in a shallow clone, naming each PR it cannot read and the fix", () => {
    const run = cli(shallow, "cases", "--lens", "performance");
    expect(run.status).toBe(2);
    expect(run.stdout).toBe(""); // nothing a workflow could read back as a list to review
    expect(run.stderr).toMatch(/#1\b/);
    expect(run.stderr).toMatch(/#2\b/);
    expect(run.stderr).toContain("git fetch --unshallow");
    expect(run.stderr).toContain("UNKNOWN");
  });

  it("lists a batch whose shas this clone does hold, even when it is shallow", () => {
    git(shallow, "fetch", "-q", "--deepen", "1");
    expect(cli(shallow, "cases", "--lens", "performance", "--ids", "P2").status).toBe(0);
    expect(cli(shallow, "cases", "--lens", "performance").status).toBe(2);
  });

  it("refuses one reviewer's prompt for a change it cannot read, and prints it where it can", () => {
    const prompt = (cwd: string, head: string, lens = lensFile) =>
      cli(cwd, "prompt", "--lens", "performance", "--head", head, "--lens-file", lens);
    const unread = prompt(shallow, two);
    expect(unread.status).toBe(2);
    expect(unread.stdout).toBe("");
    const read = prompt(full, two);
    expect(read.status).toBe(0);
    expect(read.stdout).toContain(`git diff ${one} ${two}`);
    expect(prompt(full, two, join(root, "absent.md")).status).toBe(2);
  });
});

// The real script text under stubbed hooks. tests/scripts/workflow-gate.spec.ts pins its dial block
// with every other workflow; this pins what is its own: the cap, the prompt and the return value.
describe("review-replay's workflow", () => {
  const GATE = { found: true, dispatch: true, position: "normal", grindWidth: 200 };
  const input = (pr: number) => ({ pr, base: `b${pr}`, head: `h${pr}`, caseIds: [`C${pr}`] });
  const CASES = {
    found: true,
    inputs: [input(1), input(2)],
    price: { reviewers: 2, lookups: 2, agents: 4, startTokens: 120_000 },
  };
  const reply =
    (over: Partial<Record<string, unknown>> = {}): Reply =>
    (_prompt, { label }) => {
      if (label === "work-mode") return "gate" in over ? over.gate : GATE;
      if (label === "cases") return "cases" in over ? over.cases : CASES;
      if (label === "review #2" && "second" in over) return over.second;
      return { ran: true, findings: [] };
    };
  const run = (args: unknown, answer: Reply) => runWorkflow("review-replay", args, answer);

  it("sends one worker per PR, each told to run the prompt the script prints", async () => {
    const { calls, result } = await run({ lens: "performance" }, reply());
    const reviews = calls.filter((c) => c.opts.label?.startsWith("review"));
    expect(reviews).toHaveLength(2);
    for (const c of reviews) {
      expect(c.opts).toMatchObject({ agentType: "worker", model: "opus", effort: "high" });
      expect(c.prompt).toContain(
        "node scripts/review-replay.mjs prompt --lens performance --head h",
      );
      expect(c.prompt).not.toMatch(/#\d|--pr|C\d/);
    }
    expect(result?.lens).toBe("performance");
    expect(result?.price).toEqual(CASES.price);
  });

  // The set is scored repo-relative; the schema says so beside the prompt, so a reviewer that reads
  // only the schema still answers in that form (#6719).
  it("hands each reviewer a schema whose file field asks for a repo-relative path", async () => {
    const { calls } = await run({ lens: "performance" }, reply());
    const review = calls.find((c) => c.opts.label?.startsWith("review"));
    const schema = review?.opts.schema as {
      properties: { findings: { items: { properties: { file: { description?: string } } } } };
    };
    expect(schema.properties.findings.items.properties.file.description).toMatch(
      /repo-relative.*never absolute.*:line/,
    );
  });

  it("refuses more than 40 cases at once, before it spends an agent", async () => {
    const ids = Array.from({ length: 41 }, (_, i) => `C${i}`);
    const { calls, error } = await run({ lens: "performance", ids }, reply());
    expect(error?.message).toMatch(/41.*40/);
    expect(calls).toEqual([]);
  });

  it("refuses a run the set makes too wide, and one wider than the dial allows", async () => {
    const wide = { ...CASES, inputs: Array.from({ length: 41 }, (_, i) => input(i)) };
    const tooMany = await run({ lens: "performance" }, reply({ cases: wide }));
    expect(tooMany.error?.message).toMatch(/41.*40/);
    const narrow = { ...GATE, position: "conserve", grindWidth: 1 };
    const { calls, error } = await run({ lens: "performance" }, reply({ gate: narrow }));
    expect(error?.message).toContain("conserve");
    expect(calls.some((c) => c.opts.label?.startsWith("review"))).toBe(false);
  });

  it("lets a typed run reach its reviewers when the dial could not be read", async () => {
    const { calls, error } = await run({ lens: "performance", force: true }, reply({ gate: null }));
    expect(error).toBeNull();
    expect(calls.filter((c) => c.opts.label?.startsWith("review"))).toHaveLength(2);
  });

  it("requires a lens, and refuses one that could not be a file name", async () => {
    expect((await run({}, reply())).error?.message).toMatch(/lens/);
    expect((await run({ lens: "x; rm -rf y" }, reply())).error?.message).toMatch(/lens/);
    const badId = await run({ lens: "performance", ids: ["P1; x"] }, reply());
    expect(badId.error?.message).toMatch(/ids/);
    expect(badId.calls).toEqual([]);
  });

  it("says nothing was reviewed when the lookup dies, and stops when it reports a failure", async () => {
    const dead = await run({ lens: "performance" }, reply({ cases: null }));
    expect(dead.result).toMatchObject({ results: [], notRun: expect.stringContaining("re-run") });
    const failed = await run(
      { lens: "nope" },
      reply({ cases: { found: false, why: "unknown lens" } }),
    );
    expect(failed.error?.message).toContain("unknown lens");
  });

  it("returns a reviewer that could not read its task as not returned, never as clean", async () => {
    const { result } = await run(
      { lens: "performance" },
      reply({ second: { ran: false, findings: [{ severity: "high" }] } }),
    );
    expect(result?.results).toEqual(
      expect.arrayContaining([expect.objectContaining({ pr: 2, returned: false, findings: [] })]),
    );
  });

  it("returns a reviewer that died as not returned, so the score reads it as unknown", async () => {
    const { result } = await run({ lens: "performance" }, reply({ second: null }));
    expect(result?.results).toEqual([
      { pr: 1, head: "h1", caseIds: ["C1"], returned: true, findings: [] },
      { pr: 2, head: "h2", caseIds: ["C2"], returned: false, findings: [] },
    ]);
  });
});
