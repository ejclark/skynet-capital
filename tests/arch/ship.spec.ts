import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../support/ship-run.js";

// A pipe into a quiet grep under pipefail: grep exits on its match, the writer takes SIGPIPE, and the
// pipeline reports 141, so the match reads as a miss. It races on output size and load, so a passing
// run proves little, and this reads the source instead. Here-strings have no pipeline to signal.
const PIPED_QUIET_GREP =
  /(?<!\|)\|&?\s*(?:\w+=\S*\s+)*[ef]?grep\s+(?:-\S+\s+)*(?:-[a-zA-Z]*q[a-zA-Z]*|--quiet)\b/;
const ALLOW_MARKER = "pipefail-grep-ok:";

function pipedQuietGreps(source: string) {
  if (!/^\s*set\s.*-[a-zA-Z]*o\s+pipefail/m.test(source)) return [];
  return source
    .replace(/(?<!\|)(\|&?)[ \t]*\\?\n\s*/g, "$1 ") // a pipe that ends a line continues on the next
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => !line.startsWith("#"))
    .filter((line) => !line.includes(ALLOW_MARKER))
    .filter((line) => PIPED_QUIET_GREP.test(line));
}

describe("no pipe into a quiet grep under pipefail", () => {
  const under = (line: string) => `#!/usr/bin/env bash\nset -euo pipefail\n${line}\n`;

  it.each([
    'git log --format=%b | grep -qxF "x" || exit 1',
    "git diff --name-only | grep -qvE '^docs/'",
    "a | grep -E -q x",
    "a | grep --quiet x",
    "a |& grep -q x",
    "a | egrep -q x",
    "a | LC_ALL=C grep -q x",
  ])("flags %s", (line) => {
    expect(pipedQuietGreps(under(line))).toEqual([line]);
  });

  it("flags a pipe that ends the line before the grep", () => {
    expect(pipedQuietGreps(under("a |\n  grep -q x"))).toHaveLength(1);
    expect(pipedQuietGreps(under("a | \\\n  grep -q x"))).toHaveLength(1);
  });

  it("reads a script that sets pipefail apart from its other flags", () => {
    const body = "a | grep -q x\n";
    expect(pipedQuietGreps(`set -eu -o pipefail\n${body}`)).toHaveLength(1);
    expect(pipedQuietGreps(`set -o errexit -o pipefail\n${body}`)).toHaveLength(1);
  });

  it.each([
    'grep -q "x" <<<"$y"',
    'a || grep -q "x" <<<"$y"',
    "a | grep x > /dev/null",
    "# never `printf | grep -q` here",
    "a | grep -q x # pipefail-grep-ok: the writer has finished by the time grep can match",
  ])("leaves %s alone", (line) => {
    expect(pipedQuietGreps(under(line))).toEqual([]);
  });

  it("leaves a script without pipefail alone", () => {
    expect(pipedQuietGreps("#!/usr/bin/env bash\na | grep -q x\n")).toEqual([]);
  });

  it("holds for every script", () => {
    const scripts = readdirSync("scripts", { recursive: true, encoding: "utf8" })
      .filter((path) => path.endsWith(".sh"))
      .map((path) => `scripts/${path}`);
    const flagged = scripts.filter(
      (path) => pipedQuietGreps(readFileSync(path, "utf8")).length > 0,
    );
    expect(flagged).toEqual([]);
  });
});

describe("ship open — the PR-title contract", () => {
  it("refuses a title commitlint would reject in CI, before anything is pushed", () => {
    const long = `fix(eyes): ${"a long title that runs past the hundred-character cap ".repeat(2)}`;
    const { code, stderr } = run(["open", long]);
    expect(code).toBe(1);
    expect(stderr).toContain("PR TITLE fails commitlint");
  });
});

describe("ship open — the PR-description contract", () => {
  it("refuses to open a PR with no --body-file", () => {
    const { code, stderr } = run(["open", "test: no body"]);
    expect(code).toBe(1);
    expect(stderr).toContain("--body-file is required");
  });

  it("refuses an EMPTY body file — a blank document is no document", () => {
    const dir = mkdtempSync(join(tmpdir(), "ship-spec-"));
    const empty = join(dir, "empty.md");
    writeFileSync(empty, "");
    const { code, stderr } = run(["open", "test: empty body", "--body-file", empty]);
    rmSync(dir, { recursive: true, force: true });
    expect(code).toBe(1);
    expect(stderr).toContain("--body-file is required");
  });
});

