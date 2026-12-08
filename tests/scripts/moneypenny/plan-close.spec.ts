import {
  countBuiltSlices,
  executePlanClose,
  gatherPlanCloseDeps,
  HELD_MARKER,
  mergedSlicePrs,
  type PlanIssue,
  planCloseVerdict,
  routePlanClose,
  uncheckedCriteria,
} from "../../../scripts/moneypenny/plan-close.mjs";
import { doneSlicesOf } from "../../../scripts/moneypenny/state-block.mjs";

// CLOSE A FINISHED PLAN (#4393 slice 5, criterion 7). #3651 sat open at 8/8 closed sub-issues on
// 2026-10-05. The sweep closes a plan once every sub-issue is done — unless something on the issue
// says more remains, in which case it says so once and stays quiet. Nothing here touches GitHub:
// the verdict and the routing are pure, and the one read and the writes are injected.

const plan = (over: Partial<PlanIssue> = {}): PlanIssue => ({
  number: 3651,
  title: "Closed retro loop",
  body: "### Acceptance criteria\n- WHEN a probe closes, the system SHALL write a retro.\n",
  labels: [{ name: "enhancement" }, { name: "plan" }],
  sub_issues_summary: { total: 8, completed: 8 },
  ...over,
});

const only = <T>(xs: readonly T[]): T => {
  if (xs.length !== 1) throw new Error(`expected exactly one, got ${xs.length}`);
  return xs[0] as T;
};

describe("plan close — what the verdict reads", () => {
  it("closes a plan whose every sub-issue is closed and nothing says more remains", () => {
    expect(planCloseVerdict(plan()).action).toBe("close");
  });

  it.each([
    ["not a plan", plan({ labels: [{ name: "feedback" }] })],
    ["no sub-issues to count", plan({ sub_issues_summary: { total: 0, completed: 0 } })],
    ["a sub-issue still open", plan({ sub_issues_summary: { total: 8, completed: 7 } })],
    ["a build is live on it", plan({ labels: ["plan", "in-progress"] })],
  ])("skips silently: %s", (_why, issue) => {
    expect(planCloseVerdict(issue).action).toBe("skip");
  });

  it.each([
    ["next-slice", ["plan", "next-slice"]],
    ["needs-session", ["plan", "needs-session"]],
    ["needs-eric", ["plan", "needs-eric"]],
  ])("holds a finished plan that carries %s", (label, labels) => {
    const verdict = planCloseVerdict(plan({ labels }));

    expect(verdict.action).toBe("hold");
    expect([verdict.why].flat().join(" ")).toContain(label);
  });

  it("holds a finished plan whose body has an unchecked criterion, and names it", () => {
    const verdict = planCloseVerdict(
      plan({ body: "- [x] first\n- [ ] the thing nobody ticked\n" }),
    );

    expect(verdict.action).toBe("hold");
    expect(verdict).toMatchObject({ unchecked: ["the thing nobody ticked"] });
  });

  it("does not mistake task-list syntax inside a code fence for a criterion", () => {
    const body = "Example:\n```md\n- [ ] shown as syntax\n```\n";

    expect(uncheckedCriteria(body)).toEqual([]);
    expect(planCloseVerdict(plan({ body })).action).toBe("close");
  });
});

