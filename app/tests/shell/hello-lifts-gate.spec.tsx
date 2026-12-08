import { fireEvent, screen } from "@testing-library/react";
import { timing, useMoneypenny } from "../../src/live/moneypenny";
import { writePick } from "../../src/live/practice";
import { PlacePracticePick } from "../../src/shell/newcomer-path";
import { flush, json, mount, onboarding, showHistory } from "./moneypenny-dock-harness";

/**
 * #9168: a newcomer's hello to Moneypenny lifts the ladder gate on the server, and the screen that
 * read the gate says so at once. The practice pick (#9001) sits beside the dock under one
 * QueryClient, the way the app mounts them; no focus or visibility event is fired, so only the
 * dock's own refresh can move the card from "Say hello" to the order.
 */

const GATE_NOTE =
  "The ladder opens the moment you say hello to Moneypenny — trading starts with a conversation.";

/** A server whose gate holds until an ack lands; `ackStatus` decides whether one does. */
function server(ackStatus: number): { readonly acks: () => number; readonly reads: () => number } {
  let lifted = false;
  let acks = 0;
  let reads = 0;
  globalThis.fetch = ((url: string) => {
    if (url === "/api/onboarding") return Promise.resolve(json(onboarding(true)));
    if (url === "/api/trade/plays") {
      reads += 1;
      return Promise.resolve(
        json(lifted ? { plays: [] } : { plays: [], gate: { reason: "feedback", note: GATE_NOTE } }),
      );
    }
    if (url === "/api/companion/ack") {
      acks += 1;
      if (ackStatus === 200) lifted = true;
      return Promise.resolve(json({}, ackStatus));
    }
    return Promise.resolve(json({}, 404));
  }) as typeof globalThis.fetch;
  return { acks: () => acks, reads: () => reads };
}

async function sayHi(): Promise<void> {
  const box = screen.getByLabelText("Message Moneypenny");
  fireEvent.change(box, { target: { value: "hi" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await flush();
}

describe("a hello that lifts the ladder gate (#9168)", () => {
  let realFetch: typeof globalThis.fetch;
  beforeEach(() => {
    realFetch = globalThis.fetch;
    timing.typingMs = 0;
    timing.opsMs = 0;
    localStorage.clear();
    useMoneypenny.getState().reset();
    writePick({
      symbol: "AMZN",
      shares: 22,
      price: 220.5,
      priceDate: "2026-11-06",
      source: "Offline fixture bars, not market data",
    });
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("turns the practice pick's primary action into the order once the ack lands", async () => {
    server(200);
    mount(<PlacePracticePick />);
    await showHistory();
    expect(await screen.findByRole("button", { name: /Say hello to Moneypenny/ })).toHaveClass(
      "btn-primary",
    );

    await sayHi();

    const place = await screen.findByRole("link", { name: /^Place this on your paper account/ });
    expect(place).toHaveClass("btn-primary");
    expect(screen.queryByText(GATE_NOTE)).not.toBeInTheDocument();
  });

  it("keeps the gate's text, and reads nothing again, when the ack fails", async () => {
    const srv = server(500);
    mount(<PlacePracticePick />);
    await showHistory();
    await screen.findByRole("button", { name: /Say hello to Moneypenny/ });
    const before = srv.reads();

    await sayHi();

    expect(srv.acks()).toBe(1);
    expect(srv.reads()).toBe(before);
    expect(screen.getByRole("button", { name: /Say hello to Moneypenny/ })).toBeInTheDocument();
    expect(screen.getByText(GATE_NOTE)).toBeInTheDocument();
  });
});
