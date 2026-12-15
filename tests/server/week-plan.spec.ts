import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import type { JsonResponse } from "../../src/http/fetch-json.js";
import type { DashboardServerConfig } from "../../src/server/dashboard-server-config.js";
import {
  createWeekPlanGithub,
  guardedMoves,
  movesFor,
  parseRecordMarker,
  pickedCards,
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

describe("the moves: the lanes' own signals, from the issue's labels now", () => {
  it("writes only cards whose pick differs from Claude's", () => {
    const picks = { "1": "first", "2": "later", "3": "later", "999": "first" } as const;
    expect(pickedCards(PLAN, picks).map((c) => c.item.number)).toEqual([2]);
  });
  it("adds only what is missing and removes only what is on", () => {
    expect(movesFor("first", ["P2", "bug"])).toEqual({ add: ["P1", "ready"], remove: ["P2"] });
    expect(movesFor("week", ["ready"])).toEqual({ add: [], remove: [] });
    expect(movesFor("later", ["P0", "ready"])).toEqual({ add: ["P3"], remove: ["P0"] });
  });
  it("never readies a plan, nor a body that would wake the @claude lane", () => {
    const plan = guardedMoves("first", { labels: [{ name: "plan" }], body: "" });
    expect(plan).toMatchObject({ add: ["P1"], held: "a plan: ready it on its issue" });
    const lane = guardedMoves("week", { labels: [], body: "hey @claude build this" });
    expect(lane).toMatchObject({ add: [], held: "its body would wake the @claude lane" });
    expect(guardedMoves("later", { labels: [{ name: "plan" }], body: "@claude" })).toEqual({
      add: ["P3"],
      remove: [],
    });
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
    const forged = recordMarker({ ...lock, quietUntil: "2099-01-01" });
    expect(parseRecordMarker(`${forged}\n${marker}`, PLAN.week)?.quietUntil).toBeNull();
    expect(parseRecordMarker(marker.replace('"note"', '"nope"'), PLAN.week)).toBeNull();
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
  const config = { token: "t", repo: "o/r", recordIssue: 9512 };
  const appComment = (body: string, login = "ejclark", association = "OWNER") => ({
    body: `${body}\n_Posted by the app · [Claude Code](https://claude.com/claude-code)_`,
    created_at: "2026-12-15T03:00:00Z",
    html_url: "https://x/c",
    user: { login },
    author_association: association,
  });
  const lockOf = (over = {}) => ({
    week: PLAN.week,
    picks: {},
    note: "",
    quietUntil: null,
    ...over,
  });

  it("reads each picked card first, applies its moves, then posts one footed record", async () => {
    const { calls, doFetch } = fakeGithub((c) => {
      if (c.method === "GET" && c.url.includes("/issues/9512/comments"))
        return { status: 200, body: [] };
      if (c.method === "GET")
        return {
          status: 200,
          body: { state: "open", labels: [{ name: "P1" }, { name: "ready" }], body: "" },
        };
      if (c.url.endsWith("/comments"))
        return { status: 201, body: { created_at: "t", html_url: "u" } };
      return { status: 200, body: [] };
    });
    const result = await createWeekPlanGithub(config, doFetch).lock(
      PLAN,
      lockOf({ picks: { "1": "first", "2": "later" }, note: "Ship it, @someone <!-- x" }),
    );
    expect(result.ok).toBe(true);
    const writes = calls.filter((c) => c.method !== "GET" && c.url.includes("/labels"));
    expect(writes.map((c) => [c.method, c.url.replace(/.*issues\//, "")])).toEqual([
      ["POST", "2/labels"],
      ["DELETE", "2/labels/P1"],
    ]);
    const posted = String((calls.at(-1)?.body as { body: string } | undefined)?.body);
    expect(posted).toContain("[Claude Code](https://claude");
    expect(posted).not.toContain("@someone");
    expect(posted.split("<!--")).toHaveLength(2);
  });

  it("refuses a second lock-in for the week, and one it couldn't check", async () => {
    const marker = recordMarker(lockOf());
    const done = fakeGithub(() => ({ status: 200, body: [appComment(marker)] }));
    expect(await createWeekPlanGithub(config, done.doFetch).lock(PLAN, lockOf())).toMatchObject({
      ok: false,
    });
    expect(done.calls.every((c) => c.method === "GET")).toBe(true);
    const down = fakeGithub(() => ({ status: 502, body: null }));
    expect(await createWeekPlanGithub(config, down.doFetch).lock(PLAN, lockOf())).toMatchObject({
      ok: false,
    });
  });

  it("reads back only the app's own record, never a stranger's typed marker", async () => {
    const marker = recordMarker(lockOf({ note: "n" }));
    const mine = fakeGithub(() => ({ status: 200, body: [appComment(marker)] }));
    expect(await createWeekPlanGithub(config, mine.doFetch).readRecord(PLAN.week)).toMatchObject({
      note: "n",
    });
    const stranger = fakeGithub(() => ({
      status: 200,
      body: [appComment(marker, "rando", "NONE")],
    }));
    expect(await createWeekPlanGithub(config, stranger.doFetch).readRecord(PLAN.week)).toBeNull();
    const down = fakeGithub(() => ({ status: 502, body: null }));
    expect(await createWeekPlanGithub(config, down.doFetch).readRecord(PLAN.week)).toBeUndefined();
  });

  it("refuses a lock for another week", async () => {
    const { doFetch, calls } = fakeGithub(() => ({ status: 200, body: [] }));
    expect(
      (await createWeekPlanGithub(config, doFetch).lock(PLAN, lockOf({ week: "2026-12-08" }))).ok,
    ).toBe(false);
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
  it("fails closed: with no sign-in configured, nothing locks", async () => {
    const config = {
      weekPlan: { readPlan: () => PLAN, lock: () => Promise.reject(new Error("no")) },
    };
    const { res, out } = fakeRes();
    await serveWeekPlanApi(
      post({ week: PLAN.week }),
      res,
      "/api/week-plan",
      config as never,
      undefined,
    );
    expect(out.status).toBe(403);
  });
  it("ignores other paths", async () => {
    const { res } = fakeRes();
    expect(
      await serveWeekPlanApi(get(), res, "/api/join", configWith({ readPlan: () => PLAN }), owner),
    ).toBe(false);
  });
});
