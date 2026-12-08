/**
 * "Told once" means once (#8078). Moneypenny announces a shipped fix for something the member
 * filed (#8005 slice 7), and the server records that she did — the transcript cannot, because
 * the client resends only the last ten lines of one thread, so her announcement ages out within
 * about five exchanges and a new thread never had it. Proven at the route, the way the post-merge
 * audit's repro drove it: the real `serveCompanionApi`, a fake turn that captures the context.
 *
 * EARS lines this spec pins:
 *   - WHEN a turn that carried the announce instruction completes, the server SHALL record the
 *     filings it named, and no later turn — any thread, any length — SHALL carry the instruction
 *     for them again.
 *   - WHILE a fix has been announced, the context SHALL still tell her it shipped, so she can
 *     answer if asked.
 *   - WHEN a turn fails, nothing SHALL be recorded, so the next turn still announces.
 *   - WHEN more fixes are waiting than one reply names, the next turn SHALL name the rest.
 *   - WHEN a turn ends with no reply text, nothing SHALL be recorded as announced (#8211).
 *   - WHEN the member's connection closes before the reply is written, the announcement SHALL NOT
 *     be recorded, and the next turn SHALL still announce (#8211) — proven behind a real
 *     `node:http` server, because only a real socket can drop mid-turn.
 *   - WHEN a plan is reopened and closed as built again, the companion SHALL announce the fix to
 *     the member once more (#9041).
 *   - WHEN GitHub cannot be read, the companion SHALL NOT re-announce a fix it already announced.
 *   - WHEN the record is a bare issue number from before #9041, the fix current now SHALL count as
 *     told, and a later re-close SHALL still be announced.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import {
  createServer,
  type IncomingMessage,
  request,
  type Server,
  type ServerResponse,
} from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import type { CompanionTurn } from "../../src/companion/companion-chat.js";
import type { FeedbackStatus } from "../../src/domain/feedback-status.js";
import { serveCompanionApi } from "../../src/server/companion-routes.js";
import { opaqueMemberId } from "../../src/server/feedback-issue.js";
import type { FeedbackLogEntry } from "../../src/server/feedback-log.js";
import { FixAnnouncementStore } from "../../src/server/fix-announcement-store.js";

const email = `spec-${Math.random().toString(36).slice(2)}@example.com`;
const session = { email, name: "A Member" } as never;
const ANNOUNCE = "open your reply by telling them gladly";

function fakeRes() {
  const res = {
    writeHead: () => res,
    write: () => true,
    end: () => undefined,
    once: () => res,
  } as unknown as ServerResponse;
  return res;
}

function post(body: unknown): IncomingMessage {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]) as unknown as IncomingMessage;
  req.method = "POST";
  req.headers = { "content-type": "application/json" };
  return req;
}

const entry = (issueNumber: number, filedAt: string): FeedbackLogEntry => ({
  uuid: `u${issueNumber}`,
  opaqueMemberId: opaqueMemberId(email),
  issueNumber,
  url: `https://github.com/x/y/issues/${issueNumber}`,
  kind: "idea",
  title: `Filing ${issueNumber}`,
  filedAt,
  match: { row: "U3" },
});

/** Plan 5206's first close as built; the record names the filing, the plan and this time. */
const CLOSED = "2026-11-30T00:00:00Z";
const REOPENED_AND_CLOSED = "2026-12-05T12:00:00Z";
const keyFor = (issue: number, closedAt = CLOSED) => `${issue} plan 5206@${closedAt}`;

const shipped = (numbers: readonly number[]) =>
  Promise.resolve(
    new Map<number, FeedbackStatus>(numbers.map((n) => [n, n === 5206 ? "shipped" : "open"])),
  );

