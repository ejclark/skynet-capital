import { CONVICTION_CHIPS } from "../../src/live/moneypenny-conviction";
import { FOLLOWUP_CHIPS } from "../../src/live/moneypenny-followup";
import {
  BACK_TO_MAIN,
  FILING_WINDOW_MS,
  filingHeldUntil,
  inFiling,
  justFiled,
  latestLine,
  type MoveState,
  movesFor,
} from "../../src/live/moneypenny-moves";
import { RESEARCH_ASK_CHIPS } from "../../src/live/moneypenny-research";
import { answerFailed, HI_AGAIN } from "../../src/live/moneypenny-script";
import type { MpMessage } from "../../src/live/moneypenny-types";

/**
 * HER MOVES AND HER LATEST LINE (#7487 slice 2): the dock draws whatever these say. Precedence is
 * the rail's: nothing mid-turn; a parked card's own exits; else, on the main conversation at rest,
 * the pivot (when her latest answer links two or more landing rows) ahead of the canned moves.
 */

const PIVOT_ANSWER =
  "Moneypenny · two to watch: [CoreWeave](/#story-ai-capex) and [rates](/#story-rates).";

const base: MoveState = {
  busy: false,
  inThread: false,
  flow: "idle",
  parked: { draft: false, view: false, followup: false, research: false },
  connected: true,
  firstTradeDone: true,
  latest: undefined,
};
const at = (patch: Partial<MoveState>): MoveState => ({ ...base, ...patch });
const parked = (p: Partial<MoveState["parked"]>): MoveState =>
  at({ parked: { ...base.parked, ...p } });
const labels = (s: MoveState) => movesFor(s).map((m) => m.label);
const chipLabels = (chips: readonly { label: string }[]) => chips.map((c) => c.label);

describe("movesFor — the member's moves, best first", () => {
  it("offers nothing while a turn is under way, whatever else is parked", () => {
    expect(movesFor(at({ busy: true }))).toEqual([]);
    expect(
      movesFor(
        at({
          busy: true,
          parked: { draft: true, view: true, followup: true, research: true },
          latest: { role: "mp", text: PIVOT_ANSWER },
        }),
      ),
    ).toEqual([]);
  });

  it("a parked view offers its own exits, ahead of every other parked card", () => {
    expect(labels(parked({ view: true, followup: true, research: true, draft: true }))).toEqual(
      chipLabels(CONVICTION_CHIPS),
    );
  });

  it("a parked follow-up offers its exits ahead of a research question and a draft", () => {
    expect(labels(parked({ followup: true, research: true, draft: true }))).toEqual(
      chipLabels(FOLLOWUP_CHIPS),
    );
  });

  it("a parked research question offers its exits ahead of a draft", () => {
    expect(labels(parked({ research: true, draft: true }))).toEqual(chipLabels(RESEARCH_ASK_CHIPS));
  });

  it("a parked draft offers Submit and Never mind, sent as the member's words", () => {
    expect(movesFor(parked({ draft: true }))).toEqual([
      { kind: "say", label: "Submit", msg: "submit" },
      { kind: "say", label: "Never mind", msg: "never mind" },
    ]);
  });

  it("a parked card's exits show in a side thread too", () => {
    expect(labels(at({ inThread: true, parked: { ...base.parked, draft: true } }))).toEqual([
      "Submit",
      "Never mind",
    ]);
  });

  it("offers only the way back in a side thread, and nothing while a scripted beat waits", () => {
    expect(movesFor(at({ inThread: true }))).toEqual([BACK_TO_MAIN]);
    expect(movesFor(at({ flow: "setup" }))).toEqual([]);
    expect(movesFor(at({ flow: "fb2" }))).toEqual([]);
  });

  it("offers the canned moves for where the member is, at rest on the main conversation", () => {
    expect(labels(at({ connected: false }))).toEqual(["Help me get set up", "File feedback"]);
    expect(labels(at({ firstTradeDone: false }))).toEqual([
      "Walk me through my first trade",
      "File feedback",
    ]);
    expect(labels(base)).toEqual(["How am I doing?", "File feedback"]);
    expect(movesFor(base).every((m) => m.kind === "say")).toBe(true);
  });

  it("puts the pivot first when her latest line links two or more landing rows", () => {
    const moves = movesFor(at({ latest: { role: "mp", text: PIVOT_ANSWER } }));
    expect(moves[0]).toEqual({
      kind: "go",
      label: "Show just these 2 on the page",
      href: "/?show=story-ai-capex,story-rates#calendar",
    });
    expect(moves.slice(1).map((m) => m.label)).toEqual(["How am I doing?", "File feedback"]);
  });

  it("offers no pivot for one row, for a line not hers, or in a side thread", () => {
    // One row is no pivot; the place she names becomes its own move, since her line in the dock is
    // plain text and the link would be dead there (D4).
    expect(
      movesFor(at({ latest: { role: "mp", text: "Watch [CoreWeave](/#story-ai-capex)." } })),
    ).toEqual([
      { kind: "go", label: "Open CoreWeave", href: "/#story-ai-capex" },
      { kind: "say", label: "How am I doing?", msg: expect.any(String) },
      { kind: "say", label: "File feedback", msg: expect.any(String) },
    ]);
    expect(labels(at({ latest: { role: "sys", text: PIVOT_ANSWER } }))).toEqual([
      "How am I doing?",
      "File feedback",
    ]);
    expect(movesFor(at({ inThread: true, latest: { role: "mp", text: PIVOT_ANSWER } }))).toEqual([
      BACK_TO_MAIN,
    ]);
  });
});

