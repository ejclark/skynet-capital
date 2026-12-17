import type { ServerResponse } from "node:http";
import type { AlpacaTradingClient } from "../../src/alpaca/alpaca-trading-client.js";
import { PARTIAL_HISTORY_NOTE } from "../../src/observatory/booked-records.js";
import type { DashboardServerConfig } from "../../src/server/dashboard-server-config.js";
import { serveNetWorthJson } from "../../src/server/networth-api-routes.js";

/**
 * The net-worth route's contract (`GET /api/accounts/networth`): the session's OWN accounts only,
 * per-account broker reads with one unreachable account never blanking the rest, errored / not-on-
 * the-board accounts excluded from the aggregate, and the 200 payload shape the shell renders.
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

type WinKey = "7D" | "1M" | "3M" | "1Y";
type WinMap = Partial<
  Record<WinKey, { readonly pct: number; readonly base: number; readonly end: number }>
>;

const PERIOD_TO_KEY: Record<string, WinKey> = { "1W": "7D", "1M": "1M", "3M": "3M", "1A": "1Y" };

function fakeClient(opts: {
  readonly lastEquity?: string;
  readonly windows?: WinMap;
  readonly failHistory?: boolean;
  /** The full-history read's daily equity closes (for the all-time high), keyed by epoch seconds. */
  readonly full?: readonly [number, number][];
}): AlpacaTradingClient {
  return {
    getAccount: async () => ({
      id: "x",
      cash: "50000",
      portfolio_value: "101000",
      status: "ACTIVE",
      ...(opts.lastEquity !== undefined ? { last_equity: opts.lastEquity } : {}),
    }),
    getPortfolioHistoryByRange: () =>
      opts.failHistory
        ? Promise.reject(new Error("history down"))
        : Promise.resolve({
            timestamp: (opts.full ?? []).map(([t]) => t),
            equity: (opts.full ?? []).map(([, v]) => v),
            profit_loss: [],
            profit_loss_pct: [],
            base_value: null,
          }),
    getPortfolioHistory: (period: string) => {
      if (opts.failHistory) return Promise.reject(new Error("history down"));
      const key = PERIOD_TO_KEY[period];
      if (!key)
        return Promise.resolve({
          timestamp: [],
          equity: [],
          profit_loss: [],
          profit_loss_pct: [],
          base_value: null,
        });
      const w = opts.windows?.[key];
      if (!w)
        return Promise.resolve({
          timestamp: [],
          equity: [],
          profit_loss: [],
          profit_loss_pct: [],
          base_value: null,
        });
      return Promise.resolve({
        timestamp: [1, 2],
        equity: [w.base, w.end],
        profit_loss: [0, w.end - w.base],
        profit_loss_pct: [0, w.pct],
        base_value: w.base,
      });
    },
  } as unknown as AlpacaTradingClient;
}

const eric = {
  id: "human-eric",
  displayName: "Eric",
  kind: "human" as const,
  cash: 50_000,
  equity: 101_000,
  positions: [{ symbol: "NVDA", quantity: 1, avgPrice: 100, marketValue: 110 }],
  realizedPl: 1_500,
};
const sauron = {
  id: "sauron",
  displayName: "Sauron",
  kind: "bot" as const,
  cash: 0,
  equity: 200_000,
  positions: [],
};

function configWith(over: Partial<DashboardServerConfig> = {}): DashboardServerConfig {
  return {
    hub: { getState: () => ({ generatedAt: "t", participants: [eric, sauron], collisions: [] }) },
    auth: { providerIds: ["google"] } as never,
    resolveOwnerIds: () => ["human-eric", "sauron"],
    tradingClientFor: (id: string) =>
      id === "human-eric"
        ? fakeClient({
            lastEquity: "100000",
            windows: { "7D": { pct: 0.01, base: 100_000, end: 101_000 } },
          })
        : id === "sauron"
          ? fakeClient({
              lastEquity: "200000",
              windows: { "7D": { pct: 0.025, base: 200_000, end: 205_000 } },
            })
          : undefined,
    accountAdmin: {
      profileFor: (id: string) =>
        id === "human-eric" ? { displayName: "Eric", timezone: "America/Denver" } : undefined,
    } as never,
    ...over,
  } as unknown as DashboardServerConfig;
}

