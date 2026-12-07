import type { ServerResponse } from "node:http";
import type { AlpacaPortfolioHistory } from "../alpaca/alpaca-trading-client.js";
import { DAY_MS } from "../domain/time.js";
import type { TradeActivityRecord } from "../observatory/activity-record.js";
import { BENCHMARK_LOOKBACK_DAYS, benchmarkReturns } from "../observatory/benchmark-returns.js";
import { bookedRecords } from "../observatory/booked-records.js";
import { deskLedger } from "../observatory/desk-data.js";
import { lastFinite } from "../observatory/month-return-sync.js";
import {
  type AccountNetWorthInput,
  accountsNetWorthView,
  type BenchmarkInput,
  type NetWorthWindowInput,
  type NetWorthWindowKey,
} from "../observatory/networth-json-view.js";
import { participantUnrealized } from "../observatory/participant-card.js";
import type { ParticipantSnapshot } from "../observatory/participant-snapshot.js";
import type { Session } from "./auth/session.js";
import { resolveOwnedIds } from "./dashboard-identity.js";
import type { DashboardServerConfig } from "./dashboard-server-config.js";

/**
 * `/api/accounts/networth` — the Accounts page's Summary section, as data. The session's OWN
 * accounts only (`resolveOwnedIds`, the same link `/api/settings` uses — never a client-supplied
 * id), each with total equity, the day's move, and flow-adjusted ROI over 7D/1M/3M/1Y, plus an
 * "all accounts" aggregate. Read-only, member-tier (the auth gate already held the boundary); the
 * ownership check here is what keeps one member out of another's book.
 *
 * One unreachable account never blanks the rest: a broker-read failure (history or the account
 * fetch) is swallowed per-account, that account's windows read "—", and it's excluded from the
 * aggregate — the same posture `buildParticipantSnapshot` takes for the board.
 */

/** Alpaca `period` for each window this view shows (`1A` = one year). */
const PERIOD: Record<NetWorthWindowKey, string> = {
  "7D": "1W",
  "1M": "1M",
  "3M": "3M",
  "1Y": "1A",
};

const WINDOW_KEYS: readonly NetWorthWindowKey[] = ["7D", "1M", "3M", "1Y"];

function emptyWindows(): Record<NetWorthWindowKey, NetWorthWindowInput> {
  return { "7D": {}, "1M": {}, "3M": {}, "1Y": {} };
}

/** The highest finite daily equity in a full-history read, with its day (#3689's high line). A
 *  read that resolved to something other than a history payload (a transport answering another
 *  shape, a proxy's HTML page) carries no series to walk — no high line, never a throw: the header
 *  above promises one unreadable feed blanks nothing else, and a `TypeError` here once escaped
 *  that promise as a 500 that emptied the whole Overview (the crawl's ninth dead end, PR #3801). */
function highestClose(
  h: AlpacaPortfolioHistory | undefined,
): { value: number; at: string } | undefined {
  if (!(h && Array.isArray(h.equity) && Array.isArray(h.timestamp))) return undefined;
  let best: { value: number; at: string } | undefined;
  h.equity.forEach((v, i) => {
    const ts = h.timestamp[i];
    if (typeof v !== "number" || !Number.isFinite(v) || v <= 0 || typeof ts !== "number") return;
    if (!best || v > best.value) best = { value: v, at: new Date(ts * 1000).toISOString() };
  });
  return best;
}

/** The first day the account held money, from the same full-history read — where its record
 *  begins, so a window reaching further back is never shown as complete (#5211). */
function firstFundedDay(h: AlpacaPortfolioHistory | undefined): string | undefined {
  if (!(h && Array.isArray(h.equity) && Array.isArray(h.timestamp))) return undefined;
  const i = h.equity.findIndex((v) => typeof v === "number" && Number.isFinite(v) && v > 0);
  const ts = i < 0 ? undefined : h.timestamp[i];
  return typeof ts === "number" ? new Date(ts * 1000).toISOString() : undefined;
}

/** SPY's per-window return, through the first owned account with a market-data client. One feed
 *  read serves every account and the aggregate. Any failure leaves the "vs S&P" column out rather
 *  than guessing. */
async function spyBenchmark(
  config: DashboardServerConfig,
  ownedIds: readonly string[],
): Promise<BenchmarkInput> {
  const client = ownedIds.map((id) => config.optionsClientFor?.(id)).find(Boolean);
  if (!client) return {};
  const end = config.now?.() ?? new Date();
  const start = new Date(end.getTime() - BENCHMARK_LOOKBACK_DAYS * DAY_MS);
  const bars = await client
    .getBars("SPY", start.toISOString().slice(0, 10), end.toISOString().slice(0, 10))
    .catch(() => undefined);
  return bars ? benchmarkReturns(bars) : {};
}

/** The account's booked-P/L records (#8285) over its durable fill ledger. Only called with lines in
 *  it: an empty one would fall back to the broker's bounded window, which is no record. Each leg of
 *  a multi-leg order is grouped under its parent, so a spread close counts once.
 *
 *  A leg's parent comes from the line itself (the stream's, which the per-order fold keeps whichever
 *  line wins) or, failing that, from the decision store's leg table — the one lineage a spread
 *  journaled whole by the backfill has (#9057). A leg row joins only on the contract and side the
 *  line traded, the rule Activity's spread fold holds (`spread-activity.ts`). A member's own spread
 *  that only ever reached the ledger through the backfill has neither, and still scores per leg. */
