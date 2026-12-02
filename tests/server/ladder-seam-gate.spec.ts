import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LadderView } from "../../src/domain/ladder-gate.js";
import type { TradeActivityRecord } from "../../src/observatory/activity-store.js";
import type { DeskDraftRequest } from "../../src/server/draft-trade-service.js";
import { gateDeskSeams } from "../../src/server/ladder-seam-gate.js";
import type { DeskOptionRequest } from "../../src/server/option-trade-service.js";
import { ProgressionStore } from "../../src/server/progression-store.js";
import { createProgressionService } from "../support/progression-fixtures.js";

/**
 * THE LADDER AT THE EXECUTION SEAMS — the routes refuse a locked rung before review, but the
 * three seams that actually reach the broker (shares, options, multi-leg) are "the gate" by their
 * own doctrine. So the ladder is re-asked there too, keyed on the account being traded: any caller
 * of a seam — a route, a future route, a script — meets the same refusal, and nothing locked ever
 * reaches the broker. No live endpoint is touched: the inner seams here are recording doubles.
 */

const NOW = new Date("2026-11-20T15:00:00.000Z");
const NEXT_MONTH = "2026-12-18";

const SENT = { ok: true as const, orderId: "o-1", status: "accepted", symbol: "NVDA" };

function recordingDesk() {
  const calls: string[] = [];
  return {
    calls,
    desk: {
      submit: (r: { participantId: string }) => {
        calls.push(`submit:${r.participantId}`);
        return Promise.resolve(SENT);
      },
      submitOption: (r: DeskOptionRequest) => {
        calls.push(`option:${r.kind}`);
        return Promise.resolve(SENT);
      },
      submitDraft: (r: DeskDraftRequest) => {
        calls.push(`draft:${r.participantId}`);
        return Promise.resolve(SENT);
      },
    },
  };
}

const share = (action: "buy" | "sell") => ({
  participantId: "human-ann",
  symbol: "NVDA",
  quantity: 1,
  action,
});
const optionOpen = (code: "201" | "202" | "301" | "302"): DeskOptionRequest => ({
  kind: "open",
  participantId: "human-ann",
  code,
  underlying: "NVDA",
  contracts: 1,
  strike: 200,
  expiration: NEXT_MONTH,
  orderType: "limit",
  limitPrice: 2,
});
const spread = (expiration: string): DeskDraftRequest =>
  ({
    participantId: "human-ann",
    draft: {
      phase: "reviewed",
      legs: [
        { id: "leg-1", expiration, underlying: "NVDA" },
        { id: "leg-2", expiration, underlying: "NVDA" },
      ],
      refusals: [],
      nextLegId: 3,
    },
  }) as unknown as DeskDraftRequest;

const fixedView = (view: LadderView) => () => Promise.resolve(view);
const ONLY_101_FILLED: LadderView = { wheels: true, unlocked: new Set(["101", "102"]) };

