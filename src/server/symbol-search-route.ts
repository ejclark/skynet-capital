import type { ServerResponse } from "node:http";
import { assetSearch } from "../alpaca/alpaca-asset-cache.js";
import type { DashboardServerConfig } from "./dashboard-server-config.js";
import { sendJson } from "./page-shell.js";

/** A loose in-progress-typing shape — letters only, up to 10 of them. Deliberately NOT
 *  `UNDERLYING_PATTERN`, which is anchored for a COMPLETE symbol and would reject a partial
 *  query mid-keystroke (e.g. "GAT"). */
const IN_PROGRESS_QUERY = /^[A-Za-z]{1,10}$/;

/**
 * Live tier-2 symbol lookup (#2017-adjacent, Phase 0.8b) — Alpaca's own asset list, asked when the
 * curated directory has no SYMBOL match. Same identity/degrade doctrine as `quote-route.ts`: the
 * requester's own linked client only, and every failure answers 200, never an error status — this
 * is autocomplete, not a validated submission. But a failed read is never silent: the answer's
 * `universe` says the live list is unavailable or stale and why (`alpaca-asset-cache.ts`).
 */
export async function serveSymbolSearch(
  res: ServerResponse,
  url: string,
  config: DashboardServerConfig,
  requesterId: string | undefined,
): Promise<void> {
  const params = new URL(url, "http://localhost").searchParams;
  const q = (params.get("q") ?? "").trim();
  if (!IN_PROGRESS_QUERY.test(q)) {
    sendJson(res, 200, { hits: [] });
    return;
  }
  const client =
    requesterId && config.optionsClientFor ? config.optionsClientFor(requesterId) : undefined;
  if (!client) {
    // Said, never silent: an empty list alone would read as "no such symbol".
    sendJson(res, 200, {
      hits: [],
      universe: { state: "unavailable", error: "this session isn't linked to an Alpaca account" },
    });
    return;
  }
  // `universe` rides along so the field can say when Alpaca's list couldn't be read — a refused
  // read (a 401) is logged here and named there, never an empty list that reads as "no such symbol".
  const { hits, universe } = await assetSearch(() => client.getAssets(), q, {
    report: config.logLine ?? ((line) => process.emitWarning(line)),
    // Whose keys this read uses: a failure is theirs, never another member's note.
    ...(requesterId ? { key: requesterId } : {}),
  });
  sendJson(res, 200, { hits, universe });
}
