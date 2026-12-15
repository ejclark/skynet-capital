import { timing, useMoneypenny } from "../../src/live/moneypenny";
import { FB_QUESTION, NUDGE } from "../../src/live/moneypenny-script";
import type { MpThread } from "../../src/live/moneypenny-threads";
import { stubFetch } from "../shell/moneypenny-dock-harness";

// #9525: #9480 let a row's ask open the filing question ("About my AAPL position: my bug is …"),
// and the filing lane saved that beat store-wide. But `send` read every side thread as idle, so the
// member's answer in the row's thread got the nudge and was never filed, while the next line typed
// in the MAIN conversation ("How are my positions doing?") was filed as the answer. A scripted beat
// now waits in the conversation that started it, and only that conversation answers it.

/** The row the ask came from, as `positionThread` builds it (`app/src/shell/position-thread.tsx`). */
const row: MpThread = { key: "pos-AAPL", title: "AAPL", path: "/accounts#pos-AAPL" };
/** `positionQuestion` on that row: the PR's own spec row (moneypenny-script.spec.ts, #9399). */
const ROW_ASK =
  "About my AAPL position: my bug is that my AAPL position is gone, what happened to it?";
const ANSWER = "on the positions page, I expect the row to stay";
const UNRELATED = "How are my positions doing?";

/** Resolves once her reply to the row's ask has landed in the row's thread (`ask` sends on its own
 *  clock, after the onboarding read). */
const settle = async () => {
  for (let i = 0; i < 400; i++) {
    const s = useMoneypenny.getState();
    const last = s.messages.at(-1);
    if (s.pending === undefined && !s.typing && last?.role === "mp" && last.thread === row.key)
      return;
    await new Promise((ok) => setTimeout(ok, 5));
  }
  throw new Error("her reply to the row's ask never landed");
};

describe("a filing question asked from a row waits in that row's thread (#9525)", () => {
  let realFetch: typeof globalThis.fetch;
  let calls: { url: string; body: unknown }[];
  beforeEach(() => {
    realFetch = globalThis.fetch;
    timing.typingMs = 0;
    timing.opsMs = 0;
    localStorage.clear();
    useMoneypenny.getState().reset();
    calls = [];
    // Live chat off, feedback on, coach off: the scripted lane answers, as in the audit.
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
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const posts = () =>
    calls
      .filter((c) => c.url === "/api/feedback" && c.body)
      .map((c) => c.body as { details?: string });
  const linesIn = (key: string | undefined) =>
    useMoneypenny
      .getState()
      .messages.filter((m) => m.thread === key)
      .map((m) => m.text);

  const askOnRow = async () => {
    useMoneypenny.getState().ask(ROW_ASK, row);
    await settle();
  };

  it("files the member's answer typed in the row's thread", async () => {
    await askOnRow();
    expect(linesIn(row.key)).toContain(FB_QUESTION);
    await useMoneypenny.getState().send(ANSWER);
    expect(linesIn(row.key)).not.toContain(NUDGE);
    expect(posts()).toHaveLength(1);
    expect(posts()[0]?.details).toContain(ANSWER);
    expect(useMoneypenny.getState().flow).toBe("idle");
  });

  it("never files a line typed in the main conversation as the row's answer", async () => {
    await askOnRow();
    expect(linesIn(row.key)).toContain(FB_QUESTION);
    useMoneypenny.getState().closeThread();
    await useMoneypenny.getState().send(UNRELATED);
    expect(posts()).toEqual([]);
    expect(linesIn(undefined)).not.toContain(FB_QUESTION);
  });

  it("keeps the row's question waiting while the main conversation talks, then files there", async () => {
    await askOnRow();
    expect(linesIn(row.key)).toContain(FB_QUESTION);
    useMoneypenny.getState().closeThread();
    await useMoneypenny.getState().send(UNRELATED);
    useMoneypenny.getState().openThread(row);
    await useMoneypenny.getState().send(ANSWER);
    expect(posts()).toHaveLength(1);
    expect(posts()[0]?.details).toContain(ANSWER);
    expect(posts()[0]?.details).not.toContain(UNRELATED);
  });

  it("leaves the main conversation's filing question to the main conversation", async () => {
    await useMoneypenny.getState().send("my bug is that the news tab doesn't show any news");
    expect(linesIn(undefined)).toContain(FB_QUESTION);
    // A row question in between is a question about its row, not the main beat's answer.
    useMoneypenny.getState().ask("About my AAPL position: what's my cost basis?", row);
    await settle();
    expect(posts()).toEqual([]);
    useMoneypenny.getState().closeThread();
    await useMoneypenny.getState().send(ANSWER);
    expect(posts()).toHaveLength(1);
    expect(posts()[0]?.details).toContain(ANSWER);
  });
});
