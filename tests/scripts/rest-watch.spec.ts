import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "@rstest/core";
import {
  bucketOf,
  FALSIFIER_MINUTE,
  formatVerdict,
  judge,
  readLog,
  toSample,
} from "../../scripts/rest-watch.mjs";

// #8289's falsifier — "wrong if, in the first surge hour after slice 1 merges, REST still reaches
// 0 before minute 45 of its window" — was a reading nobody was scheduled to take. These specs pin
// how a minute-by-minute log of `gh api rate_limit` answers it, window by window, and that the
// App's own bucket (#6319) never stands in for the personal allowance.

const WATCH = resolve("scripts/rest-watch.mjs");
const RESET = 1_795_647_600; // a window that opened 3600s earlier
const OPENED_MS = (RESET - 3600) * 1000;

function at(minute: number, remaining: number, bucket = "user", reset = RESET) {
  return toSample(
    { resources: { core: { limit: 5000, used: 5000 - remaining, remaining, reset } } },
    bucket as "user",
    new Date(OPENED_MS + minute * 60_000 + (reset - RESET) * 1000),
  );
}

describe("rest watch: the falsifier, read from samples", () => {
  it("calls a window wrong when REST reads 0 before minute 45", () => {
    const r = judge([at(1, 4000), at(20, 900), at(31, 0), at(50, 0)]);
    expect(r.verdict).toBe("wrong");
    expect(r.windows[0]).toMatchObject({ emptyAt: 31, verdict: "wrong", peakUsed: 5000 });
    expect(formatVerdict(r).split("\n")[0]).toMatch(/WRONG.*minute 31/);
  });

  it("holds a window that ran dry only at or after minute 45, or never, once seen past it", () => {
    // REST left at minute 45 itself, so the 0 read a minute later cannot have come earlier.
    expect(judge([at(2, 3000), at(FALSIFIER_MINUTE, 10), at(46, 0)]).verdict).toBe("held");
    expect(judge([at(2, 3000), at(46, 120), at(59, 40)]).windows[0]).toMatchObject({
      emptyAt: null,
      verdict: "held",
      seen: [2, 59],
    });
  });

  it("says unread, not held, when no sample reached minute 45 and none read 0", () => {
    const r = judge([at(3, 4000), at(30, 1200)]);
    expect(r.verdict).toBe("unread");
    expect(formatVerdict(r).split("\n")[0]).toMatch(/not read yet/);
  });

  it("says unread, not held, when nothing bounds an empty read from below at minute 45 (#8542)", () => {
    // #8289's own window ran dry near minute 32; a watcher started at minute 47.5 first sees 0.
    const lateStart = judge([at(47.5, 0)]);
    expect(lateStart.verdict).toBe("unread");
    expect(lateStart.windows[0]).toMatchObject({ emptyAt: 47.5, verdict: "unread" });
    expect(formatVerdict(lateStart).split("\n")[0]).toMatch(/not read yet/);
    // A gap: REST left at 7.5, 0 at 47.5, so it ran dry anywhere in (7.5, 47.5].
    const gap = judge([at(7.5, 3000), at(47.5, 0)]);
    expect(gap.verdict).toBe("unread");
    expect(formatVerdict(gap)).not.toMatch(/falsifier: held/);
  });

  it("a held window never clears an unread one the watch passed through (#9066)", () => {
    const next = RESET + 3600;
    // #8289's window ran dry near minute 32; a 115-minute watch started at 47.5 first reads 0,
    // then rolls into the next window and reads it to minute 54 with REST left.
    const lateStart = [47.5, 50, 55, 59.5].map((m) => at(m, 0));
    const nextHeld = [0, 20, 45, 54].map((m) => at(m, 3000, "user", next));
    const r = judge([...lateStart, ...nextHeld]);
    expect(r.windows.map((w) => w.verdict)).toEqual(["unread", "held"]);
    expect(r.verdict).toBe("unread");
    const head = formatVerdict(r).split("\n")[0];
    expect(head).not.toMatch(/falsifier: held/);
    expect(head).toMatch(/not read yet.*window opened .* first read 0 at minute 47\.5/);
    // A gap the watch passed through blocks it too: the first window was seen only to minute 30.
    const gap = judge([at(3, 4000), at(30, 1200), ...nextHeld]);
    expect(gap.verdict).toBe("unread");
    expect(formatVerdict(gap).split("\n")[0]).toMatch(/seen only to minute 30/);
    // A trailing window the watch simply ended in, REST still left, does not.
    expect(judge([at(2, 3000), at(50, 900), at(10, 2000, "user", next)]).verdict).toBe("held");
  });

  it("a quiet sample, in a window GitHub never opened, never blocks held (#9142)", () => {
    // With no window open, rate_limit answers `used: 0` and a sliding reset of now + 1h, so the
    // sample keys a one-sample window of its own that reads well short of minute 45. Taken five
    // minutes after the first window reset, it sorts before the second window, which opens at 15.
    const second = RESET + 3600 + 900;
    const quietAt = new Date((RESET + 300) * 1000);
    const quiet = toSample(
      {
        resources: {
          core: { limit: 5000, used: 0, remaining: 5000, reset: quietAt.getTime() / 1000 + 3600 },
        },
      },
      "user",
      quietAt,
    );
    const twoHeld = [
      at(2, 3000),
      at(50, 900),
      at(5, 4000, "user", second),
      at(55, 200, "user", second),
    ];
    const r = judge([...twoHeld, quiet]);
    expect(r.windows.map((w) => w.verdict)).toEqual(["held", "quiet", "held"]);
    expect(r.windows[1]).toMatchObject({ peakUsed: 0, samples: 1 });
    expect(r.blockedBy).toBeNull();
    expect(r.verdict).toBe("held");
    const head = formatVerdict(r).split("\n")[0];
    expect(head).toMatch(/falsifier: held — 2 window\(s\)/);
    expect(head).not.toContain(r.windows[1]?.opened);
    // A quiet tail rules on nothing either.
    expect(judge([...twoHeld.slice(0, 2), quiet]).verdict).toBe("held");
    // #9107 still holds: a real unread window before the last one blocks, quiet tail or not.
    const gap = judge([
      at(3, 4000),
      at(30, 1200),
      at(5, 4000, "user", second),
      at(55, 200, "user", second),
      quiet,
    ]);
    expect(gap.verdict).toBe("unread");
    expect(formatVerdict(gap).split("\n")[0]).toMatch(/seen only to minute 30/);
    // A log holding nothing but quiet samples is not read yet, and names no window.
    const idle = judge([quiet]);
    expect(idle).toMatchObject({ verdict: "unread", blockedBy: null });
    expect(formatVerdict(idle).split("\n")[0]).toMatch(/no user-bucket window was seen/);
  });

  it("one wrong window outweighs held ones; windows are keyed by their reset", () => {
    const later = RESET + 3600;
    const r = judge([at(50, 100), at(10, 0, "user", later)]);
    expect(r.windows.map((w) => w.verdict)).toEqual(["held", "wrong"]);
    expect(r.verdict).toBe("wrong");
  });

  it("leaves the App's bucket out unless asked, and counts what it left out", () => {
    const appDry = [at(5, 0, "app"), at(6, 0, "app")];
    const r = judge(appDry);
    expect(r).toMatchObject({ verdict: "unread", otherBuckets: 2, windows: [] });
    expect(formatVerdict(r)).toMatch(/2 sample\(s\) from another bucket left out/);
    expect(judge(appDry, { bucket: "app" }).verdict).toBe("wrong");
  });

  it("tells an App token from a person's by GET /user's answer", () => {
    expect(bucketOf({ status: 0, stdout: '{"login":"someone"}' })).toBe("user");
    expect(
      bucketOf({ status: 1, stderr: "gh: Resource not accessible by integration (HTTP 403)" }),
    ).toBe("app");
    expect(bucketOf({ status: 1, stderr: "gh: Bad credentials (HTTP 401)" })).toBe("unknown");
  });

  it("skips a half-written log line rather than failing the verdict", () => {
    const text = `${JSON.stringify(at(50, 10))}\n{"at":"2026-11-2\n`;
    expect(readLog(text)).toHaveLength(1);
  });
});

