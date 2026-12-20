import {
  guardFeedbackOutcome,
  interactiveHandoff,
  priorStallRuns,
  silenceSince,
  stallGuardComment,
  visibleOutcome,
} from "../../../scripts/moneypenny/feedback-guard.mjs";

// #1028's mechanical guard — a `build-feedback` session's own contract (feedback-build.md) is
// "exactly one of four visible endings, always". A prompt can only promise that; #1020's run 172
// broke it silently (9 turns, is_error: false, only the receipt posted). `visibleOutcome` is the
// pure decision this guard makes once the workflow step has gathered the issue's real state — no
// network, no clock, fixture-drivable like every other pure half in this router.

const issue = (overrides: Record<string, unknown> = {}) => ({
  state: "open",
  labels: [],
  commentCount: 1,
  ...overrides,
});

describe("visibleOutcome — the pure silent-stall decision", () => {
  it("is silent when only the initial receipt landed and nothing else happened", () => {
    expect(visibleOutcome(issue(), false)).toBe(false);
  });

  it("is visible when a PR on the feedback branch exists, regardless of state", () => {
    expect(visibleOutcome(issue(), true)).toBe(true);
  });

  it("is visible when a terminal label landed (needs-info)", () => {
    expect(visibleOutcome(issue({ labels: [{ name: "needs-info" }] }), false)).toBe(true);
  });

  it("is visible when a terminal label landed (next-slice)", () => {
    expect(visibleOutcome(issue({ labels: [{ name: "next-slice" }] }), false)).toBe(true);
  });

  it("is visible when a terminal label landed (needs-eric)", () => {
    expect(visibleOutcome(issue({ labels: [{ name: "needs-eric" }] }), false)).toBe(true);
  });

  it("is visible when the issue was closed with no label and no matching PR", () => {
    expect(visibleOutcome(issue({ state: "CLOSED", commentCount: 1 }), false)).toBe(true);
  });

  it("is visible when more than the receipt comment landed, even with no PR or label", () => {
    expect(visibleOutcome(issue({ commentCount: 2 }), false)).toBe(true);
  });

  it("is silent with zero comments too (a receipt that never posted is still silence)", () => {
    expect(visibleOutcome(issue({ commentCount: 0 }), false)).toBe(false);
  });

  it("an unrelated label (e.g. feedback, curated) does not count as a visible outcome", () => {
    const withUnrelatedLabels = issue({ labels: [{ name: "feedback" }, { name: "curated" }] });
    expect(visibleOutcome(withUnrelatedLabels, false)).toBe(false);
  });
});

// #3959 slice 1 — a reply-resumed run starts on an issue that ALREADY holds a receipt, a question
// and an answer, so "more than one comment" would vouch for a session that said nothing at all.
// `since` moves the starting line to the reply that woke the lane.
// The build session's identity as `gh issue view` prints it (the App's bot, `[bot]` dropped).
const LANE = { login: "skynet-envoy" };

