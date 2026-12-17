import { fixtureCalendar, fixtureMarketClock } from "../../src/adapters/fixture-market-hours.js";

/**
 * The offline worlds' `/v2/calendar` and `/v3/clock` bodies, read straight off the builders (the
 * transports' specs reach them only through a client). The shapes are Alpaca's; the sessions come
 * from the checked-in table: 9:30–4:00 ET, 1:00 PM on a half day, extended hours 4:00 AM to
 * 8:00 PM (5:00 PM after a half day).
 */

interface CalendarRow {
  date: string;
  open: string;
  close: string;
  session_open: string;
  session_close: string;
  settlement_date: string;
}

interface Clock {
  timestamp: string;
  is_market_day: boolean;
  phase: string;
  phase_until: string;
  next_market_open: string;
  next_market_close: string;
  market: { acronym: string; name: string; mic: string; timezone: string };
}

const calendar = (query: string, now: Date): CalendarRow[] =>
  fixtureCalendar(new URLSearchParams(query), now) as CalendarRow[];

const clockAt = (iso: string): Clock => {
  const body = fixtureMarketClock(new Date(iso)) as { clocks: Clock[] };
  const [clock] = body.clocks;
  if (body.clocks.length !== 1 || !clock) throw new Error("expected exactly one NYSE clock");
  return clock;
};

/** Friday 2026-09-18, 10:00 AM ET — e2e's pinned instant. */
const FIXED = new Date("2026-09-18T14:00:00Z");

describe("fixtureCalendar", () => {
  describe("when asked for an ordinary trading day", () => {
    it("lists its regular session and extended hours on New York's wall clock", () => {
      expect(calendar("start=2026-09-18&end=2026-09-18", FIXED)).toEqual([
        {
          date: "2026-09-18",
          open: "09:30",
          close: "16:00",
          session_open: "0400",
          session_close: "2000",
          settlement_date: "2026-09-18",
        },
      ]);
    });
  });

  describe("when the range covers an early close", () => {
    it("closes at 1:00 PM and ends after-hours at 5:00 PM", () => {
      const [row] = calendar("start=2026-11-27&end=2026-11-27", FIXED);
      expect(row?.close).toBe("13:00");
      expect(row?.session_close).toBe("1700");
      expect(row?.open).toBe("09:30");
    });
  });

  describe("when the range covers a holiday and a weekend", () => {
    it("leaves out the days the exchange is shut", () => {
      const days = calendar("start=2026-11-25&end=2026-11-30", FIXED).map((r) => r.date);
      expect(days).toEqual(["2026-11-25", "2026-11-27", "2026-11-30"]);
    });
  });

  describe("when the range is a weekend only", () => {
    it("returns no rows", () => {
      expect(calendar("start=2026-09-19&end=2026-09-20", FIXED)).toEqual([]);
    });
  });

  describe("when no bounds are given", () => {
    it("reads both as the date of now in New York", () => {
      expect(calendar("", FIXED).map((r) => r.date)).toEqual(["2026-09-18"]);
    });

    it("uses New York's date, not UTC's, late in the evening", () => {
      // 2026-09-19 01:30Z is still Friday 9:30 PM ET.
      const lateFriday = new Date("2026-09-19T01:30:00Z");
      expect(calendar("", lateFriday).map((r) => r.date)).toEqual(["2026-09-18"]);
    });
  });

  describe("when only a start is given", () => {
    it("ends the range on the start date", () => {
      expect(calendar("start=2026-09-17", FIXED).map((r) => r.date)).toEqual(["2026-09-17"]);
    });
  });

  describe("when only an end is given", () => {
    it("starts the range at today", () => {
      expect(calendar("end=2026-09-22", FIXED).map((r) => r.date)).toEqual([
        "2026-09-18",
        "2026-09-21",
        "2026-09-22",
      ]);
    });
  });

  describe("when a bound is not a YYYY-MM-DD date", () => {
    it("ignores it as if it were missing", () => {
      expect(calendar("start=tomorrow&end=soon", FIXED).map((r) => r.date)).toEqual(["2026-09-18"]);
      expect(calendar("start=2026-9-17&end=2026-09-18", FIXED).map((r) => r.date)).toEqual([
        "2026-09-18",
      ]);
    });
  });
});

