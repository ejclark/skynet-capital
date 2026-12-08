import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { timing, useMoneypenny } from "../../src/live/moneypenny";
import { load, STORAGE_PREFIX } from "../../src/live/moneypenny-storage";
import type { CardFiling } from "../../src/live/moneypenny-types";
import { flush, inHistory, json, mount, onboarding, showHistory } from "./moneypenny-dock-harness";

// #8992: the windows #8673's stamp spec never saw, because it zeroes both beats and answers the
// filing at once. With beats and a GitHub call that takes time, a card must never read "Not filed"
// while its filing waits on a tap, is on its way, or has already landed.
describe("MoneypennyDock — a filing's card while the filing is under way", () => {
  let realFetch: typeof globalThis.fetch;
  beforeEach(() => {
    realFetch = globalThis.fetch;
    // Real-shaped (non-zero) beats: her typing line, then the desk's pause before its own word.
    timing.typingMs = 40;
    timing.opsMs = 250;
    localStorage.clear();
    useMoneypenny.getState().reset();
  });
  // Every case lets the filing lane finish its beats before the next one starts: a lane still in
  // its desk pause would otherwise land her "filed" line in the next case's fresh store.
  afterEach(async () => {
    // A case that failed early leaves its gates shut; open them so its lane can finish here.
    open?.();
    open = undefined;
    await waitFor(() => expect(useMoneypenny.getState().streaming).toBe(false), {
      timeout: 3000,
    });
    await flush();
    globalThis.fetch = realFetch;
  });

  /** Opens the current case's coach and POST gates, for `afterEach`. */
  let open: (() => void) | undefined;

  const SSE = { status: 200, headers: { "content-type": "text/event-stream" } };
  const enc = new TextEncoder();

  /** A server whose first chat turn drafts one filing. The filing's POST waits on `release()`
   *  (answering `postStatus`); a later chat turn sends one delta, then stays open until `finish()`.
   *  With `coachHeld`, the coach is on and its shaping call waits on `releaseCoach()` (#9163);
   *  `posts()` counts the filing POSTs that went out. */
  const serve = ({ postStatus = 200, coachHeld = false } = {}) => {
    let release: () => void = () => undefined;
    let releaseCoach: () => void = () => undefined;
    const coachGate = new Promise<void>((ok) => {
      releaseCoach = ok;
    });
    let posts = 0;
    const gate = new Promise<void>((ok) => {
      release = ok;
    });
    let finish: () => void = () => undefined;
    let turns = 0;
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      if (url === "/api/onboarding") return Promise.resolve(json(onboarding(false)));
      if (url === "/api/companion") return Promise.resolve(json({ enabled: true, disclosure: "" }));
      if (url === "/api/companion/chat") {
        turns += 1;
        if (turns === 1)
          return Promise.resolve(
            new Response(
              'event: handoff\ndata: {"kind":"bug","title":"Chips overlap","details":"On the phone."}\n\nevent: delta\ndata: {"text":"drafted."}\n\nevent: done\ndata: {}\n\n',
              SSE,
            ),
          );
        const body = new ReadableStream<Uint8Array>({
          start(c) {
            c.enqueue(enc.encode('event: delta\ndata: {"text":"tap Submit when"}\n\n'));
            finish = () => {
              c.enqueue(enc.encode('event: delta\ndata: {"text":" it reads right."}\n\n'));
              c.enqueue(enc.encode("event: done\ndata: {}\n\n"));
              c.close();
            };
          },
        });
        return Promise.resolve(new Response(body, SSE));
      }
      if (url === "/feedback/coach")
        return coachGate.then(() => json({ error: "coach unavailable" }, 503));
      if (url === "/api/feedback") {
        if (init?.body) posts += 1;
        if (init?.body)
          return gate.then(() =>
            postStatus === 200
              ? json({ ok: true, url: "https://github.com/x/y/issues/42", number: 42 })
              : json({ error: "upstream down" }, postStatus),
          );
        return Promise.resolve(
          json({
            enabled: true,
            coachEnabled: coachHeld,
            followupEnabled: false,
            appVersion: "",
            feedbackCount: 0,
            celebrating: [],
            recent: [],
          }),
        );
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    }) as typeof globalThis.fetch;
    open = () => {
      releaseCoach();
      release();
    };
    return {
      release: () => release(),
      releaseCoach: () => releaseCoach(),
      finish: () => finish(),
      posts: () => posts,
    };
  };

  const draftIt = async () => {
    mount();
    await showHistory();
    await act(async () => {
      await useMoneypenny.getState().send("report it");
    });
    await inHistory().findByText("Moneypenny · drafted.");
  };

  const card = () => inHistory().getByText(/\[bug\] Chips overlap/);
  const cardFiling = (): CardFiling | undefined =>
    useMoneypenny.getState().messages.find((m) => m.role === "draft")?.filing;
  const savedBlob = (): string => {
    const key = Object.keys(localStorage).find((k) => k.startsWith(`${STORAGE_PREFIX}.`));
    return key ? (localStorage.getItem(key) ?? "") : "";
  };
  const herFiledLine = () =>
    useMoneypenny.getState().messages.some((m) => m.text.includes("filed as issue #42"));

  it("reads 'Filing now' from the tap while GitHub has not answered, never 'Not filed'", async () => {
    const server = serve();
    await draftIt();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await flush();
    expect(card()).toHaveTextContent("Filing now");
    expect(card()).not.toHaveTextContent("Not filed");
    expect(card()).not.toHaveTextContent("nothing is filed until");
    server.release();
    await waitFor(() => expect(card()).toHaveTextContent(/Filed as issue #42/));
  });

  it("is stamped filed, on screen and in storage, before her 'filed as issue #N' line lands", async () => {
    const server = serve();
    await draftIt();
    // The first moment her line exists, record what the card and the saved thread say.
    let atHerLine: { filing?: CardFiling; saved: string } | undefined;
    const stop = useMoneypenny.subscribe(() => {
      if (atHerLine === undefined && herFiledLine())
        atHerLine = { filing: cardFiling(), saved: savedBlob() };
    });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    server.release();
    await inHistory().findByText(/filed as issue #42/);
    // Inside the desk's beat, her line on screen: the card already says it filed.
    expect(card()).toHaveTextContent(/Filed as issue #42/);
    expect(card()).not.toHaveTextContent("Not filed");
    stop();
    expect(atHerLine?.filing).toMatchObject({ state: "filed", number: 42 });
    expect(atHerLine?.saved).toContain('"state":"filed"');
    expect(atHerLine?.saved).not.toContain('"state":"draft"');
    await flush();
  });

  it("a card saved mid-filing reloads as 'sent', pointing at the Journal, never as 'Not filed'", async () => {
    const server = serve();
    await draftIt();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await flush();
    expect(server.posts()).toBe(1);
    // The page closes here: the next load reads this blob into a fresh store.
    const key = Object.keys(localStorage).find((k) => k.startsWith(`${STORAGE_PREFIX}.`)) ?? "";
    const reloaded = load(key.slice(STORAGE_PREFIX.length + 1));
    expect(reloaded.messages.find((m) => m.role === "draft")?.filing).toEqual({ state: "sent" });
    useMoneypenny.setState({ messages: reloaded.messages, draft: undefined });
    await flush();
    expect(card()).toHaveTextContent(/Sent, but the page closed before GitHub answered/);
    expect(inHistory().getByRole("link", { name: "your Journal" })).toHaveAttribute(
      "href",
      "/app/accounts?section=feedback",
    );
    expect(card()).not.toHaveTextContent("Not filed");
    server.release();
    await flush();
  });

  // #9163: the tap used to save the card as on its way before the coach's shaping call, so a page
  // closed during that call reloaded as "Sent" although nothing had been posted.
  it("a card saved before the POST went out reloads as 'Not filed', never as 'Sent'", async () => {
    const server = serve({ coachHeld: true });
    await draftIt();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await flush();
    // The coach's shaping call is still open: the tap shows on screen, but nothing has left.
    expect(card()).toHaveTextContent("Filing now");
    expect(server.posts()).toBe(0);
    expect(savedBlob()).not.toContain('"state":"sending"');
    // The page closes here: the next load reads this blob into a fresh store.
    const key = Object.keys(localStorage).find((k) => k.startsWith(`${STORAGE_PREFIX}.`)) ?? "";
    const reloaded = load(key.slice(STORAGE_PREFIX.length + 1));
    expect(reloaded.messages.find((m) => m.role === "draft")?.filing).toEqual({ state: "draft" });
    useMoneypenny.setState({ messages: reloaded.messages, draft: undefined });
    await flush();
    expect(card()).toHaveTextContent("Not filed — this draft was never sent");
    expect(card()).not.toHaveTextContent(/Sent, but the page closed/);
    expect(server.posts()).toBe(0);
    server.releaseCoach();
    server.release();
    await flush();
  });

  it("a failed filing gives the card back its consent line and its Submit button", async () => {
    const server = serve({ postStatus: 500 });
    await draftIt();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    server.release();
    await inHistory().findByText(/couldn't file that just now/);
    await waitFor(() => expect(cardFiling()).toEqual({ state: "draft" }));
    expect(card()).toHaveTextContent("nothing is filed until you submit it.");
    expect(card()).not.toHaveTextContent("Not filed");
    expect(await screen.findByRole("button", { name: "Submit" })).toBeInTheDocument();
  });

  it("a draft still waiting on the tap keeps its consent line while her next line streams", async () => {
    const server = serve();
    await draftIt();
    let turn: Promise<boolean> | undefined;
    act(() => {
      turn = useMoneypenny.getState().send("send it");
    });
    await inHistory().findByText(/tap Submit when/);
    // Busy: the buttons wait on her line, but nothing about the draft changed.
    expect(useMoneypenny.getState().draft).toBeDefined();
    expect(card()).toHaveTextContent("nothing is filed until you submit it.");
    expect(card()).not.toHaveTextContent("Not filed");
    server.finish();
    await act(async () => {
      await turn;
    });
    expect(await screen.findByRole("button", { name: "Submit" })).toBeInTheDocument();
  });
});
