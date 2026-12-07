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
      hub: { getState: () => ({ participants: [{ id: "human-1" }, { id: "human-2" }] }) },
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
