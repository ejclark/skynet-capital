import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { withReading } from "../../../scripts/moneypenny/pace-reading.mjs";
import {
  ACTOR_RULES,
  loadWorkModeConfig,
  mayActorSet,
  nextWeeklyReset,
  noticeLine,
  readWorkMode,
  resolveWorkMode,
  setNote,
  type WorkModeConfig,
} from "../../../scripts/moneypenny/work-mode.mjs";

// THE WORK SPIGOT'S READER (#3960 slice 1). One `work-mode:<position>` label on #4153 sets how fast
// every autonomous lane pulls work. These specs pin the reading rules the lanes will rely on in
// slices 2–3, with `gh` faked throughout — nothing here touches the network:
//   - exactly one label is a position; zero, two, or an unknown one fail closed to conserve + warn;
//   - a non-normal position expires at the end of its `until <date>` day (UTC) and reads normal;
//   - halt with no expiry stays halted (a brake never silently releases), while a conserve or
//     surge with no expiry reads normal + warn (a forgotten throttle must not starve the repo);
//   - an unreadable issue is conserve + warn, never a throw; a broken config file always throws;
//   - who may turn the dial is Eric's 2026-09-30 table ("option C, tightened").

const CONFIG: WorkModeConfig = {
  trackingIssue: 4153,
  labelPrefix: "work-mode:",
  weeklyResetAnchor: "2026-11-03T05:00:00Z",
  positions: {
    halt: {
      inFlightCap: 0,
      researchPerTick: 0,
      governorDispatches: 0,
      grindWidth: 0,
      continuationsPerDay: 0,
      startedPlanCap: 0,
    },
    conserve: {
      inFlightCap: 1,
      researchPerTick: 2,
      governorDispatches: 1,
      grindWidth: 5,
      continuationsPerDay: 1,
      startedPlanCap: 2,
    },
    normal: {
      inFlightCap: 3,
      researchPerTick: 6,
      governorDispatches: 4,
      grindWidth: 200,
      continuationsPerDay: 3,
      startedPlanCap: 4,
    },
    surge: {
      inFlightCap: 6,
      researchPerTick: 12,
      governorDispatches: 8,
      grindWidth: 200,
      continuationsPerDay: 6,
      startedPlanCap: 8,
    },
  },
};

const at = (iso: string) => Date.parse(iso);
const NOW = at("2026-09-30T12:00:00Z");
const label = (position: string) => ({ name: `work-mode:${position}` });
const until = (date: string, createdAt = "2026-09-29T07:00:00Z") => ({
  body: `Setting the spigot. until ${date}`,
  createdAt,
  author_association: "OWNER",
});
const setBefore = (labels: Array<{ name: string }>) =>
  labels.map((l) => ({ label: l.name, createdAt: "2026-09-29T06:00:00Z" }));
const resolve = (labels: Array<{ name: string }>, comments: Array<{ body: string }> = []) =>
  resolveWorkMode({ labels, comments, events: setBefore(labels), now: NOW, config: CONFIG });

describe("reading the dial — one label is one position", () => {
  it("never marks a dial it actually read as unreadable, however it warns", () => {
    expect(resolve([label("normal")]).unreadable).toBeUndefined();
    expect(resolve([label("conserve")]).unreadable).toBeUndefined();
    expect(resolve([]).unreadable).toBeUndefined();
    expect(resolve([label("turbo")]).unreadable).toBeUndefined();
  });

  it("reads normal with today's caps and ignores any comments", () => {
    const mode = resolve([label("normal")], [until("2026-09-01")]);
    expect(mode).toEqual({
      position: "normal",
      until: null,
      caps: {
        inFlightCap: 3,
        researchPerTick: 6,
        governorDispatches: 4,
        grindWidth: 200,
        continuationsPerDay: 3,
        startedPlanCap: 4,
      },
      reason: "set to normal",
    });
  });

  it.each([
    [
      "halt",
      {
        inFlightCap: 0,
        researchPerTick: 0,
        governorDispatches: 0,
        grindWidth: 0,
        continuationsPerDay: 0,
        startedPlanCap: 0,
      },
    ],
    [
      "conserve",
      {
        inFlightCap: 1,
        researchPerTick: 2,
        governorDispatches: 1,
        grindWidth: 5,
        continuationsPerDay: 1,
        startedPlanCap: 2,
      },
    ],
    [
      "surge",
      {
        inFlightCap: 6,
        researchPerTick: 12,
        governorDispatches: 8,
        grindWidth: 200,
        continuationsPerDay: 6,
        startedPlanCap: 8,
      },
    ],
  ])("reads %s with its caps while its expiry is ahead", (position, caps) => {
    const mode = resolve([label(position)], [until("2026-10-05")]);
    expect(mode.position).toBe(position);
    expect(mode.until).toBe("2026-10-05");
    expect(mode.caps).toEqual(caps);
    expect(mode.warning).toBeUndefined();
  });

  it("ignores labels outside the dial's prefix", () => {
    const mode = resolve(
      [{ name: "plan" }, label("surge"), { name: "ready" }],
      [until("2026-10-01")],
    );
    expect(mode.position).toBe("surge");
  });

  it("accepts plain-string labels as well as { name } objects", () => {
    const mode = resolveWorkMode({ labels: ["work-mode:normal"], now: NOW, config: CONFIG });
    expect(mode.position).toBe("normal");
  });
});

