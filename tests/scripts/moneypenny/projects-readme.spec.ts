import { describe, expect, it } from "@rstest/core";
import { LABELS } from "../../../scripts/moneypenny/labels.mjs";
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from "../../../scripts/moneypenny/projects.mjs";
import {
  projectReadme,
  readmeEdit,
  SHORT_DESCRIPTION,
} from "../../../scripts/moneypenny/projects-readme.mjs";

// #6871 slice 6 — the board's sidebar README, written by projects-setup.mjs from the constants the
// sweep itself uses, so it cannot name a column or a lane meaning the board no longer has.

describe("moneypenny projects: the board README (#6871 slice 6)", () => {
  const readme = projectReadme();

  it("opens with the one rule a first-time reader needs", () => {
    expect(readme.split("\n")[0]).toMatch(/drag lanes, not columns/);
    expect(SHORT_DESCRIPTION).toMatch(/drag lanes, not columns/);
  });

  it("gives every lane its P label's own description", () => {
    for (const name of PRIORITY_OPTIONS) {
      const description = Object.values(LABELS).find((l) => l.name === name)?.description;
      expect(description).toBeTruthy();
      expect(readme).toContain(`**${name}** — ${description}`);
    }
  });

  it("names every column Flow shows, by the board's own option names", () => {
    for (const column of STATUS_OPTIONS.filter((c) => c !== "Backlog" && c !== "Done")) {
      expect(readme).toContain(`**${column}**`);
    }
  });

  it("points at the work dial, never a number of its own, for how many build at once", () => {
    expect(readme).toContain("work-mode.json");
    expect(readme).not.toMatch(/\blimit (is|of) \d/);
  });
});

describe("moneypenny projects: readmeEdit", () => {
  it("writes both when the board has neither", () => {
    const flags = readmeEdit({});
    expect(flags).toEqual(["--readme", projectReadme(), "--description", SHORT_DESCRIPTION]);
  });

  it("writes nothing when both already match, whatever line endings GitHub hands back", () => {
    const crlf = `${projectReadme().replace(/\n/g, "\r\n")}\r\n`;
    expect(readmeEdit({ readme: crlf, shortDescription: SHORT_DESCRIPTION })).toBeNull();
  });

  it("writes only the part that drifted", () => {
    expect(readmeEdit({ readme: projectReadme(), shortDescription: "old" })).toEqual([
      "--description",
      SHORT_DESCRIPTION,
    ]);
    expect(readmeEdit({ readme: "old", shortDescription: SHORT_DESCRIPTION })).toEqual([
      "--readme",
      projectReadme(),
    ]);
  });
});
