import type { AssetListRead } from "../../src/alpaca/alpaca-options-client";

/**
 * The live symbol universe behind the Symbol field (the ANT bug, 2026-12): a new listing must show
 * once Alpaca marks it tradable, a listed-but-not-tradable one must be told apart, and a refused
 * read (Alpaca answered 401) must say so — never sit in the cache for six hours as an empty list
 * that reads exactly like "no such symbol". Each test re-imports the module for a cold cache; the
 * fixtures are this file's own, never a live call.
 */

const RETRY_MS = 60_000;
const TTL_MS = 21_600_000;
const T0 = Date.parse("2026-12-02T15:00:00.000Z");

const UNIVERSE: AssetListRead = {
  ok: true,
  rows: [
    { symbol: "AAPL", name: "Apple Inc.", tradable: true },
    { symbol: "ANT", name: "Fixture IPO Inc.", tradable: true },
    { symbol: "PREIPO", name: "Fixture Pending Co.", tradable: false },
  ],
};
const REFUSED: AssetListRead = { ok: false, reason: "Alpaca answered 401" };

async function freshSearch() {
  rstest.resetModules();
  return (await import("../../src/alpaca/alpaca-asset-cache")).assetSearch;
}

describe("assetSearch — the live universe", () => {
  it("shows a newly listed symbol from Alpaca's list once it's tradable", async () => {
    const assetSearch = await freshSearch();
    const result = await assetSearch(
      () => Promise.resolve(UNIVERSE),
      "ANT",
      8,
      () => T0,
    );
    expect(result.hits[0]).toEqual({ symbol: "ANT", name: "Fixture IPO Inc.", tradable: true });
    expect(result.universe).toEqual({ state: "fresh", fetchedAt: new Date(T0).toISOString() });
  });

  it("keeps a listed-but-not-yet-tradable symbol, flagged, instead of hiding it", async () => {
    const assetSearch = await freshSearch();
    const result = await assetSearch(
      () => Promise.resolve(UNIVERSE),
      "PREIPO",
      8,
      () => T0,
    );
    expect(result.hits).toEqual([
      { symbol: "PREIPO", name: "Fixture Pending Co.", tradable: false },
    ]);
  });

  it("reports a cold refused read as unavailable, loudly, and retries instead of caching it", async () => {
    const assetSearch = await freshSearch();
    const reported: string[] = [];
    const cold = await assetSearch(
      () => Promise.resolve(REFUSED),
      "ANT",
      8,
      () => T0,
      (m) => reported.push(m),
    );
    expect(cold.hits).toEqual([]);
    expect(cold.universe).toEqual({ state: "unavailable", error: "Alpaca answered 401" });
    expect(reported.join(" ")).toContain("401");

    // A minute later the keys work again: the next read fetches, rather than serving the failure
    // as a fresh empty list until the six-hour refresh.
    let calls = 0;
    const healed = await assetSearch(
      () => {
        calls++;
        return Promise.resolve(UNIVERSE);
      },
      "ANT",
      8,
      () => T0 + RETRY_MS + 1,
    );
    expect(calls).toBe(1);
    expect(healed.hits.map((h) => h.symbol)).toContain("ANT");
  });

  it("does not re-fetch a refused read on every keystroke", async () => {
    const assetSearch = await freshSearch();
    let calls = 0;
    const refusing = () => {
      calls++;
      return Promise.resolve(REFUSED);
    };
    await assetSearch(refusing, "AN", 8, () => T0);
    const next = await assetSearch(refusing, "ANT", 8, () => T0 + 1_000);
    expect(calls).toBe(1);
    expect(next.universe).toEqual({ state: "unavailable", error: "Alpaca answered 401" });
  });

  it("serves the last good list marked stale, with when it was read, after a refresh is refused", async () => {
    const assetSearch = await freshSearch();
    await assetSearch(
      () => Promise.resolve(UNIVERSE),
      "ANT",
      8,
      () => T0,
    );
    const later = await assetSearch(
      () => Promise.resolve(REFUSED),
      "ANT",
      8,
      () => T0 + TTL_MS + 1,
    );
    expect(later.hits.map((h) => h.symbol)).toContain("ANT");
    expect(later.universe).toEqual({
      state: "stale",
      fetchedAt: new Date(T0).toISOString(),
      error: "Alpaca answered 401",
    });
  });

  it("treats a thrown read like a refused one", async () => {
    const assetSearch = await freshSearch();
    const result = await assetSearch(
      () => Promise.reject(new Error("socket hang up")),
      "ANT",
      8,
      () => T0,
    );
    expect(result.universe).toMatchObject({ state: "unavailable" });
    expect(result.universe.state === "unavailable" && result.universe.error).toContain(
      "socket hang up",
    );
  });
});
