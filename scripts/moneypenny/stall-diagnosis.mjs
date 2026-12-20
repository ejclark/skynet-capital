// WHY A FEEDBACK BUILD WENT SILENT, READ FROM THE SESSION'S OWN OUTPUT (#9714 slice 3). Before this,
// a second silent stall put a bare "retry or close?" on Eric's Decisions page: #9526 and #9527 sat
// there with the predicted pick "retry, medium" and no diagnosis (2026-12-16 digest), and on #7944
// six of eleven asks were that same shape. The guard said it could not tell why the session stopped
// ("claude-code-action hides the session's own reasoning"), but the action leaves the whole message
// stream in `claude-execution-output.json` in the same job, and the guard step runs in that job.
// Reading it is free (CLAUDE.md → Free diagnostics before gated ones): no tap, no rerun.
//
// THE CALL THIS MODULE MAKES. A cause the lane can fix by waiting (a usage limit closed the window,
// or no session ran at all) is retried, once more. Anything else (the session ran out of turns,
// errored, or finished without posting) is handed to an interactive session with `needs-session`,
// which `/work-issues` pulls and the digest lists under "needs a session". Neither ending asks Eric:
// a stall is a lane fault, and retry-or-close was never a decision only he could make. A third
// stall always hands off, whatever its cause, so the retry can never loop.
//
// Pure except `readExecutionOutput`, which only reads a file and never throws.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { limitRejected } from "./repair.mjs";

/** The file claude-code-action writes in the job's temp dir (the quota step reads the same one). */
export const EXECUTION_FILE = "claude-execution-output.json";

/** The session's output as text, or "" when the file is missing (the build step never ran). */
export function readExecutionOutput(dir = process.env.RUNNER_TEMP) {
  if (!dir) return "";
  try {
    return readFileSync(join(dir, EXECUTION_FILE), "utf8");
  } catch {
    return "";
  }
}

/** The messages in the file: a JSON array (the action's shape), one object, or JSON lines. */
function messagesOf(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return raw.split("\n").flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
  }
}

/**
 * The session's last words, made safe to post on a public issue: one paragraph, no code fences or
 * backticks that could break the comment, no live @mention, clipped.
 */
function lastWords(text, max = 400) {
  const flat = String(text ?? "")
    .replace(/`+/g, "'")
    .replace(/@(?=\w)/g, "@​")
    .replace(/\s+/g, " ")
    .trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/**
 * Diagnose a silent stall from the session's output text. `earlier` is how many stalls this guard
 * caught on the issue before this one (`priorStallRuns(...).length`); only a second stall (one
 * earlier) may retry.
 *
 * @returns {{ cause: "not-run"|"limit"|"turns"|"error"|"quiet", why: string,
 *   evidence: string[], words: string, act: "retry"|"session" }}
 */
export function diagnoseStall(text, { earlier = 1 } = {}) {
  const messages = messagesOf(text);
  const result = messages.findLast((m) => m?.type === "result") ?? null;
  const evidence = [];
  if (result) {
    const turns = Number.isFinite(result.num_turns) ? `${result.num_turns} turns` : null;
    const cost = Number.isFinite(result.total_cost_usd)
      ? `$${result.total_cost_usd.toFixed(2)}`
      : null;
    evidence.push(
      [`result \`${result.subtype ?? "unknown"}\``, turns, cost, `is_error: ${!!result.is_error}`]
        .filter(Boolean)
        .join(", "),
    );
  }
  const words = lastWords(result?.result);
  const diagnosis = (cause, why, transient) => ({
    cause,
    why,
    evidence,
    words,
    // One retry per issue after the first (#9091's), and only for a cause waiting can fix.
    act: transient && earlier <= 1 ? "retry" : "session",
  });
  if (!messages.length) {
    return diagnosis(
      "not-run",
      "the build step left no session output, so no session ran (the lane's token gate was off, or the step was skipped)",
      true,
    );
  }
  if (limitRejected(String(text))) {
    return diagnosis("limit", "a usage limit closed the session's window before it finished", true);
  }
  if (result?.subtype === "error_max_turns") {
    return diagnosis(
      "turns",
      "the session ran out of turns: this ask is bigger than one unattended run",
      false,
    );
  }
  if (result?.is_error || (result?.subtype && result.subtype !== "success")) {
    return diagnosis("error", "the session ended on an error it never posted", false);
  }
  if (!result) {
    return diagnosis("error", "the session's output ends without a result: it was cut off", false);
  }
  return diagnosis(
    "quiet",
    "the session finished without error but posted no ending: it stopped before step 7",
    false,
  );
}

/** The diagnosis as comment lines: the cause, the act it earns, and the evidence it rests on. */
export function diagnosisLines(d, issueNumber) {
  const act =
    d.act === "retry"
      ? `**Retrying once more, on its own.** That cause is one waiting fixes, so \`ready\` stays on and the lane's retry sweep builds this issue again once the lease (\`claim/feedback-${issueNumber}\`) runs out. A third silent stall hands it to a session, whatever its cause.`
      : "**Handed to an interactive session** (`needs-session`). Another unattended run would hit the same wall, so `/work-issues` picks this up and the digest lists it under *needs a session*. Nothing here waits on Eric.";
  return [
    `**Diagnosis:** ${d.why}.`,
    "",
    act,
    ...(d.evidence.length || d.words
      ? [
          "",
          "<details><summary>What the session's output shows</summary>",
          "",
          ...d.evidence.map((e) => `- ${e}`),
          ...(d.words ? [`- Its last words: ${d.words}`] : []),
          "",
          "</details>",
        ]
      : []),
  ];
}
