import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { offlineBootEnv } from "../../scripts/crawl/server.mjs";
import { UPCOMING_PRINTS } from "../../src/domain/earnings-calendar.js";
import type { Participant } from "../../src/participants/participant.js";
import { offlineClock } from "../../src/scripts/offline-clocks.js";
import {
  LIVE_SOURCE,
  OFFLINE_SOURCE,
  wirePracticeData,
} from "../../src/scripts/practice-data-wiring.js";
import { moveAround, type PracticeData, puzzlePrints } from "../../src/server/practice-puzzle.js";

/** The puzzle reads on a house login, never a member's; offline it reads labelled fixture bars. */

const bot = {
  id: "sauron",
  kind: "bot",
  credentials: { apiKey: "k", apiSecret: "s" },
} as Participant;
const human = {
  id: "human-a",
  kind: "human",
  credentials: { apiKey: "k", apiSecret: "s" },
} as Participant;

describe("wirePracticeData", () => {
  it("live: reads adjusted daily bars on the first house bot's client", async () => {
    const asked: string[] = [];
    const data = wirePracticeData({
      dataSource: {
        mode: "live",
        optionsClientFactory: (p) => {
          asked.push(p.id);
          return {
            getBars: (_s: string, _a: string, _b: string, _l: number, adj: string) =>
              Promise.resolve(adj === "all" ? [] : undefined),
          } as never;
        },
      },
      envRoster: [human, bot],
    });
    expect(data?.source).toBe(LIVE_SOURCE);
    expect(asked).toEqual(["sauron"]);
    expect(await data?.bars("NVDA", "a", "b")).toEqual([]);
  });

  it("live with no house bot: no data login, never a member's", () => {
    const data = wirePracticeData({
      dataSource: { mode: "live", optionsClientFactory: () => ({}) as never },
      envRoster: [human],
    });
    expect(data).toBeUndefined();
  });

  it("offline: fixture bars, labelled as invented, on the pinned clock", async () => {
    const dir = mkdtempSync(join(tmpdir(), "practice-"));
    const path = join(dir, "bars.json");
    writeFileSync(path, JSON.stringify({ bars: { MSFT: [{ t: "2026-10-28", c: 1 }] } }));
    const now = () => new Date("2026-11-09T14:00:00Z");
    const data = wirePracticeData({
      dataSource: { mode: "offline", optionsClientFactory: () => ({}) as never },
      envRoster: [],
      offlineNow: now,
      fixturePath: path,
    });
    expect(data?.source).toBe(OFFLINE_SOURCE);
    expect(data?.now?.()).toEqual(now());
    expect((await data?.bars("MSFT", "", ""))?.length).toBe(1);
    expect(await data?.bars("NVDA", "", "")).toBeUndefined();
  });
});

/**
 * #9004: the journey boots (offlineBootEnv) pin no SKYNET_EDITION_NOW, so the puzzle read the
 * October-2026 fixture bars against the wall clock. Once a cast name's January 2027 print is
 * confirmed and past, `puzzlePrints` picks it, the fixture has no bar that day, and the name drops:
 * at 2027-01-28 one name is left, below MIN_NAMES, and first-timer step s4c goes red. The fixture
 * now carries the day its bars were cut for, and an offline boot reads the puzzle on that day.
 */
describe("the offline puzzle on a journey boot (#9004)", () => {
  const fixturePath = join(process.cwd(), "fixtures/offline/practice-bars.json");
  const journeyEnv = offlineBootEnv({ mode: "open", port: 8790, bridgePort: 8791, fixtures: "/x" });
  const wire = (offlineNow?: () => Date) =>
    wirePracticeData({
      dataSource: { mode: "offline", optionsClientFactory: () => ({}) as never },
      envRoster: [],
      ...(offlineNow ? { offlineNow } : {}),
      fixturePath,
    });
  /** The calendar the day the January 2027 rows are confirmed, as the routine confirm will do. */
  const januaryConfirmed = UPCOMING_PRINTS.map((p) =>
    p.date.startsWith("2027-01") ? { ...p, status: "confirmed" as const } : p,
  );
  /** buildPuzzle's own loop over a given calendar: the names with both sessions in the bars. */
  async function namesOn(data: PracticeData, now: Date): Promise<string[]> {
    const today = now.toISOString().slice(0, 10);
    const names: string[] = [];
    for (const print of puzzlePrints(today, januaryConfirmed)) {
      const bars = await data.bars(print.symbol, "", today);
      const name = bars
        ? moveAround(
            print,
            bars.filter((b) => b.t.slice(0, 10) < today),
          )
        : undefined;
      if (name) names.push(name.symbol);
    }
    return names.sort();
  }

  it("reads the fixture's own day, not the wall clock, when no clock is pinned", async () => {
    const data = wire(offlineClock(journeyEnv, "offline", "SKYNET_EDITION_NOW"));
    const wallClock = new Date("2027-01-28T15:00:00Z");
    expect(await namesOn(data as PracticeData, data?.now?.() ?? wallClock)).toEqual([
      "AMZN",
      "GOOG",
      "META",
      "MSFT",
    ]);
  });

  it("a pinned clock still wins over the fixture's day", () => {
    const pinned = new Date("2026-11-20T14:00:00Z");
    expect(wire(() => pinned)?.now?.()).toEqual(pinned);
  });

  it("a fixture with no as-of day reads the wall clock, as before", () => {
    const dir = mkdtempSync(join(tmpdir(), "practice-"));
    const path = join(dir, "bars.json");
    writeFileSync(path, JSON.stringify({ bars: {} }));
    const data = wirePracticeData({
      dataSource: { mode: "offline", optionsClientFactory: () => ({}) as never },
      envRoster: [],
      fixturePath: path,
    });
    expect(data?.now).toBeUndefined();
  });
});
