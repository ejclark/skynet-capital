import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as actualResearch from "../../src/live/research" with { rstest: "importActual" };
import { Route } from "../../src/routes/trade";

/**
 * A practice pick's `?shares=` is spent once the share ticket has taken it (#8998, found by the
 * #8288 audit). It used to stay in the URL through every search update, and below 1280px the
 * ticket pane unmounts on each section switch, so every remount re-seeded the count: a sent
 * order's 45 shares came back on a fresh draft, and a ticket for another symbol opened with the
 * count sized for the pick's price. Driven through the real page and a memory-history router; the
 * test environment is folded (no `matchMedia` match), the width where the pane unmounts.
 */

const stock = (code: "101" | "102", side: "buy" | "sell") => ({
  code,
  id: code,
  name: side === "buy" ? "Buy stock" : "Sell stock",
  tldr: "",
  kind: "stock",
  side,
  gloss: "",
  locked: false,
  earned: true,
});

rstest.mock("../../src/live/settings", () => ({
  fetchSettings: () =>
    Promise.resolve({
      accounts: [{ id: "human-eric", name: "Eric", kind: "human", suspended: false }],
    }),
  ownsAccount: () => true,
}));
rstest.mock("../../src/live/options", () => ({
  fetchPlays: () =>
    Promise.resolve({
      linked: true,
      wheels: false,
      plays: [stock("101", "buy"), stock("102", "sell")],
    }),
  fetchChain: () => Promise.reject(new Error("not used in this spec")),
  fetchOptionPositions: () =>
    Promise.resolve({ available: false, reason: "unlinked", rows: [], book: undefined }),
  reviewOption: () => Promise.reject(new Error("not used in this spec")),
  submitOption: () => Promise.reject(new Error("not used in this spec")),
}));
rstest.mock("../../src/live/quote", () => ({
  fetchQuote: (symbol: string) =>
    Promise.resolve({ symbol, last: 140, change: 0, changePct: 0, tone: "flat" }),
}));
rstest.mock("../../src/live/desk", () => ({
  fetchDesk: () => Promise.resolve({ desk: { id: "human-eric", positions: [] } }),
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

rstest.setConfig({ testTimeout: 15_000 });
configure({ asyncUtilTimeout: 12_000 });

const PICK = "/trade?play=101&symbol=NVDA&shares=45";
const section = async (name: string) =>
  fireEvent.click(await screen.findByRole("button", { name }));

describe("/trade — a practice pick's ?shares= is spent once the ticket takes it (#8998)", () => {
  it("opens the pick's ticket with its count, then takes ?shares= out of the URL", async () => {
    const router = mountTrade(PICK);
    await waitFor(() => expect(screen.getByLabelText("Shares")).toHaveValue(45));
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty("shares"));
    expect(router.state.location.search).toMatchObject({ play: "101", symbol: "NVDA" });
  });

  it("does not bring the count back when the ticket remounts after a section switch", async () => {
    mountTrade(PICK);
    await waitFor(() => expect(screen.getByLabelText("Shares")).toHaveValue(45));
    await section("Orders");
    await waitFor(() => expect(screen.queryByLabelText("Shares")).not.toBeInTheDocument());
    await section("Ticket");
    await waitFor(() => expect(screen.getByLabelText("Shares")).toHaveValue(null));
  });

  it("never pre-fills the pick's count on a ticket for another symbol", async () => {
    const router = mountTrade(PICK);
    await waitFor(() => expect(screen.getByLabelText("Shares")).toHaveValue(45));
    await section("Orders");
    await waitFor(() => expect(screen.queryByLabelText("Shares")).not.toBeInTheDocument());
    // The Watchlist's tap writes the symbol the same way (`symbolSearch` spreads the search).
    await act(() =>
      router.navigate({
        to: "/trade",
        search: (prev: object) => ({ ...prev, symbol: "AAPL" }),
      } as never),
    );
    await section("Ticket");
    await waitFor(() => expect(screen.getByLabelText("Shares")).toHaveValue(null));
    expect(router.state.location.search).toMatchObject({ symbol: "AAPL" });
  });
});