describe("latestLine — her voice in the dock", () => {
  it("picks her last line, a drafted card or a system note — never the member's", () => {
    const mp: MpMessage = { role: "mp", text: "Moneypenny · hi." };
    const draft: MpMessage = { role: "draft", text: "[bug] the wire" };
    const sys: MpMessage = { role: "sys", text: "sauron·ops · logged" };
    const user: MpMessage = { role: "user", text: "thanks" };
    expect(latestLine([mp, user])).toBe(mp);
    expect(latestLine([mp, draft, user])).toBe(draft);
    expect(latestLine([draft, sys, user, user])).toBe(sys);
  });

  it("is undefined for an empty conversation or one with only the member's lines", () => {
    expect(latestLine([])).toBeUndefined();
    expect(latestLine([{ role: "user", text: "anyone there?" }])).toBeUndefined();
  });
});

// #8674: right after a filing, the filing moves name what each does — add to the issue just
// filed, or file a new one — instead of one "File feedback" that could mean either.
describe("justFiled and the filing moves after a filing", () => {
  const card = (filing: MpMessage["filing"]): MpMessage => ({
    role: "draft",
    text: "[bug] Chips overlap",
    ...(filing ? { filing } : {}),
  });
  const filed = card({ state: "filed", number: 42 });

  it("names the issue filed a moment ago, while the member has said only 'submit' since", () => {
    expect(
      justFiled([
        filed,
        { role: "mp", text: "Moneypenny · drafted." },
        { role: "user", text: "submit" },
        { role: "mp", text: "Moneypenny · filed as issue #42" },
        { role: "sys", text: "sauron·ops · filed" },
      ]),
    ).toBe(42);
  });

  it("ends the moment once the member says anything else", () => {
    expect(justFiled([filed, { role: "user", text: "thanks!" }])).toBeUndefined();
  });

  // #9064: a line said BEFORE the Submit tap ("send it" files nothing since #7935, so she answers in
  // text and the card waits) is not the member's next words after the filing.
  it.each(["send it", "yes", "ok", "looks good", "can you reword the title?"])(
    "still names the issue when the member said %j before tapping Submit",
    (before) => {
      expect(
        justFiled([
          filed,
          { role: "mp", text: "Moneypenny · drafted." },
          { role: "user", text: before },
          { role: "mp", text: "Moneypenny · tap Submit when it reads right." },
          { role: "user", text: "submit" },
          { role: "mp", text: "Moneypenny · filed as issue #42" },
          { role: "sys", text: "sauron·ops · filed" },
        ]),
      ).toBe(42);
    },
  );

  it("still ends the moment on words said after the tap, whatever came before it", () => {
    expect(
      justFiled([
        filed,
        { role: "user", text: "send it" },
        { role: "user", text: "submit" },
        { role: "mp", text: "Moneypenny · filed as issue #42" },
        { role: "user", text: "thanks!" },
      ]),
    ).toBeUndefined();
  });

  it("is nothing when the newest card is not filed, or there is no card", () => {
    expect(justFiled([filed, card({ state: "dropped" })])).toBeUndefined();
    expect(justFiled([filed, card({ state: "draft" })])).toBeUndefined();
    expect(justFiled([card(undefined)])).toBeUndefined();
    expect(justFiled([{ role: "mp", text: "Moneypenny · hi" }])).toBeUndefined();
  });

  it("offers 'Add to issue #N' and 'File new feedback' in place of 'File feedback'", () => {
    expect(movesFor(at({ justFiled: 42 }))).toEqual([
      { kind: "say", label: "Add to issue #42", msg: "I want to add something to issue #42" },
      { kind: "say", label: "File new feedback", msg: "I want to file new feedback" },
    ]);
    expect(labels(at({}))).toContain("File feedback");
  });

  it("a parked card's exits still win over the filing moves", () => {
    expect(labels(at({ justFiled: 42, parked: { ...base.parked, draft: true } }))).toEqual([
      "Submit",
      "Never mind",
    ]);
  });
});

