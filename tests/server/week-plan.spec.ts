import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import type { JsonResponse } from "../../src/http/fetch-json.js";
import type { DashboardServerConfig } from "../../src/server/dashboard-server-config.js";
import {
  createWeekPlanGithub,
  movesFor,
  parseRecordMarker,
  planMoves,
  recordBody,
  recordMarker,
  type WeekPlan,
  type WeekPlanItem,
  type WeekPlanService,
} from "../../src/server/week-plan.js";
import { parseWeekLock, serveWeekPlanApi } from "../../src/server/week-plan-api-routes.js";

/**
 * The weekly planning page (#8677; Eric, 2026-12-15). Load-bearing: a card left on Claude's pick
 * writes nothing, so an unopened or untouched week changes no label; a pick moves only the lanes'
 * own signals (`ready`, a hand `P1`/`P3`); only the plan's own issues can be touched; his note
 * can't break out of the record's marker; and only the owner reads or locks.
 */

const item = (number: number, over: Partial<WeekPlanItem> = {}): WeekPlanItem => ({
  number,
  title: `Build ${number}`,
  kind: "Bug",
  cls: "P1",
  ready: true,
  readyDays: 2,
  why: "a bug",
  suggestion: "week",
  reason: "Ready now.",
  ...over,
});

const PLAN: WeekPlan = {
  week: "2026-12-15",
  startsAt: "2026-12-15T05:00:00.000Z",
  endsAt: "2026-12-22T05:00:00.000Z",
  generatedAt: "2026-12-15T02:00:00.000Z",
  lastWeek: null,
  calls: [],
  callsTotal: 0,
  queue: { total: 3, ready: 2 },
  items: [
    item(1, { cls: "P0", suggestion: "first" }),
    item(2),
    item(3, { ready: false, suggestion: "later", readyDays: null }),
  ],
};

describe("movesFor: the lanes' own signals, and nothing for an untouched card", () => {
  it("writes nothing when the pick is Claude's suggestion", () => {
    for (const i of PLAN.items) expect(movesFor(i, i.suggestion)).toBeNull();
  });
  it("First on a card not yet ready adds P1 and ready, and clears a lower hand priority", () => {
    expect(movesFor(PLAN.items[2] as WeekPlanItem, "first")).toEqual({
      add: ["P1", "ready"],
      remove: ["P2", "P3"],
    });
  });
  it("This week readies an unready card; Later is a drag to P3 (rank.mjs)", () => {
    expect(movesFor(PLAN.items[2] as WeekPlanItem, "week")).toEqual({ add: ["ready"], remove: [] });
    expect(movesFor(PLAN.items[1] as WeekPlanItem, "later")).toEqual({
      add: ["P3"],
      remove: ["P1", "P2"],
    });
  });
  it("never moves an issue the plan does not list", () => {
    expect(planMoves(PLAN, { "999": "first", "2": "later" }).map((m) => m.number)).toEqual([2]);
  });
});

describe("the record marker", () => {
  it("round-trips the lock, and a note can't close the HTML comment", () => {
    const lock = {
      week: PLAN.week,
      picks: { "2": "later" as const },
      note: "x --> <b>y</b> --",
      quietUntil: null,
    };
    const marker = recordMarker(lock);
    expect(marker.slice(4, -4)).not.toContain("-->");
    expect(parseRecordMarker(`hello\n${marker}`, PLAN.week)).toEqual(lock);
    expect(parseRecordMarker(marker, "2026-12-08")).toBeNull();
  });
  it("says so in words when no label moved", () => {
    const body = recordBody(PLAN, { week: PLAN.week, picks: {}, note: "", quietUntil: null }, []);
    expect(body).toContain("no label moved");
  });
});

type Call = { method: string; url: string; body?: unknown };
function fakeGithub(answers: (c: Call) => JsonResponse) {
  const calls: Call[] = [];
  const doFetch = ((method: string, url: string, _h: unknown, body?: unknown) => {
    const call = { method, url, body };
    calls.push(call);
    return Promise.resolve(answers(call));
  }) as never;
  return { calls, doFetch };
}