describe("fixtureMarketClock", () => {
  describe("when the regular session is open", () => {
    const clock = clockAt("2026-09-18T14:00:00Z");

    it("reports the core phase until the 4:00 PM ET close", () => {
      expect(clock.phase).toBe("core");
      expect(clock.phase_until).toBe("2026-09-18T20:00:00.000Z");
      expect(clock.next_market_close).toBe("2026-09-18T20:00:00.000Z");
    });

    it("names the next session's open as Monday's, and today as a market day", () => {
      expect(clock.is_market_day).toBe(true);
      expect(clock.next_market_open).toBe("2026-09-21T13:30:00.000Z");
    });

    it("identifies the exchange and stamps the instant it was read at", () => {
      expect(clock.market).toEqual({
        acronym: "NYSE",
        name: "New York Stock Exchange",
        mic: "XNYS",
        timezone: "America/New_York",
      });
      expect(clock.timestamp).toBe("2026-09-18T14:00:00.000Z");
    });
  });

  describe("when it is the pre-market on a trading day", () => {
    it("reports pre until the open, from 4:00 AM ET on", () => {
      const early = clockAt("2026-09-18T08:00:00Z");
      expect(early.phase).toBe("pre");
      expect(early.phase_until).toBe("2026-09-18T13:30:00.000Z");
      expect(early.next_market_open).toBe("2026-09-18T13:30:00.000Z");
      expect(early.next_market_close).toBe("2026-09-18T20:00:00.000Z");
    });

    it("is still closed a minute before 4:00 AM ET, until pre-market starts", () => {
      const before = clockAt("2026-09-18T07:59:00Z");
      expect(before.phase).toBe("closed");
      expect(before.is_market_day).toBe(true);
      expect(before.phase_until).toBe("2026-09-18T08:00:00.000Z");
    });
  });

  describe("when the regular session has just closed", () => {
    it("reports post until 8:00 PM ET", () => {
      const post = clockAt("2026-09-18T20:30:00Z");
      expect(post.phase).toBe("post");
      expect(post.phase_until).toBe("2026-09-19T00:00:00.000Z");
    });

    it("reports post only until 5:00 PM ET after a half day", () => {
      const post = clockAt("2026-11-27T18:30:00Z");
      expect(post.phase).toBe("post");
      expect(post.phase_until).toBe("2026-11-27T22:00:00.000Z");
    });
  });

  describe("when the extended hours are over", () => {
    it("reports closed until the next session's pre-market", () => {
      const night = clockAt("2026-09-19T01:00:00Z");
      expect(night.phase).toBe("closed");
      expect(night.phase_until).toBe("2026-09-21T08:00:00.000Z");
      expect(night.next_market_open).toBe("2026-09-21T13:30:00.000Z");
    });
  });

  describe("when it is a weekend", () => {
    it("is not a market day and points at Monday's session", () => {
      const saturday = clockAt("2026-09-19T15:00:00Z");
      expect(saturday.is_market_day).toBe(false);
      expect(saturday.phase).toBe("closed");
      expect(saturday.next_market_open).toBe("2026-09-21T13:30:00.000Z");
      expect(saturday.next_market_close).toBe("2026-09-21T20:00:00.000Z");
    });
  });

  describe("when it is a market holiday", () => {
    it("is not a market day and looks ahead to the early close that follows", () => {
      const thanksgiving = clockAt("2026-11-26T15:00:00Z");
      expect(thanksgiving.is_market_day).toBe(false);
      expect(thanksgiving.phase).toBe("closed");
      expect(thanksgiving.phase_until).toBe("2026-11-27T09:00:00.000Z");
      expect(thanksgiving.next_market_close).toBe("2026-11-27T18:00:00.000Z");
    });
  });
});
