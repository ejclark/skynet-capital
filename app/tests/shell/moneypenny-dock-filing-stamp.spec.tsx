import { fireEvent, screen, waitFor } from "@testing-library/react";
import { timing, useMoneypenny } from "../../src/live/moneypenny";
import { flush, inHistory, json, mount, onboarding, showHistory } from "./moneypenny-dock-harness";

// #8673: a filing's card says where it stands, so a member scrolling back can tell a draft still
// waiting on their tap from one already filed (and what became of it) without filing it again.
describe("MoneypennyDock — where a filing's card stands", () => {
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

  /** A server whose chat drafts one filing and whose issue list says `status` for #42. With
   *  `connected`, the member owns a linked account (onboarding's connect step is done). With
   *  `textAfter`, every chat turn after the first answers in text and drafts nothing. */
  const serve = (status?: string, connected = false, textAfter = false) => {
    let filed = false;
    let turns = 0;
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      if (url === "/api/onboarding") return Promise.resolve(json(onboarding(connected)));
      if (url === "/api/companion") return Promise.resolve(json({ enabled: true, disclosure: "" }));
      if (url === "/api/companion/chat") {
        turns += 1;
        const body =
          textAfter && turns > 1
            ? 'event: delta\ndata: {"text":"tap Submit when it reads right."}\n\nevent: done\ndata: {}\n\n'
            : 'event: handoff\ndata: {"kind":"bug","title":"Chips overlap","details":"On the phone."}\n\nevent: delta\ndata: {"text":"drafted."}\n\nevent: done\ndata: {}\n\n';
        return Promise.resolve(
          new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } }),
        );
      }
      if (url === "/api/feedback") {
        if (init?.body) {
          filed = true;
          return Promise.resolve(
            json({ ok: true, url: "https://github.com/x/y/issues/42", number: 42 }),
          );
        }
        const recent =
          filed && status
            ? [
                {
                  issueNumber: 42,
                  title: "Chips overlap",
                  kind: "bug",
                  filedAt: "2026-12-07",
                  url: "https://github.com/x/y/issues/42",
                  status,
                },
              ]
            : [];
        return Promise.resolve(
          json({
            enabled: true,
            coachEnabled: false,
            followupEnabled: false,
            appVersion: "",
            feedbackCount: 1,
            celebrating: [],
            recent,
          }),
        );
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    }) as typeof globalThis.fetch;
  };

  const draftIt = async () => {
    mount();
    await showHistory();
    await useMoneypenny.getState().send("report it");
    await inHistory().findByText("Moneypenny · drafted.");
  };

  const card = () => inHistory().getByText(/\[bug\] Chips overlap/);

  it("a waiting draft keeps its one consent line and buttons, and carries no stamp", async () => {
    serve();
    await draftIt();
    expect(card()).toHaveTextContent("nothing is filed until you submit it.");
    expect(card()).not.toHaveTextContent("Not filed");
    expect(card()).not.toHaveTextContent("Filed as");
    expect(screen.getByRole("button", { name: "Submit" })).toBeInTheDocument();
  });

  it("reads 'Filed as issue #N', linked, with the issue's status words once it is filed", async () => {
    serve("building");
    await draftIt();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    const link = await inHistory().findByRole("link", { name: "issue #42" });
    expect(link).toHaveAttribute("href", "https://github.com/x/y/issues/42");
    expect(card()).toHaveTextContent(/Filed as issue #42/);
    await waitFor(() => expect(card()).toHaveTextContent(/Filed as issue #42 · Being built/));
    // a filed card never says "nothing is filed" above its stamp
    expect(card()).not.toHaveTextContent("nothing is filed until");
    expect(card()).not.toHaveTextContent("Not filed");
  });

  it("keeps the stamp across a reload: the card's line is saved with its filing", async () => {
    serve("open");
    await draftIt();
    await useMoneypenny.getState().send("submit");
    await flush();
    const stamped = useMoneypenny.getState().messages.find((m) => m.role === "draft");
    expect(stamped?.filing).toEqual({
      state: "filed",
      number: 42,
      url: "https://github.com/x/y/issues/42",
    });
    await waitFor(() =>
      expect(card()).toHaveTextContent(/Filed as issue #42 · waiting to be picked/),
    );
  });

  it("reads 'Dropped — nothing was filed' after 'never mind'", async () => {
    serve();
    await draftIt();
    fireEvent.click(screen.getByRole("button", { name: "Never mind" }));
    await flush();
    expect(card()).toHaveTextContent("Dropped — nothing was filed");
    expect(card()).not.toHaveTextContent("nothing is filed until");
  });

  it("reads 'Not filed' on a draft whose tap is gone (a reload drops the parked draft)", async () => {
    serve();
    await draftIt();
    useMoneypenny.setState({ draft: undefined });
    await flush();
    expect(card()).toHaveTextContent("Not filed — this draft was never sent");
  });

  // #8674: right after the tap, the row's filing moves say which they do.
  it("offers 'Add to issue #N' and 'File new feedback' right after a filing, until the member speaks", async () => {
    serve("open", true);
    await draftIt();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(await screen.findByRole("button", { name: "Add to issue #42" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "File new feedback" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "File feedback" })).toBeNull();
  });

  // #9063: only a member with a linked account gets the follow-up tool from the server, so a
  // member without one never sees a move that could only draft a second, new issue.
  it("keeps 'Help me get set up' after a filing when the member has no linked account", async () => {
    serve("open", false);
    await draftIt();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await inHistory().findByRole("link", { name: "issue #42" });
    expect(await screen.findByRole("button", { name: "Help me get set up" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "File feedback" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add to issue #42" })).toBeNull();
    expect(screen.queryByRole("button", { name: "File new feedback" })).toBeNull();
  });

  // #9064: a line said before the tap ("send it" files nothing since #7935, so she answers in
  // text and the card waits) does not end the moment the tap starts.
  it("still offers 'Add to issue #N' when the member spoke before tapping Submit", async () => {
    serve("open", true, true);
    await draftIt();
    await useMoneypenny.getState().send("send it");
    await inHistory().findByText("Moneypenny · tap Submit when it reads right.");
    expect(useMoneypenny.getState().draft).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(await screen.findByRole("button", { name: "Add to issue #42" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "File feedback" })).toBeNull();
  });
});
