import { readFileSync } from "node:fs";
import { describe, expect, it } from "@rstest/core";
import { type Reply, runWorkflow } from "../support/run-workflow";

// The audit's last step: what it confirmed becoming a proposed spec, gate line or reviewer line. Which
// causes earn a proposal is decided in the script, so these drive it with a stubbed grouper and read
// what comes back. Whether a real agent groups findings well is only shown by a real run.
const finding = (summary: string) => ({
  severity: "high",
  file: `${summary}.ts`,
  summary,
  failure_scenario: "f",
});

const proposal = {
  kind: "spec",
  target: "tests/arch/x.spec.ts",
  line: "assert the exit status",
  why: "would have failed on both",
};

function replyWith(findings: ReturnType<typeof finding>[], causes: unknown): Reply {
  return (_prompt, { label }) => {
    if (label === "work-mode")
      return { found: true, dispatch: true, position: "normal", grindWidth: 200 };
    if (label === "dead agents") return { left: [] };
    if (label === "prevention") return causes;
    if (label?.startsWith("triage")) return { merged: true, files: ["x.ts"], protected: false };
    if (label?.startsWith("review")) return { merged: true, findings };
    return { refuted: false, evidence: "e" };
  };
}

const audit = (findings: ReturnType<typeof finding>[], causes: unknown) =>
  runWorkflow("post-merge-audit", { prs: [6501] }, replyWith(findings, causes));
const asked = (calls: { prompt: string; opts: { label?: string } }[]) =>
  calls.find((c) => c.opts.label === "prevention");

type Prevention = {
  proposals: { cause: string; findings: { summary: string }[]; lesson?: string }[];
  otherCauses: string[];
  notRun?: string;
};
const prevention = (result: unknown) => (result as { prevention: Prevention }).prevention;

// The three causes the 2026-11-01 audit grouped its findings under. Each is one sentence in each place
// a reviewer reads, so the wording is pinned loosely: a rephrase is fine, losing the question is not.
const REVIEWER_QUESTIONS = [
  /name the signal .*real effect it claims.*signal can be true while the effect is not/i,
  /when it fails or its window holds no sample.*all-clear answer/i,
  /new way to close, park, label or exempt.*grep every reader.*what each now sees/i,
];
const flat = (text: string) => text.replace(/\s+/g, " ");

