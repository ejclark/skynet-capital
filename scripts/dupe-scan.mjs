#!/usr/bin/env node
// Duplication fitness scan — the eye of the "de-dupe" Coach (audit finding C2).
//
// Custom code that re-pastes the same helper/token block in file after file is how a codebase drifts:
// `escapeHtml` defined 3×, the design-token block copied across pages. This measures that debt as a
// single number — how many top-level symbols are DEFINED in more than one file — and enforces a
// committed BUDGET so new duplication can't land, while `--update` ratchets the budget DOWN as copies
// are consolidated into src/ui. Grandfathers today's duplication (frozen, not blocked) like arch-scan.
//
// Two scopes, two budgets. The eye walked only root src/*.ts for its first life, so the React
// shell (app/src, .ts + .tsx) was invisible — a 2026-10 component-library census found 64 number
// formatters in 49 app files, `pct` alone defined 12× with four different behaviours. Root keeps
// `duplicateDefs`; app/src gets `appDuplicateDefs`, counted within the app only, so pointing the eye
// at the app never moves the root number. An absent app budget is UNKNOWN (exit 2), never infinite.
//
//   node scripts/dupe-scan.mjs            # report + enforce (exit 1 if duplication grew past budget)
//   node scripts/dupe-scan.mjs --update   # rewrite dupe-budget.json (ratchet: only lower)
//   node scripts/dupe-scan.mjs --candidate# emit the highest-leverage consolidation target as JSON
//   node scripts/dupe-scan.mjs --diff <base> [--head <ref>] [--names] [--json]
//                                         # only the copies this change adds (scripts/dupe-delta.mjs)
//
// Enforced in CI via tests/arch/dupe.spec.ts — runs on every PR, no extra workflow.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { DEF as defRe, deltaLine, reuseDelta, sameNameLine } from "./dupe-delta.mjs";

const ROOT = process.cwd();
const BUDGET_FILE = join(ROOT, "dupe-budget.json");

function walk(dir, ext, acc = []) {
  if (!existsSync(dir)) return acc;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, ext, acc);
    else if (ext.test(e.name) && !e.name.endsWith(".d.ts") && !e.name.endsWith(".gen.ts"))
      acc.push(p);
  }
  return acc;
}
const rel = (f) => relative(ROOT, f).split("\\").join("/");

// Map each top-level definition name → the set of files that define it. A name defined in ≥2 files is
// duplication debt. We match top-level `function`/`const`/`class` declarations (exported or not).
// A same name in two files isn't *proof* of a pasted implementation — the drill judges that — but it's
// the cheap, high-recall signal. IGNORE holds conventional per-file names that are legitimately separate.
const SCOPES = {
  root: {
    dir: join(ROOT, "src"),
    ext: /\.ts$/,
    key: "duplicateDefs",
    ignore: new Set([
      "main", // each script's own entrypoint, not shared code
      // `parseRecord` is each store's private (unexported) validator for its own record shape
      // (authored play, campaign, chain, conviction) — same name, four different jobs; no shared body.
      "parseRecord",
      // `refuse` is each module's private one-liner for its own refusal shape: a typed `{ ok: false,
      // reason }` result (journal post, conviction steering, play target, option guard — four different
      // unions, one of them a literal-reason union), a thrown paper-only host error, and an HTTP 200
      // refusal responder. Same name, six jobs; a shared generic would couple unrelated modules.
      "refuse",
      // `EMPTY` is each JSON store's private (unexported) seed for its own state type, handed to
      // `createJsonFileStore` as `empty` (book health history, campaigns, chains, follows, position
      // reactions) — same name, five different state types, no shared body; a shared one would
      // couple unrelated stores or need a cast.
      "EMPTY",
      // `rowOf` is each view module's own row builder for its own input and output types: a store
      // pair to a store row, a bot to a roster row, a pair to a fit-finder row, a raw GitHub issue
      // to a dated queue entry (or undefined), a fast-track event to an upcoming-events row — five
      // signatures, five jobs, no shared body; a shared one would couple unrelated views.
      "rowOf",
      // `at` is each module's private (unexported) one-line accessor for its own domain: a New York
      // wall-clock instant from a date and hour (paper-check windows), a UTC-midnight millisecond
      // stamp from a date (edition sectors), a close picked by session index with a throw when it is
      // missing (chain replay), and a `T00:00:00Z` ISO string from a date (print-date refresh) —
      // four signatures, four return types, no shared body; a shared one would couple unrelated modules.
      "at",
      // `iso` is each module's private (unexported) one-line formatter for its own input: a Date to a
      // `YYYY-MM-DD` day (synthetic option expiries), epoch ms to a full ISO timestamp (paper-check
      // run stamps), epoch ms or null to an ISO string or null (bots health file), and epoch ms to a
      // `YYYY-MM-DD` day (edition sectors) — four signatures, four return types, no shared body; a
      // shared one would couple unrelated modules.
      "iso",
      // `serveList` is each route module's private (unexported) GET handler for its own resource: desk
      // alerts (ownership check, then derived alerts or an unavailable answer), journal notes (401 sign-in
      // gate, store check, newest-first notes), quests (account resolve, optional refresh, quest list) and
      // the watchlist (store check, member link, watched tickers) — four signatures, four answer shapes,
      // no shared body; a shared one would couple unrelated routes behind a generic that only forwards.
      "serveList",
      // `serveWrite` is each route module's private (unexported) POST handler for its own resource: desk
      // alert delivery (own-account check, delivery store, channel and priority prefs), book waits
      // (own-account check, set or clear a reopen date with one clock read), fill watches (order-id
      // validation, email destination, watch cap, a modify that carries the watch over) and journal posts
      // (401 sign-in gate, then a note or wish split) — four signatures, four body shapes, four answers,
      // no shared body; a shared one would couple unrelated routes behind a generic that only forwards.
      "serveWrite",
    ]),
  },
  app: {
    dir: join(ROOT, "app/src"),
    ext: /\.tsx?$/,
    key: "appDuplicateDefs",
    // `Route` is TanStack Router's per-file route export (src/routes/*), required by name.
    ignore: new Set(["Route"]),
  },
};

