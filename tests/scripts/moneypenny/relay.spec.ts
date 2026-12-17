import { readFileSync } from "node:fs";
import {
  type ClosedWithRemainder,
  executeRelay,
  finalSliceBy,
  gatherRelayDeps,
  notRelayableReason,
  RELAY_CAP,
  RELAY_FROM,
  REMAINDER_LABELS,
  type RelayIntent,
  relayLabels,
  relayTitle,
  routeRelay,
  shippedCloseCites,
  type TimelineRow,
} from "../../../scripts/moneypenny/relay.mjs";

/** `ensureLabel`'s stand-in: these specs assert the `gh` calls, not the label upsert. */
const noUpsert = () => {
  /* nothing to provision in a spec */
};

/** The source issue as the executor re-reads it under the lease: still carrying `labels`. */
const carrying =
  (labels: readonly string[] = ["next-slice"]) =>
  () => ({ labels: labels.map((name) => ({ name })) });

/** The one intent a single-issue case must produce — an assertion, so `noUncheckedIndexedAccess`
 *  does not make every field read below a `?.` that would pass on an empty result. */
const only = <T>(intents: readonly T[]): T => {
  if (intents.length !== 1) throw new Error(`expected exactly one intent, got ${intents.length}`);
  return intents[0] as T;
};

/** `only`, narrowed to a relay — the cases that read the relay issue's own title and body. */
const onlyRelay = (deps: Parameters<typeof routeRelay>[0]): RelayIntent => {
  const intent = only(routeRelay(deps));
  if (intent.kind !== "relay-remainder") throw new Error(`expected a relay, got ${intent.kind}`);
  return intent;
};

// THE RELAY (#3818 slice 4, #4287). A sliced build writes its remainder onto the issue and marks it
// `next-slice`; every automated puller reads OPEN issues, so the moment that issue closes the
// remainder is invisible while still reading as "captured". 24 closed issues were in exactly that
// state on 2026-10-02. The relay carries each one to a fresh Backlog issue and takes the remainder
// label off the source, which is also what makes the sweep idempotent.
//
// Nothing here touches GitHub or the clock: `routeRelay` is pure and `executeRelay`'s two side
// effects are injected.

const closed = (over: Partial<ClosedWithRemainder> = {}): ClosedWithRemainder => ({
  number: 3595,
  title: "Carry Playbook Store subscriptions to the bots app",
  labels: ["bug", "released", "feedback", "next-slice"],
  closedAt: "2026-10-05T12:00:00Z",
  stateReason: "completed",
  state: "closed",
  ...over,
});

describe("relay — which dropped remainders get carried", () => {
  it("relays a closed issue that still carries next-slice", () => {
    const intent = onlyRelay({ closedWithRemainder: [closed()] });

    expect(intent.kind).toBe("relay-remainder");
    expect(intent.source).toBe(3595);
    expect(intent.title).toBe(
      relayTitle(3595, "Carry Playbook Store subscriptions to the bots app"),
    );
    expect(intent.clearLabels).toEqual(["next-slice"]);
  });

  it("relays a needs-session remainder too — it names who may pick it up, not that anyone did", () => {
    const intents = routeRelay({
      closedWithRemainder: [closed({ labels: ["enhancement", "needs-session"] })],
    });

    expect(only(intents).clearLabels).toEqual(["needs-session"]);
    expect(REMAINDER_LABELS).toContain("needs-session");
  });

  it("ignores a closed issue with no remainder label — nothing was dropped", () => {
    const issue = closed({ labels: ["feedback", "released"] });

    expect(notRelayableReason(issue)).toMatch(/carries no remainder label/);
    expect(routeRelay({ closedWithRemainder: [issue] })).toEqual([]);
  });

  it("ignores an open issue — its remainder is already pullable", () => {
    const issue = closed({ state: "open", closedAt: null });

    expect(notRelayableReason(issue)).toMatch(/still open/);
    expect(routeRelay({ closedWithRemainder: [issue] })).toEqual([]);
  });

  it("never overturns a decision: a `not planned` close is not a dropped remainder", () => {
    const issue = closed({ stateReason: "not_planned" });

    expect(notRelayableReason(issue)).toMatch(/not planned/);
    expect(routeRelay({ closedWithRemainder: [issue] })).toEqual([]);
  });
});

describe("relay — the watermark keeps the historical backlog off the board", () => {
  const historical = closed({ number: 716, closedAt: "2026-08-28T09:00:00Z" });

  it("leaves a close from before the watermark alone on the push path", () => {
    expect(notRelayableReason(historical)).toContain(RELAY_FROM);
    expect(routeRelay({ closedWithRemainder: [historical] })).toEqual([]);
  });

  it("carries it once --backfill says so", () => {
    expect(notRelayableReason(historical, { backfill: true })).toBeNull();
    expect(routeRelay({ closedWithRemainder: [historical], backfill: true })).toHaveLength(1);
  });

  it("reads the watermark as a date, so the day it lands is included", () => {
    const sameDay = closed({ closedAt: `${RELAY_FROM}T00:30:00Z` });

    expect(notRelayableReason(sameDay)).toBeNull();
  });
});

