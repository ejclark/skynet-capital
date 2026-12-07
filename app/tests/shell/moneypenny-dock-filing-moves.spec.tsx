import { fireEvent, screen } from "@testing-library/react";
import { timing, useMoneypenny } from "../../src/live/moneypenny";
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
});