// #9040: GitHub's `sub_issues_summary.completed` counts a not-planned close as done, so #3971 read
// 5/5 with every slice declined and closed `completed` — which the "try it" reader then trusted.
describe("plan close — a plan whose every slice was declined (#9040)", () => {
  const declined = plan({ number: 3971, sub_issues_summary: { total: 5, completed: 5 } });
  const allDeclined = Array.from({ length: 5 }, () => ({
    state: "closed",
    state_reason: "not_planned",
  }));

  it("closes as not planned when no sub-issue closed as completed", () => {
    const [issue] = gatherPlanCloseDeps([declined], {
      readSubIssues: () => allDeclined,
      readTimeline: () => [],
      readComments: () => [],
    });

    expect(planCloseVerdict(issue)).toMatchObject({ action: "close", reason: "not_planned" });
  });

  it("closes as completed when at least one slice was built", () => {
    const [issue] = gatherPlanCloseDeps([declined], {
      readSubIssues: () => [
        ...allDeclined.slice(1),
        { state: "closed", state_reason: "completed" },
      ],
    });

    expect(planCloseVerdict(issue)).toMatchObject({ action: "close", reason: "completed" });
  });

  it("says no slice was built, and never claims every slice is done", () => {
    const intent = only(routePlanClose({ openPlans: [{ ...declined, builtSlices: 0 }] }));

    expect(intent.reason).toBe("not_planned");
    expect(intent.body).toContain("No slice of this plan was built");
    expect(intent.body).not.toContain("Every slice is done");
    expect(intent.body).toContain("— Moneypenny");
  });

  it("hands gh the close reason it spells with a space", () => {
    const calls: string[][] = [];
    const intent = only(routePlanClose({ openPlans: [{ ...declined, builtSlices: 0 }] }));

    const line = executePlanClose(intent, {
      run: (_cmd, args) => {
        calls.push(args);
        return "";
      },
    });

    expect(calls[0]).toEqual(
      expect.arrayContaining(["issue", "close", "3971", "--reason", "not planned"]),
    );
    expect(line).toContain("not planned");
  });

  it("still holds a declined plan that says more remains", () => {
    const issue = { ...declined, labels: ["plan", "next-slice"], builtSlices: 0 };

    expect(planCloseVerdict(issue).action).toBe("hold");
  });

  it("counts an open, declined or duplicate slice as not built", () => {
    expect(
      countBuiltSlices([
        { state: "open", state_reason: null },
        { state: "closed", state_reason: "not_planned" },
        { state: "closed", state_reason: "duplicate" },
      ]),
    ).toBe(0);
  });
});

describe("plan close — what the sweep writes", () => {
  it("closes a finished plan with a receipt, signed", () => {
    const intent = only(routePlanClose({ openPlans: [plan()] }));

    expect(intent.kind).toBe("close-plan");
    expect(intent.issueNumber).toBe(3651);
    expect(intent.body).toContain("— Moneypenny");
  });

  it("tells a reopener the one thing that keeps the plan open", () => {
    expect(only(routePlanClose({ openPlans: [plan()] })).body).toContain("add `next-slice`");
  });

  it("tells a held plan why, once — and not again once the marker is on the thread", () => {
    const labels = ["plan", "next-slice"];

    const first = only(routePlanClose({ openPlans: [plan({ labels })] }));
    expect(first.kind).toBe("hold-plan-close");
    expect(first.body).toContain(HELD_MARKER);
    expect(first.body).toContain("next-slice");

    expect(routePlanClose({ openPlans: [plan({ labels, heldNoted: true })] })).toEqual([]);
  });

  it("writes nothing for a plan with open sub-issues", () => {
    expect(
      routePlanClose({ openPlans: [plan({ sub_issues_summary: { total: 8, completed: 3 } })] }),
    ).toEqual([]);
  });

  it("acts on at most the cap per tick, lowest number first", () => {
    const openPlans = [900, 300, 600, 100].map((number) => plan({ number }));

    const intents = routePlanClose({ openPlans, planCloseCap: 2 });

    expect(intents.map((i) => i.issueNumber)).toEqual([100, 300]);
  });

  it("closes as completed, and the comment is the close's own", () => {
    const calls: string[][] = [];
    const intent = only(routePlanClose({ openPlans: [plan()] }));

    executePlanClose(intent, {
      run: (_cmd, args) => {
        calls.push(args);
        return "";
      },
    });

    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual(
      expect.arrayContaining(["issue", "close", "3651", "--reason", "completed", "--comment"]),
    );
  });

  it("comments on a held plan without closing it", () => {
    const calls: string[][] = [];
    const intent = only(routePlanClose({ openPlans: [plan({ labels: ["plan", "next-slice"] })] }));

    executePlanClose(intent, {
      run: (_cmd, args) => {
        calls.push(args);
        return "";
      },
    });

    expect(calls.map((a) => a[1])).toEqual(["comment"]);
  });
});

