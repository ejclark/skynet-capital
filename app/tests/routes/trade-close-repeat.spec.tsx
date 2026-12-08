import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import * as actualResearch from "../../src/live/research" with { rstest: "importActual" };
import { Route } from "../../src/routes/trade";

/**
 * A REPEAT CLOSE FOR THE SAME CONTRACT STILL LANDS (#8997, found by the post-merge audit of #8939).
 *
 * A held contract's Close on the ticket's chain (the badge, or a closing bid/ask tap) hands off to
 * its close row through `?section=orders&manage=<occ>`. A second tap for the same contract
 * navigates to the identical search, so before this fix nothing moved: the router jumped to the
 * top, the row was neither scrolled to nor re-keyed, and a row left on "Sent and filled." after a
 * partial close kept the last contract unclosable without a reload. Driven through the real page,
 * docked (1280px+), with every scroll recorded in order.
 */

const OCC = "NVDA261218C00180000";
let heldCount = "2";
/** The row's market value on the desk: a refetch that moves it is a real change the card re-renders on. */
let deskValue = "$1,200.00";
/** Set by a case that holds the close order in flight; the order answers when it is called. */
let holdSubmit:
  | { promise: Promise<unknown>; answer: (result: unknown) => void; calls: number }
  | undefined;

const position = (quantity: string) => ({
  symbol: OCC,
  display: "NVDA $180 call · Dec 18",
  detail: "",
  isOption: true,
  quantity,
  costPerShare: "$5.00",
  price: "$6.00",
  costBasis: "$1,000.00",
  value: deskValue,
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
      plays: [
        {
          code: "302",
          id: "302",
          name: "Buy a long call",
          tldr: "",
          kind: "option",
          side: "buy",
          optionType: "call",
          gloss: "",
          locked: false,
          earned: true,
        },
      ],
    }),
  fetchChain: (symbol: string, optionType: "call" | "put") =>
    Promise.resolve({
      symbol,
      optionType,
      expirations: ["2026-12-18"],
      expiration: "2026-12-18",
      spot: 181,
      rows: [
        {
          strike: 180,
          occSymbol: `NVDA261218${optionType === "call" ? "C" : "P"}00180000`,
          premium: 6,
          bid: 5.9,
          ask: 6.1,
        },
      ],
    }),
  fetchOptionPositions: () =>
    Promise.resolve({ available: false, reason: "unlinked", rows: [], book: undefined }),
  reviewOption: (draft: { contracts?: number }) =>
    Promise.resolve({
      preview: {
        ok: true,
        contracts: draft.contracts ?? Number(heldCount),
        side: "sell",
        positionIntent: "sell_to_close",
        orderType: "market",
      },
    }),
  submitOption: () => {
    if (holdSubmit) {
      holdSubmit.calls += 1;
      return holdSubmit.promise;
    }
    heldCount = String(Number(heldCount) - 1);
    return Promise.resolve({ ok: true, status: "filled" });
  },
}));
rstest.mock("../../src/live/quote", () => ({
  fetchQuote: () => Promise.resolve({ quoteNote: "Fixture quote note." }),
}));
rstest.mock("../../src/live/desk", () => ({
  fetchDesk: () =>
    Promise.resolve({ desk: { id: "human-eric", positions: [position(heldCount)] } }),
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

/** Every scroll, in order: the window's own (the router's jump to the top) and each element's. */
let scrolls: Array<{ readonly kind: "window" } | { readonly kind: "el"; readonly el: Element }> =
  [];
const isRow = (s: (typeof scrolls)[number] | undefined) =>
  s?.kind === "el" && s.el.classList.contains("tkt-close-row");
const rowScrolls = () => scrolls.filter(isRow).length;
/** Lets a hand-off finish: the navigation resolves, and the row lands a frame later. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

beforeEach(() => {
  heldCount = "2";
  deskValue = "$1,200.00";
  holdSubmit = undefined;
  scrolls = [];
  // Docked: `useBenchWidth` reads the bench query; every other query (reduced motion) answers no.
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query.includes("min-width"),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    writable: true,
    value(this: Element) {
      scrolls.push({ kind: "el", el: this });
    },
  });
  Object.defineProperty(window, "scrollTo", {
    configurable: true,
    writable: true,
    value: () => scrolls.push({ kind: "window" }),
  });
});

afterEach(() => {
  Reflect.deleteProperty(window, "matchMedia");
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
});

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
  return { router, client };
}

/** The handed-off close row, queried fresh: a re-keyed row is a new element. */
const closeRow = () => {
  const row = document.querySelector<HTMLElement>(".tkt-close-row[data-focus]");
  if (!row) throw new Error("no handed-off close row");
  return row;
};

/** The first hand-off, landed and settled: what a repeat is measured against. */
async function firstHandOff() {
  fireEvent.click(await screen.findByRole("button", { name: "Close your 2 NVDA $180 calls" }));
  await waitFor(() => expect(rowScrolls()).toBeGreaterThan(0));
  await settle();
  return rowScrolls();
}

describe("/trade — a repeat Close for the same held contract still lands (#8997)", () => {
  it("lands on the close row again when the badge is tapped a second time", async () => {
    const { router } = mountTrade("/trade?play=302&symbol=NVDA");
    const before = await firstHandOff();
    expect(router.state.location.search).toMatchObject({ section: "orders", manage: OCC });
    const href = router.state.location.href;

    fireEvent.click(screen.getByRole("button", { name: "Close your 2 NVDA $180 calls" }));
    await waitFor(() => expect(rowScrolls()).toBeGreaterThan(before));
    await settle();
    // the URL did not change, and the row's landing came after the router's jump to the top
    expect(router.state.location.href).toBe(href);
    expect(isRow(scrolls.at(-1))).toBe(true);
  });

  it("lands on the close row when the held call's bid is tapped after the badge's hand-off", async () => {
    mountTrade("/trade?play=302&symbol=NVDA");
    const before = await firstHandOff();

    fireEvent.click(screen.getByRole("button", { name: "Pick the 180 call bid" }));
    await waitFor(() => expect(rowScrolls()).toBeGreaterThan(before));
    await settle();
    expect(isRow(scrolls.at(-1))).toBe(true);
  });

  it("brings a row left on 'Sent and filled.' back to Close… when the last contract is asked for", async () => {
    mountTrade("/trade?play=302&symbol=NVDA");
    await firstHandOff();

    // close 1 of the 2 from the handed-off row
    fireEvent.change(within(closeRow()).getByLabelText("Contracts to close"), {
      target: { value: "1" },
    });
    fireEvent.click(within(closeRow()).getByRole("button", { name: "Close 1 of 2…" }));
    fireEvent.click(await within(closeRow()).findByRole("button", { name: /^Confirm/ }));
    expect(await within(closeRow()).findByText("Sent and filled.")).toBeInTheDocument();

    // the desk now holds 1: the chain's Close for it re-opens the row, ready to close again
    fireEvent.click(await screen.findByRole("button", { name: "Close your 1 NVDA $180 call" }));
    await waitFor(() =>
      expect(within(closeRow()).getByRole("button", { name: "Close…" })).toBeEnabled(),
    );
    expect(within(closeRow()).queryByText("Sent and filled.")).not.toBeInTheDocument();
  });

  it("keeps a row whose close is in flight, and shows that order's answer, on a repeat Close (#9027)", async () => {
    let answer: (result: unknown) => void = () => undefined;
    const promise = new Promise((resolve) => {
      answer = resolve;
    });
    holdSubmit = { promise, answer, calls: 0 };
    mountTrade("/trade?play=302&symbol=NVDA");
    const before = await firstHandOff();

    fireEvent.change(within(closeRow()).getByLabelText("Contracts to close"), {
      target: { value: "1" },
    });
    fireEvent.click(within(closeRow()).getByRole("button", { name: "Close 1 of 2…" }));
    fireEvent.click(await within(closeRow()).findByRole("button", { name: /^Confirm/ }));
    const inFlight = closeRow();
    expect(within(inFlight).getByText("closing…")).toBeInTheDocument();

    // a repeat Close while the order is out: the row still lands, but is the same row, still closing
    fireEvent.click(screen.getByRole("button", { name: "Close your 2 NVDA $180 calls" }));
    await waitFor(() => expect(rowScrolls()).toBeGreaterThan(before));
    await settle();
    expect(closeRow()).toBe(inFlight);
    expect(within(closeRow()).getByText("closing…")).toBeInTheDocument();
    expect(within(closeRow()).queryByRole("button", { name: /^Close/ })).not.toBeInTheDocument();

    // the first order's answer renders on that row, and no second order went out
    holdSubmit.answer({ ok: false, refusals: ["The broker refused the close."] });
    expect(
      await within(closeRow()).findByText("The broker refused the close."),
    ).toBeInTheDocument();
    expect(holdSubmit.calls).toBe(1);
  });

  /**
   * #9159: #9140 kept the row only while it was busy, so the first render after the answer re-keyed
   * it to the repeat tap and the answer vanished. Each case answers the order, then has the card's
   * queries refetch with data that really changed, and finds the same row still showing the answer.
   */
  async function repeatCloseInFlight() {
    let answer: (result: unknown) => void = () => undefined;
    const promise = new Promise((resolve) => {
      answer = resolve;
    });
    const hold = { promise, answer, calls: 0 };
    holdSubmit = hold;
    const mounted = mountTrade("/trade?play=302&symbol=NVDA");
    const before = await firstHandOff();
    fireEvent.change(within(closeRow()).getByLabelText("Contracts to close"), {
      target: { value: "1" },
    });
    fireEvent.click(within(closeRow()).getByRole("button", { name: "Close 1 of 2…" }));
    fireEvent.click(await within(closeRow()).findByRole("button", { name: /^Confirm/ }));
    const inFlight = closeRow();
    fireEvent.click(screen.getByRole("button", { name: "Close your 2 NVDA $180 calls" }));
    await waitFor(() => expect(rowScrolls()).toBeGreaterThan(before));
    await settle();
    return { ...mounted, hold, inFlight };
  }

  it("keeps 'Sent and filled.' on the row through the fill's own refresh after a repeat Close (#9159)", async () => {
    const { client, hold, inFlight } = await repeatCloseInFlight();
    expect(closeRow()).toBe(inFlight);

    // the order fills: the desk now holds 1, and the fill's refresh re-reads the card's queries
    heldCount = "1";
    hold.answer({ ok: true, status: "filled" });
    expect(await within(closeRow()).findByText("Sent and filled.")).toBeInTheDocument();
    await client.invalidateQueries({ queryKey: ["desk", "human-eric"] });
    await client.invalidateQueries({ queryKey: ["option-positions", "human-eric"] });
    await screen.findByRole("button", { name: "Close your 1 NVDA $180 call" });
    await settle();

    expect(closeRow()).toBe(inFlight);
    expect(within(closeRow()).getByText("Sent and filled.")).toBeInTheDocument();
    expect(hold.calls).toBe(1);

    // a NEW Close after the answer still brings the row back, ready to close again (#8997)
    fireEvent.click(screen.getByRole("button", { name: "Close your 1 NVDA $180 call" }));
    await waitFor(() =>
      expect(within(closeRow()).getByRole("button", { name: "Close…" })).toBeEnabled(),
    );
    expect(within(closeRow()).queryByText("Sent and filled.")).not.toBeInTheDocument();
  });

  it("keeps a refusal on the row through a later refetch after a repeat Close (#9159)", async () => {
    const { client, hold, inFlight } = await repeatCloseInFlight();
    expect(closeRow()).toBe(inFlight);

    hold.answer({ ok: false, refusals: ["The broker refused the close."] });
    expect(
      await within(closeRow()).findByText("The broker refused the close."),
    ).toBeInTheDocument();

    // the 30 s (or focus) refetch: the mark moved, so the card re-renders
    deskValue = "$1,250.00";
    await client.invalidateQueries({ queryKey: ["desk", "human-eric"] });
    await screen.findByText("$1,250.00");
    await settle();

    expect(closeRow()).toBe(inFlight);
    expect(within(closeRow()).getByText("The broker refused the close.")).toBeInTheDocument();
  });
});
