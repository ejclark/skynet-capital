// THE BOARD'S README (#6871 slice 6, design §5). The project sidebar is where a first-time reader
// lands, and on 2026-12-07 it was blank: the column rules lived in a code comment and the lane
// meanings in label descriptions, so a person dragging a card between columns (which the sweep
// undoes) had nothing telling them to drag lanes instead.
//
// Slice 6 was written as "Eric's signed-in browser" work, but the README is not a view setting:
// `gh project edit --readme --description` (GraphQL `updateProjectV2`) writes it with the same
// PAT projects-setup.mjs already holds. So the text lives here, built from the constants the sweep
// itself uses (STATUS_OPTIONS' names, the P labels' descriptions), and cannot drift from them.
//
// Written by projects-setup.mjs only when it differs from the board's — a dispatch, not the sweep:
// the text changes when this file does, and the sweep's GraphQL budget (#4183) stays untouched.
//
// Pure: no IO. projects-setup.mjs reads the board's current text and calls `readmeEdit`.
import { LABELS } from "./labels.mjs";
import {
  BUILDING,
  NEXT_NEEDS_APPROVAL,
  NEXT_QUEUED,
  PRIORITY_OPTIONS,
  WAITING_ON_PERSON,
} from "./projects.mjs";

/** The one line under the project's name in GitHub's project list. */
export const SHORT_DESCRIPTION =
  "What the build lanes pull, in order. Columns move on their own; drag lanes, not columns.";

const laneLine = (name) => {
  const description = Object.values(LABELS).find((l) => l.name === name)?.description ?? "";
  return `- **${name}** — ${description}`;
};

/** The README the board should show, as GitHub-flavoured markdown. */
export function projectReadme() {
  return [
    "**Columns move on their own; drag lanes, not columns.**",
    "",
    "Every column is computed from an issue's labels by the same code the build lanes pull with, " +
      "so a card dragged to another column is moved back at the next sync.",
    "",
    "## Lanes (rows) are priority — dragging a card sets it",
    "",
    ...PRIORITY_OPTIONS.map(laneLine),
    "",
    "Dragging a card into another lane gives the issue that lane's P label (and removes the old " +
      "one) at the next sweep. A P label set by hand always wins over the derived one.",
    "",
    "## Columns, left to right",
    "",
    `- **${WAITING_ON_PERSON}** — stopped until a person acts; the card's *Waiting on* says who.`,
    `- **${NEXT_NEEDS_APPROVAL}** — a part shipped; nothing left is approved to build.`,
    "- **Ready** — approved, nothing in the way; builds pull the top lane first.",
    `- **${NEXT_QUEUED}** — a part shipped and the next part is approved.`,
    `- **${BUILDING}** — a build or a session is working on it now.`,
    "",
    "Backlog (not buildable yet) and Done sit at the two ends; the Backlog view lists every open " +
      "card as a table.",
    "",
    "## How many build at once",
    "",
    "The work dial on the tracking issue sets it (`work-mode.json`), not a number on this board. " +
      `The ${BUILDING} column's own text says the current limit.`,
    "",
    "## The top card is the next pull, with two exceptions",
    "",
    "- A plan whose last part just shipped continues first.",
    "- A card can be picked up the moment `ready` or `fast-track` lands on it.",
  ].join("\n");
}

/**
 * The `gh project edit` flags that bring the board's README and short description in line, or
 * `null` when both already match. Line endings are normalised and trailing space ignored, since
 * GitHub may hand back `\r\n` or strip a final newline.
 *
 * @param {{ readme?: string | null, shortDescription?: string | null }} current
 * @returns {string[] | null}
 */
export function readmeEdit(current = {}) {
  const norm = (s) =>
    String(s ?? "")
      .replace(/\r\n/g, "\n")
      .trimEnd();
  const flags = [];
  const readme = projectReadme();
  if (norm(current.readme) !== norm(readme)) flags.push("--readme", readme);
  if (norm(current.shortDescription) !== norm(SHORT_DESCRIPTION))
    flags.push("--description", SHORT_DESCRIPTION);
  return flags.length ? flags : null;
}
