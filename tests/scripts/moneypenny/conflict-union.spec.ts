import { describe, expect, it } from "@rstest/core";
import { keepsAll, unionOf } from "../../../scripts/moneypenny/conflict-union.mjs";

// The union half of the conflict script. WHEN both sides of a conflict only added, both SHALL be
// kept; WHEN either side changed or removed a word of the base, or both say the same thing, it SHALL
// refuse and name why.

const lines = (...l: string[]) => `${l.join("\n")}\n`;
const title = "# Kill list";
const gap = "";
const oldEntries = ["- **old entry (FT-old-1)**: first.", ""];
const LIST = [title, gap, ...oldEntries];
const entry = (id: string) =>
  `- **a claim that did not hold (${id})**: added today, with its close-out.`;
const withEntry = (id: string) => lines(title, gap, entry(id), "", ...oldEntries);

describe("unionOf — two lists that each gained an entry", () => {
  const base = lines(...LIST);

  it("keeps both entries, the PR's first, and nothing else moves", () => {
    const got = unionOf({ ours: withEntry("FT-a-1"), base, theirs: withEntry("FT-b-1") });
    expect(got).toEqual({
      text: lines(title, gap, entry("FT-a-1"), "", entry("FT-b-1"), "", ...oldEntries),
      hunks: 1,
    });
  });

  it("refuses two entries for one forward test, worded differently", () => {
    const theirs = lines(
      title,
      gap,
      "- **the other run's words (FT-a-1)**: killed.",
      "",
      ...oldEntries,
    );
    expect(unionOf({ ours: withEntry("FT-a-1"), base, theirs }).reason).toContain("FT-a-1");
  });

  it("refuses when one line is on both sides of the hunk", () => {
    const shared = "expect(isStatusCheck(note)).toBe(false);";
    const got = unionOf({
      ours: lines("a", `one ${"x".repeat(5)}`, shared, "z"),
      base: lines("a", "z"),
      theirs: lines("a", "two", shared, "three", "z"),
    });
    expect(got.reason).toContain(shared);
  });

  it("reads a document's own marker lines as text", () => {
    const fenced = lines("a", "<<<<<<< ours", "=======", ">>>>>>> theirs", "z");
    const got = unionOf({
      ours: fenced.replace("z", "mine\nz"),
      base: fenced,
      theirs: fenced.replace("z", "yours\nz"),
    });
    expect(got.text).toBe(fenced.replace("z", "mine\nyours\nz"));
  });
});

describe("unionOf — sentences added inside one line", () => {
  const base = lines("Check the caller. Name every input.");

  it("keeps both sentences", () => {
    const got = unionOf({
      ours: lines("Check the caller. Read the test. Name every input."),
      base,
      theirs: lines("Check the caller. Name every input. Say what you skipped."),
    });
    expect(got.text).toBe(
      lines("Check the caller. Read the test. Name every input. Say what you skipped."),
    );
  });

  it("refuses when either side changed or dropped a word", () => {
    const added = lines("Check the caller. Read the test. Name every input.");
    for (const theirs of ["Check each caller. Name every input.", "Check the caller."]) {
      const got = unionOf({ ours: added, base, theirs: lines(theirs) });
      expect(got.reason).toBe("both sides changed the same words");
    }
  });
});

describe("unionOf — what it cannot tell apart from a rewrite", () => {
  it.each([
    ["Research is on.", "Research is not on.", "Research is always on."],
    ["Cap is 5 a day.", "Cap is 8, was 5 a day.", "Cap is 3, was 5 a day."],
    ["Check it.", "Check it. and then", "Check it. Twice."],
    ["Use e.g. a list.", "Use e.g. mostly a list.", "Use e.g. often a list."],
  ])("refuses words added inside a sentence: %s", (base, ours, theirs) => {
    const got = unionOf({ ours: lines(ours), base: lines(base), theirs: lines(theirs) });
    expect(got.reason).toBe("both sides changed the same words");
  });
});

describe("unionOf — a file it could corrupt", () => {
  const add = (text: string, extra: string) => text.replace("a\n", `a\n${extra}\n`);

  it.each([
    ["mixed line endings", "a\nz\r\nq\n", "carriage"],
    ["a bare \\n word", "a\nwrites \\n here\n", "\\n"],
    ["a marker already in it", `a\n${"<".repeat(40)} ours\n`, "marker"],
    ["a binary byte", "a\n\0\n", "not text"],
  ])("refuses %s", (_, base, why) => {
    expect(unionOf({ ours: add(base, "mine"), base, theirs: add(base, "yours") }).reason).toContain(
      why,
    );
  });
});

describe("unionOf — a code file, where only its prose line may be merged", () => {
  const prompt = `const prompt = "${"Look at the caller. ".repeat(30)}Say so.";`;
  const file = (line: string) => lines("a();", line, "b();");
  const add = (words: string) => file(prompt.replace("Say so.", `${words}Say so.`));

  it("keeps two sentences added to the long prompt line", () => {
    const got = unionOf(
      { ours: add("One more. "), base: file(prompt), theirs: add("And another. ") },
      { proseOnly: true },
    );
    expect(got.text).toBe(add("One more. And another. "));
  });

  it("refuses a line of code added under the prompt line both sides extended", () => {
    const got = unionOf(
      {
        ours: add("One more. ").replace("b();", "mine();\nb();"),
        base: file(prompt),
        theirs: add("And another. ").replace("b();", "yours();\nb();"),
      },
      { proseOnly: true },
    );
    expect(got.reason).toContain("line of code");
  });

  it("refuses new lines of code, and an edited short line", () => {
    const base = lines("a();", "call(x);", "b();");
    const twoCalls = { ours: lines("a();", "c();", "call(x);", "b();"), base };
    expect(
      unionOf(
        { ...twoCalls, theirs: lines("a();", "d();", "call(x);", "b();") },
        { proseOnly: true },
      ).reason,
    ).toContain("lines of code");
    expect(
      unionOf(
        {
          ours: lines("a();", "call(x, y);", "b();"),
          base,
          theirs: lines("a();", "call(x, z);", "b();"),
        },
        { proseOnly: true },
      ).reason,
    ).toBeTruthy();
  });
});

describe("keepsAll", () => {
  it("is a subsequence test, in order", () => {
    expect(keepsAll(["a", "b"], ["x", "a", "y", "b"])).toBe(true);
    expect(keepsAll(["a", "b"], ["b", "a"])).toBe(false);
  });
});