describe("createWeekPlanGithub", () => {
  const config = { token: "t", repo: "o/r", recordIssue: 8677 };
  it("applies only the changed picks, then posts one record comment", async () => {
    const { calls, doFetch } = fakeGithub((c) =>
      c.method === "POST" && c.url.endsWith("/comments")
        ? { status: 201, body: { created_at: "2026-12-15T03:00:00Z", html_url: "https://x/c" } }
        : { status: c.method === "DELETE" ? 404 : 200, body: [] },
    );
    const gh = createWeekPlanGithub(config, doFetch);
    const result = await gh.lock(PLAN, {
      week: PLAN.week,
      picks: { "1": "first", "2": "later", "3": "later" },
      note: "Ship the filing fixes.",
      quietUntil: "2026-12-22",
    });
    expect(result.ok).toBe(true);
    const labelCalls = calls.filter((c) => c.url.includes("/labels"));
    expect(labelCalls.every((c) => c.url.includes("/issues/2/"))).toBe(true);
    expect(labelCalls[0]).toMatchObject({ method: "POST", body: { labels: ["P3"] } });
    const posted = calls.find(
      (c) => c.url.endsWith("/issues/8677/comments") && c.method === "POST",
    );
    expect(String((posted?.body as { body: string } | undefined)?.body)).toContain(
      "> Ship the filing fixes.",
    );
  });
  it("reads the newest record for the week back, and a failed read is undefined, never 'none'", async () => {
    const marker = recordMarker({ week: PLAN.week, picks: {}, note: "n", quietUntil: null });
    const ok = fakeGithub(() => ({
      status: 200,
      body: [{ body: marker, created_at: "t", html_url: "u" }],
    }));
    expect(await createWeekPlanGithub(config, ok.doFetch).readRecord(PLAN.week)).toMatchObject({
      note: "n",
      url: "u",
    });
    const down = fakeGithub(() => ({ status: 502, body: null }));
    expect(await createWeekPlanGithub(config, down.doFetch).readRecord(PLAN.week)).toBeUndefined();
  });
  it("refuses a lock for another week", async () => {
    const { doFetch, calls } = fakeGithub(() => ({ status: 200, body: [] }));
    const result = await createWeekPlanGithub(config, doFetch).lock(PLAN, {
      week: "2026-12-08",
      picks: {},
      note: "",
      quietUntil: null,
    });
    expect(result.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });
});

describe("parseWeekLock", () => {
  const raw = (o: Record<string, unknown>) => JSON.stringify({ week: PLAN.week, ...o });
  it("keeps only the plan's issues and refuses an unknown pick", () => {
    expect(parseWeekLock(raw({ picks: { "2": "later", "999": "first" } }), PLAN)?.picks).toEqual({
      "2": "later",
    });
    expect(parseWeekLock(raw({ picks: { "2": "ship-it" } }), PLAN)).toBeUndefined();
  });
  it("takes a quiet-until day only inside the week or the one after", () => {
    expect(parseWeekLock(raw({ quietUntil: "2026-12-22" }), PLAN)?.quietUntil).toBe("2026-12-22");
    expect(parseWeekLock(raw({ quietUntil: "2027-03-01" }), PLAN)).toBeUndefined();
    expect(parseWeekLock(raw({ week: "2026-12-08" }), PLAN)).toBeUndefined();
  });
});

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
const get = () => ({ method: "GET", headers: {} }) as unknown as IncomingMessage;
function post(body: unknown): IncomingMessage {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]) as unknown as IncomingMessage;
  req.method = "POST";
  req.headers = { "content-type": "application/json" };
  return req;
}
const owner = { email: "Eric@Example.com" } as never;
const member = { email: "member@example.com" } as never;

function configWith(weekPlan: WeekPlanService): DashboardServerConfig {
  return {
    auth: { providerIds: ["google"] },
    isOwnerEmail: (e: string) => e === "eric@example.com",
    weekPlan,
  } as unknown as DashboardServerConfig;
}

describe("serveWeekPlanApi", () => {
  it("is the owner's page: a visitor gets 401, a member 403", async () => {
    const config = configWith({ readPlan: () => PLAN });
    const a = fakeRes();
    await serveWeekPlanApi(get(), a.res, "/api/week-plan", config, undefined);
    expect(a.out.status).toBe(401);
    const b = fakeRes();
    await serveWeekPlanApi(get(), b.res, "/api/week-plan", config, member);
    expect(b.out.status).toBe(403);
  });
  it("serves the plan and says a lock-in can't write without the token", async () => {
    const { res, out } = fakeRes();
    await serveWeekPlanApi(
      get(),
      res,
      "/api/week-plan",
      configWith({ readPlan: () => PLAN }),
      owner,
    );
    expect(out.status).toBe(200);
    expect(JSON.parse(out.body ?? "{}")).toMatchObject({ canLock: false, record: null });
    const locked = fakeRes();
    await serveWeekPlanApi(
      post({ week: PLAN.week }),
      locked.res,
      "/api/week-plan",
      configWith({ readPlan: () => PLAN }),
      owner,
    );
    expect(locked.out.status).toBe(503);
  });
  it("hands the gated lock to the service, and a bad shape never reaches it", async () => {
    const seen: unknown[] = [];
    const service: WeekPlanService = {
      readPlan: () => PLAN,
      lock: (_p, lock) => {
        seen.push(lock);
        return Promise.resolve({
          ok: true,
          moves: [],
          record: { ...lock, lockedAt: "t", url: "u" },
        });
      },
    };
    const bad = fakeRes();
    await serveWeekPlanApi(
      post({ week: PLAN.week, picks: { "2": "nope" } }),
      bad.res,
      "/api/week-plan",
      configWith(service),
      owner,
    );
    expect(bad.out.status).toBe(400);
    const good = fakeRes();
    await serveWeekPlanApi(
      post({ week: PLAN.week, picks: { "2": "later" } }),
      good.res,
      "/api/week-plan",
      configWith(service),
      owner,
    );
    expect(good.out.status).toBe(200);
    expect(seen).toEqual([
      { week: PLAN.week, picks: { "2": "later" }, note: "", quietUntil: null },
    ]);
  });
  it("ignores other paths", async () => {
    const { res } = fakeRes();
    expect(
      await serveWeekPlanApi(get(), res, "/api/join", configWith({ readPlan: () => PLAN }), owner),
    ).toBe(false);
  });
});
