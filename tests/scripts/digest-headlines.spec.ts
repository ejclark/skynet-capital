import { describe, expect, it } from "@rstest/core";
// @ts-expect-error plain .mjs script, no declarations
import { landedLines, laneOf, MAX_CHANGES, parseLog } from "../../scripts/digest/headlines.mjs";

// What landed, from `git log` alone: the squash subject is the outcome line, ranked and folded.

const log = (...rows: [subject: string, ...files: string[]][]) =>
  rows
    .map(
      ([subject, ...files], i) =>
        `\u001e${String(i).repeat(40)}\u001f2026-12-22T03:19:00Z\u001f${subject}\n\n${files.join("\n")}\n`,
    )
    .join("");
const landed = (...rows: [string, ...string[]][]) => landedLines(parseLog(log(...rows)));

describe("digest headlines", () => {
  it("prints a change as its subject, prefix off, with its PR linked", () => {
    const { headlines } = landed([
      "feat(secretary): digest pr title carries the ask count (#9716)",
    ]);
    expect(headlines).toEqual([
      "- **Digest PR title carries the ask count** (feat, [#9716](https://github.com/ejclark/skynet-capital/pull/9716))",
    ]);
  });

  it("ranks what a member can see first, and a feature before a fix", () => {
    const { headlines } = landed(
      ["fix(scripts): a lane fix (#1)", "scripts/x.mjs"],
      ["feat(scripts): a lane feature (#2)", "scripts/y.mjs"],
      ["fix(live): a member fix (#3)", "app/src/live/z.ts"],
    );
    expect(headlines.map((h: string) => h.match(/#(\d)/)?.[1])).toEqual(["3", "2", "1"]);
  });

  it("names every change past the cap by number instead of dropping it", () => {
    const rows = Array.from({ length: MAX_CHANGES + 2 }, (_, i): [string] => [
      `fix(a): b ${i} (#${i + 1})`,
    ]);
    const { headlines } = landed(...rows);
    expect(headlines).toHaveLength(MAX_CHANGES + 1);
    expect(headlines.at(-1)).toContain("2 more features and fixes: [#7]");
    expect(headlines.at(-1)).toContain("[#8]");
  });

  it("folds research into one line and names the titles that do not just hold", () => {
    const { headlines } = landed(
      ["docs(research): cpi 2027-01-13 pulse d-24 - vix 17.4, stance holds (#1)"],
      ["docs(research): ecb 12-17 close-out - ft-2 killed, stance holds (#2)"],
      ["docs(research): ppi close-out - base case landed (#3)"],
    );
    expect(headlines).toHaveLength(1);
    expect(headlines[0]).toContain("**3 research notes landed.** 2 say more");
    expect(headlines[0]).not.toContain("cpi 2027-01-13");
  });

  it("names a dependency bump that crosses a major version", () => {
    const { headlines } = landed(
      ["chore(deps-dev): Bump knip from 6.56.1 to 6.56.2 (#1)"],
      ["chore(deps-dev): Bump @semantic-release/changelog from 7.0.0 to 8.0.0 (#2)"],
    );
    expect(headlines[0]).toContain("**2 dependency bumps merged.** 1 crosses a major version");
    expect(headlines[0]).toContain("@semantic-release/changelog 7 to 8");
  });

  it("counts docs and upkeep without a headline, and never counts a digest", () => {
    const out = landed(
      ["docs(digest): 12-22, 3 asks need you (#1)"],
      ["docs(newsletter): 2026-W51 (#2)"],
      ["refactor: governed cycle 48 (#3)"],
    );
    expect(out.landed).toBe(2);
    expect(out.headlines).toEqual([]);
    expect(out.counts).toContain("1 docs change, 1 upkeep change");
  });

  it("keeps a subject commitlint would refuse, rather than losing the commit", () => {
    const [c] = parseLog(log(["Merge platter 2026-12-19"]));
    expect(laneOf(c)).toBe("upkeep");
    expect(landedLines([c]).counts).toContain("000000000");
  });
});