// #7668: while the member files with her live, the canned moves ("How am I doing?", "File
// feedback") are not moves of the filing already under way, so the row waits for her card.
describe("inFiling — a filing under way with her live", () => {
  const now = Date.now();
  const you = (text: string, at = now): MpMessage => ({ role: "user", text, at });
  const her = (text: string): MpMessage => ({ role: "mp", text: `Moneypenny · ${text}`, at: now });

  it("is on from the member's ask to file until her card lands", () => {
    expect(inFiling([you("I want to file feedback")])).toBe(true);
    expect(inFiling([you("I want to file feedback"), her("what's confusing?")])).toBe(true);
    expect(
      inFiling([
        you("I want to file feedback"),
        her("what's confusing?"),
        you("the chips overlap"),
        her("where does it bite?"),
        you("on my phone, the trade form"),
      ]),
    ).toBe(true);
    expect(
      inFiling([you("I want to file feedback"), { role: "draft", text: "[bug] Chips overlap" }]),
    ).toBe(false);
  });

  it("covers the after-filing moves' words too", () => {
    expect(inFiling([you("I want to file new feedback")])).toBe(true);
    expect(inFiling([you("I want to add something to issue #42")])).toBe(true);
  });

  it("lets the usual moves back once the conversation moves past a few of the member's lines", () => {
    expect(inFiling([you("I want to file feedback"), you("one"), you("two"), you("three")])).toBe(
      false,
    );
  });

  // #9003: an ask she never answered, or one the member walked away from, holds nothing.
  it("is off once her answer to the ask failed, so the retry stays one tap", () => {
    const ask = you("I want to file feedback");
    expect(inFiling([ask, { role: "mp", text: answerFailed("Lots of chatting just now") }])).toBe(
      false,
    );
    expect(inFiling([ask, { role: "mp", text: answerFailed("Failed to fetch") }])).toBe(false);
    expect(inFiling([ask, { role: "mp", text: answerFailed(undefined) }])).toBe(false);
    // Asking again after the failure: on while she answers, off if that one fails too.
    const failed: MpMessage = { role: "mp", text: answerFailed("Lots of chatting just now") };
    expect(inFiling([ask, failed, ask, her("what's confusing?")])).toBe(true);
    expect(inFiling([ask, failed, ask, failed])).toBe(false);
  });

  // #9072: the failure stays a failure once it is no longer her newest line.
  it("stays off after the failure, whatever she says next, until the member asks again", () => {
    const ask = you("I want to file feedback");
    const failed: MpMessage = { role: "mp", text: answerFailed("Lots of chatting just now") };
    // A different question after the failure, and her answer to it.
    expect(inFiling([ask, failed, you("How am I doing on my account?")])).toBe(false);
    expect(
      inFiling([ask, failed, you("How am I doing on my account?"), her("up 3% this week.")]),
    ).toBe(false);
    // Her intro when the dock opens again after the failure.
    const hiAgain: MpMessage = { role: "mp", text: HI_AGAIN, at: now };
    expect(inFiling([ask, failed, hiAgain])).toBe(false);
    expect(inFiling([ask, failed, hiAgain, you("hello"), her("hey.")])).toBe(false);
    // A failure partway through a filing also stops the hold for good.
    expect(
      inFiling([ask, her("what's confusing?"), you("the chips overlap"), failed, her("go on.")]),
    ).toBe(false);
  });

  it("is off once the ask is older than the filing window, or carries no time", () => {
    const old = now - FILING_WINDOW_MS;
    expect(inFiling([you("I want to file feedback", old), her("what's confusing?")], now)).toBe(
      false,
    );
    expect(inFiling([you("I want to file feedback", now - FILING_WINDOW_MS + 1000)], now)).toBe(
      true,
    );
    expect(inFiling([{ role: "user", text: "I want to file feedback" }], now)).toBe(false);
  });

  // #9194: the dock re-renders at this time, so it must name the moment inFiling turns off.
  it("names when the hold ends: the ask's time plus the window, or nothing when nothing holds", () => {
    const at = now - 1000;
    expect(filingHeldUntil([you("I want to file feedback", at), her("what's confusing?")])).toBe(
      at + FILING_WINDOW_MS,
    );
    expect(inFiling([you("I want to file feedback", at)], at + FILING_WINDOW_MS - 1)).toBe(true);
    expect(inFiling([you("I want to file feedback", at)], at + FILING_WINDOW_MS)).toBe(false);
    expect(filingHeldUntil([{ role: "user", text: "I want to file feedback" }])).toBeUndefined();
    expect(
      filingHeldUntil([you("I want to file feedback", at), { role: "draft", text: "[bug] x" }]),
    ).toBeUndefined();
    expect(filingHeldUntil([you("How am I doing on my account?", at)])).toBeUndefined();
  });

  it("is off for ordinary questions", () => {
    expect(inFiling([you("How am I doing on my account?")])).toBe(false);
    expect(inFiling([])).toBe(false);
  });

  it("empties the row while on, as the scripted feedback beat does", () => {
    expect(movesFor(at({ filing: true }))).toEqual([]);
    expect(labels(at({ filing: true, parked: { ...base.parked, draft: true } }))).toEqual([
      "Submit",
      "Never mind",
    ]);
  });
});
