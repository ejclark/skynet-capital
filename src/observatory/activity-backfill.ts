import type { AlpacaAccountActivity, LifecycleRead } from "../alpaca/alpaca-options-client.js";
import { type AlpacaOrder, RECENT_ORDER_WINDOW } from "../alpaca/alpaca-trading-client.js";
import { unrollOrderLegs } from "../alpaca/order-legs.js";
import { parseLifecycleActivity } from "../trading/option-lifecycle.js";
import {
  type ActivitySource,
  type ActivityStore,
  advancesLedger,
  collapseActivity,
  recordFromOrder,
  recordsFromActivity,
  type TradeActivityRecord,
} from "./activity-store.js";
import { lifecycleActivityId, lifecycleLedgerRecord } from "./option-lifecycle-activity.js";
import type { ActivityView } from "./participant-snapshot.js";

/**
 * CAPTURE FROM THE BROKER'S OWN RECORD — the paths that fill the activity ledger from reads
 * rather than the live stream:
 *
 *  - `reconcileBrokerActivity` — every boot banks the broker's recent-order window, so orders that
 *    landed while the dashboard was down still make it into the ledger before they scroll away.
 *  - `recoverStreamGap` — a reopened fill stream's catch-up read: the boot's window again, paged
 *    back past the drop when needed (#8251).
 *  - `backfillParticipantActivity` — the one-time (re-runnable) retroactive sweep: pages the
 *    broker's full order history back to the account's first order and journals everything the
 *    ledger doesn't already hold. This is the recovery path `history-boot.ts` documented as a
 *    non-goal for equity history — the per-order record makes it possible here.
 *  - `sweepParticipantOptionLifecycle` — the dashboard's half-hourly read of option expiries and
 *    assignments, which fill no order, so neither path above nor the stream ever sees one (#4650).
 *
 * All are idempotent by the same predicate (`advancesLedger`): re-running appends nothing new,
 * which is what makes "run it once, safely" an honest promise.
 */

/** Append `rows` that advance the ledger, deduping against the store and within the call. */
async function appendAdvancing(
  store: ActivityStore,
  rows: readonly TradeActivityRecord[],
  known: Map<string, TradeActivityRecord>,
): Promise<number> {
  let appended = 0;
  for (const row of rows) {
    if (!advancesLedger(known.get(row.orderId), row)) continue;
    await store.record(row);
    known.set(row.orderId, row);
    appended += 1;
  }
  return appended;
}

async function knownOrders(
  store: ActivityStore,
  participantId: string,
): Promise<Map<string, TradeActivityRecord>> {
  return new Map(collapseActivity(await store.list(participantId)).map((r) => [r.orderId, r]));
}

/**
 * Fold a boot snapshot's broker-window rows into the ledger — the restart-gap net. Returns how
 * many lines were written, for the boot log.
 */
export async function reconcileBrokerActivity(
  store: ActivityStore,
  participants: ReadonlyArray<{ readonly id: string; readonly activity?: readonly ActivityView[] }>,
): Promise<number> {
  let appended = 0;
  for (const participant of participants) {
    const rows = recordsFromActivity(participant.activity, participant.id);
    if (rows.length === 0) continue;
    appended += await appendAdvancing(store, rows, await knownOrders(store, participant.id));
  }
  return appended;
}

export interface BackfillResult {
  readonly participantId: string;
  /** Orders the broker returned across all pages. */
  readonly fetched: number;
  /** Ledger lines actually appended (the rest were already held or unjournalable). */
  readonly appended: number;
  readonly pages: number;
}

/** One page of the broker's order list. Always read `nested`, so each multi-leg leg arrives under
 *  its parent and is journaled with `parentOrderId` (`unrollOrderLegs`, #8991); the flat list names
 *  no parent, and a spread banked from it was scored leg by leg. */
type OrderPageParams = { limit: number; until?: string; nested: true };

/** A page cap so a paging bug can never hammer the broker forever: 40 × 500 = 20k orders. */
const MAX_PAGES = 40;
const PAGE_SIZE = 500;

/**
 * Page one participant's full order history (newest first, `until` as the cursor) into the
 * ledger. The client is injected as a single function so the walk is specced with a fake — no
 * transport, no network.
 */
