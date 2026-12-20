import { describe, expect, it } from "@rstest/core";
import type { HeldFacts } from "../../../scripts/held-pr.mjs";
import { assignmentComment } from "../../../scripts/moneypenny/ask-card.mjs";
import {
  costFromText,
  costOf,
  hasDate,
  missingParts,
  parseAsk,
} from "../../../scripts/moneypenny/ask-parse.mjs";
import { plan } from "../../../scripts/moneypenny/assignments.mjs";
import { withLaneAsk } from "../../../scripts/moneypenny/decision-callout.mjs";
import type { DecisionsIntent, PageIssue } from "../../../scripts/moneypenny/decisions-page.mjs";
import { PAGE_MARKER, planDecisions } from "../../../scripts/moneypenny/decisions-page.mjs";

// #9714: #8954 held the only fix for broken bots deploys for 12 days, and every ask to Eric said
// "green 266h, blocks #8951" — never "deploys are broken". An ask now opens with what waiting costs,
// dated, on the card, the Decisions page and the ping; and an unchanged page is never pinged again.
const NOW = Date.parse("2026-12-19T15:00:00Z"); // after the 14:00Z batch start
const H = 36e5;
const COST = "bots deploys stopped 12-07; one merge of #8954 fixes it";
const callout = (extra: string[] = []) =>
  [
    "**Ask.**",
    "",
    "> [!IMPORTANT]",
    "> **Needs from you**",
    "> 1. Retry the bots deploy fix? — deploys are down",
    ...extra.map((l) => `>    - ${l}`),
    ">    - A (predicted, high): retry",
    ">    - B: close it",
    ">    - On silence: nothing moves",
  ].join("\n");
const BOT = { type: "Bot", login: "skynet-envoy[bot]" };
const page = (over: Partial<PageIssue> = {}): PageIssue => ({
  number: 900,
  title: "Decisions for Eric",
  body: `${PAGE_MARKER}\nold`,
  state: "open",
  created_at: "2026-12-01T00:00:00Z",
  labels: [{ name: "decisions-page" }],
  assignees: [{ login: "ejclark" }],
  user: BOT,
  ...over,
});
type Sync = Extract<DecisionsIntent, { kind: "decisions-sync" }>;
const sync = (intents: DecisionsIntent[]) =>
  intents.find((i): i is Sync => i.kind === "decisions-sync");

describe("the callout states what waiting costs", () => {
  it("reads a `Cost of waiting:` line, or its `If you wait:` twin, onto the item", () => {
    expect(parseAsk(callout([`Cost of waiting: ${COST}`]))[0]?.cost).toBe(COST);
    expect(parseAsk(callout([`**If you wait:** ${COST}`]))[0]?.cost).toBe(COST);
    expect(costOf(parseAsk(callout()))).toBeNull();
  });

  it("names a missing cost, and a cost with no date, as gaps in the card", () => {
    expect(missingParts(parseAsk(callout()))).toEqual(["a cost of waiting"]);
    expect(missingParts(parseAsk(callout(["Cost of waiting: deploys are broken"])))).toEqual([
      "a date on its cost of waiting",
    ]);
    expect(missingParts(parseAsk(callout([`Cost of waiting: ${COST}`])))).toEqual([]);
  });

  it("counts a day he can count from as a date, and vague time as none", () => {
    for (const t of ["since 2026-12-07", "stopped 12-07", "since Dec 7", "on 7 December"])
      expect(hasDate(t)).toBe(true);
    for (const t of ["soon", "for a while", "green 266h", ""]) expect(hasDate(t)).toBe(false);
  });

  it("finds the line in a held PR's body, under any quote, bullet or bold", () => {
    expect(costFromText(`Summary\n\n> - **Cost of waiting:** ${COST}\n`)).toBe(COST);
    expect(costFromText("Summary only")).toBeNull();
  });

  it("is what a lane writes first under its ask, and reads back the same", () => {
    const written = withLaneAsk("Body.\n", "Retry? — why", undefined, {
      cost: COST,
      onSilence: "nothing moves",
    });
    const lines = written.split("\n");
    expect(lines[lines.findIndex((l) => l.startsWith("> 1.")) + 1]).toBe(
      `>    - Cost of waiting: ${COST}`,
    );
    expect(parseAsk(written)[0]?.cost).toBe(COST);
  });
});

