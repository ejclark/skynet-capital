import { timing, useMoneypenny } from "../../src/live/moneypenny";
import { isStatusCheck, routeNote, STATUS_CHECK } from "../../src/live/moneypenny-script";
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