describe("relay — rate and dedupe", () => {
  const many = [1, 2, 3, 4, 5].map((i) =>
    closed({ number: 100 + i, closedAt: `2026-10-0${i + 2}T00:00:00Z` }),
  );

  it("files at most RELAY_CAP a tick, oldest close first", () => {
    const intents = routeRelay({ closedWithRemainder: many });

    expect(RELAY_CAP).toBe(3);
    expect(intents.map((i) => i.source)).toEqual([101, 102, 103]);
  });

  it("deferral is not dropping — a later tick takes the rest", () => {
    const intents = routeRelay({ closedWithRemainder: many.slice(3) });

    expect(intents.map((i) => i.source)).toEqual([104, 105]);
  });

  it("never files a second relay while the first is open", () => {
    const issue = closed();
    const open = [relayTitle(issue.number, issue.title)];

    expect(routeRelay({ closedWithRemainder: [issue], openIssueTitles: open })).toEqual([]);
  });

  it("relays one issue once even when both remainder labels queries return it", () => {
    const issue = closed({
      labels: ["feedback", "next-slice", "needs-session"],
    });
    const intents = routeRelay({ closedWithRemainder: [issue, issue] });

    expect(only(intents).clearLabels).toEqual(["next-slice", "needs-session"]);
  });
});

describe("relay — what the new issue carries", () => {
  it("inherits the parent's kind labels and never ready, in-progress or a parking label", () => {
    const labels = ["enhancement", "plan", "ready", "in-progress", "needs-eric", "next-slice"];

    expect(relayLabels(labels)).toEqual(["enhancement", "plan"]);
  });

  it("falls back to enhancement so a relay is never unlabelled", () => {
    expect(relayLabels(["next-slice"])).toEqual(["enhancement"]);
  });

  it("points at the source rather than restating a remainder nobody pinned the shape of", () => {
    const intent = onlyRelay({ closedWithRemainder: [closed()] });

    expect(intent.body).toContain("The remainder of #3595 was never built");
    expect(intent.body).toContain("Done when:");
    expect(intent.body).toContain("Picture: waived");
    expect(intent.body).toContain("In Backlog on purpose");
  });

  it("receipts the source with why the remainder label is coming off", () => {
    const intent = only(routeRelay({ closedWithRemainder: [closed()] }));

    expect(intent.sourceComment).toContain("Remainder relayed");
    expect(intent.sourceComment).toContain("`next-slice`");
  });
});

describe("relay — the three writes, in the order that makes a retry safe", () => {
  it("files the issue, receipts the source, then clears the label last", () => {
    const calls: string[][] = [];
    const run = (_cmd: string, args: readonly string[]) => {
      calls.push([...args]);
      return "https://github.com/ejclark/skynet-capital/issues/9001";
    };
    const intent = only(routeRelay({ closedWithRemainder: [closed()] }));

    const line = executeRelay(intent, { run, ensure: noUpsert, read: carrying() });

    expect(calls.map((a) => a.slice(0, 2))).toEqual([
      ["issue", "create"],
      ["issue", "comment"],
      ["issue", "edit"],
    ]);
    expect(calls[2]).toContain("--remove-label");
    expect(calls[2]).toContain("next-slice");
    expect(line).toContain("relayed #3595");
    expect(line).toContain("9001");
  });

  it("puts the relay's url in the source's receipt, so the link survives the label removal", () => {
    const url = "https://github.com/ejclark/skynet-capital/issues/9002";
    const bodies: string[] = [];
    const run = (_cmd: string, args: readonly string[]) => {
      const at = args.indexOf("--body");
      if (at >= 0) bodies.push(String(args[at + 1]));
      return url;
    };
    const intent = only(routeRelay({ closedWithRemainder: [closed()] }));

    executeRelay(intent, { run, ensure: noUpsert, read: carrying() });

    expect(bodies[1]).toContain(url);
  });
});

describe("relay — reading the closed queue", () => {
  it("asks once per remainder label and folds the two answers into one row per issue", () => {
    const asked: string[] = [];
    const read = (path: string) => {
      asked.push(path);
      return path.includes("next-slice")
        ? [
            {
              number: 3595,
              title: "a",
              labels: [{ name: "next-slice" }],
              closed_at: "x",
            },
          ]
        : [
            {
              number: 3595,
              title: "a",
              labels: [{ name: "needs-session" }],
              closed_at: "x",
            },
          ];
    };

    const rows = gatherRelayDeps({ read });

    expect(asked.filter((p) => p.includes("state=closed"))).toHaveLength(REMAINDER_LABELS.length);
    expect(rows).toHaveLength(1);
  });

  it("skips pull requests, which REST returns from the issues endpoint", () => {
    const read = () => [
      { number: 1, title: "a pr", labels: [], pull_request: { url: "…" } },
      { number: 2, title: "an issue", labels: [{ name: "next-slice" }] },
    ];

    expect(gatherRelayDeps({ read, labels: ["next-slice"] }).map((r) => r.number)).toEqual([2]);
  });

  // #5354 (2026-10-14): one curl 500 on this read took a whole `route` tick down (run 38496303201).
  it("reads through a GitHub 500, in curl's own words, on the next try", () => {
    let calls = 0;
    const read = () => {
      calls += 1;
      if (calls === 1)
        throw Object.assign(new Error("Command failed: curl"), {
          stderr: "curl: (22) The requested URL returned error: 500\n",
        });
      return [{ number: 2, title: "an issue", labels: [{ name: "next-slice" }] }];
    };
    const sleep = () => {
      /* no backoff in a spec */
    };

    expect(gatherRelayDeps({ read, labels: ["next-slice"], sleep }).map((r) => r.number)).toEqual([
      2,
    ]);
    expect(calls).toBe(2);
  });

  it("still fails closed on a 4xx, at once", () => {
    let calls = 0;
    const read = () => {
      calls += 1;
      throw Object.assign(new Error("Command failed: curl"), {
        stderr: "curl: (22) The requested URL returned error: 404\n",
      });
    };

    expect(() => gatherRelayDeps({ read, labels: ["next-slice"] })).toThrow(/Command failed/);
    expect(calls).toBe(1);
  });
});

