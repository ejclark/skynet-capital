// BURY SOURCE: take the `export` keyword off a symbol nothing outside its file reads. Pure: text in,
// text or a reason out. scripts/bury-exports.mjs decides which symbols and does the reading.
//
// PLAIN TEXT, ON PURPOSE. This tree is Biome-formatted, so a top-level statement starts at column 0
// and everything it holds is indented or opens with a closing bracket. That is enough to find a
// declaration and where it ends without a parser. Whatever does not fit that shape gets a reason and
// goes to a session; nothing here guesses.

const REGEX_BEFORE = /(?:^|[=([{,;:!&|?+\-*%~^<>]|\b(?:return|typeof|case|of|in|=>))\s*$/;

/** The index just past a quoted string, or a regex literal, that opens at `i`. */
function pastLiteral(text, i) {
  const close = text[i];
  let inClass = false;
  for (let j = i + 1; j < text.length; j += 1) {
    const ch = text[j];
    if (ch === "\\") j += 1;
    else if (ch === "\n")
      return j; // neither may span a line: the text is odd, stop here
    else if (close === "/" && ch === "[") inClass = true;
    else if (close === "/" && ch === "]") inClass = false;
    else if (ch === close && !inClass) return j + 1;
  }
  return text.length;
}

/** The index just past the comment opening at `i`, or `i` when none does. */
function pastComment(text, i) {
  if (text[i] !== "/") return i;
  const end = { "/": "\n", "*": "*/" }[text[i + 1]];
  if (!end) return i;
  const at = text.indexOf(end, i + 2);
  if (at < 0) return text.length;
  return end === "\n" ? at : at + 2;
}

/**
 * `text` with its comments blanked, and its string and regex literals too unless `keepStrings`. Same
 * length, same lines, so an index in the mask is an index in the text. Code inside a template's
 * `${}` stays: a symbol used only there is still used.
 */
export function mask(text, { keepStrings = false } = {}) {
  const out = text.split("");
  const blank = (from, to) => {
    for (let k = from; k < to; k += 1) if (out[k] !== "\n") out[k] = " ";
  };
  /** Brace depth at which each open template's `${` returns to its text. */
  const templates = [];
  let depth = 0;
  let i = 0;
  const templateText = (from) => {
    let j = from;
    while (j < text.length && text[j] !== "`" && !(text[j] === "$" && text[j + 1] === "{"))
      j += text[j] === "\\" ? 2 : 1;
    const opens = text[j] === "$";
    if (!keepStrings) blank(from, j);
    if (opens) {
      templates.push(depth);
      depth += 1;
      return j + 2;
    }
    return j + 1;
  };
  while (i < text.length) {
    const ch = text[i];
    const afterComment = pastComment(text, i);
    if (afterComment > i) {
      blank(i, afterComment);
      i = afterComment;
    } else if (
      ch === '"' ||
      ch === "'" ||
      (ch === "/" && REGEX_BEFORE.test(text.slice(Math.max(0, i - 12), i)))
    ) {
      const end = pastLiteral(text, i);
      if (!keepStrings) blank(i + 1, end - 1);
      i = end;
    } else if (ch === "`") i = templateText(i + 1);
    else {
      if (ch === "{") depth += 1;
      if (ch === "}") {
        depth -= 1;
        if (templates.at(-1) === depth) {
          templates.pop();
          i = templateText(i + 1);
          continue;
        }
      }
      i += 1;
    }
  }
  return out.join("");
}

const escaped = (name) => name.replace(/\$/g, "\\$");
const KINDS =
  "(?:abstract )?(?:async )?(?:function\\*?|const enum|const|let|class|interface|type|enum)";
const declarationOf = (name) =>
  new RegExp(`^export (?:declare )?(${KINDS}) ?${escaped(name)}(?![\\w$])`, "gm");

/** Where the top-level statement that starts at `from` ends: its last code before the next line that
 *  starts a new one. The next statement's comment is blank here, so it is not part of this one. */
function endOf(masked, from) {
  const next = /\n(?=[^\s)\]}>|&?:.])/g;
  next.lastIndex = from;
  const until = next.exec(masked)?.index ?? masked.length;
  return from + masked.slice(from, until).trimEnd().length;
}

/** Every `[start, end)` where the file declares and exports `name`, with the kind of each. */
function declarations(masked, name) {
  return [...masked.matchAll(declarationOf(name))].map((m) => ({
    start: m.index,
    end: endOf(masked, m.index),
    kind: m[1],
  }));
}

/** `export { a, b };` with no `from`: each list's span and its plain names. */
function exportLists(masked) {
  return [...masked.matchAll(/^export (?:type )?\{([^}]*)\};?[ \t]*(?!\s*from\b)$/gm)].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
    entries: m[1].split(",").map((e) => e.trim()),
  }));
}