describe("reading the dial — anything but exactly one known label fails closed to conserve", () => {
  it.each([
    ["no label", []],
    ["two labels", [label("normal"), label("surge")]],
    ["an unknown position", [label("turbo")]],
  ])("%s → conserve with a warning", (_what, labels) => {
    const mode = resolve(labels, [until("2026-10-06")]);
    expect(mode.position).toBe("conserve");
    expect(mode.caps).toEqual({
      inFlightCap: 1,
      researchPerTick: 2,
      governorDispatches: 1,
      grindWidth: 5,
      continuationsPerDay: 1,
      startedPlanCap: 2,
    });
    expect(mode.until).toBeNull();
    expect(mode.warning).toMatch(/conserve/);
  });
});

describe("expiry — non-normal positions end on their until date", () => {
  it("reads normal once the date has passed", () => {
    const mode = resolve([label("conserve")], [until("2026-09-29")]);
    expect(mode.position).toBe("normal");
    expect(mode.reason).toMatch(/expired at the end of 2026-09-29/);
    expect(mode.caps).toEqual({
      inFlightCap: 3,
      researchPerTick: 6,
      governorDispatches: 4,
      grindWidth: 200,
      continuationsPerDay: 3,
      startedPlanCap: 4,
    });
  });

  it("holds through the whole of the until day, in UTC", () => {
    const comments = [until("2026-09-30")];
    const events = setBefore([label("surge")]);
    const late = resolveWorkMode({
      labels: [label("surge")],
      comments,
      events,
      now: at("2026-09-30T23:59:59Z"),
      config: CONFIG,
    });
    expect(late.position).toBe("surge");
    const next = resolveWorkMode({
      labels: [label("surge")],
      comments,
      events,
      now: at("2026-10-01T00:00:00Z"),
      config: CONFIG,
    });
    expect(next.position).toBe("normal");
  });

  it("an expired halt releases too — an explicit expiry is honored", () => {
    expect(resolve([label("halt")], [until("2026-09-01")]).position).toBe("normal");
  });

  it("uses the NEWEST until comment, by createdAt, not by array order", () => {
    const comments = [
      until("2026-10-06", "2026-09-29T10:00:00Z"),
      until("2026-09-20", "2026-09-15T10:00:00Z"),
    ];
    expect(resolve([label("conserve")], comments).until).toBe("2026-10-06");
  });

  it("matches case-insensitively and inside backticks, skipping comments with no date", () => {
    const comments = [
      {
        body: "UNTIL `2026-10-02` — the Tuesday reset",
        createdAt: "2026-09-29T07:00:00Z",
        author_association: "MEMBER",
      },
      { body: "looks good to me", createdAt: "2026-09-29T08:00:00Z" },
    ];
    expect(resolve([label("conserve")], comments).until).toBe("2026-10-02");
  });

  it("does not accept an impossible date as an expiry", () => {
    const mode = resolve([label("surge")], [until("2026-02-31")]);
    expect(mode.position).toBe("normal");
    expect(mode.warning).toMatch(/no "until/);
  });
});

describe("no expiry at all — the brake holds, the throttle and the surge do not", () => {
  it("halt with no until comment stays halted", () => {
    const mode = resolve([label("halt")], [{ body: "stop everything" }]);
    expect(mode.position).toBe("halt");
    expect(mode.until).toBeNull();
    expect(mode.caps).toEqual({
      inFlightCap: 0,
      researchPerTick: 0,
      governorDispatches: 0,
      grindWidth: 0,
      continuationsPerDay: 0,
      startedPlanCap: 0,
    });
    expect(mode.warning).toBeUndefined();
  });

  it.each(["conserve", "surge"])("%s with no until comment reads normal with a warning", (p) => {
    const mode = resolve([label(p)]);
    expect(mode.position).toBe("normal");
    expect(mode.warning).toMatch(new RegExp(`${p} has no "until`));
  });
});

// #4153's real end dates and label events, up to 2026-10-27. Before this rule, any old date on the
// issue won: a bare halt tap read "halt expired at the end of 2026-10-27", position normal, with no
// warning, and any stranger could release a brake with one comment.
describe("an end date counts only if it was written for this setting of the dial", () => {
  const owner = { author_association: "OWNER", user: { type: "User" } };
  const REAL_COMMENTS = [
    {
      ...owner,
      body: 'Conserve until 2026-10-21 — Eric, 2026-10-14: "Now I have to conserve tokens"',
      createdAt: "2026-10-15T04:37:18Z",
    },
    {
      ...owner,
      body: "work-mode: **surge** until `2026-10-26`",
      createdAt: "2026-10-26T09:42:08Z",
    },
    {
      ...owner,
      body: "work-mode: **surge** until `2026-10-27`",
      createdAt: "2026-10-26T23:12:35Z",
    },
  ];
  const REAL_EVENTS = [
    { label: "work-mode:normal", createdAt: "2026-09-30T04:19:34Z" },
    { label: "work-mode:conserve", createdAt: "2026-10-15T04:37:17Z" },
    { label: "work-mode:normal", createdAt: "2026-10-18T06:14:42Z" },
    { label: "work-mode:surge", createdAt: "2026-10-26T09:42:09Z" },
    { label: "work-mode:normal", createdAt: "2026-10-27T05:52:17Z" },
  ];
  const TAP = "2026-11-01T10:00:00Z";
  const AFTER_TAP = at("2026-11-01T10:05:00Z");
  const tapped = (
    position: string,
    comments: Record<string, unknown>[] = REAL_COMMENTS,
    now = AFTER_TAP,
  ) =>
    resolveWorkMode({
      labels: [label(position)],
      comments,
      events: [...REAL_EVENTS, { label: `work-mode:${position}`, createdAt: TAP }],
      now,
      config: CONFIG,
    });

  it("holds a bare halt tap on the real issue, whatever old dates it carries", () => {
    const mode = tapped("halt");
    expect(mode.position).toBe("halt");
    expect(mode.until).toBeNull();
    expect(mode.caps.inFlightCap).toBe(0);
  });

  it.each(["conserve", "surge"])(
    "reads a bare %s tap as having no end date, not as expired",
    (position) => {
      const mode = tapped(position);
      expect(mode.position).toBe("normal");
      expect(mode.warning).toMatch(new RegExp(`${position} has no "until`));
    },
  );

  it("counts a date posted a second before the label, the real 2026-10-26 order", () => {
    const mode = resolveWorkMode({
      labels: [label("surge")],
      comments: REAL_COMMENTS,
      events: REAL_EVENTS.slice(0, 4),
      now: at("2026-10-26T12:00:00Z"),
      config: CONFIG,
    });
    expect(mode.position).toBe("surge");
    expect(mode.until).toBe("2026-10-27T05:00:00Z");
  });

  it("lets a later comment extend a standing setting, as the real 23:12Z one did", () => {
    const mode = resolveWorkMode({
      labels: [label("surge")],
      comments: REAL_COMMENTS,
      events: REAL_EVENTS.slice(0, 4),
      now: at("2026-10-27T00:30:00Z"),
      config: CONFIG,
    });
    expect(mode.until).toBe("2026-10-27T05:00:00Z");
  });

  it("ends the real 2026-10-26 surge at the reset, not 19 hours into the new week", () => {
    const read = (now: string) =>
      resolveWorkMode({
        labels: [label("surge")],
        comments: REAL_COMMENTS,
        events: REAL_EVENTS.slice(0, 4),
        now: at(now),
        config: CONFIG,
      });
    expect(read("2026-10-27T04:59:59Z").position).toBe("surge");
    expect(read("2026-10-27T05:00:00Z").position).toBe("normal");
    expect(read("2026-10-27T05:00:00Z").reason).toBe("surge expired at 2026-10-27T05:00:00Z");
  });

  it("counts the limit from the comment, since an ended surge keeps its label and a re-add fires nothing", () => {
    const read = (body: string, createdAt: string, now: string) =>
      resolveWorkMode({
        labels: [label("surge")],
        comments: [{ ...owner, body, createdAt }],
        events: REAL_EVENTS.slice(0, 4),
        now: at(now),
        config: CONFIG,
      });
    // The label went on 10-26. A week later /surge writes a new end date over the same label.
    const nextWeek = read(
      "surge until 2026-11-03T05:00:00Z",
      "2026-11-02T10:00:00Z",
      "2026-11-02T11:00:00Z",
    );
    expect(nextWeek.position).toBe("surge");
    expect(nextWeek.until).toBe("2026-11-03T05:00:00Z");
    // The same comment with a date past that reset is still held to it.
    const held = read("until 2026-11-20", "2026-11-02T10:00:00Z", "2026-11-03T05:00:00Z");
    expect(held.position).toBe("normal");
  });

  it("holds only a surge to the reset: a conserve keeps its written date", () => {
    const stated = { ...owner, body: "until 2026-11-20", createdAt: TAP };
    expect(tapped("conserve", [stated]).until).toBe("2026-11-20");
  });

  it("lets a surge's own end time win when it is sooner than the reset", () => {
    const stated = { ...owner, body: "surge until 2026-11-02T20:00:00Z", createdAt: TAP };
    expect(tapped("surge", [stated]).until).toBe("2026-11-02T20:00:00Z");
  });

  it("does not count a date written well before the label, even for the same position", () => {
    const stale = { ...owner, body: "halt until 2026-10-20", createdAt: "2026-10-15T00:00:00Z" };
    expect(tapped("halt", [stale]).position).toBe("halt");
  });

  it("does not let a stranger release a brake or stretch a surge", () => {
    const stranger = {
      body: "until 2026-10-02",
      createdAt: "2026-11-01T10:01:00Z",
      author_association: "NONE",
      user: { type: "User" },
    };
    expect(tapped("halt", [stranger]).position).toBe("halt");
    const forever = { ...stranger, body: "until 2099-01-01" };
    const surge = { ...owner, body: "until 2026-11-01", createdAt: TAP };
    expect(tapped("surge", [surge, forever]).until).toBe("2026-11-01");
  });

  it("counts a date a bot posted, since lanes write end dates there", () => {
    const lane = {
      body: "until 2026-11-03",
      createdAt: TAP,
      author_association: "NONE",
      user: { type: "Bot" },
    };
    expect(tapped("surge", [lane]).position).toBe("surge");
    expect(tapped("conserve", [lane]).until).toBe("2026-11-03");
  });

  it("ignores a date that names another position, even written moments before the tap", () => {
    const justBefore = {
      ...owner,
      body: "work-mode: **surge** until `2026-12-01`",
      createdAt: "2026-11-01T09:59:30Z",
    };
    expect(tapped("halt", [justBefore]).position).toBe("halt");
    expect(tapped("halt", [justBefore]).until).toBeNull();
  });

  it("ties the name to the date it sits beside, not to an earlier mention", () => {
    const both = {
      ...owner,
      body: "It was surge until the reset. Now halt until 2026-11-05.",
      createdAt: TAP,
    };
    expect(tapped("halt", [both]).until).toBe("2026-11-05");
  });

  it("counts nothing it cannot date: no label event, or a comment with no time", () => {
    const fresh = { ...owner, body: "until 2026-11-05", createdAt: TAP };
    const noEvents = { labels: [label("halt")], comments: [fresh], now: AFTER_TAP, config: CONFIG };
    expect(resolveWorkMode(noEvents).until).toBeNull();
    expect(resolveWorkMode({ ...noEvents, events: [] }).until).toBeNull();
    expect(tapped("halt", [{ ...owner, body: "until 2026-11-05" }]).until).toBeNull();
  });
});

// GitHub stopped listing #4153's events after 2026-12-07, so a halt set 12-20 to end 12-22 05:00Z had
// no `labeled` event and held until 12-27 (#9770). The tap's set note dates the setting instead.
describe("a setting dated by the tap's note when GitHub lists no label event (#9770)", () => {
  const owner = { author_association: "OWNER", user: { type: "User" } };
  const bot = { author_association: "NONE", user: { type: "Bot" } };
  const note = (position: string, createdAt: string, who = bot) => ({
    ...who,
    body: `**\`work-mode:${position}\` went on the dial**\n\n${setNote(`work-mode:${position}`)}`,
    createdAt,
  });
  const END = { ...owner, body: "halt until 2026-12-22T05:00Z", createdAt: "2026-12-20T03:01:00Z" };
  // What #4153 still lists: nothing newer than 12-07, and an October halt.
  const STALE_EVENTS = [
    { label: "work-mode:halt", createdAt: "2026-10-05T00:00:00Z" },
    { label: "work-mode:normal", createdAt: "2026-12-07T03:00:00Z" },
  ];
  const read = (
    position: string,
    comments: Record<string, unknown>[],
    now: string,
    events: Array<{ label: string; createdAt: string }> = STALE_EVENTS,
  ) =>
    resolveWorkMode({ labels: [label(position)], comments, events, now: at(now), config: CONFIG });

  it("ends the real 12-20 halt at its end time once the tap's note dates it", () => {
    const comments = [note("halt", "2026-12-20T03:00:30Z"), END];
    expect(read("halt", comments, "2026-12-22T04:59:59Z").position).toBe("halt");
    expect(read("halt", comments, "2026-12-22T04:59:59Z").until).toBe("2026-12-22T05:00Z");
    const after = read("halt", comments, "2026-12-22T05:00:00Z");
    expect(after.position).toBe("normal");
    expect(after.endedLabel).toBe("work-mode:halt");
  });

  it("holds a halt whose end date has no event and no note to date it, and says so", () => {
    const mode = read("halt", [END], "2026-12-27T00:00:00Z", []);
    expect(mode.position).toBe("halt");
    expect(mode.warning).toMatch(/nothing dates work-mode:halt/);
  });

  it.each(["conserve", "surge"])(
    "reads an undated %s with an end date as having none, as before",
    (position) => {
      const end = { ...owner, body: `${position} until 2026-12-30`, createdAt: END.createdAt };
      const mode = read(position, [end], "2026-12-21T00:00:00Z", []);
      expect(mode.position).toBe("normal");
      expect(mode.warning).toMatch(new RegExp(`${position} has no "until`));
    },
  );

  it("counts a date a session wrote a few minutes before the tap's note", () => {
    const early = { ...END, createdAt: "2026-12-20T02:55:00Z" };
    expect(
      read("halt", [early, note("halt", "2026-12-20T03:00:30Z")], "2026-12-23T00:00:00Z").position,
    ).toBe("normal");
  });

  it("does not count a date written before the setting the note dates", () => {
    const old = { ...owner, body: "halt until 2026-12-10", createdAt: "2026-12-08T00:00:00Z" };
    const comments = [
      old,
      note("normal", "2026-12-09T00:00:00Z"),
      note("halt", "2026-12-20T03:00:30Z"),
    ];
    expect(read("halt", comments, "2026-12-21T00:00:00Z").position).toBe("halt");
  });

  it("never dates a setting from before the note of the setting before it, inside the lag", () => {
    const quick = {
      ...owner,
      body: "halt until 2026-12-20T03:30Z",
      createdAt: "2026-12-20T03:00:00Z",
    };
    const comments = [
      quick,
      note("normal", "2026-12-20T03:01:00Z"),
      note("halt", "2026-12-20T03:02:00Z"),
    ];
    expect(read("halt", comments, "2026-12-21T00:00:00Z").position).toBe("halt");
  });

  it("does not date a halt from an older halt note when a newer note names another label", () => {
    const comments = [
      note("halt", "2026-12-01T00:00:00Z"),
      { ...owner, body: "halt until 2026-12-03", createdAt: "2026-12-01T00:01:00Z" },
      note("normal", "2026-12-04T00:00:00Z"),
    ];
    expect(read("halt", comments, "2026-12-21T00:00:00Z").position).toBe("halt");
  });

  it("does not take an October event as this setting's when a newer note names another label", () => {
    const comments = [
      note("normal", "2026-11-01T00:00:00Z"),
      { ...owner, body: "halt until 2026-11-05", createdAt: "2026-11-04T00:00:00Z" },
    ];
    expect(read("halt", comments, "2026-12-21T00:00:00Z").position).toBe("halt");
  });

  it("does not take a stranger's note as a tap", () => {
    const stranger = { author_association: "NONE", user: { type: "User" } };
    const mode = read(
      "halt",
      [note("halt", "2026-12-20T03:00:30Z", stranger), END],
      "2026-12-23T00:00:00Z",
      [],
    );
    expect(mode.position).toBe("halt");
  });

  it("keeps the event's one-minute grace when the event is listed, however late the note lands", () => {
    const events = [{ label: "work-mode:halt", createdAt: "2026-12-20T03:00:00Z" }];
    const early = { ...END, createdAt: "2026-12-20T02:55:00Z" };
    const comments = [early, note("halt", "2026-12-20T03:00:30Z")];
    expect(read("halt", comments, "2026-12-23T00:00:00Z", events).position).toBe("halt");
  });
});

/** A fake `exec` that returns canned output or throws, recording the args it saw. An array is one
 *  answer per call, in order (the issue read, then the comments read, then the label events). */
function fakeExec(result: string | Error | string[]) {
  const calls: string[][] = [];
  const exec = (_cmd: string, args: readonly string[]) => {
    calls.push([...args]);
    if (result instanceof Error) throw result;
    return Array.isArray(result) ? (result[calls.length - 1] ?? "") : result;
  };
  return { exec, calls };
}

describe("readWorkMode — REST reads, never a throw on a bad read", () => {
  it("reads the tracking issue's labels, comments and label events, over REST (no GraphQL)", () => {
    const { exec, calls } = fakeExec([
      JSON.stringify({ labels: [label("conserve")] }),
      `${JSON.stringify({ body: "older note" })}\n${JSON.stringify(until("2026-10-06"))}\n`,
      `${JSON.stringify({ event: "labeled", label: "work-mode:conserve", createdAt: "2026-09-28T00:00:00Z" })}\n`,
    ]);
    const mode = readWorkMode(exec, CONFIG, NOW);
    expect(calls.map((a) => a.slice(0, 3))).toEqual([
      ["api", "repos/{owner}/{repo}/issues/4153", "--jq"],
      ["api", "repos/{owner}/{repo}/issues/4153/comments?per_page=100&page=1", "--jq"],
      ["api", "repos/{owner}/{repo}/issues/4153/events?per_page=100&page=1", "--jq"],
    ]);
    expect(calls.flat()).not.toContain("view");
    expect(calls.flat()).not.toContain("--paginate");
    expect(mode.position).toBe("conserve");
    expect(mode.until).toBe("2026-10-06");
  });

  it("pages by number past 100 label events, never following the Link header the cloud proxy refuses", () => {
    const other = `${JSON.stringify({ event: "commented", createdAt: "2026-09-01T00:00:00Z" })}\n`;
    const { exec, calls } = fakeExec([
      JSON.stringify({ labels: [label("conserve")] }),
      `${JSON.stringify(until("2026-10-06"))}\n`,
      other.repeat(100),
      `${JSON.stringify({ event: "labeled", label: "work-mode:conserve", createdAt: "2026-09-28T00:00:00Z" })}\n`,
    ]);
    const mode = readWorkMode(exec, CONFIG, NOW);
    expect(calls[3]?.[1]).toBe("repos/{owner}/{repo}/issues/4153/events?per_page=100&page=2");
    expect(calls).toHaveLength(4);
    expect(mode.unreadable).toBeUndefined();
    expect(mode.until).toBe("2026-10-06");
  });

  it("carries the published reading off the issue's body, at no extra call", () => {
    const body = withReading("The dial.", {
      used: 34,
      at: NOW,
      resetsAt: at("2026-11-03T05:00:00Z"),
      source: "get_usage",
    });
    const { exec, calls } = fakeExec([JSON.stringify({ body, labels: [label("normal")] })]);
    expect(readWorkMode(exec, CONFIG, NOW).reading?.used).toBe(34);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.at(-1)).toContain("body");
  });

  it("reads a body with no reading as no reading", () => {
    const { exec } = fakeExec([JSON.stringify({ body: "prose", labels: [label("normal")] })]);
    expect(readWorkMode(exec, CONFIG, NOW).reading).toBeNull();
  });

  it("reads who wrote each comment, because the end date rule needs it", () => {
    const { exec, calls } = fakeExec([JSON.stringify({ labels: [label("halt")] }), "", ""]);
    readWorkMode(exec, CONFIG, NOW);
    expect(calls[1]?.at(-1)).toContain("author_association");
    expect(calls[1]?.at(-1)).toContain(".user.type");
  });

  it("costs one call at normal, where the dial looks at neither list", () => {
    const { exec, calls } = fakeExec([JSON.stringify({ labels: [label("normal")] })]);
    expect(readWorkMode(exec, CONFIG, NOW).position).toBe("normal");
    expect(calls).toHaveLength(1);
  });

  it("falls back to conserve when the label events cannot be read", () => {
    let call = 0;
    const exec = () => {
      call += 1;
      if (call === 1) return JSON.stringify({ labels: [label("halt")] });
      if (call === 2) return "";
      throw new Error("HTTP 502");
    };
    const mode = readWorkMode(exec, CONFIG, NOW);
    expect(mode.position).toBe("conserve");
    expect(mode.unreadable).toBe(true);
  });

  it("hands back the issue's title, so the title sync needs no second read", () => {
    const { exec, calls } = fakeExec([
      JSON.stringify({ title: "Work mode: NORMAL", labels: [label("normal")] }),
    ]);
    expect(readWorkMode(exec, CONFIG, NOW).title).toBe("Work mode: NORMAL");
    expect(calls[0]?.at(-1)).toContain("title");
  });

  it.each([
    ["gh fails", new Error("HTTP 502")],
    ["gh returns junk", "<html>not json</html>"],
    ["gh returns null", "null"],
  ])("%s → conserve with a warning", (_what, result) => {
    const { exec } = fakeExec(result);
    const mode = readWorkMode(exec, CONFIG, NOW);
    expect(mode.position).toBe("conserve");
    // The one state where the position is a fallback, not a reading — marked explicitly so the
    // title sync can tell it from the warnings `resolveWorkMode` raises on a dial it read fine.
    expect(mode.unreadable).toBe(true);
    expect(mode.caps).toEqual({
      inFlightCap: 1,
      researchPerTick: 2,
      governorDispatches: 1,
      grindWidth: 5,
      continuationsPerDay: 1,
      startedPlanCap: 2,
    });
    expect(mode.warning).toMatch(/could not read issue #4153/);
  });
});

describe("until takes a time as well as a date", () => {
  const owner = { author_association: "OWNER", createdAt: "2026-10-30T00:00:00Z" };
  const events = [{ label: "work-mode:conserve", createdAt: "2026-10-30T00:00:00Z" }];
  const read = (body: string, now: string) =>
    resolveWorkMode({
      labels: [label("conserve")],
      comments: [{ ...owner, body }],
      events,
      now: at(now),
      config: CONFIG,
    });

  it("ends at that instant, not at the end of the day", () => {
    const body = "conserve until 2026-11-03T05:00:00Z";
    expect(read(body, "2026-11-03T04:59:59Z").position).toBe("conserve");
    expect(read(body, "2026-11-03T04:59:59Z").until).toBe("2026-11-03T05:00:00Z");
    const after = read(body, "2026-11-03T05:00:00Z");
    expect(after.position).toBe("normal");
    expect(after.reason).toBe("conserve expired at 2026-11-03T05:00:00Z");
  });

  it.each([
    "until 2026-11-03T05:00Z",
    "until `2026-11-03T05:00:00.000Z`",
    "UNTIL 2026-11-03t05:00z",
  ])("reads %s", (body) => {
    expect(read(body, "2026-11-03T04:59:00Z").position).toBe("conserve");
    expect(read(body, "2026-11-03T05:01:00Z").position).toBe("normal");
  });

  it.each(["until 2026-11-03T05:00-06:00", "until 2026-11-03T05:00", "until 2026-11-03T25:00Z"])(
    "treats %s as no end date, rather than guessing its zone",
    (body) => {
      const mode = read(body, "2026-11-03T04:59:00Z");
      expect(mode.position).toBe("normal");
      expect(mode.warning).toMatch(/no "until/);
    },
  );

  it("still reads a bare date through the end of its day", () => {
    expect(read("until 2026-11-03", "2026-11-03T23:59:59Z").position).toBe("conserve");
    expect(read("until 2026-11-03", "2026-11-04T00:00:00Z").position).toBe("normal");
  });
});

describe("the next weekly reset", () => {
  const ANCHOR = "2026-11-03T05:00:00Z";

  it.each([
    ["the moment before the anchor", "2026-11-03T04:59:59Z", "2026-11-03T05:00:00Z"],
    ["the anchor itself, which has passed", "2026-11-03T05:00:00Z", "2026-11-10T05:00:00Z"],
    ["a week on", "2026-11-05T00:00:00Z", "2026-11-10T05:00:00Z"],
    ["weeks before", "2026-10-26T09:42:09Z", "2026-10-27T05:00:00Z"],
    ["exactly on an earlier reset", "2026-10-27T05:00:00Z", "2026-11-03T05:00:00Z"],
  ])("from %s", (_case, atTime, expected) => {
    expect(new Date(nextWeeklyReset(ANCHOR, at(atTime))).toISOString()).toBe(
      new Date(at(expected)).toISOString(),
    );
  });
});

describe("work-mode config — fail closed", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "work-mode-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const write = (cfg: unknown) => {
    const file = join(dir, "work-mode.json");
    writeFileSync(file, typeof cfg === "string" ? cfg : JSON.stringify(cfg));
    return file;
  };
  const withPos = (pos: string, caps: unknown) => ({
    ...CONFIG,
    positions: { ...CONFIG.positions, [pos]: caps },
  });

  it("refuses when the file is missing", () => {
    expect(() => loadWorkModeConfig(join(dir, "nope.json"))).toThrow(/config missing/);
  });

  it.each([
    ["invalid JSON", "{ nope"],
    ["no trackingIssue", { ...CONFIG, trackingIssue: undefined }],
    ["a zero trackingIssue", { ...CONFIG, trackingIssue: 0 }],
    ["an empty labelPrefix", { ...CONFIG, labelPrefix: "" }],
    ["no weekly reset", { ...CONFIG, weeklyResetAnchor: undefined }],
    ["a weekly reset that is not a time", { ...CONFIG, weeklyResetAnchor: "tuesday" }],
    ["no positions", { ...CONFIG, positions: undefined }],
    ["a missing position", { ...CONFIG, positions: { ...CONFIG.positions, surge: undefined } }],
    [
      "a negative cap",
      withPos("conserve", {
        inFlightCap: -1,
        researchPerTick: 2,
        governorDispatches: 1,
        grindWidth: 5,
      }),
    ],
    [
      "a fractional cap",
      withPos("normal", {
        inFlightCap: 2.5,
        researchPerTick: 6,
        governorDispatches: 4,
        grindWidth: 200,
      }),
    ],
    [
      "a halt that dispatches",
      withPos("halt", { inFlightCap: 0, researchPerTick: 1, governorDispatches: 0, grindWidth: 0 }),
    ],
    [
      "a conserve looser than normal",
      withPos("conserve", {
        inFlightCap: 4,
        researchPerTick: 2,
        governorDispatches: 1,
        grindWidth: 5,
      }),
    ],
    [
      "a surge tighter than normal",
      withPos("surge", {
        inFlightCap: 6,
        researchPerTick: 5,
        governorDispatches: 8,
        grindWidth: 200,
      }),
    ],
    // A lane whose key is absent from a position would otherwise read `undefined` and dispatch on
    // `?? 0`-style defaults scattered across callers. Every position carries every lane's number.
    [
      "a position missing a lane's cap",
      withPos("conserve", { inFlightCap: 1, researchPerTick: 2 }),
    ],
    [
      "a governor allowance looser under conserve than normal",
      withPos("conserve", {
        inFlightCap: 1,
        researchPerTick: 2,
        governorDispatches: 9,
        grindWidth: 5,
      }),
    ],
  ])("refuses %s", (_what, cfg) => {
    expect(() => loadWorkModeConfig(write(cfg))).toThrow(/Refusing to run/);
  });

  it("loads a valid file", () => {
    expect(loadWorkModeConfig(write({ $why: "x", ...CONFIG }))).toEqual(CONFIG);
  });
});

