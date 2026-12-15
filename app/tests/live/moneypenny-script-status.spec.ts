import type { EditionDate, EditionStory } from "../../src/live/edition";
import { chatQuestion, eventQuestion } from "../../src/live/landing-ask";
import { timing, useMoneypenny } from "../../src/live/moneypenny";
import { isStatusCheck, NUDGE, routeNote, STATUS_CHECK } from "../../src/live/moneypenny-script";
import { stubFetch } from "../shell/moneypenny-dock-harness";

// #9309: #9265 tied "the <filing>" to its status phrase with three adjacent shapes, a lookahead
// that refused a colon or dash after the noun, and a 40-character window. So status questions its
// parent answered as a check ("has the feature request been built?", "any update on the issue —
// it's been a week") opened the filing question, and the member's next line filed a new issue.

const QUESTIONS = [
  "has the feature request been built?",
  "has the issue already been fixed?",
  "any update on the issue — it's been a week",
  "the bug where the chart freezes when I scroll on mobile, is it fixed?",
  "the bug, has it been fixed?",
  "hasn't the bug been fixed?",
  "any word about the bug?",
];

describe("a status question about 'the <filing>' (#9309)", () => {
  let realFetch: typeof globalThis.fetch;
  beforeEach(() => {
    realFetch = globalThis.fetch;
    timing.typingMs = 0;
    timing.opsMs = 0;
    localStorage.clear();
    useMoneypenny.getState().reset();
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  // Live chat off, feedback on, coach off, flow idle: the scripted lane answers, as in the audit.
  it.each(QUESTIONS)(
    "%s → a check through the real store, and the next line files nothing",
    async (question) => {
      const calls: { url: string; body: unknown }[] = [];
      stubFetch(
        {
          "/api/companion": () => ({ enabled: false }),
          "/api/feedback": (body) =>
            body
              ? { ok: true, url: "https://github.com/x/y/issues/1", number: 1 }
              : { enabled: true, coachEnabled: false, followupEnabled: false, recent: [] },
        },
        calls,
      );
      const { send } = useMoneypenny.getState();
      await send(question);
      await send("no, I just wanted to know where it stands");
      const said = useMoneypenny.getState().messages.map((m) => m.text);
      expect(said).toContain(STATUS_CHECK);
      expect(calls.filter((c) => c.url === "/api/feedback" && c.body).map((c) => c.body)).toEqual(
        [],
      );
    },
  );

  // The parent of #9265 answered every one of these as a check; the grid keeps the forms that
  // name "the <filing>" and ask how it is coming along, across the filing names a member uses.
  const FILINGS = [
    "the bug",
    "the issue",
    "the feature",
    "the feature request",
    "the idea",
    "this bug",
    "that issue",
    "the wish",
    "the feedback",
  ];
  const FORMS = [
    "has {f} been fixed?",
    "has {f} been built yet?",
    "has {f} already been fixed?",
    "hasn't {f} been fixed?",
    "have {f} been picked up?",
    "any update on {f}?",
    "any update on {f} — it's been a week",
    "any update on {f} - it's been days",
    "any news on {f}?",
    "any word on {f}?",
    "any word about {f}?",
    "is there an update on {f}?",
    "{f}, has it been fixed?",
    "{f} — has it been built yet?",
    "{f}, is it fixed?",
    "{f}, any word?",
    "{f} I mentioned last week, is it done?",
    "{f} where the chart freezes when I scroll on mobile, is it fixed?",
    "can you check on {f}?",
  ];
  it("every form × filing name is a check", () => {
    const missed = FILINGS.flatMap((f) => FORMS.map((form) => form.replace("{f}", f))).filter(
      (line) => !isStatusCheck(line),
    );
    expect(missed).toEqual([]);
  });

  // #9203's reports stay reports: the phrase still has to point at the filing.
  it.each([
    "the feature I'd like is a daily update on my positions",
    "the chart is freezing again, I thought that issue had been fixed",
    "can you check on this bug: the orders page is blank",
    "can you check on this bug — the orders page is blank",
    "the issue is the news on the landing page never loads",
    "the bug is that the chart freezes. is it just me?",
    "the feature request page is blank. is it fixed in the next build?",
    "the news about the feature launch is wrong on the landing page",
  ])("%s → still a new report", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });
});

// #9434: #9310 made the question open what follows the filing, but let only "any" or "what's the"
// stand in front of a status shape. "Issue 8673: is there any update on it?" got the filing
// question, and "never mind" filed a new issue titled with the member's question.
describe("a filing named, then a question that opens with 'is there' or 'can I get' (#9434)", () => {
  let realFetch: typeof globalThis.fetch;
  beforeEach(() => {
    realFetch = globalThis.fetch;
    timing.typingMs = 0;
    timing.opsMs = 0;
    localStorage.clear();
    useMoneypenny.getState().reset();
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const LINES = [
    "Issue 8673: is there any update on it?",
    "issue 8673 - can I get an update on it?",
    "I filed a bug yesterday! Do you know what happened to it?",
    "my bug report from Monday: is there any news on it?",
    "I filed a bug yesterday, is anyone working on it?",
  ];
  const FOLLOW_UPS = ["no, I just wanted to know where it stands", "never mind"];
  it.each(LINES.flatMap((line) => FOLLOW_UPS.map((next): [string, string] => [line, next])))(
    "%s, then %s → a check through the real store, nothing filed",
    async (line, next) => {
      const calls: { url: string; body: unknown }[] = [];
      stubFetch(
        {
          "/api/companion": () => ({ enabled: false }),
          "/api/feedback": (body) =>
            body
              ? { ok: true, url: "https://github.com/x/y/issues/1", number: 1 }
              : { enabled: true, coachEnabled: false, followupEnabled: false, recent: [] },
        },
        calls,
      );
      const { send } = useMoneypenny.getState();
      await send(line);
      await send(next);
      const said = useMoneypenny.getState().messages.map((m) => m.text);
      const posts = calls.filter((c) => c.url === "/api/feedback" && c.body).map((c) => c.body);
      expect({ sawCheck: said.includes(STATUS_CHECK), posts }).toEqual({
        sawCheck: true,
        posts: [],
      });
    },
  );
});

// #9397: #9445 gave OPENS_WITH_ASK its question openers, but the read on the words after a label
// ("my bug: …") is its own regex and kept only "any" / "what's the". "my feature request: is anyone
// working on it?" got the filing question, and "never mind" filed an issue titled with it.
describe("a filing label, then a question that opens with 'is', 'are' or 'can' (#9397)", () => {
  let realFetch: typeof globalThis.fetch;
  beforeEach(() => {
    realFetch = globalThis.fetch;
    timing.typingMs = 0;
    timing.opsMs = 0;
    localStorage.clear();
    useMoneypenny.getState().reset();
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const LINES = [
    "my feature request: is anyone working on it?",
    "my bug: are you looking into it?",
    "my bug report: is there any update on it?",
    "my bug: is there any update?",
    "my bug report: can I get an update on it?",
  ];
  it.each(LINES)("%s → a check, not the filing question", (line) => {
    expect(isStatusCheck(line)).toBe(true);
    expect(routeNote(line, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
  });

  const FOLLOW_UPS = ["no, I just wanted to know where it stands", "never mind"];
  it.each(FOLLOW_UPS)(
    "my feature request: is anyone working on it?, then %s → nothing filed",
    async (next) => {
      const calls: { url: string; body: unknown }[] = [];
      stubFetch(
        {
          "/api/companion": () => ({ enabled: false }),
          "/api/feedback": (body) =>
            body
              ? { ok: true, url: "https://github.com/x/y/issues/1", number: 1 }
              : { enabled: true, coachEnabled: false, followupEnabled: false, recent: [] },
        },
        calls,
      );
      const { send } = useMoneypenny.getState();
      await send("my feature request: is anyone working on it?");
      await send(next);
      const posts = calls.filter((c) => c.url === "/api/feedback" && c.body).map((c) => c.body);
      expect(posts).toEqual([]);
    },
  );

  // The openers stay a short list: a report after a label that merely starts with "is" or "can"
  // is still the report.
  it.each([
    "my bug: is it just me or is the chart blank?",
    "my feature request: can I get a dark mode toggle on the chart?",
    "my bug: is there a way to undo a closed position?",
    "my feedback: are the greeks updated live?",
  ])("%s → still a filing", (line) => {
    expect(isStatusCheck(line)).toBe(false);
  });
});

// #9429: #9381 gave the clause beside a filing a short closed list of whole-clause questions, so
// plain status questions the parent of #9265 answered there ("where's it at", "what happened",
// "can you check on it", "what's the current status", a name in the clause) still opened the
// filing question, and the member's next line filed a new issue titled with the question.
describe("a plain status question beside the filing, in the words a member uses (#9429)", () => {
  let realFetch: typeof globalThis.fetch;
  beforeEach(() => {
    realFetch = globalThis.fetch;
    timing.typingMs = 0;
    timing.opsMs = 0;
    localStorage.clear();
    useMoneypenny.getState().reset();
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const LINES = [
    "Where's it at? I filed a bug yesterday.",
    "What's the current status? I filed a bug yesterday.",
    "What happened? I filed a bug yesterday.",
    "Can you check on it? I filed a bug yesterday.",
    "Hi Moneypenny, what's the status? I filed a bug yesterday.",
    "issue 8673: what happened?",
  ];
  it.each(LINES)(
    "%s → a check through the real store, and the next line files nothing",
    async (line) => {
      expect(routeNote(line, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
      const calls: { url: string; body: unknown }[] = [];
      stubFetch(
        {
          "/api/companion": () => ({ enabled: false }),
          "/api/feedback": (body) =>
            body
              ? { ok: true, url: "https://github.com/x/y/issues/1", number: 1 }
              : { enabled: true, coachEnabled: false, followupEnabled: false, recent: [] },
        },
        calls,
      );
      const { send } = useMoneypenny.getState();
      await send(line);
      await send("no, I just wanted to know where it stands");
      const said = useMoneypenny.getState().messages.map((m) => m.text);
      const posts = calls.filter((c) => c.url === "/api/feedback" && c.body).map((c) => c.body);
      expect({ sawCheck: said.includes(STATUS_CHECK), posts }).toEqual({
        sawCheck: true,
        posts: [],
      });
    },
  );

  // #9381's ten filing names, and a subject-less question for every STATUS_WORDS alternative.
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
  const ASKS = [
    "what's the status",
    "what's the current status",
    "what's the latest status",
    "what's the latest",
    "how's the progress",
    "status",
    "current status",
    "status update",
    "any status update",
    "any updates",
    "progress",
    "progress update",
    "any progress",
    "update on it",
    "news on it",
    "any word",
    "where's it at",
    "where's that at",
    "where is it",
    "where is it at",
    "where are we on it",
    "where do we stand",
    "where does it stand",
    "where are things at",
    "what happened",
    "what happened to it",
    "what's happening with it",
    "check on it",
    "can you check on it",
    "could you please check on that",
    "has it been fixed",
    "is it built yet",
    "Moneypenny, any update",
    "any update, Moneypenny",
  ];
  it("every question × filing name, either side, is a check", () => {
    const missed: string[] = [];
    for (const filing of NAMED_FILINGS) {
      for (const ask of ASKS) {
        for (const line of [
          `${ask}? ${filing}.`,
          `${filing} - ${ask}?`,
          `${filing} — ${ask}?`,
          `${filing}: ${ask}?`,
        ]) {
          if (!isStatusCheck(line)) missed.push(line);
        }
      }
    }
    expect(missed).toEqual([]);
  });

  // The question still has to be the whole clause: one that names its own subject is a report.
  it.each([
    "issue 1: where is the search box? issue 2: the chart is blank",
    "issue 8673: where's the fills page gone? it vanished today",
    "issue 8673: what happened to my order? it never filled",
    "same as issue 8673: check on the ladder page, the totals are wrong",
    "issue 8673 - update: the chart is blank again",
    "issue 8673: the status bar is blank again",
  ])("%s → still a new report", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });
});

// #9435: #9310 capped the words before the filing at four, counted from the very start of the
// line. A greeting, an earlier sentence, a follow-up phrase or the row ask box's own `About "…":`
// prefix each pushed an ordinary status question past the cap, so it opened the filing question
// and "never mind" filed a new issue titled with the member's question.
describe("a filing asked after past a greeting, a follow-up phrase or a row's prefix (#9435)", () => {
  let realFetch: typeof globalThis.fetch;
  beforeEach(() => {
    realFetch = globalThis.fetch;
    timing.typingMs = 0;
    timing.opsMs = 0;
    localStorage.clear();
    useMoneypenny.getState().reset();
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const event: EditionDate = {
    date: "2026-12-02",
    when: "Dec 2",
    what: "ADP National Employment Report",
    status: "confirmed",
  };
  const story = {
    headline: "Chip stocks had their worst day since March 2020.",
  } as EditionStory;
  const LINES = [
    "I wanted to follow up on issue 8673, any update?",
    "Hi Moneypenny, just following up on my bug report. Any news?",
    "Good morning! Following up on issue 8673, any update?",
    "Thanks for the help yesterday. Issue 8673, did it get picked up?",
    "I wanted to follow up on issue 8673, is it resolved?",
    "Good morning, I'm following up on issue 8673, any update?",
    "Hey, I wanted to check in on my bug report, did it get picked up?",
    eventQuestion(event, "issue 8673, any update?"),
    chatQuestion(story, "issue 8673, any update?"),
  ];
  const FOLLOW_UPS = ["no, I just wanted to know where it stands", "never mind"];
  it.each(LINES)("%s → a check", (line) => {
    expect(isStatusCheck(line)).toBe(true);
    expect(routeNote(line, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
  });
  it.each(LINES.flatMap((line) => FOLLOW_UPS.map((next): [string, string] => [line, next])))(
    "%s, then %s → nothing filed through the real store",
    async (line, next) => {
      const calls: { url: string; body: unknown }[] = [];
      stubFetch(
        {
          "/api/companion": () => ({ enabled: false }),
          "/api/feedback": (body) =>
            body
              ? { ok: true, url: "https://github.com/x/y/issues/1", number: 1 }
              : { enabled: true, coachEnabled: false, followupEnabled: false, recent: [] },
        },
        calls,
      );
      const { send } = useMoneypenny.getState();
      await send(line);
      await send(next);
      const said = useMoneypenny.getState().messages.map((m) => m.text);
      const posts = calls.filter((c) => c.url === "/api/feedback" && c.body).map((c) => c.body);
      expect({ sawCheck: said.includes(STATUS_CHECK), posts }).toEqual({
        sawCheck: true,
        posts: [],
      });
    },
  );

  // #9310's reports stay reports: a filing far into its own sentence is named on the way to one.
  it.each([
    "not sure if this is related to issue 8673, but the fills page is blank. Has this been reported already?",
    "Hi, the fills page broke right after issue 8673, any update?",
    "I wanted to say the fills page broke after issue 8673, any update?",
    eventQuestion(event, "the jobs number on this row is wrong since issue 8673, any update?"),
  ])("%s → still a new report", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });
});

// #9398: #9304 narrowed "did it get", "is it live" and "is it in" to stop them matching a report's
// own words after a label, but the same shapes are read beside a filing named some other way ("I
// sent feedback…", "issue 8673:"). The app's own words for what happens to a filing ("filed as
// issue #N", "Closed, not built") and "did you get it" fell out, so those checks opened the filing
// question and the member's next line filed a new issue titled with the question.
describe("a filing asked after with 'did it get', 'is it live' or 'is it in' (#9398)", () => {
  let realFetch: typeof globalThis.fetch;
  beforeEach(() => {
    realFetch = globalThis.fetch;
    timing.typingMs = 0;
    timing.opsMs = 0;
    localStorage.clear();
    useMoneypenny.getState().reset();
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const LINES = [
    "I sent feedback last week, did it get filed?",
    "issue 8673: did it get closed?",
    "I requested a feature, is it live now?",
    "I filed a bug yesterday, did you get it?",
    "I requested a feature, is it in the app yet?",
    "My bug is a week old, did you get to it?",
    "issue 8673: did it get released?",
    "I filed a bug yesterday, did it get closed?",
  ];
  it.each(LINES)("%s → a check", (line) => {
    expect(isStatusCheck(line)).toBe(true);
    expect(routeNote(line, "idle")).toEqual({ kind: "say", lines: [STATUS_CHECK], flow: "idle" });
  });
  it.each(LINES.slice(0, 3))(
    "%s, then a follow-up → nothing filed through the real store",
    async (line) => {
      const calls: { url: string; body: unknown }[] = [];
      stubFetch(
        {
          "/api/companion": () => ({ enabled: false }),
          "/api/feedback": (body) =>
            body
              ? { ok: true, url: "https://github.com/x/y/issues/1", number: 1 }
              : { enabled: true, coachEnabled: false, followupEnabled: false, recent: [] },
        },
        calls,
      );
      const { send } = useMoneypenny.getState();
      await send(line);
      await send("no, I only want to know if it went through");
      const said = useMoneypenny.getState().messages.map((m) => m.text);
      const posts = calls.filter((c) => c.url === "/api/feedback" && c.body).map((c) => c.body);
      expect({ sawCheck: said.includes(STATUS_CHECK), posts }).toEqual({
        sawCheck: true,
        posts: [],
      });
    },
  );

  // #9304's reports stay reports: an order's words and a screen's question are not a filing's.
  it.each([
    "my bug: my order vanished, did it get filled?",
    "my bug is that my order vanished, did it get filled?",
    "my feedback: is this live data or delayed?",
    "my bug: is it in UTC or my time zone?",
    "my bug is that the clock is off, is it in UTC?",
    "my bug is that my position vanished, did it get closed?",
    "my bug is that my order vanished, did it get taken?",
    "I filed a bug, my order vanished, did it get taken?",
    "my idea is a dark mode, is it in the app already?",
    "my bug is that the price feed froze, is it live now?",
  ])("%s → still a new report", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });
});

// #9527: #9481 let the words after a label open on "is there", "can we get" or a bare "an", but kept
// no end anchor, so a new report whose own words start that way ("an update on this ticker every
// morning", "can we get news on this ticker?", "is there any news? the news tab is empty") was
// answered "nothing new was filed" and never reached the filing question.
describe("a new report after a label that opens like a question (#9527)", () => {
  let realFetch: typeof globalThis.fetch;
  beforeEach(() => {
    realFetch = globalThis.fetch;
    timing.typingMs = 0;
    timing.opsMs = 0;
    localStorage.clear();
    useMoneypenny.getState().reset();
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const REPORTS = [
    "my wish is for an update on this position every morning",
    "my feature request is for an update on this ticker every morning",
    "feature request: an update on this ticker every morning",
    "my feature request: can we get news on this ticker?",
    "my bug: is there any news? the news tab is empty",
    "✎ AAPL: my feature request: can we get news on this?",
  ];
  it.each(REPORTS)("%s → the filing question, not a check", (note) => {
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "ask", note });
  });

  it.each(REPORTS.slice(0, 2))(
    "%s, then an answer → filed once through the real store",
    async (note) => {
      const calls: { url: string; body: unknown }[] = [];
      stubFetch(
        {
          "/api/companion": () => ({ enabled: false }),
          "/api/feedback": (body) =>
            body
              ? { ok: true, url: "https://github.com/x/y/issues/1", number: 1 }
              : { enabled: true, coachEnabled: false, followupEnabled: false, recent: [] },
        },
        calls,
      );
      const { send } = useMoneypenny.getState();
      await send(note);
      await send("before the open, so I can plan the day");
      const said = useMoneypenny.getState().messages.map((m) => m.text);
      const posts = calls.filter((c) => c.url === "/api/feedback" && c.body);
      expect({ sawCheck: said.includes(STATUS_CHECK), posts: posts.length }).toEqual({
        sawCheck: false,
        posts: 1,
      });
    },
  );

  // A market report is not a filing label, so its question is a chat question, as on #9481's parent.
  it("Friday's jobs report: is there any news on it? → a chat question", () => {
    const note = "Friday's jobs report: is there any news on it?";
    expect(isStatusCheck(note)).toBe(false);
    expect(routeNote(note, "idle")).toEqual({ kind: "chat", fallback: [NUDGE] });
  });

  // The twin #9304 pins stays a report, and #9481's own checks stay checks.
  it("feature request: a daily update on this ticker → still a report", () => {
    expect(isStatusCheck("feature request: a daily update on this ticker")).toBe(false);
  });
  it.each([
    "my feature request: is anyone working on it?",
    "my bug: is there any update?",
    "my bug report: can I get an update on it?",
    "my bug: an update on it?",
  ])("%s → still a check", (line) => {
    expect(isStatusCheck(line)).toBe(true);
  });
});
