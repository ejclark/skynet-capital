import type { BotSettings, OwnedAccount } from "../../src/live/settings";
import { botStanding } from "../../src/shell/bot-standing";

// The one rule both the menu row and the Settings switch read (#9210). These pin its order: a
// hold that places nothing outranks one that still sells, and "not reported" outranks every claim
// that the bot places an order, exits included (#9201).
const bot = (extra: Partial<OwnedAccount>, settings: Partial<BotSettings> = {}): OwnedAccount => ({
  id: "bot-day",
  name: "Day Trader",
  kind: "bot",
  hostConfigured: true,
  profile: null,
  suspended: false,
  settings: {
    watchOnly: false,
    holdOpens: false,
    maxBetaPicks: 0,
    changes: [],
    ...settings,
  } as BotSettings,
  ...extra,
});

describe("botStanding", () => {
  it("reads trading only when nothing holds it and its standing is reported", () => {
    expect(botStanding(bot({}), false)).toEqual({ kind: "trading" });
  });

  describe("not reported outranks the holds that still sell (#9201)", () => {
    it("over the owner's stop opening", () => {
      expect(botStanding(bot({ standingUnreported: true }, { holdOpens: true }), false).kind).toBe(
        "unreported",
      );
    });

    it("over a tripped breaker", () => {
      const row = bot({ standingUnreported: true, breaker: "the daily-loss breaker" });
      expect(botStanding(row, false).kind).toBe("unreported");
    });

    it("over both at once", () => {
      const row = bot(
        { standingUnreported: true, breaker: "the errors breaker" },
        { holdOpens: true },
      );
      expect(botStanding(row, false)).toEqual({
        kind: "unreported",
        why: "Standing not reported yet",
      });
    });
  });

  describe("the holds that place nothing still outrank not reported", () => {
    it("its own suspend", () => {
      expect(botStanding(bot({ suspended: true, standingUnreported: true }), false)).toEqual({
        kind: "suspended",
      });
    });

    it("the fleet-wide suspend", () => {
      expect(botStanding(bot({ standingUnreported: true }), true).kind).toBe("suspended");
    });

    it("the owner's watch only", () => {
      expect(botStanding(bot({ standingUnreported: true }, { watchOnly: true }), false)).toEqual({
        kind: "watching",
        why: "Its owner set it to watch only",
      });
    });
  });

  it("once reported, a breaker or stop opening reads exits", () => {
    expect(botStanding(bot({ breaker: "the daily-loss breaker" }), false)).toEqual({
      kind: "exits",
      why: "Held by the daily-loss breaker",
    });
    expect(botStanding(bot({}, { holdOpens: true }), false)).toEqual({
      kind: "exits",
      why: "Its owner stopped new positions",
    });
  });
});
