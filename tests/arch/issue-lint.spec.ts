import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// The capsule contract gate (docs/ISSUES.md). Scoped the same way `ship.sh checkbody` is scoped:
// EXISTENCE and HONESTY are gated (is there a fold, is a paragraph pasted twice, does a mermaid
// type render), taste never is. The 2026-08-21 corpus is the reason it exists — 1/71 issues carried
// a fold while the templated-and-gated PR surface ran at 100%.
const lint = (body: string, title = ""): { code: number; problems: string[]; notes: string[] } => {
  const args = [
    "scripts/issue-lint.mjs",
    "--stdin",
    "--json",
    ...(title ? ["--title", title] : []),
  ];
  try {
    const out = execFileSync("node", args, { input: body, encoding: "utf8" });
    return { code: 0, ...JSON.parse(out) };
  } catch (error) {
    const e = error as { status?: number; stdout?: Buffer };
    return {
      code: e.status ?? -1,
      ...JSON.parse(e.stdout?.toString() || '{"problems":[],"notes":[]}'),
    };
  }
};

const wall = (n: number) => `Some context sentence about the work. `.repeat(n);

describe("issue lint — the capsule contract", () => {
  it("passes the house skeleton docs/ISSUES.md tells authors to copy", () => {
    // Doc and gate cannot drift: the published skeleton is linted as a spec case.
    const doc = readFileSync("docs/ISSUES.md", "utf8");
    const skeleton = /```markdown\n([\s\S]*?)```/.exec(doc)?.[1];
    expect(skeleton).toBeTruthy();
    const { code, problems } = lint(skeleton as string, "shape every filed issue as a capsule");
    expect(problems).toEqual([]);
    expect(code).toBe(0);
  });

  it("fails the wall — a long body with no fold, the defect the corpus is made of", () => {
    const { code, problems } = lint(wall(60));
    expect(code).toBe(1);
    expect(problems.join(" ")).toContain("no fold");
  });

  it("fails a long body that folds too late — the fold has to come before the scroll", () => {
    const { code, problems } = lint(`${wall(60)}\n\n<details><summary>brief</summary>x</details>`);
    expect(code).toBe(1);
    expect(problems.join(" ")).toContain("above the fold");
  });

  it("fails a talking point that runs past one short line", () => {
    const { code, problems } = lint(`**The ask.**\n\n- ${"a".repeat(130)}\n`);
    expect(code).toBe(1);
    expect(problems.join(" ")).toContain("talking point over 120 chars");
  });

  it("catches the paste accident that shipped #455's whole note twice", () => {
    const block =
      "I would like the feedback categories seeded by research so they match what members actually intend to say.";
    const { code, problems } = lint(`**The ask.**\n\n${block}\n\n${block}\n`);
    expect(code).toBe(1);
    expect(problems.join(" ")).toContain("appears twice");
  });

  it("accepts a beta mermaid type GitHub renders — the parser is the gate now, not an allowlist", () => {
    const { code, problems } = lint(
      '**The ask.**\n\n```mermaid\nxychart-beta\n  title "budget"\n  x-axis [w1, w2]\n  y-axis "items" 0 --> 40\n  bar [38, 22]\n```\n',
    );
    expect(problems).toEqual([]);
    expect(code).toBe(0);
  });

  it("rejects a mermaid block that will not parse — a syntax error renders as the issue's opening frame", () => {
    const { code, problems } = lint(
      "**The ask.**\n\n```mermaid\nflowchart LR\n  A[foo(bar)] --> B\n```\n",
    );
    expect(code).toBe(1);
    expect(problems.join(" ")).toContain("will not parse");
  });

  it("rejects a raw URL pinned to a branch — those 404 the day the branch deletes", () => {
    const url =
      "https://raw.githubusercontent.com/ejclark/skynet-capital/some-branch/docs/shots/a.jpg";
    const { code, problems } = lint(`**The ask.**\n\n![shot](${url})\n`);
    expect(code).toBe(1);
    expect(problems.join(" ")).toContain("SHA-pinned");
  });

  it("rejects an empty-calorie title but keeps machine slug titles legal", () => {
    expect(lint("**The ask.**\n", "Fix bug").problems.join(" ")).toContain("says nothing");
    expect(lint("**The ask.**\n", "[event-research] opex-2026-12-18").problems).toEqual([]);
  });

  it("keeps taste advisory — a pictureless short issue notes, never fails", () => {
    const { code, problems, notes } = lint("**Add a star toggle to the playbook rows.**\n");
    expect(code).toBe(0);
    expect(problems).toEqual([]);
    expect(notes.join(" ")).toContain("no picture");
  });
});

