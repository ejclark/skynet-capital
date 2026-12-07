// PROJECTS V2 SYNC REPORT — the log lines one synced issue prints, split out of projects-sync.mjs (a
// pure move, no behaviour change). The workflow log is how a sync is read after the fact, so the
// wording stays in one place beside the describe helpers it calls.
import { describeCardFields } from "./projects-fields.mjs";
import { describePriority } from "./projects-priority.mjs";

export function report(issueNumber, result) {
  if (result.skipped) {
    console.log(`issue #${issueNumber}: ${result.reason}, skipping`);
    return;
  }
  console.log(
    `issue #${issueNumber}: ${result.added ? "added to board" : "already on board"}, ` +
      `Status="${result.status}"${result.horizon ? ` Horizon="${result.horizon}"` : ""}`,
  );
  const p = result.priority;
  console.log(
    p?.action === "skipped"
      ? `issue #${issueNumber}: Priority not synced — ${p.reason}`
      : describePriority(issueNumber, p),
  );
  if (result.fields?.length) console.log(describeCardFields(issueNumber, result.fields));
  if (result.decisionCalloutMissing) {
    console.log(
      `issue #${issueNumber}: labelled needs-eric with no "Needs from you" callout — kept in Backlog until the ask is written (#3913)`,
    );
  }
}