/** Narrow an array/index lookup to a defined value — the biome-safe stand-in for `!` in specs. */
function must<T>(value: T | null | undefined, label: string): T {
  if (value === null || value === undefined) throw new Error(`expected ${label} to be defined`);
  return value;
}

const session = { email: "eric@example.com" } as never;
const answered = (out: Answer): Record<string, unknown> => JSON.parse(out.body ?? "{}");
type TotalView = { value: string; windows: { label: string; value: string; partial?: boolean }[] };
const totalOf = (body: Record<string, unknown>): TotalView => body.total as TotalView;

describe("serveNetWorthJson", () => {
  it("reads where the record begins from the full history, so a longer window says 'since' (#5211)", async () => {
    const { res, out } = fakeRes();
    const sept8 = Date.UTC(2026, 8, 8, 20) / 1000;
    await serveNetWorthJson(
      res,
      configWith({
        hub: {
          getState: () => ({
            generatedAt: "2026-10-11T15:00:00.000Z",
            participants: [eric],
            collisions: [],
          }),
        } as never,
        resolveOwnerIds: () => ["human-eric"],
        tradingClientFor: () =>
          fakeClient({
            lastEquity: "100000",
            // a zero close before the first deposit is not the start of the record
            full: [
              [sept8 - 86_400, 0],
              [sept8, 100_000],
              [sept8 + 86_400, 101_000],
            ],
            windows: {
              "7D": { pct: 0.01, base: 100_000, end: 101_000 },
              "1M": { pct: 0.02, base: 100_000, end: 102_000 },
              "3M": { pct: 0.0225, base: 100_000, end: 102_250 },
              "1Y": { pct: 0.0225, base: 100_000, end: 102_250 },
            },
          }),
      }),
      session,
    );
    const row = must((answered(out).accounts as TotalView[])[0], "accounts[0]");
    expect(row.windows.map((w) => w.label)).toEqual(["7D", "1M", "Since 9/8"]);
  });

  it("answers 200 with the session's owned accounts only", async () => {
    const { res, out } = fakeRes();
    await serveNetWorthJson(res, configWith({ resolveOwnerIds: () => ["human-eric"] }), session);
    expect(out.status).toBe(200);
    const body = answered(out);
    const ids = (body.accounts as { id: string }[]).map((a) => a.id);
    expect(ids).toEqual(["human-eric"]);
  });

  it("returns an empty book when no auth is configured", async () => {
    const { res, out } = fakeRes();
    await serveNetWorthJson(
      res,
      configWith({ auth: undefined, resolveOwnerIds: undefined }),
      undefined,
    );
    const body = answered(out);
    expect(body.accounts).toEqual([]);
    expect(body.total).toBeNull();
  });

  it("aggregates value across accounts and lifts the 7D window to the book level", async () => {
    const { res, out } = fakeRes();
    await serveNetWorthJson(res, configWith(), session);
    const body = answered(out);
    expect(totalOf(body).value).toBe("$301,000");
    const w7 = totalOf(body).windows.find((w) => w.label === "7D");
    // (101000 + 205000) / (100000 + 200000) − 1 = +2.00%
    expect(w7?.value).toBe("+2.00%");
    expect((body.accounts as unknown[]).length).toBe(2);
  });

  it("swallows a per-account history failure: that account's windows read '—' and the aggregate window is partial", async () => {
    const { res, out } = fakeRes();
    await serveNetWorthJson(
      res,
      configWith({
        tradingClientFor: (id: string) =>
          id === "human-eric"
            ? fakeClient({
                lastEquity: "100000",
                windows: { "7D": { pct: 0.01, base: 100_000, end: 101_000 } },
              })
            : fakeClient({ lastEquity: "200000", failHistory: true }),
      }),
      session,
    );
    const body = answered(out);
    const sauronRow = must(
      (body.accounts as { id: string; windows: { label: string; value: string }[] }[]).find(
        (a) => a.id === "sauron",
      ),
      "sauron row",
    );
    expect(sauronRow.windows.every((w) => w.value === "—")).toBe(true);
    // Sauron's equity is still known (snapshot), so the total value still includes it.
    expect(totalOf(body).value).toBe("$301,000");
    const w7 = must(
      totalOf(body).windows.find((w) => w.label === "7D"),
      "7D window",
    );
    expect(w7.value).toBe("+1.00%");
    expect(w7.partial).toBe(true);
  });

  it("answers 200 with '—' windows and no high line when a history read resolves to a non-history shape", async () => {
    // The offline fixture transport once answered `/v2/account/portfolio/history` with the account
    // payload (no `equity` series) — `h.equity.forEach` threw, the route 500'd and the whole
    // Overview became "Net worth is unreachable right now." (the crawl's ninth dead end, PR #3801).
    // A shape that is not a history is the same honest state as a failed history read.
    const notAHistory = { id: "sim", cash: "50000", portfolio_value: "101000", status: "ACTIVE" };
    const client = {
      getAccount: async () => ({ ...notAHistory, last_equity: "100000" }),
      getPortfolioHistoryByRange: async () => notAHistory,
      getPortfolioHistory: async () => notAHistory,
    } as unknown as AlpacaTradingClient;
    const { res, out } = fakeRes();
    await serveNetWorthJson(
      res,
      configWith({ resolveOwnerIds: () => ["human-eric"], tradingClientFor: () => client }),
      session,
    );
    expect(out.status).toBe(200);
    const body = answered(out);
    const ericRow = must(
      (
        body.accounts as {
          id: string;
          value: string;
          allTimeHigh?: unknown;
          windows: { value: string }[];
        }[]
      ).find((a) => a.id === "human-eric"),
      "eric row",
    );
    expect(ericRow.value).toBe("$101,000");
    expect(ericRow.windows.every((w) => w.value === "—")).toBe(true);
    expect(ericRow.allTimeHigh).toBeUndefined();
  });

  it("excludes an owned account that isn't on the board yet, surfacing it as an errored row", async () => {
    const { res, out } = fakeRes();
    await serveNetWorthJson(
      res,
      configWith({ resolveOwnerIds: () => ["human-eric", "ghost"] }),
      session,
    );
    const body = answered(out);
    const ghost = must(
      (body.accounts as { id: string; error?: string; value: string }[]).find(
        (a) => a.id === "ghost",
      ),
      "ghost row",
    );
    expect(ghost.error).toBe("not on the board yet");
    expect(ghost.value).toBe("—");
    // The total reflects only the on-board account.
    expect(totalOf(body).value).toBe("$101,000");
  });

  it("threads a snapshot's realizedPl through to the row as booked P/L", async () => {
    const { res, out } = fakeRes();
    await serveNetWorthJson(res, configWith({ resolveOwnerIds: () => ["human-eric"] }), session);
    const body = answered(out);
    const ericRow = must(
      (body.accounts as { id: string; bookedPl: string; bookedKnown: boolean }[]).find(
        (a) => a.id === "human-eric",
      ),
      "eric row",
    );
    expect(ericRow.bookedPl).toBe("+$1,500");
    expect(ericRow.bookedKnown).toBe(true);
    // Eric is the only owned account here, so the total mirrors his booked P/L exactly.
    expect((body.total as { bookedPl: string }).bookedPl).toBe("+$1,500");
  });

  it("keeps the book-level booked P/L honestly unknown when one owned account hasn't reported one", async () => {
    const { res, out } = fakeRes();
    await serveNetWorthJson(res, configWith(), session);
    const body = answered(out);
    // Sauron's snapshot (fixture above) carries no realizedPl — the total can't honestly sum.
    expect((body.total as { bookedKnown: boolean }).bookedKnown).toBe(false);
    expect((body.total as { bookedPl: string }).bookedPl).toBe("—");
  });

  describe("booked-P/L records (#8285)", () => {
    const fill = (orderId: string, side: "buy" | "sell", price: number, at: string) => ({
      orderId,
      participantId: "human-eric",
      symbol: "AAPL",
      side,
      quantity: 10,
      filledQuantity: 10,
      price,
      status: "filled",
      at,
      source: "stream",
    });
    type RecordRow = { id: string; records?: { kind: string; amount: string }[] };
    const ericRow = (out: Answer): RecordRow =>
      must(
        (answered(out).accounts as RecordRow[]).find((a) => a.id === "human-eric"),
        "eric row",
      );

    it("derives the records from the durable fill ledger's closed trips", async () => {
      const { res, out } = fakeRes();
      const readTradeActivity = async () => [
        fill("b1", "buy", 100, "2026-11-03T15:00:00.000Z"),
        fill("s1", "sell", 130, "2026-11-04T15:00:00.000Z"),
      ];
      await serveNetWorthJson(
        res,
        configWith({ resolveOwnerIds: () => ["human-eric"], readTradeActivity } as never),
        session,
      );
      expect(ericRow(out).records).toEqual([
        expect.objectContaining({ kind: "biggest-win", amount: "+$300" }),
        expect.objectContaining({ kind: "best-day", amount: "+$300" }),
      ]);
    });

    it("omits them with no durable ledger, rather than reading the broker's bounded window", async () => {
      const { res, out } = fakeRes();
      await serveNetWorthJson(res, configWith({ resolveOwnerIds: () => ["human-eric"] }), session);
      expect(ericRow(out).records).toBeUndefined();
    });

    it("omits them when the durable ledger holds nothing for the account, rather than falling back to the broker's window", async () => {
      const { res, out } = fakeRes();
      const board = [
        {
          ...eric,
          activity: [
            fill("b1", "buy", 100, "2026-11-03T15:00:00.000Z"),
            fill("s1", "sell", 130, "2026-11-04T15:00:00.000Z"),
          ],
        },
        sauron,
      ];
      await serveNetWorthJson(
        res,
        configWith({
          resolveOwnerIds: () => ["human-eric"],
          readTradeActivity: async () => [],
          hub: { getState: () => ({ generatedAt: "t", participants: board, collisions: [] }) },
        } as never),
        session,
      );
      expect(ericRow(out).records).toBeUndefined();
    });

    // #9186: an assigned put delivers shares through OPTRD, which round-tripping does not score,
    // so selling them is a sale with no buy on record. Its loss cannot reach the records, and the
    // records say so instead of reading as all-time.
    it("says the records are not the whole history when assigned shares were sold", async () => {
      const { res, out } = fakeRes();
      const put = "SPY261120P00500000";
      const line = (
        orderId: string,
        symbol: string,
        side: "buy" | "sell",
        quantity: number,
        price: number,
        status: string,
        at: string,
        source: string,
      ) => ({
        orderId,
        participantId: "human-eric",
        symbol,
        side,
        quantity,
        filledQuantity: quantity,
        price,
        status,
        at,
        source,
      });
      const readTradeActivity = async () => [
        line("sto", put, "sell", 1, 5, "filled", "2026-11-10T15:00:00.000Z", "stream"),
        line(
          "lifecycle:asn",
          put,
          "sell",
          1,
          0,
          "assigned",
          "2026-11-20T21:00:00.000Z",
          "lifecycle",
        ),
        line(
          "lifecycle:trd",
          "SPY",
          "buy",
          100,
          500,
          "option settlement",
          "2026-11-20T21:00:00.000Z",
          "lifecycle",
        ),
        line(
          "sell-shares",
          "SPY",
          "sell",
          100,
          480,
          "filled",
          "2026-11-23T15:00:00.000Z",
          "stream",
        ),
      ];
      await serveNetWorthJson(
        res,
        configWith({ resolveOwnerIds: () => ["human-eric"], readTradeActivity } as never),
        session,
      );
      const row = ericRow(out) as RecordRow & { recordsNote?: string };
      expect(row.recordsNote).toBe(PARTIAL_HISTORY_NOTE);
      expect(row.records?.map((r) => r.kind)).not.toContain("biggest-loss");
    });

    it("omits them for an account with no closed trade — no zero row", async () => {
      const { res, out } = fakeRes();
      const readTradeActivity = async () => [fill("b1", "buy", 100, "2026-11-03T15:00:00.000Z")];
      await serveNetWorthJson(
        res,
        configWith({ resolveOwnerIds: () => ["human-eric"], readTradeActivity } as never),
        session,
      );
      expect(ericRow(out).records).toBeUndefined();
    });
  });

  describe("the hero's extras (#3689 slice 3)", () => {
    const heroConfig = (spy: { t: string; c: number }[] | undefined) =>
      configWith({
        resolveOwnerIds: () => ["human-eric"],
        now: () => new Date("2026-09-23T20:00:00Z"),
        tradingClientFor: () =>
          fakeClient({
            lastEquity: "100000",
            windows: { "7D": { pct: 0.01, base: 100_000, end: 101_000 } },
            // 2026-09-19 closed at 104,000: above today's 101,000.
            full: [
              [Date.UTC(2026, 8, 18) / 1000, 99_000],
              [Date.UTC(2026, 8, 19) / 1000, 104_000],
              [Date.UTC(2026, 8, 22) / 1000, null as unknown as number],
            ],
          }),
        optionsClientFor: () => ({ getBars: async () => spy }) as never,
      });

    type Row = {
      onPaper: string;
      onPaperTone: string;
      toNewHigh?: string;
      allTimeHigh?: { value: string; at: string; aboveNow: number };
      windows: { label: string; vsBenchmark?: string; vsBenchmarkTone?: string }[];
    };
    const rowOf = (out: Answer): Row => (answered(out).accounts as Row[])[0] as Row;

    it("reports what's on paper from the board's positions", async () => {
      const { res, out } = fakeRes();
      await serveNetWorthJson(res, heroConfig(undefined), session);
      // NVDA: 1 share at $100, marked at $110.
      expect(rowOf(out).onPaper).toBe("+$10");
      expect(rowOf(out).onPaperTone).toBe("pos");
    });

    it("draws the all-time high from the full history and the gap to it", async () => {
      const { res, out } = fakeRes();
      await serveNetWorthJson(res, heroConfig(undefined), session);
      const row = rowOf(out);
      expect(row.allTimeHigh?.value).toBe("$104,000");
      expect(row.allTimeHigh?.at).toBe("9/19");
      expect(row.allTimeHigh?.aboveNow).toBeCloseTo(104_000 / 101_000 - 1, 6);
      expect(row.toNewHigh).toBe("$3,000");
    });

    it("scores each window against SPY over the same span", async () => {
      const { res, out } = fakeRes();
      const spy = [
        { t: "2026-09-16T04:00:00Z", c: 500 },
        { t: "2026-09-23T04:00:00Z", c: 503 },
      ];
      await serveNetWorthJson(res, heroConfig(spy), session);
      const w7 = must(
        rowOf(out).windows.find((w) => w.label === "7D"),
        "7D",
      );
      // +1.00% vs SPY's +0.60% = +0.4 pts.
      expect(w7.vsBenchmark).toBe("+0.4 pts vs S&P");
      expect(w7.vsBenchmarkTone).toBe("pos");
    });

    it("leaves the S&P column out when the feed can't answer", async () => {
      const { res, out } = fakeRes();
      await serveNetWorthJson(res, heroConfig(undefined), session);
      expect(rowOf(out).windows.every((w) => w.vsBenchmark === undefined)).toBe(true);
    });
  });
});
