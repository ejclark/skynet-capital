import { fireEvent, screen, waitFor } from "@testing-library/react";
import { timing, useMoneypenny } from "../../src/live/moneypenny";
import { flush, inHistory, json, mount, showHistory } from "./moneypenny-dock-harness";

/**
 * A TAPPED CARD BUTTON SHOWS THE TAP WENT THROUGH (#9059, the filer's follow-up on #7541: "the
 * button should show feedback that the action succeeded — either staying attached to confirm the
 * selection or showing a visual state change"). EARS:
 *  - WHILE a tapped card's request is in flight, the card SHALL keep the tapped button, pressed,
 *    disabled and marked busy, and drop the others.
 *  - WHEN the tap lands, the card SHALL say at its foot what happened, in place of its "nothing is
 *    saved/posted/asked until you tap" consent line, and keep saying it across a reload.
 *  - IF the request failed and the card is parked again, the card SHALL show its buttons again
 *    and no stamp.
 */
describe("MoneypennyDock — a tapped card says the tap went through", () => {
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

  const VIEW = {
    draft: { title: "CRWV floor", checkOn: "2027-02-26", claims: [], steers: ["CRWV-WHEEL"] },
    conviction: {
      title: "CRWV floor",
      checkOn: "2027-02-26",
      claims: [],
      steers: ["CRWV-WHEEL"],
      id: "crwv-floor-2026-10",
      owner: "Joe",
      statedOn: "2026-10-19",
    },
    card: {
      label: "SIM",
      pairs: [{ pair: "CRWV-WHEEL", name: "the wheel on CRWV", changes: [] }],
      check: "Checked 2027-02-26, on net P/L.",
      timing: "The playbook still picks when to open and close.",
    },
    takesOver: [],
  };
  const FOLLOWUP = { issueNumber: 6007, title: "Chart freezes", details: "Also on the iPad." };
  const RESEARCH = { kind: "name", subject: "PLTR", label: "PLTR", question: "Why is it moving?" };

  /** A gate a held request waits behind until the spec opens it. */
  const gate = () => {
    let open: () => void = () => undefined;
    const shut = new Promise<void>((r) => {
      open = r;
    });
    return { shut, open: () => open() };
  };

  /** A chat whose first turn drafts `event` and whose card's posts answer from `routes`. */
  function stub(
    event: string,
    data: unknown,
    routes: Record<string, () => Response | Promise<Response>>,
  ): void {
    const all: Record<string, () => Response | Promise<Response>> = {
      "/api/companion": () => json({ enabled: true, disclosure: "" }),
      "/api/companion/chat": () =>
        new Response(
          `event: ${event}\ndata: ${JSON.stringify(data)}\n\nevent: delta\ndata: {"text":"here it is."}\n\nevent: done\ndata: {}\n\n`,
          { status: 200, headers: { "content-type": "text/event-stream" } },
        ),
      ...routes,
    };
    globalThis.fetch = ((url: string) =>
      Promise.resolve(
        all[url]?.() ?? new Response("{}", { status: 404 }),
      )) as typeof globalThis.fetch;
  }

  async function cardShown(): Promise<void> {
    mount();
    await showHistory();
    fireEvent.change(screen.getByLabelText("Message Moneypenny"), { target: { value: "go" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await flush();
    await inHistory().findByText("Moneypenny · here it is.");
  }

  const card = () => document.querySelector(".mp-card") ?? document.querySelector(".mp-draft");
  const draftLine = () => useMoneypenny.getState().messages.find((m) => m.role === "draft");

  const SAVED = { ok: true, conviction: VIEW.conviction, card: VIEW.card, saved: true, note: "" };
  const HANDED = { ok: true, steering: [{ pair: "CRWV-WHEEL", name: "the wheel on CRWV" }] };

  it("keeps the tapped button on the card, pressed and busy, while the save is in flight", async () => {
    const held = gate();
    stub("conviction", VIEW, {
      "/api/convictions/save": async () => {
        await held.shut;
        return json(SAVED);
      },
      "/api/convictions/hand-over": () => json({ ...HANDED, note: "Take it back any time." }),
    });
    await cardShown();
    fireEvent.click(screen.getByRole("button", { name: "Hand it to my bots" }));
    await flush();
    const tapped = screen.getByRole("button", { name: /Hand it to my bots/ });
    expect(card()?.contains(tapped)).toBe(true);
    expect(tapped).toBeDisabled();
    expect(tapped).toHaveAttribute("aria-pressed", "true");
    expect(tapped).toHaveAttribute("aria-busy", "true");
    expect(tapped).toHaveTextContent("working…");
    expect(screen.queryByRole("button", { name: "Not now" })).toBeNull();
    held.open();
    await inHistory().findByText(/handed to your bots: the wheel on CRWV/);
    expect(screen.queryByRole("button", { name: /Hand it to my bots/ })).toBeNull();
  });

  it("a view handed over says so at its foot, not 'nothing is saved until you tap'", async () => {
    stub("conviction", VIEW, {
      "/api/convictions/save": () => json(SAVED),
      "/api/convictions/hand-over": () => json({ ...HANDED, note: "Take it back any time." }),
    });
    await cardShown();
    fireEvent.click(screen.getByRole("button", { name: "Hand it to my bots" }));
    await inHistory().findByText(/handed to your bots: the wheel on CRWV/);
    expect(card()).not.toHaveTextContent("nothing is saved until you tap");
    expect(card()).toHaveTextContent("Handed to your bots");
    // the line is saved with its outcome, so a reload keeps the stamp
    expect(draftLine()?.outcome).toEqual({ state: "done", words: "Handed to your bots" });
  });

  it("a view saved as a draft, set aside, or refused says which", async () => {
    stub("conviction", VIEW, { "/api/convictions/save": () => json(SAVED) });
    await cardShown();
    fireEvent.click(screen.getByRole("button", { name: "Save it as a draft" }));
    await waitFor(() => expect(card()).toHaveTextContent("Saved as a draft"));
    expect(card()).not.toHaveTextContent("nothing is saved until you tap");
  });

  it("'Not now' on a view stamps it set aside, and the two taps never read the same", async () => {
    stub("conviction", VIEW, {});
    await cardShown();
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    await waitFor(() => expect(card()).toHaveTextContent("Set aside — nothing was saved"));
    expect(card()).not.toHaveTextContent("nothing is saved until you tap");
  });

  it("a refused save says nothing was saved", async () => {
    stub("conviction", VIEW, {
      "/api/convictions/save": () => json({ ok: false, problems: ["the name is taken"] }),
    });
    await cardShown();
    fireEvent.click(screen.getByRole("button", { name: "Hand it to my bots" }));
    await waitFor(() => expect(card()).toHaveTextContent("Not saved"));
    expect(draftLine()?.outcome?.state).toBe("dropped");
  });

  it("a follow-up posted says so, not 'nothing is posted until you tap'", async () => {
    stub("followup", FOLLOWUP, {
      "/api/feedback/followup": () => json({ ok: true, outcome: "backlog" }),
    });
    await cardShown();
    fireEvent.click(screen.getByRole("button", { name: "Post the follow-up" }));
    await waitFor(() => expect(card()).toHaveTextContent("Posted on #6007"));
    expect(card()).not.toHaveTextContent("nothing is posted until you tap");
  });

  it("a refused follow-up gets its buttons back and no stamp", async () => {
    stub("followup", FOLLOWUP, {
      "/api/feedback/followup": () => json({ ok: false, error: "Not your filing." }),
    });
    await cardShown();
    fireEvent.click(screen.getByRole("button", { name: "Post the follow-up" }));
    await inHistory().findByText(/Not your filing/);
    expect(screen.getByRole("button", { name: "Post the follow-up" })).not.toBeDisabled();
    expect(card()).toHaveTextContent("nothing is posted until you tap");
    expect(draftLine()?.outcome).toBeUndefined();
  });

  it("a research question asked says so, not 'nothing is asked until you tap'", async () => {
    stub("research-ask", RESEARCH, {
      "/api/campaigns/ask": () => json({ ok: true, status: "queued", tell: "Kept." }),
    });
    await cardShown();
    fireEvent.click(screen.getByRole("button", { name: "Ask the research desk" }));
    await waitFor(() => expect(card()).toHaveTextContent("Asked the research desk"));
    expect(card()).not.toHaveTextContent("nothing is asked until you tap");
  });

  it("a research question already covered never claims it was asked", async () => {
    stub("research-ask", RESEARCH, {
      "/api/campaigns/ask": () => json({ ok: true, status: "covered", cover: "house", tell: "x" }),
    });
    await cardShown();
    fireEvent.click(screen.getByRole("button", { name: "Ask the research desk" }));
    await waitFor(() => expect(card()).toHaveTextContent("Already covered"));
    expect(card()).not.toHaveTextContent("Asked the research desk");
  });
});