describe("the committed work-mode.json", () => {
  const committed = loadWorkModeConfig(join(process.cwd(), "work-mode.json"));

  it("points at the tracking issue and the dial's prefix", () => {
    expect(committed.trackingIssue).toBe(4153);
    expect(committed.labelPrefix).toBe("work-mode:");
  });

  it("anchors the reset on a real one: Tuesday 05:00Z, the time every reset on record fell", () => {
    const anchor = new Date(committed.weeklyResetAnchor);
    expect(anchor.getUTCDay()).toBe(2);
    expect(anchor.getUTCHours()).toBe(5);
  });

  it("keeps normal at the board's In Progress limit of 3 (Eric, 2026-09-30)", () => {
    expect(committed.positions.normal.inFlightCap).toBe(3);
  });

  it("keeps normal's research cap equal to research-dispatch-budget.json, so normal changes nothing", () => {
    const budget = JSON.parse(readFileSync("research-dispatch-budget.json", "utf8"));
    expect(committed.positions.normal.researchPerTick).toBe(budget.maxPerTick);
  });

  // The two files bound the same number and the dial wins at every position but `normal`
  // (events.mjs → researchCapFor), so this pair is what keeps "normal changes nothing" true. The
  // spec above is the live gate; this one says what breaks if someone edits one file alone.
  // #3960 slice 4, the third pair of this shape: the dial's `normal` number must equal whatever the
  // consumer already did, or "normal changes nothing" stops being true. grind.js's MAX_ITEMS is its
  // own sanity ceiling, so a `normal` grindWidth below it would silently narrow every grind run.
  // #4437: surge's research cap was a guess until a week of cost lines priced a tick — ~$1.01 a
  // session, linear, so 2x normal is ~$12 a tick. The spend breaker's surge line is 2x its normal
  // line too (#6020, A2: $100 per 4h, $200 at surge), so the ratio rides the brake's. Pinned as a
  // ratio so a lane PR cannot quietly raise it.
  it("keeps surge's research cap at the measured 2x normal (#4437)", () => {
    expect(committed.positions.surge.researchPerTick).toBe(
      2 * committed.positions.normal.researchPerTick,
    );
  });

  it("keeps normal's grind width equal to grind.js's MAX_ITEMS, so normal changes nothing", () => {
    const grind = readFileSync(".claude/workflows/grind.js", "utf8");
    const maxItems = Number(grind.match(/const MAX_ITEMS = (\d+)/)?.[1]);
    expect(maxItems).toBeGreaterThan(0);
    expect(committed.positions.normal.grindWidth).toBe(maxItems);
    expect(committed.positions.surge.grindWidth).toBe(maxItems);
  });

  // The slice's own falsifier (#3960): "a conserve window passes with a /grind run at full width →
  // the width cap sat in a doc no run actually reads". This is that falsifier as a gate — the cap
  // has to be read by the script, not just written down in docs/grind/README.md.
  it("is actually read by grind.js, not just documented", () => {
    const grind = readFileSync(".claude/workflows/grind.js", "utf8");
    expect(grind).toContain("scripts/moneypenny/work-gate.mjs");
    expect(grind).toContain("gate.grindWidth");
  });

  it("keeps normal's governor allowance equal to the governor roster's size, so normal changes nothing", () => {
    // Counted from the roster table rather than hardcoded, so adding a fifth athlete fails here
    // until the allowance follows it — the same shape as the research pair above.
    const skill = readFileSync(".claude/skills/governor/SKILL.md", "utf8");
    const athletes = skill.match(/^\s*\| `[a-z-]+` \| `scripts\/[^`]+` \| `[^`]+` \|/gm) ?? [];
    expect(athletes.length).toBeGreaterThan(0);
    expect(committed.positions.normal.governorDispatches).toBe(athletes.length);
  });
});