describe("visibleOutcome — the resumed run's baseline (`since`)", () => {
  const reply = "2026-10-05T02:00:00Z";
  const resumed = (comments: Array<{ createdAt: string }>) =>
    issue({ since: reply, comments, commentCount: comments.length });

  it("is silent when the reply is still the newest comment, however many came before it", () => {
    const history = [
      { createdAt: "2026-10-01T00:00:00Z" },
      { createdAt: "2026-10-02T00:00:00Z" },
      { createdAt: reply },
    ];
    expect(visibleOutcome(resumed(history), false)).toBe(false);
  });

  it("is still silent when only the resumed run's receipt landed — the same `>1` as a fresh run", () => {
    const receiptOnly = [{ createdAt: reply }, { createdAt: "2026-10-05T02:00:30Z" }];
    expect(visibleOutcome(resumed(receiptOnly), false)).toBe(false);
  });

  it("is visible once the resumed session says something beyond its receipt", () => {
    const andMore = [
      { createdAt: reply },
      { author: LANE, createdAt: "2026-10-05T02:00:30Z" },
      { author: LANE, createdAt: "2026-10-05T02:05:00Z" },
    ];
    expect(visibleOutcome(resumed(andMore), false)).toBe(true);
  });

  // #9160: only the session's own comments count after the baseline.
  it("is still silent when a second member reply lands beside the receipt", () => {
    const replyAgain = [
      { createdAt: reply },
      { author: LANE, createdAt: "2026-10-05T02:00:30Z" },
      { author: { login: "ejclark" }, createdAt: "2026-10-05T02:03:00Z" },
    ];
    expect(visibleOutcome(resumed(replyAgain), false)).toBe(false);
  });

  it("still honours the PR and terminal-label signals on a resumed run", () => {
    expect(visibleOutcome(resumed([{ createdAt: reply }]), true)).toBe(true);
    const parked = issue({ since: reply, comments: [{ createdAt: reply }] });
    expect(visibleOutcome({ ...parked, labels: [{ name: "next-slice" }] }, false)).toBe(true);
  });

  it("falls back to the count rule when `since` is absent or unparseable", () => {
    expect(visibleOutcome(issue({ commentCount: 2, since: "" }), false)).toBe(true);
    expect(visibleOutcome(issue({ commentCount: 2, since: "not a date" }), false)).toBe(true);
    expect(visibleOutcome(issue({ commentCount: 1, since: undefined }), false)).toBe(false);
  });
});

// #1357 — the same guard step also answers a second, independent question on the happy path: when a
// build Slices because the remainder lives under `.claude/` (harness-protected for an unattended
// lane), WHO can pick it up? Nothing listened for that hand-off before — #1352's sat 52 idle
// minutes for a 12-minute build — so the guard labels it `needs-session` and an interactive
// session's check-in polls the label.

const sliced = (lastComment: string, extraLabels: { name: string }[] = []) => ({
  state: "open",
  labels: [{ name: "next-slice" }, ...extraLabels],
  comments: [{ body: "a build session has started" }, { body: lastComment }],
});

describe("interactiveHandoff — the pure who-can-build-the-remainder decision", () => {
  it("fires when a Sliced build's parting comment names an interactive session", () => {
    expect(interactiveHandoff(sliced("The remainder needs an interactive session."))).toBe(true);
  });

  it("fires on the protected-directory phrasing too", () => {
    expect(interactiveHandoff(sliced("`.claude/` is a protected directory for this lane."))).toBe(
      true,
    );
  });

  // #7361: #6719's hand-off named the directory but used neither phrase, so no label landed and a
  // second build session ran into the same wall. Naming a `.claude/` path is the hand-off.
  it("fires when the parting comment names a .claude/ path in its own words (#6719)", () => {
    const words =
      "this run's Claude Code harness blocks edits under `.claude/`. A session that can edit `.claude/` can make the change in one line.";
    expect(interactiveHandoff(sliced(words))).toBe(true);
    expect(interactiveHandoff(sliced("Left: the edit to .claude/skills/ship/SKILL.md."))).toBe(
      true,
    );
  });

  it("does not fire on a word that only resembles the directory", () => {
    expect(interactiveHandoff(sliced("Remaining: credit the Claude reviewer in the docs."))).toBe(
      false,
    );
  });

  it("matches the marker regardless of case", () => {
    expect(interactiveHandoff(sliced("Handing off to an INTERACTIVE SESSION."))).toBe(true);
  });

  it("does not fire on a Sliced build whose remainder is ordinary next-slice work", () => {
    expect(interactiveHandoff(sliced("Remaining: the second chart and its spec."))).toBe(false);
  });

  it("does not fire without next-slice — a stall is the other guard's job, not this one", () => {
    const stalled = { state: "open", labels: [], comments: [{ body: "an interactive session" }] };
    expect(interactiveHandoff(stalled)).toBe(false);
  });

  it("reads only the LAST comment, so an answered hand-off stops matching", () => {
    const answered = {
      state: "open",
      labels: [{ name: "next-slice" }],
      comments: [{ body: "This needs an interactive session." }, { body: "Built and shipped." }],
    };
    expect(interactiveHandoff(answered)).toBe(false);
  });

  it("still reports the hand-off when needs-session is already applied (the impure half skips the write)", () => {
    const already = sliced("Needs an interactive session.", [{ name: "needs-session" }]);
    expect(interactiveHandoff(already)).toBe(true);
  });

  it("survives an issue with no comments and no labels rather than throwing", () => {
    expect(interactiveHandoff({})).toBe(false);
  });
});