describe("plan close — the one read", () => {
  const held = plan({ number: 4056, labels: ["plan", "next-slice"] });
  const bot = (body: string) => ({ user: { login: "skynet-envoy[bot]" }, body });

  it("reads comments only for a held plan — a built or open one costs nothing", () => {
    const asked: number[] = [];

    gatherPlanCloseDeps(
      [plan(), held, plan({ number: 5, sub_issues_summary: { total: 4, completed: 1 } })],
      {
        readComments: (n) => {
          asked.push(n);
          return [];
        },
        readSubIssues: () => [{ state: "closed", state_reason: "completed" }],
        readTimeline: () => {
          throw new Error("a built plan pays no timeline read");
        },
      },
    );

    expect(asked).toEqual([4056]);
  });

  it("reads sub-issues only for a closable plan — a held or open one costs nothing", () => {
    const asked: number[] = [];

    gatherPlanCloseDeps(
      [plan(), held, plan({ number: 5, sub_issues_summary: { total: 4, completed: 1 } })],
      {
        readComments: () => [],
        readSubIssues: (n) => {
          asked.push(n);
          return [];
        },
        readTimeline: () => [],
      },
    );

    expect(asked).toEqual([3651]);
  });

  it("counts only the slices closed as completed", () => {
    const [issue] = gatherPlanCloseDeps(
      [plan({ sub_issues_summary: { total: 3, completed: 3 } })],
      {
        readSubIssues: () => [
          { state: "closed", state_reason: "completed" },
          { state: "closed", state_reason: "not_planned" },
          { state: "closed", state_reason: "duplicate" },
        ],
      },
    );

    expect(issue?.builtSlices).toBe(1);
  });

  it("leaves a plan open this tick when its sub-issues cannot be read", () => {
    const out = gatherPlanCloseDeps([plan()], {
      readSubIssues: () => {
        throw new Error("502");
      },
    });

    expect(out).toEqual([]);
  });

  it("remembers a bot's held comment", () => {
    const [issue] = gatherPlanCloseDeps([held], { readComments: () => [bot(HELD_MARKER)] });

    expect(issue?.heldNoted).toBe(true);
  });

  it("ignores the marker from an account that is not this repo's bot", () => {
    const stranger = { user: { login: "someone-else" }, body: HELD_MARKER };

    const [issue] = gatherPlanCloseDeps([held], { readComments: () => [stranger] });

    expect(issue?.heldNoted).toBe(false);
  });

  it("treats an unreadable thread as already told rather than risk a second comment", () => {
    const [issue] = gatherPlanCloseDeps([held], {
      readComments: () => {
        throw new Error("502");
      },
    });

    expect(issue?.heldNoted).toBe(true);
  });
});