function harness(filings: readonly FeedbackLogEntry[]) {
  const path = join(mkdtempSync(join(tmpdir(), "fix-announced-")), "fix-announcements.json");
  const store = new FixAnnouncementStore(path);
  // Plan 5206 as GitHub reads it right now: its close time when built, absent when open or
  // unreadable (`plan-fix-built.ts` reads both as not built).
  const plan: { closedAt: string | undefined } = { closedAt: CLOSED };
  let fail = false;
  let silent = false;
  const contexts: string[] = [];
  const companion: CompanionTurn = (input, handlers) => {
    contexts.push(input.context ?? "");
    if (fail) handlers.onError("the model is down");
    else {
      // A real reply has text; the announcement is that text, so a silent turn announces nothing.
      if (!silent) handlers.onText("Good news: the fix you asked for shipped.");
      handlers.onDone();
    }
    return Promise.resolve();
  };
  const config = configFor(store, filings, companion, () => plan.closedAt);
  const turn = async (content = "hi") => {
    await serveCompanionApi(
      post({ messages: [{ role: "user", content }] }),
      fakeRes(),
      "/api/companion/chat",
      config,
      session,
    );
    return contexts.at(-1) ?? "";
  };
  return {
    turn,
    store,
    path,
    plan,
    failNext: (on: boolean) => (fail = on),
    silentNext: (on: boolean) => (silent = on),
  };
}

function configFor(
  store: FixAnnouncementStore,
  filings: readonly FeedbackLogEntry[],
  companion: CompanionTurn,
  closedAt: () => string | undefined = () => CLOSED,
) {
  return {
    hub: { getState: () => ({ participants: [] }) },
    companion,
    readFeedback: () => Promise.resolve(filings),
    fetchFeedbackStatus: shipped,
    // "Try it" reads built plans, not badge statuses (#8077): plan 5206 was built.
    fetchBuiltPlans: (plans: readonly number[]) => {
      const at = closedAt();
      return Promise.resolve(
        new Map(plans.filter((n) => n === 5206 && at).map((n) => [n, at as string] as const)),
      );
    },
    fixAnnouncements: store,
  } as never;
}

describe("Moneypenny announces a shipped fix once", () => {
  it("announces on the first turn, then never again — even in a fresh thread", async () => {
    const { turn } = harness([entry(9001, "2026-11-20T00:00:00Z")]);
    const first = await turn();
    expect(first).toContain(ANNOUNCE);
    expect(first).toContain("#9001");
    // Every later request carries a one-line thread (a new side thread, a cleared chat, a
    // second device): the instruction must not come back.
    for (let i = 0; i < 12; i++) {
      const later = await turn();
      expect(later).not.toContain(ANNOUNCE);
      // …but she still knows it shipped, should they ask.
      expect(later).toContain("#9001");
      expect(later).toContain("already told them");
    }
  });

  it("records nothing when the turn fails, so the next one still announces", async () => {
    const { turn, failNext, store } = harness([entry(9001, "2026-11-20T00:00:00Z")]);
    failNext(true);
    expect(await turn()).toContain(ANNOUNCE);
    expect(store.announced(opaqueMemberId(email)).size).toBe(0);
    failNext(false);
    expect(await turn()).toContain(ANNOUNCE);
    expect([...store.announced(opaqueMemberId(email))]).toEqual([keyFor(9001)]);
  });

  it("records nothing when the turn ends with no reply text", async () => {
    const { turn, silentNext, store } = harness([entry(9001, "2026-11-20T00:00:00Z")]);
    silentNext(true);
    expect(await turn()).toContain(ANNOUNCE);
    expect(store.announced(opaqueMemberId(email)).size).toBe(0);
    silentNext(false);
    expect(await turn()).toContain(ANNOUNCE);
    expect([...store.announced(opaqueMemberId(email))]).toEqual([keyFor(9001)]);
  });

  it("names a third fix on the next turn instead of the same two forever", async () => {
    const { turn } = harness([
      entry(9001, "2026-11-18T00:00:00Z"),
      entry(9002, "2026-11-19T00:00:00Z"),
      entry(9003, "2026-11-20T00:00:00Z"),
    ]);
    const first = await turn();
    const announcedFirst = [9001, 9002, 9003].filter((n) =>
      first.split("\n").some((l) => l.includes(ANNOUNCE) && l.includes(`#${n} `)),
    );
    expect(announcedFirst).toHaveLength(2);
    const second = await turn();
    const rest = [9001, 9002, 9003].filter((n) => !announcedFirst.includes(n));
    const line = second.split("\n").find((l) => l.includes(ANNOUNCE)) ?? "";
    expect(line).toContain(`#${rest[0]} `);
    for (const n of announcedFirst) expect(line).not.toContain(`#${n} `);
    expect(await turn()).not.toContain(ANNOUNCE);
  });
});

