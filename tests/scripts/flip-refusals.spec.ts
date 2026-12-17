import { readFileSync } from "node:fs";
import { describe, expect, it } from "@rstest/core";
import {
  recentlyRefused,
  refusalRows,
  // @ts-expect-error plain .mjs script, no declarations
} from "../../scripts/flip-refusals.mjs";

// #7440. A judge or verifier that does not return (a usage limit, a rate limit, a timeout) comes
// back from the flip as `notClear` / `refuted` with an outage line, not a judgment. Recording those
// as refusals hid every issue in an outage run from flip-due for 7 days, so a starved queue read
// "no unready feedback issue is worth judging" because of an outage. These pin the fix: an entry
// nobody judged is not a refusal; an entry somebody did judge still is.

const AT = "2026-11-10T12:00:00Z";
const LATER = Date.parse(AT) + 3_600_000;

describe("the refusal record skips what no agent judged", () => {
  it("records nothing for a run where every judge and verifier failed to return", () => {
    const result = {
      survivors: [],
      notClear: [101, 102, 103].map((issue) => ({ issue, failed: ["judge did not return"] })),
      refuted: [104, 105, 106].map((issue) => ({
        issue,
        title: `t${issue}`,
        verifiers: ["envelope — verifier did not return", "thread — verifier did not return"],
      })),
    };
    const rows = refusalRows(result, AT);
    expect(rows).toEqual([]);
    const body = rows.map((r: unknown) => JSON.stringify(r)).join("\n");
    expect([...recentlyRefused(body, LATER)]).toEqual([]);
  });

  it("skips a refuted entry when either verifier did not return", () => {
    const result = {
      refuted: [
        {
          issue: 7,
          verifiers: [
            "envelope — traced 3 paths, none protected",
            "thread — verifier did not return",
          ],
        },
      ],
    };
    expect(refusalRows(result, AT)).toEqual([]);
  });

  it("still records a refusal that agents actually made", () => {
    const result = {
      notClear: [{ issue: 8, failed: ["size: L, three PRs"] }],
      refuted: [
        {
          issue: 9,
          verifiers: [
            "envelope — scripts/x.mjs is protected",
            "thread — read 2 comments; no open fork",
          ],
        },
      ],
    };
    expect(refusalRows(result, AT)).toEqual([
      { at: AT, issue: 9, kind: "refuted" },
      { at: AT, issue: 8, kind: "notClear" },
    ]);
  });

  it("records a not-clear entry whose judge returned and failed a check", () => {
    const result = { notClear: [{ issue: 10, failed: ["criteria: none", "state: closed"] }] };
    expect(refusalRows(result, AT)).toEqual([{ at: AT, issue: 10, kind: "notClear" }]);
  });

  it("matches the outage lines both producers actually write", () => {
    // The filter matches by text; if either producer rewords its marker, this goes red first.
    for (const path of [
      ".claude/workflows/clear-path-flip.js",
      "scripts/moneypenny/triage-assess.mjs",
    ]) {
      const src = readFileSync(path, "utf8");
      expect(src).toContain("verifier did not return");
    }
    expect(readFileSync(".claude/workflows/clear-path-flip.js", "utf8")).toContain(
      "failed: ['judge did not return']",
    );
  });
});
