import { readFileSync } from "node:fs";
import { describe, expect, it } from "@rstest/core";
// @ts-expect-error plain .mjs script, no declarations
import { digestPr, openDigest } from "../../scripts/digest-pr.mjs";
import { checkDigestPr } from "../../scripts/digest-title.mjs";

// The code-written digest's PR (print-dates.yml → `digest`): the title and first line are the ones
// scripts/digest-title.mjs makes, and it never lands beside a digest PR someone else opened.

const DIGEST =
  "# Digest\n\n## Needs you\n\n1. **Merge #9746.**\n\n## Headlines\n\n- **Main quiet 47.8h**\n";

describe("digest-pr", () => {
  it("passes the check ship.sh holds every digest PR to (#9713)", () => {
    const { title, body } = digestPr(DIGEST, "2026-12-24");
    expect(title).toBe("docs(digest): 12-24, 1 ask needs you, Main quiet 47.8h");
    expect(checkDigestPr({ title, body, text: DIGEST, date: "2026-12-24" })).toEqual([]);
  });

  it("finds its own branch's PR and one the secretary routine opened from another branch", () => {
    const mine = { number: 1, title: "x", head: { ref: "docs/digest-2026-12-24" } };
    const routine = { number: 2, title: "docs(digest): 12-24, 4 asks", head: { ref: "claude/y" } };
    expect(openDigest([{ title: "feat: z" }, mine], "docs/digest-2026-12-24")).toBe(mine);
    expect(openDigest([routine], "docs/digest-2026-12-24")).toBe(routine);
    expect(
      openDigest([{ title: "docs: digest notes" }, {}], "docs/digest-2026-12-24"),
    ).toBeUndefined();
  });
});

describe("print-dates.yml — the digest job", () => {
  const text = readFileSync(".github/workflows/print-dates.yml", "utf8");
  const job = text.slice(text.indexOf("\n  digest:\n"));

  it("adds no clock: the file still holds one cron line", () => {
    expect(text.match(/^\s+- cron:/gm)).toHaveLength(1);
  });

  it("holds no Claude token and only reads with the job's own token", () => {
    expect(job).not.toMatch(/CLAUDE|ANTHROPIC|claude-code-action|FLY_|ALPACA/);
    const block = /\n {4}permissions:\n((?: {6}.+\n)+)/.exec(job)?.[1] ?? "";
    expect(block).toContain("contents: read");
    expect(block).not.toContain("write");
  });

  it("mints the App token only once a digest was written, scoped to its two writes", () => {
    const mint = job.slice(job.indexOf("- id: app-token"), job.indexOf("- name: Open or update"));
    expect(mint).toContain("steps.write.outputs.outcome == 'written'");
    expect(mint.match(/permission-[\w-]+: write/g)).toEqual([
      "permission-contents: write",
      "permission-pull-requests: write",
    ]);
  });

  it("validates the digest before the push", () => {
    expect(job.indexOf("digest-scan.mjs --validate")).toBeGreaterThan(-1);
    expect(job.indexOf("digest-scan.mjs --validate")).toBeLessThan(job.indexOf("git push"));
  });
});
