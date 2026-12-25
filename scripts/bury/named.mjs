// The other half of bury-exports.mjs's safety: who outside a file names one of its symbols where knip's
// module graph cannot see it (a workflow, a config file, a script loaded by name, a string)?
import { basename, dirname, join, normalize } from "node:path";
import { mask } from "./source.mjs";

/** The files whose exports the clean-up edits. */
export const SOURCE = /\.(?:tsx?|mjs)$/;

/** A script's declaration file, or null for a file that has none. */
export const twinOf = (file) => (file.endsWith(".mjs") ? file.replace(/\.mjs$/, ".d.mts") : null);

/** Pure. How another file would name this module: its basename, or its folder for an index file. */
export function moduleName(file) {
  const stem = basename(file).replace(/\.(?:d\.)?[cm]?[jt]sx?$/, "");
  return stem === "index" ? basename(dirname(file)) : stem;
}

const quoted = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wordIn = (text, word) => new RegExp(`(?<![\\w$-])${quoted(word)}(?![\\w$-])`).test(text);

const bare = (path) => path.replace(/\.(?:d\.)?[cm]?[jt]sx?$/, "").replace(/\/index$/, "");

/** Is `spec`, imported by `path`, the module at `file`? One that is not relative may be. */
const isModule = (spec, path, file) =>
  spec.startsWith(".") ? bare(normalize(join(dirname(path), spec))) === bare(file) : true;

/**
 * `const m = await import("./x")` and then `m.NAME` or `{ NAME }`: a use, even where the file also
 * has its own NAME. A path worked out at run time may be ours, so it counts.
 */
function loadsAndReads({ path, code, withStrings }, { file, name }) {
  const loads = [...withStrings.matchAll(/\b(?:import|require)\s*\(\s*(?:(["'`])([^"'`]*)\1)?/g)];
  const ours = ([, , spec]) =>
    spec === undefined || (wordIn(spec, moduleName(file)) && isModule(spec, path, file));
  return loads.some(ours) && new RegExp(`[.{,]\\s*${quoted(name)}(?![\\w$])`).test(code);
}

/**
 * Does the source file at `path` read `name` from `file`? knip has already followed the imports of
 * every file it knows, so this is for the ones it does not (a loose script, a browser test) and for a
 * name inside a string. A file with its own `name`, declared or imported from elsewhere, does not
 * read ours: app/ keeps its own copies of the server's view types under the same names.
 */
function readsName({ path, text }, { file, name }) {
  const withStrings = mask(text, { keepStrings: true });
  const code = mask(text);
  if (loadsAndReads({ path, code, withStrings }, { file, name })) return true;
  const from = [...withStrings.matchAll(/\bimport\b([^;"']*?)\bfrom\s*["']([^"']+)["']/g)]
    .filter(([, clause]) => wordIn(clause, name))
    .map(([, , spec]) => isModule(spec, path, file));
  if (from.length > 0) return from.includes(true);
  const own = new RegExp(
    `^\\s*(?:export )?(?:async )?(?:function|const|let|class|interface|type|enum) ${quoted(name)}(?![\\w$])`,
    "m",
  );
  if (own.test(code)) return false;
  if (wordIn(code, name)) return true;
  // Inside a string only a symbol's own shape counts ("NAME", m.NAME, { NAME }), never a word of prose.
  return new RegExp(`["'\`.{]\\s*${quoted(name)}\\s*["'\`,;)}(]`).test(withStrings);
}

/**
 * Pure. The first other file that names both the module and the symbol, or null. Both, because a
 * short name (`str`, `MODES`) is somebody else's local in fifty files. Comments do not count.
 */
export function namedElsewhere({ file, name }, corpus) {
  const module = moduleName(file);
  for (const [path, text] of corpus) {
    if (path === file || path === twinOf(file)) continue;
    if (!(text.includes(name) && wordIn(text, module))) continue;
    if (SOURCE.test(path)) {
      if (
        wordIn(mask(text, { keepStrings: true }), module) &&
        readsName({ path, text }, { file, name })
      )
        return path;
    } else if (wordIn(text, name)) return path;
  }
  return null;
}