function recordsOf(
  found: Pick<ParticipantSnapshot, "id" | "activity">,
  records: readonly TradeActivityRecord[],
  findSpreadLeg: DashboardServerConfig["findSpreadLeg"],
): AccountNetWorthInput["bookedRecords"] {
  const parentOf = new Map<string, string>();
  for (const r of records) {
    const leg = r.parentOrderId ? undefined : findSpreadLeg?.(r.orderId);
    const placed = leg?.occSymbol === r.symbol && leg.side === r.side;
    const parent = r.parentOrderId ?? (placed ? leg.parentOrderId : undefined);
    if (parent) parentOf.set(r.orderId, parent);
  }
  return bookedRecords(deskLedger(found, records), { parentOf }).records;
}

async function accountNetWorth(
  config: DashboardServerConfig,
  found: {
    readonly id: string;
    readonly displayName: string;
    readonly kind: "human" | "bot";
    readonly equity: number;
    readonly cash: number;
    readonly optionsBuyingPower?: number;
    readonly positions: readonly unknown[];
    readonly activity?: ParticipantSnapshot["activity"];
    readonly realizedPl?: number;
    readonly error?: string;
  },
  unrealizedPl?: number,
): Promise<AccountNetWorthInput> {
  const id = found.id;
  const base = {
    id,
    name: found.displayName,
    kind: found.kind,
    positionCount: found.positions.length,
  };

  // An errored snapshot (or one with no broker client wired, e.g. offline) carries no equity and no
  // history — the row renders "—" throughout and is excluded from the aggregate by its `error`.
  const client = config.tradingClientFor?.(id);
  const errored = typeof found.error === "string" ? found.error : undefined;
  if (!client || errored) {
    return {
      ...base,
      ...(errored ? { error: errored } : {}),
      windows: emptyWindows(),
    };
  }

  // The account fetch gives `last_equity` (the previous close the day move measures from); the four
  // window history calls each give one window's flow-adjusted base→end arc; a sixth reads the whole
  // history for the all-time high the hero draws (#3689). All six run in parallel and fail
  // independently — a history timeout turns one window (or the high line) to "—", not the whole row.
  const [records, account, fullHistory, ...histories] = await Promise.all([
    // The durable fill ledger, for the booked-P/L records (#8285). With none wired (offline) the
    // records are omitted, never computed from the broker's bounded recent-order window.
    config.readTradeActivity?.(id).catch(() => undefined),
    client.getAccount().catch(() => undefined),
    client.getPortfolioHistoryByRange("2000-01-01").catch(() => undefined),
    ...WINDOW_KEYS.map((key) => client.getPortfolioHistory(PERIOD[key]).catch(() => undefined)),
  ]);
  const allTimeHigh = highestClose(fullHistory);
  const historyStart = firstFundedDay(fullHistory);

  const lastEquityStr = account?.last_equity;
  const lastEquity =
    typeof lastEquityStr === "string" && lastEquityStr.length > 0
      ? Number(lastEquityStr)
      : undefined;

  const windows = emptyWindows();
  WINDOW_KEYS.forEach((key, i) => {
    const h = histories[i] as AlpacaPortfolioHistory | undefined;
    const returnFraction = lastFinite(h?.profit_loss_pct);
    const baseValue = h?.base_value;
    const end = lastFinite(h?.equity);
    if (
      returnFraction !== undefined &&
      typeof baseValue === "number" &&
      Number.isFinite(baseValue) &&
      end !== undefined
    ) {
      windows[key] = { returnFraction, base: baseValue, end };
    }
  });

  return {
    ...base,
    equity: found.equity,
    cash: found.cash,
    ...(found.optionsBuyingPower !== undefined
      ? { optionsBuyingPower: found.optionsBuyingPower }
      : {}),
    ...(lastEquity !== undefined && Number.isFinite(lastEquity) ? { lastEquity } : {}),
    ...(typeof found.realizedPl === "number" ? { realizedPl: found.realizedPl } : {}),
    ...(typeof unrealizedPl === "number" && Number.isFinite(unrealizedPl) ? { unrealizedPl } : {}),
    ...(allTimeHigh ? { allTimeHigh } : {}),
    ...(historyStart ? { historyStart } : {}),
    ...(records && records.length > 0
      ? { bookedRecords: recordsOf(found, records, config.findSpreadLeg) }
      : {}),
    windows,
  };
}

/** Handle `GET /api/accounts/networth`. */
export async function serveNetWorthJson(
  res: ServerResponse,
  config: DashboardServerConfig,
  session: Session | undefined,
): Promise<void> {
  const ownedIds = config.auth ? resolveOwnedIds(session, config) : [];
  const state = config.hub.getState();
  const board = state.participants;

  const benchmarkRead = spyBenchmark(config, ownedIds);
  const inputs = await Promise.all(
    ownedIds.map((id): Promise<AccountNetWorthInput> => {
      const found = board.find((p) => p.id === id);
      if (!found) {
        // An owned id not yet on the board (just linked, broker read pending) — name it honestly
        // and exclude from totals via `error`, mirroring `/api/settings`' not-found synthesis.
        const profile = config.accountAdmin?.profileFor(id);
        return Promise.resolve({
          id,
          name: profile?.displayName ?? id,
          kind: "human",
          positionCount: 0,
          error: "not on the board yet",
          windows: emptyWindows(),
        });
      }
      return accountNetWorth(config, found, participantUnrealized(found));
    }),
  );

  res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(accountsNetWorthView(state.generatedAt, inputs, await benchmarkRead)));
}
