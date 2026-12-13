import { timing, useMoneypenny } from "../../src/live/moneypenny";
import { isStatusCheck, routeNote, STATUS_CHECK } from "../../src/live/moneypenny-script";
import { stubFetch } from "../shell/moneypenny-dock-harness";

// #9395: #9356 let the "wish I sent" shape take up to four describing words and a quoted title,
// but the shapes that need no sent verb, "my/our … wish" and "<day>'s … wish", still took two
// plain words. So "what happened to my last dark mode wish?" opened the filing question, and the
// member's "never mind" filed the question itself as a new issue.

const ASKS = [
  "what happened to %?",
  "any update on %?",
  "what's the status of %?",
  "where does % stand?",
  "has % been built?",
  "any word on %?",
];
const OWN_NAMES = [
  "my last dark mode wish",
  "my option chain filter wish",
  'my "dark mode" wish',
  "my “option chain filter” wish",
  "our last dark mode wish",
  "yesterday's option chain filter wish",
  "my last option chain filter bug",
  "this morning's dark mode toggle idea",
];

describe("the member's own filing named with more words (#9395)", () => {
  it.each(ASKS.flatMap((ask) => OWN_NAMES.map((name) => ask.replace("%", name))))(
    "%s → a check",
    (note) => {
      expect(isStatusCheck(note)).toBe(true);
      expect(routeNote(note, "idle")).toEqual({
        kind: "say",
        lines: [STATUS_CHECK],
        flow: "idle",
      });
    },
  );

  // The longer name is a name, never a clause: a preposition, an article or a subject among the
  // words means the filing noun belongs to something else, and the line stays a new report.
  it.each([
    "what happened to my account balance after the bug fix?",
    "what happened to my positions with the new feature?",
    "where is my order from the feature I asked for?",
    "what happened to my fills, I wish you showed them",
    "my wish is to see the status of each order",
    "my last dark mode wish: show the status bar in grey",
  ])("%s → still a new report", (note) => {
    expect(isStatusCheck(note)).toBe(false);
  });

  describe("through the real store, live chat off", () => {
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

    it("what happened to my last dark mode wish? → a check, and “never mind” files nothing", async () => {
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
      await send("what happened to my last dark mode wish?");
      expect(useMoneypenny.getState().flow).toBe("idle");
      await send("never mind");
      const said = useMoneypenny.getState().messages.map((m) => m.text);
      expect(said).toContain(STATUS_CHECK);
      expect(calls.filter((c) => c.url === "/api/feedback" && c.body)).toEqual([]);
    });
  });
});
