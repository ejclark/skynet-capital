import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import type { DashboardServerConfig } from "../../src/server/dashboard-server-config.js";
import { serveTradeApi } from "../../src/server/trade-api-routes.js";
import { ACCOUNT_UNREAD_REFUSAL } from "../../src/trading/order-ticket.js";

/**
 * The trade API's contract: strict shape gate, session-only identity, and pass-through to the
 * execution seam that re-checks everything anyway. Every refusal path answers with a rendered
 * explanation; nothing malformed is ever coerced into an order.
 */

interface Answer {
  status?: number;
  body?: string;
}

function fakeRes(): { res: ServerResponse; out: Answer } {
  const out: Answer = {};
  const res = {
    writeHead(status: number) {
      out.status = status;
      return res;
    },
    end(body?: string) {
      out.body = body ?? "";
    },
  } as unknown as ServerResponse;
  return { res, out };
}

function post(body: unknown, contentType = "application/json"): IncomingMessage {
  const req = Readable.from([
    typeof body === "string" ? body : JSON.stringify(body),
  ]) as unknown as IncomingMessage;
  req.method = "POST";
  req.headers = { "content-type": contentType };
  return req;
}

const snapshot = {
  id: "human-eric",
  displayName: "Eric",
  kind: "human" as const,
  cash: 10_000,
  equity: 20_000,
  positions: [{ symbol: "AAPL", quantity: 10, avgPrice: 100, marketValue: 1_500 }],
  activity: [],
};

function configWith(over: Partial<DashboardServerConfig> = {}): DashboardServerConfig {
  return {
    hub: { getState: () => ({ generatedAt: "t", participants: [snapshot], collisions: [] }) },
    tradingEnabled: true,
    auth: { providerIds: ["google"] },
    resolveOwnerId: () => "human-eric",
    ...over,
  } as unknown as DashboardServerConfig;
}

const session = { email: "eric@example.com" } as never;

const ticket = { participantId: "human-eric", symbol: "AAPL", quantity: 10, action: "sell" };

