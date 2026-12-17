import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import type { DashboardServerConfig } from "../../src/server/dashboard-server-config.js";
import { serveDraftOrderApi } from "../../src/server/draft-order-route.js";
import { ACCOUNT_UNREAD_REFUSAL } from "../../src/trading/order-ticket.js";

/**
 * The draft's route (#582, slices 3-4): every action re-applies the actual `draft-order.ts`
 * functions server-side, so the client never carries state the state machine didn't produce —
 * same doctrine as the single-leg ticket, just spread across the whole leg-add/validate/review
 * lifecycle instead of only review/submit.
 */

function fakeRes() {
  const out: { status?: number; body?: string } = {};
  const res = {
    writeHead: (status: number) => {
      out.status = status;
      return res;
    },
    end: (body?: string) => {
      out.body = body;
    },
  } as unknown as ServerResponse;
  return { res, out };
}

function post(body: unknown): IncomingMessage {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]) as unknown as IncomingMessage;
  req.method = "POST";
  req.headers = { "content-type": "application/json" };
  return req;
}

const ann = { email: "ann@x.com" } as never;
const stranger = { email: "stranger@x.com" } as never;

function config(overrides: Record<string, unknown> = {}): DashboardServerConfig {
  return {
    hub: {
      getState: () => ({
        participants: [{ id: "human-ann", cash: 50_000, positions: [] }],
      }),
    },
    auth: {},
    resolveOwnerId: (email: string) => (email === "ann@x.com" ? "human-ann" : undefined),
    ...overrides,
  } as unknown as DashboardServerConfig;
}

const CALL_LEG = {
  underlying: "NVDA",
  optionType: "call",
  strike: 180,
  expiration: "2026-09-18",
  action: "sell",
  contracts: 1,
  limitPrice: 4.2,
};
const HIGHER_CALL_LEG = { ...CALL_LEG, strike: 200, action: "buy", limitPrice: 1.1 };
// An unrelated long put — enough to clear the "at least two legs" floor without capping the short
// call, so the naked-call risk on CALL_LEG stays visible.
const UNRELATED_PUT_LEG = {
  underlying: "NVDA",
  optionType: "put",
  strike: 150,
  expiration: "2026-09-18",
  action: "buy",
  contracts: 1,
  limitPrice: 0.5,
};

const call = async (
  body: unknown,
  cfg: DashboardServerConfig = config(),
  session: unknown = ann,
) => {
  const { res, out } = fakeRes();
  await serveDraftOrderApi(post(body), res, "/api/trade/draft", cfg, session as never);
  return { out, parsed: JSON.parse(out.body ?? "{}") };
};