// The picture/format contract (2026-08-20 hat-team research): comment-only format rules decay
// (fridge rule: 4/126 bodies), machine-checked ones hold. `checkbody` is the pure linter cmd_open
// runs before verify/push — existence and honesty gated, taste left to docs/PICTURES.md. The
// waiver line is first-class: an honest skip beats a decorative diagram on a typo fix.
describe("ship checkbody — the picture/format contract", () => {
  let dir: string;
  const body = (content: string) => {
    const f = join(dir, `${Math.random().toString(36).slice(2)}.md`);
    writeFileSync(f, content);
    return f;
  };
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "ship-checkbody-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const PIC_MERMAID = [
    "## The picture",
    "",
    "```mermaid",
    "flowchart LR",
    "    a[form] --> b[issue]",
    "```",
    "",
    "_Caption — feedback flow, from the routing design_",
    "",
  ].join("\n");

  it("passes a captioned stable-type mermaid picture", () => {
    const { code } = run(["checkbody", body(`${PIC_MERMAID}\n## Summary\n\n- adds the thing\n`)]);
    expect(code).toBe(0);
  });

  // A pipe into `grep -q` is a trap under `set -o pipefail`: grep exits the instant it matches,
  // the writer takes SIGPIPE, and the pipeline reports 141 — so a body that DID match gets failed,
  // with a message accusing it of the opposite. It only bites once the picture section exceeds the
  // ~64KB pipe buffer, which is why it survived hundreds of small-fixture runs. The fix is a
  // here-string (no pipeline, nothing to signal); this pins it at a size that reproduced 5/5.
  it("passes a long picture section — no SIGPIPE false-negative on a body over the pipe buffer", () => {
    const filler = Array.from(
      { length: 2000 },
      (_, i) => `Filler line ${i} that pushes the picture section past the pipe buffer.`,
    ).join("\n");
    const long = `${PIC_MERMAID}${filler}\n\n## Summary\n\n- adds the thing\n`;
    expect(long.length).toBeGreaterThan(65536);
    const { code, stderr } = run(["checkbody", body(long)]);
    expect(stderr).not.toContain("neither media nor a waiver");
    expect(code).toBe(0);
  });

  // #9711: 161 of 185 merged PRs opened their preview with "## The picture / Picture: waived — …".
  // WHEN a PR waives the picture, the body SHALL NOT carry the heading or the waiver line, and its
  // first line SHALL say what changed. WHEN it is a change members can see, a picture is required.
  describe("a waived picture is left out (#9711)", () => {
    const WAIVER = "## The picture\n\nPicture: waived — pure docs, no behavior change\n\n";
    const SUMMARY = "## Summary\n\n- fixes a typo\n";

    it("passes a body with no picture section that opens with its Summary", () => {
      expect(run(["checkbody", body(SUMMARY)]).code).toBe(0);
    });

    it("refuses a written waiver, pointing at the fix", () => {
      const { code, stderr } = run(["checkbody", body(`${WAIVER}${SUMMARY}`)]);
      expect(code).toBe(1);
      expect(stderr).toContain("left out, not written");
    });

    it("refuses a picture-less body whose first line is another heading", () => {
      const { code, stderr } = run(["checkbody", body("## Why\n\nbecause\n\n" + SUMMARY)]);
      expect(code).toBe(1);
      expect(stderr).toContain("opens with what changed");
    });

    it("skips the template's leading comment when finding the first line", () => {
      expect(run(["checkbody", body(`<!--\nA PR is a document.\n-->\n\n${SUMMARY}`)]).code).toBe(0);
    });

    it("dropwaiver removes a waiver-only section, and the result passes", () => {
      const { stdout, code } = run(["dropwaiver", body(`${WAIVER}${SUMMARY}`)]);
      expect(code).toBe(0);
      expect(stdout).toBe(SUMMARY);
      expect(run(["checkbody", body(stdout)]).code).toBe(0);
    });

    it("dropwaiver also removes the template's comment and empty caption inside the section", () => {
      const withComment = `## The picture\n\n<!-- FIRST\nmore -->\n\nPicture: waived — chore\n\n_Caption —_\n\n${SUMMARY}`;
      expect(run(["dropwaiver", body(withComment)]).stdout).toBe(SUMMARY);
    });

    it("dropwaiver leaves a real picture alone", () => {
      const pic = `${PIC_MERMAID}\n${SUMMARY}`;
      expect(run(["dropwaiver", body(pic)]).stdout).toBe(pic);
    });

    describe("a change members can see (--visible)", () => {
      it("refuses a body with no picture section", () => {
        const { code, stderr } = run(["checkbody", body(SUMMARY), "--visible"]);
        expect(code).toBe(1);
        expect(stderr).toContain("change members can see");
      });

      it("refuses a waiver", () => {
        const { code, stderr } = run(["checkbody", body(`${WAIVER}${SUMMARY}`), "--visible"]);
        expect(code).toBe(1);
        expect(stderr).toContain("cannot be waived");
      });

      it("passes a captioned picture", () => {
        expect(run(["checkbody", body(`${PIC_MERMAID}\n${SUMMARY}`), "--visible"]).code).toBe(0);
      });
    });
  });

  // #4509: #4496's Follow-ups bullet "#4315 — … Closes #3811." described a later PR, and GitHub
  // closed live plan #3811 on merge — a keyword closes its issue wherever it sits in the body.
  describe("closing keywords (#4509)", () => {
    it("refuses a closing keyword below the fold, naming the line", () => {
      const { code, stderr } = run([
        "checkbody",
        body(
          `## Summary\n\n- Part of #3811 · Closes #4312\n\n<details>\n\n### Follow-ups\n\n- #4315 — the Coverage section. Closes #3811.\n</details>\n`,
        ),
      ]);
      expect(code).toBe(1);
      expect(stderr).toContain("closing keyword outside the Summary");
      expect(stderr).toContain("line 9: - #4315");
    });

    it("refuses an issue that is both `Part of` and closed", () => {
      const { code, stderr } = run([
        "checkbody",
        body(`## Summary\n\n- Part of #3811\n- fixes: #3811\n`),
      ]);
      expect(code).toBe(1);
      expect(stderr).toContain("both 'Part of' and closed");
    });

    it("passes keywords in Summary bullets, and the syntax quoted with a placeholder anywhere", () => {
      const { code } = run([
        "checkbody",
        body(
          `## Summary\n\n- Closes #4509 · Part of #3811\n\n<details>\n\n- write \`Closes #N\` in a Summary bullet\n\n\`\`\`\nResolves #<n>\n\`\`\`\n</details>\n`,
        ),
      ]);
      expect(code).toBe(0);
    });

    // #8370: #8310's Follow-ups line quoted "(writes `Closes #8256` when …)". Markdown links no
    // code span, but the squash commit message is plain text — GitHub closed #8256 from the commit
    // two seconds after merge, with slice 2 unbuilt. Code spans and fences protect nothing.
    it.each([
      ["inline code", "- the script writes `Closes #8256` when every row is answered\n"],
      ["a fenced block", "```\nResolves #8256\n```\n"],
    ])("refuses a real issue number quoted in %s below the fold (#8370)", (_, quoted) => {
      const { code, stderr } = run([
        "checkbody",
        body(
          `## Summary\n\n- Part of #8256 (slice 1 of 2)\n\n<details>\n\n### Follow-ups\n\n${quoted}</details>\n`,
        ),
      ]);
      expect(code).toBe(1);
      expect(stderr).toContain("closing keyword outside the Summary");
    });

    it("refuses `Part of #n` beside a code-quoted `Closes #n` in the Summary (#8370)", () => {
      const { code, stderr } = run([
        "checkbody",
        body(`## Summary\n\n- Part of #8256 · writes \`Closes #8256\` later\n`),
      ]);
      expect(code).toBe(1);
      expect(stderr).toContain("both 'Part of' and closed");
    });
  });

  it("accepts a captioned before/after table — the picture PICTURES.md prescribes for config", () => {
    // The gate used to demand an image or a mermaid, so a config change with the right picture had
    // to add a decorative diagram to pass. That is the waiver doctrine inverted (2026-08-22).
    const table = [
      "## The picture",
      "",
      "| | before | after |",
      "|---|---|---|",
      "| `workflows:` filter | absent | names + paths |",
      "",
      "_Caption — the trigger block, before and after this change._",
      "",
      "## Summary",
      "",
      "- restores the filter",
      "",
    ].join("\n");

    const { code } = run(["checkbody", body(table)]);
    expect(code).toBe(0);
  });

  it("refuses a picture section with no media in it", () => {
    const { code, stderr } = run([
      "checkbody",
      body("## The picture\n\nwords about a picture\n\n## Summary\n\n- does stuff\n"),
    ]);
    expect(code).toBe(1);
    expect(stderr).toContain("delete the section");
  });

  it("refuses media without a filled caption — the template placeholder does not count", () => {
    const noCaption = PIC_MERMAID.replace(
      "_Caption — feedback flow, from the routing design_",
      "_Caption —_",
    );
    const { code, stderr } = run([
      "checkbody",
      body(`${noCaption}\n## Summary\n\n- adds the thing\n`),
    ]);
    expect(code).toBe(1);
    expect(stderr).toContain("caption");
  });

  it("refuses mermaid types off the stable allowlist (journey is a UX chart)", () => {
    const { code, stderr } = run([
      "checkbody",
      body(
        "## The picture\n\n```mermaid\njourney\n    title day\n```\n\n_Caption — a chart_\n\n## Summary\n\n- x\n",
      ),
    ]);
    expect(code).toBe(1);
    expect(stderr).toContain("journey");
  });

  it("accepts a gitGraph picture — GitHub has drawn it for years; the parser is the gate, not a type list", () => {
    const pic = [
      "## The picture",
      "",
      "```mermaid",
      "gitGraph",
      '    commit id: "main"',
      "    branch item-1",
      '    commit id: "fix a"',
      "    checkout main",
      "    merge item-1",
      "```",
      "",
      "_Caption — the platter's merge order, drawn from scripts/ship.sh platter_",
      "",
    ].join("\n");
    const { code, stderr } = run(["checkbody", body(`${pic}\n## Summary\n\n- boards one item\n`)]);
    expect(stderr).toBe("");
    expect(code).toBe(0);
  });

  it("refuses a mermaid picture that will not parse — a syntax error is the opening frame", () => {
    const { code, stderr } = run([
      "checkbody",
      body(
        "## The picture\n\n```mermaid\nflowchart LR\n    A[foo(bar)] --> B\n```\n\n_Caption — a chart_\n\n## Summary\n\n- x\n",
      ),
    ]);
    expect(code).toBe(1);
    expect(stderr).toContain("will not render on GitHub");
    expect(stderr).toContain("Parse error");
  });

  it("refuses branch-form raw.githubusercontent URLs — they 404 at squash-merge (PR #446)", () => {
    const { code, stderr } = run([
      "checkbody",
      body(
        '## The picture\n\n<img src="https://raw.githubusercontent.com/o/r/my-branch/docs/shots/pr-9/x.jpg">\n\n_Caption — before/after of /login_\n\n## Summary\n\n- x\n',
      ),
    ]);
    expect(code).toBe(1);
    expect(stderr).toContain("SHA-pinned");
  });

  it("accepts SHA-pinned raw URLs", () => {
    const sha = "a".repeat(40);
    const { code } = run([
      "checkbody",
      body(
        `## The picture\n\n<img src="https://raw.githubusercontent.com/o/r/${sha}/docs/shots/pr-9/x.jpg">\n\n_Caption — before/after of /login, npm run shoot:login_\n\n## Summary\n\n- x\n`,
      ),
    ]);
    expect(code).toBe(0);
  });

  // `ship open` pins docs/shots/ URLs to HEAD before checkbody runs. The ref group once matched a
  // single path segment, so a slashed branch (feat/x) slipped through unpinned and `open` refused
  // its own body (#4193, hit on #4192). The pin must cover every ref shape a branch can take.
  describe("pinshots — the auto-pin `ship open` applies before checkbody", () => {
    const sha = "b".repeat(40);
    const shot = (ref: string) =>
      `## The picture\n\n<img src="https://raw.githubusercontent.com/o/r/${ref}/docs/shots/pr-9/x.jpg">\n\n_Caption — before/after of /login, npm run shoot:login_\n\n## Summary\n\n- x\n`;
    const pin = (content: string) => run(["pinshots", body(content), sha]);

    it.each(["my-branch", "feat/3665-account-playbook-metrics", "a/b/c"])(
      "pins a %s ref to the HEAD SHA, and the result passes checkbody",
      (ref) => {
        const { code, stdout } = pin(shot(ref));
        expect(code).toBe(0);
        expect(stdout).toContain(`raw.githubusercontent.com/o/r/${sha}/docs/shots/pr-9/x.jpg`);
        expect(stdout).not.toContain(ref);
        expect(run(["checkbody", body(stdout)]).code).toBe(0);
      },
    );

    it("passes an already-pinned 40-hex SHA through untouched", () => {
      const already = "c".repeat(40);
      expect(pin(shot(already)).stdout).toBe(shot(already));
    });

    it("pins each URL on its own — two shots on one line never merge into one match", () => {
      const line = `![a](https://raw.githubusercontent.com/o/r/feat/x/docs/shots/a.jpg) ![b](https://raw.githubusercontent.com/o/r/feat/x/docs/shots/b.jpg)`;
      const { stdout } = pin(line);
      expect(stdout).toBe(line.replaceAll("feat/x", sha));
    });
  });

  it("refuses Summary bullets over 120 chars — one short line each (Eric, 2026-08-19)", () => {
    const long = `- ${"narrates every mechanical step ".repeat(5)}`;
    const { code, stderr } = run([
      "checkbody",
      body(`## Summary\n\n${long}\n`),
    ]);
    expect(code).toBe(1);
    expect(stderr).toContain("120");
  });
});

