import { flatConfidence, parseAsk } from "../../../scripts/moneypenny/ask-parse.mjs";
import { stopAsk } from "../../../scripts/moneypenny/continuation.mjs";
import { withLaneAsk } from "../../../scripts/moneypenny/decision-callout.mjs";
import { nextState, renderPage, stateOf } from "../../../scripts/moneypenny/decisions-page.mjs";

// #9714 slice 3: "Confidence on a predicted pick SHALL vary with evidence; a page where every item
// reads 'medium' fails a spec." On #7944 every pick read "medium", so the rating said nothing.

const callout = (confidence: string | null) =>
  [
    "**Ask.**",
    "",
    "> [!IMPORTANT]",
    "> **Needs from you**",
    "> 1. Which way?",
    `>    - A (predicted${confidence ? `, ${confidence}` : ""}): one`,
    ">    - B: two",
    ">    - On silence: nothing moves",
  ].join("\n");
const asks = (...confidences: (string | null)[]) =>
  confidences.map((c) => ({ items: parseAsk(callout(c)) }));

describe("flatConfidence — a page whose ratings never vary", () => {
  it("flags three or more picks that all read the same", () => {
    expect(flatConfidence(asks("medium", "medium", "medium"))).toBe("medium");
    expect(flatConfidence(asks("high", "high", "high", "high"))).toBe("high");
  });

  it("does not flag picks that vary, or an unrated pick among them", () => {
    expect(flatConfidence(asks("medium", "high", "medium"))).toBeNull();
    expect(flatConfidence(asks("medium", null, "medium"))).toBeNull();
  });

  it("does not flag a page too short to tell", () => {
    expect(flatConfidence(asks("medium", "medium"))).toBeNull();
    expect(flatConfidence([])).toBeNull();
  });
});

describe("the Decisions page says so when every pick reads the same", () => {
  const page = (confidences: string[]) => {
    const now = Date.parse("2026-12-20T15:00:00Z");
    const list = confidences.map((c, i) => ({
      issue: 100 + i,
      title: `ask ${100 + i}`,
      items: parseAsk(callout(c)),
      rank: 2,
    }));
    const state = nextState(stateOf(""), list, now);
    return renderPage({ state, asks: new Map(list.map((a) => [a.issue, a])), now });
  };

  it("a page of all-medium picks carries the flag", () => {
    expect(page(["medium", "medium", "medium"])).toMatch(
      /Every predicted pick below reads \*\*medium\*\*/,
    );
  });

  it("a page whose picks vary does not", () => {
    expect(page(["medium", "high", "low"])).not.toMatch(/Every predicted pick/);
  });
});

describe("stopAsk — a plan stop rates its resume pick from what stopped it", () => {
  const rated = (reason: string) => stopAsk(reason).options[0]?.confidence;

  it("varies with the evidence instead of reading a fixed medium", () => {
    expect(rated("the continued slice left the state block unchanged")).toBe("low");
    expect(rated("the continued slice's run concluded `cancelled`")).toBe("high");
    expect(rated("the continued slice's run has not reported in 7h (in_progress)")).toBe(
      "medium-high",
    );
    expect(rated("the continued slice's run concluded `failure`")).toBe("medium");
  });

  it("four different stops no longer make a flat page", () => {
    const reasons = [
      "left the state block unchanged",
      "concluded `cancelled`",
      "has not reported in 9h",
      "concluded `failure`",
    ];
    const pages = reasons.map((r) => ({
      items: parseAsk(withLaneAsk("", "Resume this plan?", undefined, stopAsk(r))),
    }));
    expect(pages.map((p) => p.items[0]?.confidence)).toEqual([
      "low",
      "high",
      "medium-high",
      "medium",
    ]);
    expect(flatConfidence(pages)).toBeNull();
  });
});