describe("visibleOutcome — needs-session is not a stall alibi", () => {
  it("does not count needs-session as a visible outcome on its own", () => {
    const marked = { state: "open", labels: [{ name: "needs-session" }], commentCount: 1 };
    expect(visibleOutcome(marked, false)).toBe(false);
  });
});

describe("stallGuardComment — the comment this guard posts", () => {
  it("on a first stall, says the lane retries once by itself and asks no one", () => {
    const body = stallGuardComment(1234, "https://example.com/run/1");
    expect(body).toContain("claim/feedback-1234");
    expect(body).toContain("Run: https://example.com/run/1");
    expect(body).toContain("#1028");
    expect(body).toMatch(/Retrying once/);
    expect(body).not.toContain("needs-eric");
  });

  it("on a repeat stall, lists every silent run and carries a diagnosis, never an ask (#9714)", () => {
    const body = stallGuardComment(1234, "https://example.com/run/2", [
      "https://example.com/run/1",
    ]);
    expect(body).toContain("**Diagnosis:**");
    expect(body).not.toContain("needs-eric");
    expect(body).not.toMatch(/retry or close/i);
    expect(body).toContain("1. https://example.com/run/1");
    expect(body).toContain("2. https://example.com/run/2");
    // The `Run:` line is what the next stall's count reads — present on both endings.
    expect(priorStallRuns([{ author: { login: "github-actions" }, body }])).toEqual([
      "https://example.com/run/2",
    ]);
  });

  it("degrades gracefully with no run URL rather than printing 'undefined'", () => {
    const body = stallGuardComment(5, undefined);
    expect(body).not.toContain("undefined");
    expect(body).toContain("No run URL was available");
  });
});

// #9091: a first silent stall took the guard's own predicted answer (retry) only after Eric said so
// — seven fast-track bugs sat in needs-eric on 2026-12-07, four for 7h and three for 13 days.
const GUARD = { login: "github-actions" };
const stallNote = (run: string) => `🔇 **Silent stall caught** — the session\n\nRun: ${run}\n\n---`;
const T = (h: number) => `2026-12-07T${String(h).padStart(2, "0")}:00:00.000Z`;

describe("silenceSince — a retry's silence is counted from the first stall", () => {
  const stall = { author: GUARD, body: stallNote("https://run/1"), createdAt: T(15) };

  it("leaves `since` alone when the guard never commented", () => {
    expect(silenceSince([{ createdAt: T(10) }], undefined)).toBeUndefined();
    expect(silenceSince([], T(9))).toBe(T(9));
  });

  it("moves the baseline to the newest stall comment", () => {
    expect(silenceSince([stall], undefined)).toBe(T(15));
    expect(silenceSince([stall], T(9))).toBe(T(15));
  });

  it("keeps a resumed run's reply timestamp when the reply came after the stall", () => {
    expect(silenceSince([stall], T(18))).toBe(T(18));
  });

  it("a retry that posted only its receipt after the stall reads as silent", () => {
    const comments = [{ createdAt: T(9) }, stall, { createdAt: T(17) }];
    const since = silenceSince(comments, undefined);
    expect(visibleOutcome({ state: "open", labels: [], comments, commentCount: 3, since })).toBe(
      false,
    );
  });
});

