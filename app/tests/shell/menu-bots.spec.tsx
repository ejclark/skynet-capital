import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemberMenu } from "../../src/shell/member-menu";

/**
 * Your bots in the member menu (#7673, shape B): on any page, pausing your own bot is two taps
 * (the menu, then Suspend) and the fleet owner's halt is two taps and a confirming step. The fake
 * is the network boundary only: it answers like the server (the settings index lists the session's
 * OWN accounts; `/api/controls` says `owner:false` to everyone else; bot-control refuses a bot the
 * session does not own) and records what was posted, so each test asserts on what a member sees
 * and on what reached the server.
 */

interface Account {
  id: string;
  name: string;
  kind: "human" | "bot";
  suspended?: boolean;
  breaker?: string;
  watching?: string;
  standingUnreported?: boolean;
  settings?: { watchOnly: boolean; holdOpens: boolean; maxBetaPicks: number; changes: [] };
}

let accounts: Account[] = [];
let fleetSuspended = false;
let controls: unknown = { owner: false };
let owned: string[] = [];
let posted: { url: string; body: Record<string, unknown> }[] = [];
const realFetch = globalThis.fetch;

const json = (body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

beforeEach(() => {
  accounts = [];
  fleetSuspended = false;
  controls = { owner: false };
  owned = [];
  posted = [];
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      posted.push({ url, body });
      if (url.endsWith("/api/settings/bot-control")) {
        if (!owned.includes(String(body.id)))
          return json({ ok: false, error: "You can only control your own bot." });
        const suspended = body.action === "suspend";
        accounts = accounts.map((a) => (a.id === body.id ? { ...a, suspended } : a));
        return json({ ok: true, suspended });
      }
      if (url.endsWith("/api/controls") && body.action === "suspend-all") {
        controls = { owner: true, fleet: { ...fleet(), allSuspended: true } };
        return json({ ok: true, message: "All autonomous trading suspended." });
      }
      return json({ ok: false, message: "unexpected" });
    }
    if (url.includes("/api/settings")) return json({ accounts, fleetSuspended, timezones: [] });
    if (url.includes("/api/controls")) return json(controls);
    return json({});
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

const fleet = () => ({
  allSuspended: false,
  bots: [
    { id: "bot-sauron", displayName: "Sauron", suspended: false },
    { id: "bot-day", displayName: "Day Trader", suspended: false },
  ],
  companionModel: "m",
  companionModels: ["m"],
});

function Bar(): ReactElement {
  return (
    <div>
      <header className="topbar">
        <MemberMenu />
      </header>
      <Outlet />
    </div>
  );
}

function mount() {
  const rootRoute = createRootRoute({ component: Bar });
  const page = (p: string, text: string) =>
    createRoute({ getParentRoute: () => rootRoute, path: p, component: () => <p>{text}</p> });
  const router = createRouter({
    routeTree: rootRoute.addChildren([
      page("/trade", "The trade page"),
      page("/settings", "The settings page"),
    ]),
    history: createMemoryHistory({ initialEntries: ["/trade"] }),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

/** Tap one: the member menu, from whatever page is open. */
async function openMenu() {
  await screen.findByText("The trade page");
  fireEvent.click(screen.getByRole("button", { name: "Member menu" }));
}

describe("your bots in the member menu", () => {
  it("a member who owns no bot sees no switch at all — only Settings and Sign out", async () => {
    accounts = [{ id: "human-casey", name: "Casey", kind: "human" }];
    owned = ["human-casey"];
    mount();
    await openMenu();
    await waitFor(() => expect(screen.queryByText("Checking your bots…")).toBeNull());
    expect(screen.queryByRole("region", { name: "Your bots" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Suspend/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Settings/ })).toBeInTheDocument();
  });

  it("pauses your own bot in two taps, and the row then says Suspended in a word and a ■", async () => {
    accounts = [{ id: "bot-day", name: "Day Trader", kind: "bot", suspended: false }];
    owned = ["bot-day"];
    mount();
    await openMenu();
    const bots = await screen.findByRole("region", { name: "Your bots" });
    expect(within(bots).getByText("Trading")).toBeInTheDocument();
    fireEvent.click(within(bots).getByRole("button", { name: "Suspend Day Trader" })); // tap two
    await waitFor(() => expect(within(bots).getByText("Suspended")).toBeInTheDocument());
    expect(within(bots).getByText("Suspended").parentElement).toHaveTextContent("■ Suspended");
    expect(posted).toEqual([
      { url: "/api/settings/bot-control", body: { id: "bot-day", action: "suspend" } },
    ]);
    expect(within(bots).getByRole("button", { name: "Resume Day Trader" })).toBeInTheDocument();
  });

  it("offers a switch only for bots the server lists as yours — someone else's bot never shows", async () => {
    // Day Trader is in the league (the fleet list) but not this member's: no row, no button.
    accounts = [{ id: "bot-mine", name: "Mine", kind: "bot", suspended: false }];
    owned = ["bot-mine"];
    mount();
    await openMenu();
    const bots = await screen.findByRole("region", { name: "Your bots" });
    expect(within(bots).queryByText("Day Trader")).toBeNull();
    expect(within(bots).getAllByRole("button")).toHaveLength(1);
  });

  it("says the server's refusal and leaves the bot trading when the flip is not this member's", async () => {
    // The listing and the server disagree (ownership moved since the read): the server wins.
    accounts = [{ id: "bot-day", name: "Day Trader", kind: "bot", suspended: false }];
    owned = [];
    mount();
    await openMenu();
    const bots = await screen.findByRole("region", { name: "Your bots" });
    fireEvent.click(within(bots).getByRole("button", { name: "Suspend Day Trader" }));
    expect(await within(bots).findByText("You can only control your own bot.")).toBeInTheDocument();
    expect(within(bots).getByText("Trading")).toBeInTheDocument();
  });

  it("names the fleet hold on a bot whose own switch is still on", async () => {
    accounts = [{ id: "bot-day", name: "Day Trader", kind: "bot", suspended: false }];
    owned = ["bot-day"];
    fleetSuspended = true;
    mount();
    await openMenu();
    const bots = await screen.findByRole("region", { name: "Your bots" });
    expect(within(bots).getByText("Suspended")).toBeInTheDocument();
    expect(within(bots).getByText("Held by the fleet-wide suspend")).toBeInTheDocument();
  });

  it("gives a bot owner who does not run the fleet no halt", async () => {
    accounts = [{ id: "bot-day", name: "Day Trader", kind: "bot", suspended: false }];
    owned = ["bot-day"];
    mount();
    await openMenu();
    await screen.findByRole("region", { name: "Your bots" });
    expect(screen.queryByRole("button", { name: /Suspend every bot/ })).toBeNull();
  });

  it("halts every bot in two taps and one confirming step, posting nothing before the confirm", async () => {
    accounts = [{ id: "bot-sauron", name: "Sauron", kind: "bot", suspended: false }];
    owned = ["bot-sauron"];
    controls = { owner: true, fleet: fleet() };
    mount();
    await openMenu();
    const bots = await screen.findByRole("region", { name: "Your bots" });
    fireEvent.click(await within(bots).findByRole("button", { name: /Suspend every bot/ }));
    expect(within(bots).getByText(/Suspend all 2 bots in the league\?/)).toBeInTheDocument();
    expect(posted).toEqual([]);
    fireEvent.click(within(bots).getByRole("button", { name: "Yes, suspend all" }));
    expect(await within(bots).findByText("ALL BOTS SUSPENDED")).toBeInTheDocument();
    expect(posted).toEqual([{ url: "/api/controls", body: { action: "suspend-all" } }]);
  });

  it("backs out of the halt on Cancel, with nothing sent", async () => {
    controls = { owner: true, fleet: fleet() };
    mount();
    await openMenu();
    const bots = await screen.findByRole("region", { name: "Your bots" });
    fireEvent.click(await within(bots).findByRole("button", { name: /Suspend every bot/ }));
    fireEvent.click(within(bots).getByRole("button", { name: "Cancel" }));
    expect(within(bots).getByRole("button", { name: /Suspend every bot/ })).toBeInTheDocument();
    expect(posted).toEqual([]);
  });

  describe("a bot that places no new orders never reads Trading (#8999)", () => {
    // The server's own shape (src/server/settings-api-routes.ts): `suspended` and `settings` ride
    // the same row, and watch only / stop opening never touch `suspended`.
    const own = (extra: Partial<Account>, watchOnly = false, holdOpens = false) => {
      accounts = [
        {
          id: "bot-day",
          name: "Day Trader",
          kind: "bot",
          suspended: false,
          settings: { watchOnly, holdOpens, maxBetaPicks: 0, changes: [] },
          ...extra,
        },
      ];
      owned = ["bot-day"];
    };
    const row = async () => {
      mount();
      await openMenu();
      return screen.findByRole("region", { name: "Your bots" });
    };

    it("a plain bot with every hold off still reads ● Trading", async () => {
      own({});
      const bots = await row();
      expect(within(bots).getByText("Trading").parentElement).toHaveTextContent("● Trading");
    });

    it("watch only reads ◐ Watching, with why, and keeps the Suspend switch", async () => {
      own({}, true);
      const bots = await row();
      expect(within(bots).queryByText("Trading")).toBeNull();
      expect(within(bots).getByText("Watching").parentElement).toHaveTextContent("◐ Watching");
      expect(within(bots).getByText("Its owner set it to watch only")).toBeInTheDocument();
      expect(within(bots).getByRole("button", { name: "Suspend Day Trader" })).toBeInTheDocument();
    });

    it("stop opening, keep exits reads ◐ Exits only, with why", async () => {
      own({}, false, true);
      const bots = await row();
      expect(within(bots).queryByText("Trading")).toBeNull();
      expect(within(bots).getByText("Exits only").parentElement).toHaveTextContent("◐ Exits only");
      expect(within(bots).getByText("Its owner stopped new positions")).toBeInTheDocument();
    });

    // #9017: the server sends the whole phrase (src/alerts/bot-watch.ts BREAKERS), so the row
    // prints it as sent; wrapping it again read "Held by the the daily-loss breaker breaker".
    it.each([
      "the daily-loss breaker",
      "the order-rate breaker",
      "the errors breaker",
      "the data-gap breaker",
    ])("a tripped breaker (%s) reads ◐ Exits only and names it once", async (breaker) => {
      own({ breaker });
      const bots = await row();
      expect(within(bots).queryByText("Trading")).toBeNull();
      expect(within(bots).getByText("Exits only")).toBeInTheDocument();
      expect(within(bots).getByText(`Held by ${breaker}`)).toBeInTheDocument();
    });

    // #9018: the house mode and the readiness gate are said by the server, in the Bots screen's words.
    it("a house that only watches reads ◐ Watching, never ● Trading", async () => {
      own({ watching: "the house mode places no orders" });
      const bots = await row();
      expect(within(bots).queryByText("Trading")).toBeNull();
      expect(within(bots).getByText("Watching").parentElement).toHaveTextContent("◐ Watching");
      expect(within(bots).getByText("The house mode places no orders")).toBeInTheDocument();
    });

    it("a bot its readiness gate holds says so on its row", async () => {
      own({ watching: "not cleared by its readiness gate" });
      const bots = await row();
      expect(within(bots).queryByText("Trading")).toBeNull();
      expect(within(bots).getByText("Watching")).toBeInTheDocument();
      expect(within(bots).getByText("Not cleared by its readiness gate")).toBeInTheDocument();
    });

    // #9084: until the bots process reports, "Trading" is a claim nothing backs.
    it("a bot whose standing is not reported yet reads ○ Not reported, never ● Trading", async () => {
      own({ standingUnreported: true });
      const bots = await row();
      expect(within(bots).queryByText("Trading")).toBeNull();
      expect(within(bots).getByText("Not reported").parentElement).toHaveTextContent(
        "○ Not reported",
      );
      expect(within(bots).getByText("Standing not reported yet")).toBeInTheDocument();
      expect(within(bots).getByRole("button", { name: "Suspend Day Trader" })).toBeInTheDocument();
    });

    it("a hold the app knows itself still outranks not reported: watch only reads ◐ Watching", async () => {
      own({ standingUnreported: true }, true);
      const bots = await row();
      expect(within(bots).queryByText("Not reported")).toBeNull();
      expect(within(bots).getByText("Its owner set it to watch only")).toBeInTheDocument();
    });

    // #9201: "Exits only" still claims the bot sells. With nothing reported, the house mode may be
    // observe (no exits at all), so the row says what the Bots screen says: not reported.
    it.each([
      ["the owner's stop opening", {}, true],
      ["a tripped breaker", { breaker: "the daily-loss breaker" }, false],
    ] as const)(
      "not reported outranks %s: ○ Not reported, never ◐ Exits only",
      async (_, extra, holdOpens) => {
        own({ standingUnreported: true, ...extra }, false, holdOpens);
        const bots = await row();
        expect(within(bots).queryByText("Exits only")).toBeNull();
        expect(within(bots).getByText("Not reported").parentElement).toHaveTextContent(
          "○ Not reported",
        );
      },
    );

    it("its own suspend still outranks watch only: ■ Suspended", async () => {
      own({ suspended: true }, true);
      const bots = await row();
      expect(within(bots).getByText("Suspended").parentElement).toHaveTextContent("■ Suspended");
      expect(within(bots).queryByText("Watching")).toBeNull();
    });
  });
});
