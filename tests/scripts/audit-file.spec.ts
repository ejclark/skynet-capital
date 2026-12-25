import { describe, expect, it } from "@rstest/core";
import {
  bugCapsule,
  findExisting,
  headline,
  MAX_DEFECTS,
  scopeOf,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/audit-capsule.mjs";
import {
  fastTrackable,
  fileAll,
  lintAll,
  MAX_FAST_TRACK,
  main,
  planFilings,
  proposalCapsule,
  receiptFor,
  reviseIssue,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/audit-file.mjs";
import { type Reply, runWorkflow } from "../support/run-workflow";

// #7311 slice 2. WHEN an audit returns confirmed findings, they SHALL be filed as `bug` + `feedback`
// + `fast-track` capsules, one per file (duplicates commented, not refiled), and each prevention proposal as one
// `feedback` issue. And the marker moves last: only when everything filed and no PR came back unread.

type Finding = Record<string, unknown>;
const finding = (over: Finding = {}): Finding => ({
  pr: 7284,
  tier: "deep",
  lens: "correctness",
  severity: "high",
  file: "app/src/shell/position-thread.tsx",
  line: 26,
  summary: "A position thread's link opens the member's default account, not the thread's.",
  failure_scenario:
    "A member with a bot as default taps a thread link and lands on the bot's blotter.",
  trace: "position-thread.tsx:26 → accounts.tsx:199",
  repro: "expected 'Account: Sauron' to match /Eric/",
  ...over,
});
const proposal = {
  cause: "a record keyed on the original order id",
  kind: "reviewer line",
  target: ".claude/agents/reviewer.md",
  line: "List every broker lifecycle step that changes the id.",
  why: "replace and assignment are both such steps",
  findings: [
    { pr: 7269, file: "src/domain/quest-score.ts", summary: "assigned put reads as +100%" },
    { pr: 7269, file: "src/domain/quest-score.ts", summary: "replaced order never scored" },
  ],
};
const result = (over: Finding = {}) => ({
  confirmed: [finding()],
  prevention: { proposals: [], otherCauses: [] },
  reviewed: [7284],
  unreviewed: [],
  ...over,
});

describe("what earns fast-track (#6319)", () => {
  it("is product code, not the machinery that feeds the lanes", () => {
    expect(fastTrackable("app/src/shell/position-thread.tsx")).toBe(true);
    expect(fastTrackable("src/trading/orders.ts")).toBe(true);
    expect(fastTrackable("scripts/bots-start.sh")).toBe(true);
    for (const lane of [
      "tests/scripts/x.spec.ts",
      "package.json",
      "app/scripts/x.mjs",
      ".github/workflows/pipeline.yml",
      ".claude/workflows/grind.js",
      "scripts/moneypenny/labels.mjs",
    ])
      expect(fastTrackable(lane)).toBe(false);
  });

  it("is rationed per run, most severe first, the rest filed without it", () => {
    const many = Array.from({ length: MAX_FAST_TRACK + 3 }, (_, i) =>
      finding({
        pr: 100 + i,
        file: `src/trading/f${i}.ts`,
        severity: i === 7 ? "high" : "medium",
        summary: `defect number ${i}`,
      }),
    );
    const plan = planFilings(result({ confirmed: many }));
    const fast = plan.filter((p: { labels: string[] }) => p.labels.includes("fast-track"));
    expect(fast).toHaveLength(MAX_FAST_TRACK);
    expect(plan[7].labels).toContain("fast-track"); // the one high finding is never the one dropped
    expect(
      plan.every(
        (p: { labels: string[] }) => p.labels.includes("bug") && p.labels.includes("feedback"),
      ),
    ).toBe(true);
  });

  it("files a lane-machinery defect as bug + feedback only, and says why", () => {
    const [bug] = planFilings(
      result({ confirmed: [finding({ file: ".github/workflows/pipeline.yml" })] }),
    );
    expect(bug.labels).toEqual(["bug", "feedback"]);
    expect(bug.body).toContain("Not fast-tracked");
  });
});

describe("the capsules", () => {
  it("lint clean, lead with the ask, and name where it was found", () => {
    const plan = planFilings(result({ prevention: { proposals: [proposal] } }));
    expect(lintAll(plan)).toEqual([]);
    const [bug, prevent] = plan;
    expect(bug.title).toBe(
      "fix(shell): a position thread's link opens the member's default account, not the thread's",
    );
    expect(bug.body).toContain("Found in PR #7284");
    expect(bug.body).toContain("`app/src/shell/position-thread.tsx:26`");
    // the fence between builds compares this cell exactly, so it never carries the line
    expect(bug.body).toContain("| **Surface** | `app/src/shell/position-thread.tsx` |");
    expect(prevent.labels).toEqual(["feedback"]);
    expect(prevent.body).toContain("No LESSONS.md entry named this");
  });

  it("stay inside the lint limits however long the agents ran on", () => {
    const long = (w: string) => `${w} `.repeat(400);
    const plan = planFilings(
      result({
        confirmed: [
          finding({
            summary: long("alpha"),
            failure_scenario: long("bravo"),
            trace: long("charlie"),
            repro: long("delta"),
          }),
        ],
        prevention: {
          proposals: [
            { ...proposal, cause: long("echo"), line: long("foxtrot"), why: long("golf") },
          ],
        },
      }),
    );
    expect(lintAll(plan)).toEqual([]);
    for (const p of plan) expect(p.title.length).toBeLessThanOrEqual(120);
  });

  it("marks a finding that only the trace stood behind", () => {
    expect(bugCapsule(finding({ singleLens: true }), { fastTrack: true }).body).toContain(
      "trace alone",
    );
  });

  it("undoes the HTML escaping and defuses an @mention", () => {
    const { body } = bugCapsule(
      finding({ failure_scenario: "&lt;b&gt;ping&lt;/b&gt; @someone and @types/node" }),
      { fastTrack: false },
    );
    expect(body).toContain("<b>ping</b>");
    expect(body).not.toMatch(/@someone|@types/);
  });

  it("keeps agent text from closing the fold or the table", () => {
    const { body } = bugCapsule(
      finding({
        file: "src/x|y`z.ts",
        summary: "a </details> b",
        trace: "```\n</details>\n## Heading",
        repro: "&lt;/details&gt;",
      }),
      { fastTrack: true },
    );
    expect(body.match(/<\/details>/g)).toHaveLength(1); // the capsule's own closing tag only
    expect(body).toContain("`src/x_y_z.ts:26`");
    expect(body).toContain("````text"); // a fence longer than the agent's own
  });

  it("reads a scope off the path, naming the lane's own folder (#8063)", () => {
    expect(scopeOf("app/src/shell/x.tsx")).toBe("shell");
    expect(scopeOf("src/trading/x.ts")).toBe("trading");
    expect(scopeOf(".github/workflows/x.yml")).toBe("ci");
    expect(scopeOf("scripts/x.mjs")).toBe("scripts");
    expect(scopeOf("scripts/moneypenny/steer-answers.mjs")).toBe("moneypenny");
    expect(scopeOf("scripts/newsletter/rework.mjs")).toBe("newsletter");
    expect(scopeOf(".claude/workflows/post-merge-audit.js")).toBe("workflows");
    expect(scopeOf(".claude/skills/ship/SKILL.md")).toBe("skills");
  });

  it("puts a lesson on the proposal when the grouper found one", () => {
    expect(
      proposalCapsule({ ...proposal, lesson: "exit status is lost in a pipe" }).body,
    ).toContain("LESSONS.md already names it");
  });

  it("keeps a long lesson inside the lint's bullet cap, so it never refuses the run", () => {
    // 2026-11-24: an 83-character lesson grew to a 147-character talking point and audit-file
    // refused the whole run, so a surge audit's 3 confirmed findings sat unfiled.
    const lesson =
      "A check read a proxy as the outcome: job success, one lumped kind, or a page load.";
    const item = { ...proposalCapsule({ ...proposal, lesson }), labels: ["feedback"] };
    expect(lintAll([item])).toEqual([]);
  });
});

// #8063. WHEN a summary is longer than the title budget, the title SHALL be its first sentence or
// clause, ending on a word boundary, with the full summary in the body. Tonight's three findings
// (audit wf_d9407c50-46e): the dry run cut each mid-clause and scoped all three `scripts`. Their
// leads are the dry run's verbatim; their tails are the titles a session then wrote by hand.
describe("titles read as a defect, not a slice of one (#8063)", () => {
  const tonight = [
    {
      file: "scripts/moneypenny/steer-graduation.mjs",
      summary:
        "The new veto only fires when the question or title contains a word from RULE_FOUR_WORDS (merge|deploy|spend|credential), so an irreversible ask worded without one still graduates under a reversible class.",
      title:
        "fix(moneypenny): the new veto only fires when the question or title contains a word from RULE_FOUR_WORDS",
    },
    {
      file: "scripts/moneypenny/steer-answers.mjs",
      summary:
        "The fix keeps an answered ask in the page state only while it is still on the selector, so if a partly failed answer run drops it, the next tick reports Eric's already-applied answers as not read.",
      title:
        "fix(moneypenny): the fix keeps an answered ask in the page state only while it is still on the selector",
    },
    {
      file: "scripts/newsletter/rework.mjs",
      summary:
        "The rework meter only counts a fix-forward when the fix PR's own title or body names the decision PR, so it misses a fix-forward that closes the audit's bug issue instead.",
      title:
        "fix(newsletter): the rework meter only counts a fix-forward when the fix PR's own title or body names…",
    },
  ];

  it("cuts each of tonight's at a clause or a whole word, scoped to its lane", () => {
    for (const t of tonight) {
      const bug = bugCapsule(finding({ file: t.file, summary: t.summary }), { fastTrack: false });
      expect(bug.title).toBe(t.title);
      expect(bug.title.length).toBeLessThanOrEqual(110);
      // the full summary, its tail included, still reaches the body
      expect(bug.body).toContain(t.summary.replace(/\.$/, ""));
      expect(lintAll([bug])).toEqual([]);
    }
  });

  it("keeps a first sentence that fits, and leaves a short summary whole", () => {
    expect(headline("The meter double-counts. It reads both sides of the ledger twice.", 60)).toBe(
      "The meter double-counts",
    );
    expect(headline("a short defect", 60)).toBe("a short defect");
  });

  it("never ends mid-word or on a dangling small word, even with no clause to cut at", () => {
    const h = headline(`${"word ".repeat(30)}the end`, 50);
    expect(h).toBe(`${"word ".repeat(9)}word…`);
    expect(headline(`${"alpha bravo ".repeat(4)}the ${"x".repeat(80)}`, 60)).toBe(
      `${"alpha bravo ".repeat(4).trimEnd()}…`,
    );
  });

  // #8571: the last clause break that fit could sit inside a quote, a bracket or a code span, or
  // just after another joining word, and the cut carried no `…`, so it read as a whole title.
  const filedMidClause = [
    "The all-clear \"Every line's witnesses agree: keep today's rule\" passes the detector's own named false-positive source, because an assignment's unjournaled share leg always \"covers\" a tolerance-sized equity move and so only the sign test can catch it",
    'fixFor reads "the row is fixed now" (or "its plan is built now") as "fixed since the member asked" without ever comparing against the filing\'s filedAt, so a filing matched to a problem that was already fixed when it was filed reads "Fixed — try it" from its first second',
    'The route reads an error-tagged hub row (a failed or timed-out broker read, which carries `positions: []`) as an account that holds nothing, so a failed positions read returns the "You don\'t hold anything yet" note instead of a failure',
    "The existing route spec never sets `campaignShelfAnswered`, so since this PR its `queued` and `joined` assertions are decided by whatever write-ups sit in the live `docs/research/discovery/`",
    "The relaxed stale-ackFor rule also applies when a page is opened (opened() calls acks(d, doneAt, false), page-client.js:546). Issue #6729's criterion covers only a landed ack",
  ];
  const count = (s: string, re: RegExp) => s.match(re)?.length ?? 0;
  const readsWhole = (h: string) =>
    h.endsWith("…") ||
    (count(h, /"/g) % 2 === 0 &&
      count(h, /`/g) % 2 === 0 &&
      count(h, /\(/g) === count(h, /\)/g) &&
      !/\s(?:so|since|because|but|which|while|unless|and|or|of|the)$/i.test(h));

  it("never cuts inside a quote, a bracket or a code span, or after a joining word (#8571)", () => {
    for (const s of filedMidClause) {
      const h = headline(s.replace(/^T/, "t"), 110 - "fix(x): ".length);
      expect({ h, whole: readsWhole(h) }).toEqual({ h, whole: true });
    }
    // a break outside any quote still cuts clean, with no `…`
    expect(
      headline('the "foo: bar" check passes every input it reads, so nothing ever fails', 60),
    ).toBe('the "foo: bar" check passes every input it reads');
  });

  it("keeps the `…` on a body lead that was cut on a word, never a period (#8571)", () => {
    const s = `${"the meter reads every word ".repeat(10)}and stops`;
    const bug = bugCapsule(finding({ summary: s }), { fastTrack: false });
    const lead = bug.body.split("\n")[0] ?? "";
    expect(lead.endsWith("….**")).toBe(false);
    expect(lead.endsWith("…**")).toBe(true);
  });

  it("still finds the issue an older, mid-clause title filed, so nothing is refiled", () => {
    const [t] = tonight;
    if (!t) throw new Error("tonight's strings are missing");
    const item = bugCapsule(finding({ file: t.file, summary: t.summary }), { fastTrack: false });
    const old = {
      number: 8059,
      title:
        "fix(scripts): the new veto only fires when the question or title contains a word from RULE_FOUR_WORDS (merge|…",
      body: `Found in PR #7284 at \`${t.file}:26\``,
      labels: ["bug"],
    };
    expect(findExisting(item, [old])?.number).toBe(8059);
  });
});

describe("duplicates are commented, not refiled", () => {
  const open = [
    {
      number: 7305,
      title: "fix(shell): a position thread's link opens the default account",
      labels: [{ name: "bug" }],
      body: "Found in PR #7284 app/src/shell/position-thread.tsx",
    },
  ];

  it("finds one by a similar title, or by the same PR and file with half the words shared", () => {
    const [same] = planFilings(result());
    expect(findExisting(same, open)?.number).toBe(7305);
    const reworded = {
      ...same,
      title: "fix(shell): a thread link lands on the default account, not the thread account",
    };
    expect(findExisting(reworded, open)?.number).toBe(7305);
    expect(findExisting({ ...reworded, pr: 1 }, open)).toBeUndefined();
  });

  it("files a second, different defect in the same PR and file", () => {
    const [other] = planFilings(
      result({ confirmed: [finding({ summary: "Rail threads vanish after a reload", line: 90 })] }),
    );
    expect(findExisting(other, open)).toBeUndefined();
  });

  it("does not read PR #12 as PR #123", () => {
    const [bug] = planFilings(result({ confirmed: [finding({ pr: 12 })] }));
    const reworded = { ...bug, title: "fix(shell): a thread link lands on the default account" };
    expect(findExisting(reworded, open)).toBeUndefined();
  });

  it("comments on the existing issue and files nothing", () => {
    const writes: string[] = [];
    const report = fileAll(planFilings(result()), {
      open,
      create: () => {
        writes.push("create");
        return { number: 1 };
      },
      comment: (n: number) => writes.push(`comment ${n}`),
    });
    expect(writes).toEqual(["comment 7305"]);
    expect(report[0]).toMatchObject({ did: "commented", n: 7305 });
  });

  it("treats two like findings in one run as one issue", () => {
    const made: string[] = [];
    const twice = result({ confirmed: [finding(), finding({ line: 40 })] });
    fileAll(planFilings(twice), {
      open: [],
      create: (i: { title: string }) => {
        made.push(i.title);
        return { number: 9000 + made.length };
      },
      comment: (n: number) => made.push(`comment ${n}`),
    });
    expect(made).toEqual([
      "fix(shell): a position thread's link opens the member's default account, not the thread's",
    ]);
    // the second report is on record in the one issue, so its line is not lost
    expect(planFilings(twice)[0].body).toContain(
      "Report 2 of this defect, at `app/src/shell/position-thread.tsx:40` in PR #7284",
    );
  });
});

// 2026-12-25. WHEN an audit confirms several defects in one file, they SHALL be one issue and so one
// build, each keeping its own criterion, evidence and PR; and a defect in a file with an open,
// untaken audit issue SHALL join it. Measured 2026-12-06..20: 90 audit bugs cost $202 of build
// sessions, 48 of them in one file, and seven of its PRs still sit open on conflicts.
describe("one issue per file", () => {
  const FILE = "app/src/live/moneypenny-script.ts";
  // real openings from that fortnight: different defects in one file
  const summaries = [
    "The label branch returns ASKS_AFTER_IT's verdict and never reads further",
    "The verb-first branch accepts only I or we and omits made",
    "A leading contraction counts as a word before the filing noun",
    "The after-label pattern has no end anchor, so a later clause matches",
    "The wish alternative keeps is a, an and about",
    "The status-word list misses the nearest wordings of a status question",
    "A curly apostrophe is not read as a straight one",
    "The describing word before a filing opens a second filing",
  ];
  const heading = (i: number) => (summaries[i] ?? "").replace(/^[A-Z]/, (c) => c.toLowerCase());
  const inFile = (i: number, over: Finding = {}) =>
    finding({
      pr: 9200 + i,
      file: FILE,
      line: 200 + i,
      severity: "medium",
      summary: summaries[i],
      failure_scenario: `scenario ${i}: ${"the member types a question and it is filed ".repeat(3)}`,
      trace: `trace ${i}: isStatusCheck returns the wrong verdict at line ${200 + i}`,
      repro: `repro ${i}: expected true, received false`,
      ...over,
    });
  const several = (n: number) => Array.from({ length: n }, (_, i) => inFile(i));
  const plan = (confirmed: Finding[]) => planFilings(result({ confirmed }));

  type Write = { did: string; n?: number; title?: string; body?: string; labels?: string[] };
  type Open = { number: number; title: string; body: string; labels: string[] };
  const recorder = (open: Open[], over: Finding = {}) => {
    const writes: Write[] = [];
    let next = 9500;
    const io = {
      open,
      busy: new Set<number>(),
      create: (i: Write) => {
        next += 1;
        writes.push({ did: "create", n: next, title: i.title, body: i.body });
        return { number: next };
      },
      comment: (n: number, body: string) => writes.push({ did: "comment", n, body }),
      revise: (host: Open, to: Write & { urgent: boolean }) => {
        const labels = to.urgent ? ["fast-track"] : [];
        writes.push({ did: "revise", n: host.number, title: to.title, body: to.body, labels });
        return true;
      },
      ...over,
    };
    return { writes, io };
  };
  const asOpen = (item: { title: string; body: string; labels: string[] }, over = {}): Open => ({
    number: 9300,
    title: item.title,
    body: item.body,
    labels: item.labels,
    ...over,
  });

  it("files several defects of one file as one issue, and another file as its own", () => {
    const items = plan([...several(4), finding()]);
    expect(items).toHaveLength(2);
    const [shared] = items;
    expect(shared.title).toBe(
      "fix(live): 4 defects in moneypenny-script.ts: the label branch returns ASKS_AFTER_IT's verdict and never…",
    );
    expect(shared.body).toContain(`| **Surface** | \`${FILE}\` |`);
    expect(shared.body).toContain("| **Size** | M · 1 PR |");
    expect(lintAll(items)).toEqual([]);
  });

  it("keeps each defect's own criterion, evidence, line and PR (#7269)", () => {
    const [{ body }] = plan(several(3));
    for (const i of [0, 1, 2]) {
      expect(body).toContain(`### Defect ${i + 1}: ${heading(i)}`);
      expect(body).toContain(`shall give the correct result, not this: ${summaries[i]}`);
      for (const own of [`scenario ${i}:`, `trace ${i}:`, `repro ${i}:`])
        expect(body).toContain(own);
      expect(body).toMatch(new RegExp(`^#### Found in PR #${9200 + i}$`, "m"));
      expect(body).toContain(`${FILE}:${200 + i}`);
    }
    expect(body).toContain("| **Size** | S · 1 PR |");
    expect(body.match(/<\/details>/g)).toHaveLength(1);
  });

  it("puts the worst defect first, and stops at MAX_DEFECTS to an issue", () => {
    const items = plan(several(8).map((f, i) => (i === 7 ? { ...f, severity: "high" } : f)));
    expect(items.map((i: { findings: unknown[] }) => i.findings.length)).toEqual([MAX_DEFECTS, 2]);
    expect(items[0].body).toContain(`### Defect 1: ${heading(7)}`);
    expect(lintAll(items)).toEqual([]);
  });

  it("spends one fast-track of the ration on a file, however many defects it holds", () => {
    const others = Array.from({ length: MAX_FAST_TRACK - 1 }, (_, i) =>
      finding({ file: `src/trading/f${i}.ts`, summary: `defect number ${i} of its own` }),
    );
    const items = plan([...several(5), ...others]);
    expect(items).toHaveLength(MAX_FAST_TRACK);
    expect(items.every((i: { labels: string[] }) => i.labels.includes("fast-track"))).toBe(true);
  });

  it("stays inside the lint limits with a full issue of long findings on a long path", () => {
    const long = (w: string, i: number) => `${w}${i} `.repeat(400);
    const file = `app/src/shell/${"deeply-nested-folder/".repeat(4)}component.tsx`;
    const words = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot"];
    const items = plan(
      words.map((w, i) =>
        inFile(i, { file, summary: long(w, i), failure_scenario: long(`s${w}`, i) }),
      ),
    );
    expect(items).toHaveLength(1);
    expect(lintAll(items)).toEqual([]);
    expect(items[0].title.length).toBeLessThanOrEqual(120);
    expect(items[0].body.length).toBeLessThan(60_000); // GitHub refuses a body past 65,536
  });

  it("points at evidence two defects share, which the lint would refuse said twice", () => {
    const same = `the one trace both reviewers ran: ${"isStatusCheck > OWN_FILING ".repeat(5)}`;
    const items = plan([inFile(0, { trace: same }), inFile(1, { trace: same })]);
    expect(lintAll(items)).toEqual([]);
    expect(items[0].body).toContain("Same as already shown above in this issue.");
  });

  // Replayed on the 90 findings of 2026-12-06..20, 3 of 11 runs were refused on this repeated line.
  it("files two defects at one line, whose place, severity and lens read alike", () => {
    const items = plan([inFile(0, { line: 264 }), inFile(1, { line: 264 })]);
    expect(items).toHaveLength(1);
    expect(lintAll(items)).toEqual([]);
    expect(items[0].body.match(/`app\/src\/live\/moneypenny-script\.ts:264`/g)).toHaveLength(2);
  });

  it("splits a file's issue into one per defect when the shared one would not lint", () => {
    // Six long lines and a very long path push the shared issue's top past the fold; one alone fits.
    const file = `src/${"a".repeat(200)}.ts`;
    const words = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot"];
    const items = plan(words.map((w, i) => inFile(i, { file, summary: `${w} `.repeat(60) })));
    expect(items.map((i: { findings: unknown[] }) => i.findings.length)).toEqual([
      1, 1, 1, 1, 1, 1,
    ]);
    expect(items.map((i: { labels: string[] }) => i.labels.includes("fast-track"))).toEqual([
      true,
      ...Array(5).fill(false),
    ]);
    expect(lintAll(items)).toEqual([]);
  });

  it("keeps every word of a report folded into another", () => {
    const last = inFile(0, {
      summary: "The weekly summary drops the last row when the list is empty",
    });
    const first = inFile(1, {
      pr: 9200,
      line: 900,
      summary: "The weekly summary drops the first row when the list is full",
    });
    for (const more of [[], [inFile(2)]]) {
      const items = plan([last, first, ...more]);
      expect(items).toHaveLength(1);
      for (const own of [String(first.summary), "scenario 1:", "trace 1:", "repro 1:", ":900"])
        expect(items[0].body).toContain(own);
      expect(items[0].body).toContain("If this is a different defect, fix it too");
      expect(lintAll(items)).toEqual([]);
    }
  });

  it("writes a joined issue's body and its new fast-track in one request", () => {
    const [first] = plan([inFile(0, { file: "scripts/x.mjs" })]);
    const host = asOpen(first);
    const calls: unknown[][] = [];
    const io = {
      read: () => ({ ...host, labels: [...host.labels.map((name) => ({ name })), { name: "P1" }] }),
      write: (...call: unknown[]) => calls.push(call),
    };
    const next = { title: "t", body: "b", urgent: true };
    expect(reviseIssue(host, next, io)).toBe(true);
    const labels = ["bug", "feedback", "P1", "fast-track"];
    expect(calls).toEqual([["PATCH", "issues/9300", { title: "t", body: "b", labels }]]);
    expect(reviseIssue(host, { ...next, urgent: false }, io)).toBe(true);
    expect(calls[1]).toEqual(["PATCH", "issues/9300", { title: "t", body: "b" }]);
    expect(reviseIssue({ ...host, body: "moved" }, next, io)).toBe(false);
  });

  it("adds a defect to the file's open issue, and says so there", () => {
    const [first] = plan([inFile(0)]);
    const { writes, io } = recorder([asOpen(first)]);
    const report = fileAll(plan([inFile(1), inFile(2)]), io);
    expect(writes.map((w) => `${w.did} ${w.n}`)).toEqual(["revise 9300", "comment 9300"]);
    expect(report).toEqual([expect.objectContaining({ did: "added", n: 9300 })]);
    const [{ title, body = "" }] = writes as [Write];
    expect(title).toContain("3 defects in moneypenny-script.ts: the label branch returns");
    expect(body.match(/^#{1,6} Found in PR #\d+$/gm)).toHaveLength(3);
    expect(body).toContain("### Defect 3: a leading contraction");
    expect(body.trimEnd().endsWith("</details>")).toBe(true);
    expect(writes[1]?.body).toContain("2 more defects");
    expect(lintAll([{ title, body, labels: first.labels }])).toEqual([]);
  });

  it("keeps what others wrote into the body, and rewrites the rule older issues carry", () => {
    const [first] = plan([inFile(0)]);
    const old = first.body
      .replace(`\`${FILE}\` |`, `\`${FILE}:200\` |`)
      .replace(
        /- One PR fixes every defect[\s\S]*?has its own issue\./,
        "- Not in scope: other findings from the same audit; each has its own issue.",
      );
    expect(old).toContain("other findings from the same audit");
    const body = `${old}\n\nA person's note below the brief.\n`;
    const { writes, io } = recorder([asOpen(first, { body })]);
    fileAll(plan([inFile(1)]), io);
    expect(writes[0]?.did).toBe("revise");
    expect(writes[0]?.body).toContain("A person's note below the brief.");
    expect(writes[0]?.body).toContain("One PR fixes every defect in this issue");
    expect(writes[0]?.body).not.toContain("other findings from the same audit");
    expect(writes[0]?.body).toContain(`| **Surface** | \`${FILE}\` |`);
  });

  it("leaves an issue that is being built, parked, full or on another file alone", () => {
    const [first] = plan([inFile(0)]);
    const [full] = plan(several(MAX_DEFECTS));
    const [elsewhere] = plan([inFile(0, { file: "app/src/live/moneypenny.ts" })]);
    const tries: [string, Open, Finding][] = [
      ["building", asOpen(first, { labels: [...first.labels, "in-progress"] }), {}],
      ["held by a session", asOpen(first, { labels: [...first.labels, "session-held"] }), {}],
      ["waiting on Eric", asOpen(first, { labels: [...first.labels, "needs-eric"] }), {}],
      ["named by an open PR", asOpen(first), { busy: new Set([9300]) }],
      ["changed since it was listed", asOpen(first), { revise: () => false }],
      ["full", asOpen(full), {}],
      ["another file", asOpen(elsewhere), {}],
      ["not the audit's", asOpen(first, { body: `A person's bug in \`${FILE}\`` }), {}],
    ];
    for (const [why, open, over] of tries) {
      const { writes, io } = recorder([open], over);
      fileAll(plan([inFile(6)]), io);
      expect({ why, did: writes.map((w) => w.did) }).toEqual({ why, did: ["create"] });
    }
  });

  it("asks for fast-track on the issue it joins when the new defect earned it", () => {
    const [first] = planFilings(result({ confirmed: [inFile(0)] }), { maxFastTrack: 0 });
    expect(first.labels).not.toContain("fast-track");
    const { writes, io } = recorder([asOpen(first)]);
    fileAll(plan([inFile(1)]), io);
    expect(writes[0]?.labels).toEqual(["fast-track"]);
    expect(writes[0]?.body).toContain("| Backlog · bug, fast-track |");
    expect(writes[0]?.body).not.toContain("Not fast-tracked");
  });

  it("comments on a defect a shared issue already holds, and files only the rest", () => {
    const [shared] = plan(several(3));
    const busy = new Set([9300]);
    const { writes, io } = recorder([asOpen(shared)], { busy });
    fileAll(plan([inFile(1, { pr: 9400 }), inFile(5)]), io);
    expect(writes.map((w) => w.did)).toEqual(["comment", "create"]);
    expect(writes[0]).toMatchObject({ n: 9300 });
    expect(writes[1]?.title).toContain("status-word list");
    expect(writes[1]?.title).not.toContain("defects in");
  });

  it("previews the join on a dry run and writes nothing", () => {
    const [first] = plan([inFile(0)]);
    const { writes, io } = recorder([asOpen(first)]);
    const out = main(["r.json", "--dry-run"], {
      read: () => JSON.stringify(result({ confirmed: [inFile(1)] })),
      io,
      record: () => "",
    });
    expect(out).toContain("would add to #9300");
    expect(writes).toEqual([]);
  });
});

describe("the receipt and the marker", () => {
  it("moves the marker only when no PR came back unreviewed", () => {
    expect(receiptFor(result(), "abc1234")).toMatchObject({
      prs: "7284",
      confirmed: 1,
      through: "abc1234",
    });
    const held = receiptFor(
      result({ unreviewed: [{ pr: 7283, why: "no reviewer came back" }] }),
      "abc1234",
    );
    expect(held.through).toBeUndefined();
    expect(held.note).toContain("marker NOT moved");
  });

  it("records no through for a hand-picked batch, and nothing when no PR was reviewed", () => {
    expect(receiptFor(result(), undefined).through).toBeUndefined();
    expect(receiptFor(result({ reviewed: [] }), "abc1234").skip).toBeTruthy();
  });
});

describe("the CLI", () => {
  const io = (log: string[]) => ({
    open: [],
    create: (i: { title: string }) => {
      log.push(`create ${i.title}`);
      return { number: 8000 };
    },
    comment: () => undefined,
  });
  const run = (
    args: string[],
    res: unknown,
    log: string[],
    record = (r: unknown) => `recorded ${JSON.stringify(r)}`,
  ) => main(args, { read: () => JSON.stringify(res), io: io(log), record });

  it("files, then records the receipt with the marker", () => {
    const log: string[] = [];
    const out = run(["r.json", "--through", "abc1234"], result(), log);
    expect(log).toHaveLength(1);
    expect(out).toContain("filed #8000 [bug,feedback,fast-track]");
    expect(out).toContain('"through":"abc1234"');
  });

  it("leaves the marker where it was when filing throws", () => {
    let recorded = false;
    const boom = {
      ...io([]),
      create: () => {
        throw new Error("403");
      },
    };
    expect(() =>
      main(["r.json", "--through", "abc1234"], {
        read: () => JSON.stringify(result()),
        io: boom,
        record: () => {
          recorded = true;
          return "";
        },
      }),
    ).toThrow("403");
    expect(recorded).toBe(false);
  });

  it("writes nothing on --dry-run, and previews a duplicate as a comment", () => {
    const log: string[] = [];
    const seen = {
      ...io(log),
      open: [
        {
          number: 7305,
          title: "fix(shell): a position thread's link opens the default account",
          labels: [],
          body: "",
        },
      ],
    };
    const out = main(["r.json", "--dry-run", "--through", "abc1234"], {
      read: () => JSON.stringify(result()),
      io: seen,
      record: () => {
        throw new Error("recorded on a dry run");
      },
    });
    expect(log).toEqual([]);
    expect(out).toContain("would comment on #7305");
    expect(out).toContain("would record");
  });

  it("names what already landed when a write fails midway", () => {
    let made = 0;
    const flaky = {
      ...io([]),
      create: () => {
        made += 1;
        if (made === 2) throw new Error("403");
        return { number: 8000 + made };
      },
    };
    const two = result({
      confirmed: [finding(), finding({ pr: 7283, file: "src/a.ts", summary: "other defect here" })],
    });
    expect(() =>
      main(["r.json"], { read: () => JSON.stringify(two), io: flaky, record: () => "" }),
    ).toThrow("already landed before it failed: #8001");
  });

  it("refuses the whole run before a write on a result of the wrong shape", () => {
    const log: string[] = [];
    expect(() => run(["r.json"], { survivors: [] }, log)).toThrow("not a post-merge-audit result");
    expect(() => run(["r.json"], result({ confirmed: [{ pr: 1 }] }), log)).toThrow("lack pr, file");
    expect(log).toEqual([]);
  });

  it("says so when nothing was confirmed, and still records the receipt", () => {
    const out = run(["r.json"], result({ confirmed: [] }), []);
    expect(out).toContain("nothing confirmed");
    expect(out).toContain("recorded");
  });

  it("refuses a through that is not a commit sha", () => {
    expect(() => run(["r.json", "--through", "tomorrow"], result(), [])).toThrow("commit sha");
  });
});

describe("the audit workflow's file: true path", () => {
  const reply =
    (found: Finding[], filing: unknown = { ran: true, exit: 0, output: "filed #8000" }): Reply =>
    (_prompt, { label }) => {
      if (label === "work-mode")
        return { found: true, dispatch: true, position: "normal", grindWidth: 200 };
      if (label === "dead agents") return { left: [] };
      if (label === "prevention") return { causes: [] };
      if (label === "file") return filing;
      if (label?.startsWith("triage")) return { merged: true, files: ["x.ts"], protected: false };
      if (label?.startsWith("review")) return { merged: true, findings: found };
      return { refuted: false, evidence: "e" };
    };
  const high = [
    { severity: "high", file: "src/trading/x.ts", summary: "s", failure_scenario: "f" },
  ];
  const fileCall = (calls: { prompt: string; opts: { label?: string } }[]) =>
    calls.find((c) => c.opts.label === "file");

  it("files nothing by default", async () => {
    const { calls, result } = await runWorkflow("post-merge-audit", { prs: [6501] }, reply(high));
    expect(fileCall(calls)).toBeUndefined();
    expect(result).not.toHaveProperty("filing");
  });

  it("hands the confirmed findings to the script, through the sha, on a worker", async () => {
    const args = { prs: [6501], file: true, through: "abc1234" };
    const { calls, result, logs } = await runWorkflow("post-merge-audit", args, reply(high));
    const call = fileCall(calls);
    expect(call?.opts).toMatchObject({ agentType: "worker", phase: "File" });
    expect(call?.prompt).toContain("node scripts/audit-file.mjs");
    expect(call?.prompt).toContain("--through abc1234");
    expect(call?.prompt).toContain('"src/trading/x.ts"');
    expect(result).toMatchObject({ reviewed: [6501], filing: { exit: 0 } });
    expect(logs.join("\n")).not.toContain("record it:"); // the script records the receipt
  });

  it("says the marker did not move when the filing agent never came back", async () => {
    const { result, logs } = await runWorkflow(
      "post-merge-audit",
      { prs: [6501], file: true, through: "abc1234" },
      reply(high, null),
    );
    expect(result).toMatchObject({ filing: { exit: 1 } });
    expect(logs.join("\n")).toContain("FILING FAILED");
  });

  it("offers --through on the manual receipt line only when every PR was read", async () => {
    const read = await runWorkflow(
      "post-merge-audit",
      { prs: [6501], through: "abc1234" },
      reply([]),
    );
    expect(read.logs.join("\n")).toContain("--prs 6501 --confirmed 0 --through abc1234");
    const gone: Reply = (p, o) =>
      o.label?.startsWith("triage")
        ? { merged: false, files: [], protected: false }
        : reply([])(p, o);
    const held = await runWorkflow("post-merge-audit", { prs: [6501], through: "abc1234" }, gone);
    expect(held.logs.join("\n")).toContain("marker not moved");
    expect(held.logs.join("\n")).not.toContain("--confirmed 0 --through");
  });

  it("refuses a through that is not a commit sha before any agent runs", async () => {
    const { error, calls } = await runWorkflow(
      "post-merge-audit",
      { prs: [6501], through: "soon" },
      reply([]),
    );
    expect(error?.message).toContain("commit sha");
    expect(calls).toHaveLength(0);
  });
});
