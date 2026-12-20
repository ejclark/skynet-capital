import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  diagnoseStall,
  diagnosisLines,
  EXECUTION_FILE,
  readExecutionOutput,
} from "../../../scripts/moneypenny/stall-diagnosis.mjs";

// #9714 slice 3: a second silent stall used to land on Eric's Decisions page as a bare "retry or
// close?" with no diagnosis (#9526, #9527 on 2026-12-16). The session's output file says why.

const stream = (...messages: Record<string, unknown>[]) => JSON.stringify(messages);
const result = (r: Record<string, unknown>) => stream({ type: "system" }, { type: "result", ...r });

describe("diagnoseStall — why the session went silent", () => {
  it("no output at all: no session ran, and waiting fixes that, so it retries", () => {
    expect(diagnoseStall("")).toMatchObject({ cause: "not-run", act: "retry" });
    expect(diagnoseStall("   \n")).toMatchObject({ cause: "not-run" });
  });

  it("a rejected usage window is a limit, and retries", () => {
    const text = stream(
      { type: "rate_limit_event", rate_limit_info: { status: "rejected" } },
      { type: "result", subtype: "success", is_error: true, num_turns: 25 },
    );
    expect(diagnoseStall(text)).toMatchObject({ cause: "limit", act: "retry" });
  });

  it("a 429 on the result envelope is a limit too", () => {
    const text = result({ subtype: "success", is_error: true, api_error_status: 429 });
    expect(diagnoseStall(text).cause).toBe("limit");
  });

  it("running out of turns hands off: the ask is bigger than one unattended run", () => {
    const d = diagnoseStall(result({ subtype: "error_max_turns", is_error: false, num_turns: 80 }));
    expect(d).toMatchObject({ cause: "turns", act: "session" });
    expect(d.evidence[0]).toContain("80 turns");
  });

  it("an error the session never posted hands off", () => {
    const d = diagnoseStall(result({ subtype: "error_during_execution", is_error: true }));
    expect(d).toMatchObject({ cause: "error", act: "session" });
    expect(diagnoseStall(stream({ type: "assistant" })).cause).toBe("error");
  });

  it("a clean finish with no ending is quiet, hands off, and keeps its last words", () => {
    const d = diagnoseStall(
      result({ subtype: "success", is_error: false, total_cost_usd: 0.37, result: "All done." }),
    );
    expect(d).toMatchObject({ cause: "quiet", act: "session", words: "All done." });
    expect(d.evidence[0]).toContain("$0.37");
  });

  it("reads JSON lines as well as the action's JSON array", () => {
    const lines = [
      JSON.stringify({ type: "system" }),
      JSON.stringify({ type: "result", subtype: "error_max_turns" }),
    ].join("\n");
    expect(diagnoseStall(lines).cause).toBe("turns");
  });

  it("only a second stall may retry: from the third on, every cause hands off", () => {
    expect(diagnoseStall("", { earlier: 1 }).act).toBe("retry");
    expect(diagnoseStall("", { earlier: 2 }).act).toBe("session");
  });

  it("makes the session's last words safe to post: no live mention, no fence, clipped", () => {
    const words = `@ejclark see \`\`\`code\`\`\` ${"x".repeat(600)}`;
    const d = diagnoseStall(result({ subtype: "success", result: words }));
    expect(d.words).not.toMatch(/@ejclark/);
    expect(d.words).not.toContain("`");
    expect(d.words.length).toBeLessThanOrEqual(400);
  });
});

describe("diagnosisLines — the comment's diagnosis block", () => {
  it("names the cause and the act, and folds the evidence", () => {
    const text = diagnosisLines(
      diagnoseStall(result({ subtype: "success", result: "ok" })),
      9,
    ).join("\n");
    expect(text).toContain("**Diagnosis:**");
    expect(text).toContain("needs-session");
    expect(text).toContain("<details>");
    expect(text).not.toContain("needs-eric");
  });

  it("a retry names the lease it waits on", () => {
    expect(diagnosisLines(diagnoseStall(""), 9).join("\n")).toContain("claim/feedback-9");
  });
});

describe("readExecutionOutput — a missing file is no output, never a throw", () => {
  it("reads the file in the given dir, and '' without one", () => {
    const dir = mkdtempSync(join(tmpdir(), "exec-"));
    expect(readExecutionOutput(dir)).toBe("");
    writeFileSync(join(dir, EXECUTION_FILE), "[]");
    expect(readExecutionOutput(dir)).toBe("[]");
    expect(readExecutionOutput("")).toBe("");
  });
});
