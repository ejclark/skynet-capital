import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { OwnedAccount } from "../../src/live/settings";
import { BotSwitch } from "../../src/shell/bot-switch";

// Fakes the one real boundary this component has (the network call) — a working shortcut
// implementation the test controls, never a spy asserting on how it was called (docs/
// ENGINEERING.md's stub/fake/mock vocabulary, added 2026-08-30). Each test sets `nextResponse`
// and asserts on the resulting DOM, never on the call itself.
let nextResponse: { ok: true; suspended: boolean } | { ok: false; error: string };
rstest.mock("../../src/live/settings", () => ({
  botControlRequest: () => Promise.resolve(nextResponse),
}));

const account = (overrides: Partial<OwnedAccount> = {}): OwnedAccount =>
  ({ id: "acct-1", suspended: false, ...overrides }) as OwnedAccount;

describe("BotSwitch", () => {
  it("renders nothing when the account's suspended state is unknown", () => {
    const { container } = render(
      <BotSwitch
        account={account({ suspended: undefined })}
        fleetSuspended={false}
        onChanged={() => undefined}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("shows active with a suspend button when the bot is running and the fleet is not held", () => {
    render(
      <BotSwitch
        account={account({ suspended: false })}
        fleetSuspended={false}
        onChanged={() => undefined}
      />,
    );

    expect(screen.getByText("active")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Suspend trading" })).toBeInTheDocument();
  });

  it("names the fleet-wide hold honestly when this bot's own switch is still on", () => {
    render(
      <BotSwitch
        account={account({ suspended: false })}
        fleetSuspended={true}
        onChanged={() => undefined}
      />,
    );

    expect(screen.getByText("suspended")).toBeInTheDocument();
    expect(screen.getByText(/Held by the fleet-wide suspend/)).toBeInTheDocument();
  });

  it("does not claim a fleet-wide hold when the bot's own switch is what stopped it", () => {
    render(
      <BotSwitch
        account={account({ suspended: true })}
        fleetSuspended={false}
        onChanged={() => undefined}
      />,
    );

    expect(screen.queryByText(/Held by the fleet-wide suspend/)).not.toBeInTheDocument();
  });

  // #9198: the menu row read `watching` and `standingUnreported` (#9018, #9084) while this card,
  // the other reader of the same /api/settings row, still said "active". The house mode `observe`
  // is the committed default (fly.bots.toml), so the first case is what most members saw.
  describe("never says active while a hold the settings row carries stops the bot", () => {
    const line = (): string => document.querySelector(".bot-switch-line")?.textContent ?? "";
    const cases: readonly [string, Partial<OwnedAccount>, RegExp][] = [
      [
        "the house mode",
        { watching: "the house mode places no orders" },
        /watching.*The house mode places no orders/,
      ],
      [
        "the readiness gate",
        { watching: "not cleared by its readiness gate" },
        /watching.*Not cleared by its readiness gate/,
      ],
      [
        "the owner's watch only",
        { settings: { watchOnly: true, holdOpens: false } as OwnedAccount["settings"] },
        /watching.*Its owner set it to watch only/,
      ],
      ["a standing not reported yet", { standingUnreported: true }, /not reported/],
    ];
    for (const [name, overrides, words] of cases) {
      it(`under ${name}`, () => {
        render(
          <BotSwitch
            account={account({ suspended: false, ...overrides })}
            fleetSuspended={false}
            onChanged={() => undefined}
          />,
        );

        expect(line()).not.toContain("currently active");
        expect(line()).toMatch(words);
        expect(screen.getByRole("button", { name: "Suspend trading" })).toBeInTheDocument();
      });
    }

    it("lets a suspend outrank a watch, as the menu row does", () => {
      render(
        <BotSwitch
          account={account({ suspended: true, watching: "the house mode places no orders" })}
          fleetSuspended={false}
          onChanged={() => undefined}
        />,
      );

      expect(screen.getByText("suspended")).toBeInTheDocument();
      expect(line()).not.toContain("watching");
    });
  });

  it("calls onChanged after a successful flip", async () => {
    nextResponse = { ok: true, suspended: true };
    let changed = false;
    render(
      <BotSwitch
        account={account({ suspended: false })}
        fleetSuspended={false}
        onChanged={() => {
          changed = true;
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Suspend trading" }));

    await waitFor(() => expect(changed).toBe(true));
  });

  it("shows the server's error and never calls onChanged when the flip fails", async () => {
    nextResponse = { ok: false, error: "fleet lock held" };
    let changed = false;
    render(
      <BotSwitch
        account={account({ suspended: false })}
        fleetSuspended={false}
        onChanged={() => {
          changed = true;
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Suspend trading" }));

    await waitFor(() => expect(screen.getByText("fleet lock held")).toBeInTheDocument());
    expect(changed).toBe(false);
  });
});