// #6014 (2026-10-26): #6012 merged "Closes #5214" at 10:01:41, GitHub closed #5214 a second later,
// and the relay filed "[relay] #5214 remainder" — for the remainder #6012 had just built. The
// fixtures below are that timeline's shape, trimmed the way `gatherRelayDeps` trims it.
describe("relay — a remainder the closing PR built", () => {
  const prRef = (over: { body?: string; mergedAt?: string | null; at?: string } = {}) =>
    ({
      event: "cross-referenced",
      created_at: over.at ?? "2026-10-26T10:00:52Z",
      source: {
        issue: {
          number: 6012,
          body: over.body ?? "## Summary\n\n- Closes #5214 — slice 2, the 8 `.claude/` files.",
          pull_request: {
            merged_at: over.mergedAt === undefined ? "2026-10-26T10:01:41Z" : over.mergedAt,
          },
        },
      },
    }) satisfies TimelineRow;
  const comment = (at: string, body: string): TimelineRow => ({
    event: "commented",
    created_at: at,
    body,
  });
  const issue5214 = (timeline: TimelineRow[], closedAt = "2026-10-26T10:01:42Z") =>
    closed({
      number: 5214,
      labels: ["enhancement", "next-slice"],
      closedAt,
      timeline,
    });
  const pickup = comment(
    "2026-10-26T09:46:00Z",
    "🛠 **Live session picking up slice 2** — the remaining 8 files.",
  );

  it("does not relay when a merged PR that closes the issue closed it (#5214 / #6012)", () => {
    const issue = issue5214([
      pickup,
      prRef(),
      { event: "closed", created_at: "2026-10-26T10:01:42Z" },
    ]);

    expect(finalSliceBy(issue)).toBe(6012);
    expect(notRelayableReason(issue)).toMatch(/closed by #6012/);
    expect(routeRelay({ closedWithRemainder: [issue] }).map((i) => i.kind)).toEqual([
      "relay-clear-built",
    ]);
  });

  it("relays a plain manual close that still carries the label", () => {
    const issue = issue5214([pickup, { event: "closed", created_at: "2026-10-26T10:01:42Z" }]);

    expect(finalSliceBy(issue)).toBeNull();
    expect(only(routeRelay({ closedWithRemainder: [issue] })).source).toBe(5214);
  });

  it("relays when a comment after the closing PR opened says what remains", () => {
    const issue = issue5214([
      prRef(),
      comment("2026-10-26T10:05:00Z", "Slice 1 shipped in #6012. Remaining: the stop-limit leg."),
    ]);

    expect(finalSliceBy(issue)).toBeNull();
    expect(only(routeRelay({ closedWithRemainder: [issue] })).source).toBe(5214);
  });

  // #6214 (2026-10-26), the true relay: #6210 superseded #6208, carried its "Closes #6080", and
  // said in its own body what was still left.
  it("relays when the closing PR's own body names a next slice", () => {
    const issue = issue5214([
      prRef({
        body: "- Closes #5214 · supersedes #6208\n- Next slice (from #6208): discard a partial reply.",
      }),
    ]);

    expect(finalSliceBy(issue)).toBeNull();
    expect(only(routeRelay({ closedWithRemainder: [issue] })).source).toBe(5214);
  });

  // #6880: a final slice that follows .github/pull_request_template.md keeps its Follow-ups
  // comment ("…, the next slice."), and a last slice calls itself "the remaining" work. Neither
  // states work still to build, so neither may cancel the #6014 fix on its main path.
  it("does not relay when the closing PR is the real template plus Closes #N (#6880)", () => {
    const template = readFileSync(".github/pull_request_template.md", "utf8");
    const body = template.replace(/^-\s*$/m, "- Closes #5214 — slice 2, the last one.");
    expect(body).toContain("the next slice");

    expect(finalSliceBy(issue5214([prRef({ body })]))).toBe(6012);
  });

  it.each([
    "- Closes #5214 — slice 2, the remaining 8 files.",
    "- Closes #5214 — the remainder of the plan.",
    "- Closes #5214 — what remained after slice 1: the 8 `.claude/` files.",
  ])("does not relay when a final slice calls itself the remaining work: %s", (body) => {
    expect(finalSliceBy(issue5214([prRef({ body })]))).toBe(6012);
  });

  it("does not count a pickup-style 'remaining' in a later comment as work left (#6880)", () => {
    const issue = issue5214([
      prRef(),
      comment("2026-10-26T10:05:00Z", "Shipped the remaining 8 files in #6012."),
    ]);

    expect(finalSliceBy(issue)).toBe(6012);
  });

  it.each([
    "- Closes #5214\n\n## Follow-ups\n\n- Remaining: the stop-limit leg.",
    "- Closes #5214\n- The stop-limit leg remains to be built.",
    "- Closes #5214\n- Slice 3 is left: the stop-limit leg.",
    "- Closes #5214\n- Still to build: the stop-limit leg.",
  ])("still relays when the closing PR's body names work still to build: %s", (body) => {
    expect(finalSliceBy(issue5214([prRef({ body })]))).toBeNull();
  });

  // #8370: #8310 said "Part of #8256 (slice 1 of 2)" in its Summary and quoted "`Closes #8256`"
  // in a Follow-ups line; GitHub closed #8256 from the squash commit, and the relay read the
  // keyword as "this was the last slice" and cleared `next-slice` instead of re-filing slice 2.
  it("relays when the closing PR also says Part of the issue — it declared itself non-final (#8370)", () => {
    const body =
      "## Summary\n\n- Part of #5214 (slice 1 of 2): the workflow files.\n\n<details>\n\n" +
      "### Follow-ups\n\n- slice 2: the script (writes `Closes #5214` when every row is answered)\n</details>\n";
    const issue = issue5214([prRef({ body })]);

    expect(finalSliceBy(issue)).toBeNull();
    expect(only(routeRelay({ closedWithRemainder: [issue] })).kind).toBe("relay-remainder");
  });

  it("still reads a final slice that also says `slice 2 of #n` as the remainder landing", () => {
    const body = "- Closes #5214 — slice 2 of #5214, the last one.";
    expect(finalSliceBy(issue5214([prRef({ body })]))).toBe(6012);
  });

  it("relays when the PR only says Part of — an early slice never closes the issue", () => {
    const issue = issue5214([prRef({ body: "- Part of #5214 — slice 1." })]);

    expect(routeRelay({ closedWithRemainder: [issue] })).toHaveLength(1);
  });

  it("relays when the PR never merged, or merged long before a later manual close", () => {
    const unmerged = issue5214([prRef({ mergedAt: null })]);
    const stale = issue5214([prRef()], "2026-10-27T09:00:00Z");

    expect(finalSliceBy(unmerged)).toBeNull();
    expect(finalSliceBy(stale)).toBeNull();
  });

  it("reads the timeline only for an issue every cheaper rule would relay", () => {
    const asked: string[] = [];
    const read = (path: string) => {
      asked.push(path);
      if (path.includes("/timeline")) return [prRef()];
      return [
        {
          number: 5214,
          title: "a",
          labels: [{ name: "next-slice" }],
          closed_at: "2026-10-26T10:01:42Z",
          state_reason: "completed",
        },
        {
          number: 716,
          title: "old",
          labels: [{ name: "next-slice" }],
          closed_at: "2026-09-01T00:00:00Z",
          state_reason: "completed",
        },
      ];
    };

    const rows = gatherRelayDeps({ read, labels: ["next-slice"] });

    expect(asked).toEqual(["issues?state=closed&labels=next-slice", "issues/5214/timeline"]);
    expect(routeRelay({ closedWithRemainder: rows }).map((i) => i.kind)).toEqual([
      "relay-clear-built",
    ]);
  });
});

// #6888 (2026-11-05, pre-merge reviewer replay on #6222): an exemption decided above left the
// remainder label on the issue, and only a relay ever took it off. So every later push listed the
// issue again and paged its timeline again — one more core-bucket read per exemption, forever, and
// one more uncaught throw point for the whole gather. These run whole ticks against a fake GitHub
// whose labels change when the router writes, which is the only way the second tick can see what
// the first one did.
describe("relay — an exempted final slice is read once, not every push", () => {
  const prRow = {
    event: "cross-referenced",
    created_at: "2026-10-26T10:00:52Z",
    source: {
      issue: {
        number: 6012,
        body: "## Summary\n\n- Closes #5214 — slice 2, the 8 `.claude/` files.",
        pull_request: { merged_at: "2026-10-26T10:01:41Z" },
      },
    },
  };

  /** One closed issue on a fake GitHub: `read` serves the label query and the timeline from the
   *  issue's current labels, and `run` applies a `--remove-label` to them. The default timeline is
   *  #5214's: #6012 merged with `Closes #5214` a second before it closed. */
  const fakeGitHub = (labels: string[], timeline: readonly Record<string, unknown>[] = [prRow]) => {
    const state = { labels: [...labels], reads: [] as string[], writes: [] as string[][] };
    const read = (path: string) => {
      state.reads.push(path);
      if (path.includes("/timeline")) return timeline;
      const wanted = decodeURIComponent(/labels=([^&]+)/.exec(path)?.[1] ?? "");
      if (!state.labels.includes(wanted)) return [];
      return [
        {
          number: 5214,
          title: "Move the agent files",
          labels: state.labels.map((name) => ({ name })),
          closed_at: "2026-10-26T10:01:42Z",
          state_reason: "completed",
          state: "closed",
        },
      ];
    };
    const run = (_cmd: string, args: readonly string[]) => {
      state.writes.push([...args]);
      for (let at = args.indexOf("--remove-label"); at >= 0; ) {
        const gone = String(args[at + 1]).split(",");
        state.labels = state.labels.filter((l) => !gone.includes(l));
        at = args.indexOf("--remove-label", at + 1);
      }
      return "https://github.com/ejclark/skynet-capital/issues/9003";
    };
    const tick = () => {
      const intents = routeRelay({ closedWithRemainder: gatherRelayDeps({ read }) });
      const readIssue = () => ({ labels: state.labels.map((name) => ({ name })) });
      for (const intent of intents)
        executeRelay(intent, { run, ensure: noUpsert, read: readIssue });
      return intents;
    };
    return { state, tick };
  };
  const timelineReads = (reads: readonly string[]) => reads.filter((p) => p.endsWith("/timeline"));

  it("reads no timeline on the next tick for an issue it exempted on this one", () => {
    const gh = fakeGitHub(["enhancement", "next-slice"]);

    gh.tick();
    const afterFirst = gh.state.reads.length;
    gh.tick();

    expect(timelineReads(gh.state.reads.slice(0, afterFirst))).toEqual(["issues/5214/timeline"]);
    expect(timelineReads(gh.state.reads.slice(afterFirst))).toEqual([]);
  });

  it("clears every remainder label the issue carried, and files no relay issue", () => {
    const gh = fakeGitHub(["enhancement", "next-slice", "needs-session"]);

    const intents = gh.tick();

    expect(gh.state.labels).toEqual(["enhancement"]);
    expect(gh.state.writes.some((a) => a[1] === "create")).toBe(false);
    expect(only(intents).source).toBe(5214);
  });

  it("says on the issue which PR built the remainder, so the label's removal has a record", () => {
    const gh = fakeGitHub(["enhancement", "next-slice"]);

    gh.tick();

    const comment = gh.state.writes.find((a) => a[1] === "comment");
    const body = String(comment?.[(comment?.indexOf("--body") ?? -2) + 1]);
    expect(body).toContain("#6012");
    expect(body).toContain("`next-slice`");
  });

  it("still files the relay, and only the relay, for a remainder nobody built", () => {
    const gh = fakeGitHub(["enhancement", "next-slice"], []);

    expect(only(gh.tick()).kind).toBe("relay-remainder");
  });
});

// #9020 (2026-12-07). #8192, a `needs-session` hand-off, was closed as completed at 16:34:32Z with
// "**Already shipped:** #8129 merged 2026-11-24 as 0be1f7682". Two sweeps planned its relay from
// reads taken before either wrote, and filed it twice: #9013 at 16:36:39 and #9014 at 16:36:43, the
// second two seconds after the first had already taken the label off. Both were empty.
describe("relay — the #8192 close, replayed (#9020)", () => {
  const closedAt = "2026-12-07T16:34:32Z";
  const shippedNote = {
    event: "commented",
    created_at: "2026-12-07T16:34:33Z",
    author_association: "OWNER",
    body: "**Already shipped:** #8129 merged 2026-11-24 as 0be1f7682. It includes `plan-scorecard.mjs` and its spec. A clear-path judge found nothing left to build.",
  } satisfies TimelineRow;
  const closeRow = { event: "closed", created_at: closedAt } satisfies TimelineRow;
  const issue8192 = (timeline: readonly TimelineRow[]) =>
    closed({
      number: 8192,
      title: "[conflict] #8129: fix(study): the cross-feature round",
      labels: ["feedback", "needs-session"],
      closedAt,
      timeline: [...timeline],
    });

  /** #8192 on a fake GitHub that two sweeps share. `read` serves the label query and the timeline;
   *  `readIssue` is the executor's re-read; `run` files issues and removes labels; `lease` is a
   *  compare-and-set over one in-memory set, like the ref `claimHandoff` creates. */
  const sharedGitHub = (timeline: readonly Record<string, unknown>[]) => {
    const state = {
      labels: ["feedback", "needs-session"],
      filed: [] as string[],
      held: new Set<string>(),
    };
    const read = (path: string): readonly Record<string, unknown>[] => {
      if (path.includes("/timeline")) return timeline;
      const wanted = decodeURIComponent(/labels=([^&]+)/.exec(path)?.[1] ?? "");
      if (!state.labels.includes(wanted)) return [];
      return [
        {
          number: 8192,
          title: "[conflict] #8129: fix(study): the cross-feature round",
          labels: state.labels.map((name) => ({ name })),
          closed_at: closedAt,
          state_reason: "completed",
          state: "closed",
        },
      ];
    };
    const readIssue = () => ({ labels: state.labels.map((name) => ({ name })) });
    const run = (_cmd: string, args: readonly string[]) => {
      if (args[1] === "create") state.filed.push(String(args[args.indexOf("--title") + 1]));
      const at = args.indexOf("--remove-label");
      if (at >= 0) state.labels = state.labels.filter((l) => l !== args[at + 1]);
      return `https://github.com/ejclark/skynet-capital/issues/${9013 + state.filed.length - 1}`;
    };
    const lease = {
      claim: (slug: string) => {
        if (state.held.has(slug)) return { claimed: false, reason: "held by another sweep" };
        state.held.add(slug);
        return { claimed: true };
      },
      release: (slug: string) => {
        state.held.delete(slug);
      },
    };
    const plan = () => routeRelay({ closedWithRemainder: gatherRelayDeps({ read }) });
    const execute = (intents: ReturnType<typeof plan>) =>
      intents.map((i) => executeRelay(i, { run, ensure: noUpsert, read: readIssue, lease }));
    return { state, plan, execute, lease };
  };

  it("files one relay, not two, when two sweeps plan from the same read", () => {
    const gh = sharedGitHub([closeRow]);

    const first = gh.plan();
    const second = gh.plan();
    gh.execute(first);
    const lines = gh.execute(second);

    expect(gh.state.filed).toHaveLength(1);
    expect(lines.join("\n")).toMatch(/another sweep already relayed/);
  });

  it("files nothing from a sweep that runs while another holds the issue's lease", () => {
    const gh = sharedGitHub([closeRow]);
    gh.lease.claim("ask-8192");

    const lines = gh.execute(gh.plan());

    expect(gh.state.filed).toEqual([]);
    expect(gh.state.labels).toContain("needs-session");
    expect(lines.join("\n")).toMatch(/another sweep holds/);
  });

  it("files no relay at all when the closing comment says it already shipped", () => {
    const gh = sharedGitHub([closeRow, shippedNote]);

    const intents = gh.plan();
    gh.execute(intents);
    gh.execute(gh.plan());

    expect(gh.state.filed).toEqual([]);
    expect(intents.map((i) => i.kind)).toEqual(["relay-clear-built"]);
    expect(gh.state.labels).toEqual(["feedback"]);
  });

  it("names what shipped it, from the closing comment", () => {
    const issue = issue8192([closeRow, shippedNote]);

    expect(shippedCloseCites(issue)).toBe("#8129");
    expect(notRelayableReason(issue)).toMatch(/already shipped, citing #8129/);
    const intent = only(routeRelay({ closedWithRemainder: [issue] }));
    expect(intent.kind === "relay-clear-built" && intent.builtBy).toBe(null);
    expect(intent.kind === "relay-clear-built" && intent.sourceComment).toContain("#8129");
  });

  it("reads a commit sha as the citation too", () => {
    const note = { ...shippedNote, body: "Already shipped as 0be1f7682 on main." };

    expect(shippedCloseCites(issue8192([closeRow, note]))).toBe("0be1f7682");
  });

  it("still relays when the shipped comment cites nothing", () => {
    const note = { ...shippedNote, body: "Already shipped, closing." };

    expect(shippedCloseCites(issue8192([closeRow, note]))).toBe(null);
  });

  it("still relays when the shipped comment also names work left", () => {
    const note = { ...shippedNote, body: "Shipped in #9001. Next slice: the stop-limit leg." };

    expect(only(routeRelay({ closedWithRemainder: [issue8192([closeRow, note])] })).kind).toBe(
      "relay-remainder",
    );
  });

  it("does not take a stranger's word that it shipped — the repo is public", () => {
    const note = { ...shippedNote, author_association: "NONE" };

    expect(shippedCloseCites(issue8192([closeRow, note]))).toBe(null);
  });

  it("does not count a shipped comment written long before or after the close", () => {
    const early = { ...shippedNote, created_at: "2026-12-07T15:00:00Z" };
    const late = { ...shippedNote, created_at: "2026-12-07T18:00:00Z" };

    expect(shippedCloseCites(issue8192([early, closeRow, late]))).toBe(null);
  });

  it("does not read its own relay receipt as a shipped close", () => {
    const receipt = {
      ...shippedNote,
      user: { type: "Bot" },
      body: "🧹 **Remainder label cleared** — #8192 was closed with a comment saying the work already shipped (#8129).",
    };

    expect(shippedCloseCites(issue8192([closeRow, receipt]))).toBe(null);
  });
});

// #9144 (2026-12-08). #9093 read "shipped in #N" as nothing left unless that same comment matched
// the remainder pattern, and the pattern missed how the lanes actually word a sliced close: "one
// slice remains", "slices 2 and 3 remain", "is the next pickup". #784's bot comment ("slice 4
// shipped as #4487, one slice remains … slice 5 (#4274) is the next pickup") would have cleared
// `next-slice` and posted "nothing to relay". And a remainder said in a second comment was never read.
describe("relay — a shipped close that names slices still to come (#9144)", () => {
  const closedAt = "2026-12-08T10:00:00Z";
  const closeRow = { event: "closed", created_at: closedAt } satisfies TimelineRow;
  const note = (body: string, created_at = "2026-12-08T10:00:01Z") =>
    ({ event: "commented", created_at, author_association: "OWNER", body }) satisfies TimelineRow;
  const sliced = (timeline: readonly TimelineRow[]) =>
    closed({
      number: 784,
      title: "Activity: unify on #1211's event bus, not three ad hoc widgets",
      labels: ["plan", "next-slice"],
      closedAt,
      timeline: [...timeline],
    });
  const kindFor = (timeline: readonly TimelineRow[]) =>
    only(routeRelay({ closedWithRemainder: [sliced(timeline)] })).kind;

  const wordings = [
    "Slice 4 shipped as #4487, one slice remains: slice 5 (#4274) is the next pickup.",
    "Shipped in #9001, slices remain.",
    "Slice 1 shipped in #9001; slices 2 and 3 remain.",
    "Slice 2 landed as #9001 — two slices remaining.",
    "Slice 2 shipped in #9001. **Next pickup:** slice 3, the stop leg.",
    "Shipped in #9001; next slice: the stop-limit leg.",
  ];

  it.each(wordings)("relays %j", (body) => {
    expect(shippedCloseCites(sliced([closeRow, note(body)]))).toBe(null);
    expect(kindFor([closeRow, note(body)])).toBe("relay-remainder");
  });

  it("relays a 'Next slice:' comment that follows a 'Shipped in #N' one", () => {
    const shipped = note("Shipped in #9001.");
    const next = note("Next slice: the stop-limit leg.", "2026-12-08T10:00:30Z");

    expect(kindFor([closeRow, shipped, next])).toBe("relay-remainder");
    expect(kindFor([next, closeRow, shipped])).toBe("relay-remainder");
  });

  it("still clears a close that says only 'shipped in #N' (#9093 kept)", () => {
    expect(shippedCloseCites(sliced([closeRow, note("Shipped in #9001.")]))).toBe("#9001");
    expect(kindFor([closeRow, note("Shipped in #9001. Next pickup: none.")])).toBe(
      "relay-clear-built",
    );
  });

  it("does not read a final slice's 'the remaining 8 files' as slices left (#6880 kept)", () => {
    const body = "Shipped in #9001 — slice 2, the remaining 8 files.";

    expect(kindFor([closeRow, note(body)])).toBe("relay-clear-built");
  });

  it("does not let a stranger's remainder comment veto a member's shipped close", () => {
    const shipped = note("Shipped in #9001.");
    const stranger = { ...note("Next slice: everything."), author_association: "NONE" };

    expect(kindFor([closeRow, shipped, stranger])).toBe("relay-clear-built");
  });
});

// #9204 (2026-12-09). Even after #9151, a close escaped only when the remainder deny-list matched,
// and the shipped side matched any "shipped as|in|by|with" anywhere: negated ("not shipped as"),
// or said of one slice ("Slice 1 landed as #N"). #3811 closed at 02:28:53Z still carrying
// `next-slice`; the bot's slice report four minutes later read as a whole-issue ship and cited
// #4502, and slices 3+ were real (built later, the plan closed 10-26 via #6029). The rows below are
// #3811's trusted comments in that window, verbatim but for the long tail of the report.
describe("relay — a shipped phrase that is negated or about one slice (#9204)", () => {
  const closedAt = "2026-10-03T02:28:53Z";
  const closeRow = { event: "closed", created_at: closedAt } satisfies TimelineRow;
  const bot = (created_at: string, body: string) =>
    ({
      event: "commented",
      created_at,
      author_association: "CONTRIBUTOR",
      user: { type: "Bot" },
      body,
    }) satisfies TimelineRow;
  const owner = (body: string) =>
    ({
      event: "commented",
      created_at: "2026-10-03T02:28:54Z",
      author_association: "OWNER",
      body,
    }) satisfies TimelineRow;
  const issue3811 = (timeline: readonly TimelineRow[]) =>
    closed({
      number: 3811,
      title: "Sector coverage: which sectors do we actually cover?",
      labels: ["plan", "next-slice"],
      closedAt,
      timeline: [...timeline],
    });
  const kindFor = (timeline: readonly TimelineRow[]) =>
    only(routeRelay({ closedWithRemainder: [issue3811(timeline)] })).kind;

  const release = bot(
    "2026-10-03T02:30:33Z",
    ":tada: This issue has been resolved in version 1.647.0 :tada:\n\nThe release is available on [GitHub release](https://github.com/ejclark/skynet-capital/releases/tag/v1.647.0)",
  );
  const sliceReport = bot(
    "2026-10-03T02:32:17Z",
    [
      "**Slice 2 shipped — five shapes are drawn, and the one thing left is yours: name one.**",
      "",
      "- **#4502** opens `docs/design/lofi/sector-coverage.html` into the tree: shapes **A–E** at 390 and 1280, with real values from `coverageBySector()` and a red pass per shape.",
      "- **#4496 merged** on the way through. It was still open and **red** when this session started, not shipped as the block had recorded — the R&D known-good screenshot was stale twice over. Re-shot, full e2e green. The block's slice table is corrected.",
      "",
      "**`needs-eric` is back on, for exactly one thing.** Slice 3 builds the placed shape, so it cannot start until a shape is placed.",
    ].join("\n"),
  );

  it("relays #3811's real close: a negated 'not shipped as' and a slice report are not a ship", () => {
    const timeline = [closeRow, release, sliceReport];

    expect(shippedCloseCites(issue3811(timeline))).toBe(null);
    expect(kindFor(timeline)).toBe("relay-remainder");
  });

  it.each([
    "never shipped in #9001, the PR was reverted",
    "Slice 1 landed as #9001; the stop leg comes in a follow-up",
    "Shipped in #9001. Slice 3 is blocked on #9002",
    "It hasn't shipped in #9001 yet.",
    "Shipped in #9001, not the final slice.",
    // #9301 (2026-12-11): emphasis around the negation, and a word or two between it and the
    // claim, each read as a whole-issue ship and cleared the remainder.
    "**Not** shipped in #9001; the PR was reverted.",
    "It was _never_ shipped in #9001.",
    "#9001 was **not** shipped as planned.",
    "It was not in fact shipped in #9001.",
    "It didn't get shipped in #9001.",
    "It didn’t get shipped in #9001.",
    "None of it shipped in #9001.",
    "Nothing has shipped in #9001 yet.",
    // #9389 (2026-12-13): a bare determiner "no" or "neither" read as a whole-issue ship.
    "No part of it shipped in #9001.",
    "No PR has shipped in #9001 yet.",
    "Neither leg shipped in #9001.",
  ])("relays %j", (body) => {
    const timeline = [closeRow, owner(body)];

    expect(shippedCloseCites(issue3811(timeline))).toBe(null);
    expect(kindFor(timeline)).toBe("relay-remainder");
  });

  it.each([
    ["Slice 3 (final) shipped in #9001.", "#9001"],
    ["Shipped in #9001, the final slice.", "#9001"],
    ["Slice 2 landed as #9001. Nothing left to build.", "#9001"],
    ["Slice 2 shipped in #9001. Next pickup: none.", "#9001"],
    ["#9001 already shipped; closing.", "#9001"],
    ["Not a regression. Already shipped in #9001.", "#9001"],
    // #9301: a negation only turns the claim around when it sits close to it, in the same clause.
    ["Not reverted, **shipped in #9001**.", "#9001"],
    ["Nothing left to do: shipped in #9001.", "#9001"],
    ["Not reverted but shipped in #9001.", "#9001"],
    ["No regressions, shipped in #9001.", "#9001"],
    ["No, it shipped in #9001.", "#9001"],
    ["**Already shipped:** #9001 merged 2026-11-24.", "#9001"],
  ])("still clears %j, citing the PR the claim names", (body, cite) => {
    const timeline = [closeRow, owner(body)];

    expect(shippedCloseCites(issue3811(timeline))).toBe(cite);
    expect(kindFor(timeline)).toBe("relay-clear-built");
  });

  it("cites the PR the claim names, not the first one the comment mentions", () => {
    const body = "Superseded #8000. Shipped in #9001.";

    expect(shippedCloseCites(issue3811([closeRow, owner(body)]))).toBe("#9001");
  });
});

// #9302 (2026-12-11). #9204 read a close as sliced only when a comment said the word "slice", and
// the remainder list had no "follow-up" or "blocked on". So #9204's own two relay wordings, with the
// word slice taken out or swapped for "part"/"phase", still cleared `next-slice` (post-merge audit
// of #9249). A numbered part or phase now counts as a slice, and a leg deferred to a follow-up or
// blocked on another issue counts as work left.
describe("relay — a slice report worded without the word slice (#9302)", () => {
  const closedAt = "2026-12-11T10:00:00Z";
  const closeRow = { event: "closed", created_at: closedAt } satisfies TimelineRow;
  const owner = (body: string) =>
    ({
      event: "commented",
      created_at: "2026-12-11T10:00:01Z",
      author_association: "OWNER",
      body,
    }) satisfies TimelineRow;
  const planIssue = (timeline: readonly TimelineRow[]) =>
    closed({
      number: 9001,
      title: "Stop-limit orders: the buy leg, then the stop leg",
      labels: ["plan", "next-slice"],
      closedAt,
      timeline: [...timeline],
    });
  const kindFor = (timeline: readonly TimelineRow[]) =>
    only(routeRelay({ closedWithRemainder: [planIssue(timeline)] })).kind;

  it.each([
    "Part 1 landed as #9001; the stop leg comes in a follow-up.",
    "Landed as #9001; the stop leg comes in a follow-up.",
    "Phase 1 shipped in #9001. Phase 2 is blocked on #9002.",
    "Phase 1 shipped in #9001.",
    "Shipped in #9001; the stop leg is deferred to a follow-up.",
    "Shipped in #9001. The stop leg is still blocked by #9002.",
  ])("relays %j", (body) => {
    const timeline = [closeRow, owner(body)];

    expect(shippedCloseCites(planIssue(timeline))).toBe(null);
    expect(kindFor(timeline)).toBe("relay-remainder");
  });

  it.each([
    "Phase 3 (final) shipped in #9001.",
    "Part 2 of 2 landed as #9001.",
    "Shipped in #9001, the last phase.",
    "Shipped in #9001, a follow-up to #8990. Nothing left to build.",
    "Shipped in #9001. Follow-ups: none.",
  ])("still clears %j", (body) => {
    const timeline = [closeRow, owner(body)];

    expect(shippedCloseCites(planIssue(timeline))).toBe("#9001");
    expect(kindFor(timeline)).toBe("relay-clear-built");
  });

  // #9388 (2026-12-13, post-merge audit of #9350). #9302 also let FINAL_SLICE's first form read an
  // unnumbered "final part" or "last phase", so in a sliced close any sentence using those plain
  // words was taken for the last slice, and each of these cleared `next-slice` with work left.
  it.each([
    "Slice 2 landed in #9001, with the final part still open.",
    "The last part of slice 1 landed in #9001.",
    "Slice 1 shipped in #9001, ahead of the final phase.",
    "Shipped in #9001, the final part of slice 1.",
  ])("relays a sliced close that only says %j", (body) => {
    const timeline = [closeRow, owner(body)];

    expect(shippedCloseCites(planIssue(timeline))).toBe(null);
    expect(kindFor(timeline)).toBe("relay-remainder");
  });

  it.each(["Slice 3, the final slice, shipped in #9001.", "Phase 2 of 2 shipped in #9001."])(
    "still clears a sliced close that says %j",
    (body) => {
      const timeline = [closeRow, owner(body)];

      expect(shippedCloseCites(planIssue(timeline))).toBe("#9001");
      expect(kindFor(timeline)).toBe("relay-clear-built");
    },
  );
});
