import { act, fireEvent, screen } from "@testing-library/react";
import { timing, useMoneypenny } from "../../src/live/moneypenny";
import { FILING_WINDOW_MS } from "../../src/live/moneypenny-moves";
import { inHistory, json, mount, onboarding, showHistory } from "./moneypenny-dock-harness";

// #7668: once the member taps "File feedback" with her live, the canned moves leave the row until
// her card lands: "How am I doing?" and "File feedback" are not moves of a filing already started.
describe("MoneypennyDock — the move row during a filing", () => {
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

  it("hides the canned moves from the ask to file until her card, then shows the card's exits", async () => {
    let turn = 0;
    globalThis.fetch = ((url: string) => {
      if (url === "/api/onboarding") return Promise.resolve(json(onboarding(true)));
      if (url === "/api/companion") return Promise.resolve(json({ enabled: true, disclosure: "" }));
      if (url === "/api/companion/chat") {
        turn += 1;
        const body =
          turn === 1
            ? 'event: delta\ndata: {"text":"happy to file it. what is confusing?"}\n\nevent: done\ndata: {}\n\n'
            : 'event: handoff\ndata: {"kind":"bug","title":"Chips overlap","details":"On the phone."}\n\nevent: delta\ndata: {"text":"drafted."}\n\nevent: done\ndata: {}\n\n';
        return Promise.resolve(
          new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } }),
        );
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    }) as typeof globalThis.fetch;
    mount();
    await showHistory();
    fireEvent.click(await screen.findByRole("button", { name: "File feedback" }));
    await inHistory().findByText("Moneypenny · happy to file it. what is confusing?");
    expect(screen.queryByRole("button", { name: "File feedback" })).toBeNull();
    expect(screen.queryByRole("list", { name: "Your moves" })).toBeNull();

    await useMoneypenny.getState().send("the chips overlap on my phone");
    await inHistory().findByText("Moneypenny · drafted.");
    expect(screen.getByRole("button", { name: "Submit" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "File feedback" })).toBeNull();
  });

  // #9003: a filing she never got to answer, or one the member walked away from, is not under way.
  // The row held empty by it would leave the retry to be typed, on every page, for days.
  const live = (chat: () => Promise<Response>) => {
    globalThis.fetch = ((url: string) => {
      if (url === "/api/onboarding") return Promise.resolve(json(onboarding(true)));
      if (url === "/api/companion") return Promise.resolve(json({ enabled: true, disclosure: "" }));
      if (url === "/api/companion/chat") return chat();
      return Promise.resolve(new Response("{}", { status: 404 }));
    }) as typeof globalThis.fetch;
  };

  it("gives the moves back when her answer to the ask fails (the throttle's 429)", async () => {
    live(() => Promise.resolve(json({ error: "Lots of chatting just now" }, 429)));
    mount();
    await showHistory();
    fireEvent.click(await screen.findByRole("button", { name: "File feedback" }));
    await inHistory().findByText(/i couldn't answer that just now: Lots of chatting just now/);
    expect(await screen.findByRole("button", { name: "File feedback" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Your moves" })).toBeInTheDocument();
  });

  it("gives the moves back when the connection drops before she answers", async () => {
    live(() => Promise.reject(new TypeError("Failed to fetch")));
    mount();
    await showHistory();
    fireEvent.click(await screen.findByRole("button", { name: "File feedback" }));
    await inHistory().findByText(/i couldn't answer that just now: Failed to fetch/);
    expect(await screen.findByRole("button", { name: "File feedback" })).toBeInTheDocument();
  });

  it("gives the moves back once an abandoned filing has gone stale", async () => {
    live(() =>
      Promise.resolve(
        new Response(
          'event: delta\ndata: {"text":"happy to file it. what is confusing?"}\n\nevent: done\ndata: {}\n\n',
          { status: 200, headers: { "content-type": "text/event-stream" } },
        ),
      ),
    );
    mount();
    await showHistory();
    fireEvent.click(await screen.findByRole("button", { name: "File feedback" }));
    await inHistory().findByText("Moneypenny · happy to file it. what is confusing?");
    expect(screen.queryByRole("button", { name: "File feedback" })).toBeNull();
    // The member left; the saved lines come back days later.
    const fiveDays = 5 * 24 * 60 * 60 * 1000;
    act(() => {
      useMoneypenny.setState((s) => ({
        messages: s.messages.map((m) => (m.at === undefined ? m : { ...m, at: m.at - fiveDays })),
      }));
    });
    expect(await screen.findByRole("button", { name: "File feedback" })).toBeInTheDocument();
  });

  // #9194: the hold ends on the clock, and nothing in the store changes when it does. A tab left
  // open must get the moves back at the limit without a navigation, a sent line or a resize.
  describe("when the 30-minute hold runs out in a tab left open", () => {
    afterEach(() => {
      rstest.useRealTimers();
    });
    const row = () => {
      const list = screen.queryByRole("list", { name: "Your moves" });
      return list ? Array.from(list.querySelectorAll("button"), (b) => b.textContent ?? "") : [];
    };
    const askAndWait = async () => {
      live(() =>
        Promise.resolve(
          new Response(
            'event: delta\ndata: {"text":"happy to file it. what is confusing?"}\n\nevent: done\ndata: {}\n\n',
            { status: 200, headers: { "content-type": "text/event-stream" } },
          ),
        ),
      );
      mount();
      await showHistory();
      fireEvent.click(await screen.findByRole("button", { name: "File feedback" }));
      await inHistory().findByText("Moneypenny · happy to file it. what is confusing?");
    };

    it("gives the moves back at the limit with the page in view, with no store change", async () => {
      rstest.useFakeTimers({
        toFake: ["Date", "setTimeout", "clearTimeout"],
        shouldAdvanceTime: true,
      });
      await askAndWait();
      expect(row()).toEqual([]);
      const before = useMoneypenny.getState().messages;
      await act(async () => {
        await rstest.advanceTimersByTimeAsync(FILING_WINDOW_MS + 60_000);
      });
      expect(useMoneypenny.getState().messages).toBe(before);
      expect(row()).toContain("File feedback");
    });

    it("gives the moves back when the tab comes back into view after its timers ran late", async () => {
      rstest.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
      await askAndWait();
      expect(row()).toEqual([]);
      // The clock moves past the limit and no timer fires (a hidden tab, a machine that slept).
      rstest.setSystemTime(Date.now() + FILING_WINDOW_MS + 60_000);
      expect(row()).toEqual([]);
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(row()).toContain("File feedback");
    });
  });
});