/** Is `name` read anywhere in `masked` outside `spans`? A property (`x.name`, `name: 1`) is not. */
export function usedOutside(masked, name, spans) {
  const word = new RegExp(`(?<![\\w$])${escaped(name)}(?![\\w$])`, "g");
  return [...masked.matchAll(word)].some(({ index }) => {
    if (spans.some((s) => index >= s.start && index < s.end)) return false;
    const before = masked.slice(Math.max(0, index - 40), index).trimEnd();
    const after = masked.slice(index + name.length, index + name.length + 4);
    if (before.endsWith(".") && !before.endsWith("...")) return false;
    // `name:` is a key or a parameter's own name, unless it is the middle of `a ? name : b`.
    return !/^\s*\??:/.test(after) || before.endsWith("?");
  });
}

/** `const a = 1, b = 2`: taking `export` off the line would hide `b` too. */
function declaresMore(masked, { start, end, kind }) {
  if (!(kind === "const" || kind === "let")) return false;
  let depth = 0;
  for (let i = start; i < end; i += 1) {
    const ch = masked[i];
    if ("([{".includes(ch)) depth += 1;
    else if (")]}".includes(ch)) depth -= 1;
    else if (
      ch === "," &&
      depth === 0 &&
      /^,\s*[\w$]+\s*(?::[^=]*)?=(?![=>])/.test(masked.slice(i, end))
    )
      return true;
  }
  return false;
}

/** The comment block that sits directly on top of the line starting at `start`: its first index. */
function commentAbove(text, masked, start) {
  let from = start;
  while (from > 0) {
    const lineStart = text.lastIndexOf("\n", from - 2) + 1;
    const line = text.slice(lineStart, from - 1);
    if (line.trim() === "" || masked.slice(lineStart, from - 1).trim() !== "") break;
    from = lineStart;
  }
  return from;
}

/** The drill's guardrail: a comment that says the export is meant is a person's word, not dead code. */
const MEANT = /\bexport(?:ed|s)?\b|\bpublic (?:surface|api|contract)\b/i;

/** Why this declaration must keep its `export`, or null. */
function refuseDeclared(text, masked, name, spans) {
  const functions = spans.every((s) => s.kind.includes("function"));
  if (spans.length > 1 && !functions) return "declared more than once";
  if (spans.some((s) => declaresMore(masked, s))) return "shares its line with another symbol";
  const above = text.slice(commentAbove(text, masked, spans[0].start), spans[0].start);
  if (MEANT.test(above)) return "its comment says the export is meant";
  if (!usedOutside(masked, name, spans)) return "not used in its own file, so it may be deletable";
  return null;
}

/** Takes one name out of an `export { … }` list, and the whole list when it was the last. */
function dropFromList(text, { start, end, entries }, name) {
  const left = entries.filter((e) => e && e !== name);
  if (left.length === 0) return text.slice(0, start) + text.slice(end).replace(/^\n/, "");
  const list = text.slice(start, end);
  const entry = new RegExp(`(?<![\\w$])${escaped(name)}(?![\\w$])\\s*,?[ \\t]*`);
  return (
    text.slice(0, start) +
    list.replace(entry, "").replace(/,?\s*\}/, (tail) => tail.replace(",", "")) +
    text.slice(end)
  );
}

/** `text` with `name` no longer exported, as `{ text }`, or `{ reason }` when a session should look. */
export function unexport(text, name) {
  const masked = mask(text);
  const spans = declarations(masked, name);
  if (spans.length > 0) {
    const reason = refuseDeclared(text, masked, name, spans);
    if (reason) return { reason };
    let out = text;
    for (const { start } of spans.reverse())
      out = out.slice(0, start) + out.slice(start + "export ".length);
    return { text: out };
  }
  const list = exportLists(masked).find((l) => l.entries.includes(name));
  if (!list) return { reason: "not a plain export of this file" };
  // The declaration is one use; the list is not one. A second means the file really reads it.
  const word = new RegExp(`(?<![\\w$.])${escaped(name)}(?![\\w$])`, "g");
  const outside = [...masked.matchAll(word)].filter(
    (m) => m.index < list.start || m.index >= list.end,
  );
  if (outside.length < 2) return { reason: "not used in its own file, so it may be deletable" };
  return { text: dropFromList(text, list, name) };
}

/**
 * A script's `.d.mts` with `name`'s declaration gone, comment and all: `{ text }`, unchanged when the
 * twin never declared it, or `{ reason }` when another declaration there still reads it.
 */
export function dropFromTwin(text, name) {
  const masked = mask(text);
  const spans = declarations(masked, name);
  if (spans.length === 0) {
    const listed = exportLists(masked).some((l) => l.entries.includes(name));
    return listed ? { reason: "its .d.mts exports it from a list" } : { text };
  }
  if (usedOutside(masked, name, spans)) return { reason: "its .d.mts still reads it" };
  let out = text;
  for (const { start, end } of spans.reverse()) {
    const before = out.slice(0, commentAbove(text, masked, start));
    const after = out.slice(end).replace(/^\n/, "");
    out =
      before === "" || before.endsWith("\n\n")
        ? before + after.replace(/^\n+/, "")
        : before + after;
  }
  return { text: out };
}