describe("rest watch: the command", () => {
  it("samples rate_limit into the log, then reads a verdict from it with its exit code", () => {
    const dir = mkdtempSync(join(tmpdir(), "rest-watch-spec-"));
    const gh = join(dir, "gh");
    const calls = join(dir, "calls");
    // A window long gone, so the sample (taken now) lands past minute 45 whatever the clock says.
    const OLD = 1_700_000_000;
    const body = JSON.stringify({
      resources: {
        core: { limit: 5000, used: 4100, remaining: 900, reset: OLD },
        graphql: { limit: 5000, used: 9, remaining: 4991, reset: OLD },
      },
    });
    writeFileSync(
      gh,
      `#!/usr/bin/env bash
echo "$*" >> ${JSON.stringify(calls)}
if [ "$2" = "user" ]; then echo '{"login":"someone"}'; exit 0; fi
echo '${body}'
`,
      { mode: 0o755 },
    );
    const log = join(dir, "watch.jsonl");
    const env = { ...process.env, GH_BIN: gh };

    const sample = spawnSync(process.execPath, [WATCH, "sample", "--log", log], {
      encoding: "utf8",
      env,
    });
    expect(sample.status).toBe(0);
    expect(sample.stdout).toMatch(/user {2}REST 900\/5000 left/);
    // One identity read and one free rate_limit read: nothing else is called.
    expect(readFileSync(calls, "utf8").trim().split("\n")).toEqual(["api user", "api rate_limit"]);
    const [logged] = readLog(readFileSync(log, "utf8"));
    expect(logged).toMatchObject({ bucket: "user", core: { remaining: 900, reset: OLD } });

    const verdict = spawnSync(process.execPath, [WATCH, "verdict", "--log", log], {
      encoding: "utf8",
      env,
    });
    expect(verdict.status).toBe(0);
    expect(verdict.stdout).toMatch(/^#8289 falsifier: held/);

    const missing = spawnSync(
      process.execPath,
      [WATCH, "verdict", "--log", join(dir, "none.jsonl")],
      { encoding: "utf8", env },
    );
    expect(missing.status).toBe(3);
  });
});