describe("who may turn the dial (#3960, Eric 2026-09-30, option C tightened)", () => {
  it.each([
    // position, actor, afterEricPhrase, allowed
    ["halt", "some-session", false, true],
    ["normal", "some-session", false, true],
    ["fast-track", "some-session", false, true],
    ["conserve", "some-session", false, false],
    ["conserve", "some-session", true, true],
    ["conserve", "ejclark", false, true],
    ["surge", "some-session", true, false],
    ["surge", "ejclark", false, true],
    ["surge", "EJClark", false, true],
    ["turbo", "ejclark", true, false],
  ] as const)("%s by %s (after phrase: %s) → %s", (position, actor, afterEricPhrase, allowed) => {
    expect(mayActorSet(position, actor, { afterEricPhrase })).toBe(allowed);
  });

  it("covers every position plus fast-track, and nothing else", () => {
    expect(Object.keys(ACTOR_RULES).sort()).toEqual(
      ["conserve", "fast-track", "halt", "normal", "surge"].sort(),
    );
  });

  it("a missing actor may only pull the brake or return to normal", () => {
    expect(mayActorSet("halt", undefined)).toBe(true);
    expect(mayActorSet("surge", undefined)).toBe(false);
    expect(mayActorSet("conserve", null)).toBe(false);
  });
});

