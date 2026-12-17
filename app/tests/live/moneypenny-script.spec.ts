import type { EditionDate } from "../../src/live/edition";
import { eventQuestion } from "../../src/live/landing-ask";
import { SUBMIT } from "../../src/live/moneypenny-filing";
import { linkPieces } from "../../src/live/moneypenny-links";
import { readMarkdown } from "../../src/live/moneypenny-markdown";
import {
  answerFailed,
  CHAT_DOWN,
  chipsFor,
  draftCard,
  FB_OPEN,
  FB_QUESTION,
  filedLine,
  inferKind,
  introLines,
  isSetupAnswer,
  isStatusCheck,
  MESSAGE_OPS_LINE,
  NUDGE,
  OPS_LINE,
  routeNote,
  SETUP_PATH,
  STATUS_CHECK,
  scriptedDraft,
  settledCard,
} from "../../src/live/moneypenny-script";
import { taggedLine } from "../../src/live/prompt-tags";

// Moneypenny's script (handoff 2026-09-03 §6) — the pure half of the rail. Every branch of the
// intro steer and the keyword routing, pinned without a DOM or a network.
describe("introLines", () => {
  it("steers a member without an Alpaca account toward setup and waits on the yes/no", () => {
    const intro = introLines({ connected: false, firstTradeDone: false, marketOpen: true });
    expect(intro.flow).toBe("setup");
    expect(intro.lines[0]).toMatch(/^Moneypenny · /);
    expect(intro.lines.at(-1)).toMatch(/isn't connected yet/);
  });

  it("gives a connected member first-trade instructions that know the market is open", () => {
    const intro = introLines({ connected: true, firstTradeDone: false, marketOpen: true });
    expect(intro.flow).toBe("idle");
    expect(intro.lines.at(-1)).toMatch(/should be open right now/);
    expect(intro.lines.at(-1)).toMatch(/confirms with alpaca/);
  });

  it("…or that it's closed, with the hours and the schedule-it path", () => {
    const intro = introLines({ connected: true, firstTradeDone: false, marketOpen: false });
    expect(intro.lines.at(-1)).toMatch(/closed right now \(9:30 am–4:00 pm et, weekdays\)/);
    expect(intro.lines.at(-1)).toMatch(/waits for the open/);
  });

  it("mid-thread, says hi again and steers — never the whole introduction", () => {
    const intro = introLines({
      connected: false,
      firstTradeDone: false,
      marketOpen: true,
      returning: true,
    });
    expect(intro.lines).toHaveLength(2);
    expect(intro.lines[0]).toBe("Moneypenny · hi again.");
    expect(intro.lines[1]).toMatch(/isn't connected yet/);
    expect(intro.flow).toBe("setup");
  });

  it("offers no steer once the first trade is in", () => {
    const intro = introLines({ connected: true, firstTradeDone: true, marketOpen: true });
    expect(intro.lines).toHaveLength(2);
  });
});

describe("routeNote", () => {
  it("a bare 'I want to file feedback' first asks what's confusing, broken, or missing", () => {
    expect(routeNote("I want to file feedback", "idle")).toEqual({
      kind: "say",
      lines: [FB_OPEN],
      flow: "fb",
    });
  });

  it("a real note with feedback intent gets the one sharp question", () => {
    expect(routeNote("the standings board shows the wrong equity for my bot", "idle")).toEqual({
      kind: "ask",
      note: "the standings board shows the wrong equity for my bot",
    });
  });

  it("anything typed while a filing is open is the note itself, even without keywords", () => {
    expect(routeNote("the ladder page loads blank on my phone", "fb")).toEqual({
      kind: "ask",
      note: "the ladder page loads blank on my phone",
    });
  });

  it("the answer to the question files", () => {
    expect(routeNote("on the desk; a working ticket", "fb2")).toEqual({
      kind: "file",
      answer: "on the desk; a working ticket",
    });
  });

  it("a yes to the setup offer walks the five-step path and plants 'file an issue'", () => {
    const r = routeNote("yes please", "setup");
    expect(r.kind).toBe("say");
    if (r.kind === "say") {
      expect(r.flow).toBe("idle");
      expect(r.lines[0]).toBe(SETUP_PATH[0]);
      expect(r.lines[1]).toMatch(/say “file an issue”/);
    }
  });

  it("a no to the setup offer stays friendly and clears the flow", () => {
    const r = routeNote("not now", "setup");
    expect(r).toMatchObject({ kind: "say", flow: "idle" });
  });

  it("an onboarding question outside any flow is a live chat, the short path its fallback", () => {
    expect(routeNote("where do I find my alpaca key?", "idle")).toEqual({
      kind: "chat",
      fallback: SETUP_PATH,
    });
  });

  it("anything else is a live chat, the capabilities nudge its fallback", () => {
    expect(routeNote("what's a covered call?", "idle")).toEqual({
      kind: "chat",
      fallback: [NUDGE],
    });
  });

  // #9390: the word tests read the member's own words, never the ✎ tag's label. A calendar row
  // named "…new issue" or "…balance" sent a plain question to the filing question or setup path.
  const ISSUE_ROW =
    "Calendar · 2-Year Floating Rate Note auction (first reopening of the October new issue) (Tue, Nov 24)";
  const SETUP_ROWS = [
    "Calendar · Monthly Treasury Statement (federal budget balance) (Fri, Dec 11)",
    "Calendar · Current account balance (Q3) (Thu, Dec 17)",
  ];
  it.each(["", "Market", ISSUE_ROW, ...SETUP_ROWS])(
    "a plain question under tag '%s' gets the nudge, never a filing or the setup path (#9390)",
    (label) => {
      const at = (note: string) => (label ? taggedLine([{ label }], note) : note);
      expect(routeNote(at("what does this mean for bonds?"), "idle")).toEqual({
        kind: "chat",
        fallback: [NUDGE],
      });
    },
  );

  it("a tagged report still asks, the tag riding along as context (#9390)", () => {
    const line = taggedLine([{ label: ISSUE_ROW }], "the time on this row is wrong");
    expect(routeNote(line, "idle")).toEqual({ kind: "ask", note: line });
  });

  it("a tagged bare 'I want to file feedback' opens the filing like an untagged one (#9390)", () => {
    expect(routeNote(taggedLine([{ label: "Market" }], "I want to file feedback"), "idle")).toEqual(
      { kind: "say", lines: [FB_OPEN], flow: "fb" },
    );
  });

  it("a tagged setup question is still the setup path (#9390)", () => {
    expect(
      routeNote(taggedLine([{ label: ISSUE_ROW }], "where do I find my alpaca key?"), "idle"),
    ).toEqual({ kind: "chat", fallback: SETUP_PATH });
  });

  // #9438: the row's own ask box sends `About "<event name>" (when): <question>`, no ✎ tag. The
  // word tests read past that prefix too, so the event's name never routes a plain question.
  const row = (what: string, when?: string): EditionDate => ({
    date: "2026-11-24",
    what,
    status: "confirmed",
    ...(when ? { when } : {}),
  });
  const ROW_ASKS = [
    row("2-Year Floating Rate Note auction (first reopening of the October new issue)"),
    row("5-Year Treasury Note auction (November new issue)"),
    row("7-Year Treasury Note auction (November new issue)", "Wed, Nov 25"),
    row("Monthly Treasury Statement (federal budget balance)", "Fri, Dec 11"),
    row("Current account balance (Q3)"),
  ];
  it.each(ROW_ASKS)(
    "a plain question in the row ask box for '$what' gets the nudge (#9438)",
    (event) => {
      expect(routeNote(eventQuestion(event, "what does this mean for bonds?"), "idle")).toEqual({
        kind: "chat",
        fallback: [NUDGE],
      });
    },
  );

  it("a report in the row ask box still asks, the whole line kept as the note (#9438)", () => {
    const line = eventQuestion(ROW_ASKS[0] as EditionDate, "the time on this row is wrong");
    expect(routeNote(line, "idle")).toEqual({ kind: "ask", note: line });
    expect(inferKind(line)).toBe("bug");
    expect(scriptedDraft(line, "x").title).toBe("the time on this row is wrong");
  });

  it("a setup question in the row ask box is still the setup path (#9438)", () => {
    const line = eventQuestion(ROW_ASKS[0] as EditionDate, "where do I find my alpaca key?");
    expect(routeNote(line, "idle")).toEqual({ kind: "chat", fallback: SETUP_PATH });
  });

  it("the scripted question reads exactly as designed", () => {
    expect(FB_QUESTION).toBe(
      "Moneypenny · got it. one question — where in the app does this bite you, and what would a good outcome look like?",
    );
  });
});

describe("the setup offer's answer", () => {
  it("is a short yes or no — a real question is a message, not an answer", () => {
    expect(isSetupAnswer("yes")).toBe(true);
    expect(isSetupAnswer("not now")).toBe(true);
    expect(isSetupAnswer("What time is it")).toBe(false);
    expect(isSetupAnswer("yes but first, what's a covered call and how do I sell one?")).toBe(
      false,
    );
  });
});

describe("chipsFor", () => {
  it("offers a parked draft's two exits first", () => {
    expect(
      chipsFor({ draft: true, connected: true, firstTradeDone: true }).map((c) => c.msg),
    ).toEqual(["submit", "never mind"]);
  });
  it("follows the next onboarding step, with filing always one tap away", () => {
    expect(chipsFor({ draft: false, connected: false, firstTradeDone: false })[0]?.label).toBe(
      "Help me get set up",
    );
    expect(chipsFor({ draft: false, connected: true, firstTradeDone: false })[0]?.label).toBe(
      "Walk me through my first trade",
    );
    expect(chipsFor({ draft: false, connected: true, firstTradeDone: true })[0]?.label).toBe(
      "How am I doing?",
    );
    for (const s of [false, true])
      expect(chipsFor({ draft: false, connected: s, firstTradeDone: s }).at(-1)?.label).toBe(
        "File feedback",
      );
  });
});

describe("failure and draft lines", () => {
  it("reports a failure in its own words, and falls back to the generic line without any", () => {
    expect(answerFailed("Lots of chatting just now")).toBe(
      "Moneypenny · i couldn't answer that just now: Lots of chatting just now",
    );
    expect(answerFailed(undefined)).toBe(CHAT_DOWN);
  });
  it("the draft card shows kind, title, details and its consent, never its buttons' words (#7541)", () => {
    const card = draftCard({ kind: "bug", title: "Fix it", details: "It breaks." });
    expect(card).toContain("[bug] Fix it");
    expect(card).toContain("It breaks.");
    expect(card).toMatch(/— nothing is filed until you submit it\.$/);
    expect(card).not.toMatch(/"submit"|"never mind"/);
  });
  // #8989: the card's consent line named "send", but only "submit" files (#7935). The verb the
  // card names is the one word a member can type to file it, and no other.
  it("the draft card's consent names the one word that files it (#7935, #8989)", () => {
    const card = draftCard({ kind: "bug", title: "Fix it", details: "It breaks." });
    const verb = /until you (\w+) it\.$/.exec(card)?.[1] ?? "";
    expect(SUBMIT.test(verb)).toBe(true);
    expect(card).not.toMatch(/\bsend\b/i);
  });
  it("a settled card drops its consent line, whichever wording it was saved with (#8673)", () => {
    const body = "[bug] Fix it\n\nIt breaks.";
    expect(settledCard(draftCard({ kind: "bug", title: "Fix it", details: "It breaks." }))).toBe(
      body,
    );
    // saved between #8920 and #8989
    expect(settledCard(`${body}\n\n— nothing is filed until you send it.`)).toBe(body);
    // saved before #7541
    expect(settledCard(`${body}\n\n— reply "submit" to file it, or "never mind" to drop it.`)).toBe(
      body,
    );
  });
  it("a stamped view, follow-up or research card drops its tap consent, and only that (#9059)", () => {
    for (const verb of ["saved", "posted", "asked"])
      expect(settledCard(`Draft view\n\n— nothing is ${verb} until you tap.`)).toBe("Draft view");
    const quoted = "Follow-up\n\n“nothing is saved until you tap.”";
    expect(settledCard(quoted)).toBe(quoted);
  });
  it("a draft matched to a known problem says what it adds to, before its consent (#8005)", () => {
    const card = draftCard({
      kind: "idea",
      title: "One list",
      details: "d",
      match: { words: "a known problem: One history, three homes · plan #5206" },
    });
    expect(card).toContain("Adds to a known problem: One history, three homes · plan #5206");
    expect(card.indexOf("Adds to a known problem")).toBeLessThan(card.indexOf("nothing is filed"));
    expect(draftCard({ kind: "idea", title: "t", details: "d" })).not.toContain("known problem");
  });
  // #4286: similar open reports, listed before the consent line, apart from the "Adds to" line.
  it("a draft with similar open issues lists them, linked, before its consent", () => {
    const card = draftCard({
      kind: "bug",
      title: "Chain hangs",
      details: "d",
      match: { words: "a known problem: slow chain" },
      similar: [
        { number: 101, title: "Chain spinner hangs", url: "https://github.com/x/y/issues/101" },
        { number: 202, title: "Chain [mobile] stuck" },
      ],
    });
    expect(card).toContain(
      "\n\nMight already be filed:\n- [#101](https://github.com/x/y/issues/101) Chain spinner hangs\n- #202 Chain (mobile) stuck",
    );
    expect(card.indexOf("Adds to")).toBeLessThan(card.indexOf("Might already be filed"));
    expect(card.indexOf("Might already be filed")).toBeLessThan(card.indexOf("nothing is filed"));
    // the card's text is read as markdown: the matches are one list, each number a link out
    const list = readMarkdown(card).find((b) => b.kind === "list");
    expect(list?.kind === "list" ? list.items.length : 0).toBe(2);
    expect(linkPieces(card).filter((p) => p.kind === "url")).toEqual([
      { kind: "url", text: "#101", href: "https://github.com/x/y/issues/101" },
    ]);
  });
  it("a link that is not https stays plain text, never a link", () => {
    const card = draftCard({
      kind: "bug",
      title: "t",
      details: "d",
      similar: [{ number: 7, title: "x", url: "javascript:alert(1)" }],
    });
    expect(card).toContain("- #7 x");
    expect(card).not.toContain("javascript");
  });
  it("a draft with no similar issues reads exactly as before", () => {
    const plain = { kind: "bug", title: "t", details: "d" };
    expect(draftCard({ ...plain, similar: [] })).toBe(draftCard(plain));
    expect(draftCard(plain)).not.toContain("Might already be filed");
  });
});

describe("filing helpers", () => {
  it("infers the kind from the note", () => {
    expect(inferKind("the chart is broken")).toBe("bug");
    expect(inferKind("could you add a dark mode toggle")).toBe("feature");
    expect(inferKind("the rail could show my rank")).toBe("idea");
  });

  it("the scripted draft titles from the first line, capped at 80 chars", () => {
    const note = `${"x".repeat(100)}\nsecond line`;
    const d = scriptedDraft(note, "on the board");
    expect(d.title).toHaveLength(80);
    expect(d.details).toContain("on the board");
  });

  // #9390: a tagged filing's kind and title come from the member's words; the tag stays in details.
  const NEW_ISSUE_ROW = "Calendar · 2-Year FRN auction (first reopening of the October new issue)";
  it("infers the kind from the member's words, never the tag's label (#9390)", () => {
    expect(inferKind(taggedLine([{ label: NEW_ISSUE_ROW }], "the rail could show my rank"))).toBe(
      "idea",
    );
  });

  it("the scripted draft titles from the member's words, the tag kept in details (#9390)", () => {
    const label = "Calendar · Manufacturing and Trade · Inventories and Sales (October 2026 data)";
    const note = taggedLine([{ label }], "the date on this row is a day off");
    const d = scriptedDraft(note, "on the calendar");
    expect(d.title).toBe("the date on this row is a day off");
    expect(d.details).toContain(note);
  });

  it("the filed line carries the issue's link when there is one", () => {
    expect(filedLine(1170, "Fix it", "https://github.com/x/y/issues/1170")).toContain(
      "open it here: https://github.com/x/y/issues/1170",
    );
    expect(filedLine(7, "Fix it")).not.toContain("open it here");
  });

  // #6316: nothing builds a filing until `ready` lands, and none carries it the moment it's filed.
  it("the filing ops line says filed and waiting — never on the build queue, never shipped", () => {
    expect(OPS_LINE).toMatch(/filed · waiting to be picked/);
    expect(OPS_LINE).not.toMatch(/on the build queue/);
    expect(OPS_LINE).not.toMatch(/shipped/);
  });

  it("the message ops line names the M·02 unlock and never claims shipped", () => {
    expect(MESSAGE_OPS_LINE).toMatch(/M·02 is now unlocked/);
    expect(MESSAGE_OPS_LINE).not.toMatch(/shipped/);
  });
});

// #7543: a question about a filing already made is a check, never a new filing. "file" is the word
// for sending something new; "check" the word for where one stands, and her line says which.
describe("a status check is not a filing", () => {
  it.each([
    "what's the status of my issue?",
    "where is my feedback at?",
    "any update on #8673?",
    "what happened to the bug I filed",
    "has my feature request been built yet? is it shipped",
  ])("%s → answered as a check, nothing filed", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    expect(routeNote(note, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
  });

  it("says it checked, says nothing was filed, and links the Journal", () => {
    expect(STATUS_CHECK).toMatch(/^Moneypenny · checking, not filing: nothing new was filed\./);
    expect(linkPieces(STATUS_CHECK)).toContainEqual({
      kind: "place",
      text: "Journal",
      path: "/feedback",
    });
  });

  it.each([
    "I want to file feedback",
    "the status bar overlaps the chart",
    "where do I find my alpaca key?",
    "the ladder page loads blank on my phone",
  ])("%s → not a status check", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });

  // #9002: a status word and a filing noun in the same note is not enough. A new report, a
  // how-to-file question and a market question each go where they went before #8953.
  it.each([
    "bug: the status bar overlaps the chart",
    "I want to report a bug: where is my fill?",
    "I'd like to file a bug about the order status",
  ])("%s → a new report, into the filing question", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  // #9196: "my <filing>" alone claimed a filing already made, so a report written out in the
  // same line ("my feedback: …", "my biggest issue is …") was answered as a check, every time.
  it.each([
    "my feedback: the status bar overlaps the chart",
    "my biggest issue is the status bar overlapping the chart",
    "here's my bug report: the order status never updates",
    "my feature request: show the status of each order",
    "I want to submit my feedback: the status bar overlaps the chart",
    "file a bug: the status of my request never changes",
    "my bug is the order status never updates",
  ])("%s → a new report, into the filing question, the same way twice", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  it.each(["issue 8673: any update on it?", "what's the status of my bug report: the chart one?"])(
    "%s → a label on a numbered or asked-about filing is still a check",
    (note) => {
      expect(isStatusCheck(note)).toBe(true);
    },
  );

  it("where do I report a bug? → opens a filing", () => {
    const note = "where do I report a bug?";
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "say", lines: [FB_OPEN], flow: "fb" });
  });

  it("where do I request the paper balance? → the setup answer", () => {
    const note = "where do I request the paper balance?";
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "chat", fallback: SETUP_PATH });
  });

  it("a row ask about a market report → the nudge, not the filing line", () => {
    const note = 'About "ADP National Employment Report" (Dec 2): what happened last time?';
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "chat", fallback: [NUDGE] });
  });

  it.each(["where's the bug report I sent?", "any news on the issue we filed"])(
    "%s → the member's own filing, so a check",
    (note) => {
      expect(isStatusCheck(note)).toBe(true);
    },
  );

  // #9071: #9016 narrowed the match to three shapes and these wordings fell back into the filing
  // question, so with live chat off the member's next line filed a new issue.
  const FILED_URL = filedLine(8673, "x", "https://github.com/ejclark/skynet-capital/issues/8673")
    .match(/https:\S+/)?.[0]
    ?.replace(/\.$/, "");
  it.each([
    "what's the status of the issue I just filed?",
    "any news on the issue you filed for me?",
    "where is the issue I've filed?",
    "what's the status of my last feature request",
    "any update on my last two bug reports?",
    "what happened to my idea?",
    "any update on issue 8673?",
    `any update on ${FILED_URL}?`,
    "has the bug been fixed?",
    "any update on the issue?",
  ])("%s → a check, and the next line files nothing", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    const first = routeNote(note, "idle");
    expect(first).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
    if (first.kind !== "say") throw new Error("unreachable");
    expect(routeNote("it was about the chart freezing", first.flow).kind).not.toBe("file");
  });

  // The parent of #9016 (df5ca9891^) answered these as a check; replay them through the new match.
  it.each([
    "what's the status of my issue?",
    "where is my feedback at?",
    "any update on #8673?",
    "what happened to the bug I filed",
    "has my feature request been built yet? is it shipped",
  ])("%s → still a check, as before #9016", (note) => {
    expect(isStatusCheck(note)).toBe(true);
  });

  // A status word beside "the <filing>" claims nothing unless the word asks about a filing's news.
  it.each([
    "where's my ticket? the order didn't go through", // the order form, never a filing
    "where's the ticket I sent?",
    "any news on the jobs report?",
    "the issue is the progress bar never fills",
    "what happened to the bug fix in the chart, it's back",
  ])("%s → not a status check", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });

  // #9195: wordings the parent of #9016 answered as a check that still opened the filing question,
  // so with live chat off the member's next line filed a new issue titled with the question.
  it.each([
    "Where does my stale-price bug stand? Is anyone fixing it?",
    "what's the status of my wish?",
    "where's my wish?",
    "any update on issue number 8673?",
    "any update on yesterday's bug?",
    "any update on my P&L bug?",
    "what's the status of the issue?",
  ])("%s → a check, and the next line files nothing (#9195)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    const first = routeNote(note, "idle");
    expect(first).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
    if (first.kind !== "say") throw new Error("unreachable");
    expect(routeNote("it was about the chart freezing", first.flow).kind).not.toBe("file");
  });

  // The widened words still leave a report written out in the line, and a market report, alone.
  it.each([
    "my P&L bug: the status bar overlaps the chart",
    "my stale-price bug is the status of the order never updates",
    "my wish: show the status of each order",
  ])("%s → a new report, into the filing question (#9195)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  it.each([
    "any news on yesterday's jobs report?",
    "what's the status of the order? the chart shows the wrong fill",
  ])("%s → not a status check (#9195)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });

  // #9256: #9195's shapes matched only their literal tokens, so the nearest wordings of the same
  // questions (a "/" in the describing word, "no." or "# 8673", a noun other than "issue" before
  // the number, a day other than yesterday or today, "status on", "the issue's status") still
  // opened the filing question, and with live chat off the next line filed a new issue.
  it.each([
    "any update on my P/L bug?",
    "any update on issue no. 8673?",
    "any update on issue # 8673?",
    "what's the status of bug 8673?",
    "any update on last week's bug?",
    "any update on Monday's bug?",
    "what's the status on the issue?",
    "what's the issue's status?",
  ])("%s → a check, and the next line files nothing (#9256)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    const first = routeNote(note, "idle");
    expect(first).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
    if (first.kind !== "say") throw new Error("unreachable");
    expect(routeNote("it was about the chart freezing", first.flow).kind).not.toBe("file");
  });

  // The near misses stay where they were: a report written out, a market report, the order form.
  it.each([
    "my P/L bug: the status bar overlaps the chart",
    "my Day P/L issue is the status bar hiding the total",
  ])("%s → a new report, into the filing question (#9256)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  it.each([
    "any news on last week's jobs report?",
    "any update on Friday's jobs report?",
    "what's the status on the order? the chart shows the wrong fill",
    "what's the order's status? the fill never showed",
    "where's the ticket no. 3 I sent?",
  ])("%s → not a status check (#9256)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });

  // #9307: #9256's four widened shapes also matched a count ("bug 3 times", "idea 1"), a day's
  // report written out ("this morning's issue is …"), the feedback page by name ("the status on
  // the feedback page") and a badge ("the issue's status badge"). Beside a status word each was
  // answered "nothing new was filed", and with live chat off the member's report never was.
  it.each([
    "I hit this bug 3 times today, the status bar keeps covering the total",
    "found a bug 10 minutes ago, where is the best place to send it",
    "idea 1 would be a progress bar on the ladder",
    "this morning's issue is the status bar hiding my total",
    "last night's bug was the status bar covering the buy button",
    "the status on the feedback page never updates",
    "please show the status on the feedback page",
    "the issue's status badge is unreadable in dark mode",
  ])("%s → the filing question, not a status check (#9307)", (note) => {
    expect(routeNote(note, "idle")).not.toEqual({
      kind: "say",
      lines: [STATUS_CHECK],
      flow: "idle",
    });
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  // The narrowing keeps every filing #9256 meant: a marked number on any filing noun, a bare one
  // after "issue" or long enough to be an issue number, a day's filing asked after, and the
  // filing's own status.
  it.each([
    "what's the status of issue 12?",
    "what's the status of bug 8673?",
    "any update on idea #3?",
    "where is bug no. 7?",
    "any update on issue 4 I sent?",
    "any update on this morning's bug?",
    "this morning's issue — has it been fixed?",
    "what's the status on the feature?",
    "what's the bug's status?",
  ])("%s → still a check (#9307)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
  });

  // #9431: #9307's day branch wrote "<day>'s bug was about …" out as a report and stopped there, so
  // a plain status question beside it, or a numbered issue asked after, opened the filing question
  // and, with live chat off, the member's next line filed a new issue. "my …" had the same stop.
  it.each([
    "yesterday's bug was about the chart freezing, what's the status?",
    "What's the status? Yesterday's bug was about the chart freezing.",
    "what's the status of yesterday's issue? yesterday's issue was about the chart freezing",
    "any update on #8673? yesterday's bug was about the same chart freeze",
    "this morning's bug was the chart freezing, where is it?",
    "my bug was about the chart freezing, what's the status?",
    "any update on #8673? my bug was about the same chart freeze",
  ])("%s → a check, and the next line files nothing (#9431)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    const first = routeNote(note, "idle");
    expect(first).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
    if (first.kind !== "say") throw new Error("unreachable");
    expect(routeNote("no, I just wanted to know where it stands", first.flow).kind).not.toBe(
      "file",
    );
  });

  it("a check, then the day's filing described with a question, is a check again (#9431)", () => {
    expect(isStatusCheck("any update on this morning's bug?")).toBe(true);
    expect(isStatusCheck("this morning's bug was the chart freezing, where is it?")).toBe(true);
  });

  // The written-out clause itself still never counts: the status word is the report's subject.
  it.each([
    "yesterday's bug was the status bar hiding my total",
    "this morning's issue is the status bar hiding my total, it covers the buy button",
    "my bug was the progress bar on the ladder, it never fills",
  ])("%s → still the filing question (#9431)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  // #9202: the member names the filing verb first ("I filed a bug…"), with a verb the after-noun
  // list lacked ("requested", "raised", "had filed"), or as a wish beside a progress phrase. Each
  // opened the filing question, so with live chat off the next line filed a new issue.
  it.each([
    "I filed a bug yesterday, has it been fixed?",
    "I sent feedback last week, any update on it?",
    "we reported two bugs on Monday, any word?",
    "I've already submitted an idea, what happened to it?",
    "I requested a feature, is it built yet?",
    "what's the status of my wish?",
    "what happened to the wish I sent?",
    "what's the status of the feature I requested?",
    "what's the status of the issue I raised?",
    "what's the status of the issue I had filed?",
    "what happened to the issue I raised?",
    "what happened to the feature I'd requested?",
    "has the wish been built?",
    "any update on that wish?",
  ])("%s → a check, and the next line files nothing (#9202)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    const first = routeNote(note, "idle");
    expect(first).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
    if (first.kind !== "say") throw new Error("unreachable");
    expect(routeNote("no, I just wanted to know where it stands", first.flow).kind).not.toBe(
      "file",
    );
  });

  // The verb-first shape needs the filing noun right after the verb: a member who did something
  // else, or who files a new report that mentions a status, still reaches the filing question.
  it.each([
    "I filed my taxes, where is the status page?",
    "I sent an order and the status never updated, that's a bug",
    "I made a trade, where is the status of my fill?",
    "I want to report a bug: has the fill been picked up?",
    "I'd like to file a wish: show the status of each order",
  ])("%s → not a status check (#9202)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });

  // #9298: the verb-first shape read any "I/we <verb> … <filing noun>" as a filing already made, so
  // "report" the verb ("I logged in to report a bug"), "feature" and "feedback" in their everyday
  // sense ("the new feature", "the feedback page") and a request sent somewhere else were each
  // answered as a status check, and with live chat off the member's report was never filed.
  it.each([
    "I logged in to report a bug, the status bar overlaps the chart",
    "I logged in to request a feature that shows the status of each order",
    "I gave the new feature a try and the status never updates",
    "I opened the feedback page and the status column is missing",
    "I logged in to report a bug: the chart is blank. Did anyone get the same?",
  ])("%s → the filing question, and the next line files it (#9298)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
    expect(routeNote("it happens on every page after a reload", "fb2")).toEqual({
      kind: "file",
      answer: "it happens on every page after a reload",
    });
  });

  it("a request sent to Alpaca is a setup question, not a status check (#9298)", () => {
    const note = "I submitted a request to alpaca for api keys, where do I paste them?";
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "chat", fallback: SETUP_PATH });
  });

  // #9359: the nearest wordings of #9298's own rows. "the", "this", "that" or "your" slipped in as
  // the one describing word, a part of the app was read only one word on and only as a singular
  // noun, the my/our shape had no part-of-the-app guard at all, and bare "Feedback" after "opened"
  // is the screen (Profile → Feedback). Each was answered as a check, so nothing was filed.
  it.each([
    "I gave the feature a try and the status never updates",
    "I gave this feature a try and the status never updates",
    "I gave that feature a try and the status never updates",
    "I gave your feature a try and the status never updates",
    "I opened Feedback and the status column is missing",
    "I opened the feedback journal and the status column is missing",
    "I opened the feedback list and the status column is missing",
    "I opened the feedback history and the status column is missing",
    "I opened the feedback pages and the status column is missing",
    "I opened my feedback page and the status column is missing",
    "I opened my feedback journal and the status column is missing",
  ])("%s → the filing question, and the next line files it (#9359)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  // "issue" is still a feedback word, so this line reaches the filing question, not the setup path:
  // what #9359 fixes is the status line it got, which told her nothing new was filed.
  it("an issue raised with Alpaca support is not a status check (#9359)", () => {
    const note =
      "I raised an issue with alpaca support and they said to regenerate the keys, where do I paste them?";
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle").kind).not.toBe("say");
  });

  // The narrowing leaves a filing the member made a check: a count or "my" still leads it, and a
  // filing sent with something ("with a screenshot") or to Moneypenny is still theirs.
  it.each([
    "I filed a bug with a screenshot yesterday, any update on it?",
    "I sent my feedback to you last week, what's the status?",
    "I opened an issue about the chart, where does it stand?",
    "what's the status of my feedback?",
  ])("%s → still a check (#9359)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
  });

  // #9392: #9359's "sent elsewhere" guard refused any filing followed by "with" or "to" plus
  // alpaca, support or broker, which is also how a member names what the bug is about ("an issue
  // with alpaca sync") or what a feature is for ("a feature to support trailing stops"). Each was
  // asked the filing question, and with live chat off the next line filed a new issue.
  it.each([
    "I reported an issue with alpaca sync last week, any update on it?",
    "I filed a bug with the alpaca connection yesterday, has it been fixed?",
    "I reported a bug with the broker balance last week, any update on it?",
    "I requested a feature to support trailing stops last week, any update on it?",
    "I've already submitted an idea to support dark mode, what happened to it?",
    "I sent feedback to support last week, any update on it?",
    "I requested a feature to support alpaca options, any update on it?",
  ])("%s → still a check (#9392)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    expect(routeNote(note, "idle").kind).toBe("say");
  });

  // What the guard is for: a filing raised with an outside desk was sent elsewhere.
  it.each([
    "I raised an issue with alpaca support and they said to regenerate the keys, where do I paste them?",
    "I raised an issue with my broker's support team last week, any update on it?",
    "I sent feedback to alpaca last week, any update on it?",
    "I reported a bug to my broker yesterday, has it been fixed?",
    "I raised an issue with alpaca and they said to regenerate the keys, any update on it?",
  ])("%s → not a check: it was sent elsewhere (#9392)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });

  // #9391: #9359 barred "the", "this" and "that" before the filing noun after every sent verb, when
  // only "gave the feature a try" and "opened the feedback page" name a part of the app. "I filed
  // the bug" is the member's own filing, so each of these got the filing question and, with live
  // chat off, the next line ("no, I just wanted to know where it stands") was filed as a new issue.
  it.each([
    "I filed the bug with a screenshot yesterday, any update on it?",
    "I filed the bug yesterday, any update?",
    "I reported this bug last week, any update on it?",
    "I sent the feedback last week, any update on it?",
    "I raised the issue last week, what's the status?",
    "I opened the issue about the chart, where does it stand?",
    "I submitted those ideas on Monday, any update on them?",
    "I logged that stale-price bug this morning, where does it stand?",
    "What's the status? I filed the bug yesterday.",
  ])("%s → a check again, nothing filed (#9391)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    expect(routeNote(note, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
  });

  // The two verbs #9359 was about keep the bar: "gave the" and "opened the feedback/feature" are a
  // part of the app tried, never a filing, and "the feedback list" is the screen.
  it.each([
    "I gave the bug fix a try and the status never updates",
    "I opened the feature and the status column is missing",
    "I opened the feedback and the status column is missing",
    "I filed the feedback list and the status column is missing",
  ])("%s → still the filing question (#9391)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });

  // #9252: #9207 read a filing noun as a label ("my bug report: …") or "my <filing> was about …"
  // as a report written out, and stopped there, so a question about that filing in the same line
  // opened the filing question and, with live chat off, the next line filed a new issue.
  it.each([
    "My feature request — has it been built yet?",
    "my bug report: any update on it?",
    "what's the status of my issue? my issue was about the chart freezing",
    "my last bug report was about the order form. is it fixed?",
    "my bug: has it been fixed?",
    "My bug is a week old, any update on it?",
    "Status request: issue #8673",
    "my wish - any update on it?",
    "my feedback: did it get picked up?",
    "my idea from Monday: where does it stand?",
    "our bug report — any news on it?",
    "my issue was about the order form, what happened to it?",
    "my bug: any update?",
    "my feature request is a week old. Is anyone working on it?",
  ])("%s → a check, and the next line files nothing (#9252)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    const first = routeNote(note, "idle");
    expect(first).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
    if (first.kind !== "say") throw new Error("unreachable");
    expect(routeNote("no, I only want to know where it stands", first.flow).kind).not.toBe("file");
  });

  // The question has to be about the filing itself: a report that only describes a screen, even
  // with "update" or "is it" in it, still reaches the filing question.
  it.each([
    "my bug is the order status never updates, is it just me?",
    "my feedback: the update on the chart is slow",
    "my bug: the progress bar on the order never fills",
    "my feature request: show any update on my order as it fills",
    "my bug: the status of my order never updates",
  ])("%s → a new report, into the filing question (#9252)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  // #9304: after a label, #9252 read its question shapes anywhere in the line, and the shapes also
  // match a report's own words ("update on this chart", "any news", "did it get filled?"). Each of
  // these was answered "nothing new was filed" with live chat off, so the report was never filed.
  it.each([
    "my bug: my order vanished from the list, did it get filled?",
    "my feedback: the update on this chart is slow",
    "feature request: a daily update on this ticker",
    "my bug: the news tab doesn't show any news",
    "my bug: my AAPL position is gone, what happened to it?",
    "my feature request: show any update on this order as it fills",
    "my bug: the status of it never updates",
    "my feedback: is this live data or simulated? the label doesn't say",
    "my bug: the order time looks off, is it in UTC?",
    "my bug: the status of the jobs report never changes after the release",
  ])("%s → a new report, into the filing question (#9304)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  // #9399: #9304's rule covered a label only. "my <filing> is that/the …" and the wish shapes
  // ("my wish list: …") write the report out just as a label does, so the shapes read anywhere
  // matched its own words again, and with live chat off nothing was filed. The prefixed labels
  // (her name, the row asks' own prefix) were closed by #9449 and stay here as regression rows.
  it.each([
    "my bug is that my AAPL position is gone, what happened to it?",
    "my bug is the news tab doesn't show any news",
    "my feedback is that the update on this chart is slow",
    "my wish list: 1. news on this ticker 2. dark mode",
    "About my AAPL position: my bug is that my AAPL position is gone, what happened to it?",
    "Moneypenny, my bug: the news tab doesn't show any news",
    'About "ADP National Employment Report" (Dec 2): my bug: the news tab doesn\'t show any news',
    "About my AAPL position: my bug: my AAPL position is gone, what happened to it?",
    "well, my bug: the news tab doesn't show any news",
  ])("%s → a new report, into the filing question (#9399)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  // …while a written-out filing asked after first, or a wish list asked after at once, is a check.
  it.each([
    "my wish list: any update on it?",
    "any update on #8673? my bug is the same chart freeze",
    "my issue was about the order form, what happened to it?",
    "My bug is a week old, any update on it?",
  ])("%s → still a check (#9399)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
  });

  // #9524: #9480 read the clause test on the words before the written filing only, so a clause
  // naming an old filing beside a status word ("issue 8673 has been fixed") counted once "my new
  // bug is that …" was cut off it. The clause is the line's own: one that runs on into the written
  // filing is the new report's, as on #9480's parent.
  it.each([
    "Thanks, issue 8673 has been fixed. My new bug is that the ladder page is blank.",
    "issue 8673 has been fixed but my bug is that the chart still freezes",
    "I filed a bug yesterday about the status bar and my idea is to move it to the top",
  ])("%s → a new report, into the filing question (#9524)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  // …while a label followed straight away by the question is still a check.
  it.each([
    "my bug report: is it live yet?",
    "my feedback - did it get looked at?",
    "Hi, my feature request: is it in progress?",
    "my bug: what's the status of it?",
  ])("%s → still a check (#9304)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
  });

  // #9396: "status update", "status check" and "progress update" ask after a filing only as the
  // line's own label ("Status request: issue #8673"). #9304 carried that line-start shape into the
  // test on the words after a label, so a report that opens with one of those phrases ("my feature
  // request: status update when a bot trades") was answered "nothing new was filed", every time.
  it.each([
    "my feature request: status update when a bot trades",
    "feature request: status update for each order",
    "my idea: progress update on each ladder rung",
    "my bug: status check on the bots page spins forever",
  ])("%s → the filing question, and the next line files it (#9396)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
    expect(routeNote("it happens on every page after a reload", "fb2")).toEqual({
      kind: "file",
      answer: "it happens on every page after a reload",
    });
  });

  // …while the phrase asked about the filing itself, after a label, is still a check.
  it.each([
    "Status request: issue #8673",
    "my bug report: status update?",
    "my bug: status update on it?",
    "my bug: status update please",
    "my feature request: status check on it",
    "my bug: status update on my bug report?",
    "my bug: any update?",
    "my bug: has it been fixed?",
  ])("%s → still a check (#9396)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
  });

  // #9255: "wish" is also a verb ("I wish you gave…", the Journal composer's own stem) and a
  // possessive that carries the wish itself ("my wish is to…"). A new wish holding a status word
  // is a new filing, so with live chat off it reaches the filing question, never "nothing new".
  it.each([
    "I wish you gave me a progress bar on each order",
    "I wish you sent me an update on my fills",
    "I wish you made the status of each order easier to find",
    "my wish is to see the status of each order",
    "my wish would be a progress bar on the ladder",
    "my wish for the app: show order status on the chart",
    "my wish list: 1. status of each order 2. dark mode",
  ])("%s → a new wish, into the filing question (#9255)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  // A wish already sent, named with "the", "that" or "my", is still a check.
  it.each([
    "what happened to the wish you made for me?",
    "any update on that wish I left?",
    "where's my wish list?",
    "my wish for dark mode, any update on it?",
  ])("%s → still a check (#9255)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
  });

  // #9303: a describing word between "the" and "wish" ("the last wish", "the dark mode wish"), or a
  // count in front of it ("both wishes", "two wishes"), still names a wish already sent. With live
  // chat off each opened a filing, and the member's next line, whatever it said, was filed as one.
  it.each([
    "what happened to the last wish I sent?",
    "any update on the dark mode wish I sent?",
    "any progress on the two wishes I sent?",
    "what happened to both wishes I sent?",
    "what's the status of the last wish I made?",
    "where are any wishes we sent?",
  ])("%s → a check, and the next line files nothing (#9303)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    expect(routeNote(note, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
    expect(routeNote("never mind", "idle").kind).not.toBe("file");
  });

  // …while "I wish" stays the verb, even with words in front of it: a new wish, into the question.
  it.each([
    "the one thing I wish you made easier is the status of each order",
    "the last thing we wish you sent is an update on every fill",
  ])("%s → still a new wish (#9303)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  // #9356: the guard on noun "wish" wanted a listed determiner at most two plain words back, so
  // three describing words, a quoted title, "another" or "several", or a preposition with no
  // determiner ("what happened to last wish…") opened a filing, and the next line was filed.
  it.each([
    "what happened to the last dark mode wish I sent?",
    "any update on the option chain filter wish I sent?",
    'what happened to the "dark mode" wish I sent?',
    "what happened to the “dark mode” wish I sent?",
    "what happened to last wish I sent?",
    "any update on another wish I sent?",
  ])("%s → a check, and the next line files nothing (#9356)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    expect(routeNote(note, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
  });

  // The nearby wordings, crossed: each status phrase against each way of naming a sent wish.
  const ASKS = [
    "what happened to %?",
    "any update on %?",
    "what's the status of %?",
    "where does % stand?",
    "has % been built?",
    "any word on %?",
  ];
  const SENT_WISHES = [
    "the last dark mode wish I sent",
    "the option chain filter wish I sent",
    "the last option chain filter wish I sent",
    'the "dark mode" wish I sent',
    "the “option chain filter” wish we sent",
    "another wish I sent",
    "several wishes we sent",
    "six wishes I sent",
    "the dark mode wish you made for me",
  ];
  it.each(ASKS.flatMap((ask) => SENT_WISHES.map((wish) => ask.replace("%", wish))))(
    "%s → a check (#9356)",
    (note) => {
      expect(isStatusCheck(note)).toBe(true);
    },
  );

  // …and the widened guard leaves the verb alone: a subject, an adverb or "we all" in front of
  // "wish" is still a new wish, into the question.
  it.each([
    "I really wish you made the status of each order easier to find",
    "on the ladder I wish you sent an update on each fill",
    "we all wish you made a progress bar on each order",
    "honestly they both wish you sent an update on every fill",
    "for the last two weeks I just wish you made the status of each fill clearer",
  ])("%s → still a new wish (#9356)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  // #9394: the adverbs that keep "wish" a verb were refused anywhere among the describing words,
  // so a wish described with one ("that really important wish") or named with one ("the do not
  // disturb wish") opened a filing, and the next line was filed. Only right before "wish" do
  // they make it the verb.
  const DESCRIBED_WISHES = [
    "that really important wish I sent",
    "the really long wish I sent",
    "the still open wish I sent",
    "that also important wish I sent",
    "the just released wish I sent",
    "the do not disturb wish I sent",
    "the always show greeks wish I sent",
  ];
  it.each(ASKS.flatMap((ask) => DESCRIBED_WISHES.map((wish) => ask.replace("%", wish))))(
    "%s → a check (#9394)",
    (note) => {
      expect(isStatusCheck(note)).toBe(true);
    },
  );

  it("any update on that really important wish I sent? → a check, and the next line files nothing (#9394)", () => {
    const note = "any update on that really important wish I sent?";
    expect(routeNote(note, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
    expect(routeNote("never mind", "idle").kind).not.toBe("file");
  });

  // …while an adverb leaning on "wish", or a subject anywhere before it, still makes it the verb.
  it.each([
    "the users really wish you made the status of each order easier to find",
    "the kids all wish you sent an update on every fill",
    "the traders do wish you made a progress bar on each order",
    "the one thing I personally wish you made is the status of each order",
  ])("%s → still a new wish (#9394)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  it("opening a filing on an issue is never a check, contraction and all", () => {
    expect(isStatusCheck("I'd like to add something to issue #12 — any update on it?")).toBe(false);
  });

  // #9253: the opener and the label matched only at the very start of the line, and only a straight
  // apostrophe. The ✎ mark prefixes the line with its tags, a phone types "’", and a greeting or
  // "this is" can come first; each sent a report written out in the line to the status check.
  const REPORTS = [
    "my feedback: the status bar overlaps the chart",
    "here’s my bug report: the order status never updates",
    "I’d like to submit my feedback: the status bar overlaps the chart",
    "Hi, my feedback: the status bar overlaps the chart",
    "this is my feedback: the status bar overlaps the chart",
    "my feedback is: the status bar overlaps the chart",
    "can you file a bug: the status of my request never changes",
    "I want to share my feedback: the status bar overlaps the chart",
  ];
  it.each(REPORTS)("%s → a new report, into the filing question (#9253)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  const LABELS = ["Market", "Party · the house bot", "Calendar · CPI (Dec 10)"];
  it.each(LABELS.flatMap((label) => REPORTS.map((note) => [label, note] as const)))(
    "✎ %s: %s → still a new report with the tag in front (#9253)",
    (label, note) => {
      const line = taggedLine([{ label }], note);
      expect(isStatusCheck(line)).toBe(false);
      expect(routeNote(line, "idle")).toEqual({ kind: "ask", note: line });
    },
  );

  // #9306: the app's own labels can hold a colon-plus-space (a quest's "Take profit: sell…", the
  // calendar's "Next: …", an event name). The tag still ends where the member's words start, so
  // the line routes as it does untagged or under "Market".
  const COLON_LABELS = [
    "Quests · Take profit: sell your 2 CRWV $90 calls (Nov 20)",
    "Quests · Time stop: sell your 2 CRWV $90 calls (Nov 20)",
    "Calendar · Next: MRVL quarterly results",
    "Calendar · Manufacturing and Trade: Inventories and Sales (October 2026 data) (Wed, Dec 16)",
  ];
  it.each(
    COLON_LABELS.flatMap((label) =>
      [
        "can you file a bug: the status of my request never changes",
        "file a bug: the status of my request never changes",
      ].map((note) => [label, note] as const),
    ),
  )("✎ %s: %s → a new report, not a check (#9306)", (label, note) => {
    const line = taggedLine([{ label }], note);
    expect(isStatusCheck(line)).toBe(false);
    expect(routeNote(line, "idle")).toEqual({ kind: "ask", note: line });
  });
  it.each(COLON_LABELS)("✎ %s: Status request: issue #8673 → still a check (#9306)", (label) => {
    const line = taggedLine([{ label }], "Status request: issue #8673");
    expect(routeNote(line, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
  });
  it.each(["", "Market"])("the controls hold under tag '%s' (#9306)", (label) => {
    const at = (note: string) => (label ? taggedLine([{ label }], note) : note);
    for (const note of [
      "can you file a bug: the status of my request never changes",
      "file a bug: the status of my request never changes",
    ])
      expect(routeNote(at(note), "idle")).toEqual({ kind: "ask", note: at(note) });
    expect(routeNote(at("Status request: issue #8673"), "idle")).toEqual({
      kind: "say",
      lines: [STATUS_CHECK],
      flow: "idle",
    });
  });

  // The lead-in is a short list, never any word: a line that asks about a filing stays a check
  // with the tag, the greeting or the curly apostrophe in front.
  it.each([
    "what’s the status of my bug report: the chart one?",
    "where’s the bug report I sent?",
    "Hi, any update on my feedback?",
    taggedLine([{ label: "Market" }], "any update on my bug report?"),
    taggedLine([{ label: "Market" }], "what's the status of my bug report: the chart one?"),
  ])("%s → still a check (#9253)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
  });

  // #9203: the status phrase and the filing were each matched anywhere in the line, in any order,
  // so a new idea or report that held both ("my idea is to show the status…", "the issue is the
  // news on… never loads", "issue 1: … issue 2: …") was answered "nothing new was filed".
  it.each([
    "my idea is to show the status of each bot on the landing page",
    "the feature I'd like is a daily update on my positions",
    "the chart is freezing again, I thought that issue had been fixed",
    "can you check on this bug: the orders page is blank",
    "the issue is the news on the landing page never loads",
    "issue 1: where is the search box? issue 2: the chart is blank",
    "same as issue 8673 but on the ladder page: the status never updates",
  ])("%s → a new report, into the filing question (#9203)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  it.each(["has the bug been fixed?", "any update on the issue?", "what happened to my idea?"])(
    "%s → still a check (#9203)",
    (note) => {
      expect(isStatusCheck(note)).toBe(true);
    },
  );

  // #9310: #9203's "asked after in a later clause" read ran ASKS_AFTER_IT over the whole rest of
  // the line after the first filing named, so a new report that mentions an old issue on its way
  // and closes on a question ("has this been reported already?") was answered "nothing new was
  // filed". The filing has to be what the line is about: near its start, the question right after.
  const NEW_REPORTS = [
    "Not sure if this is related to issue 8673, but the fills page is blank.",
    "issue 8673 was closed but the chart still freezes on my phone.",
    "The fills page is blank again, maybe related to #8673.",
    "Same as bug 8673 but on the ladder page, the order form never loads.",
    "After issue 8673 was fixed the P/L column shows dashes.",
    "Like my bug report last week, the bots page is empty after login.",
    "Since #8673 shipped, the alerts page shows yesterday's prices.",
    "I filed a bug about the chart before, but now the positions tab is blank too.",
  ];
  const CLOSINGS = [
    "Has this been reported already?",
    "Is anyone looking at this?",
    "Are you looking into it?",
    "Did you get my screenshot?",
    "Is it in the latest release?",
    "Any news?",
    "Has this been tested on mobile?",
    "Any update?",
  ];
  it.each([
    "Not sure if this is related to issue 8673, but the fills page is blank. Has this been reported already?",
    "issue 8673 was closed but the chart still freezes on my phone, has this been tested on mobile?",
  ])("%s → a new report, into the filing question (#9310)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  it("no new report naming an earlier filing reads as a check, whatever question closes it (#9310)", () => {
    const read = NEW_REPORTS.flatMap((r) => CLOSINGS.map((c) => `${r} ${c}`)).filter(isStatusCheck);
    expect(read).toEqual([]);
  });

  it.each([
    "issue 8673: any update on it?",
    "my idea from Monday: where does it stand?",
    "#8673 — has it been fixed yet?",
    "bug 8673, any news?",
    "Following up on issue 8673, has it been fixed?",
    "Hi, my bug report from Monday: is it fixed yet?",
    "issue 8673 I filed last week, any update?",
  ])("%s → a filing named, then asked after: still a check (#9310)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
  });

  // #9434: #9310 anchored the question at the start of what follows the filing, but only "any" or
  // "what's the" could stand before a status shape there. A question that opens on "is there", "can
  // I get", "do you know" or "is anyone" got the filing question, and "never mind" filed an issue.
  it.each([
    "Issue 8673: is there any update on it?",
    "issue 8673 - can I get an update on it?",
    "I filed a bug yesterday! Do you know what happened to it?",
    "my bug report from Monday: is there any news on it?",
    "I filed a bug yesterday, is anyone working on it?",
  ])("%s → a filing named, then a question opener: a check (#9434)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    expect(routeNote(note, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
  });

  // Closers that hold no STATUS_WORDS, so only the read after the filing could take them for a
  // check. ("Is there any update on it?" closing these reports already reads as a check on main,
  // through #9203's same-clause rule, since a full stop never ends a clause there: #9444.)
  it("an opener before the closing question still leaves a new report a filing (#9434)", () => {
    const opened = [
      "Is anyone working on it?",
      "Is someone looking into it?",
      "Are you working on it?",
      "Is there anyone looking at it?",
      "Can we have an update about it?",
      "Does anyone know what's happening with it?",
    ];
    const read = NEW_REPORTS.flatMap((r) => opened.map((c) => `${r} ${c}`)).filter(isStatusCheck);
    expect(read).toEqual([]);
  });

  // #9403: #9310's 4-word tail cut off a filing described by what it was about ("a bug with the
  // chart on Monday", 5 words) before a plain "any update?", which then opened a new filing.
  it.each([
    "I reported a bug with the chart on Monday, any update?",
    "I reported a bug with the positions page on Monday, any update?",
    "my feature request about the dark mode toggle for charts, any news?",
    "issue 8673 about the fills page on my phone, any update on it?",
  ])("%s → a filing described, then the plain question: a check (#9403)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    expect(routeNote(note, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
  });

  it.each([
    // A longer tail is a check only before the plain question, never before "has this been…".
    "I reported a bug with the chart on Monday, has this been reported already?",
    // A tail that turns into its own clause is a new report, whatever its length.
    "Same as bug 8673 but on the ladder page today, any update?",
    "After issue 8673 was fixed the chart froze again, any update?",
  ])("%s → a longer tail that is not a description: not a check (#9403)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });

  // #9308: #9203 asked the status phrase and the filing to share a clause, and read a later clause
  // only for a question about "it". So a plain question in the clause beside the filing, before it
  // or after it, opened the filing question and the member's next line filed a new issue.
  const ASKED_BESIDE = [
    "What's the status? I filed a bug yesterday.",
    "I filed a bug yesterday - what's the status?",
    "issue 8673: what's the status?",
    "what's the status? https://github.com/ejclark/skynet-capital/issues/8673",
  ];
  it.each(ASKED_BESIDE)("%s → a check, and the next line files nothing (#9308)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
    const first = routeNote(note, "idle");
    expect(first).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
    const flow = first.kind === "say" ? first.flow : "fb2";
    expect(routeNote("no, I just wanted to know where it stands", flow).kind).not.toBe("file");
  });

  const NAMED_FILINGS = [
    "I filed a bug yesterday",
    "issue 8673",
    "#8673",
    "my bug report",
    "my last two feature requests",
    "yesterday's bug",
    "the issue I just filed",
    "we reported two bugs",
    "the wish you made for me",
    "https://github.com/ejclark/skynet-capital/issues/8673",
  ];
  const PLAIN_ASKS = [
    "what's the status",
    "what is the status",
    "status",
    "status update",
    "any update",
    "any news",
    "any word yet",
    "any progress",
    "where does it stand",
    "where is it at",
    "has it been fixed",
    "is it done yet",
    "did it get picked up",
    "what happened to it",
  ];
  it("a plain status question beside the filing, either side, is a check (#9308)", () => {
    const missed: string[] = [];
    for (const filing of NAMED_FILINGS) {
      for (const ask of PLAIN_ASKS) {
        for (const line of [`${ask}? ${filing}.`, `${filing} - ${ask}?`, `${filing}: ${ask}?`]) {
          if (!isStatusCheck(line)) missed.push(line);
        }
      }
    }
    expect(missed).toEqual([]);
  });

  // …while a clause that names something else stays a report: the plain question has to be the
  // whole clause, so "where is the search box" or "the status never updates" is not one.
  it.each([
    "issue 1: where is the search box? issue 2: the chart is blank",
    "same as issue 8673 but on the ladder page: the status never updates",
    "issue 8673: the status bar is blank again",
  ])("%s → still a new report (#9308)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });

  // #9430: #9308's beside rule took any clause that only OPENED with a question shape ("Has this
  // been…", "Was this done…", "Is this being…") and any neighbour that named a filing ANYWHERE, a
  // "My feedback:" label or a "Bot #2" included. So a new report with its question moved to the
  // front was answered "nothing new was filed", and its follow-up got the nudge.
  it.each([
    "Has this been reported already? Not sure if this is related to issue 8673, but the fills page is blank.",
    "Has this been tested on mobile? issue 8673 was closed but the chart still freezes on my phone.",
    "Was this done on purpose? My feedback: the new layout hides my P/L.",
    "An update: issue 8673 is still broken after the fix",
    "Is this being counted twice? Bot #2 shows the wrong trade.",
  ])("%s → a new report, never a check (#9430)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).not.toEqual({
      kind: "say",
      lines: [STATUS_CHECK],
      flow: "idle",
    });
  });

  it("no new report naming an earlier filing reads as a check with its question in front (#9430)", () => {
    const read = NEW_REPORTS.flatMap((r) => CLOSINGS.map((c) => `${c} ${r}`)).filter(isStatusCheck);
    expect(read).toEqual([]);
  });

  it("…nor with its question last after any clause end (#9430)", () => {
    const read = NEW_REPORTS.flatMap((r) =>
      ["!", "?", ";", " -", " —"].flatMap((j) =>
        CLOSINGS.map((c) => `${r.replace(/\.$/, "")}${j} ${c}`),
      ),
    ).filter(isStatusCheck);
    expect(read).toEqual([]);
  });

  it.each([
    "has it been fixed yet? issue 8673.",
    "Has it been picked up? I filed a bug yesterday.",
    "is anyone working on it? #8673",
    "issue 8673: has it been looked at?",
    "What's the status? I filed a bug yesterday about the chart on my phone.",
  ])("%s → the question whole, beside the filing alone: still a check (#9430)", (note) => {
    expect(isStatusCheck(note)).toBe(true);
  });

  it.each([
    "Any update? My feedback: the new layout hides my P/L.",
    "Any update? Bot #2 shows the wrong trade.",
    "Any update? issue 8673 is still broken",
  ])("%s → a plain question beside a report or a label: not a check (#9430)", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });

  it("an answer inside the feedback questions stays the filing's answer", () => {
    expect(routeNote("where is my status bar? it's gone", "fb")).toMatchObject({ kind: "ask" });
    expect(routeNote("the issue's status never updates", "fb2")).toMatchObject({ kind: "file" });
  });
});