// #9160: #9027 and #9041 carried a hand-retry note between the stall and the retry's receipt, and
// counting every comment after the stall read that pair as the session saying more.
describe("visibleOutcome — after a stall, only the build session's own comments count", () => {
  const stall = { author: GUARD, body: stallNote("https://run/1"), createdAt: T(15) };
  const receipt = { author: LANE, body: "A fresh build session has started", createdAt: T(17) };
  const read = (comments: Record<string, unknown>[]) =>
    visibleOutcome({
      state: "open",
      labels: [],
      comments,
      commentCount: comments.length,
      since: silenceSince(comments, undefined),
    });

  it("a hand-retry note plus a receipt-only retry reads as silent", () => {
    const handRetry = {
      author: { login: "ejclark" },
      body: "**Retrying the build once: the ask to Eric had an evident answer.**",
      createdAt: T(16),
    };
    expect(read([stall, handRetry, receipt])).toBe(false);
  });

  it("Moneypenny's scripted notes on the session's own identity do not count", () => {
    const queued = {
      author: LANE,
      body: "Queued.\n\n<!-- moneypenny:queued -->",
      createdAt: T(16),
    };
    const held = {
      author: { login: "skynet-envoy[bot]" },
      body: "⏸ held\n\n<!-- moneypenny:retry-held day=2026-12-07 -->",
      createdAt: T(18),
    };
    expect(read([stall, queued, receipt, held])).toBe(false);
  });

  it("a stranger's comment does not count, even one that looks like the session's", () => {
    const stranger = { author: { login: "stranger" }, body: "PR is up", createdAt: T(18) };
    expect(read([stall, receipt, stranger])).toBe(false);
  });

  it("is visible when the retry itself says more, on the App or the job-token fallback", () => {
    const more = { author: LANE, body: "Shipped in #1", createdAt: T(18) };
    expect(read([stall, receipt, more])).toBe(true);
    const fallback = {
      author: { login: "github-actions[bot]" },
      body: "PR is up",
      createdAt: T(18),
    };
    expect(read([stall, receipt, fallback])).toBe(true);
  });
});

describe("priorStallRuns — the guard's memory of earlier stalls", () => {
  it("is empty on an issue the guard never commented on", () => {
    expect(priorStallRuns([{ body: "🛠️ A build session has started" }])).toEqual([]);
    expect(priorStallRuns(undefined)).toEqual([]);
  });

  it("reads each earlier stall's run URL, oldest first", () => {
    const comments = [
      { author: GUARD, body: stallNote("https://run/1") },
      { author: { login: "ejclark" }, body: "retry please" },
      { author: { login: "github-actions[bot]" }, body: stallNote("https://run/2") },
    ];
    expect(priorStallRuns(comments)).toEqual(["https://run/1", "https://run/2"]);
  });

  it("counts a stall comment that carried no run URL, as an empty entry", () => {
    const body = "🔇 **Silent stall caught** — x\n\nNo run URL was available to this guard step.";
    expect(priorStallRuns([{ author: GUARD, body }])).toEqual([""]);
  });

  it("ignores the head line pasted by anyone but the guard (the repo is public)", () => {
    expect(
      priorStallRuns([{ author: { login: "stranger" }, body: stallNote("https://x") }]),
    ).toEqual([]);
  });
});

// #9714 slice 3: a second stall reads the session's output, says why, then retries (a cause waiting
// fixes) or hands off to a session. It never asks Eric "retry or close?".
const result = (r: Record<string, unknown>) =>
  JSON.stringify([{ type: "system" }, { type: "result", ...r }]);
const QUIET = result({ subtype: "success", is_error: false, num_turns: 9, result: "Done." });
const LIMIT = JSON.stringify([
  { type: "rate_limit_event", rate_limit_info: { status: "rejected" } },
  { type: "result", subtype: "success", is_error: true, num_turns: 25 },
]);