export async function backfillParticipantActivity(opts: {
  readonly participantId: string;
  readonly store: ActivityStore;
  readonly listOrders: (params: OrderPageParams) => Promise<AlpacaOrder[]>;
  readonly pageSize?: number;
  /** Stop once a page reaches an order submitted at or before this moment (ISO) — the walk the
   *  stream-gap net needs, not the whole history. Omitted: page to the first order. */
  readonly since?: string;
  /** Provenance on each appended line; the retroactive sweep's own by default. */
  readonly source?: ActivitySource;
}): Promise<BackfillResult> {
  const pageSize = opts.pageSize ?? PAGE_SIZE;
  let known = await knownOrders(opts.store, opts.participantId);
  let fetched = 0;
  let appended = 0;
  let pages = 0;
  let until: string | undefined;

  while (pages < MAX_PAGES) {
    const orders = await opts.listOrders({
      limit: pageSize,
      nested: true,
      ...(until ? { until } : {}),
    });
    if (orders.length === 0) break;
    pages += 1;
    fetched += orders.length;

    const rows: TradeActivityRecord[] = [];
    for (const { order, parentOrderId } of unrollOrderLegs(orders)) {
      const row = recordFromOrder(
        order,
        opts.participantId,
        opts.source ?? "backfill",
        parentOrderId,
      );
      if (row) rows.push(row);
    }
    // A gap re-read runs beside the live stream, which may have journaled one of these orders
    // while the page was in flight: dedupe against the ledger as it is now, not as it was.
    if (opts.since) known = await knownOrders(opts.store, opts.participantId);
    appended += await appendAdvancing(opts.store, rows, known);

    // `until` is exclusive on submission time, so the oldest row seen is the next page's cursor.
    const oldest = orders[orders.length - 1]?.submitted_at;
    if (orders.length < pageSize || !oldest || oldest === until) break;
    if (opts.since && Date.parse(oldest) <= Date.parse(opts.since)) break;
    until = oldest;
  }

  return { participantId: opts.participantId, fetched, appended, pages };
}

/**
 * The stream-gap net (#8251): when an account's fill stream listens again after a drop, re-read
 * the broker's recent-order window into the ledger — the same read the boot makes — and page back
 * only while that window's oldest order is still newer than the drop. A fill that landed in the
 * gap is then journaled once (`advancesLedger` dedupes against what the stream already wrote), and
 * the ledger's bus carries it on to alert delivery like any other write.
 */
export function recoverStreamGap(opts: {
  readonly participantId: string;
  readonly store: ActivityStore;
  readonly listOrders: (params: OrderPageParams) => Promise<AlpacaOrder[]>;
  /** When the stream first dropped (ISO), from `AlpacaTradeUpdatesStream`'s `onResume`. */
  readonly droppedAt: string;
}): Promise<BackfillResult> {
  return backfillParticipantActivity({
    participantId: opts.participantId,
    store: opts.store,
    listOrders: opts.listOrders,
    pageSize: RECENT_ORDER_WINDOW,
    since: opts.droppedAt,
    source: "broker",
  });
}

/** A page cap for the lifecycle sweep too — same defensive reasoning as `MAX_PAGES` above.
 *  Exported so the read-only shape capture (`src/scripts/capture-option-lifecycle.ts`) walks the
 *  same activity feed under the same bounds instead of keeping a second copy of them. */
export const LIFECYCLE_MAX_PAGES = 40;
/** Matches `AlpacaOptionsClient.getOptionLifecycleActivities`'s own `page_size` — a page shorter
 *  than this is the broker saying "that's everything", same signal `backfillParticipantActivity`
 *  reads off `orders.length < pageSize` above. */
export const LIFECYCLE_PAGE_SIZE = 100;

/** A page of raw activities as ledger lines — a row that does not parse as one of the four types is
 *  dropped, never journaled half-read. */
function lifecycleRows(
  raw: readonly AlpacaAccountActivity[],
  participantId: string,
): TradeActivityRecord[] {
  const rows: TradeActivityRecord[] = [];
  for (const activity of raw) {
    const parsed = parseLifecycleActivity(activity);
    if (parsed) rows.push(lifecycleLedgerRecord(parsed, participantId));
  }
  return rows;
}

/**
 * Page one participant's option lifecycle activities (`OPEXP`/`OPASN`/`OPEXC`/`OPTRD` — #468
 * criterion 6) into the same durable ledger `backfillParticipantActivity` fills from order
 * history. Idempotent by the same `advancesLedger` predicate: each activity's own id is namespaced
 * into its `orderId` (`lifecycleOrderId`), so re-running appends nothing already held.
 */