describe("the status line", () => {
  it("names the position and, when there is one, the expiry", () => {
    expect(noticeLine({ position: "conserve", until: "2026-10-06" })).toBe(
      "::notice::work-mode=conserve (until 2026-10-06)",
    );
    expect(noticeLine({ position: "normal", until: null })).toBe("::notice::work-mode=normal");
  });
});

// An ended position keeps its label while every lane reads normal, so the next tap on that label takes
// it off, leaving none, which reads conserve. `endedLabel` is what the push tick tidies, so it names the
// one state that is safe: an end date passed. A brake with no date and a date still ahead never carry it.
describe("naming the label an end date has passed", () => {
  it.each(["conserve", "surge", "halt"])("names %s once its end date has passed", (position) => {
    const mode = resolve([label(position)], [until("2026-09-29")]);
    expect(mode.position).toBe("normal");
    expect(mode.endedLabel).toBe(`work-mode:${position}`);
    expect(mode.endedAtMs).toEqual(expect.any(Number));
  });

  it("does not name a halt with no end date, which stays halted", () => {
    const mode = resolve([label("halt")]);
    expect(mode.position).toBe("halt");
    expect(mode.endedLabel).toBeUndefined();
  });

  it.each(["conserve", "surge", "halt"])("does not name %s with its end date ahead", (position) => {
    const mode = resolve([label(position)], [until("2026-09-30")]);
    expect(mode.position).toBe(position);
    expect(mode.endedLabel).toBeUndefined();
  });

  // Reads normal, but no date passed: the end date may be a second behind the label, and a surge from
  // anyone but him stays exactly as it reads (dial-tap.mjs). Neither is an ended position.
  it.each(["conserve", "surge"])("does not name %s with no end date at all", (position) => {
    const mode = resolve([label(position)]);
    expect(mode.position).toBe("normal");
    expect(mode.endedLabel).toBeUndefined();
  });

  it("does not name a dial already at normal, or one that is not exactly one label", () => {
    expect(resolve([label("normal")]).endedLabel).toBeUndefined();
    expect(resolve([label("surge"), label("normal")]).endedLabel).toBeUndefined();
    expect(resolve([label("surge"), label("normal")]).ambiguous).toBe(true);
    expect(resolve([]).ambiguous).toBe(true);
    expect(resolve([]).endedLabel).toBeUndefined();
  });
});
