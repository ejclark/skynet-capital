import type { DecisionRecord } from "../../src/autonomous/decision-record.js";
import { BOTS_ONLY_NOTE } from "../../src/domain/playbook-bots-only.js";
import type { OrderIntent, PlaybookVerdict } from "../../src/domain/types.js";
import {
  type BotInput,
  botsRosterView,
  newestSkip,
  skipReasonOf,
} from "../../src/observatory/bots-roster-view.js";
import { PERSONA_LORE } from "../../src/observatory/persona-lore.js";

const NOW = new Date("2026-09-24T15:00:00Z");

const intent = (over: Partial<OrderIntent> = {}): OrderIntent => ({
  symbol: "NVDA",
  side: "buy",
  quantity: 10,
  type: "market",
  reason: "momentum continuation above the shelf",
  ...over,
});

/** A pass `agoMs` before NOW that fired nothing: the quiet check. */
const quiet = (agoMs: number, over: Partial<DecisionRecord> = {}): DecisionRecord => ({
  at: NOW.getTime() - agoMs,
  personaId: "sauron",
  mode: "live",
  rawIntents: [],
  guardedIntents: [],
  outcomes: [],
  ...over,
});

const observed = (agoMs: number, over: Partial<OrderIntent> = {}): DecisionRecord => {
  const i = intent(over);
  return quiet(agoMs, {
    rawIntents: [i],
    guardedIntents: [i],
    outcomes: [{ intent: i, action: "observed" }],
  });
};

const placed = (agoMs: number): DecisionRecord => {
  const i = intent();
  return quiet(agoMs, {
    rawIntents: [i],
    guardedIntents: [i],
    outcomes: [{ intent: i, action: "placed", result: { intent: i, status: "filled" } }],
  });
};

const bot = (over: Partial<BotInput> = {}): BotInput => ({
  id: "bot-1",
  displayName: "Bot One",
  records: [quiet(10_000)],
  standing: null,
  ...over,
});

const view = (
  over: Partial<Parameters<typeof botsRosterView>[0]> = {},
): ReturnType<typeof botsRosterView> =>
  botsRosterView({
    bots: [bot()],
    houseMode: "live",
    following: [],
    canFollow: true,
    names: true,
    now: NOW,
    marketOpen: true,
    ...over,
  });

const row = (v: ReturnType<typeof botsRosterView>, id: string) => {
  const found = v.bots.find((b) => b.id === id);
  if (!found) throw new Error(`no row ${id}`);
  return found;
};

describe("skipReasonOf — why a check placed nothing, in the bot's own recorded words", () => {
  describe("when the check was held by a halt", () => {
    it("says the halt first, ahead of anything else it recorded", () => {
      const i = intent();
      const record = quiet(0, {
        halted: "kill-switch",
        rawIntents: [i],
        refusals: [{ intent: i, reason: "no-quote" }],
      });
      expect(skipReasonOf(record)).toBe("kill-switch");
    });
  });

  describe("when the guards refused an intent outright", () => {
    it("names the symbol and the house's label for the rule that fired", () => {
      const i = intent();
      const record = quiet(0, {
        rawIntents: [i],
        refusals: [{ intent: i, reason: "position-cap" }],
      });
      expect(skipReasonOf(record)).toBe("NVDA: the per-position cap left no room");
    });

    it("falls back to the intent's own reason when the refusal was not attributed", () => {
      const record = quiet(0, { rawIntents: [intent()] });
      expect(skipReasonOf(record)).toBe("NVDA: momentum continuation above the shelf");
    });
  });

  describe("when the check recorded an outcome that sent nothing", () => {
    it("says a cooldown skip was not sent, and why", () => {
      const i = intent();
      const record = quiet(0, { outcomes: [{ intent: i, action: "cooldown-skipped" }] });
      expect(skipReasonOf(record)).toBe(
        "NVDA: not sent — ordered too recently, or an earlier order is still open",
      );
    });

    it("says the broker refused a rejected order, without quoting the broker", () => {
      const i = intent();
      const record = quiet(0, {
        outcomes: [{ intent: i, action: "rejected", result: { intent: i, status: "rejected" } }],
      });
      expect(skipReasonOf(record)).toBe("NVDA: the broker refused the order");
    });

    it("says an observed buy as what it would have done", () => {
      expect(skipReasonOf(observed(0))).toBe(
        "NVDA: would have bought — momentum continuation above the shelf",
      );
    });

    it("says an observed sell as what it would have done", () => {
      expect(
        skipReasonOf(observed(0, { side: "sell", symbol: "AAPL", reason: "target hit" })),
      ).toBe("AAPL: would have sold — target hit");
    });
  });

  describe("when the check was quiet", () => {
    it("returns no reason rather than inventing one", () => {
      expect(skipReasonOf(quiet(0))).toBeUndefined();
    });
  });

  describe("when the reader is not a signed-in member", () => {
    const named = intent({ reason: "S1-NVDA window open (standard): the print is near" });

    it("swaps a playbook id in the words for generic ones", () => {
      const record = observed(0, { reason: named.reason });
      const reason = skipReasonOf(record);
      expect(reason).toContain("a playbook window open");
      expect(reason).not.toContain("S1-NVDA");
    });

    it("keeps the playbook's name for a signed-in member", () => {
      const record = observed(0, { reason: named.reason });
      expect(skipReasonOf(record, true)).toContain("S1-NVDA window open");
    });

    it("redacts a playbook id inside a halt, too", () => {
      const record = quiet(0, { halted: "S1-NVDA breaker tripped" });
      expect(skipReasonOf(record)).toBe("a playbook breaker tripped");
    });
  });
});

