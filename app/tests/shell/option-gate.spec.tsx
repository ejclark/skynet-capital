import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import type { ChainAnswer, ChainData, PlayInfo } from "../../src/live/options";
import type { ChainPreset } from "../../src/shell/chain-section";
import { OptionGate } from "../../src/shell/option-gate";

/**
 * `OptionGate`'s progressive disclosure (#2017 Phase 0 task 4d) — the five chain-gated fields
 * (Expiration/Strike/Contracts/Order/Limit) are withheld until the chain query settles, and then
 * branch three ways on the server's machine-readable `reason` rather than always falling back to
 * manual entry: idle (no symbol yet) shows nothing, loading shows a single note, a genuine dead
 * end (`reason: "no-options"`) stops with just its note, and everything else — a real chain, or a
 * degraded/unrecognized answer — shows the fields (plus the note, when there is one).
 */

let chainResult: ChainAnswer = { chainNote: "unset", reason: "failed" };
let chainNeverResolves = false;
let deskPositions: readonly { symbol: string; isOption: boolean; quantity?: string }[] = [];

rstest.mock("../../src/live/options", () => ({
  fetchChain: () =>
    chainNeverResolves
      ? new Promise<ChainAnswer>(() => {
          // Deliberately never resolves — pins the "loading" state for the test to observe.
        })
      : Promise.resolve(chainResult),
  reviewOption: () => Promise.reject(new Error("not used in this spec")),
  submitOption: () => Promise.reject(new Error("not used in this spec")),
}));
// OptionGate also mounts QuoteHeader, which would otherwise fire a real fetch in jsdom.
rstest.mock("../../src/live/quote", () => ({
  fetchQuote: () => Promise.resolve({ quoteNote: "test fixture — no live quote" }),
}));
// ...and RecentOrdersStrip (#2017 Phase 1 slice 13) — fires once a chain-cell pick resolves an
// OCC symbol in the "chain cell picking" specs below — and the held-badge desk query (Eric,
// 2026-09-22), same reason.
rstest.mock("../../src/live/desk", () => ({
  fetchDeskActivity: () => Promise.resolve({ available: true, activity: [] }),
  fetchDesk: () =>
    Promise.resolve({
      generatedAt: "2026-09-21T00:00:00Z",
      desk: {
        id: "desk-1",
        name: "Desk",
        kind: "human",
        positions: deskPositions,
        considerations: [],
      },
    }),
}));

const unlockedCallPlay: PlayInfo = {
  code: "201",
  id: "201",
  name: "Buy Call",
  tldr: "",
  kind: "option",
  side: "buy",
  optionType: "call",
  gloss: "",
  locked: false,
  earned: true,
};

const fullChain: ChainData = {
  symbol: "NVDA",
  optionType: "call",
  expirations: ["2026-09-18"],
  expiration: "2026-09-18",
  spot: 180,
  rows: [
    {
      strike: 180,
      occSymbol: "NVDA260918C00180000",
      premium: 5,
      bid: 4.8,
      ask: 5.2,
      openInterest: 100,
    },
  ],
};

const LABELED_FIELDS = ["Strike", "Contracts (100 shares)", "Order"];

/** No `expect` in here — biome's `noMisplacedAssertion` wants assertions lexically inside an
 *  `it`, so this just reports the fact and the test itself asserts on the boolean.
 *
 *  `ExpirationField`'s tab-strip branch (rendered once a real chain loads) doesn't wire its
 *  buttons to the `<label htmlFor>` the way the plain date-input fallback does, so "Expiration"
 *  is checked either way: by label (manual/degraded entry) or by its `.exp-tabs` wrapper (a
 *  resolved chain) — a pre-existing gap in that component, out of scope for this slice. */
function fieldsPresent(): boolean {
  const labeled = LABELED_FIELDS.every((label) => screen.queryByLabelText(label) !== null);
  const expiration =
    screen.queryByLabelText("Expiration") !== null || document.querySelector(".exp-tabs") !== null;
  return labeled && expiration;
}

function renderGate(initialSymbol?: string): ReactElement {
  const client = new QueryClient();
  return (
    <QueryClientProvider client={client}>
      <OptionGate deskId="desk-1" play={unlockedCallPlay} initialSymbol={initialSymbol} />
    </QueryClientProvider>
  );
}

function renderGateWithStrike(initialSymbol: string, initialStrike: string): ReactElement {
  const client = new QueryClient();
  return (
    <QueryClientProvider client={client}>
      <OptionGate
        deskId="desk-1"
        play={unlockedCallPlay}
        initialSymbol={initialSymbol}
        initialStrike={initialStrike}
      />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  chainNeverResolves = false;
  chainResult = { chainNote: "unset", reason: "failed" };
  deskPositions = [];
});