describe("guardFeedbackOutcome — a first stall retries, a second is diagnosed", () => {
  const github = (view: Record<string, unknown>) => {
    const calls: string[][] = [];
    const run = (cmd: string, args: readonly string[]) => {
      calls.push([cmd, ...args]);
      if (args[0] === "issue" && args[1] === "view") return JSON.stringify(view);
      if (args[0] === "pr") return "[]";
      return "";
    };
    return { calls, run };
  };
  const receipt = { author: GUARD, body: "🛠️ A build session has started", createdAt: T(9) };
  const retryReceipt = { ...receipt, createdAt: T(17) };
  const added = (calls: string[][]) =>
    calls.filter((c) => c.includes("--add-label")).map((c) => c[c.length - 1]);
  const posted = (calls: string[][]) =>
    calls.filter((c) => c[2] === "comment").map((c) => c[c.length - 1]);
  const secondStall = (extra: Record<string, unknown>[] = []) => ({
    state: "OPEN",
    labels: [{ name: "feedback" }, { name: "ready" }],
    comments: [
      receipt,
      { author: GUARD, body: stallNote("https://run/1"), createdAt: T(15) },
      ...extra,
      retryReceipt,
    ],
  });
  const guard = (view: Record<string, unknown>, execution: string, url = "https://run/2") => {
    const { calls, run } = github(view);
    const out = guardFeedbackOutcome(7, url, undefined, {
      run,
      ensure: () => undefined,
      execution: () => execution,
    });
    return { calls, out };
  };

  it("on a first stall: comments, adds no needs-eric, writes no ask, keeps ready", () => {
    const { calls, out } = guard(
      {
        state: "OPEN",
        labels: [{ name: "feedback" }, { name: "ready" }, { name: "in-progress" }],
        comments: [receipt],
      },
      QUIET,
      "https://run/1",
    );
    expect(out).toMatchObject({ visible: false, retry: true, waitingOnMember: false });
    expect(added(calls)).toEqual([]);
    expect(calls.some((c) => c.includes("PATCH"))).toBe(false);
    expect(posted(calls)).toHaveLength(1);
    expect(posted(calls)[0]).toMatch(/Retrying once/);
  });

  it("on a first stall where the session took ready off, puts it back once", () => {
    const { calls } = guard(
      { state: "OPEN", labels: [{ name: "feedback" }], comments: [receipt] },
      QUIET,
      "https://run/1",
    );
    expect(added(calls)).toEqual(["ready"]);
  });

  it("on a second stall that stopped quietly: diagnoses, hands to a session, never needs-eric", () => {
    const { calls, out } = guard(secondStall(), QUIET);
    expect(out).toMatchObject({ visible: false, retry: false, cause: "quiet" });
    expect(added(calls)).toEqual(["needs-session"]);
    expect(calls.some((c) => c.includes("PATCH"))).toBe(false);
    const note = posted(calls)[0] ?? "";
    expect(note).toContain("https://run/1");
    expect(note).toContain("https://run/2");
    expect(note).toContain("**Diagnosis:**");
    expect(note).toContain("Its last words: Done.");
  });

  it("on a second stall from a usage limit: diagnoses and retries once more", () => {
    const { calls, out } = guard(secondStall(), LIMIT);
    expect(out).toMatchObject({ visible: false, retry: true });
    expect(added(calls)).toEqual([]);
    expect(posted(calls)[0]).toMatch(/usage limit/);
    expect(posted(calls)[0]).toMatch(/Retrying once more/);
  });

  it("on a third stall, hands off even when the cause is one waiting fixes", () => {
    const third = secondStall([
      { author: GUARD, body: stallNote("https://run/2"), createdAt: T(16) },
    ]);
    const { calls, out } = guard(third, LIMIT, "https://run/3");
    expect(out).toMatchObject({ retry: false, cause: "limit" });
    expect(added(calls)).toEqual(["needs-session"]);
  });

  it("on a second stall with a hand-retry note between, still diagnoses it (#9160)", () => {
    const note = {
      author: { login: "ejclark" },
      body: "Retrying the build once.",
      createdAt: T(16),
    };
    const { calls, out } = guard(secondStall([note]), QUIET);
    expect(out).toMatchObject({ visible: false, retry: false });
    expect(added(calls)).toEqual(["needs-session"]);
  });

  it("does not re-add needs-session when it is already on", () => {
    const view = secondStall();
    view.labels.push({ name: "needs-session" });
    const { calls } = guard(view, QUIET);
    expect(added(calls)).toEqual([]);
    expect(posted(calls)).toHaveLength(1);
  });

  it("a visible build is still left alone, first stall or not", () => {
    const { calls, out } = guard(
      { state: "OPEN", labels: [{ name: "next-slice" }], comments: [receipt] },
      QUIET,
      "https://run/1",
    );
    expect(out.visible).toBe(true);
    expect(posted(calls)).toEqual([]);
  });
});