describe("serveDraftOrderApi", () => {
  it("adds a leg to an empty draft through the real state machine", async () => {
    const { parsed } = await call({
      participantId: "human-ann",
      draft: undefined,
      action: { kind: "add-leg", leg: CALL_LEG },
    });
    expect(parsed.draft.phase).toBe("drafting");
    expect(parsed.draft.legs).toHaveLength(1);
    expect(parsed.draft.legs[0].id).toBe("leg-1");
  });

  it("validates against the live account and flags a naked short call as unlimited-loss", async () => {
    const one = await call({
      participantId: "human-ann",
      draft: undefined,
      action: { kind: "add-leg", leg: CALL_LEG },
    });
    const two = await call({
      participantId: "human-ann",
      draft: one.parsed.draft,
      action: { kind: "add-leg", leg: UNRELATED_PUT_LEG },
    });
    const { parsed } = await call({
      participantId: "human-ann",
      draft: two.parsed.draft,
      action: { kind: "validate" },
    });
    // The naked call needs 100 shares the account doesn't hold — validate refuses.
    expect(parsed.draft.phase).toBe("drafting");
    expect(parsed.draft.refusals.join(" ")).toContain("never sells naked calls");
    expect(parsed.preview.maxLoss).toBe("unlimited");
    expect(parsed.preview.unlimitedLoss).toBe(true);
  });

  it("walks a covered credit spread all the way to reviewed with the payoff attached", async () => {
    const one = await call({
      participantId: "human-ann",
      draft: undefined,
      action: { kind: "add-leg", leg: CALL_LEG },
    });
    const two = await call({
      participantId: "human-ann",
      draft: one.parsed.draft,
      action: { kind: "add-leg", leg: HIGHER_CALL_LEG },
    });
    const validated = await call({
      participantId: "human-ann",
      draft: two.parsed.draft,
      action: { kind: "validate" },
    });
    expect(validated.parsed.draft.phase).toBe("validated");

    const { parsed } = await call({
      participantId: "human-ann",
      draft: validated.parsed.draft,
      action: { kind: "review" },
    });
    expect(parsed.draft.phase).toBe("reviewed");
    expect(parsed.preview.netPremium).toBeCloseTo(310);
    expect(parsed.preview.maxLoss).toBeCloseTo(1_690);
    expect(parsed.preview.unlimitedLoss).toBe(false);
  });

  it("attaches today / halfway model lines when the own options client can price the legs (P4)", async () => {
    const client = { getUnderlyingPrice: () => Promise.resolve(181.3) };
    const cfg = config({
      optionsClientFor: () => client,
      now: () => new Date("2026-09-01T14:00:00Z"),
    });
    const one = await call(
      { participantId: "human-ann", draft: undefined, action: { kind: "add-leg", leg: CALL_LEG } },
      cfg,
    );
    const { parsed } = await call(
      {
        participantId: "human-ann",
        draft: one.parsed.draft,
        action: { kind: "add-leg", leg: HIGHER_CALL_LEG },
      },
      cfg,
    );
    expect(parsed.preview.payoff.dated.map((line: { label: string }) => line.label)).toEqual([
      "today",
      "halfway",
    ]);
    // Without a client the curve is expiration-only — never a guessed line.
    const bare = await call({
      participantId: "human-ann",
      draft: one.parsed.draft,
      action: { kind: "add-leg", leg: HIGHER_CALL_LEG },
    });
    expect(bare.parsed.preview.payoff.dated).toBeUndefined();
  });

  it("refuses to submit a draft that was never reviewed — review is the only path to fire", async () => {
    const { parsed } = await call({
      participantId: "human-ann",
      draft: { phase: "validated", legs: [], refusals: [], nextLegId: 1 },
      action: { kind: "submit" },
    });
    expect(parsed.draft.phase).not.toBe("submitted");
    expect(parsed.draft.refusals.join(" ")).toContain(
      "Orders are only sent from the review screen",
    );
  });

  it("names the honest state when a reviewed draft is confirmed — no broker is wired yet", async () => {
    const reviewed = {
      phase: "reviewed",
      legs: [
        { ...CALL_LEG, id: "leg-1" },
        { ...HIGHER_CALL_LEG, id: "leg-2" },
      ],
      refusals: [],
      nextLegId: 3,
    };
    const { parsed } = await call({
      participantId: "human-ann",
      draft: reviewed,
      action: { kind: "submit" },
    });
    expect(parsed.draft.phase).toBe("submitted");
    expect(parsed.executed).toBe(false);
    expect(parsed.note).toContain("wired up");
  });

  describe("with the execution seam wired (#3407 P3 slice 1)", () => {
    const reviewed = {
      phase: "reviewed",
      legs: [
        { ...CALL_LEG, id: "leg-1" },
        { ...HIGHER_CALL_LEG, id: "leg-2" },
      ],
      verdict: { ok: true, refusals: [], warnings: [] },
      refusals: [],
      nextLegId: 3,
    };

    it("hands the REVIEWED draft to the seam as the requester and reports the broker's echo", async () => {
      const seen: unknown[] = [];
      const cfg = config({
        submitDraftOrder: (request: unknown, requesterId: unknown) => {
          seen.push({ request, requesterId });
          return Promise.resolve({
            ok: true,
            orderId: "mleg-1",
            status: "accepted",
            symbol: "NVDA260918C00180000,NVDA260918C00200000",
            timeInForce: "gtc",
          });
        },
      });
      const { parsed } = await call(
        {
          participantId: "human-ann",
          draft: reviewed,
          action: { kind: "submit", timeInForce: "gtc" },
        },
        cfg,
      );
      expect(seen).toEqual([
        {
          request: { participantId: "human-ann", draft: reviewed, timeInForce: "gtc" },
          requesterId: "human-ann",
        },
      ]);
      expect(parsed.draft.phase).toBe("submitted");
      expect(parsed).toMatchObject({
        executed: true,
        orderId: "mleg-1",
        status: "accepted",
        timeInForce: "gtc",
      });
      expect(parsed.note).toContain("mleg-1");
    });

    it("keeps a refused submit on the review screen, refusals on it, executed false", async () => {
      const cfg = config({
        submitDraftOrder: () =>
          Promise.resolve({ ok: false, refusals: ["The broker rejected the order: no level 3"] }),
      });
      const { parsed } = await call(
        { participantId: "human-ann", draft: reviewed, action: { kind: "submit" } },
        cfg,
      );
      expect(parsed.draft.phase).toBe("reviewed");
      expect(parsed.draft.refusals).toEqual(["The broker rejected the order: no level 3"]);
      expect(parsed.executed).toBe(false);
      expect(parsed).not.toHaveProperty("orderId");
    });

    it("never reaches the seam from a draft the state machine refused to submit", async () => {
      let calls = 0;
      const cfg = config({
        submitDraftOrder: () => {
          calls += 1;
          return Promise.resolve({ ok: true, orderId: "x", status: "accepted", symbol: "" });
        },
      });
      const { parsed } = await call(
        {
          participantId: "human-ann",
          draft: { ...reviewed, phase: "validated" },
          action: { kind: "submit" },
        },
        cfg,
      );
      expect(calls).toBe(0);
      expect(parsed.draft.phase).not.toBe("submitted");
      expect(parsed).not.toHaveProperty("executed");
    });

    it("drops a time in force it doesn't know rather than forwarding it", async () => {
      const seen: unknown[] = [];
      const cfg = config({
        submitDraftOrder: (request: unknown) => {
          seen.push(request);
          return Promise.resolve({ ok: true, orderId: "x", status: "accepted", symbol: "" });
        },
      });
      await call(
        {
          participantId: "human-ann",
          draft: reviewed,
          action: { kind: "submit", timeInForce: "fok" },
        },
        cfg,
      );
      expect(seen[0]).not.toHaveProperty("timeInForce");
    });
  });

  it("refuses a desk the session doesn't own, before touching any account data", async () => {
    const { parsed } = await call(
      {
        participantId: "human-ann",
        draft: undefined,
        action: { kind: "add-leg", leg: CALL_LEG },
      },
      config(),
      stranger,
    );
    expect(parsed.draft.refusals).toContain("You can only build an order on your own account.");
    expect(parsed.draft.legs ?? []).toHaveLength(0);
  });

  it("400s a malformed body rather than coercing it into an action", async () => {
    const { out } = await call({ participantId: "human-ann", action: { kind: "not-a-thing" } });
    expect(out.status).toBe(400);
  });

  describe("the ladder lock (#1671) — 401 is a rung like any other", () => {
    const lockedCfg = config({
      progression: { view: () => Promise.resolve({ wheels: true, unlocked: new Set(["101"]) }) },
    });

    it("still allows drafting (add/remove/reprice) while 401 is locked — harmless, like filling in a single-leg field", async () => {
      const { parsed } = await call(
        {
          participantId: "human-ann",
          draft: undefined,
          action: { kind: "add-leg", leg: CALL_LEG },
        },
        lockedCfg,
      );
      expect(parsed.draft.legs).toHaveLength(1);
      expect(parsed.draft.refusals).toEqual([]);
    });

    it("refuses validate for a locked 401, naming the rung that opens it", async () => {
      const one = await call(
        {
          participantId: "human-ann",
          draft: undefined,
          action: { kind: "add-leg", leg: CALL_LEG },
        },
        lockedCfg,
      );
      const two = await call(
        {
          participantId: "human-ann",
          draft: one.parsed.draft,
          action: { kind: "add-leg", leg: HIGHER_CALL_LEG },
        },
        lockedCfg,
      );
      const { parsed } = await call(
        { participantId: "human-ann", draft: two.parsed.draft, action: { kind: "validate" } },
        lockedCfg,
      );
      expect(parsed.draft.phase).not.toBe("validated");
      expect(parsed.draft.refusals.join(" ")).toContain("course 401 hasn't been unlocked yet");
      expect(parsed.draft.refusals.join(" ")).toContain("302");
    });

    it("refuses submit for a locked 401 even on an echoed reviewed draft", async () => {
      const reviewed = {
        phase: "reviewed",
        legs: [
          { ...CALL_LEG, id: "leg-1" },
          { ...HIGHER_CALL_LEG, id: "leg-2" },
        ],
        refusals: [],
        nextLegId: 3,
      };
      const { parsed } = await call(
        { participantId: "human-ann", draft: reviewed, action: { kind: "submit" } },
        lockedCfg,
      );
      expect(parsed.draft.phase).not.toBe("submitted");
      expect(parsed.draft.refusals.join(" ")).toContain("course 401 hasn't been unlocked yet");
    });

    it("refuses a spread expiring today until 501 is earned, even with 401 open", async () => {
      const zeroDteCfg = config({
        now: () => new Date("2026-09-18T15:00:00.000Z"), // the legs' own expiration day
        progression: {
          view: () =>
            Promise.resolve({
              wheels: true,
              unlocked: new Set(["101", "102", "201", "202", "301", "302", "401"]),
            }),
        },
      });
      const reviewed = {
        phase: "reviewed",
        legs: [
          { ...CALL_LEG, id: "leg-1" },
          { ...HIGHER_CALL_LEG, id: "leg-2" },
        ],
        refusals: [],
        nextLegId: 3,
      };
      const { parsed } = await call(
        { participantId: "human-ann", draft: reviewed, action: { kind: "submit" } },
        zeroDteCfg,
      );
      expect(parsed.draft.phase).not.toBe("submitted");
      expect(parsed.draft.refusals.join(" ")).toContain("zero-DTE");
    });

    it("validates normally once 401 is open — no progression wired behaves as wheels-off, same as every other rung", async () => {
      const one = await call({
        participantId: "human-ann",
        draft: undefined,
        action: { kind: "add-leg", leg: CALL_LEG },
      });
      const two = await call({
        participantId: "human-ann",
        draft: one.parsed.draft,
        action: { kind: "add-leg", leg: HIGHER_CALL_LEG },
      });
      const { parsed } = await call({
        participantId: "human-ann",
        draft: two.parsed.draft,
        action: { kind: "validate" },
      });
      expect(parsed.draft.phase).toBe("validated");
    });
  });

  it("refuses validate on an account whose read failed by saying so, never 'you hold 0' or '$0 cash' (#8335)", async () => {
    // The hub's `degraded()` row: placeholders beside the error, not the account.
    const unread = config({
      hub: {
        getState: () => ({
          participants: [{ id: "human-ann", cash: 0, positions: [], error: "timed out" }],
        }),
      },
    });
    const one = await call(
      { participantId: "human-ann", draft: undefined, action: { kind: "add-leg", leg: CALL_LEG } },
      unread,
    );
    const two = await call(
      {
        participantId: "human-ann",
        draft: one.parsed.draft,
        action: { kind: "add-leg", leg: UNRELATED_PUT_LEG },
      },
      unread,
    );
    const { parsed } = await call(
      { participantId: "human-ann", draft: two.parsed.draft, action: { kind: "validate" } },
      unread,
    );
    expect(parsed.draft.phase).toBe("drafting");
    expect(parsed.draft.refusals).toEqual([ACCOUNT_UNREAD_REFUSAL]);
    expect(parsed.draft.verdict).toMatchObject({ ok: false, refusals: [ACCOUNT_UNREAD_REFUSAL] });
  });
});
