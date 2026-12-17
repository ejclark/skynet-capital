import { readdirSync, readFileSync, statSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { isReactionSymbol, tallyReactions } from "../../src/domain/position-reactions.js";
import type { DashboardServerConfig } from "../../src/server/dashboard-server-config.js";
import { servePositionReactionsApi } from "../../src/server/position-reactions-routes.js";
import {
  MAX_REACTION_SYMBOLS_PER_ACCOUNT,
  MAX_REACTIONS_PER_MEMBER_PER_ACCOUNT,
  MAX_REACTORS_PER_POSITION,
  PositionReactionsStore,
  parsePositionReactionsState,
} from "../../src/server/position-reactions-store.js";

/**
 * Reactions on positions (#7820 slice A): WHEN a signed-in member taps a reaction on a league
 * mate's position, the server SHALL keep one reaction per member per position (a new pick replaces
 * theirs; null takes it back) and SHALL answer each viewer with counts and their own pick only. It
 * SHALL refuse an account outside the league, a symbol that isn't one and a kind outside the four;
 * with no session the route SHALL not exist; and no trading code SHALL read the store.
 */

describe("tallyReactions", () => {
  it("counts each kind and keeps only the viewer's own pick", () => {
    const byMember = { a: "why", b: "why", c: "nice" } as const;
    expect(tallyReactions(byMember, "a")).toEqual({ counts: { why: 2, nice: 1 }, mine: "why" });
    expect(tallyReactions(byMember, "z")).toEqual({ counts: { why: 2, nice: 1 } });
  });
});

describe("isReactionSymbol", () => {
  it("takes a stock, a share class and an OCC option symbol; refuses the rest", () => {
    expect(isReactionSymbol("NVDA")).toBe(true);
    expect(isReactionSymbol("BRK.B")).toBe(true);
    expect(isReactionSymbol("NVDA261218C00150000")).toBe(true);
    expect(isReactionSymbol("nvda")).toBe(false);
    expect(isReactionSymbol("NV DA")).toBe(false);
    expect(isReactionSymbol("")).toBe(false);
    expect(isReactionSymbol(42)).toBe(false);
  });
});

describe("PositionReactionsStore", () => {
  let dir: string;
  let store: PositionReactionsStore;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "reactions-"));
    store = new PositionReactionsStore(join(dir, "position-reactions.json"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("keeps one reaction per member: a new pick replaces it, undefined takes it back", () => {
    store.react("human-1", "NVDA", "m1", "nice");
    store.react("human-1", "NVDA", "m2", "nice");
    store.react("human-1", "NVDA", "m1", "why");
    expect(store.tallies("human-1", "m1")).toEqual({
      NVDA: { counts: { nice: 1, why: 1 }, mine: "why" },
    });
    store.react("human-1", "NVDA", "m1", undefined);
    store.react("human-1", "NVDA", "m2", undefined);
    expect(store.tallies("human-1", "m1")).toEqual({});
  });

  it("keeps accounts apart", () => {
    store.react("human-1", "NVDA", "m1", "smart");
    expect(store.tallies("human-2", "m1")).toEqual({});
  });

  it("refuses a new reactor past the bound, but lets one already there switch", () => {
    for (let i = 0; i < MAX_REACTORS_PER_POSITION; i++)
      store.react("human-1", "NVDA", `m${String(i)}`, "nice");
    expect(store.react("human-1", "NVDA", "late", "nice").ok).toBe(false);
    expect(store.react("human-1", "NVDA", "m0", "why").ok).toBe(true);
  });

  it("caps one member's reactions on one account, so made-up symbols can't lock it", () => {
    for (let i = 0; i < MAX_REACTIONS_PER_MEMBER_PER_ACCOUNT; i++)
      expect(store.react("human-1", `Z${String(i)}`, "griefer", "why").ok).toBe(true);
    expect(store.react("human-1", "ZZZ", "griefer", "why").ok).toBe(false);
    // switching a reaction they already hold still works, and anyone else is unaffected
    expect(store.react("human-1", "Z0", "griefer", "nice").ok).toBe(true);
    expect(store.react("human-1", "ZZZ", "someone", "why").ok).toBe(true);
  });

  // #9062: a reaction on a position that has since closed or expired is never drawn, so it can't be
  // taken back; it must not hold one of the member's 25 slots or one of the account's 300.
  const OPEN = "SPY270115C00600000";
  const expired = (i: number) =>
    `SPY2601${String(10 + (i % 18)).padStart(2, "0")}C00${String(400 + i).padStart(3, "0")}000`;

  it("counts only held positions toward the member's cap, so closed ones never lock it", () => {
    for (let i = 0; i < MAX_REACTIONS_PER_MEMBER_PER_ACCOUNT; i++)
      expect(store.react("bot-1", expired(i), "m1", "nice").ok).toBe(true);
    expect(store.react("bot-1", OPEN, "m1", "smart", new Set([OPEN]))).toEqual({ ok: true });
  });

  it("makes room on a full account by dropping closed positions' reactions first", () => {
    for (let i = 0; i < MAX_REACTION_SYMBOLS_PER_ACCOUNT; i++)
      store.react("bot-1", expired(i), `m${String(Math.floor(i / 25))}`, "nice");
    expect(Object.keys(store.tallies("bot-1", "x"))).toHaveLength(MAX_REACTION_SYMBOLS_PER_ACCOUNT);
    expect(store.react("bot-1", OPEN, "newcomer", "watching", new Set([OPEN]))).toEqual({
      ok: true,
    });
    const left = store.tallies("bot-1", "newcomer");
    expect(left[OPEN]).toEqual({ counts: { watching: 1 }, mine: "watching" });
    expect(Object.keys(left)).toHaveLength(MAX_REACTION_SYMBOLS_PER_ACCOUNT);
  });

  it("keeps a closed position's reaction while there is room, so a re-bought symbol shows it", () => {
    store.react("bot-1", "NVDA", "m1", "nice");
    store.react("bot-1", OPEN, "m2", "why", new Set([OPEN]));
    expect(store.tallies("bot-1", "m1").NVDA).toEqual({ counts: { nice: 1 }, mine: "nice" });
  });

  it("still counts every reaction when the account's holdings are unknown", () => {
    for (let i = 0; i < MAX_REACTIONS_PER_MEMBER_PER_ACCOUNT; i++)
      store.react("bot-1", expired(i), "m1", "nice");
    expect(store.react("bot-1", OPEN, "m1", "smart").ok).toBe(false);
  });

  it("drops a file's junk on read instead of trusting it", () => {
    expect(
      parsePositionReactionsState({
        "human-1": { NVDA: { m1: "nice", m2: "love" }, "bad symbol": { m1: "nice" } },
        "human-2": "nope",
      }),
    ).toEqual({ "human-1": { NVDA: { m1: "nice" } } });
  });
});

interface Answer {
  status?: number;
  body?: string;
}

function fakeRes(): { res: ServerResponse; out: Answer } {
  const out: Answer = {};
  const res = {
    setHeader() {
      return res;
    },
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

function post(body: unknown): IncomingMessage {
  const req = Readable.from([JSON.stringify(body)]) as unknown as IncomingMessage;
  req.method = "POST";
  req.headers = { "content-type": "application/json" };
  req.url = "/api/position-reactions";
  return req;
}

function get(account: string): IncomingMessage {
  const req = Readable.from([""]) as unknown as IncomingMessage;
  req.method = "GET";
  req.headers = {};
  req.url = `/api/position-reactions?account=${account}`;
  return req;
}

const memberA = { email: "member-a@example.com", name: "Member A" } as never;
const memberB = { email: "member-b@example.com", name: "Member B" } as never;
const PATH = "/api/position-reactions";

describe("servePositionReactionsApi", () => {
  let dir: string;
  let store: PositionReactionsStore;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "reactions-route-"));
    store = new PositionReactionsStore(join(dir, "position-reactions.json"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  const config = (over: Record<string, unknown> = {}): DashboardServerConfig =>
    ({
      hub: {
        getState: () => ({
          participants: [
            { id: "human-1", positions: [{ symbol: "NVDA" }] },
            { id: "human-2", positions: [] },
          ],
        }),
      },
      positionReactions: store,
      ...over,
    }) as unknown as DashboardServerConfig;
  const call = async (req: IncomingMessage, who: unknown, cfg = config(), path = PATH) => {
    const { res, out } = fakeRes();
    const handled = await servePositionReactionsApi(req, res, path, cfg, who as never);
    return { handled, status: out.status, json: out.body ? JSON.parse(out.body) : undefined };
  };

  it("does not exist without a session", async () => {
    expect((await call(get("human-1"), undefined)).handled).toBe(false);
    expect((await call(post({}), undefined)).handled).toBe(false);
  });

  it("answers each member with the counts and their own pick, never who reacted", async () => {
    await call(post({ account: "human-1", symbol: "NVDA", kind: "why" }), memberA);
    await call(post({ account: "human-1", symbol: "NVDA", kind: "nice" }), memberB);
    const a = await call(get("human-1"), memberA);
    expect(a.json).toEqual({
      reactions: { NVDA: { counts: { why: 1, nice: 1 }, mine: "why" } },
    });
    expect(JSON.stringify(a.json)).not.toContain("member-");
    const b = await call(get("human-1"), memberB);
    expect(b.json.reactions.NVDA.mine).toBe("nice");
  });

  it("takes a reaction back with null", async () => {
    await call(post({ account: "human-1", symbol: "NVDA", kind: "why" }), memberA);
    const back = await call(post({ account: "human-1", symbol: "NVDA", kind: null }), memberA);
    expect(back.json).toEqual({ ok: true });
    expect((await call(get("human-1"), memberA)).json).toEqual({ reactions: {} });
  });

  it("refuses an account outside the league, a bad symbol and an unknown kind", async () => {
    expect((await call(get("made-up"), memberA)).status).toBe(400);
    const outside = await call(post({ account: "made-up", symbol: "NVDA", kind: "why" }), memberA);
    expect(outside.status).toBe(400);
    const badSymbol = await call(post({ account: "human-1", symbol: "<b>", kind: "why" }), memberA);
    expect(badSymbol.status).toBe(400);
    const badKind = await call(post({ account: "human-1", symbol: "NVDA", kind: "love" }), memberA);
    expect(badKind.status).toBe(400);
    expect(store.tallies("human-1", "x")).toEqual({});
  });

  it("refuses a reaction on the member's own account, whatever the client draws", async () => {
    const cfg = config({
      resolveOwnerIds: (email: string) => (email.startsWith("member-a") ? ["human-1"] : []),
    });
    const own = await call(
      post({ account: "human-1", symbol: "NVDA", kind: "nice" }),
      memberA,
      cfg,
    );
    expect(own.status).toBe(400);
    const mate = await call(
      post({ account: "human-1", symbol: "NVDA", kind: "nice" }),
      memberB,
      cfg,
    );
    expect(mate.json).toEqual({ ok: true });
  });

  it("says plainly when the deployment has no store", async () => {
    const cfg = config({ positionReactions: undefined });
    expect((await call(get("human-1"), memberA, cfg)).json).toEqual({ reactions: {} });
    const write = await call(
      post({ account: "human-1", symbol: "NVDA", kind: "why" }),
      memberA,
      cfg,
    );
    expect(write.json.ok).toBe(false);
  });

  it("counts only the account's held positions, read from the desk (#9062)", async () => {
    const OPEN = "SPY270115C00600000";
    let positions = Array.from({ length: MAX_REACTIONS_PER_MEMBER_PER_ACCOUNT }, (_, i) => ({
      symbol: `SPY2601${String(10 + (i % 18)).padStart(2, "0")}C00${String(400 + i).padStart(3, "0")}000`,
    }));
    const cfg = config({
      hub: { getState: () => ({ participants: [{ id: "bot-1", positions }] }) },
    });
    for (const { symbol } of positions)
      expect(
        (await call(post({ account: "bot-1", symbol, kind: "nice" }), memberA, cfg)).json,
      ).toEqual({ ok: true });
    positions = [{ symbol: OPEN }];
    const tap = await call(post({ account: "bot-1", symbol: OPEN, kind: "smart" }), memberA, cfg);
    expect(tap.json).toEqual({ ok: true });
  });

  it("counts every reaction when the desk's broker read failed, so a hiccup drops nothing", async () => {
    const positions = Array.from({ length: MAX_REACTIONS_PER_MEMBER_PER_ACCOUNT }, (_, i) => ({
      symbol: `Z${String(i)}`,
    }));
    let desk: Record<string, unknown> = { id: "bot-1", positions };
    const cfg = config({ hub: { getState: () => ({ participants: [desk] }) } });
    for (const { symbol } of positions)
      await call(post({ account: "bot-1", symbol, kind: "nice" }), memberA, cfg);
    desk = { id: "bot-1", positions: [], error: "broker read timed out" };
    const tap = await call(post({ account: "bot-1", symbol: "NVDA", kind: "why" }), memberA, cfg);
    expect(tap.json.ok).toBe(false);
    expect(Object.keys(store.tallies("bot-1", "x"))).toHaveLength(positions.length);
  });

  it("leaves every other path alone", async () => {
    expect((await call(get("human-1"), memberA, config(), "/api/bots")).handled).toBe(false);
  });
});

describe("the reactions store's readers", () => {
  const TRADING_CODE = [
    "src/engine",
    "src/autonomous",
    "src/trading",
    "src/playbooks",
    "src/subscriptions",
  ];
  const filesUnder = (root: string): string[] =>
    readdirSync(root).flatMap((name) => {
      const path = join(root, name);
      return statSync(path).isDirectory() ? filesUnder(path) : path.endsWith(".ts") ? [path] : [];
    });

  it("is read by no code that trades, subscribes or runs a bot", () => {
    const readers = [
      ...TRADING_CODE.flatMap(filesUnder),
      "src/server/trade-api-routes.ts",
      "src/server/trade-orders-routes.ts",
    ].filter((file) => /position-reactions/.test(readFileSync(file, "utf8")));
    expect(readers).toEqual([]);
  });
});