// #9082: a plan ships slices by PR as often as by sub-issue. Before a `not planned` close the sweep
// reads the merged PRs that say they are a slice and the state block's done slices; either one makes
// the close `completed`. The rows below are the real ones, trimmed to the lines the reads use.
describe("plan close — a plan that shipped by PR or by its state block (#9082)", () => {
  const declinedSubs = (n: number) =>
    Array.from({ length: n }, () => ({ state: "closed", state_reason: "not_planned" }));
  const merged = (number: number, body: string) => ({
    event: "cross-referenced",
    source: { issue: { number, body, pull_request: { merged_at: "2026-12-07T14:35:23Z" } } },
  });
  const owner = (body: string) => ({ author_association: "OWNER", body });
  const block = (...states: string[]) =>
    [
      "## State block — read this first, then pick up",
      "",
      "```mermaid",
      "stateDiagram-v2",
      ...states.map((st) => `  ${st}`),
      "```",
    ].join("\n");

  // #5482 once `next-slice` clears: 42 merged `Part of #5482` PRs, "Done: slices 1–6".
  const p5482 = plan({
    number: 5482,
    title: "Conviction as claims",
    labels: ["enhancement", "plan"],
    sub_issues_summary: { total: 1, completed: 1 },
  });
  const t5482 = [
    merged(
      5490,
      "- `research:lint` and the /research shelf now read it. #5482 slice 1; slice 2 is next.",
    ),
    merged(8972, "- Part of #5482 (convictions). Review live after deploy: R&D → Playbooks."),
  ];
  const b5482 = block(
    "state \"Done: slices 1–6, the contract step, criterion 6's ledger, #6598's two studies (both don't)\" as Done",
    'state "Done 11-10: claim 2a failed, adopted on CRWV-WHEEL (#7258, #7271)" as W1',
    'state "Wait: claim 1\'s re-run once a fresh chain can be read (#7896)" as W4',
  );

  // #8005 if its two sub-issues close as handed to #8161: 14 slice PRs merged.
  const p8005 = plan({
    number: 8005,
    title: "Contribution loop",
    labels: ["enhancement", "plan"],
    sub_issues_summary: { total: 2, completed: 2 },
  });
  const t8005 = [
    merged(8010, "- The corpus carries the app's dated content. Part of #8005 slice 4."),
    merged(8969, "- Part of #8005: found when it was flagged and a session re-dispatched."),
  ];
  const b8005 = block(
    'state "Done: 1 census + IA cleanup · 2 placement check · 3 cross-feature journeys" as Done',
    'state "In flight: 4 cross-feature full round" as S4',
  );

  // #3624: both sub-issues declined, two PRs that only mention it, no state block.
  const p3624 = plan({
    number: 3624,
    title: "Retire HC-SAURON",
    labels: ["enhancement", "plan"],
    sub_issues_summary: { total: 2, completed: 2 },
  });
  const t3624 = [
    merged(
      3625,
      "path matters for #3624: HC-SAURON can't be retired until a subscription is seen trading.",
    ),
    merged(
      4200,
      "| T6 re-plan, no citation | 23 | ~6 (#2953→#3186→#3689, #3527→#3624; #2017) | ~17 |",
    ),
  ];

  const route = (
    issue: ReturnType<typeof plan>,
    reads: { subs: object[]; timeline: object[]; comments: object[] },
  ) =>
    only(
      routePlanClose({
        openPlans: gatherPlanCloseDeps([issue], {
          readSubIssues: () => reads.subs,
          readTimeline: () => reads.timeline,
          readComments: () => reads.comments,
        }),
      }),
    );

  it("closes #5482 completed even when its sub-issue closed declined", () => {
    const intent = route(p5482, {
      subs: declinedSubs(1),
      timeline: t5482,
      comments: [owner(b5482)],
    });

    expect(intent.reason).toBe("completed");
    expect(intent.body).toContain("This plan shipped");
    expect(intent.body).toContain("#8972");
    expect(intent.body).not.toContain("No slice of this plan was built");
  });

  it("closes #5482 completed on its real sub-issue too", () => {
    const intent = route(p5482, {
      subs: [{ state: "closed", state_reason: "completed" }],
      timeline: [],
      comments: [],
    });

    expect(intent.reason).toBe("completed");
  });

  it("closes #8005 completed when its sub-issues are handed on declined", () => {
    const intent = route(p8005, {
      subs: declinedSubs(2),
      timeline: t8005,
      comments: [owner(b8005)],
    });

    expect(intent.reason).toBe("completed");
    expect(intent.body).toContain("2 slice PR(s) merged (#8010, #8969)");
  });

  it("closes completed on the state block alone when no slice PR names the plan", () => {
    const intent = route(p8005, {
      subs: declinedSubs(2),
      timeline: [],
      comments: [owner(b8005)],
    });

    expect(intent.reason).toBe("completed");
    expect(intent.body).toContain("state block marks slices done");
  });

  it("still closes #3624 not planned: its PRs only mention it and it has no state block", () => {
    const intent = route(p3624, { subs: declinedSubs(2), timeline: t3624, comments: [] });

    expect(intent.reason).toBe("not_planned");
    expect(intent.body).toContain("No slice of this plan was built");
  });

  it("never reads a state block a stranger posted on the public thread", () => {
    const stranger = { author_association: "NONE", user: { login: "drive-by" }, body: b8005 };

    const intent = route(p3624, { subs: declinedSubs(2), timeline: [], comments: [stranger] });

    expect(intent.reason).toBe("not_planned");
  });

  it("does not count an unmerged slice PR", () => {
    const open = {
      event: "cross-referenced",
      source: { issue: { number: 9, body: "Part of #3624", pull_request: { merged_at: null } } },
    };

    expect(mergedSlicePrs([open], 3624)).toEqual([]);
  });

  it("counts `slice k of #n` and a closing keyword as slices, a bare mention not", () => {
    const rows = [
      merged(1, "slice 2 of #77"),
      merged(2, "Closes #77"),
      merged(3, "see #77"),
      merged(4, "Part of #770"),
    ];

    expect(mergedSlicePrs(rows, 77)).toEqual([1, 2]);
  });

  it("leaves a plan open this tick when what it shipped cannot be read", () => {
    const out = gatherPlanCloseDeps([p3624], {
      readSubIssues: () => declinedSubs(2),
      readTimeline: () => {
        throw new Error("502");
      },
    });

    expect(out).toEqual([]);
  });

  it("reads the timeline and state block only when no sub-issue was built", () => {
    const asked: string[] = [];

    gatherPlanCloseDeps([p5482], {
      readSubIssues: () => [{ state: "closed", state_reason: "completed" }],
      readTimeline: () => {
        asked.push("timeline");
        return [];
      },
      readComments: () => {
        asked.push("comments");
        return [];
      },
    });

    expect(asked).toEqual([]);
  });
});