const audit = (fixture: string, ...flags: string[]): string =>
  execFileSync(
    "node",
    [
      "scripts/issue-lint.mjs",
      "--audit",
      "--repo",
      "o/r",
      "--fixture",
      `tests/fixtures/issues/${fixture}`,
      ...flags,
    ],
    { encoding: "utf8" },
  );

describe("issue lint — the audit report", () => {
  // The audit is the instrument used to triage the issue corpus. An instrument that counts 14
  // failures and names 8 with no remainder line reads as "that was all of them" — the silent
  // truncation CLAUDE.md rules out ("No silent caps: log() what was dropped"). Same for showing
  // problems[0] and never saying an issue carried twenty more.
  const named = (out: string) => out.match(/^ {4}#\d+ —/gm) ?? [];

  it("names every failing issue it counted, or says how many it did not", () => {
    const out = audit("twelve-walls.json");
    expect(out).toContain("12/12 human-facing issues fail");
    expect(named(out)).toHaveLength(8);
    expect(out).toContain(
      "… and 4 more failing issues not listed — re-run with --all to name them.",
    );
  });

  it("drops the remainder line when the list is already complete", () => {
    const out = audit("mixed.json");
    expect(out).toContain("1/2 human-facing issues fail");
    expect(named(out)).toHaveLength(1);
    expect(out).not.toContain("not listed");
  });

  it("lifts the cap so --all names the whole corpus", () => {
    const out = audit("twelve-walls.json", "--all");
    expect(named(out)).toHaveLength(12);
    expect(out).not.toContain("not listed");
  });

  it("says how many problems an issue carries beyond the one it shows", () => {
    // #466 carried 22 problems and reported one. The count is what makes the row honest.
    const out = audit("multi-problem.json");
    expect(out).toMatch(/#7 — .+ \(\+\d+ more on this issue\)/);
  });

  it("exempts the machine lane from the human-facing denominator", () => {
    const out = audit("machine-lane.json");
    expect(out).toContain("2 issues on o/r (1 human-facing)");
    expect(out).toContain("0/1 human-facing issues fail");
  });
});

// #500's one open question, resolved ADVISORY. An unregistered label is usually a real defect
// (#461 and #462 carried `idea` where they meant `handoff`, so two waiting handoffs appeared in no
// queue, no scan and no digest) — but members apply arbitrary labels through the GitHub UI, and
// failing a lint over one would tax exactly the reporter this linter must never tax.
describe("issue lint — the label advisory", () => {
  const capsule = [
    "**One-line ask.**",
    "",
    "| | |",
    "|---|---|",
    "| **Type** | bug |",
    "",
    "- A talking point.",
    "",
    "Picture: waived — a registry change has nothing to draw.",
  ].join("\n");

  const withLabels = (labels: string) => {
    const args = ["scripts/issue-lint.mjs", "--stdin", "--json", "--labels", labels];
    try {
      const out = execFileSync("node", args, { input: capsule, encoding: "utf8" });
      return { code: 0, ...JSON.parse(out) } as {
        code: number;
        problems: string[];
        notes: string[];
      };
    } catch (error) {
      const e = error as { status?: number; stdout?: Buffer };
      return {
        code: e.status ?? -1,
        ...JSON.parse(e.stdout?.toString() || '{"problems":[],"notes":[]}'),
      } as { code: number; problems: string[]; notes: string[] };
    }
  };

  it("notes an unregistered label without failing the gate", () => {
    const { code, problems, notes } = withLabels("bug,not-a-real-label");

    expect(notes.join("\n")).toContain("not-a-real-label");
    // The whole point of the resolution: it points, it never gates.
    expect(problems).toEqual([]);
    expect(code).toBe(0);
  });

  it("stays silent on labels the registry knows", () => {
    const { problems, notes } = withLabels("bug,feedback,idea,handoff,plan,ci-failure");
    expect(notes.join("\n")).not.toContain("unregistered label");
    expect(problems).toEqual([]);
  });

  it("does not check labels that were never supplied — absent is not clean", () => {
    // A body linted before filing carries no labels yet; that must read as "not checked", never
    // as "checked and passed".
    const { notes } = lint(capsule);
    expect(notes.join("\n")).not.toContain("unregistered label");
  });
});

// The decision-callout gate (docs/ISSUES.md rule 6 — Eric, 2026-08-30: a `needs-eric` decision was
// landing 3/4 of the way down an accordion instead of above the fold, next to the context).
describe("issue lint — the 'Needs from you' decision callout", () => {
  const lintWithLabels = (
    body: string,
    labels: string,
  ): { code: number; problems: string[]; notes: string[] } => {
    const args = ["scripts/issue-lint.mjs", "--stdin", "--json", "--labels", labels];
    try {
      const out = execFileSync("node", args, { input: body, encoding: "utf8" });
      return { code: 0, ...JSON.parse(out) };
    } catch (error) {
      const e = error as { status?: number; stdout?: Buffer };
      return {
        code: e.status ?? -1,
        ...JSON.parse(e.stdout?.toString() || '{"problems":[],"notes":[]}'),
      };
    }
  };

  const withoutCallout = [
    "**Decide the account-linking retry limit.**",
    "",
    "- A talking point.",
    "",
    "Picture: waived — a decision, nothing to draw.",
  ].join("\n");

  const withCallout = [
    "**Decide the account-linking retry limit.**",
    "",
    "- A talking point.",
    "",
    "> [!IMPORTANT]",
    "> **Needs from you**",
    "> 1. 3 retries or 5 — 5 costs one extra support ping per week, 3 costs one extra failed link.",
    "",
    "Picture: waived — a decision, nothing to draw.",
  ].join("\n");

  it("fails a needs-eric issue with no callout above the fold", () => {
    const { code, problems } = lintWithLabels(withoutCallout, "needs-eric");
    expect(code).toBe(1);
    expect(problems.join("\n")).toContain("Needs from you");
  });

  it("passes a needs-eric issue that carries the callout", () => {
    const { code, problems } = lintWithLabels(withCallout, "needs-eric");
    expect(problems).toEqual([]);
    expect(code).toBe(0);
  });

  it("does not require the callout on issues without the needs-eric label", () => {
    const { code, problems } = lintWithLabels(withoutCallout, "bug,feedback");
    expect(problems).toEqual([]);
    expect(code).toBe(0);
  });

  it("notes a callout present without the needs-eric label — a routing miss, not a defect", () => {
    const { problems, notes } = lintWithLabels(withCallout, "bug,feedback");
    expect(problems).toEqual([]);
    expect(notes.join("\n")).toContain("needs-eric");
  });

  it("notes a plan-labelled body that never points at its state block", () => {
    const { problems, notes } = lintWithLabels(withoutCallout, "enhancement,plan");
    expect(problems).toEqual([]);
    expect(notes.join("\n")).toContain("state block");
  });

  it("is silent on the state block when the body points at it, or the label is absent", () => {
    const pointed = `${withoutCallout}\n\nState block: the first comment, edited in place.\n`;
    expect(lintWithLabels(pointed, "enhancement,plan").notes.join("\n")).not.toContain(
      "state block",
    );
    expect(lintWithLabels(withoutCallout, "bug,feedback").notes.join("\n")).not.toContain(
      "state block",
    );
  });

  it("fails a decision item that runs past one short line", () => {
    const wordy = [
      "**Decide the account-linking retry limit.**",
      "",
      "- A talking point.",
      "",
      "> [!IMPORTANT]",
      "> **Needs from you**",
      "> 1. Whether we should retry account-linking three times or five times before giving up entirely, and why that matters for support load.",
      "",
      "Picture: waived — a decision, nothing to draw.",
    ].join("\n");
    const { code, problems } = lintWithLabels(wordy, "needs-eric");
    expect(code).toBe(1);
    expect(problems.join("\n")).toContain('"Needs from you" item over');
  });

  // #8183 wrote its options as bold words with "(predicted, medium)" beside one. A keyword check saw
  // "predicted" and passed it, while the card's parser read no options and no prediction, so the
  // Decisions page asked a three-way choice as "reply yes or no" for 13 days. The note now reads the
  // callout with that same parser.
  const ask = (...options: string[]) =>
    [
      "**Pick the face for diagram pictures.**",
      "",
      "- A talking point.",
      "",
      "> [!IMPORTANT]",
      "> **Needs from you**",
      "> 1. Which reads better on your phone?",
      ...options.map((o) => `>    - ${o}`),
      ">    - On silence: nothing proceeds",
      "",
      "Picture: waived — a decision, nothing to draw.",
    ].join("\n");

  it("notes options the card cannot read, even when the word 'predicted' is there", () => {
    const bold = ask(
      "**sans** (predicted, medium): the lane builds in sans.",
      "**serif**: the same lane in serif.",
      "**block**: the lane stops.",
    );
    const { code, notes } = lintWithLabels(bold, "needs-eric");
    expect(code).toBe(0);
    const note = notes.find((n) => n.includes("Needs from you"));
    expect(note).toContain("no options and no prediction the card can read");
    expect(note).toContain("- A (predicted, medium)");
  });

  it("names a callout with no cost of waiting, and one whose cost has no date (#9714)", () => {
    const none = lintWithLabels(ask("A (predicted, medium): sans", "B: serif"), "needs-eric");
    expect(none.notes.join("\n")).toContain("`Cost of waiting:` line");
    const undated = ask(
      "Cost of waiting: diagrams keep the old face",
      "A (predicted, medium): sans",
    );
    expect(lintWithLabels(undated, "needs-eric").notes.join("\n")).toContain(
      "date on its `Cost of waiting:` line",
    );
  });

  it("is silent on a lettered callout the card reads whole", () => {
    const lettered = ask(
      "Cost of waiting: diagrams keep the old face, since 12-01",
      "A (predicted, medium): sans",
      "B: serif",
      "C: block",
    );
    const { notes } = lintWithLabels(lettered, "needs-eric");
    expect(notes.join("\n")).not.toContain("the card can read");
  });
});

// The state block's top half is Eric's (docs/ISSUES.md → The state block; Eric, 2026-09-26: "the
// latest plans seem to have a TON of implementation details that drowns out a lot of the updates").
// The block cannot fold, so the split is positional and the lint only points at it — a note, never
// a problem.
describe("issue lint — the state block's top half", () => {
  const block = (top: string[]) =>
    [
      "## State block — read this first, then pick up",
      "",
      "```mermaid",
      "stateDiagram-v2",
      '  state "Done: 1 capture the note" as Done',
      '  state "2 · show the note on the trade form" as S2',
      "  [*] --> Done",
      "  Done --> S2: next pickup",
      "  S2 --> [*]: closes #3800",
      "```",
      "",
      ...top,
      "",
      "**Rules for this block:** edit in place; one dated line in the Log per report-in; no new status comments.",
      "",
      "**Log**",
      "- 2026-09-26 · slice 1 landed in #3801",
      "",
      "### For the builder",
      "",
      "Inputs: `src/server/notes.ts`, `app/src/trade/Form.tsx`, `scripts/issue-lint.mjs`.",
      "Done when: WHEN a member opens the trade form, the form SHALL show the saved note.",
      "Falsifier: 2026-10-03, a member reports the note missing on a reopened form.",
    ].join("\n");

  const plain = block([
    "**What changed:** slice 1 landed; members can now save a note on a position.",
    "**Next pickup: slice 2, show the saved note on the trade form. One PR.**",
  ]);

  it("is silent on a plain top half, however much detail sits under For the builder", () => {
    const { problems, notes } = lint(plain);
    expect(problems).toEqual([]);
    expect(notes.join("\n")).not.toContain("top half");
  });

  it("notes a top half that runs past three lines", () => {
    const long = block([
      "**What changed:** slice 1 landed; members can now save a note on a position.",
      "**Next pickup: slice 2, show the saved note on the trade form. One PR.**",
      "It reads the note through the same loader the position card uses.",
      "Done when: WHEN a member opens the trade form, the form SHALL show the saved note.",
    ]);
    const { problems, notes } = lint(long);
    expect(problems).toEqual([]);
    expect(notes.join("\n")).toContain("top half (between the diagram and the Log) runs 4 lines");
  });

  it("notes a top half that carries builder detail in code spans", () => {
    const detailed = block([
      "**What changed:** slice 1 landed in `src/server/notes.ts`.",
      "**Next pickup: slice 2.** Wire `loadNote()` into `app/src/trade/Form.tsx`. One PR.",
    ]);
    const { problems, notes } = lint(detailed);
    expect(problems).toEqual([]);
    expect(notes.join("\n")).toContain("carries 3 inline code spans");
  });

  it("is silent on the template docs/ISSUES.md tells authors to copy", () => {
    // Doc and note cannot drift: the published state block template is linted as a spec case.
    const doc = readFileSync("docs/ISSUES.md", "utf8");
    const template = /````markdown\n(## State block[\s\S]*?)````/.exec(doc)?.[1];
    expect(template).toBeTruthy();
    expect(lint(template as string).notes.join("\n")).not.toContain("top half");
  });
});

// #3913 criterion 5: the Status row is typed once while the labels and the board move on — #3748's
// row said ready with no `ready` label, #3407's said needs-eric with no such label. The note points
// at the stale first word; it never fails the gate (drift is advisory, the gate doctrine).
describe("issue lint — the Status row against the labels", () => {
  const withStatus = (row: string) =>
    [
      "**One-line ask.**",
      "",
      "| | |",
      "|---|---|",
      `| **Status** | ${row} |`,
      "",
      "- A talking point.",
    ].join("\n");

  const run = (body: string, labels?: string) => {
    const args = ["scripts/issue-lint.mjs", "--stdin", "--json"];
    if (labels !== undefined) args.push("--labels", labels);
    try {
      const out = execFileSync("node", args, { input: body, encoding: "utf8" });
      return { code: 0, ...JSON.parse(out) } as {
        code: number;
        problems: string[];
        notes: string[];
      };
    } catch (error) {
      const e = error as { status?: number; stdout?: Buffer };
      return {
        code: e.status ?? -1,
        ...JSON.parse(e.stdout?.toString() || '{"problems":[],"notes":[]}'),
      } as { code: number; problems: string[]; notes: string[] };
    }
  };
  const drift = (notes: string[]) => notes.filter((n) => n.startsWith("Status row says"));

  it("notes a row that says Ready when the issue has no `ready` label, without failing", () => {
    const { code, problems, notes } = run(withStatus("Ready · plan, no decision needed"), "plan");
    expect(drift(notes)).toHaveLength(1);
    expect(drift(notes)[0]).toContain("Status row says Ready");
    expect(problems).toEqual([]);
    expect(code).toBe(0);
  });

  it("reads the label spellings older rows used — `needs-eric` claims Waiting on a person", () => {
    const { notes } = run(withStatus("needs-eric — waiting on the fork"), "plan");
    expect(drift(notes)[0]).toContain("Status row says Waiting on a person");
  });

  // #6871: Blocked was renamed; a row typed before it still claims the person-waiting column.
  it("reads a Blocked row, and the new name, as Waiting on a person", () => {
    expect(drift(run(withStatus("Blocked · a decision"), "plan").notes)[0]).toContain(
      "Status row says Waiting on a person",
    );
    expect(drift(run(withStatus("Waiting on a person · Eric"), "plan").notes)[0]).toContain(
      "Status row says Waiting on a person",
    );
    expect(drift(run(withStatus("Waiting on a person · design"), "needs-design").notes)).toEqual(
      [],
    );
  });

  // #3913 + #6871: a `needs-eric` with no written ask reads Backlog on the board, so the row should.
  it("holds a needs-eric row to the board: Backlog until the ask is written", () => {
    expect(drift(run(withStatus("Backlog · ask not written"), "needs-eric,ready").notes)).toEqual(
      [],
    );
    expect(drift(run(withStatus("Waiting on a person · Eric"), "needs-eric").notes)[0]).toContain(
      "Status row says Waiting on a person",
    );
    expect(drift(run(withStatus("Backlog · proposed"), "needs-session").notes)[0]).toContain(
      "Status row says Backlog",
    );
  });

  it("notes a Backlog row after the ready flip", () => {
    const { notes } = run(withStatus("**Backlog** · proposed"), "plan,ready");
    expect(drift(notes)[0]).toContain("Status row says Backlog");
  });

  it("stays silent when the labels agree", () => {
    expect(drift(run(withStatus("Ready · plan"), "plan,ready").notes)).toEqual([]);
    expect(drift(run(withStatus("Blocked · a decision"), "needs-info").notes)).toEqual([]);
    expect(drift(run(withStatus("In Progress · slice 2"), "in-progress").notes)).toEqual([]);
    expect(drift(run(withStatus("Building now · slice 4"), "in-progress").notes)).toEqual([]);
    expect(drift(run(withStatus("Backlog · proposed"), "idea").notes)).toEqual([]);
  });

  it("reads a row typed before the rename as the building column (#4393 slice 4)", () => {
    const { notes } = run(withStatus("In Progress · slice 2"), "plan,ready");
    expect(drift(notes)[0]).toContain("Status row says Building now");
  });

  it("treats a Ready row on an issue being built as behind, not wrong", () => {
    // The row is typed once; Building now is transient. A note on every in-flight issue is noise.
    expect(drift(run(withStatus("Ready · plan"), "plan,ready,in-progress").notes)).toEqual([]);
  });

  it("leaves free-text rows and unlabelled bodies alone", () => {
    expect(drift(run(withStatus("proposed · waiting on Eric's ready flip"), "plan").notes)).toEqual(
      [],
    );
    // Linted before filing: no labels yet, so there is nothing to contradict.
    expect(drift(run(withStatus("Ready · plan")).notes)).toEqual([]);
  });

  it("reports the row's drift count in the audit", () => {
    const out = audit("status-drift.json");
    expect(out).toContain(
      "status    2/3 rows lead with a board Status · 1 contradict their labels",
    );
  });
});
