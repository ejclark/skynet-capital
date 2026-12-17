import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as actualResearch from "../../src/live/research" with { rstest: "importActual" };
import { Route } from "../../src/routes/trade";

/**
 * A HELD LONG CONTRACT IS NEVER SOLD TO OPEN, WHICHEVER TAP GETS THERE (#9060, found by the
 * post-merge audit of #8939).
 *
 * #7669 sent a held long call's BID to its close row, but two other taps still staged a
 * sell-to-open ticket on the very contract the member holds: a bare strike tap while the ticket
 * sits on a sell rung (the ticket's own chain and the Chain pane), and the ticket's Side control
 * switching to "Sell to open" on a held strike. With 100 shares the server would even pass that
 * ticket as an OPENING sale of a contract the book already owns. Driven through the real page and
 * a memory-history router, holding 2 NVDA $225 calls.
 */

const HELD = "NVDA261009C00225000";
const held = {
  symbol: HELD,
  display: "NVDA $225 call · Oct 9",
  detail: "",
  isOption: true,
  quantity: "2",
  costPerShare: "$7.00",
  price: "$7.30",
  costBasis: "$1,400.00",
  value: "$1,460.00",
};

const play = (code: string, name: string, side: "buy" | "sell", optionType: "call" | "put") => ({
  code,
  id: code,
  name,
  tldr: "",
  kind: "option",
  side,
  optionType,
  gloss: "",
  locked: false,
  earned: true,
});
const plays = [
  play("201", "Sell a cash-secured put", "sell", "put"),
  play("202", "Sell a covered call", "sell", "call"),
  play("301", "Buy a long put", "buy", "put"),
  play("302", "Buy a long call", "buy", "call"),
];

rstest.mock("../../src/live/settings", () => ({
  fetchSettings: () =>
    Promise.resolve({
      accounts: [{ id: "human-eric", name: "Eric", kind: "human", suspended: false }],
    }),
  ownsAccount: () => true,
}));
rstest.mock("../../src/live/options", () => ({
  fetchPlays: () => Promise.resolve({ linked: true, wheels: false, plays }),
  fetchChain: (symbol: string, optionType: "call" | "put") =>
    Promise.resolve({
      symbol,
      optionType,
      expirations: ["2026-10-09"],
      expiration: "2026-10-09",
      spot: 226,
      rows: [
        {
          strike: 225,
          occSymbol: `NVDA261009${optionType === "call" ? "C" : "P"}00225000`,
          premium: 7.3,
          bid: 7.15,
          ask: 7.45,
        },
      ],
    }),
  fetchOptionPositions: () =>
    Promise.resolve({ available: false, reason: "unlinked", rows: [], book: undefined }),
  reviewOption: () => Promise.reject(new Error("not used in this spec")),
  submitOption: () => Promise.reject(new Error("not used in this spec")),
}));
rstest.mock("../../src/live/quote", () => ({
  fetchQuote: () => Promise.resolve({ quoteNote: "Fixture quote note." }),
}));
rstest.mock("../../src/live/desk", () => ({
  fetchDesk: () => Promise.resolve({ desk: { id: "human-eric", positions: [held] } }),
  fetchDeskActivity: () => Promise.resolve({ available: true, activity: [] }),
}));
rstest.mock("../../src/live/orders", () => ({
  fetchOrders: () =>
    Promise.resolve({ available: false, reason: "unlinked", working: [], recent: [] }),
  cancelOrder: () => Promise.reject(new Error("not used in this spec")),
  replaceOrder: () => Promise.reject(new Error("not used in this spec")),
}));
rstest.mock("../../src/live/alerts", () => ({
  fetchDeskAlerts: () =>
    Promise.resolve({ available: false, reason: "unlinked", alerts: [], dismissable: false }),
  dismissDeskAlert: () => Promise.reject(new Error("not used in this spec")),
}));
rstest.mock("../../src/live/research", () => ({
  ...actualResearch,
  fetchResearch: () => Promise.reject(new Error("the calendar never reads the whole shelf")),
  fetchResearchCalendar: () => Promise.resolve({ events: [], closures: [], calls: [] }),
}));
rstest.mock("../../src/live/bars", () => ({
  fetchBars: () => Promise.resolve({ barsNote: "Fixture bars note." }),
}));

function mountTrade(initialPath: string) {
  const rootRoute = createRootRoute({ component: () => <Outlet /> });
  const tradeRoute = Route.update({
    id: "/trade",
    path: "/trade",
    getParentRoute: () => rootRoute,
  } as never);
  const router = createRouter({
    routeTree: rootRoute.addChildren([tradeRoute]),
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

describe("/trade — a tap on a held long contract never stages a sell-to-open on it (#9060)", () => {
  it("a strike tap on the Chain pane, on 'Sell a covered call', hands off to the close row", async () => {
    const router = mountTrade("/trade?section=chain&symbol=NVDA&play=202");
    // the Chain pane draws no held badge, so its strike button carries no "you hold" suffix
    fireEvent.click(await screen.findByRole("button", { name: "Pick the 225 strike" }));
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ section: "orders", manage: HELD }),
    );
  });

  it("a strike tap on the ticket's own chain, on 'Sell a covered call', hands off to the close row", async () => {
    const router = mountTrade("/trade?symbol=NVDA&play=202");
    fireEvent.click(
      await screen.findByRole("button", { name: "Pick the 225 strike — you hold a call here" }),
    );
    await waitFor(() =>
      expect(router.state.location.search).toMatchObject({ section: "orders", manage: HELD }),
    );
  });

  it("the Side control's 'Sell to open' on a held strike offers the close and refuses the review", async () => {
    mountTrade("/trade?symbol=NVDA&play=302&strike=225&exp=2026-10-09");
    expect(await screen.findByRole("heading", { name: "Buy a long call" })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Sell to open" }));
    expect(await screen.findByRole("heading", { name: "Sell a covered call" })).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Close your 2 NVDA $225 calls" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Review/ })).toBeDisabled();
  });

  it("leaves a strike tap on a buy rung alone: buying more of a held long is an opening", async () => {
    const router = mountTrade("/trade?symbol=NVDA&play=302");
    fireEvent.click(
      await screen.findByRole("button", { name: "Pick the 225 strike — you hold a call here" }),
    );
    await waitFor(() => expect(screen.getByLabelText("Strike")).toHaveValue(225));
    expect(router.state.location.search).toMatchObject({ play: "302", strike: "225" });
    expect(router.state.location.search).not.toHaveProperty("manage");
    expect(screen.getByRole("button", { name: /^Review/ })).toBeEnabled();
  });
});