describe("OptionGate — progressive disclosure", () => {
  it("idle: renders no fields and no note before a symbol is committed", () => {
    render(renderGate(""));

    expect(fieldsPresent()).toBe(false);
    expect(screen.queryByText(/Looking up options/)).not.toBeInTheDocument();
    expect(screen.queryByText(/No listed options/)).not.toBeInTheDocument();
  });

  it("loading: renders only the looking-up note while the chain query is pending", async () => {
    chainNeverResolves = true;
    render(renderGate("NVDA"));

    await waitFor(() =>
      expect(screen.getByText("Looking up options for NVDA…")).toBeInTheDocument(),
    );
    expect(fieldsPresent()).toBe(false);
  });

  it("stopped: a no-options reason renders only the dead-end note", async () => {
    chainResult = {
      chainNote: "No listed options found for ZZZZ. Check the symbol.",
      reason: "no-options",
    };
    render(renderGate("NVDA"));

    await waitFor(() =>
      expect(
        screen.getByText("No listed options found for ZZZZ. Check the symbol."),
      ).toBeInTheDocument(),
    );
    expect(fieldsPresent()).toBe(false);
  });

  it("resolved: a real chain renders the fields with no note", async () => {
    chainResult = fullChain;
    render(renderGate("NVDA"));

    await waitFor(() => expect(fieldsPresent()).toBe(true));
    expect(screen.queryByText(/Looking up options/)).not.toBeInTheDocument();
    expect(screen.queryByText(/No listed options/)).not.toBeInTheDocument();
  });

  it("withholds Review on a limit with no premium and says why (#3407 P0)", async () => {
    chainResult = fullChain;
    render(renderGateWithStrike("NVDA", "190")); // 190 is not on the chain — nothing to seed from
    await waitFor(() => expect(fieldsPresent()).toBe(true));
    expect(screen.getByRole("button", { name: "Review order" })).toBeDisabled();
    expect(screen.getByText(/needs a premium per share/)).toBeInTheDocument();
  });

  it("seeds the limit from the chain's mid for a strike that arrived before the chain, enabling Review", async () => {
    chainResult = fullChain;
    render(renderGateWithStrike("NVDA", "180")); // on the chain at premium 5
    await waitFor(() => expect(screen.getByLabelText("Limit /share")).toHaveValue(5));
    expect(screen.getByRole("button", { name: "Review order" })).toBeEnabled();
    expect(screen.queryByText(/needs a premium per share/)).not.toBeInTheDocument();
  });

  it("degraded (failed): renders both the note and the fields", async () => {
    chainResult = {
      chainNote: "Couldn't load the option chain right now — feed down. The ticket still works.",
      reason: "failed",
    };
    render(renderGate("NVDA"));

    await waitFor(() =>
      expect(
        screen.getByText(
          "Couldn't load the option chain right now — feed down. The ticket still works.",
        ),
      ).toBeInTheDocument(),
    );
    expect(fieldsPresent()).toBe(true);
  });

  it("degraded (unlinked): renders both the note and the fields", async () => {
    chainResult = {
      chainNote:
        "Live option chains load through your own connected account, and your session isn't linked to one yet.",
      reason: "unlinked",
    };
    render(renderGate("NVDA"));

    await waitFor(() => expect(screen.getByText(/isn't linked to one yet/)).toBeInTheDocument());
    expect(fieldsPresent()).toBe(true);
  });
});

/**
 * Chain cell picking (#2017 Phase 0 task 4e) — a call/put chain cell can fill strike AND, when
 * it's safe, switch the ticket's Side/Type. The current ticket is course 202 (Sell a covered
 * call: sell/call per `plays.ts`'s NAV table), so per the resolution rule
 * (`playForNav({ ...navForPlay(play.code), optionType: clickedSide })`):
 *   - clicking the CALL cell targets 202 itself (same rung, since the ticket is already on call).
 *   - clicking the PUT cell targets 201 (sell/put) — a different rung, whose lock state each case
 *     below controls.
 */
const chainPickPlay: PlayInfo = {
  code: "202",
  id: "202",
  name: "Sell a covered call",
  tldr: "",
  kind: "option",
  side: "sell",
  optionType: "call",
  gloss: "",
  locked: false,
  earned: true,
};

const playsWithUnlockedTarget: readonly PlayInfo[] = [
  chainPickPlay,
  { ...chainPickPlay, code: "201", id: "201", name: "Sell a cash-secured put", locked: false },
];

const playsWithLockedTarget: readonly PlayInfo[] = [
  chainPickPlay,
  { ...chainPickPlay, code: "201", id: "201", name: "Sell a cash-secured put", locked: true },
];

// Fail-safe coverage (review fix): the target code (201) is simply ABSENT from `plays` — not
// present with `locked: true`, just missing entirely. A lookup miss must resolve to locked, never
// to the old fail-open `undefined` (falsy).
const playsMissingTarget: readonly PlayInfo[] = [chainPickPlay];

function renderChainPickGate({
  plays,
  onPreset,
  onStrikeCommit,
}: {
  readonly plays?: readonly PlayInfo[];
  readonly onPreset?: (code: string) => void;
  readonly onStrikeCommit?: (strike: string) => void;
}): ReactElement {
  const client = new QueryClient();
  return (
    <QueryClientProvider client={client}>
      <OptionGate
        deskId="desk-1"
        play={chainPickPlay}
        initialSymbol="NVDA"
        plays={plays}
        onPreset={onPreset}
        onStrikeCommit={onStrikeCommit}
      />
    </QueryClientProvider>
  );
}

describe("OptionGate — chain cell picking", () => {
  beforeEach(() => {
    chainResult = fullChain;
  });

  it("same rung: fills strike locally and never calls onPreset", async () => {
    const presets: string[] = [];
    render(
      renderChainPickGate({
        plays: playsWithUnlockedTarget,
        onPreset: (code) => presets.push(code),
      }),
    );

    // Both bid and ask cells for a strike/side share the same aria-label — click the bid cell.
    // findAllByRole throws (rather than returning []) when nothing matches, so index 0 is safe.
    const callCells = await screen.findAllByRole("button", { name: /^Pick the 180 call/ });
    fireEvent.click(callCells[0] as HTMLElement);

    expect(presets).toEqual([]);
    await waitFor(() => expect(screen.getByLabelText("Strike")).toHaveValue(180));
  });

  it("a chain-cell pick flashes the Strike field (Eric, 2026-09-22)", async () => {
    render(renderChainPickGate({ plays: playsWithUnlockedTarget }));

    const callCells = await screen.findAllByRole("button", { name: /^Pick the 180 call/ });
    fireEvent.click(callCells[0] as HTMLElement);

    const strikeInput = screen.getByLabelText("Strike");
    await waitFor(() => expect(strikeInput).toHaveValue(180));
    expect(strikeInput.className).toContain("strike-flash");
  });

  it("a hand-typed strike never flashes the field it's typed into", async () => {
    render(renderChainPickGate({ plays: playsWithUnlockedTarget }));

    const strikeInput = await screen.findByLabelText("Strike");
    fireEvent.change(strikeInput, { target: { value: "182.5" } });

    expect(strikeInput).toHaveValue(182.5);
    expect(strikeInput.className).not.toContain("strike-flash");
  });

  it("different, unlocked rung: commits the strike then presets the target rung", async () => {
    const presets: string[] = [];
    const committedStrikes: string[] = [];
    render(
      renderChainPickGate({
        plays: playsWithUnlockedTarget,
        onPreset: (code) => presets.push(code),
        onStrikeCommit: (s) => committedStrikes.push(s),
      }),
    );

    const putCells = await screen.findAllByRole("button", { name: /^Pick the 180 put/ });
    fireEvent.click(putCells[0] as HTMLElement);

    expect(committedStrikes).toEqual(["180"]);
    expect(presets).toEqual(["201"]);
  });

  it("different, LOCKED rung: never widens the lock — fills strike only, no onPreset/onStrikeCommit", async () => {
    const presets: string[] = [];
    const committedStrikes: string[] = [];
    render(
      renderChainPickGate({
        plays: playsWithLockedTarget,
        onPreset: (code) => presets.push(code),
        onStrikeCommit: (s) => committedStrikes.push(s),
      }),
    );

    const putCells = await screen.findAllByRole("button", { name: /^Pick the 180 put/ });
    fireEvent.click(putCells[0] as HTMLElement);

    // Safety-critical: a chain click must never open a rung the member hasn't earned. Locked
    // means locked — regardless of what the strike or the clicked side would otherwise target.
    // The strike fills locally (proven below) but never reaches the URL for a refused switch.
    expect(presets).toEqual([]);
    expect(committedStrikes).toEqual([]);
    await waitFor(() => expect(screen.getByLabelText("Strike")).toHaveValue(180));
  });

  it("target ABSENT from plays: fails SAFE (treated as locked) — never onPreset, never onStrikeCommit", async () => {
    const presets: string[] = [];
    const committedStrikes: string[] = [];
    render(
      renderChainPickGate({
        plays: playsMissingTarget,
        onPreset: (code) => presets.push(code),
        onStrikeCommit: (s) => committedStrikes.push(s),
      }),
    );

    const putCells = await screen.findAllByRole("button", { name: /^Pick the 180 put/ });
    fireEvent.click(putCells[0] as HTMLElement);

    // A lookup miss must never read as "unlocked, go ahead" — the old fail-open bug (a missing
    // play's `?.locked` reads `undefined`, i.e. falsy) would have let this switch rungs.
    expect(presets).toEqual([]);
    expect(committedStrikes).toEqual([]);
    await waitFor(() => expect(screen.getByLabelText("Strike")).toHaveValue(180));
  });
});

/**
 * The cell names the side (#5166): a bid is a sale and an ask a purchase, so a price-cell pick
 * lands on sell/buy to open for that contract at the tapped price, not on the ticket's current
 * side at the mid. The ticket here is 202 (sell a covered call); the 180 call quotes 4.8 × 5.2 at
 * a 5 mid, so the three prices are distinguishable.
 */
describe("OptionGate — a bid sells, an ask buys (#5166)", () => {
  beforeEach(() => {
    chainResult = fullChain;
  });

  const playsWithLongCall: readonly PlayInfo[] = [
    ...playsWithUnlockedTarget,
    { ...chainPickPlay, code: "302", id: "302", name: "Buy a long call", side: "buy" },
  ];

  it("a bid on the rung it already names fills the limit at the bid, not the mid", async () => {
    render(renderChainPickGate({ plays: playsWithLongCall, onPreset: () => undefined }));
    fireEvent.click(await screen.findByRole("button", { name: "Pick the 180 call bid" }));
    await waitFor(() => expect(screen.getByLabelText("Limit /share")).toHaveValue(4.8));
  });

  it("an ask switches a sell ticket to buy to open, handing the ask up before the remount", async () => {
    const presets: string[] = [];
    const staged: unknown[] = [];
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <OptionGate
          deskId="desk-1"
          play={chainPickPlay}
          initialSymbol="NVDA"
          plays={playsWithLongCall}
          onPreset={(code) => presets.push(code)}
          onStage={(p) => staged.push(p)}
        />
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Pick the 180 call ask" }));
    expect(staged).toEqual([{ play: "302", strike: "180", limit: 5.2 }]);
    expect(presets).toEqual(["302"]);
  });

  function renderWithPreset(preset: ChainPreset, onHandled: () => void = () => undefined) {
    const client = new QueryClient();
    return (
      <QueryClientProvider client={client}>
        <OptionGate
          deskId="desk-1"
          play={chainPickPlay}
          initialSymbol="NVDA"
          initialStrike="180"
          plays={playsWithLongCall}
          onPreset={() => undefined}
          preset={preset}
          onPresetHandled={onHandled}
        />
      </QueryClientProvider>
    );
  }

  it("applies a hand-off on the rung and strike it names, over the mid seed, once", async () => {
    let handled = 0;
    render(renderWithPreset({ play: "202", strike: "180", limit: 4.8, key: 1 }, () => handled++));
    await waitFor(() => expect(screen.getByLabelText("Limit /share")).toHaveValue(4.8));
    expect(handled).toBe(1);
  });

  it("a hand-off for a '—' cell carries no price, so the mid seed stands", async () => {
    render(renderWithPreset({ play: "202", strike: "180", key: 1 }));
    await waitFor(() => expect(screen.getByLabelText("Limit /share")).toHaveValue(5));
  });

  it("ignores a hand-off for another rung or strike", async () => {
    let handled = 0;
    render(renderWithPreset({ play: "302", strike: "180", limit: 5.2, key: 1 }, () => handled++));
    await waitFor(() => expect(screen.getByLabelText("Limit /share")).toHaveValue(5));
    expect(handled).toBe(0);
  });

  it("shows a locked tap's note from the hand-off", async () => {
    render(renderWithPreset({ play: "202", strike: "180", note: "Why it stayed.", key: 1 }));
    expect(await screen.findByText("Why it stayed.")).toBeInTheDocument();
  });
});

/**
 * The chain accordion (Eric, 2026-09-22 — "is it possible to have that table be expandable in the
 * same form after stock symbol is selected... an intuitive path... to collapse the table"): open
 * with nothing picked, collapsed to a one-line summary the instant a strike is picked, reopenable
 * via "Change". Replaces the old `hideChain` docked-pane split (`option-gate.tsx`'s header comment).
 */
describe("OptionGate — the chain accordion (Eric, 2026-09-22)", () => {
  beforeEach(() => {
    chainResult = fullChain;
  });

  it("opens once the chain resolves, collapses to a summary the instant a strike is picked, reopens on Change", async () => {
    render(renderGate("NVDA"));

    // Open: the real chain table is on screen, nothing picked yet — bid and ask cells for the
    // strike share an aria-label, so this is an AllBy query (see "chain cell picking" above).
    const callCells = await screen.findAllByRole("button", { name: /^Pick the 180 call/ });
    expect(screen.queryByText("Change")).not.toBeInTheDocument();

    fireEvent.click(callCells[0] as HTMLElement);

    // Collapsed: the table is gone, replaced by a one-line summary naming the pick.
    await waitFor(() =>
      expect(screen.queryAllByRole("button", { name: /^Pick the 180 call/ })).toHaveLength(0),
    );
    const summary = document.querySelector(".tkt-chain-summary");
    expect(summary?.textContent).toContain("180");
    expect(screen.getByRole("button", { name: "Change" })).toBeInTheDocument();

    // Reopened: the table is back.
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(
      (await screen.findAllByRole("button", { name: /^Pick the 180 call/ })).length,
    ).toBeGreaterThan(0);
  });

  it("starts collapsed when a strike arrives already committed (a rung switch, or a shared link)", async () => {
    render(renderGateWithStrike("NVDA", "180")); // 180 is a real row on fullChain — seedable

    await waitFor(() => expect(document.querySelector(".tkt-chain-summary")).toBeInTheDocument());
    expect(screen.queryAllByRole("button", { name: /^Pick the 180 call/ })).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Change" })).toBeInTheDocument();
  });

  it("reopens on a fresh symbol commit even while collapsed", async () => {
    render(renderGateWithStrike("NVDA", "180"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Change" })).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText("Symbol"), { target: { value: "AMD" } });
    fireEvent.blur(screen.getByLabelText("Symbol"));

    expect(
      (await screen.findAllByRole("button", { name: /^Pick the 180 call/ })).length,
    ).toBeGreaterThan(0);
  });
});

/**
 * The Symbol field's late blur commit (#7955). Since #7672 the field defers its blur commit until
 * the tap that blurred it has clicked, so a chain tap made while Symbol still has focus runs the
 * pick FIRST and the symbol commit after it. That commit names the symbol already on the ticket,
 * and it used to reopen the chain and clear the locked-rung note the pick had just set. Driven with
 * a real pointer (user-event), since `fireEvent.click` never blurs anything.
 */
describe("OptionGate — a chain tap while Symbol still has focus (#7955)", () => {
  beforeEach(() => {
    chainResult = fullChain;
  });

  /** Past the field's 600ms backstop, so any deferred blur commit has certainly run. */
  const pastTheBackstop = () => new Promise((resolve) => setTimeout(resolve, 750));

  it("typed + Enter, then a strike tap: the strike fills and the chain stays collapsed", async () => {
    const user = userEvent.setup();
    render(renderGate(""));

    const symbol = screen.getByLabelText("Symbol");
    await user.type(symbol, "NVDA{Enter}");
    expect(symbol).toHaveFocus();

    await user.click(await screen.findByRole("button", { name: "Pick the 180 call bid" }));
    await pastTheBackstop();

    expect(screen.getByLabelText("Strike")).toHaveValue(180);
    expect(screen.queryAllByRole("button", { name: /^Pick the 180/ })).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Change" })).toBeInTheDocument();
  });

  it("a locked-rung tap keeps the note that explains it", async () => {
    const user = userEvent.setup();
    render(renderChainPickGate({ plays: playsWithLockedTarget, onPreset: () => undefined }));

    const symbol = screen.getByLabelText("Symbol");
    await user.clear(symbol);
    await user.type(symbol, "NVDA{Enter}");
    expect(symbol).toHaveFocus();

    await user.click(await screen.findByRole("button", { name: "Pick the 180 put bid" }));
    await pastTheBackstop();

    expect(screen.getByLabelText("Strike")).toHaveValue(180);
    expect(
      screen.getByText(
        "Strike filled — “Sell a cash-secured put” isn't unlocked yet, so the side didn't change.",
      ),
    ).toBeInTheDocument();
  });

  it("a different symbol left in the field still recommits and reopens the chain", async () => {
    const user = userEvent.setup();
    render(renderGateWithStrike("NVDA", "180"));
    await screen.findByRole("button", { name: "Change" });

    const symbol = screen.getByLabelText("Symbol");
    await user.clear(symbol);
    await user.type(symbol, "AMD");
    await user.click(screen.getByLabelText("Contracts (100 shares)"));
    await pastTheBackstop();

    expect(
      (await screen.findAllByRole("button", { name: /^Pick the 180 call/ })).length,
    ).toBeGreaterThan(0);
  });
});

/**
 * The locked-pick note (review fix) — the house rule ("Locked = visible, disabled, explained…
 * never hidden, never silently dead", `ticket-nav.tsx`) applies to a chain-cell click too: a
 * locked-target pick used to be a silent no-op beyond filling strike. It now surfaces a `.tkt-note`
 * explaining why the ticket didn't switch, and the note clears on the next unrelated edit.
 */
describe("OptionGate — locked-pick note", () => {
  beforeEach(() => {
    chainResult = fullChain;
  });

  it("clicking a locked-target cell surfaces an explanatory note", async () => {
    // onPreset MUST be wired for onChainCellPick to reach the locked-rung branch at all — with it
    // absent, the handler degrades to same-rung behavior for every click (no lock lookup happens).
    render(renderChainPickGate({ plays: playsWithLockedTarget, onPreset: () => undefined }));

    const putCells = await screen.findAllByRole("button", { name: /^Pick the 180 put/ });
    fireEvent.click(putCells[0] as HTMLElement);

    await waitFor(() =>
      expect(
        screen.getByText(
          "Strike filled — “Sell a cash-secured put” isn't unlocked yet, so the side didn't change.",
        ),
      ).toBeInTheDocument(),
    );
  });

  it("clears the note on a subsequent unrelated edit", async () => {
    render(renderChainPickGate({ plays: playsWithLockedTarget, onPreset: () => undefined }));

    const putCells = await screen.findAllByRole("button", { name: /^Pick the 180 put/ });
    fireEvent.click(putCells[0] as HTMLElement);
    await waitFor(() =>
      expect(
        screen.getByText(
          "Strike filled — “Sell a cash-secured put” isn't unlocked yet, so the side didn't change.",
        ),
      ).toBeInTheDocument(),
    );

    fireEvent.change(screen.getByLabelText("Contracts (100 shares)"), { target: { value: "2" } });

    await waitFor(() =>
      expect(
        screen.queryByText(
          "Strike filled — “Sell a cash-secured put” isn't unlocked yet, so the side didn't change.",
        ),
      ).not.toBeInTheDocument(),
    );
  });
});

describe("OptionGate — held position badge (Eric, 2026-09-22)", () => {
  it("marks a strike the desk already holds a matching contract on", async () => {
    chainResult = fullChain;
    deskPositions = [{ symbol: "NVDA260918C00180000", isOption: true }];
    render(renderGate("NVDA"));

    await waitFor(() => expect(fieldsPresent()).toBe(true));
    await waitFor(() =>
      expect(
        document.querySelector(".straddle-held-badge:not(.straddle-held-empty)"),
      ).not.toBeNull(),
    );
    expect(
      document.querySelector(".straddle-held-badge:not(.straddle-held-empty)")?.textContent,
    ).toBe("C");
  });

  it("never marks a strike when nothing held matches this underlying/expiration", async () => {
    chainResult = fullChain;
    deskPositions = [{ symbol: "MSFT260918C00180000", isOption: true }]; // different underlying
    render(renderGate("NVDA"));

    await waitFor(() => expect(fieldsPresent()).toBe(true));
    expect(document.querySelector(".straddle-held-badge:not(.straddle-held-empty)")).toBeNull();
  });

  it("ignores a held stock position — badges are option-only", async () => {
    chainResult = fullChain;
    deskPositions = [{ symbol: "NVDA", isOption: false }];
    render(renderGate("NVDA"));

    await waitFor(() => expect(fieldsPresent()).toBe(true));
    expect(document.querySelector(".straddle-held-badge:not(.straddle-held-empty)")).toBeNull();
  });
});

/**
 * Closing from the chain (#7669): the held badge is a Close button once the route wires
 * `onCloseHeld`, and a price tap that would trade against a holding (a held long's bid, a held
 * short's ask) hands off to the close instead of presetting a second opening. Never a one-tap close:
 * the hand-off only opens the close row, whose own review stands.
 */
describe("OptionGate — closing a held contract from the chain (#7669)", () => {
  function renderClosable(onCloseHeld: (occ: string) => void, onPreset?: (code: string) => void) {
    const client = new QueryClient();
    return (
      <QueryClientProvider client={client}>
        <OptionGate
          deskId="desk-1"
          play={unlockedCallPlay}
          initialSymbol="NVDA"
          plays={[unlockedCallPlay]}
          onPreset={onPreset ?? (() => undefined)}
          onCloseHeld={(c) => onCloseHeld(c.occ)}
        />
      </QueryClientProvider>
    );
  }

  it("turns the held badge into a Close button naming the count", async () => {
    chainResult = fullChain;
    deskPositions = [{ symbol: "NVDA260918C00180000", isOption: true, quantity: "2" }];
    const closed: string[] = [];
    render(renderClosable((occ) => closed.push(occ)));

    const close = await screen.findByRole("button", { name: "Close your 2 NVDA $180 calls" });
    expect(close).toHaveTextContent("Close C");
    fireEvent.click(close);
    expect(closed).toEqual(["NVDA260918C00180000"]);
    // the row's own strike pick did not fire underneath it
    expect(screen.getByLabelText("Strike")).not.toHaveValue(180);
  });

  it("never routes a held long call's bid into a sell-to-open ticket", async () => {
    chainResult = fullChain;
    deskPositions = [{ symbol: "NVDA260918C00180000", isOption: true, quantity: "2" }];
    const closed: string[] = [];
    const presets: string[] = [];
    render(
      renderClosable(
        (occ) => closed.push(occ),
        (code) => presets.push(code),
      ),
    );

    fireEvent.click(await screen.findByRole("button", { name: "Pick the 180 call bid" }));
    expect(closed).toEqual(["NVDA260918C00180000"]);
    expect(presets).toEqual([]);
  });

  it("leaves the ask on a held long alone: buying more is an opening, as before", async () => {
    chainResult = fullChain;
    deskPositions = [{ symbol: "NVDA260918C00180000", isOption: true, quantity: "2" }];
    const closed: string[] = [];
    render(renderClosable((occ) => closed.push(occ)));

    fireEvent.click(await screen.findByRole("button", { name: "Pick the 180 call ask" }));
    expect(closed).toEqual([]);
    await waitFor(() => expect(screen.getByLabelText("Strike")).toHaveValue(180));
  });
});

/**
 * `chartSlot` (Eric, 2026-09-22: "the options table needs access to all available screen width…
 * the bottom part of the trade form… requires little room — appropriate place to have two columns
 * with the right column being the candlestick chart"): passed only by the docked bench
 * (`trade.tsx`'s `ticketOwnsChart`) — this component just has to place it correctly.
 */
describe("OptionGate — chartSlot (Eric, 2026-09-22)", () => {
  function renderGateWithChart(chartSlot: ReactElement): ReactElement {
    const client = new QueryClient();
    return (
      <QueryClientProvider client={client}>
        <OptionGate
          deskId="desk-1"
          play={unlockedCallPlay}
          initialSymbol="NVDA"
          chartSlot={chartSlot}
        />
      </QueryClientProvider>
    );
  }

  it("renders chartSlot beside the order-detail block, not beside the symbol/chain", async () => {
    chainResult = fullChain;
    render(renderGateWithChart(<div data-testid="fixture-chart">chart fixture</div>));

    await waitFor(() => expect(fieldsPresent()).toBe(true));
    const chart = screen.getByTestId("fixture-chart");
    const split = chart.closest(".tkt-review-split");
    expect(split).not.toBeNull();
    // The Strike field (order-detail) shares the split with the chart; the Symbol field
    // (top-of-ticket) does not — proving the split starts at Strike, not at the very top.
    expect(split?.contains(screen.getByLabelText("Strike"))).toBe(true);
    expect(split?.contains(screen.getByLabelText("Symbol"))).toBe(false);
  });

  it("renders the order-detail block plainly, with no split wrapper, when chartSlot is absent", async () => {
    chainResult = fullChain;
    render(renderGate("NVDA"));

    await waitFor(() => expect(fieldsPresent()).toBe(true));
    expect(document.querySelector(".tkt-review-split")).toBeNull();
  });

  it("survives chartSlot toggling on (a window resized across the bench width) without losing field state", async () => {
    // Regression: an earlier version picked between a bare Fragment and a nested <div><div> for
    // the order-detail block depending on chartSlot's presence — a real tree-shape change React
    // remounts across, silently dropping everything inside (caught via the trade.mjs shoot script
    // crashing on a resize, not a review pass). One `QueryClient`, one `rerender` on the SAME
    // component instance — exactly the DOM-level effect of `trade.tsx`'s `docked` flipping.
    chainResult = fullChain;
    const client = new QueryClient();
    const withChart = (chartSlot: ReactElement | undefined) => (
      <QueryClientProvider client={client}>
        <OptionGate
          deskId="desk-1"
          play={unlockedCallPlay}
          initialSymbol="NVDA"
          chartSlot={chartSlot}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(withChart(undefined));
    await waitFor(() => expect(fieldsPresent()).toBe(true));

    fireEvent.change(screen.getByLabelText("Contracts (100 shares)"), { target: { value: "7" } });
    expect(screen.getByLabelText("Contracts (100 shares)")).toHaveValue(7);

    rerender(withChart(<div data-testid="fixture-chart">chart fixture</div>));
    await waitFor(() => expect(screen.getByTestId("fixture-chart")).toBeInTheDocument());
    expect(screen.getByLabelText("Contracts (100 shares)")).toHaveValue(7);
  });

  it("hands its contract count across a Put/Call or Side flip, which remounts it on the new rung", async () => {
    chainResult = fullChain;
    const client = new QueryClient();
    let carried: string | undefined;
    const ticket = (play: PlayInfo) => (
      <QueryClientProvider client={client}>
        <OptionGate
          key={play.code}
          deskId="desk-1"
          play={play}
          initialSymbol="NVDA"
          carriedContracts={carried}
          onContractsCarry={(contracts) => {
            carried = contracts;
          }}
        />
      </QueryClientProvider>
    );
    const { rerender } = render(ticket(unlockedCallPlay));
    await waitFor(() => expect(fieldsPresent()).toBe(true));
    fireEvent.change(screen.getByLabelText("Contracts (100 shares)"), { target: { value: "7" } });

    rerender(ticket({ ...unlockedCallPlay, code: "301", id: "301", optionType: "put" }));
    await waitFor(() => expect(fieldsPresent()).toBe(true));
    expect(screen.getByLabelText("Contracts (100 shares)")).toHaveValue(7);
  });
});

/**
 * ONE CARD + the spread CTA (Eric, 2026-09-22: "instrument, side and type toggle controls should
 * be part of a singular trading form on the same card"; "if a user wants to perform multi-leg/
 * chained trades... they perform that at the end of filling out the form for the first leg").
 * `header` (Account/Rung/Instrument-Side-Type, composed by `trade.tsx`'s `DeskTicket`) renders
 * inside this same panel now, and the removed Spread instrument toggle's replacement — a CTA
 * gated on the existing 401 rung, no new milestone — appears once the single leg is drafted.
 */
describe("OptionGate — header + the spread CTA (Eric, 2026-09-22)", () => {
  const spreadRung = (locked: boolean): PlayInfo => ({
    code: "401",
    id: "401",
    name: "Multi-leg builder",
    tldr: "",
    kind: "multi-leg",
    gloss: "",
    locked,
    earned: !locked,
    ...(locked ? { opensAfter: { code: "201", name: "Sell a cash-secured put" } } : {}),
  });

  function renderGateFor({
    plays,
    onPreset,
    header,
    initialStrike,
  }: {
    readonly plays?: readonly PlayInfo[];
    readonly onPreset?: (code: string) => void;
    readonly header?: ReactElement;
    readonly initialStrike?: string;
  }): ReactElement {
    const client = new QueryClient();
    return (
      <QueryClientProvider client={client}>
        <OptionGate
          deskId="desk-1"
          play={unlockedCallPlay}
          initialSymbol="NVDA"
          initialStrike={initialStrike}
          plays={plays}
          onPreset={onPreset}
          header={header}
        />
      </QueryClientProvider>
    );
  }

  it("renders header as the panel's first child, above the play name", async () => {
    chainResult = fullChain;
    render(renderGateFor({ header: <div data-testid="fixture-header">Header</div> }));

    await waitFor(() => expect(fieldsPresent()).toBe(true));
    const header = screen.getByTestId("fixture-header");
    const panel = header.closest(".gate-panel");
    expect(panel?.firstElementChild).toBe(header);
    expect(panel?.querySelector("h2")?.textContent).toBe(unlockedCallPlay.name);
  });

  it("shows a 'build a spread' CTA once the form is drafted, and it presets 401", async () => {
    chainResult = fullChain;
    const presets: string[] = [];
    render(
      renderGateFor({
        plays: [unlockedCallPlay, spreadRung(false)],
        onPreset: (c) => presets.push(c),
        initialStrike: "180",
      }),
    );

    await waitFor(() => expect(screen.getByLabelText("Limit /share")).toHaveValue(5));
    fireEvent.click(screen.getByRole("button", { name: "Build a spread from here →" }));
    expect(presets).toEqual(["401"]);
  });

  it("explains, rather than offering, the CTA while 401 is locked", async () => {
    chainResult = fullChain;
    render(renderGateFor({ plays: [unlockedCallPlay, spreadRung(true)], initialStrike: "180" }));

    await waitFor(() => expect(screen.getByLabelText("Limit /share")).toHaveValue(5));
    expect(
      screen.queryByRole("button", { name: "Build a spread from here →" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/opens at Course 401/)).toBeInTheDocument();
    expect(screen.getByText(/201 \(Sell a cash-secured put\)/)).toBeInTheDocument();
  });

  it("hides the CTA before the single-leg form is drafted", async () => {
    chainResult = fullChain;
    render(renderGateFor({ plays: [unlockedCallPlay, spreadRung(false)] }));

    await waitFor(() => expect(fieldsPresent()).toBe(true));
    expect(screen.queryByText(/Trading more than one leg/)).not.toBeInTheDocument();
  });
});