describe("a fix shipped again after its plan is reopened (#9041)", () => {
  it("announces the second close once, and never twice", async () => {
    const { turn, plan, store } = harness([entry(9001, "2026-11-20T00:00:00Z")]);
    expect(await turn()).toContain(ANNOUNCE);
    expect(await turn()).not.toContain(ANNOUNCE);
    // Reopened: the plan is open, so nothing reads as fixed, let alone to announce.
    plan.closedAt = undefined;
    const reopened = await turn();
    expect(reopened).not.toContain(ANNOUNCE);
    expect(reopened).not.toContain("already told them");
    // Closed as built again: a new close is a new fix to tell.
    plan.closedAt = REOPENED_AND_CLOSED;
    const again = await turn();
    expect(again).toContain(ANNOUNCE);
    expect(again).toContain("#9001");
    expect(await turn()).not.toContain(ANNOUNCE);
    expect([...store.announced(opaqueMemberId(email))]).toEqual([
      keyFor(9001),
      keyFor(9001, REOPENED_AND_CLOSED),
    ]);
  });

  it("re-announces nothing while GitHub cannot be read, nor once it answers again", async () => {
    const { turn, plan } = harness([entry(9001, "2026-11-20T00:00:00Z")]);
    expect(await turn()).toContain(ANNOUNCE);
    plan.closedAt = undefined; // the reader's answer for a plan it could not read
    for (let i = 0; i < 3; i++) expect(await turn()).not.toContain(ANNOUNCE);
    plan.closedAt = CLOSED;
    const back = await turn();
    expect(back).not.toContain(ANNOUNCE);
    expect(back).toContain("already told them");
  });

  it("reads a record from before the change as told, then announces a later re-close", async () => {
    const { turn, plan, store, path } = harness([entry(9001, "2026-11-20T00:00:00Z")]);
    const member = opaqueMemberId(email);
    writeFileSync(path, JSON.stringify({ [member]: [9001] }));
    // Deploying re-announces nothing: the bare number is pinned to the fix current now.
    const first = await turn();
    expect(first).not.toContain(ANNOUNCE);
    expect(first).toContain("already told them");
    expect([...store.announced(member)]).toEqual([keyFor(9001)]);
    plan.closedAt = REOPENED_AND_CLOSED;
    expect(await turn()).toContain(ANNOUNCE);
  });

  it("does not re-announce when the ledger row is later marked fixed by the plan she announced", async () => {
    // U17 is a row marked fixed on 2026-11-11; she already told this filing its plan was built.
    const { turn, store, path } = harness([
      { ...entry(9002, "2026-11-10T08:00:00Z"), match: { row: "U17" } },
    ]);
    writeFileSync(path, JSON.stringify({ [opaqueMemberId(email)]: ["9002 plan 8019@t"] }));
    const context = await turn();
    expect(context).not.toContain(ANNOUNCE);
    expect(context).toContain("already told them");
    expect([...store.announced(opaqueMemberId(email))]).toEqual(["9002 plan 8019@t"]);
  });
});

const servers: Server[] = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

/** The real route behind a real http server, with a turn the spec releases by hand — so a client
 *  can leave while the model is still working, the way a reload or a closed tab does. */
async function liveRoute() {
  const store = new FixAnnouncementStore(
    join(mkdtempSync(join(tmpdir(), "fix-announced-")), "fix-announcements.json"),
  );
  const contexts: string[] = [];
  let hold: Promise<void> = Promise.resolve();
  let onStart: () => void = () => undefined;
  const companion: CompanionTurn = async (input, handlers) => {
    contexts.push(input.context ?? "");
    onStart();
    await hold;
    handlers.onText("Good news: the fix you asked for shipped.");
    handlers.onDone();
  };
  const config = configFor(store, [entry(9001, "2026-11-20T00:00:00Z")], companion);
  let served: Promise<unknown> = Promise.resolve();
  let serverClosed: Promise<void> = Promise.resolve();
  const server = createServer((req, res) => {
    serverClosed = new Promise((ok) => res.once("close", () => ok()));
    served = serveCompanionApi(req, res, "/api/companion/chat", config, session);
  });
  servers.push(server);
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const { port } = server.address() as AddressInfo;
  const send = (onResponse?: (res: IncomingMessage) => void) => {
    const client = request(
      {
        host: "127.0.0.1",
        port,
        method: "POST",
        path: "/api/companion/chat",
        headers: { "content-type": "application/json" },
      },
      onResponse,
    );
    client.end(JSON.stringify({ messages: [{ role: "user", content: "hi" }] }));
    return client;
  };

  /** The member leaves after the turn starts and before she replies. */
  const droppedTurn = async () => {
    let release: () => void = () => undefined;
    hold = new Promise((ok) => (release = ok));
    const started = new Promise<void>((ok) => (onStart = ok));
    const client = send();
    client.on("error", () => undefined); // the spec destroys it on purpose
    await started;
    client.destroy();
    await serverClosed;
    release();
    await served;
    return contexts.at(-1) ?? "";
  };

  /** The member stays for the whole reply; returns what their browser received. */
  const deliveredTurn = async () => {
    hold = Promise.resolve();
    const received = await new Promise<string>((ok, fail) => {
      const client = send((res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk: string) => (body += chunk));
        res.on("end", () => ok(body));
      });
      client.on("error", fail);
    });
    await served;
    return { received, context: contexts.at(-1) ?? "" };
  };
  return { store, droppedTurn, deliveredTurn };
}