export async function backfillParticipantOptionLifecycle(opts: {
  readonly participantId: string;
  readonly store: ActivityStore;
  readonly listLifecycleActivities: (after?: string) => Promise<AlpacaAccountActivity[]>;
  readonly pageSize?: number;
}): Promise<BackfillResult> {
  const pageSize = opts.pageSize ?? LIFECYCLE_PAGE_SIZE;
  const known = await knownOrders(opts.store, opts.participantId);
  let fetched = 0;
  let appended = 0;
  let pages = 0;
  let after: string | undefined;

  while (pages < LIFECYCLE_MAX_PAGES) {
    const raw = await opts.listLifecycleActivities(after);
    if (raw.length === 0) break;
    pages += 1;
    fetched += raw.length;

    appended += await appendAdvancing(opts.store, lifecycleRows(raw, opts.participantId), known);

    const oldest = raw[raw.length - 1]?.id;
    if (raw.length < pageSize || !oldest || oldest === after) break;
    after = oldest;
  }

  return { participantId: opts.participantId, fetched, appended, pages };
}

/** The newest broker activity id among these ledger lines, or `undefined` when none is a lifecycle
 *  line. Alpaca's activity ids lead with their own timestamp (`20261113000000000::<uuid>`) and are
 *  the key its paging walks, so the greatest id is the latest activity in the broker's own order. */
function newestLifecycleActivityId(records: Iterable<TradeActivityRecord>): string | undefined {
  let newest: string | undefined;
  for (const record of records) {
    const id = lifecycleActivityId(record.orderId);
    if (id !== undefined && (newest === undefined || id > newest)) newest = id;
  }
  return newest;
}

type LifecycleSweepResult =
  | { readonly ok: true; readonly fetched: number; readonly appended: number }
  | { readonly ok: false };

/**
 * What is new for one participant — the dashboard's half-hourly pass (`dashboard-option-lifecycle.ts`).
 *
 * An ordinary pass reads ONE PAGE and resumes from the ledger, not from memory: the cursor is the
 * newest lifecycle activity id the store already holds, and the read starts just past it, oldest
 * first. So a pass never re-reads history the ledger has, a restart loses nothing, and a burst
 * longer than one page is finished by the passes after it rather than skipped. With nothing held
 * yet, the read starts at the account's first lifecycle activity. Idempotent by the same
 * `advancesLedger` predicate as every other path: a page the store already holds appends nothing.
 *
 * `fromStart` (the first pass after each boot) instead pages the account's whole lifecycle history,
 * oldest first, up to `LIFECYCLE_MAX_PAGES`. The cursor alone cannot heal a row the parser refused
 * once a later row was journaled: the cursor is already past it, so no ordinary pass reads it
 * again (#9297 — a credit spread's long-leg expiry refused before #9247 kept its lot open and the
 * booked P/L wrong). A parser fix only ever arrives with a deploy, and a deploy is a boot, so one
 * full re-read per boot is what lets the fixed parser reach the rows the old one refused.
 */
export async function sweepParticipantOptionLifecycle(opts: {
  readonly participantId: string;
  readonly store: ActivityStore;
  readonly readLifecycleAfter: (afterId?: string) => Promise<LifecycleRead>;
  readonly fromStart?: boolean;
}): Promise<LifecycleSweepResult> {
  const known = await knownOrders(opts.store, opts.participantId);
  if (!opts.fromStart) {
    const read = await opts.readLifecycleAfter(newestLifecycleActivityId(known.values()));
    if (!read.ok) return { ok: false };
    const rows = lifecycleRows(read.rows, opts.participantId);
    const appended = await appendAdvancing(opts.store, rows, known);
    return { ok: true, fetched: read.rows.length, appended };
  }

  let fetched = 0;
  let appended = 0;
  let after: string | undefined;
  for (let pages = 0; pages < LIFECYCLE_MAX_PAGES; pages += 1) {
    const read = await opts.readLifecycleAfter(after);
    // A failed page keeps what the pages before it banked; the caller re-reads from the start.
    if (!read.ok) return { ok: false };
    fetched += read.rows.length;
    appended += await appendAdvancing(
      opts.store,
      lifecycleRows(read.rows, opts.participantId),
      known,
    );
    const newest = read.rows[read.rows.length - 1]?.id;
    if (read.rows.length < LIFECYCLE_PAGE_SIZE || !newest || newest === after) break;
    after = newest;
  }
  return { ok: true, fetched, appended };
}
