import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterPick } from "../../src/live/position-reactions";
import { PositionReactions } from "../../src/shell/position-reactions";

// #7820 slice A: a league mate's position offers four one-tap reactions, each an emoji and a word;
// the owner's own row shows what the league said, counts only; a member with no session sees none.

describe("afterPick — the tally drawn before the server answers", () => {
  it("moves the viewer's one reaction, and takes it back with null", () => {
    const start = { counts: { nice: 2, why: 1 }, mine: "nice" as const };
    expect(afterPick(start, "why")).toEqual({ counts: { nice: 1, why: 2 }, mine: "why" });
    expect(afterPick(start, null)).toEqual({ counts: { nice: 1, why: 1 } });
    expect(afterPick(undefined, "smart")).toEqual({ counts: { smart: 1 }, mine: "smart" });
  });
});

describe("PositionReactions", () => {
  let realFetch: typeof globalThis.fetch;
  let posts: unknown[];
  let reads: string[];
  let reactions: unknown;
  let status: number;
  beforeEach(() => {
    realFetch = globalThis.fetch;
    posts = [];
    reads = [];
    status = 200;
    reactions = { NVDA: { counts: { why: 2, nice: 1 }, mine: "nice" } };
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        posts.push(JSON.parse(String(init.body)));
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      }
      reads.push(url);
      return Promise.resolve(new Response(JSON.stringify({ reactions }), { status }));
    }) as typeof globalThis.fetch;
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const mount = (own: boolean, compact = false) =>
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PositionReactions
          deskId="human-1"
          symbol="NVDA"
          display="NVIDIA"
          own={own}
          compact={compact}
        />
      </QueryClientProvider>,
    );

  it("offers a league mate all four, marking the member's own pick with a ✓, not a tint", async () => {
    mount(false);
    const nice = await screen.findByRole("button", { name: "Nice — 1 reaction" });
    expect(reads).toEqual(["/api/position-reactions?account=human-1"]);
    expect(nice).toHaveAttribute("aria-pressed", "true");
    expect(nice).toHaveTextContent("✓");
    const why = screen.getByRole("button", { name: "Why? — 2 reactions" });
    expect(why).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Smart — 0 reactions" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Watching — 0 reactions" })).toBeInTheDocument();
  });

  it("a tap picks or switches; tapping the member's own pick takes it back", async () => {
    mount(false);
    const why = await screen.findByRole("button", { name: /^Why\?/ });
    // what the server holds once the switch lands: the refetch after the tap reads it
    reactions = { NVDA: { counts: { why: 3 }, mine: "why" } };
    fireEvent.click(why);
    await waitFor(() =>
      expect(posts).toEqual([{ account: "human-1", symbol: "NVDA", kind: "why" }]),
    );
    const mine = await screen.findByRole("button", { name: "Why? — 3 reactions" });
    expect(mine).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(mine);
    await waitFor(() =>
      expect(posts.at(-1)).toEqual({ account: "human-1", symbol: "NVDA", kind: null }),
    );
  });

  it("shows the owner the league's counts only, with nothing to tap", async () => {
    mount(true);
    const list = await screen.findByRole("list", { name: "Reactions from the league" });
    expect(list).toHaveTextContent("Why? 2");
    expect(list).toHaveTextContent("Nice 1");
    expect(list).not.toHaveTextContent("Smart");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("tells the owner plainly when nobody has reacted yet", async () => {
    reactions = {};
    mount(true);
    expect(await screen.findByText("No reactions from the league yet.")).toBeInTheDocument();
  });

  it("draws nothing without a session (the route is absent)", async () => {
    status = 404;
    const { container } = mount(false);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("on a phone card, shows the counts and opens the four chips from one React button", async () => {
    mount(false, true);
    const open = await screen.findByRole("button", { name: /Change reaction/ });
    expect(screen.getByRole("list", { name: "Reactions from the league" })).toHaveTextContent(
      "Why? 2",
    );
    expect(screen.queryByRole("button", { name: /^Smart/ })).toBeNull();
    fireEvent.click(open);
    expect(open).toHaveAttribute("aria-expanded", "true");
    // open, the chips carry the counts: the read-only row steps aside
    expect(screen.queryByRole("list", { name: "Reactions from the league" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Smart — 0 reactions" }));
    await waitFor(() =>
      expect(posts).toEqual([{ account: "human-1", symbol: "NVDA", kind: "smart" }]),
    );
  });

  it("on the owner's own phone card, says nothing until someone has reacted", async () => {
    reactions = {};
    const { container } = mount(true, true);
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
