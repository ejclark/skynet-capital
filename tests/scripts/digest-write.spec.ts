import { describe, expect, it } from "@rstest/core";
import {
  configLines,
  foldRepeats,
  pictureChannel,
  step,
  weekLine,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/digest/render.mjs";
import { digestTitle, needsYouItems } from "../../scripts/digest-title.mjs";
import {
  isoWeek,
  jsonIn,
  lastWords,
  run,
  whyOf,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/digest-write.mjs";

// The digest written by code: due first, every read soft, one digest a day, and it only ever reads.

const NOW = Date.parse("2026-12-24T21:45:00Z");
const FILE = "docs/digests/2026-12-24.md";
type Io = Record<string, unknown>;
type Call = { script: string; args: string[] };

const DUE = {
  due: true,
  reason: "threshold",
  lastDigest: "2026-12-22",
  quietHours: 2,
  waiting: null,
  waitingUnknown: null,
};
const NEEDS = [
  "- #7944 Decisions for Eric — 2 asks (#1, #2); one reply answers all.",
  "- #9709 Research lane test — Build it as a held PR, or wait?",
  "- #9746 perf(research): medium effort — held PR green 54h",
  "- Callout incomplete: every ask carries its full card.",
].join("\n");
const SCRIPTS: Record<string, string> = {
  "digest-scan --due": JSON.stringify(DUE),
  "digest-scan --needs-you": NEEDS,
  "digest-scan --needs-session": "- Needs a session: nothing is waiting on a session.",
  "digest-scan --learning": "- Learning: 6 failed run(s) on main in 14d not yet in LESSONS.",
  "digest-scan --member-filings": "- Member filings: none older than 24h without a state.",
  "digest-scan --stuck": "- Stalled PRs: none.",
  "digest-scan --pictures": "_No PR picture merged since 2026-12-22._",
  "comms-scan --table": "| PR | picture |\n|---|---|\n| #9734 | mermaid |\n| #9743 | waived |",
  "newsletter --week": JSON.stringify({
    metrics: { mergedPrs: { total: 9, code: 1, research: 2 } },
  }),
  "rank --digest": "Rank since 2026-12-22: 0 moved up.\n<!-- rank-snapshot: 1,2 -->",
  "thrash-scan --digest": "## Noise absorbed\n- Thrash scan: 3 hits.\n<!-- thrash-snapshot: ab -->",
  "comment-bloat-scan ": "  narration comments: 0\n",
  "config-audit ": "① Orphans:\n  • none\n⑤ Freshness:\n  • the crawl last ran 89 days ago.",
  "doctrine-scan --due": '[{"persona":"sauron","nextDueDate":"2026-12-15"}]',
  "event-scan --due":
    '[{"id":"pce","reason":"event-passed-unscored","impact":"high"},{"id":"cpi","reason":"interval-elapsed","impact":"high"}]',
  "moneypenny/work-gate ": '{"position":"normal","until":null}',
};
const LOG =
  "\u001eabcdef0123\u001f2026-12-23T00:00:00Z\u001ffeat(app): a new page (#5)\n\napp/src/a.ts\n";

/** The seams, faked: every script answers from SCRIPTS, `over` replaces or breaks one. */
function fake(over: Record<string, string | Error> = {}, extra: Io = {}) {
  const calls: Call[] = [];
  const written: Record<string, string> = {};
  const io = {
    calls,
    written,
    node: (script: string, args: string[]) => {
      calls.push({ script, args });
      const key = `${script.replace(".mjs", "")} ${(args[0] ?? "").split("=")[0]}`;
      const out = over[key] ?? SCRIPTS[key];
      if (out === undefined) return Promise.reject(new Error(`no fake for "${key}"`));
      return out instanceof Error ? Promise.reject(out) : Promise.resolve(out);
    },
    gh: (path: string) => {
      if (path.includes("/actions/")) return Promise.resolve({ workflow_runs: [], jobs: [] });
      return Promise.resolve([]);
    },
    ghText: () => Promise.resolve(""),
    git: () => Promise.resolve(LOG),
    exists: () => false,
    write: (f: string, text: string) => {
      written[f] = text;
    },
    lastDigestSince: () => Promise.resolve("2026-12-22T13:24:05Z"),
    ...extra,
  };
  return io;
}
const write = (io: Io) => run({ nowMs: NOW }, io);

describe("digest-write: when it writes", () => {
  it("writes nothing when no digest is due, and asks nothing else", async () => {
    const io = fake({ "digest-scan --due": JSON.stringify({ ...DUE, due: false, reason: null }) });
    expect((await write(io)).outcome).toBe("nothing-due");
    expect(io.written).toEqual({});
    expect(io.calls).toHaveLength(1);
  });

  it("stops before the due-check when today's digest is already on main", async () => {
    const io = fake({}, { exists: (f: string) => f === FILE });
    expect((await write(io)).outcome).toBe("already-written");
    expect(io.calls).toHaveLength(0);
  });

  it("leaves an open digest PR alone, whoever opened it", async () => {
    const pr = {
      number: 9749,
      title: "docs(digest): 12-24, 4 asks need you",
      head: { ref: "claude/x" },
    };
    const io = fake({}, { gh: () => Promise.resolve([pr]) });
    expect(await write(io)).toMatchObject({
      outcome: "pr-open",
      line: "#9749 already carries a digest.",
    });
    expect(io.written).toEqual({});
  });

  it("writes no digest on due:null, and says what could not be read", async () => {
    const due = {
      ...DUE,
      due: null,
      reason: "quiet-unknown",
      quietHours: 30,
      waitingUnknown: "ready: 403",
    };
    const io = fake({ "digest-scan --due": JSON.stringify(due) });
    const out = await write(io);
    expect(out.outcome).toBe("unknown");
    expect(out.line).toContain("main quiet 30h · could not read what is waiting: ready: 403");
    expect(io.written).toEqual({});
  });

  it("fails when the due-check itself crashes: nobody knows whether one is due", async () => {
    await expect(write(fake({ "digest-scan --due": new Error("no origin/main") }))).rejects.toThrow(
      "no origin/main",
    );
  });

  it("only reads: thrash runs without --file, and nothing is asked with a write flag", async () => {
    const io = fake();
    await write(io);
    const args = io.calls.flatMap((c) => c.args);
    expect(args).toContain("--digest");
    expect(args.filter((a) => /^--(?:file|apply|update|append-series)/.test(a))).toEqual([]);
  });
});

describe("digest-write: what the digest holds", () => {
  it("carries the template's sections, the asks as numbered steps, and both markers", async () => {
    const io = fake();
    await write(io);
    const text = io.written[FILE] ?? "";
    for (const h of ["## Needs you", "## Headlines", "## The picture", "## Noise absorbed"])
      expect(text.split(h)).toHaveLength(2);
    expect(needsYouItems(text)).toHaveLength(3);
    expect(text).toContain("2. **Answer [#9709]");
    expect(text).toContain("3. **Merge [#9746]");
    expect(text).toContain("- **A new page** (feat, [#5]");
    expect(text).toContain("9 PRs merged (1 code · 2 research · 6 other)");
    expect(text).toContain("High-impact and unscored: pce.");
    expect(text.trimEnd().endsWith("<!-- thrash-snapshot: ab -->")).toBe(true);
    expect(text).toContain("<!-- rank-snapshot: 1,2 -->");
    expect(digestTitle(text, "2026-12-24")).toBe(
      "docs(digest): 12-24, 3 asks need you, A new page",
    );
  });

  it("prints `unread` for every read that fails, writes the rest, and never a zero", async () => {
    const broken = Object.fromEntries(
      Object.keys(SCRIPTS)
        .filter((k) => k !== "digest-scan --due")
        .map((k) => [k, new Error("HTTP 403")]),
    );
    const dead = () => Promise.reject(new Error("HTTP 403"));
    const io = fake(broken, { gh: dead, git: dead });
    expect((await write(io)).outcome).toBe("written");
    const text = io.written[FILE] ?? "";
    expect(text).toContain("**Landed:** unread");
    for (const label of [
      "Dial",
      "Learning",
      "Config audit",
      "Research due",
      "Open PRs",
      "Thrash scan",
    ])
      expect(text).toContain(`- ${label}: unread (HTTP 403).`);
    expect(text).not.toMatch(/: none\b|: 0\b|nothing needs you/i);
  });

  it("counts an unreadable ask list as one ask, so the title never says nothing needs him", async () => {
    const io = fake({ "digest-scan --needs-you": new Error("HTTP 502") });
    await write(io);
    expect(digestTitle(io.written[FILE] ?? "", "2026-12-24")).toContain("1 ask needs you");
  });

  it("puts the restart step first on a quiet main, by the dial it is on", async () => {
    const due = {
      ...DUE,
      reason: "quiet-with-work",
      quietHours: 47.8,
      waiting: { ready: [{ number: 8993 }], researchDue: 80 },
    };
    const quiet = { "digest-scan --due": JSON.stringify(due) };
    const io = fake(quiet);
    await write(io);
    expect(io.written[FILE]).toContain("1. **Start the lanes:");
    expect(io.written[FILE]).toContain(
      "**Main quiet 47.8h** · ready to start #8993 · research due 80",
    );
    const halted = fake({ ...quiet, "moneypenny/work-gate ": '{"position":"halt","until":null}' });
    await write(halted);
    expect(halted.written[FILE]).toContain("1. **Restart the lanes, or leave them off:");
  });

  it("cautions on a workflow with no recent success, quoting how the last two died", async () => {
    const bad = (id: number) => ({
      id,
      workflow_id: 7,
      name: "Edition",
      conclusion: "failure",
      created_at: `2026-12-2${id}T21:45:00Z`,
    });
    const gh = (path: string) => {
      if (path.includes("/jobs"))
        return Promise.resolve({
          jobs: [{ id: path.includes("/runs/3/") ? 3 : 2, conclusion: "failure" }],
        });
      if (path.includes("/actions/"))
        return Promise.resolve({ workflow_runs: [bad(3), bad(2), bad(1)] });
      return Promise.resolve([]);
    };
    const ghText = (path: string) =>
      Promise.resolve(
        path.includes("jobs/3/")
          ? "no close on 2026-12-22\n##[error]Process completed with exit code 1."
          : "HTTP 429 from Yahoo\n##[error]Process completed",
      );
    const io = fake({}, { gh, ghText });
    await write(io);
    const text = io.written[FILE] ?? "";
    expect(text).toContain(
      "**Edition: the last 3 or more finished runs on main all failed or were stopped.**",
    );
    expect(text).toContain("`no close on 2026-12-22`");
    expect(text).toContain("The two failed differently");
  });
});

describe("digest-write: the small readers", () => {
  it("finds a script's JSON past the notices around it, and refuses output with none", () => {
    expect(jsonIn('::notice::work-mode=halt\n{"position":"halt"}\n')).toEqual({ position: "halt" });
    expect(() => jsonIn("nothing here")).toThrow("no JSON");
  });

  it("takes a failed step's last words, not the runner's own lines", () => {
    const log =
      "2026-12-23T21:45:00.1Z ##[group]Run npm run edition:write\n2026-12-23T21:45:20.1Z XLK: no close on 2026-12-22\n2026-12-23T21:45:20.2Z ##[error]Process completed with exit code 1.\n2026-12-23T21:45:21.0Z Cleaning up";
    expect(lastWords(log)).toBe("XLK: no close on 2026-12-22");
    expect(lastWords("ok\n##[error]spawn flyctl ENOENT\nCleaning up orphan processes")).toBe(
      "spawn flyctl ENOENT",
    );
    const halted =
      "##[group]Run x\nenv:\n  FLY_API_TOKEN: ***\n##[endgroup]\n##[warning]refused: work-mode is halt\n##[error]Process completed with exit code 3.";
    expect(lastWords(halted)).toBe("refused: work-mode is halt");
    expect(lastWords(halted.replace("##[warning]refused: work-mode is halt\n", ""))).toBeNull();
    expect(lastWords("")).toBeNull();
  });

  it("gives a reason, not a stack or a response body", () => {
    expect(whyOf({ stderr: 'non-200 OK status code: 403 Forbidden body: "{…}"' })).toBe(
      "non-200 OK status code: 403 Forbidden",
    );
    expect(whyOf({ stderr: "file:///x/a.mjs:7\n  throw new Error(\n\nTypeError: bad week" })).toBe(
      "TypeError: bad week",
    );
  });

  it("names the ISO week across a year end", () => {
    expect(isoWeek("2026-12-24")).toBe("2026-W52");
    expect(isoWeek("2027-01-03")).toBe("2026-W53");
    expect(isoWeek("2027-01-04")).toBe("2027-W01");
  });

  it("says one reason once for many numbers, and leaves mixed prose alone", () => {
    expect(foldRepeats("- 3 waiting — #1 labelled x; #2 labelled x; #3 a merge.")).toBe(
      "- 3 waiting — #1 #2: labelled x; #3: a merge.",
    );
    expect(foldRepeats("- Plain — a; b; c.")).toBe("- Plain — a; b; c.");
  });

  it("turns only issue rows into steps", () => {
    expect(step("- Unseen: unknown — curl failed.")).toBeNull();
    expect(step("- #4 Title. — why")).toContain("**Answer [#4]");
  });

  it("prints unknown for a number the week could not read", () => {
    const line = weekLine("2026-W52", { ok: true, value: { metrics: { usage: { used: null } } } });
    expect(line).toContain("unknown PRs merged (unknown code · unknown research · unknown other)");
    expect(line).toContain("oldest unknown · Claude quota unknown used");
  });

  it("keeps the config audit's findings and drops its headings and nones", () => {
    const out = configLines(
      "① Orphans:\n  • none\n⑤ Freshness:\n  • crawl is old.\n⑥ CLAUDE.md size: 5 of 4 bytes — OVER.",
    );
    expect(out).toEqual([
      "- Config audit: 2 finding(s).",
      "  - crawl is old.",
      "  - CLAUDE.md size: 5 of 4 bytes — OVER.",
    ]);
    expect(configLines("① Orphans:\n  • none")).toEqual(["- Config audit: nothing found."]);
  });

  it("counts the picture table and folds it away", () => {
    const [head, ...rest] = pictureChannel(SCRIPTS["comms-scan --table"]);
    expect(head).toBe("- Picture channel: 2 PRs, 1 with the picture waived.");
    expect(rest.join("\n")).toContain("<details>");
  });
});
