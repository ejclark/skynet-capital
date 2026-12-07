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
 */
import { mkdtempSync } from "node:fs";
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

const shipped = (numbers: readonly number[]) =>
  Promise.resolve(
    new Map<number, FeedbackStatus>(numbers.map((n) => [n, n === 5206 ? "shipped" : "open"])),
  );

function harness(filings: readonly FeedbackLogEntry[]) {
  const store = new FixAnnouncementStore(
    join(mkdtempSync(join(tmpdir(), "fix-announced-")), "fix-announcements.json"),
  );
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
  const config = configFor(store, filings, companion);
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
    failNext: (on: boolean) => (fail = on),
    silentNext: (on: boolean) => (silent = on),
  };
}

function configFor(
  store: FixAnnouncementStore,
  filings: readonly FeedbackLogEntry[],
  companion: CompanionTurn,
) {
  return {
    hub: { getState: () => ({ participants: [] }) },
    companion,
    readFeedback: () => Promise.resolve(filings),
    fetchFeedbackStatus: shipped,
    // "Try it" reads built plans, not badge statuses (#8077): plan 5206 was built.
    fetchBuiltPlans: (plans: readonly number[]) =>
      Promise.resolve(
        new Map(plans.filter((n) => n === 5206).map((n) => [n, "2026-11-30T00:00:00Z"] as const)),
      ),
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
    expect([...store.announced(opaqueMemberId(email))]).toEqual([9001]);
  });

  it("records nothing when the turn ends with no reply text", async () => {
    const { turn, silentNext, store } = harness([entry(9001, "2026-11-20T00:00:00Z")]);
    silentNext(true);
    expect(await turn()).toContain(ANNOUNCE);
    expect(store.announced(opaqueMemberId(email)).size).toBe(0);
    silentNext(false);
    expect(await turn()).toContain(ANNOUNCE);
    expect([...store.announced(opaqueMemberId(email))]).toEqual([9001]);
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
    expect([...store.announced(opaqueMemberId(email))]).toEqual([9001]);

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
    expect(store.record("a", [1, 2])).toBe(true);
    expect(store.record("a", [2, 3])).toBe(true);
    expect(store.record("b", [9])).toBe(true);
    expect([...store.announced("a")]).toEqual([1, 2, 3]);
    expect([...store.announced("b")]).toEqual([9]);
    expect(store.announced("nobody").size).toBe(0);
    expect(store.announced("__proto__").size).toBe(0);
  });
});
