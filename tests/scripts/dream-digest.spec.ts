import { mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "@rstest/core";
// @ts-expect-error plain .mjs script, no declarations
import { digestLines, memoryClaims, recent, redact } from "../../scripts/dream-digest.mjs";
import { runStaleReport } from "../support/dream-stale-report";

const row = (value: unknown) => JSON.stringify(value);
const typed = (text: string) =>
  row({ type: "user", timestamp: "2026-11-01T00:00:00Z", message: { content: text } });

describe("which sessions a review reads", () => {
  const dir = mkdtempSync(join(tmpdir(), "dream-recent-"));
  const session = (name: string, started: string, touched: string) => {
    const path = join(dir, name);
    writeFileSync(path, `${JSON.stringify({ type: "user", timestamp: started })}\n`);
    utimesSync(path, new Date(touched), new Date(touched));
    return path;
  };
  const old = session("old.jsonl", "2026-08-21T00:00:00Z", "2026-10-23T00:00:00Z");
  const fresh = session("fresh.jsonl", "2026-11-01T00:00:00Z", "2026-11-01T00:00:00Z");
  const middle = session("middle.jsonl", "2026-10-20T00:00:00Z", "2026-10-21T00:00:00Z");
  afterEach(() => {
    delete process.env.AGENT_TRANSCRIPTS_DIR;
  });

  it("ranks by when a session started, not by when the file was last touched", () => {
    process.env.AGENT_TRANSCRIPTS_DIR = dir;
    expect(recent(3)).toEqual([fresh, middle, old]);
    expect(recent(1)).toEqual([fresh]);
  });

  it("can keep only sessions started after a date, as the next review needs", () => {
    process.env.AGENT_TRANSCRIPTS_DIR = dir;
    expect(recent(20, "2026-11-01")).toEqual([fresh]);
  });
});

describe("memory review digest", () => {
  it("keeps what a person typed and drops what the harness injected", () => {
    const digest = digestLines([
      typed("why does this keep failing"),
      typed("<task-notification>done</task-notification>"),
      typed("  <system-reminder>noise</system-reminder>"),
      typed("[Request interrupted by user]"),
      typed("This session is being continued from a previous conversation that ran out."),
      row({ type: "user", isSidechain: true, message: { content: "a sub-agent prompt" } }),
      row({ type: "user", isMeta: true, message: { content: "a skill's own text" } }),
    ]);
    expect(digest.typed.map((t: { text: string }) => t.text)).toEqual([
      "why does this keep failing",
    ]);
  });

  it("keeps tool errors and counts tools, because bad configuration shows up there first", () => {
    const digest = digestLines([
      row({
        type: "assistant",
        message: {
          content: [
            { type: "tool_use", name: "Bash", input: {} },
            { type: "tool_use", name: "Bash", input: {} },
            { type: "tool_use", name: "Skill", input: { skill: "ship" } },
          ],
        },
      }),
      row({
        type: "user",
        timestamp: "2026-11-01T00:00:01Z",
        message: {
          content: [{ type: "tool_result", is_error: true, content: "command not found: timeout" }],
        },
      }),
    ]);
    expect(digest.tools).toEqual({ Bash: 2, Skill: 1 });
    expect(digest.skills).toEqual({ ship: 1 });
    expect(digest.errors[0].text).toBe("command not found: timeout");
  });

  it("removes credentials before text leaves the transcript", () => {
    expect(redact("token ghp_abcdefghijklmnop123 here")).not.toContain("ghp_abcdefghijklmnop123");
    expect(redact("API_KEY=abcdefghijklmnopqrstuvwx")).toContain("[redacted]");
    expect(redact("ordinary words stay")).toBe("ordinary words stay");
    expect(digestLines([typed("my key is sk-ant-abcdefghijklmnop")]).typed[0].text).toContain(
      "[redacted]",
    );
  });

  it("survives a corrupt line and counts compactions", () => {
    const digest = digestLines([
      "not json",
      row({ subtype: "compact_boundary", timestamp: "2026-11-01T00:00:00Z" }),
    ]);
    expect(digest.compactions).toBe(1);
    expect(digest.first).toBe("2026-11-01T00:00:00Z");
  });

  it("finds the paths and issues a memory cites", () => {
    expect(
      memoryClaims("See `scripts/steer/pins.mjs` and `README.md`, after #5135 (#51 is too short)"),
    ).toMatchObject({
      paths: ["scripts/steer/pins.mjs"],
      issues: [5135],
    });
  });

  // #8231: "claude-code #1234" used to read the open/closed state of this repo's #1234.
  it("does not take another repo's issue for one of ours", () => {
    const issues = (text: string) => memoryClaims(text).issues;
    expect(issues("claude-code #1234 and anthropics/claude-code #2345 track it")).toEqual([]);
    expect(issues("upstream anthropics/claude-code#3456 or its PR (claude-code #4567)")).toEqual(
      [],
    );
    expect(issues("https://github.com/anthropics/claude-code/issues/5678")).toEqual([]);
    expect(issues("after #5135, see (#6001) and skynet-capital #6002")).toEqual([5135, 6001, 6002]);
  });

  // #8343: the repo word matched a lone `-`, so a list bullet or a dash separator dropped the ref.
  it("keeps a bare reference after a dash", () => {
    const issues = (text: string) => memoryClaims(text).issues;
    expect(issues("# notes\n- #5850 scan findings: file as needs-eric issues\nsee #6001")).toEqual([
      5850, 6001,
    ]);
    expect(issues("scan findings - #5850")).toEqual([5850]);
    expect(issues("- owner/other-repo#123 and - claude-code #4567")).toEqual([]);
    expect(issues("- ejclark/skynet-capital #6002")).toEqual([6002]);
  });

  it("finds the npm scripts a memory tells a session to run", () => {
    expect(
      memoryClaims("Run `npm run -s issues -- update 4` then npm run steer:build").npmScripts,
    ).toEqual(["issues", "steer:build"]);
  });

  describe("which command a flag belongs to", () => {
    const flags = (text: string) => memoryClaims(text).flags;

    it("reads a flag as an argument of the nearest command to its left", () => {
      expect(flags("`node scripts/a.mjs --one` then `npm run b -- --two`")).toEqual([
        { script: "scripts/a.mjs", flag: "one" },
        { npm: "b", flag: "two" },
      ]);
    });

    // The runbook line that taught this: --prev is gather's flag, and design.mjs is only named after
    // it as the shape of a manifest. Reading by line would tell a review to delete a working flag.
    it("does not take a script merely named beside the flags as their command", () => {
      expect(
        flags("`npm run steer:gather -- --prev <dir>` (`scripts/steer/design.mjs` shape)"),
      ).toEqual([{ npm: "steer:gather", flag: "prev" }]);
    });

    it("keeps following the command across prose on the same line", () => {
      expect(flags("`node scripts/a.mjs <pr>`, read every diff, then `--apply --commit`")).toEqual([
        { script: "scripts/a.mjs", flag: "apply" },
        { script: "scripts/a.mjs", flag: "commit" },
      ]);
    });

    it("does not read another tool's flag as the script's", () => {
      expect(flags("`node scripts/a.mjs --one` then `gh pr merge --squash`")).toEqual([
        { script: "scripts/a.mjs", flag: "one" },
      ]);
    });

    it("does not carry a command onto the next line, or read a flag with no command", () => {
      expect(flags("`node scripts/a.mjs`\nthen pass --one")).toEqual([]);
      expect(flags("a dash -- in prose and --one alone")).toEqual([]);
    });
  });

  describe("future tense on an issue", () => {
    const future = (text: string) => memoryClaims(text).futureOnIssue;

    it("reads wording that waits on an issue", () => {
      expect(future("Once #5135 has merged, pass capabilities.")).toEqual([5135]);
      expect(future("until #6001 lands use the old path")).toEqual([6001]);
      expect(future("when #6002 merges")).toEqual([6002]);
    });

    it("leaves wording that only cites one", () => {
      expect(future("Since #5135, Done sends a comment.")).toEqual([]);
      expect(future("After #5135 merged we stopped.")).toEqual([]);
      expect(future("See #5135. It merges rules.")).toEqual([]);
    });
  });
});

// End to end through the command line (tests/support/dream-stale-report.ts). What each read says when
// it fails (gh, origin/main, package.json) is a row in tests/scripts/read-failure-rows.spec.ts (#6724).
describe("stale report on a memory folder", () => {
  const fixture = (memories: Record<string, string>) => runStaleReport(memories).rows;

  // #8260: a 404 here (another repo's issue) is a gap no re-run clears; a rate limit, a missing
  // login or a network error is gone on the next run. The report names which, by gh's own status,
  // so the review never has to guess from free text.
  it("says not found when gh answers 404 or 410, and keeps each memory to its own issues", () => {
    const gh =
      '#!/bin/sh\ncase "$2" in\n */404) echo "gh: Not Found (HTTP 404)" >&2; exit 1;;\n */410) echo "gh: This issue was deleted (HTTP 410)" >&2; exit 1;;\n */500) echo "gh: Server Error (HTTP 500)" >&2; exit 1;;\n *) echo open;;\nesac\n';
    const [a, b, clean] = runStaleReport(
      { "a.md": "See #404 and #410.", "b.md": "See #500.", "c.md": "See #456." },
      { gh },
    ).rows;
    expect(a.unreadIssues).toEqual([404, 410]);
    expect(a.unreadCauses).toEqual({ "404": "not found", "410": "not found" });
    expect(b.unreadCauses).toEqual({ "500": "could not reach" });
    expect(clean.unreadCauses).toEqual({});
  });

  it("reads an issue through REST, which answers where gh's GraphQL is refused", () => {
    const { rows, calls } = runStaleReport({ "a.md": "Once #123 has merged, do the other thing." });
    expect(rows[0]).toMatchObject({ closedIssues: [123], unreadIssues: [] });
    expect(calls).toEqual(["api repos/{owner}/{repo}/issues/123 --jq .state"]);
  });

  it("lists a dead npm script, a dead flag and future tense on a closed issue", () => {
    const [row] = fixture({
      "a.md": [
        "Run `npm run gone`.",
        "Run `npm run live -- --real --dead`.",
        "Run `node scripts/live.mjs --also-dead`.",
        "Once #123 has merged, do the other thing.",
      ].join("\n"),
    });
    expect(row.missingNpmScripts).toEqual(["gone"]);
    expect(row.flagsNotInScript).toEqual([
      "--dead on scripts/live.mjs",
      "--also-dead on scripts/live.mjs",
    ]);
    expect(row.futureOnClosedIssue).toEqual([123]);
    expect(row.closedIssues).toEqual([123]);
  });

  it("lists nothing on a clean memory", () => {
    const [row] = fixture({
      "a.md": [
        "Run `npm run live -- --real` and `node scripts/live.mjs --real`.",
        "`npm run nodejsless -- --anything` runs no script of ours to check against.",
        "Once #456 has merged, do the other thing.",
        "The file lives at /usr/local/bin/thing.sh and `/usr/lib/x.md`.",
      ].join("\n"),
    });
    expect(row).toMatchObject({
      missingPaths: [],
      closedIssues: [],
      unreadIssues: [],
      missingNpmScripts: [],
      flagsNotInScript: [],
      futureOnClosedIssue: [],
    });
  });

  it("reports a script that is gone even when it is run with no flags", () => {
    const [row] = fixture({ "a.md": "Run `node scripts/gone.mjs <pr>`." });
    expect(row.missingPaths).toEqual(["scripts/gone.mjs"]);
  });

  it("does not read an inherited object property as an npm script", () => {
    const [row] = fixture({ "a.md": "Run `npm run constructor -- --flag`." });
    expect(row.missingNpmScripts).toEqual(["constructor"]);
    expect(row.flagsNotInScript).toEqual([]);
  });

  it("reports a script that is gone once, as a missing path, not its flags as well", () => {
    const [row] = fixture({ "a.md": "Run `node scripts/gone.mjs --flag`." });
    expect(row.missingPaths).toEqual(["scripts/gone.mjs"]);
    expect(row.flagsNotInScript).toEqual([]);
  });
});