// Before the whole-tree walk below, which this mode never needs. Advisory by design: exit 0 with or
// without a copy; a base it cannot read is exit 2 (UNKNOWN), never a clean answer.
if (process.argv.includes("--diff")) {
  const value = (flag) => {
    const i = process.argv.indexOf(flag);
    const v = i < 0 ? undefined : process.argv[i + 1];
    return v?.startsWith("--") ? undefined : v;
  };
  const base = value("--diff");
  const head = value("--head");
  if (!base || (process.argv.includes("--head") && !head)) {
    console.error("dupe-scan --diff: --diff and --head each need a ref — verdict UNKNOWN.");
    process.exit(2);
  }
  let delta;
  try {
    const ignore = Object.values(SCOPES).flatMap((scope) => [...scope.ignore]);
    delta = reuseDelta({ base, head: head ?? "HEAD", ignore });
  } catch (error) {
    console.error(
      `dupe-scan --diff: could not read ${base}..${head ?? "HEAD"} — verdict UNKNOWN. ${error.message}`,
    );
    process.exit(2);
  }
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(delta, null, 2));
    process.exit(0);
  }
  for (const row of delta.pastes) console.log(deltaLine(row));
  if (process.argv.includes("--names")) {
    for (const row of delta.sameName) console.log(sameNameLine(row));
  }
  const copies = delta.pastes.length;
  console.error(
    `reuse: ${copies} ${copies === 1 ? "copy" : "copies"} added; ${delta.sameName.length} same-named.`,
  );
  process.exit(0);
}

/** Duplicated symbols within one scope, most-copied first. Debt = Σ (copies − 1). */
function scan({ dir, ext, ignore }) {
  const defs = new Map(); // name → Set(file)
  for (const f of walk(dir, ext)) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(defRe)) {
      const name = m[1];
      if (ignore.has(name)) continue;
      if (!defs.has(name)) defs.set(name, new Set());
      defs.get(name).add(rel(f));
    }
  }
  const dupes = [...defs.entries()]
    .filter(([, files]) => files.size > 1)
    .map(([name, files]) => ({ name, files: [...files].sort(), copies: files.size }))
    .sort((a, b) => b.copies - a.copies || a.name.localeCompare(b.name));
  return { dupes, debt: dupes.reduce((n, d) => n + (d.copies - 1), 0) };
}
const results = { root: scan(SCOPES.root), app: scan(SCOPES.app) };
const { dupes, debt } = results.root;

if (process.argv.includes("--candidate")) {
  // Highest leverage = the symbol pasted across the most files; consolidating it removes the most
  // copies. `candidate`/`runnerUp`/`debt` stay the root scope's — /dedupe and the governor chore read them.
  const a = results.app;
  const app = { candidate: a.dupes[0] ?? null, runnerUp: a.dupes[1] ?? null, debt: a.debt };
  console.log(
    JSON.stringify({ candidate: dupes[0] ?? null, runnerUp: dupes[1] ?? null, debt, app }, null, 2),
  );
  process.exit(0);
}

const budget = existsSync(BUDGET_FILE)
  ? JSON.parse(readFileSync(BUDGET_FILE, "utf8"))
  : { duplicateDefs: Number.POSITIVE_INFINITY };

if (process.argv.includes("--update")) {
  const next = {};
  for (const [scope, { key }] of Object.entries(SCOPES)) {
    const prev = Number.isFinite(budget[key]) ? budget[key] : results[scope].debt;
    next[key] = Math.min(prev, results[scope].debt); // ratchet down only
  }
  writeFileSync(BUDGET_FILE, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`dupe-budget.json updated — ${JSON.stringify(next)} (only lowers).`);
  process.exit(0);
}

console.log("♊ Duplication scan — symbols defined in more than one file");
let grew = false;
let unknown = false;
for (const [scope, { key }] of Object.entries(SCOPES)) {
  const r = results[scope];
  const label = scope === "app" ? "app/src" : "src";
  console.log(`\n  ── ${label} ──`);
  for (const d of r.dupes.slice(0, 10)) {
    console.log(`  ${String(d.copies).padStart(2)}×  ${d.name}`);
    for (const f of d.files) console.log(`        ${f}`);
  }
  console.log(`\n  ${label} duplication debt (Σ copies−1): ${r.debt}`);
  const cap = budget[key];
  if (scope === "app" && !Number.isFinite(cap)) {
    console.error(
      `\n✗ ${key} missing from dupe-budget.json — ${label} verdict UNKNOWN. ` +
        "Seed it: `node scripts/dupe-scan.mjs --update`.",
    );
    unknown = true;
  } else if (r.debt > cap) {
    console.error(`\n✗ ${label} duplication grew: ${r.debt} > budget ${cap} (${key}).`);
    grew = true;
  } else {
    console.log(`  ✓ ${label} within budget (${r.debt} ≤ ${cap}).`);
  }
}
if (unknown) process.exit(2);
if (grew) {
  console.error(
    "Fix: promote the shared symbol into src/ui (or its natural home) and import it everywhere —\n" +
      "run /dedupe. Then `node scripts/dupe-scan.mjs --update` to ratchet the budget down.",
  );
  process.exit(1);
}
console.log("\n✓ duplication within budget.");
