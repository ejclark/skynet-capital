import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { TRADE_TYPES } from "../../src/domain/trade-types.js";
import type { DashboardServerConfig } from "../../src/server/dashboard-server-config.js";
import { servePlaysApi } from "../../src/server/plays-api-routes.js";

/**
 * The catalog-and-ladder endpoint: the six plays ship verbatim with the VIEWER's locked state
 * (a locked rung names the one that opens it), and the wheels toggle writes only the session's
 * own record.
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

const get = (): IncomingMessage => ({ method: "GET", headers: {} }) as unknown as IncomingMessage;

const ann = { email: "ann@x.com" } as never;

function config(overrides: Record<string, unknown> = {}): DashboardServerConfig {
  return {
    auth: {},
    resolveOwnerId: (email: string) => (email === "ann@x.com" ? "human-ann" : undefined),
    ...overrides,
  } as unknown as DashboardServerConfig;
}

describe("servePlaysApi plays", () => {
  it("behaves as wheels-off when no progression service is wired — nothing restricted", async () => {
    const { res, out } = fakeRes();
    await servePlaysApi(get(), res, "/api/trade/plays", config(), ann);
    const body = JSON.parse(out.body ?? "{}");
    expect(body.wheels).toBe(false);
    expect(body.plays).toHaveLength(8);
    expect(body.plays.every((p: { locked: boolean }) => !p.locked)).toBe(true);
  });

  it("locks the un-earned rungs with wheels on, each naming the rung that opens it", async () => {
    const cfg = config({
      progression: {
        view: () =>
          Promise.resolve({
            wheels: true,
            unlocked: new Set(["101", "102"]),
            nextUp: "201",
            earnedByCode: new Map([["101", { code: "101", orderId: "o-1" }]]),
          }),
      },
    });
    const { res, out } = fakeRes();
    await servePlaysApi(get(), res, "/api/trade/plays", cfg, ann);
    const body = JSON.parse(out.body ?? "{}");
    expect(body.wheels).toBe(true);
    expect(body.nextUp).toBe("201");
    const play = (code: string) =>
      body.plays.find((p: { code: string }) => p.code === code) as {
        locked: boolean;
        earned: boolean;
        opensAfter?: { code: string };
      };
    expect(play("101").locked).toBe(false);
    expect(play("201").locked).toBe(true);
    expect(play("201").opensAfter?.code).toBe("102");
    expect(play("302").opensAfter?.code).toBe("301");
    // The ladder extension (#1671): 401/501 name their own predecessor exactly like every
    // other rung — nothing about them is special-cased in `servePlays`.
    expect(play("401").locked).toBe(true);
    expect(play("401").opensAfter?.code).toBe("302");
    expect(play("501").locked).toBe(true);
    expect(play("501").opensAfter?.code).toBe("401");
    // The ticket shows the server's own refusal sentence (#469); an open rung carries none.
    expect((play("201") as { lockedReason?: string }).lockedReason).toContain("first filled 102");
    expect((play("101") as { lockedReason?: string }).lockedReason).toBeUndefined();
    // The rail's ✓ is the server's word (#1461): a fill earned 101; 102 is open but not earned.
    expect(play("101").earned).toBe(true);
    expect(play("102").earned).toBe(false);
    expect(play("201").earned).toBe(false);
  });

  it("opens 401 for practice once 302 is earned, but 501 stays shut until 401 gets a real fill", async () => {
    // No execution path exists yet for either rung (#1671) — 401 can OPEN (its predecessor, 302,
    // is earned) without ever being EARNABLE, and 501 stays locked behind it either way.
    const cfg = config({
      progression: {
        view: () =>
          Promise.resolve({
            wheels: true,
            unlocked: new Set(["101", "102", "201", "202", "301", "302", "401"]),
            nextUp: "401",
            earnedByCode: new Map(
              ["101", "102", "201", "202", "301", "302"].map((code) => [
                code,
                { code, orderId: `o-${code}` },
              ]),
            ),
          }),
      },
    });
    const { res, out } = fakeRes();
    await servePlaysApi(get(), res, "/api/trade/plays", cfg, ann);
    const body = JSON.parse(out.body ?? "{}");
    const play = (code: string) =>
      body.plays.find((p: { code: string }) => p.code === code) as {
        locked: boolean;
        earned: boolean;
        opensAfter?: { code: string };
      };
    expect(play("401").locked).toBe(false);
    expect(play("401").earned).toBe(false);
    expect(play("501").locked).toBe(true);
    expect(play("501").opensAfter?.code).toBe("401");
  });

  it("earns nothing when no progression is wired — the rail draws no ✓ it cannot prove", async () => {
    const { res, out } = fakeRes();
    await servePlaysApi(get(), res, "/api/trade/plays", config(), ann);
    const body = JSON.parse(out.body ?? "{}");
    expect(body.plays.every((p: { earned: boolean }) => p.earned === false)).toBe(true);
  });
});

describe("servePlaysApi wheels", () => {
  it("writes the SESSION's own preference and echoes the new state, once the ladder is earned", async () => {
    const calls: unknown[][] = [];
    const cfg = config({
      progression: {
        // A fully earned ladder: every rung filled, so nothing is left for the wheels to guard.
        view: () =>
          Promise.resolve({
            wheels: true,
            unlocked: new Set(TRADE_TYPES.map((t) => t.code)),
            earnedByCode: new Map(TRADE_TYPES.map((t) => [t.code, { code: t.code }])),
          }),
        setWheels: (id: string, wheels: boolean) => {
          calls.push([id, wheels]);
          return Promise.resolve();
        },
      },
    });
    const { res, out } = fakeRes();
    await servePlaysApi(post({ wheels: false }), res, "/api/trade/wheels", cfg, ann);
    expect(calls).toEqual([["human-ann", false]]);
    expect(JSON.parse(out.body ?? "{}")).toEqual({ ok: true, wheels: false });
  });

  it("always allows flipping wheels ON, without consulting progression", async () => {
    const calls: unknown[][] = [];
    const cfg = config({
      progression: {
        view: () => Promise.reject(new Error("must not be called for an on-flip")),
        setWheels: (id: string, wheels: boolean) => {
          calls.push([id, wheels]);
          return Promise.resolve();
        },
      },
    });
    const { res, out } = fakeRes();
    await servePlaysApi(post({ wheels: true }), res, "/api/trade/wheels", cfg, ann);
    expect(calls).toEqual([["human-ann", true]]);
    expect(JSON.parse(out.body ?? "{}")).toEqual({ ok: true, wheels: true });
  });

  it("refuses a self-serve flip to off while any rung is still unearned (#1671 decision 1)", async () => {
    const calls: unknown[] = [];
    const cfg = config({
      progression: {
        view: () =>
          Promise.resolve({
            wheels: true,
            unlocked: new Set(["101", "102"]),
            earnedByCode: new Map([["101", { code: "101" }]]),
            nextUp: "102",
          }),
        setWheels: (id: string) => {
          calls.push(id);
          return Promise.resolve();
        },
      },
    });
    const { res, out } = fakeRes();
    await servePlaysApi(post({ wheels: false }), res, "/api/trade/wheels", cfg, ann);
    const body = JSON.parse(out.body ?? "{}");
    expect(body.ok).toBe(false);
    expect(body.error).toContain("102");
    expect(calls).toEqual([]);
  });

  // The 2026-12 ladder bypass: the early-exit check read `nextUp`, which is ABSENT while the
  // onboarding gate holds (nothing is next until the member says hello) — so the one member the
  // gate exists for could switch the whole ladder off with a direct POST.
  it("refuses a flip to off while the onboarding gate holds, even with no next rung named", async () => {
    const calls: unknown[] = [];
    const cfg = config({
      progression: {
        view: () =>
          Promise.resolve({
            wheels: true,
            unlocked: new Set(),
            earnedByCode: new Map(),
            ladderGate: "first-message",
          }),
        setWheels: (id: string) => {
          calls.push(id);
          return Promise.resolve();
        },
      },
    });
    const { res, out } = fakeRes();
    await servePlaysApi(post({ wheels: false }), res, "/api/trade/wheels", cfg, ann);
    const body = JSON.parse(out.body ?? "{}");
    expect(body.ok).toBe(false);
    expect(body.error).toContain("Moneypenny");
    expect(calls).toEqual([]);
  });

  it("tells an unlinked session honestly instead of writing anywhere", async () => {
    const calls: unknown[] = [];
    const cfg = config({
      progression: {
        setWheels: (id: string) => {
          calls.push(id);
          return Promise.resolve();
        },
      },
    });
    const { res, out } = fakeRes();
    await servePlaysApi(post({ wheels: true }), res, "/api/trade/wheels", cfg, {
      email: "stranger@x.com",
    } as never);
    expect(JSON.parse(out.body ?? "{}").error).toContain("isn't linked to a desk yet");
    expect(calls).toEqual([]);
  });

  it("400s a body that isn't a boolean rather than coercing it", async () => {
    const { res, out } = fakeRes();
    await servePlaysApi(post({ wheels: "on" }), res, "/api/trade/wheels", config(), ann);
    expect(out.status).toBe(400);
  });

  it("carries the message gate and withholds the per-rung 'opens after' while it holds", async () => {
    const { res, out } = fakeRes();
    await servePlaysApi(
      get(),
      res,
      "/api/trade/plays",
      config({
        progression: {
          view: () =>
            Promise.resolve({ wheels: true, unlocked: new Set(), ladderGate: "first-message" }),
        },
      }),
      ann,
    );
    const body = JSON.parse(out.body ?? "{}");
    expect(body.gate.reason).toBe("first-message");
    expect(body.gate.note).toContain("hello to Moneypenny");
    expect(body.plays.every((p: { locked: boolean }) => p.locked)).toBe(true);
    expect(body.plays.some((p: { opensAfter?: unknown }) => p.opensAfter)).toBe(false);
    // …and every locked rung's reason is the one the server refuses with (#469): saying hello,
    // except a sell (102) — an exit the gate never holds, so it names the rung below instead.
    const reasons = body.plays as { code: string; lockedReason?: string }[];
    for (const p of reasons.filter((r) => r.code !== "102")) {
      expect(p.lockedReason).toContain("hello to Moneypenny");
    }
    expect(reasons.find((r) => r.code === "102")?.lockedReason).toContain("first filled 101");
  });
});

describe("servePlaysApi plays — the exit-at-entry setting (#8249)", () => {
  const read = async (cfg: DashboardServerConfig, session: unknown) => {
    const { res, out } = fakeRes();
    await servePlaysApi(get(), res, "/api/trade/plays", cfg, session as never);
    return JSON.parse(out.body ?? "{}");
  };

  it("says nothing about it with the setting as committed (off) — the answer is as before", async () => {
    expect(await read(config(), ann)).not.toHaveProperty("exitAtEntry");
  });

  it("says so for a session the setting admits, and only that session", async () => {
    const owner = config({ exitAtEntry: "owner", isOwnerEmail: (e: string) => e === "ann@x.com" });
    expect((await read(owner, ann)).exitAtEntry).toBe(true);
    expect(await read(owner, { email: "bo@x.com" })).not.toHaveProperty("exitAtEntry");
    expect(await read(config({ exitAtEntry: "members" }), undefined)).not.toHaveProperty(
      "exitAtEntry",
    );
  });
});