describe("the questions every correctness reviewer is asked", () => {
  it("reach the audit's reviewer, under its warning that zero findings is normal", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    for (const question of REVIEWER_QUESTIONS) expect(prompt).toMatch(question);
    expect(prompt).toContain("CORRECTNESS ONLY");
    expect(prompt).toContain("Zero findings is a normal answer");
  });

  it.each([".claude/agents/reviewer.md", "docs/review/lenses/adversarial.md"])(
    "are in %s",
    (path) => {
      const text = flat(readFileSync(path, "utf8"));
      for (const question of REVIEWER_QUESTIONS) expect(text).toMatch(question);
    },
  );

  // A read that succeeds and returns rows can still reach only part of what its claim covers, so the
  // failed-or-empty question clears it: #6569 counted assignments from threads still held, #6610 read
  // only the laptop's transcripts. It extends the read sentence in the prompt and reviewer.md only;
  // the adversarial lens sits at its 4,000-character budget.
  const REACH_CLAUSE =
    /all-clear answer\..*Also name what the claim covers and what the read can reach.*filter, a current-state query or a hard-coded path leaves part of the claim unread/i;

  it("ask the audit's reviewer whether a read reaches everything its claim covers", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(REACH_CLAUSE);
  });

  it("ask the reviewer agent whether a read reaches everything its claim covers", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(REACH_CLAUSE);
  });

  // A read that has not answered yet reads like a definite "no": #8328 showed a seated member "no seat"
  // while the board read was still loading, #8329 said "names no stock" for a symbol missing from a
  // directory that was never complete, and #8310 reported a failed orders read as "cleaned up". It
  // extends the read sentence in the prompt, reviewer.md and REVIEW.md; the adversarial lens sits at
  // its 4,000-character budget.
  const UNKNOWN_READ = /all-clear answer\..*still loading.*missing from a list.*definite negative/i;

  it("ask the audit's reviewer what a pending read or a missing key reads as", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(UNKNOWN_READ);
  });

  it.each([".claude/agents/reviewer.md", "docs/review/REVIEW.md"])(
    "ask the same of a pending read or a missing key in %s",
    (path) => {
      expect(flat(readFileSync(path, "utf8"))).toMatch(UNKNOWN_READ);
    },
  );

  // A PR's own words can say a missing input claims nothing while the repo already says unknown:
  // #9024's spec pinned "nothing reported claims nothing", which the poll wire's own comment and
  // the Bots screen read as not reported (#9084), and #9075 read all-declined sub-issues as "nothing
  // built" past the merged slice PRs and the state block (#9082). The sentence sits right after the
  // pending-read one, so the two read as one question. Its replay (D24, D25, 2026-12-07) showed no
  // lift: the prompt without it already caught both. Remove this clause (and these two specs) if the
  // next three post-merge audit records on #4153 after 2026-12-07 show no confirmed finding of this
  // shape that the PR's pre-merge review missed.
  const NONE_CLAIM =
    /definite negative.*says a missing, unreported or empty input claims nothing.*grep the repo for its own rule on that input.*read every other source of the same fact.*says unknown or the opposite/i;

  it("ask the audit's reviewer to check a 'claims nothing' sentence against the repo's own rule", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(NONE_CLAIM);
  });

  it("ask the reviewer agent the same of a 'claims nothing' sentence", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(NONE_CLAIM);
  });

  // A notice can pass its own test and still never reach a person: #8345's read-failed sentence sat
  // behind a card that returns null with no option rows, and #8293's rate note was spent on a call
  // piped to /dev/null. Walking the failing input to the line shows both (#8395).
  const UNSEEN_NOTICE =
    /every message, log line, sentence or card .* so a person can see a failure.*walk the failing input from its real entry point.*earlier guard, filter or early return stops first.*discards the output/i;

  it("ask the audit's reviewer whether a new failure notice can reach a person", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(UNSEEN_NOTICE);
  });

  it("ask the reviewer agent the same of a new failure notice", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(UNSEEN_NOTICE);
  });

  // A path handed over by another tool can arrive absolute, with a `:line` suffix, or root- or
  // src-relative, and a raw string compare against one form reads every other as "not found": the
  // replay scorer missed a correct catch, cleanup-next missed an open PR's file. Remove this clause
  // (and these two specs) if the next three post-merge audit records on #4153 after 2026-12-07 show
  // no confirmed finding of this shape, or more refuted findings of it than confirmed ones.
  const PATH_FORMS =
    /leaves part of the claim unread\. When the read compares or looks up a path that came from another tool, a scan or an agent, name every form it can arrive in \(absolute, root- or src-relative, with a `?:line`? suffix\) and the fixture case for each.*any form that falls through to no match/i;

  it("ask the audit's reviewer to name every form a path from another tool can arrive in", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(PATH_FORMS);
    expect(prompt.match(/name every form it can arrive in/g)).toHaveLength(1);
  });

  it("ask the reviewer agent the same of a path from another tool, once", () => {
    const text = flat(readFileSync(".claude/agents/reviewer.md", "utf8"));
    expect(text).toMatch(PATH_FORMS);
    expect(text.match(/name every form it can arrive in/g)).toHaveLength(1);
  });

  // A done-or-in-flight marker with no re-open path and no age limit blocks its item forever while
  // every run stays green: a shelved ask dropped on a re-ask, an open PR holding a slot unaged.
  const STALE_MARKER =
    /already done or in flight.*what re-opens it when the new request differs.*how long a stalled one can hold the slot.*neither a re-open path nor an age limit/i;

  it("ask the audit's reviewer what re-opens an already-handled marker and when it ages out", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(STALE_MARKER);
  });

  it("ask the reviewer agent the same", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(STALE_MARKER);
  });

  // A status word built from some of the inputs that decide the real state says something false, and a
  // flag a member's ask sets with no age limit outlives the ask (#9006): #8924's menu row read
  // "● Trading" past watch-only and the breaker that the same /api/settings payload carried, and
  // #8952's inFiling never checked that an answer landed, so a failed ask emptied a row indefinitely.
  const PARTIAL_INPUTS =
    /wrong state\. For that state, and any mode or flag a branch keys on, also list every stored input the real behaviour depends on.*fleet hold, watch-only, stop-opening, the breaker.*whether an answer landed and how old the ask is.*same `?\/api`? payload and the screen that owns the record.*each input the derivation ignores/i;
  const MEMBER_FLAG_AGE =
    /neither a re-open path nor an age limit\. A flag stored per member needs an age limit or a release that does not wait on the member typing again/i;

  it("ask the audit's reviewer which inputs a status word ignores, and when a member's flag ages out", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(PARTIAL_INPUTS);
    expect(prompt).toMatch(MEMBER_FLAG_AGE);
  });

  it("ask the reviewer agent both too", () => {
    const reviewer = flat(readFileSync(".claude/agents/reviewer.md", "utf8"));
    expect(reviewer).toMatch(PARTIAL_INPUTS);
    expect(reviewer).toMatch(MEMBER_FLAG_AGE);
  });

  // A card or offered move can state a filed, sent or linked fact from what the client happens to
  // hold rather than from what the server decided (#9070): #8922's card read "never sent" whenever its
  // buttons were hidden while the stamp was written only after the filing's closing beats, #8949's
  // dock offered "Add to issue #N" on the chat flag where the server's canUseDesk needs a linked
  // account, and its justFiled stopped at a member line said before the Submit tap. The clause
  // extends PARTIAL_INPUTS rather than sitting beside it, so the two read as one question. Remove it
  // (and these two specs) if the next three post-merge audit records on #4153 after 2026-12-07 show
  // no confirmed finding of this shape that the PR's pre-merge review missed.
  const CLIENT_STAND_IN =
    /each input the derivation ignores\. For every label, stamp, sentence or offered move the client shows.*stored or server-decided fact it asserts and the one place that decides it.*client reads a stand-in.*each state where the stand-in and the fact can differ.*turn in flight.*no linked account.*reload mid-write.*member saying something before the tap/i;

  it("ask the audit's reviewer what decides a state the client shows, and when its stand-in differs", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(CLIENT_STAND_IN);
  });

  it("ask the reviewer agent the same of a state the client shows", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(CLIENT_STAND_IN);
  });

  // Code that cuts or matches free text, checked only on samples its author wrote, ships the shapes it
  // mangles: #8540's headline cut inside a quote, #8543 read a table cell the filer no longer writes,
  // and #8568's trigger came back null on a sentence neither sibling pattern matched.
  const FREE_TEXT =
    /is not that proof\. When it cuts, matches or reads text that an issue, a filing or another script supplies.*at least 20 real samples.*call the writer, never paste its old shape.*ends mid-quote, bracket or code span.*finds none of the shapes the writer now writes.*no null check where sibling patterns can disagree/i;

  it("ask the audit's reviewer to run free-text code over real samples and the writer's current output", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(FREE_TEXT);
  });

  it("ask the reviewer agent the same of free-text code", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(FREE_TEXT);
  });

  // A rule loosened for the one caller a task names still answers every other caller: #7724's relaxed
  // ack rule also ran on page open, and #7714's new `unchecked` rows fed a `notRun` read as "re-run".
  const SHARED_RULE =
    /relaxes a condition in a predicate several callers share.*new kind or value to a shared flag, enum or marker.*every caller and reader of it, not only the one the task names.*input the task never mentioned/i;

  it("ask the audit's reviewer what every caller of a loosened shared rule now returns", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(SHARED_RULE);
  });

  it("ask the reviewer agent the same of a loosened shared rule", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(SHARED_RULE);
  });

  // The twin of a loosened rule: a guard added on one path leaves the others open (#9068; LESSONS
  // 2026-09-03). #8939 guarded the price cells but not the strike tap or the Side control. #8963
  // deepened the clone inside the board step, but `platter adopt` on an open platter merges main in
  // an earlier step, still shallow. #8962 fixed each window but not the roll-up above them. #8921
  // added a new reader that skipped the assigned case `scoreTakenQuest` already refuses (the broker
  // lifecycle sentence covers that one too). The sentence extends the shared-rule one in the prompt
  // and reviewer.md; REVIEW.md, which every code PR gets before merge, carries a short fourth
  // question (the adversarial lens sits at its budget). Remove all three (and these specs) if the
  // next three post-merge audit records on #4153 after 2026-12-07 still confirm a finding of this
  // shape on a PR whose pre-merge review read REVIEW.md with the fourth question: then it catches
  // nothing before merge, and the audit sentence alone was never the gap.
  const ONE_PATH_GUARD =
    /input the task never mentioned\. The twin: .*adds a guard, fix or refusal on one path to a state.*or adds a new path or reader to a state other paths already guard.*an earlier step on the same path that reaches the state before the guard runs.*roll-up above a per-part verdict.*refusals other readers of the same record already make.*report each path left open and each refusal the new path skips/i;

  it("ask the audit's reviewer which other paths a one-path guard leaves open", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(ONE_PATH_GUARD);
  });

  it("ask the reviewer agent the same of a one-path guard", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(ONE_PATH_GUARD);
  });

  it("ask the pre-merge reviewer the same in REVIEW.md", () => {
    expect(flat(readFileSync("docs/review/REVIEW.md", "utf8"))).toMatch(
      /guards one path to a state, or adds a path others guard, list every other way in:.*an earlier step, a roll-up\. Report each one open/i,
    );
  });

  // A question about the past answered from the present state drops what changed since: #8009 lost a
  // part added then renamed, and #8026 read a problem already fixed when the member filed as fixed for them.
  const SINCE_QUESTION =
    /'since', 'added after', 'fixed after' or 'new' question from the present state.*name the two timestamps it compares.*compares none.*rename, a move or an item filed after the fix/i;

  it("ask the audit's reviewer which two timestamps a 'since' check compares", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(SINCE_QUESTION);
  });

  it("ask the reviewer agent the same of a 'since' check", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(SINCE_QUESTION);
  });

  // A hash link checked only by reading its own line ships a jump to nothing (the target never renders
  // under the link's query params) or under the sticky head (the target has no scroll-margin-top).
  const HASH_JUMP =
    /link or router call that jumps to an in-app hash.*hashScrollIntoView: false.*view it lands on with the link's own query params.*no element with that id renders there.*scroll-margin-top`? clearing the sticky head.*--landing-clear/i;

  it("ask the audit's reviewer where a hash link lands and whether its target clears the sticky head", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(HASH_JUMP);
  });

  it("ask the reviewer agent where a hash link lands too", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(HASH_JUMP);
  });

  // A one-shot hand-off left in the URL fires once and then misfires: #8939's second Close on the same
  // contract navigated to the identical URL and re-keyed nothing, and #8288's ?shares= re-seeded the
  // ticket on every remount after the order was sent. Only replaying the tap and the remount shows it.
  const URL_HANDOFF =
    /URL search param .* one-shot hand-off.*leaves the URL once its effect has run.*same tap twice in a row.*remount or a switch to another symbol.*identical URL re-keys nothing.*re-seeds the value.*RESETS`? reason .*same-page-scroll\.spec\.ts`? is a claim to check/i;

  it("ask the audit's reviewer whether a hand-off param leaves the URL after it runs", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(URL_HANDOFF);
  });

  it("ask the reviewer agent to replay a hand-off param's tap and remount too", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(URL_HANDOFF);
  });

  // A check built on a list or event name written from belief passes its own hand-written fixture
  // while the shipped file or the live payload says otherwise (a coverage list missing glyphs the
  // font lacks, an event that lands on a different issue than assumed).
  const DECLARED_SET =
    /declared list, event name, status string or field name as proof.*open the real artifact or a live payload.*compare it with the declared set.*report the check when the two can differ.*name the read you could not make.*fixture the PR hand-wrote is not that comparison.*spec says where it was recorded/i;

  it("ask the audit's reviewer to compare a declared set with the real artifact", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(DECLARED_SET);
  });

  it("ask the reviewer agent the same comparison", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(DECLARED_SET);
  });

  // A veto keyed on listed words passes the asks that use them and graduates the same irreversible ask
  // worded otherwise; a "still pending" marker removed by an action's first write reads as done when
  // the action dies before its last one. Only the input the signal misses shows either.
  const NEAREST_MISS =
    /veto, release or "has this already happened" test.*nearest input its signal misses.*same irreversible ask worded without the listed words.*action that died after its first write.*run it.*permissive verdict.*option text or later step the test never reads/i;

  it("ask the audit's reviewer to run the nearest input a veto's signal misses", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(NEAREST_MISS);
  });

  it("ask the reviewer agent to run that input too", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(NEAREST_MISS);
  });

  // #9073, from #9071 and #9072. A conversation rule checked only on the PR's named cases: #9016 cut
  // a match the parent accepted for common wordings, and #9015's guard read only her newest line, so
  // one more answer hid the failure it was built to show.
  const PARENT_AND_ONE_LATER =
    /changes a rule that classifies a message or reads state off a conversation, a log or a window.*every input the parent commit's version accepted.*near wordings.*report any verdict that changed.*one event later.*one more turn, one more answer, the window slid by one.*verdict that flips/i;

  it("ask the audit's reviewer to run a changed conversation rule on the parent's inputs and one event later", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(PARENT_AND_ONE_LATER);
  });

  it("ask the reviewer agent the same of a changed conversation rule", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(PARENT_AND_ONE_LATER);
  });

  // #8062, both directions of one cause. A meter that counts a fix only when it names the PR it fixes
  // misses the fix that names only the bug issue (#8038's rework refs join). A member-facing state read
  // off a field takes values that field has without the effect: a plan closed as a duplicate read as
  // "Fixed" (#8077), a `**resolved**` cell read as "waiting" (#8080).
  const MARKER_FREE =
    /meter, count or class that matches on words or references.*real effect and none of the marker.*names only the bug issue it closes, never the PR that introduced the bug.*run it.*left out/i;
  const MARKER_WITHOUT_EFFECT =
    /derives a state shown or said to a member from a field or text pattern.*other values that field or wording takes in the repo's live data.*closed as a duplicate.*remainder relayed.*`?\*\*resolved\*\*`? cell.*what each reads as.*wrong state/i;

  it("ask the audit's reviewer for a meter's marker-free input and a member state's other live values", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(MARKER_FREE);
    expect(prompt).toMatch(MARKER_WITHOUT_EFFECT);
  });

  it("ask the reviewer agent both directions too", () => {
    const reviewer = flat(readFileSync(".claude/agents/reviewer.md", "utf8"));
    expect(reviewer).toMatch(MARKER_FREE);
    expect(reviewer).toMatch(MARKER_WITHOUT_EFFECT);
  });

  // A parser of real repo history checked against one hand-made sample ships with the shapes it
  // drops, and a window started from a date rather than the commit's instant leaves PRs in no window.
  const HISTORY_REPLAY =
    /parses or windows real repo history.*replay it over the last 20 to 50 real merged PRs or commits on `?origin\/main`?.*drops, splits or leaves out of every window.*one hand-made shape.*window start given as a date where a commit instant exists/i;

  it("ask the audit's reviewer to replay history-parsing code over real recent merges", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(HISTORY_REPLAY);
  });

  it("ask the reviewer agent for the same replay", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(HISTORY_REPLAY);
  });

  // A record keyed on an order id and built for the plain order path loses the order the broker
  // re-ids or closes another way: #7269's quest score dropped a replaced order (a replace issues a
  // new id) and read an assigned put as closed, paid and +100% (assignment closes at $0).
  const BROKER_LIFECYCLE =
    /keys a record on an order or position id.*closed or paid state off the ledger.*every broker lifecycle step that changes the id or the outcome \(replace, partial fill, cancel, expiry, assignment, exercise\).*falls out of the join or reads as a clean win.*`?replaces`?.*OPASN/i;

  it("ask the audit's reviewer what a record keyed on an order id reads at each broker step", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(BROKER_LIFECYCLE);
  });

  it("ask the reviewer agent the same of every broker lifecycle step", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(BROKER_LIFECYCLE);
  });
  // A path that starts serving viewers it never served keeps every reader built for owners: a link
  // that resolves only owned accounts, and a lookup per order that only the owner used to pay for.
  const WIDENED_AUDIENCE =
    /drops or loosens an ownership or visibility check.*runs a lookup for viewers who got none before.*name every reader of that field.*viewer who does not own the account.*per-request cost now that every viewer pays it.*150 ms.*any reader that breaks and any cost only owners paid before/i;

  it("ask the audit's reviewer who reads a path that now serves more viewers, and what it costs", async () => {
    const { calls } = await audit([], { causes: [] });
    const prompt = flat(calls.find((c) => c.opts.label?.startsWith("review"))?.prompt ?? "");
    expect(prompt).toMatch(WIDENED_AUDIENCE);
  });

  it("ask the reviewer agent the same of a widened path", () => {
    expect(flat(readFileSync(".claude/agents/reviewer.md", "utf8"))).toMatch(WIDENED_AUDIENCE);
  });

  it("ask the performance lens what a widened path now costs every viewer", () => {
    expect(flat(readFileSync("docs/review/lenses/performance.md", "utf8"))).toMatch(
      /drops or loosens an ownership or visibility check.*per-request cost every viewer now pays.*150 ms.*any cost only owners paid before/i,
    );
  });
});

