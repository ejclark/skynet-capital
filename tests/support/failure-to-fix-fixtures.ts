// The fixtures the failure-to-fix specs share: a window, the log format the parser splits on,
// and the two shapes a main CI run and a repair-lane capsule take (#6470).
export const MIN = 60000;
export const at = (iso: string) => Date.parse(iso);
export const window = { sinceMs: at("2026-10-01T00:00:00Z"), untilMs: at("2026-11-01T00:00:00Z") };

export const commit = (subject: string, body: string, iso: string) =>
  [String(at(iso) / 1000), subject, body].join("\x1f");
export const log = (...commits: string[]) => `${commits.join("\x1e\n")}\x1e\n`;

export const run = (id: number, createdAt: string, conclusion: string, endedAt = createdAt) => ({
  id,
  created_at: createdAt,
  updated_at: endedAt,
  conclusion,
  failedJobs: conclusion === "failure" ? [{ job: "release · deploy bots", step: "smoke" }] : [],
});

export const capsule = (
  number: number,
  createdAt: string,
  runId: number,
  closedAt: string | null = null,
  title = "[ci] Pipeline — release · deploy bots",
) => ({
  number,
  title,
  created_at: createdAt,
  closed_at: closedAt,
  body: `| **Run** | [${runId}](https://example.test/runs/${runId}) |`,
});