/**
 * `checkarm` — the merge-policy carve-out as an exit code rather than as a thing to remember.
 *
 * On 2026-08-26 a session read ship.sh's own carve-out header, ran `envelope-scan --check`, saw
 * `option-ticket.ts` come back protected, and armed auto-merge anyway by reasoning from the prose
 * class names ("workflow files, credentials, spend, outward-facing") instead of the answer it had
 * just been handed. Every ingredient of the correct decision was present and the decision was
 * still wrong, which is what makes a prose rule the wrong instrument here.
 */
describe("ship checkarm — the irreversible class never auto-merges", () => {
  it("refuses a diff touching a protected path, and names the path and the reason", () => {
    const { code, stderr } = run(["checkarm", "src/server/account-identity-gate.ts"]);

    expect(code).toBe(5);
    expect(stderr).toContain("REFUSED");
    expect(stderr).toContain("src/server/account-identity-gate.ts");
    expect(stderr).toContain("usable client");
  });

  it("still refuses when the protected path is buried among unprotected ones", () => {
    // The realistic shape: one line moved in a protected file, inside a large clean diff.
    const { code } = run([
      "checkarm",
      "src/trading/draft-order.ts",
      "tests/trading/draft-order.spec.ts",
      "src/server/account-identity-gate.ts",
      "docs/LESSONS.md",
    ]);

    expect(code).toBe(5);
  });

  it("clears a diff with nothing protected in it", () => {
    const { code, stdout } = run([
      "checkarm",
      "src/trading/draft-order.ts",
      "tests/trading/draft-order.spec.ts",
    ]);

    expect(code).toBe(0);
    expect(stdout).toContain("auto-merge may arm");
  });

  it("still refuses when a file named --base sits right before the protected path", () => {
    // `ship automerge` passes the PR's own file names here, so a name must never read as a flag.
    const { code, stderr } = run(["checkarm", "--base", "src/server/account-identity-gate.ts"]);

    expect(code).toBe(5);
    expect(stderr).toContain("src/server/account-identity-gate.ts");
  });

  it("refuses to answer at all with no paths, rather than clearing an empty question", () => {
    // An empty argument list must never read as "nothing protected".
    expect(run(["checkarm"]).code).toBe(1);
  });
});