describe("the audit's prevention step", () => {
  it("pays for no agent with fewer than two confirmed findings", async () => {
    const { calls, result } = await audit([finding("a")], { causes: [] });
    expect(asked(calls)).toBeUndefined();
    expect(prevention(result).proposals).toEqual([]);
  });

  it("does not count a refuted finding towards the two", async () => {
    const reply: Reply = (prompt, opts) =>
      opts.label?.startsWith("trace #6501.2")
        ? { refuted: true, evidence: "guarded upstream" }
        : replyWith([finding("a"), finding("b")], { causes: [] })(prompt, opts);
    const { calls } = await runWorkflow("post-merge-audit", { prs: [6501] }, reply);
    expect(asked(calls)).toBeUndefined();
  });

  it("proposes one line for a cause seen twice, and names the findings behind it", async () => {
    const { result, logs } = await audit([finding("a"), finding("b")], {
      causes: [{ cause: "a pipeline hides the exit status", findings: [0, 1], ...proposal }],
    });
    expect(prevention(result).proposals).toEqual([
      expect.objectContaining({
        cause: "a pipeline hides the exit status",
        kind: "spec",
        target: "tests/arch/x.spec.ts",
        line: "assert the exit status",
        findings: [
          expect.objectContaining({ pr: 6501, summary: "a" }),
          expect.objectContaining({ pr: 6501, summary: "b" }),
        ],
      }),
    ]);
    expect(logs.join("\n")).toContain("1 proposal");
  });

  // The rule stays a rule: without a lesson on the row, a one-off is not a proposal, whatever was drafted.
  it("keeps a cause seen once out of the proposals, even when the agent drafted one", async () => {
    const { result } = await audit([finding("a"), finding("b")], {
      causes: [
        { cause: "one-off a", findings: [0], ...proposal },
        { cause: "one-off b", findings: [1] },
      ],
    });
    expect(prevention(result).proposals).toEqual([]);
    expect(prevention(result).otherCauses).toEqual(["one-off a", "one-off b"]);
  });

  it("proposes for a cause seen once when docs/LESSONS.md already names it", async () => {
    const { result } = await audit([finding("a"), finding("b")], {
      causes: [
        {
          cause: "stale cached ref",
          findings: [0],
          lesson: "2026-09-04: fetch first",
          ...proposal,
        },
      ],
    });
    expect(prevention(result).proposals).toEqual([
      expect.objectContaining({ cause: "stale cached ref", lesson: "2026-09-04: fetch first" }),
    ]);
  });

  it("counts distinct real findings, so a repeated or invented id cannot reach two", async () => {
    const { result } = await audit([finding("a"), finding("b")], {
      causes: [{ cause: "padded", findings: [0, 0, 99, -1], ...proposal }],
    });
    expect(prevention(result).proposals).toEqual([]);
    expect(prevention(result).otherCauses).toEqual(["padded"]);
  });

  it("does not return a repeated cause with no line to file", async () => {
    const { result } = await audit([finding("a"), finding("b")], {
      causes: [{ cause: "no draft", findings: [0, 1] }],
    });
    expect(prevention(result).proposals).toEqual([]);
    expect(prevention(result).otherCauses).toEqual(["no draft"]);
  });

  it("runs one small worker on the findings it was given, and asks it to write nothing", async () => {
    const { calls } = await audit([finding("first"), finding("second")], { causes: [] });
    const step = asked(calls) as { prompt: string; opts: Record<string, unknown> };
    expect(calls.filter((c) => c.opts.label === "prevention")).toHaveLength(1);
    expect(step.opts).toMatchObject({ agentType: "worker", model: "sonnet", phase: "Prevent" });
    expect(step.prompt).toContain("first");
    expect(step.prompt).toContain("second");
    expect(step.prompt).toContain("docs/LESSONS.md");
    expect(step.prompt).toMatch(/never file|file nothing/i);
  });

  it("still returns the confirmed findings when the agent dies or cannot start", async () => {
    const died = await audit([finding("a"), finding("b")], null);
    expect(died.result?.confirmed).toHaveLength(2);
    expect(prevention(died.result).proposals).toEqual([]);
    expect(prevention(died.result).notRun).toContain("did not come back");
    expect(died.result?.deadAgents).toEqual([
      expect.objectContaining({ agent: expect.stringContaining("prevention") }),
    ]);

    const reply: Reply = (prompt, opts) => {
      if (opts.label === "prevention") throw new Error("out of budget");
      return replyWith([finding("a"), finding("b")], null)(prompt, opts);
    };
    const threw = await runWorkflow("post-merge-audit", { prs: [6501] }, reply);
    expect(threw.error).toBeNull();
    expect(threw.result?.confirmed).toHaveLength(2);
    expect(prevention(threw.result).proposals).toEqual([]);
    expect(prevention(threw.result).notRun).toContain("out of budget");
  });

  it("keeps the run's findings when the answer has the wrong shape", async () => {
    const { error, result } = await audit([finding("a"), finding("b")], {
      causes: [{ cause: "bad", findings: 5 }],
    });
    expect(error).toBeNull();
    expect(result?.confirmed).toHaveLength(2);
    expect(prevention(result).notRun).toBeTruthy();
  });

  it("says nothing ran only when nothing ran", async () => {
    const { result } = await audit([finding("a"), finding("b")], { causes: [] });
    expect(prevention(result).notRun).toBeUndefined();
  });
});
