import { act, fireEvent, screen } from "@testing-library/react";
import { timing, useMoneypenny } from "../../src/live/moneypenny";
import {
  flush,
  inHistory,
  mount,
  onboarding,
  showHistory,
  stubFetch,
} from "./moneypenny-dock-harness";

// The Moneypenny rail (handoff 2026-09-03 §6) — the feedback modal's replacement. The lane behind
// it is the real one, so fetch is stubbed per route: onboarding for the intro steer, the feedback
// index for what's wired, the coach for its question, and the submit that files.
describe("MoneypennyDock", () => {
  let realFetch: typeof globalThis.fetch;
  let calls: { url: string; body: unknown }[];
  beforeEach(() => {
    realFetch = globalThis.fetch;
    calls = [];
    timing.typingMs = 0;
    timing.opsMs = 0;
    localStorage.clear();
    useMoneypenny.getState().reset();
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("is always on screen, its conversation in it at the compact size", () => {
    mount();
    expect(screen.getByRole("complementary", { name: "Moneypenny" })).toBeInTheDocument();
    expect(screen.getByLabelText("Message Moneypenny")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Conversation with Moneypenny" })).toHaveAttribute(
      "data-size",
      "compact",
    );
  });

  it("plays the intro once, steering an unconnected member toward setup", async () => {
    stubFetch({ "/api/onboarding": () => onboarding(false) }, calls);
    mount();
    await showHistory({ intro: true });
    await flush();
    expect(await inHistory().findByText(/^Moneypenny · hi, I'm Moneypenny/)).toBeInTheDocument();
    expect(await inHistory().findByText(/isn't connected yet/)).toBeInTheDocument();
    // the setup offer is a flow — no chips while she waits on the yes/no
    expect(screen.queryByRole("button", { name: "File feedback" })).not.toBeInTheDocument();

    await act(() => useMoneypenny.getState().collapse());
    await showHistory({ intro: true });
    await flush();
    expect(inHistory().getAllByText(/^Moneypenny · hi, I'm Moneypenny/)).toHaveLength(1);
  });

  it("a yes walks the five-step path; Enter sends, the composer clears", async () => {
    stubFetch({ "/api/onboarding": () => onboarding(false) }, calls);
    mount();
    await showHistory({ intro: true });
    await flush();
    const box = screen.getByLabelText("Message Moneypenny");
    fireEvent.change(box, { target: { value: "yes" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await flush();
    expect(box).toHaveValue("");
    expect(inHistory().getByText("yes")).toHaveClass("mp-user");
    expect(
      await inHistory().findByText(/the short path: create a free account/),
    ).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Help me get set up" })).toBeInTheDocument();
  });

  it("files feedback through the coach: her first reply unlocks the ladder, filing gets its own ops line", async () => {
    stubFetch(
      {
        "/api/onboarding": () => onboarding(true),
        "/api/feedback": (body) =>
          body
            ? { ok: true, url: "https://github.com/x/y/issues/1042", number: 1042 }
            : {
                enabled: true,
                coachEnabled: true,
                followupEnabled: false,
                feedbackCount: 0,
                celebrating: [],
                recent: [],
              },
        "/feedback/coach": (body) => {
          const messages = (body as { messages: { role: string }[] }).messages;
          return messages.length === 1
            ? { ok: true, done: false, question: "on the board, or on a player page?" }
            : { ok: true, done: true, title: "Fix the equity column", details: "d", spec: {} };
        },
      },
      calls,
    );
    mount();
    await showHistory();
    fireEvent.click(screen.getByRole("button", { name: "File feedback" }));
    await flush();
    // the FIRST message to her lifts the ladder gate — independent of it becoming a filing
    expect(
      await inHistory().findByText(/^sauron·ops · logged: trading milestone M·02/),
    ).toHaveClass("mp-sys");
    expect(
      await inHistory().findByText(/what's confusing, broken, or missing/),
    ).toBeInTheDocument();

    const box = screen.getByLabelText("Message Moneypenny");
    fireEvent.change(box, {
      target: { value: "the equity column on the board is wrong for bots" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await flush();
    expect(
      await inHistory().findByText("Moneypenny · on the board, or on a player page?"),
    ).toBeInTheDocument();

    fireEvent.change(box, { target: { value: "on the board" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await flush();
    expect(
      await inHistory().findByText(/filed as issue #1042 — “Fix the equity column”/),
    ).toBeInTheDocument();
    expect(await inHistory().findByText(/^sauron·ops · filed · waiting to be picked/)).toHaveClass(
      "mp-sys",
    );
    const submit = calls.find((c) => c.url === "/api/feedback" && c.body);
    expect(submit?.body).toMatchObject({ kind: "bug", title: "Fix the equity column" });
  });

  it("without the coach, asks the scripted question and files the member's own words", async () => {
    stubFetch(
      {
        "/api/onboarding": () => onboarding(true),
        "/api/feedback": (body) =>
          body
            ? { ok: true, url: "u", number: 7 }
            : {
                enabled: true,
                coachEnabled: false,
                followupEnabled: false,
                feedbackCount: 3,
                celebrating: [],
                recent: [],
              },
      },
      calls,
    );
    mount();
    await showHistory();
    const box = screen.getByLabelText("Message Moneypenny");
    fireEvent.change(box, { target: { value: "idea: show my rank in the rail header please" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await flush();
    expect(await inHistory().findByText(/where in the app does this bite you/)).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "the rail" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await flush();
    expect(await inHistory().findByText(/filed as issue #7/)).toBeInTheDocument();
    expect(
      await inHistory().findByText(/^sauron·ops · filed · waiting to be picked/),
    ).toBeInTheDocument();
    expect(calls.filter((c) => c.url === "/feedback/coach")).toHaveLength(0);
    const submit = calls.find((c) => c.url === "/api/feedback" && c.body);
    expect(submit?.body).toMatchObject({
      kind: "idea",
      title: "idea: show my rank in the rail header please",
    });
  });

  // #9310: a new report that names an earlier filing and closes on a question was told "nothing
  // new was filed", and the member's follow-up got the nudge; nothing reached /api/feedback.
  it("files a new report that mentions an earlier issue and asks if it is known (#9310)", async () => {
    stubFetch(
      {
        "/api/onboarding": () => onboarding(true),
        "/api/feedback": (body) =>
          body
            ? { ok: true, url: "u", number: 8 }
            : {
                enabled: true,
                coachEnabled: false,
                followupEnabled: false,
                feedbackCount: 3,
                celebrating: [],
                recent: [],
              },
      },
      calls,
    );
    mount();
    await showHistory();
    const box = screen.getByLabelText("Message Moneypenny");
    const note =
      "Not sure if this is related to issue 8673, but the fills page is blank. Has this been reported already?";
    fireEvent.change(box, { target: { value: note } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await flush();
    expect(await inHistory().findByText(/where in the app does this bite you/)).toBeInTheDocument();
    expect(inHistory().queryByText(/nothing new was filed/)).toBeNull();
    fireEvent.change(box, { target: { value: "the fills page, I expect to see my fills" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await flush();
    expect(await inHistory().findByText(/filed as issue #8/)).toBeInTheDocument();
    const posts = calls.filter((c) => c.url === "/api/feedback" && c.body);
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toMatchObject({ title: note.slice(0, 80) });
    expect(JSON.stringify(posts[0]?.body)).toContain("Has this been reported already?");
  });

  it("says so when feedback isn't switched on, and sends nothing", async () => {
    stubFetch(
      {
        "/api/feedback": () => ({
          enabled: false,
          coachEnabled: false,
          followupEnabled: false,
          feedbackCount: 0,
          celebrating: [],
          recent: [],
        }),
      },
      calls,
    );
    mount();
    await showHistory();
    const box = screen.getByLabelText("Message Moneypenny");
    fireEvent.change(box, { target: { value: "bug: the wire never loads for me today" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await flush();
    fireEvent.change(box, { target: { value: "the wire" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await flush();
    expect(await inHistory().findByText(/feedback isn't switched on/)).toBeInTheDocument();
    expect(calls.filter((c) => c.url === "/api/feedback" && c.body)).toHaveLength(0);
  });

  it("unlocks the ladder the moment she hears anything, and never repeats the line", async () => {
    stubFetch({ "/api/onboarding": () => onboarding(true) }, calls);
    mount();
    await showHistory();
    const box = screen.getByLabelText("Message Moneypenny");
    fireEvent.change(box, { target: { value: "how am I doing?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await flush();
    expect(
      await inHistory().findByText(/^sauron·ops · logged: trading milestone M·02/),
    ).toBeInTheDocument();

    fireEvent.change(box, { target: { value: "another question" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await flush();
    expect(inHistory().getAllByText(/^sauron·ops · logged: trading milestone M·02/)).toHaveLength(
      1,
    );
    // the ack always fires, independent of routing — the gate's evidence isn't tied to the coach
    expect(calls.filter((c) => c.url === "/api/companion/ack")).toHaveLength(2);
  });

  it("the copy control is disabled on an empty conversation", () => {
    mount();
    // No need to wake the store — the control's disabled state depends only on the message
    // count, which is already empty from a fresh store.
    act(() => useMoneypenny.setState({ expanded: true }));
    expect(inHistory().getByRole("button", { name: "Copy" })).toBeDisabled();
  });

  it("the copy control writes the thread to the clipboard and confirms, briefly", async () => {
    const written: string[] = [];
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: (text: string) => {
          written.push(text);
          return Promise.resolve();
        },
      },
    });
    stubFetch({ "/api/onboarding": () => onboarding(false) }, calls);
    mount();
    await showHistory({ intro: true });
    await flush();
    const copy = inHistory().getByRole("button", { name: "Copy" });
    await act(async () => {
      fireEvent.click(copy);
      await Promise.resolve();
    });
    expect(written).toHaveLength(1);
    expect(written[0]).toContain("Moneypenny · hi, I'm Moneypenny");
    expect(await inHistory().findByText("Copied")).toBeInTheDocument();
  });
});

// Eric, 2026-09-03: "she can look up information on the fly and be a self service tool" — a
// general question goes to the companion chat (Claude, on the coach's key) and streams into the
// thread; the scripted line stands in only when the chat isn't switched on.
describe("MoneypennyDock — live answers", () => {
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

  const sse = (frames: readonly string[]) =>
    new Response(frames.join(""), {
      status: 200,
      headers: { "content-type": "text/event-stream" },
    });
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

  it("streams a general question through the companion, prefixed as her line", async () => {
    const sent: { url: string; body: unknown }[] = [];
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      sent.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url === "/api/companion") return Promise.resolve(json({ enabled: true, disclosure: "" }));
      if (url === "/api/companion/chat")
        return Promise.resolve(
          sse([
            'event: delta\ndata: {"text":"a covered call is "}\n\n',
            'event: delta\ndata: {"text":"a call you sell against shares you own."}\n\n',
            "event: done\ndata: {}\n\n",
          ]),
        );
      return Promise.resolve(new Response("{}", { status: 404 }));
    }) as typeof globalThis.fetch;
    window.history.replaceState(null, "", "/trade?symbol=NVDA");
    mount();
    await showHistory();
    const box = screen.getByLabelText("Message Moneypenny");
    fireEvent.change(box, { target: { value: "what's a covered call?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(
      await inHistory().findByText(
        "Moneypenny · a covered call is a call you sell against shares you own.",
      ),
    ).toHaveClass("mp-mp");
    const turn = sent.find((c) => c.url === "/api/companion/chat");
    // The page rides along (#2224 shape 2); the server reduces it to fixed words.
    expect(turn?.body).toEqual({
      messages: [{ role: "user", content: "what's a covered call?" }],
      page: "/trade?symbol=NVDA",
    });
    window.history.replaceState(null, "", "/");
  });

  it("falls back to the scripted nudge when the chat isn't switched on", async () => {
    globalThis.fetch = ((url: string) =>
      Promise.resolve(
        url === "/api/companion"
          ? json({ enabled: false, disclosure: "" })
          : new Response("{}", { status: 404 }),
      )) as typeof globalThis.fetch;
    mount();
    await showHistory();
    const box = screen.getByLabelText("Message Moneypenny");
    fireEvent.change(box, { target: { value: "what's a covered call?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await inHistory().findByText(/i can help you get set up/)).toBeInTheDocument();
  });
});

// The hand-off (Eric's transcript, 2026-09-03): she drafts the filing from the whole thread and
// the member's reply sends it — no separate door, no amnesia. A dead stream says so honestly.
