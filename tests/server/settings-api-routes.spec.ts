import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import type { DashboardServerConfig } from "../../src/server/dashboard-server-config.js";
import { serveSettingsApi } from "../../src/server/settings-api-routes.js";

/**
 * The settings API's contract: strict shape gate, session-only identity fed to the account
 * service exactly as the `/account` form route feeds it, owned-accounts-only listing, and the
 * honest unwired refusal. The SERVICE owns authorization; this layer must never widen it.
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

function get(): IncomingMessage {
  const req = Readable.from([""]) as unknown as IncomingMessage;
  req.method = "GET";
  req.headers = {};
  return req;
}

const eric = { id: "human-eric", displayName: "Eric", kind: "human" as const };
const sauron = { id: "sauron", displayName: "Sauron", kind: "bot" as const };

function configWith(over: Record<string, unknown> = {}): DashboardServerConfig {
  return {
    hub: {
      getState: () => ({ generatedAt: "t", participants: [eric, sauron], collisions: [] }),
    },
    auth: { providerIds: ["google"] },
    resolveOwnerIds: () => ["human-eric"],
    rosterIds: () => new Set(["sauron"]),
    accountAdmin: {
      updateProfile: async (input: unknown) => ({ ok: true, captured: input }),
      removeAccount: async (input: unknown) => ({ ok: true, captured: input }),
      profileFor: (id: string) =>
        id === "human-eric" ? { displayName: "Eric", timezone: "America/Denver" } : undefined,
    },
    ...over,
  } as unknown as DashboardServerConfig;
}

const session = { email: "eric@example.com", name: "Eric Clark" } as never;
const answered = (out: Answer): Record<string, unknown> => JSON.parse(out.body ?? "{}");

describe("serveSettingsApi", () => {
  it("claims only its paths", async () => {
    const { res } = fakeRes();
    expect(await serveSettingsApi(get(), res, "/api/board", configWith(), session)).toBe(false);
  });

  it("lists ONLY the session's owned accounts, with profile or the host-configured marker", async () => {
    const { res, out } = fakeRes();
    await serveSettingsApi(get(), res, "/api/settings", configWith(), session);
    const body = answered(out);
    expect(body.authConfigured).toBe(true);
    const accounts = body.accounts as Record<string, unknown>[];
    expect(accounts.map((a) => a.id)).toEqual(["human-eric"]); // never the whole board
    expect(accounts[0]?.profile).toMatchObject({ displayName: "Eric" });
    expect(Array.isArray(body.timezones)).toBe(true);
  });

  it("refuses non-JSON posts with 415 and malformed shapes with 400 — never coerces", async () => {
    const wrongType = fakeRes();
    await serveSettingsApi(
      post("id=human-eric", "application/x-www-form-urlencoded"),
      wrongType.res,
      "/api/settings/profile",
      configWith(),
      session,
    );
    expect(wrongType.out.status).toBe(415);

    const badShape = fakeRes();
    await serveSettingsApi(
      post({ id: "", displayName: 42 }),
      badShape.res,
      "/api/settings/profile",
      configWith(),
      session,
    );
    expect(badShape.out.status).toBe(400);
  });

  it("feeds the service the SESSION's identity — the browser supplies none of it", async () => {
    const { res, out } = fakeRes();
    await serveSettingsApi(
      post({ id: "human-eric", displayName: "Eric C", requesterId: "someone-else" }),
      res,
      "/api/settings/profile",
      configWith(),
      session,
    );
    const captured = (answered(out) as { captured: Record<string, unknown> }).captured;
    expect(captured.requesterId).toBe("human-eric"); // session-resolved, body's claim dropped
    expect(captured.requesterEmail).toBe("eric@example.com");
    expect(captured).not.toHaveProperty("sessionNames");
    expect(captured.authConfigured).toBe(true);
    expect(captured.displayName).toBe("Eric C");
  });

  it("passes the typed confirmation through for the SERVICE to verify", async () => {
    const { res, out } = fakeRes();
    await serveSettingsApi(
      post({ id: "human-eric", confirmName: "Eric" }),
      res,
      "/api/settings/remove",
      configWith(),
      session,
    );
    const captured = (answered(out) as { captured: Record<string, unknown> }).captured;
    expect(captured.confirmName).toBe("Eric");
    expect(captured.requesterId).toBe("human-eric");
  });

  it("feeds rotation the /rotate route's requester assembly and drops the body's claims", async () => {
    const { res, out } = fakeRes();
    await serveSettingsApi(
      post({ id: "human-eric", apiKey: "AK-new", apiSecret: "SK-new", requesterId: "attacker" }),
      res,
      "/api/settings/rotate",
      configWith({
        resolveOwnerId: () => "human-eric",
        rotateCredentials: async (input: unknown) => ({ ok: true, captured: input }),
      }),
      session,
    );
    const captured = (answered(out) as { captured: Record<string, unknown> }).captured;
    expect(captured.requesterId).toBe("human-eric"); // session-resolved, body's claim dropped
    expect(captured.requesterEmail).toBe("eric@example.com");
    expect(captured.apiKey).toBe("AK-new"); // the pasted key reaches the service untouched
  });

  it("says when rotation isn't wired — an honest sentence, not an error", async () => {
    const { res, out } = fakeRes();
    await serveSettingsApi(
      post({ id: "x", apiKey: "a", apiSecret: "b" }),
      res,
      "/api/settings/rotate",
      configWith(),
      session,
    );
    expect(answered(out)).toMatchObject({ ok: false });
  });

  it("says when account management isn't wired — an honest sentence, not an error", async () => {
    const { res, out } = fakeRes();
    await serveSettingsApi(
      post({ id: "x", displayName: "y" }),
      res,
      "/api/settings/profile",
      configWith({ accountAdmin: undefined }),
      session,
    );
    expect(answered(out)).toMatchObject({ ok: false });
  });
});
describe("serveSettingsApi bot-control (#738 phase 9b)", () => {
  const controlsWith = (calls: { id: string; editor: string; suspended: boolean }[]) =>
    ({
      store: {
        load: () => ({ allSuspended: false, bots: { "bot-mine": { suspended: true } } }),
        setBot: (id: string, patch: { suspended: boolean }, editor: string) =>
          calls.push({ id, editor, suspended: patch.suspended }),
        setAllSuspended: () => undefined,
      },
      isOwner: () => false,
      bots: () => [],
    }) as never;

  it("flips only a bot the SESSION owns, stamping the session as editor", async () => {
    const calls: { id: string; editor: string; suspended: boolean }[] = [];
    const config = configWith({
      controls: controlsWith(calls),
      resolveOwnerIds: () => ["bot-mine"],
    });
    const { res, out } = fakeRes();
    const body = { id: "bot-mine", action: "suspend", editor: "attacker" };
    await serveSettingsApi(post(body), res, "/api/settings/bot-control", config, session);
    expect(calls).toEqual([{ id: "bot-mine", editor: "eric@example.com", suspended: true }]);
    expect(JSON.parse(out.body ?? "{}")).toEqual({ ok: true, suspended: true });
  });

  it("refuses someone else's bot before touching the store — ownership, not allowlist", async () => {
    const calls: { id: string; editor: string; suspended: boolean }[] = [];
    const config = configWith({
      controls: controlsWith(calls),
      resolveOwnerIds: () => ["bot-mine"],
    });
    const { res, out } = fakeRes();
    const body = { id: "bot-theirs", action: "suspend" };
    await serveSettingsApi(post(body), res, "/api/settings/bot-control", config, session);
    expect(calls).toEqual([]);
    expect(JSON.parse(out.body ?? "{}").error).toContain("your own bot");
  });

  // #7673 puts this switch in the member menu on every page; the door widens, the rule must not.
  it("refuses a member who owns no bot at all, either way, before touching the store", async () => {
    const calls: { id: string; editor: string; suspended: boolean }[] = [];
    const config = configWith({
      controls: controlsWith(calls),
      resolveOwnerIds: () => ["human-eric"],
    });
    for (const action of ["suspend", "resume"]) {
      const { res, out } = fakeRes();
      const body = { id: "bot-mine", action };
      await serveSettingsApi(post(body), res, "/api/settings/bot-control", config, session);
      expect(JSON.parse(out.body ?? "{}")).toEqual({
        ok: false,
        error: "You can only control your own bot.",
      });
    }
    expect(calls).toEqual([]);
  });

  it("carries the switch state and the fleet hold on the settings index", async () => {
    const calls: { id: string; editor: string; suspended: boolean }[] = [];
    const config = configWith({
      controls: controlsWith(calls),
      resolveOwnerIds: () => ["bot-mine"],
      hub: {
        getState: () => ({
          participants: [{ id: "bot-mine", displayName: "Mine", kind: "bot" }],
        }),
      } as never,
    });
    const { res, out } = fakeRes();
    await serveSettingsApi(get(), res, "/api/settings", config, session);
    const parsed = JSON.parse(out.body ?? "{}");
    expect(parsed.accounts[0].suspended).toBe(true);
    expect(parsed.fleetSuspended).toBe(false);
  });

  // #9018: the house mode and the readiness gate live only in the bots process, so the index says
  // them in the Bots screen's words, or the member menu reads "Trading" over a bot that watches.
  it("names the house mode or the readiness gate holding a bot to watching, and nothing else", async () => {
    const indexUnder = async (processMode: string | undefined, verdicts: unknown[]) => {
      const config = configWith({
        controls: controlsWith([]),
        resolveOwnerIds: () => ["bot-mine", "bot-free", "human-eric"],
        hub: {
          getState: () => ({
            participants: [
              { id: "bot-mine", displayName: "Mine", kind: "bot" },
              { id: "bot-free", displayName: "Free", kind: "bot" },
              eric,
            ],
          }),
        } as never,
        readBotsStanding: () => ({
          polledAt: new Date().toISOString(),
          processMode,
          verdicts,
          suspendedReason: () => null,
          opensHeldReason: () => null,
        }),
      });
      const { res, out } = fakeRes();
      await serveSettingsApi(get(), res, "/api/settings", config, session);
      const parsed = JSON.parse(out.body ?? "{}") as { accounts: Record<string, unknown>[] };
      return Object.fromEntries(parsed.accounts.map((a) => [a.id, a.watching]));
    };
    const pinned = { id: "bot-mine", ready: false, reason: "r", wanted: "live", mode: "observe" };
    const owner = { id: "bot-mine", ready: true, reason: "r", wanted: "observe", mode: "observe" };
    const free = { id: "bot-free", ready: true, reason: "r", wanted: "live", mode: "live" };
    expect(await indexUnder("observe", [])).toEqual({
      "bot-mine": "the house mode places no orders",
      "bot-free": "the house mode places no orders",
      "human-eric": undefined,
    });
    expect(await indexUnder("live", [pinned, free])).toEqual({
      "bot-mine": "not cleared by its readiness gate",
      "bot-free": undefined,
      "human-eric": undefined,
    });
    // Its owner's own watch only rides `settings`, so the process's word for it claims nothing.
    expect((await indexUnder("live", [owner]))["bot-mine"]).toBeUndefined();
  });

  // #9084: for 30 s or more after either process restarts nothing is reported, and that is said as
  // such, never left to read as "nothing holds it" (which the menu prints as "Trading").
  describe("a bot whose standing is not reported yet is marked so, never left to read as clear", () => {
    const rowsUnder = async (standing: unknown, now?: Date) => {
      const config = configWith({
        ...(now ? { now: () => now } : {}),
        controls: controlsWith([]),
        resolveOwnerIds: () => ["bot-mine", "bot-free", "human-eric"],
        hub: {
          getState: () => ({
            participants: [
              { id: "bot-mine", displayName: "Mine", kind: "bot" },
              { id: "bot-free", displayName: "Free", kind: "bot" },
              eric,
            ],
          }),
        } as never,
        readBotsStanding: standing as never,
      });
      const { res, out } = fakeRes();
      await serveSettingsApi(get(), res, "/api/settings", config, session);
      const parsed = JSON.parse(out.body ?? "{}") as { accounts: Record<string, unknown>[] };
      return Object.fromEntries(
        parsed.accounts.map((a) => [
          a.id,
          { watching: a.watching, unreported: a.standingUnreported },
        ]),
      );
    };
    const read =
      (
        processMode: string | undefined,
        verdicts: unknown[] | undefined,
        polledAt: string | undefined = new Date().toISOString(),
      ) =>
      () => ({
        polledAt,
        processMode,
        verdicts,
        suspendedReason: () => null,
        opensHeldReason: () => null,
      });
    const live = { id: "bot-free", ready: true, reason: "r", wanted: "live", mode: "live" };

    it("the app restarted: no house mode and no verdict yet", async () => {
      expect(await rowsUnder(read(undefined, undefined))).toEqual({
        "bot-mine": { watching: undefined, unreported: true },
        "bot-free": { watching: undefined, unreported: true },
        "human-eric": { watching: undefined, unreported: undefined },
      });
    });

    it("the bots process restarted: a house mode, but no verdict for this bot", async () => {
      expect(await rowsUnder(read("live", [live]))).toEqual({
        "bot-mine": { watching: undefined, unreported: true },
        "bot-free": { watching: undefined, unreported: undefined },
        "human-eric": { watching: undefined, unreported: undefined },
      });
    });

    it("a verdict from a build that predates its mode is not reported either", async () => {
      const legacy = { id: "bot-mine", ready: true, reason: "r" };
      expect((await rowsUnder(read("live", [legacy, live])))["bot-mine"]).toEqual({
        watching: undefined,
        unreported: true,
      });
    });

    it("no bots wire at all is not reported, the Bots screen's own reading", async () => {
      expect((await rowsUnder(undefined))["bot-mine"]).toEqual({
        watching: undefined,
        unreported: true,
      });
    });

    // #9166: the bridge keeps the last poll forever, so a bots process that died went on reading
    // "Trading" (or, redeployed to live with no poll landing, "Watching"). Its words age out at the
    // bridge row's own stale age, 90 s, never a second number.
    it("a poll older than the bridge's stale age is not reported, whatever it said", async () => {
      const polledAt = "2026-12-08T15:00:00.000Z";
      const at = (seconds: number) => new Date(Date.parse(polledAt) + seconds * 1000);
      const pinned = { id: "bot-mine", ready: false, reason: "r", wanted: "live", mode: "observe" };
      const freshLive = await rowsUnder(read("live", [pinned, live], polledAt), at(90));
      expect(freshLive["bot-free"]).toEqual({ watching: undefined, unreported: undefined });
      expect(freshLive["bot-mine"]).toEqual({
        watching: "not cleared by its readiness gate",
        unreported: undefined,
      });
      expect(await rowsUnder(read("live", [pinned, live], polledAt), at(91))).toEqual({
        "bot-mine": { watching: undefined, unreported: true },
        "bot-free": { watching: undefined, unreported: true },
        "human-eric": { watching: undefined, unreported: undefined },
      });
      const staleObserve = await rowsUnder(read("observe", undefined, polledAt), at(3600));
      expect(staleObserve["bot-mine"]).toEqual({ watching: undefined, unreported: true });
    });

    it("a house mode with no poll time this app run is not reported", async () => {
      expect(
        (await rowsUnder(() => ({ ...read("live", [live])(), polledAt: undefined })))["bot-free"],
      ).toEqual({
        watching: undefined,
        unreported: true,
      });
    });

    it("a house in observe still holds every bot, verdict or not", async () => {
      expect((await rowsUnder(read("observe", undefined)))["bot-mine"]).toEqual({
        watching: "the house mode places no orders",
        unreported: undefined,
      });
    });
  });

  it("keeps the fleet hold owner-tier when the session owns no bot", async () => {
    const config = configWith({
      controls: {
        store: {
          load: () => ({ allSuspended: true, bots: {} }),
          setBot: () => undefined,
          setAllSuspended: () => undefined,
        },
        isOwner: () => false,
        bots: () => [],
      } as never,
      resolveOwnerIds: () => ["human-eric"],
    });
    const { res, out } = fakeRes();
    await serveSettingsApi(get(), res, "/api/settings", config, session);
    const parsed = JSON.parse(out.body ?? "{}");
    // The hold is real, but this member owns nothing it halts — /api/controls stays the
    // only door to fleet state, and it answers non-owners {owner:false}.
    expect(parsed.fleetSuspended).toBe(false);
  });
});

describe("serveSettingsApi breaker-reset (#6954 slice 3b)", () => {
  const records = (halted?: string) => async () => [{ at: 1, ...(halted ? { halted } : {}) }];

  function rigged(halted: string | undefined, resetAt?: string) {
    const stamps: { editor: string; at: string }[] = [];
    const logged: { id: string; setting: string; after: unknown; proposedBy: string }[] = [];
    const config = configWith({
      resolveOwnerIds: () => ["bot-mine"],
      now: () => new Date("2026-11-09T15:00:00.000Z"),
      hub: {
        getState: () => ({
          participants: [
            { id: "bot-mine", displayName: "Mine", kind: "bot" },
            { id: "bot-theirs", displayName: "Theirs", kind: "bot" },
          ],
        }),
      } as never,
      readDecisions: records(halted),
      controls: {
        store: {
          load: () => ({ bots: {}, ...(resetAt ? { breakerResetAt: resetAt } : {}) }),
          stampBreakerReset: (editor: string, at: Date) => {
            stamps.push({ editor, at: at.toISOString() });
            return { bots: {} };
          },
          restoreBreakerReset: () => undefined,
        },
        changes: {
          record: (id: string, changes: readonly (typeof logged)[number][]) =>
            logged.push(...changes.map((c) => ({ ...c, id }))),
          list: () => [],
        },
        isOwner: () => false,
        bots: () => [],
      } as never,
    });
    return { config, stamps, logged };
  }

  it("stamps the reset and logs who and when, when the owner's bot is held by a breaker", async () => {
    const { config, stamps, logged } = rigged("daily-loss");
    const { res, out } = fakeRes();
    await serveSettingsApi(
      post({ id: "bot-mine", editor: "attacker" }),
      res,
      "/api/settings/breaker-reset",
      config,
      session,
    );
    expect(answered(out)).toEqual({ ok: true });
    expect(stamps).toEqual([{ editor: "eric@example.com", at: "2026-11-09T15:00:00.000Z" }]);
    expect(logged).toMatchObject([
      {
        id: "bot-mine",
        setting: "breakerReset",
        after: "2026-11-09T15:00:00.000Z",
        proposedBy: "eric@example.com",
      },
    ]);
  });

  it("refuses someone else's bot, and a bot no breaker is holding, before writing anything", async () => {
    for (const [halted, id, words] of [
      ["daily-loss", "bot-theirs", "your own bot"],
      [undefined, "bot-mine", "No breaker"],
      ["manual", "bot-mine", "No breaker"], // the kill switch is not a breaker an owner can reset
      ["suspended by owner", "bot-mine", "No breaker"],
    ] as const) {
      const { config, stamps } = rigged(halted);
      const { res, out } = fakeRes();
      await serveSettingsApi(post({ id }), res, "/api/settings/breaker-reset", config, session);
      expect(String(answered(out).error)).toContain(words);
      expect(stamps).toEqual([]);
    }
  });

  it("says a reset is already on its way, and refuses a second press, until a newer pass lands", async () => {
    const { config, stamps } = rigged("daily-loss", "2026-11-09T15:00:00.000Z"); // pass at ms 1
    const index = fakeRes();
    await serveSettingsApi(get(), index.res, "/api/settings", config, session);
    expect((answered(index.out).accounts as Record<string, unknown>[])[0]).toMatchObject({
      breaker: "the daily-loss breaker",
      rearming: true,
    });
    const press = fakeRes();
    await serveSettingsApi(
      post({ id: "bot-mine" }),
      press.res,
      "/api/settings/breaker-reset",
      config,
      session,
    );
    expect(String(answered(press.out).error)).toContain("Already reset");
    expect(stamps).toEqual([]);
  });

  it("names the breaker on the settings index only while one holds the bot", async () => {
    const held = rigged("errors");
    const a = fakeRes();
    await serveSettingsApi(get(), a.res, "/api/settings", held.config, session);
    expect((answered(a.out).accounts as Record<string, unknown>[])[0]?.breaker).toBe(
      "the errors breaker",
    );
    const clear = rigged(undefined);
    const b = fakeRes();
    await serveSettingsApi(get(), b.res, "/api/settings", clear.config, session);
    expect((answered(b.out).accounts as Record<string, unknown>[])[0]).not.toHaveProperty(
      "breaker",
    );
  });
});
