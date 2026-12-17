import { type LadderView, ladderRefusalFor } from "../../src/domain/ladder-gate.js";
import {
  deriveEarned,
  earnedCodes,
  type LadderFill,
  type LadderTag,
  unlockedCodes,
} from "../../src/domain/progression.js";
import type { TradeTypeCode } from "../../src/domain/trade-types.js";

/**
 * THE ONE LADDER GATE — every order path (the share, option and multi-leg routes, and the
 * execution seams behind them) asks this one function, keyed on the member's unlocked classes.
 * The views below are built from fills through the real derivation, so a test reads the same way
 * the ladder does: "this member has filled X; may they place Y?"
 */

const NOW = new Date("2026-11-20T15:00:00.000Z"); // a Friday, mid-session in New York
const TODAY = "2026-11-20";
const NEXT_MONTH = "2026-12-18";

const fill = (orderId: string, symbol: string, side: "buy" | "sell", filledQuantity = 1) =>
  ({ orderId, symbol, side, filledQuantity, at: "2026-11-02T15:00:00.000Z" }) as LadderFill;
const opened = (orderId: string, code: TradeTypeCode): LadderTag => ({
  orderId,
  code,
  intent: "open",
});

/** Wheels on, the onboarding gate already cleared, rungs open as the given fills earn them. */
function wheelsOn(fills: readonly LadderFill[], tags: readonly LadderTag[] = []): LadderView {
  return { wheels: true, unlocked: unlockedCodes(earnedCodes(deriveEarned(fills, tags))) };
}

const SOLD_CC = [
  fill("b1", "NVDA", "buy"),
  fill("s1", "NVDA", "sell"),
  fill("csp", "NVDA251219P00150000", "sell"),
  fill("cc", "NVDA251219C00200000", "sell"),
];
const SOLD_CC_TAGS = [opened("csp", "201"), opened("cc", "202")];

describe("the ladder gate — one check, keyed on the member's unlocked classes", () => {
  it("refuses buying an option before any 102 fill", () => {
    const view = wheelsOn([fill("b1", "NVDA", "buy")]);
    for (const code of ["301", "302"] as const) {
      const refusal = ladderRefusalFor(
        { kind: "option-open", code, expiration: NEXT_MONTH },
        view,
        NOW,
      );
      expect(refusal).toContain(`course ${code} hasn't been unlocked yet`);
      expect(refusal).toContain("Nothing was sent.");
    }
  });

  it("refuses buying an option until a covered call has filled, then opens it", () => {
    const beforeCc = wheelsOn(SOLD_CC.slice(0, 3), SOLD_CC_TAGS.slice(0, 1));
    expect(
      ladderRefusalFor({ kind: "option-open", code: "301", expiration: NEXT_MONTH }, beforeCc, NOW),
    ).toContain("opens after your first filled 202");
    const afterCc = wheelsOn(SOLD_CC, SOLD_CC_TAGS);
    expect(
      ladderRefusalFor({ kind: "option-open", code: "301", expiration: NEXT_MONTH }, afterCc, NOW),
    ).toBeUndefined();
  });

  it("does not let an unfilled order unlock the next rung", () => {
    // Submitted, tagged, never filled: a working order or a rejection, the ledger can't tell — and
    // must not care. Only a filled quantity proves a rung.
    const view = wheelsOn(
      [fill("b1", "NVDA", "buy", 0), fill("csp", "NVDA251219P00150000", "sell", 0)],
      [opened("b1", "101"), opened("csp", "201")],
    );
    expect(ladderRefusalFor({ kind: "shares", action: "sell" }, view, NOW)).toContain(
      "opens after your first filled 101",
    );
    expect(
      ladderRefusalFor({ kind: "option-open", code: "202", expiration: NEXT_MONTH }, view, NOW),
    ).toContain("course 202 hasn't been unlocked yet");
  });

  it("refuses every buy while the onboarding gate holds, naming Moneypenny as the remedy", () => {
    const gated: LadderView = { wheels: true, unlocked: new Set(), ladderGate: "first-message" };
    expect(ladderRefusalFor({ kind: "shares", action: "buy" }, gated, NOW)).toContain(
      "say hello to Moneypenny",
    );
    expect(
      ladderRefusalFor({ kind: "option-open", code: "201", expiration: NEXT_MONTH }, gated, NOW),
    ).toContain("say hello to Moneypenny");
  });

  it("never lets the onboarding gate stop a share sale once 101 has filled — a sale is an exit", () => {
    // While the gate holds, `unlocked` is only what's earned: {101}. The sale's own rung (102)
    // opens off 101 by ladder order, so the gate must not turn that into a refusal.
    const gated: LadderView = {
      wheels: true,
      unlocked: new Set(["101"]),
      ladderGate: "first-message",
    };
    expect(ladderRefusalFor({ kind: "shares", action: "sell" }, gated, NOW)).toBeUndefined();
    const nothingFilled: LadderView = { ...gated, unlocked: new Set() };
    expect(ladderRefusalFor({ kind: "shares", action: "sell" }, nothingFilled, NOW)).toContain(
      "opens after your first filled 101",
    );
  });

  it("never gates closing an option — restricting an exit would be a safety bug", () => {
    const gated: LadderView = { wheels: true, unlocked: new Set(), ladderGate: "first-message" };
    expect(ladderRefusalFor({ kind: "exit" }, gated, NOW)).toBeUndefined();
  });

  it("refuses a spread until 401 is open", () => {
    const view = wheelsOn(SOLD_CC, SOLD_CC_TAGS);
    expect(
      ladderRefusalFor({ kind: "multi-leg", expirations: [NEXT_MONTH, NEXT_MONTH] }, view, NOW),
    ).toContain("course 401 hasn't been unlocked yet");
  });

  it("refuses a spread expiring today until 501 is earned, even with 401 open", () => {
    const view: LadderView = { wheels: true, unlocked: new Set(["101", "102", "401"]) };
    expect(
      ladderRefusalFor({ kind: "multi-leg", expirations: [TODAY, TODAY] }, view, NOW),
    ).toContain("zero-DTE");
    expect(
      ladderRefusalFor({ kind: "multi-leg", expirations: [NEXT_MONTH] }, view, NOW),
    ).toBeUndefined();
  });

  it("restricts nothing with wheels off, or with no view at all (offline wiring)", () => {
    const off: LadderView = { wheels: false, unlocked: new Set() };
    const ask = { kind: "option-open", code: "302", expiration: TODAY } as const;
    expect(ladderRefusalFor(ask, off, NOW)).toBeUndefined();
    expect(ladderRefusalFor(ask, undefined, NOW)).toBeUndefined();
  });
});