describe("newestSkip — the newest check on hand that placed nothing", () => {
  describe("when no records are on hand", () => {
    it("is null", () => {
      expect(newestSkip([])).toBeNull();
    });
  });

  describe("when every check placed an order", () => {
    it("is null", () => {
      expect(newestSkip([placed(1_000), placed(2_000)])).toBeNull();
    });
  });

  describe("when the newest check placed an order but an older one did not", () => {
    it("reaches back to the first check that placed nothing", () => {
      const skip = newestSkip([placed(1_000), observed(60_000)]);
      expect(skip?.at).toBe(new Date(NOW.getTime() - 60_000).toISOString());
      expect(skip?.reason).toContain("would have bought");
    });
  });

  describe("when the skipped check recorded no reason", () => {
    it("carries the time and leaves the reason absent", () => {
      const skip = newestSkip([quiet(5_000)]);
      expect(skip).toEqual({ at: new Date(NOW.getTime() - 5_000).toISOString() });
      expect(skip).not.toHaveProperty("reason");
    });
  });
});

describe("botsRosterView", () => {
  describe("when the house mode has been reported", () => {
    it("passes it through", () => {
      expect(view({ houseMode: "observe" }).houseMode).toBe("observe");
    });
  });

  describe("when the bots process has not reported a house mode", () => {
    it("says null rather than a guess", () => {
      expect(view({ houseMode: undefined }).houseMode).toBeNull();
    });
  });

  it("carries the bots-only note verbatim and the follow offer through", () => {
    const v = view({ canFollow: false });
    expect(v.note).toBe(BOTS_ONLY_NOTE);
    expect(v.canFollow).toBe(false);
  });

  describe("a bot's row", () => {
    it("carries its id, display name and reported standing", () => {
      const standing = { placing: true, words: "placing trades" };
      const r = row(view({ bots: [bot({ standing })] }), "bot-1");
      expect(r.name).toBe("Bot One");
      expect(r.standing).toEqual(standing);
    });

    it("has a null standing when the bots process has not reported one", () => {
      expect(row(view(), "bot-1").standing).toBeNull();
    });

    it("describes the persona by its lore when the bot names one", () => {
      const r = row(view({ bots: [bot({ personaId: "sauron" })] }), "bot-1");
      expect(r.persona).toEqual({
        name: PERSONA_LORE.sauron?.name,
        thesis: PERSONA_LORE.sauron?.thesis,
      });
    });

    it("falls back to the bot's own id as the persona key", () => {
      const r = row(view({ bots: [bot({ id: "sauron", displayName: "Sauron" })] }), "sauron");
      expect(r.persona?.name).toBe(PERSONA_LORE.sauron?.name);
    });

    it("has no persona for a bot account no persona describes", () => {
      expect(row(view(), "bot-1")).not.toHaveProperty("persona");
    });
  });

  describe("a bot's loop", () => {
    it("reads beating when the newest check is recent and the market is open", () => {
      const r = row(view({ bots: [bot({ records: [quiet(20_000)] })] }), "bot-1");
      expect(r.loop).toEqual({
        state: "beating",
        lastCheckAt: new Date(NOW.getTime() - 20_000).toISOString(),
        sinceLastCheckMs: 20_000,
        marketOpen: true,
      });
    });

    it("reads stale when the newest check is older than the market-hours threshold", () => {
      const r = row(view({ bots: [bot({ records: [quiet(10 * 60_000)] })] }), "bot-1");
      expect(r.loop?.state).toBe("stale");
    });

    it("says no-record, with no times, when the store is wired but holds nothing", () => {
      const r = row(view({ bots: [bot({ records: [] })] }), "bot-1");
      expect(r.loop).toMatchObject({
        state: "no-record",
        lastCheckAt: null,
        sinceLastCheckMs: null,
      });
      expect(r.skip).toBeNull();
    });

    it("is null, with no skip, when no record of checks is wired", () => {
      const r = row(view({ bots: [bot({ records: undefined })] }), "bot-1");
      expect(r.loop).toBeNull();
      expect(r.skip).toBeNull();
      expect(r.playbooks).toBeNull();
    });

    it("carries the market flag it was given", () => {
      const r = row(
        view({ marketOpen: false, bots: [bot({ records: [quiet(60_000)] })] }),
        "bot-1",
      );
      expect(r.loop?.marketOpen).toBe(false);
    });
  });

  describe("a bot's newest skip", () => {
    it("is the newest check that placed nothing, with the reason", () => {
      const r = row(view({ bots: [bot({ records: [placed(1_000), observed(30_000)] })] }), "bot-1");
      expect(r.skip?.at).toBe(new Date(NOW.getTime() - 30_000).toISOString());
      expect(r.skip?.reason).toContain("would have bought");
    });

    it("is null when every check on hand placed an order", () => {
      expect(row(view({ bots: [bot({ records: [placed(1_000)] })] }), "bot-1").skip).toBeNull();
    });

    it("keeps playbook names out of the words before sign-in", () => {
      const records = [observed(1_000, { reason: "S1-NVDA window open (standard): near" })];
      const anon = row(view({ names: false, bots: [bot({ records })] }), "bot-1");
      const member = row(view({ names: true, bots: [bot({ records })] }), "bot-1");
      expect(anon.skip?.reason).not.toContain("S1-NVDA");
      expect(member.skip?.reason).toContain("S1-NVDA");
    });
  });

  describe("a bot's playbooks", () => {
    const verdicts: PlaybookVerdict[] = [
      { playbookId: "S1-NVDA", mode: "standard", state: "flat" },
    ];
    const records = [quiet(10_000, { playbookVerdicts: verdicts })];

    it("lists what its newest verdict pass ran, for a signed-in member", () => {
      const r = row(view({ names: true, bots: [bot({ records })] }), "bot-1");
      expect(r.playbooks).toEqual([{ playbookId: "S1-NVDA", mode: "standard", state: "flat" }]);
    });

    it("stays null before sign-in, even though the pass named them", () => {
      const r = row(view({ names: false, bots: [bot({ records })] }), "bot-1");
      expect(r.playbooks).toBeNull();
    });

    it("stays null when no pass on hand carried verdicts", () => {
      const r = row(view({ names: true, bots: [bot({ records: [quiet(10_000)] })] }), "bot-1");
      expect(r.playbooks).toBeNull();
    });
  });

  describe("ordering and follows", () => {
    const bots = [
      bot({ id: "c", displayName: "Charlie" }),
      bot({ id: "a", displayName: "Alpha" }),
      bot({ id: "b", displayName: "Bravo" }),
    ];

    it("sorts by name when nothing is followed", () => {
      expect(view({ bots }).bots.map((b) => b.name)).toEqual(["Alpha", "Bravo", "Charlie"]);
    });

    it("puts followed bots first, in follow order, then the rest by name", () => {
      const v = view({ bots, following: ["c", "b"] });
      expect(v.bots.map((b) => b.id)).toEqual(["c", "b", "a"]);
    });

    it("marks exactly the followed rows as followed", () => {
      const v = view({ bots, following: ["b"] });
      expect(v.bots.map((b) => [b.id, b.followed])).toEqual([
        ["b", true],
        ["a", false],
        ["c", false],
      ]);
    });

    it("ignores a followed id that is not a bot on the roster", () => {
      const v = view({ bots, following: ["ghost", "c"] });
      expect(v.bots.map((b) => b.id)).toEqual(["c", "a", "b"]);
    });

    it("does not reorder the caller's input", () => {
      const input = [...bots];
      view({ bots: input, following: ["b"] });
      expect(input.map((b) => b.id)).toEqual(["c", "a", "b"]);
    });
  });

  describe("the personas not running", () => {
    const allIds = Object.keys(PERSONA_LORE);

    it("lists every persona when no bot runs one", () => {
      const v = view({ bots: [bot({ id: "x", personaId: "nobody" })] });
      expect(v.notRunning.map((n) => n.personaId)).toEqual(allIds);
    });

    it("leaves out a persona a bot runs by personaId", () => {
      const v = view({ bots: [bot({ personaId: "sauron" })] });
      expect(v.notRunning.map((n) => n.personaId)).not.toContain("sauron");
      expect(v.notRunning).toHaveLength(allIds.length - 1);
    });

    it("leaves out a persona a bot runs by its own id", () => {
      const v = view({ bots: [bot({ id: "banker", displayName: "Banker" })] });
      expect(v.notRunning.map((n) => n.personaId)).not.toContain("banker");
    });

    it("gives each its lore name and thesis", () => {
      const v = view({ bots: [bot({ id: "x", personaId: "nobody" })] });
      const sauron = v.notRunning.find((n) => n.personaId === "sauron");
      expect(sauron).toEqual({
        personaId: "sauron",
        name: PERSONA_LORE.sauron?.name,
        thesis: PERSONA_LORE.sauron?.thesis,
      });
    });

    it("is empty when every persona is running", () => {
      const bots = allIds.map((id) => bot({ id, displayName: id }));
      expect(view({ bots }).notRunning).toEqual([]);
    });
  });

  describe("with no bots at all", () => {
    it("returns an empty roster that still carries the note and the full not-running list", () => {
      const v = view({ bots: [] });
      expect(v.bots).toEqual([]);
      expect(v.notRunning).toHaveLength(Object.keys(PERSONA_LORE).length);
      expect(v.note).toBe(BOTS_ONLY_NOTE);
    });
  });
});