describe("the card opens with what waiting costs", () => {
  it("puts the cost above the question", () => {
    const card = assignmentComment({ items: parseAsk(callout([`Cost of waiting: ${COST}`])) });
    const [, , first, second] = card.split("\n");
    expect(first).toBe(`**If you wait:** ${COST}`);
    expect(second).toBe("> Retry the bots deploy fix? — deploys are down");
  });

  it("says plainly when the ask states none, in the same place", () => {
    const card = assignmentComment({ items: parseAsk(callout()) });
    expect(card.split("\n")[2]).toBe("**If you wait:** this ask does not say what waiting costs.");
  });
});

describe("the Decisions page opens each ask with what waiting costs", () => {
  const issue = (number: number, body: string): PageIssue => ({
    number,
    title: `ask ${number}`,
    body,
    state: "open",
    labels: [{ name: "needs-eric" }],
  });
  const row = (number: number) => ({ number, criterion: 1, decision: "x" });

  it("leads the entry with the cost, the title after it", () => {
    const { body } = planDecisions({
      needsYou: [row(8951)],
      issues: [issue(8951, callout([`Cost of waiting: ${COST}`]))],
      now: NOW,
    });
    expect(body).toContain(`**1 · #8951 · If you wait:** ${COST}\nask 8951\n`);
  });

  it("says an ask with no cost does not state one, never leaves it blank", () => {
    const { body } = planDecisions({
      needsYou: [row(8951)],
      issues: [issue(8951, callout())],
      now: NOW,
    });
    expect(body).toContain(
      "**1 · #8951** ask 8951\n_If you wait: this ask does not say what waiting costs._",
    );
  });

  it("names the cost in the ping for a new ask", () => {
    const { intents } = planDecisions({
      needsYou: [row(8951)],
      issues: [issue(8951, callout([`Cost of waiting: ${COST}`]))],
      page: page(),
      now: NOW,
    });
    expect(sync(intents)?.ping).toContain(`1 · #8951 (if you wait: ${COST})`);
  });
});

describe("a held PR is pinged once, then only when the page changes", () => {
  const heldPr = (over: Record<string, unknown> = {}) => ({
    number: 8954,
    title: "chore(platter): protected-path changes",
    state: "open",
    labels: [{ name: "hold-merge" }],
    created_at: new Date(NOW - 300 * H).toISOString(),
    head: { ref: "platter/2026-12-07" },
    assignees: [{ login: "ejclark" }],
    body: `Summary\n\n- Cost of waiting: ${COST}\n`,
    ...over,
  });
  const facts = (greenAt: number) =>
    new Map<number, HeldFacts>([
      [8954, { greenAt, blocks: [{ number: 8951, title: "bots", plan: false }] }],
    ]);
  const tick = (now: number, onPage: PageIssue, prs = [heldPr()]) => {
    const planned = plan({ prs, held: facts(NOW - 266 * H), now });
    return planDecisions({ needsYou: planned.needsYou, page: onPage, now });
  };
  const bodyAfter = (out: ReturnType<typeof tick>, prior: string) =>
    sync(out.intents)?.body ?? prior;

  it("leads its line and its ping with the cost the PR states, and dates the clock", () => {
    const first = tick(NOW, page());
    expect(first.body).toContain(
      `- #8954 **If you wait:** ${COST} · chore(platter): protected-path changes — green for 11 days since 12-08 · blocks #8951`,
    );
    expect(sync(first.intents)?.ping).toContain(
      `#8954 (if you wait: ${COST}; green for 11 days since 12-08, blocks #8951)`,
    );
  });

  it("does not ping it again days later while nothing on the page changed", () => {
    const first = tick(NOW, page());
    let body = bodyAfter(first, page().body ?? "");
    for (const day of [1, 2, 5, 12]) {
      const later = tick(NOW + day * 24 * H, page({ body }));
      expect(sync(later.intents)?.ping ?? null).toBeNull();
      body = bodyAfter(later, body);
    }
  });

  it("pings it again only after it left the list for more than a day and came back", () => {
    const first = tick(NOW, page());
    const gone = tick(NOW + H, page({ body: bodyAfter(first, "") }), []);
    const back = tick(NOW + 30 * H, page({ body: bodyAfter(gone, "") }));
    expect(sync(back.intents)?.ping).toContain("#8954");
  });
});