describe("serveTradeApi", () => {
  it("claims only its two paths", async () => {
    const { res } = fakeRes();
    expect(await serveTradeApi(post(ticket), res, "/api/board", configWith(), session)).toBe(false);
  });

  it("refuses non-POST with 405 and a plain answer", async () => {
    const { res, out } = fakeRes();
    const req = post(ticket);
    req.method = "GET";
    expect(await serveTradeApi(req, res, "/api/trade/review", configWith(), session)).toBe(true);
    expect(out.status).toBe(405);
  });

  it("refuses a non-JSON content type — the CSRF seam", async () => {
    const { res, out } = fakeRes();
    const req = post(ticket, "application/x-www-form-urlencoded");
    await serveTradeApi(req, res, "/api/trade/review", configWith(), session);
    expect(out.status).toBe(415);
  });

  it("refuses a malformed body with 400, never coercing it into an order", async () => {
    for (const bad of [
      "not json",
      { ...ticket, quantity: "5" },
      { ...ticket, action: "steal" },
      // A type the route does not know must never fall back to the market default — a stop-limit
      // sent before the server learns it would otherwise sell at market (change-scenarios census).
      { ...ticket, orderType: "stop_limit", stopPrice: 100, limitPrice: 99 },
      { ...ticket, orderType: "trailing_stop" },
    ]) {
      const { res, out } = fakeRes();
      await serveTradeApi(post(bad), res, "/api/trade/review", configWith(), session);
      expect(out.status).toBe(400);
    }
  });

  it("reviews with the pure ticket rules — a self sell previews ok", async () => {
    const { res, out } = fakeRes();
    await serveTradeApi(post(ticket), res, "/api/trade/review", configWith(), session);
    expect(out.status).toBe(200);
    const preview = JSON.parse(out.body ?? "{}").preview;
    expect(preview.ok).toBe(true);
    expect(preview.warnings.join(" ")).toContain("closes the position");
  });

  it("prices a first buy from the requester's own quote, and checks it against cash (#5173)", async () => {
    const asked: string[] = [];
    const quoting = (price: number) =>
      configWith({
        optionsClientFor: () => ({
          getUnderlyingPrice: (symbol: string) => {
            asked.push(symbol);
            return Promise.resolve(price);
          },
        }),
      } as never);
    const buy = { participantId: "human-eric", symbol: "nvda", quantity: 10, action: "buy" };
    const covered = fakeRes();
    await serveTradeApi(post(buy), covered.res, "/api/trade/review", quoting(232.1), session);
    const ok = JSON.parse(covered.out.body ?? "{}").preview;
    expect(asked).toEqual(["NVDA"]);
    expect(ok).toMatchObject({ ok: true, estPrice: 232.1 });
    expect(ok.estCashAfter).toBeCloseTo(7_679);

    const short = fakeRes();
    await serveTradeApi(post(buy), short.res, "/api/trade/review", quoting(2_000), session);
    const refused = JSON.parse(short.out.body ?? "{}").preview;
    expect(refused.ok).toBe(false);
    expect(refused.refusals.join(" ")).toContain("more than your available cash");
  });

  it("reviews a first buy unpriced, with the warning, when no quote can be read", async () => {
    const { res, out } = fakeRes();
    const buy = { participantId: "human-eric", symbol: "NVDA", quantity: 10, action: "buy" };
    await serveTradeApi(post(buy), res, "/api/trade/review", configWith(), session);
    const preview = JSON.parse(out.body ?? "{}").preview;
    expect(preview.estNotional).toBeUndefined();
    expect(preview.warnings.join(" ")).toContain("No recent price");
  });

  describe("on an account whose read failed (#8335): unread is not empty", () => {
    // The hub's `degraded()` row: $0 cash, no positions, and the error that says why.
    const unread = { ...snapshot, cash: 0, equity: 0, positions: [], error: "timed out" };
    const unreadConfig = (over: Partial<DashboardServerConfig> = {}) =>
      configWith({
        hub: { getState: () => ({ generatedAt: "t", participants: [unread], collisions: [] }) },
        ...over,
      } as never);
    const review = async (body: unknown, cfg = unreadConfig()) => {
      const { res, out } = fakeRes();
      await serveTradeApi(post(body), res, "/api/trade/review", cfg, session);
      return { status: out.status, ...JSON.parse(out.body ?? "{}").preview };
    };

    it("refuses a sell by saying the account couldn't be read, never 'you don't hold this'", async () => {
      const preview = await review(ticket);
      expect(preview.status).toBe(200);
      expect(preview.ok).toBe(false);
      expect(preview.refusals).toEqual([ACCOUNT_UNREAD_REFUSAL]);
      expect(preview.refusals.join(" ")).not.toContain("don't hold");
      expect(preview.positionAfter).toBeUndefined();
    });

    it("refuses a priced buy the same way, never 'more than your cash', and claims no cash after", async () => {
      const buy = { participantId: "human-eric", symbol: "NVDA", quantity: 10, action: "buy" };
      const quoting = unreadConfig({
        optionsClientFor: () => ({ getUnderlyingPrice: () => Promise.resolve(232.1) }),
      } as never);
      const preview = await review(buy, quoting);
      expect(preview.status).toBe(200);
      expect(preview.ok).toBe(false);
      expect(preview.refusals).toEqual([ACCOUNT_UNREAD_REFUSAL]);
      expect(preview.refusals.join(" ")).not.toContain("cash —");
      expect(preview.estCashAfter).toBeUndefined();
      expect(preview.warnings.join(" ")).not.toContain("available cash");
    });
  });

  it("reviews a stranger's desk honestly — refused, with the reason rendered", async () => {
    const { res, out } = fakeRes();
    const config = configWith({ resolveOwnerId: () => undefined } as never);
    await serveTradeApi(post(ticket), res, "/api/trade/review", config, session);
    const preview = JSON.parse(out.body ?? "{}").preview;
    expect(preview.ok).toBe(false);
    expect(preview.refusals.join(" ")).toContain("your own account");
  });

  // The exact shape reported live: a session owning BOTH a stamped human account and a
  // `/claim`-linked bot must be able to trade the bot too, not only whichever account
  // `resolveOwnerId`'s single default happens to pick.
  it("trades a second owned account, not just the session's single default", async () => {
    const sauron = { ...snapshot, id: "sauron", displayName: "Sauron", kind: "bot" as const };
    const seen: unknown[] = [];
    const config = configWith({
      hub: {
        getState: () => ({ generatedAt: "t", participants: [snapshot, sauron], collisions: [] }),
      },
      // Simulates the old bug's single default — always "human-eric" regardless of the target.
      resolveOwnerId: () => "human-eric",
      resolveOwnerIds: () => ["human-eric", "sauron"],
      submitTrade: (request: unknown, requesterId: unknown) => {
        seen.push(request, requesterId);
        return Promise.resolve({ ok: true, orderId: "o1", status: "accepted", symbol: "AAPL" });
      },
    } as never);
    const { res, out } = fakeRes();
    await serveTradeApi(
      post({ ...ticket, participantId: "sauron" }),
      res,
      "/api/trade/submit",
      config,
      session,
    );
    expect(JSON.parse(out.body ?? "{}").ok).toBe(true);
    expect(seen[1]).toBe("sauron");
  });

  it("passes submit to the execution seam with the SESSION identity, not the body's claim", async () => {
    const seen: unknown[] = [];
    const config = configWith({
      submitTrade: (request: unknown, requesterId: unknown) => {
        seen.push(request, requesterId);
        return Promise.resolve({ ok: true, orderId: "o1", status: "accepted", symbol: "AAPL" });
      },
    } as never);
    const { res, out } = fakeRes();
    await serveTradeApi(post(ticket), res, "/api/trade/submit", config, session);
    expect(JSON.parse(out.body ?? "{}").ok).toBe(true);
    expect(seen[1]).toBe("human-eric");
  });

  it("passes the buy a sell closes (#5967) through, and drops a malformed one or one on a buy", async () => {
    const seen: Record<string, unknown>[] = [];
    const config = configWith({
      submitTrade: (request: Record<string, unknown>) => {
        seen.push(request);
        return Promise.resolve({ ok: true, orderId: "o1", status: "accepted", symbol: "AAPL" });
      },
    } as never);
    const buyId = "61e69015-8549-4bfd-b9c3-01e75843f47d";
    for (const body of [
      { ...ticket, closesEntryOrderId: buyId },
      { ...ticket, closesEntryOrderId: "not an id!" },
      { ...ticket, closesEntryOrderId: 42 },
      { ...ticket, action: "buy", closesEntryOrderId: buyId },
    ]) {
      await serveTradeApi(post(body), fakeRes().res, "/api/trade/submit", config, session);
    }
    expect(seen.map((request) => request.closesEntryOrderId)).toEqual([
      buyId,
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("says plainly when no execution seam is wired", async () => {
    const { res, out } = fakeRes();
    const config = configWith();
    await serveTradeApi(post(ticket), res, "/api/trade/submit", config, session);
    const body = JSON.parse(out.body ?? "{}");
    expect(body.ok).toBe(false);
    expect(body.refusals.join(" ")).toContain("isn't wired");
  });

  // The message gate (#1119, lowered 2026-09-03): a BUY opens a position and is refused while the
  // gate holds; a SELL is an exit and never is.
  const gated = {
    progression: {
      view: () =>
        Promise.resolve({ wheels: true, unlocked: new Set(), ladderGate: "first-message" }),
    },
  } as unknown as Partial<DashboardServerConfig>;

  it("prepends the message-gate refusal to a gated buy's review", async () => {
    const { res, out } = fakeRes();
    await serveTradeApi(
      post({ ...ticket, action: "buy" }),
      res,
      "/api/trade/review",
      configWith(gated),
      session,
    );
    const body = JSON.parse(out.body ?? "{}");
    expect(body.preview.ok).toBe(false);
    expect(body.preview.refusals[0]).toContain("hello to Moneypenny");
  });

  it("refuses a gated buy at submit before the seam sees it", async () => {
    const { res, out } = fakeRes();
    let seen = 0;
    await serveTradeApi(
      post({ ...ticket, action: "buy" }),
      res,
      "/api/trade/submit",
      configWith({
        ...gated,
        submitTrade: () => {
          seen++;
          return Promise.resolve({ ok: true, orderId: "x", status: "accepted", symbol: "AAPL" });
        },
      } as unknown as Partial<DashboardServerConfig>),
      session,
    );
    expect(JSON.parse(out.body ?? "{}").ok).toBe(false);
    expect(seen).toBe(0);
  });

  it("leaves a sell outside the FEEDBACK gate specifically — an exit is never gated", async () => {
    const { res, out } = fakeRes();
    // Distinct from the ladder-lock spec below: this fixture's `unlocked: new Set()` also locks
    // 102 on the ladder, so the sell is refused — just never with the Moneypenny sentence.
    await serveTradeApi(post(ticket), res, "/api/trade/review", configWith(gated), session);
    const body = JSON.parse(out.body ?? "{}");
    expect(body.preview.refusals.some((r: string) => r.includes("Moneypenny"))).toBe(false);
  });

  // The per-rung ladder lock (2026-09-06 fix, #1671): 101/102 were never checked here at all, so
  // 102 opened a fully working sell ticket before 101 was ever earned — the bug the milestone
  // rail's own visibility surfaced. Same doctrine as the options ticket, now mirrored here.
  const locked102 = {
    progression: {
      view: () => Promise.resolve({ wheels: true, unlocked: new Set(["101"]) }),
    },
  } as unknown as Partial<DashboardServerConfig>;

  it("refuses a sell on the ladder lock before 101 is earned, naming what opens it", async () => {
    const { res, out } = fakeRes();
    await serveTradeApi(post(ticket), res, "/api/trade/review", configWith(locked102), session);
    const body = JSON.parse(out.body ?? "{}");
    expect(body.preview.ok).toBe(false);
    expect(body.preview.refusals[0]).toContain("course 102 hasn't been unlocked");
    expect(body.preview.refusals[0]).toContain("101");
  });

  it("refuses the same sell at submit before the seam sees it", async () => {
    const { res, out } = fakeRes();
    let seen = 0;
    await serveTradeApi(
      post(ticket),
      res,
      "/api/trade/submit",
      configWith({
        ...locked102,
        submitTrade: () => {
          seen++;
          return Promise.resolve({ ok: true, orderId: "x", status: "accepted", symbol: "AAPL" });
        },
      } as unknown as Partial<DashboardServerConfig>),
      session,
    );
    expect(JSON.parse(out.body ?? "{}").ok).toBe(false);
    expect(seen).toBe(0);
  });

  it("never refuses a buy once 101 is the open rung", async () => {
    // Whether 101 itself can ever be locked is `unlockedCodes`'s own invariant (domain-level,
    // covered by progression.spec.ts) — this proves only that THIS route defers to it correctly
    // rather than refusing a buy the real server would never mark locked.
    const { res, out } = fakeRes();
    const cfg = configWith({
      progression: { view: () => Promise.resolve({ wheels: true, unlocked: new Set(["101"]) }) },
    } as unknown as Partial<DashboardServerConfig>);
    await serveTradeApi(post({ ...ticket, action: "buy" }), res, "/api/trade/review", cfg, session);
    const body = JSON.parse(out.body ?? "{}");
    expect(body.preview.refusals.some((r: string) => r.includes("hasn't been unlocked"))).toBe(
      false,
    );
  });

  it("leaves an unlocked sell alone", async () => {
    const { res, out } = fakeRes();
    const cfg = configWith({
      progression: {
        view: () => Promise.resolve({ wheels: true, unlocked: new Set(["101", "102"]) }),
      },
    } as unknown as Partial<DashboardServerConfig>);
    await serveTradeApi(post(ticket), res, "/api/trade/review", cfg, session);
    expect(JSON.parse(out.body ?? "{}").preview.ok).toBe(true);
  });
});