describe("gateDeskSeams — the ladder holds on every order path", () => {
  it("refuses an option buy with no 102 fill before the broker is ever reached", async () => {
    const { desk, calls } = recordingDesk();
    const gated = gateDeskSeams(desk, { view: fixedView(ONLY_101_FILLED), now: () => NOW });
    for (const code of ["301", "302"] as const) {
      const result = await gated.submitOption(optionOpen(code), "human-ann");
      expect(result).toMatchObject({ ok: false });
      expect(JSON.stringify(result)).toContain(`course ${code} hasn't been unlocked yet`);
    }
    expect(calls).toEqual([]);
  });

  it("refuses a share buy while the onboarding gate holds", async () => {
    const { desk, calls } = recordingDesk();
    const gated = gateDeskSeams(desk, {
      view: fixedView({ wheels: true, unlocked: new Set(), ladderGate: "first-message" }),
      now: () => NOW,
    });
    const result = await gated.submit(share("buy"), "human-ann");
    expect(JSON.stringify(result)).toContain("Moneypenny");
    expect(calls).toEqual([]);
  });

  it("refuses a spread while 401 is locked", async () => {
    const { desk, calls } = recordingDesk();
    const gated = gateDeskSeams(desk, { view: fixedView(ONLY_101_FILLED), now: () => NOW });
    const result = await gated.submitDraft(spread(NEXT_MONTH), "human-ann");
    expect(JSON.stringify(result)).toContain("course 401 hasn't been unlocked yet");
    expect(calls).toEqual([]);
  });

  it("passes an unlocked order through to the seam untouched", async () => {
    const { desk, calls } = recordingDesk();
    const gated = gateDeskSeams(desk, { view: fixedView(ONLY_101_FILLED), now: () => NOW });
    expect(await gated.submit(share("buy"), "human-ann")).toEqual(SENT);
    expect(calls).toEqual(["submit:human-ann"]);
  });

  it("never gates an option close, and never reads the ladder for one", async () => {
    const { desk, calls } = recordingDesk();
    const gated = gateDeskSeams(desk, {
      view: () => Promise.reject(new Error("an exit must not depend on the ladder read")),
      now: () => NOW,
    });
    const close: DeskOptionRequest = {
      kind: "close",
      participantId: "human-ann",
      occSymbol: "NVDA251218C00200000",
    };
    expect(await gated.submitOption(close, "human-ann")).toEqual(SENT);
    expect(calls).toEqual(["option:close"]);
  });

  it("fails closed when the ladder can't be read — nothing is sent", async () => {
    const { desk, calls } = recordingDesk();
    const gated = gateDeskSeams(desk, {
      view: () => Promise.reject(new Error("disk gone")),
      now: () => NOW,
    });
    const result = await gated.submitOption(optionOpen("201"), "human-ann");
    expect(result).toMatchObject({ ok: false });
    expect(JSON.stringify(result)).toContain("Nothing was sent");
    expect(calls).toEqual([]);
  });

  it("leaves another account's order to the identity check, without reading that account's ladder", async () => {
    const { desk, calls } = recordingDesk();
    const gated = gateDeskSeams(desk, {
      view: () => Promise.reject(new Error("must not read a ladder for a non-owner")),
      now: () => NOW,
    });
    await gated.submit(share("buy"), "human-bob");
    expect(calls).toEqual(["submit:human-ann"]);
  });
});

describe("gateDeskSeams over the real progression service", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "ladder-seam-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const line = (over: Partial<TradeActivityRecord>): TradeActivityRecord => ({
    orderId: "b1",
    participantId: "human-ann",
    symbol: "NVDA",
    side: "buy",
    quantity: 10,
    filledQuantity: 10,
    status: "filled",
    at: "2026-11-02T15:00:00.000Z",
    source: "stream",
    ...over,
  });

  function serviceOver(journal: TradeActivityRecord[]) {
    const store = new ProgressionStore(join(dir, "progression.json"));
    store.set("human-ann", { trainingWheels: true });
    return createProgressionService({
      readFills: () => Promise.resolve(journal),
      readTags: () => Promise.resolve([]),
      readMessages: () => Promise.resolve([{ at: "2026-11-01T15:00:00.000Z" }] as never),
      store,
    });
  }

  it("keeps 102 locked after a buy that was submitted but never filled", async () => {
    const progression = serviceOver([
      line({ status: "accepted", filledQuantity: 0 }),
      line({ status: "canceled", filledQuantity: 0, at: "2026-11-02T16:00:00.000Z" }),
    ]);
    const { desk, calls } = recordingDesk();
    const gated = gateDeskSeams(desk, { view: (id) => progression.view(id), now: () => NOW });
    const result = await gated.submit(share("sell"), "human-ann");
    expect(JSON.stringify(result)).toContain("opens after your first filled 101");
    expect(calls).toEqual([]);
  });

  it("opens 102 once that buy fills", async () => {
    const progression = serviceOver([line({})]);
    const { desk, calls } = recordingDesk();
    const gated = gateDeskSeams(desk, { view: (id) => progression.view(id), now: () => NOW });
    expect(await gated.submit(share("sell"), "human-ann")).toEqual(SENT);
    expect(calls).toEqual(["submit:human-ann"]);
  });
});
