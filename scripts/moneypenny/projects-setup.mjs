#!/usr/bin/env node
// PROJECTS V2 SETUP — one-time (idempotent, safe to re-run), #3818 slice B. Creates the
// "Skynet Capital — Orchestration" project under ejclark and its fields (Status, Priority,
// Horizon, Target date, and #6871's hidden "Synced priority" text record) via `gh project`.
//
// Needs `GH_TOKEN` to be Eric's own classic personal access token with `project` scope, never the
// Moneypenny App's installation token. The first live run (2026-09-26, run 36270609136) proved
// why: "GraphQL: skynet-envoy[bot] does not have permission to create projects on ownerId
// ...(createProjectV2)" — GitHub Apps' Projects permission is org-scoped only (GitHub's own REST
// permissions docs), and `ejclark` is a personal User account, which has no App-token path to
// Projects v2 at all. Run via projects-setup.yml (workflow_dispatch), which reads
// `secrets.PROJECTS_PAT` — never hand-run with any other token.
//
// UNVERIFIED-BEYOND-THIS (say so plainly, not "tested"): GraphQL — which `gh project` compiles to
// — is blocked from interactive Claude Code sessions (confirmed by calling it directly), so this
// script's real IO could still not be exercised while making this change. It prints the raw `gh`
// output at every step for that reason: if a step's shape is wrong, the run's own log is the
// diagnostic, and re-running is safe because every step checks for the existing thing first.
//
//   GH_TOKEN=<eric's classic PAT, project scope> node scripts/moneypenny/projects-setup.mjs
import { sh, withRetry } from "./gh.mjs";
import { FIELDS, PROJECT_TITLE, ROLE, statusFieldUpdate } from "./projects.mjs";
import { readmeEdit } from "./projects-readme.mjs";
import { readSeatRegistry, roleOptionNames } from "./projects-role.mjs";
import { writeStatusOptions } from "./projects-sync.mjs";

const OWNER = "ejclark";

function ghJson(args) {
  return JSON.parse(withRetry(() => sh("gh", [...args, "--format", "json"])));
}

// The Status field's options are written by `writeStatusOptions` (projects-sync.mjs), shared with
// the reconcile sweep. Every new Project auto-creates its own default Status field (Todo/In
// Progress/Done), so updating that field is the only path to our option set once one exists —
// and `statusFieldUpdate` keeps each surviving option's id, so a rename (#4393 slice 4: "In
// Progress" → "Building now") moves no cards.
function fixStatusOptions(field, options) {
  const result = writeStatusOptions(field.id, options);
  console.log(`fixed "Status" options: ${JSON.stringify(result)}`);
}

function findProject(title) {
  const projects = ghJson(["project", "list", "--owner", OWNER, "--limit", "100"]);
  const list = Array.isArray(projects) ? projects : (projects.projects ?? []);
  return list.find((p) => p.title === title);
}

function createProject(title) {
  const created = ghJson(["project", "create", "--owner", OWNER, "--title", title]);
  console.log(`created project #${created.number}: ${created.url}`);
  return created;
}

function findField(projectNumber, name) {
  const fields = ghJson([
    "project",
    "field-list",
    String(projectNumber),
    "--owner",
    OWNER,
    "--limit",
    "100",
  ]);
  const list = Array.isArray(fields) ? fields : (fields.fields ?? []);
  return list.find((f) => f.name === name);
}

function createField(projectNumber, field) {
  const args = [
    "project",
    "field-create",
    String(projectNumber),
    "--owner",
    OWNER,
    "--name",
    field.name,
    "--data-type",
    field.dataType,
  ];
  if (field.options) args.push("--single-select-options", field.options.join(","));
  const created = ghJson(args);
  console.log(`created field "${field.name}" (${field.dataType}): ${JSON.stringify(created)}`);
  return created;
}

// #6871 slice 6: the sidebar README and the one-line description, from projects-readme.mjs. Written
// only when the board's text differs, so a re-run is a single read.
function writeReadme(projectNumber) {
  const current = ghJson(["project", "view", String(projectNumber), "--owner", OWNER]);
  const flags = readmeEdit(current);
  if (!flags) {
    console.log("README and short description already match, skipping");
    return;
  }
  withRetry(() => sh("gh", ["project", "edit", String(projectNumber), "--owner", OWNER, ...flags]));
  console.log(`wrote ${flags.filter((f) => f.startsWith("--")).join(" and ")}`);
}

function main() {
  console.log(`looking for project "${PROJECT_TITLE}" under ${OWNER}...`);
  let project = findProject(PROJECT_TITLE);
  if (project) {
    console.log(`found existing project #${project.number}: ${project.url}`);
  } else {
    project = createProject(PROJECT_TITLE);
  }

  // Role's options are the seat registry's (#6886 slice 1b); the reconcile sweep keeps them in step
  // after this, so a seat added later needs no second dispatch.
  const role = {
    name: ROLE,
    dataType: "SINGLE_SELECT",
    options: roleOptionNames(readSeatRegistry()),
  };
  for (const field of [...FIELDS, role]) {
    const existing = findField(project.number, field.name);
    if (!existing) {
      createField(project.number, field);
      continue;
    }
    if (field.name === "Status") {
      const currentNames = (existing.options ?? []).map((o) => o.name);
      const options = statusFieldUpdate(existing.options ?? []);
      if (!options) {
        console.log(`field "Status" already has the full option set, skipping`);
      } else {
        console.log(
          `field "Status" has options (${currentNames.join(", ")}) — renaming/adding in place`,
        );
        fixStatusOptions(existing, options);
      }
      continue;
    }
    console.log(`field "${field.name}" already exists, skipping`);
  }

  writeReadme(project.number);
  console.log(`done: ${project.url} — views are created next by projects-views.mjs`);
}

main();