describe("state block — the slices its diagram marks done", () => {
  it.each([
    ['state "Done: 1 census · 2 placement" as Done', ["1 census · 2 placement"]],
    ['state "Done 11-10: claim 2a failed" as W1', ["claim 2a failed"]],
    ['state "Done: —" as Done', []],
    ['state "Done: none yet" as Done', []],
    ['state "3 · Done-ness review" as S3', []],
    ['state "Wait: claim 1" as W4', []],
    // #9143: slice zero is the plan being filed, which builds nothing.
    ['state "Done: 0" as Done', []],
    ['state "Done: 0 · plan filed from the IA ledger" as Done', []],
    ['state "Done: 0 plan filed · 1 census" as Done', ["0 plan filed · 1 census"]],
    ['state "Done: 10 slices landed" as Done', ["10 slices landed"]],
  ])("%s", (line, done) => {
    expect(doneSlicesOf(`\`\`\`mermaid\nstateDiagram-v2\n  ${line}\n\`\`\``)).toEqual(done);
  });

  // #9143: the real blocks on #8037 and #8008 (as of 2026-12-08), each a plan that has filed and
  // built nothing yet. Before the fix both read as one done slice, so a plan whose sub-issues all
  // closed declined would have closed `completed` as shipped.
  it.each([
    ["#8037", "Done: 0 plan filed from Eric's directive"],
    ["#8008", "Done: 0 · plan filed from the IA ledger"],
  ])("%s's live block names no done slice", (_plan, label) => {
    const block = `## State block\n\n\`\`\`mermaid\nstateDiagram-v2\n  [*] --> Done\n  state "${label}" as Done\n  state "Next: slice 1" as S1\n  Done --> S1\n\`\`\``;
    expect(doneSlicesOf(block)).toEqual([]);
  });
});
