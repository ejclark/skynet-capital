import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  asksPhrase,
  checkDigestPr,
  digestLead,
  digestTitle,
  needsYouItems,
  TITLE_MAX,
  topHeadline,
} from "../../scripts/digest-title.mjs";

// THE DIGEST PR'S TITLE CARRIES THE DECISION (#9713). Eric merges the digest daily, often from a
// phone notification, and its title used to be the date alone. These pin the acceptance lines:
// the title names the Needs-you count (or "nothing needs you") and the top headline within 72
// characters, and the body's first line repeats the count with the first ask.

const digest = (needsYou: string, headlines: string) => `# Digest — 2026-12-19

**Period:** 2026-12-18 → 2026-12-19 · **Landed:** 24 PRs · **Trigger:** threshold

## Needs you

${needsYou}

## Headlines

${headlines}

## Noise absorbed

- 6 structural PRs auto-merged
`;

const TWO_ASKS = `1. **Merge platter PR #8954.** It is held, green and clean.
   - Its one item installs flyctl from the cache.
2. **Answer the Decisions page, #7944, in one reply**, like \`1 retry 2 retry\`.

Gist: one merge and one reply clear the list.`;

const HEADLINES = `- **Earnings edition down five nights running, its repair still unowned.** See the caution.
- **Governed cycle 29 landed** (#9673): dead code 393 → 388.
- This week so far (2026-W51, partial): 202 PRs merged.`;

describe("needsYouItems — the count is the numbered items under Needs you", () => {
  it("counts top-level numbered items, never their sub-bullets or the gist", () => {
    expect(needsYouItems(digest(TWO_ASKS, HEADLINES))).toEqual([
      "Merge platter PR #8954",
      "Answer the Decisions page, #7944, in one reply",
    ]);
  });

  it("reads the template's empty `1.` as no item", () => {
    expect(needsYouItems(digest("1.", HEADLINES))).toEqual([]);
  });

  it("strips links and code marks from an item without a bold lead", () => {
    expect(needsYouItems(digest("1. Run `scan` from [Actions](https://x).", HEADLINES))).toEqual([
      "Run scan from Actions",
    ]);
  });
});

describe("topHeadline — the first headline bullet, as plain words", () => {
  it("takes the bold lead of the first bullet", () => {
    expect(topHeadline(digest(TWO_ASKS, HEADLINES))).toBe(
      "Earnings edition down five nights running, its repair still unowned",
    );
  });

  it("skips the week-so-far metric line, and reads none as null", () => {
    expect(topHeadline(digest(TWO_ASKS, "- This week so far (2026-W51, partial): 2 PRs"))).toBe(
      null,
    );
  });
});

describe("digestTitle — the PR title", () => {
  it("names the ask count and the top headline, cut on a whole word, within 72 characters", () => {
    const title = digestTitle(digest(TWO_ASKS, HEADLINES), "2026-12-19");
    expect(title).toBe("docs(digest): 12-19, 2 asks need you, Earnings edition down five nights…");
    expect(title.length).toBeLessThanOrEqual(TITLE_MAX);
  });

  it('says "nothing needs you" when the list is empty, and keeps a short headline whole', () => {
    expect(digestTitle(digest("1.", "- **Research quiet.**"), "2026-12-20")).toBe(
      "docs(digest): 12-20, nothing needs you, Research quiet",
    );
  });

  it("uses the singular for one ask", () => {
    expect(asksPhrase(1)).toBe("1 ask needs you");
    expect(asksPhrase(3)).toBe("3 asks need you");
  });

  it("drops the headline when there is none rather than inventing one", () => {
    expect(digestTitle(digest(TWO_ASKS, ""), "2026-12-19")).toBe(
      "docs(digest): 12-19, 2 asks need you",
    );
  });

  it("never exceeds the limit, even on one unbroken headline word", () => {
    const title = digestTitle(digest(TWO_ASKS, `- ${"x".repeat(200)}`), "2026-12-19");
    expect(title.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(title.endsWith("…")).toBe(true);
  });
});

describe("digestLead — the body's first line", () => {
  it("repeats the count with the first ask", () => {
    expect(digestLead(digest(TWO_ASKS, HEADLINES))).toBe(
      "**2 asks need you.** First: Merge platter PR #8954.",
    );
  });

  it("says nothing needs him when the list is empty", () => {
    expect(digestLead(digest("1.", HEADLINES))).toBe("**Nothing needs you.**");
  });
});

describe("checkDigestPr — the gate ship.sh open runs on a digest PR", () => {
  const text = digest(TWO_ASKS, HEADLINES);
  const title = "docs(digest): 12-19, 2 asks need you, Earnings edition down five nights…";
  const body = "**2 asks need you.** First: Merge platter PR #8954.\n\n## The picture\n";

  it("passes the generated title and lead", () => {
    expect(checkDigestPr({ title, body, text, date: "2026-12-19" })).toEqual([]);
  });

  it("fails the date-only title this issue was filed about, naming the one to use", () => {
    const problems = checkDigestPr({
      title: "docs(digest): 2026-12-19",
      body,
      text,
      date: "2026-12-19",
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(title);
  });

  it("fails a body that opens on anything but the lead", () => {
    const problems = checkDigestPr({
      title,
      body: "## The picture\n\nPicture: waived",
      text,
      date: "2026-12-19",
    });
    expect(problems).toEqual([
      'body\'s first line is "## The picture"; it must be "**2 asks need you.** First: Merge platter PR #8954."',
    ]);
  });
});

describe("the CLI", () => {
  const dir = mkdtempSync(join(tmpdir(), "digest-title-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const run = (...args: string[]) =>
    spawnSync(process.execPath, ["scripts/digest-title.mjs", ...args], { encoding: "utf8" });

  it("prints the title, and the lead under --lead, from the file's own date", () => {
    const file = join(dir, "2026-12-19.md");
    writeFileSync(file, digest(TWO_ASKS, HEADLINES));
    expect(run(file).stdout.trim()).toBe(
      "docs(digest): 12-19, 2 asks need you, Earnings edition down five nights…",
    );
    expect(run("--lead", file).stdout.trim()).toBe(
      "**2 asks need you.** First: Merge platter PR #8954.",
    );
  });

  it("--check exits 0 on a match and 1 on a hand-written title", () => {
    const file = join(dir, "2026-12-19.md");
    const bodyFile = join(dir, "body.md");
    writeFileSync(file, digest(TWO_ASKS, HEADLINES));
    writeFileSync(
      bodyFile,
      "**2 asks need you.** First: Merge platter PR #8954.\n\n## The picture\n",
    );
    const good = "docs(digest): 12-19, 2 asks need you, Earnings edition down five nights…";
    expect(run("--check", good, "--body-file", bodyFile, file).status).toBe(0);
    const bad = run("--check", "docs(digest): 2026-12-19", "--body-file", bodyFile, file);
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain(good);
  });

  it("refuses a file that is not named by its date", () => {
    const file = join(dir, "notes.md");
    writeFileSync(file, digest(TWO_ASKS, HEADLINES));
    const r = run(file);
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/not a docs\/digests\/YYYY-MM-DD\.md file/);
  });
});