/**
 * ARMING MUST NOT LIE (2026-08-26).
 *
 * `cmd_automerge` decided success by the ABSENCE of an `"errors"` array. GitHub has two failure
 * shapes: a GraphQL-level one carrying `errors`, and an HTTP-level one — rate limit, bad token,
 * abuse block — carrying a bare `{"message": ...}` and no `errors` key at all. The second sailed
 * through, so the script printed "auto-merge armed on #N" over a PR that was never armed.
 *
 * Caught live on #659: `ship.sh automerge` reported success, and the PR read back `auto_merge:
 * null` seconds later. Same defect class as the rest of that day's findings — a check validating
 * the wrong artefact reports success forever — and the most expensive one, because a falsely-armed
 * PR looks handled and simply never merges.
 */
const classify = (body: string): string =>
  execFileSync(
    "bash",
    [
      "-c",
      // The predicate verbatim from cmd_automerge, so the spec cannot drift from the script.
      'gql="$1"; if grep -q \'"errors"\' <<<"$gql" || grep -q \'"message"\' <<<"$gql"; then echo failure; else echo success; fi',
      "_",
      body,
    ],
    { encoding: "utf8" },
  ).trim();

describe("ship automerge — an arm that failed never reports success", () => {
  it("treats a rate-limited arm as a failure, not a silent pass", () => {
    expect(
      classify(
        '{"message":"API rate limit exceeded for user ID 3472134.","documentation_url":"x"}',
      ),
    ).toBe("failure");
  });

  it("still catches the GraphQL-level shape it always caught", () => {
    expect(classify('{"errors":[{"message":"Pull request is in clean status"}]}')).toBe("failure");
  });

  it("lets a real success through", () => {
    expect(classify('{"data":{"enablePullRequestAutoMerge":{"pullRequest":{"number":659}}}}')).toBe(
      "success",
    );
  });
});