describe("an announcement the member never received (#8211)", () => {
  it("is not recorded when the connection drops mid-turn, so the next turn still announces", async () => {
    const { store, droppedTurn, deliveredTurn } = await liveRoute();
    expect(await droppedTurn()).toContain(ANNOUNCE);
    expect([...store.announced(opaqueMemberId(email))]).toEqual([]);

    const next = await deliveredTurn();
    expect(next.context).toContain(ANNOUNCE);
    expect(next.context).not.toContain("already told them");
    expect(next.received).toContain("event: done");
    expect([...store.announced(opaqueMemberId(email))]).toEqual([keyFor(9001)]);

    // Delivered once is told once: the turn after carries it as a fact, not an instruction.
    const after = await deliveredTurn();
    expect(after.context).not.toContain(ANNOUNCE);
    expect(after.context).toContain("already told them");
  });
});

describe("the announcement store", () => {
  it("keeps each member's record apart and ignores repeats", () => {
    const store = new FixAnnouncementStore(
      join(mkdtempSync(join(tmpdir(), "fix-announced-")), "fix-announcements.json"),
    );
    expect(store.record("a", ["1 plan 7@t1", "2 plan 7@t1"])).toBe(true);
    expect(store.record("a", ["2 plan 7@t1", "3 row U3@2026-12-01"])).toBe(true);
    expect(store.record("b", ["9 plan 7@t1"])).toBe(true);
    expect([...store.announced("a")]).toEqual([
      "1 plan 7@t1",
      "2 plan 7@t1",
      "3 row U3@2026-12-01",
    ]);
    expect([...store.announced("b")]).toEqual(["9 plan 7@t1"]);
    expect(store.announced("nobody").size).toBe(0);
    expect(store.announced("__proto__").size).toBe(0);
  });

  it("keeps a second close of the same filing beside the first", () => {
    const store = new FixAnnouncementStore(
      join(mkdtempSync(join(tmpdir(), "fix-announced-")), "fix-announcements.json"),
    );
    store.record("a", ["1 plan 7@t1"]);
    store.record("a", ["1 plan 7@t2"]);
    expect([...store.announced("a")]).toEqual(["1 plan 7@t1", "1 plan 7@t2"]);
  });

  it("reads a bare number from before #9041, and drops it once a key pins that filing", () => {
    const path = join(mkdtempSync(join(tmpdir(), "fix-announced-")), "fix-announcements.json");
    writeFileSync(path, JSON.stringify({ a: [1, 2] }));
    const store = new FixAnnouncementStore(path);
    expect([...store.announced("a")]).toEqual([1, 2]);
    expect(store.record("a", ["1 plan 7@t1", "nonsense", "12", "3 "])).toBe(true);
    expect([...store.announced("a")]).toEqual([2, "1 plan 7@t1"]);
  });

  it("reads past an entry that is neither, and will not rewrite a file it read in part", () => {
    const path = join(mkdtempSync(join(tmpdir(), "fix-announced-")), "fix-announcements.json");
    writeFileSync(
      path,
      JSON.stringify({ a: [1, "junk", -4, "x plan 7@t1", { n: 1 }, "2 row U3@d"] }),
    );
    const store = new FixAnnouncementStore(path);
    expect([...store.announced("a")]).toEqual([1, "2 row U3@d"]);
    expect(store.record("a", ["3 plan 7@t1"])).toBe(false);
  });
});
