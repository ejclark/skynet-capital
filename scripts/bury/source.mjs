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
const declarationOf = (name, lead = "export ") =>
  new RegExp(`^${lead}(?:declare )?(${KINDS}) ?${escaped(name)}(?![\\w$])`, "gm");

/** Where the top-level statement that starts at `from` ends: its last code before the next line that
 *  starts a new one. The next statement's comment is blank here, so it is not part of this one. */
function endOf(masked, from) {
  const next = /\n(?=[^\s)\]}>|&?:.])/g;
  next.lastIndex = from;
  const until = next.exec(masked)?.index ?? masked.length;
  return from + masked.slice(from, until).trimEnd().length;
}

/** Every `[start, end)` where the file declares and exports `name`, with the kind of each. */
function declarations(masked, name, lead) {
  return [...masked.matchAll(declarationOf(name, lead))].map((m) => ({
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

/** Every place `masked` says `name` outside `spans`, bar a property read: `{ index, before, after }`,
 *  the last two being the code on each side. */
function mentions(masked, name, spans) {
  const word = new RegExp(`(?<![\\w$])${escaped(name)}(?![\\w$])`, "g");
  return [...masked.matchAll(word)]
    .filter(({ index }) => !spans.some((s) => index >= s.start && index < s.end))
    .map(({ index }) => ({
      index,
      before: masked.slice(Math.max(0, index - 200), index).trimEnd(),
      after: masked.slice(index + name.length, index + name.length + 60),
    }))
    .filter(({ before }) => !before.endsWith(".") || before.endsWith("..."));
}

/** Is `name` read anywhere in `masked` outside `spans`? A property (`x.name`, `name: 1`) is not, and
 *  nor is a JSX attribute (`name={1}`). */
export const usedOutside = (masked, name, spans) =>
  mentions(masked, name, spans).some(({ before, after }) => {
    if (/^=["'{]/.test(after)) return false;
    // `name:` is a key or a parameter's own name, unless it is the middle of `a ? name : b`.
    return !/^\s*\??:/.test(after) || before.endsWith("?");
  });

/** The index just past the bracket that closes the one at `open`. */
function pastGroup(masked, open) {
  let depth = 0;
  for (let i = open; i < masked.length; i += 1) {
    if ("([{".includes(masked[i])) depth += 1;
    else if (")]}".includes(masked[i])) depth -= 1;
    if (depth === 0) return i + 1;
  }
  return masked.length;
}

/** The nearest bracket still open at `index`, as `{ open, lead }` with the code before it, or null. */
function bracketAround(masked, index) {
  let depth = 0;
  for (let open = index - 1; open >= 0; open -= 1) {
    if (")]}".includes(masked[open])) depth += 1;
    else if (!"([{".includes(masked[open])) continue;
    else if (depth === 0)
      return { open, lead: masked.slice(Math.max(0, open - 60), open).trimEnd() };
    else depth -= 1;
  }
  return null;
}

/** What follows a parameter list. Biome puts a space before a ternary's `:`, none before a type's. */
const BODY = /^(?::[^;]*?)?\s*(?:=>|\{)/;
const IN_PATTERN = /(?:[({[,:]|\.\.\.)$/;
const MEMBER = /(?:[{};,]|\b(?:async|static|get|set|readonly|public|private|protected|override))$/;

/** Is the bracket at `open` the parameter list of a function, a method or a `catch`? */
const isParameters = (masked, { open, lead }) =>
  !/\b(?:if|while|for|switch|with)$/.test(lead) &&
  BODY.test(masked.slice(pastGroup(masked, open)).slice(0, 2000));

/** Is this mention a parameter, a name taken out of an object or an array, or an enum's member? */
function isPatternName(masked, { index, before, after }) {
  if (!(IN_PATTERN.test(before) && /^\s*(?:[,)}\]:?]|=(?!=))/.test(after))) return false;
  let at = bracketAround(masked, index);
  if (before.endsWith(":") && at && masked[at.open] !== "{") return false;
  while (at && masked[at.open] !== "(") {
    if (/\b(?:const|let|var|enum [\w$]+)$/.test(at.lead)) return true;
    const outer = bracketAround(masked, at.open);
    const inside = outer ? masked[outer.open] : "";
    const typed = inside === "(" && at.lead.endsWith(":"); // `(x: { a: A })`
    const key = inside === "{" && masked[pastGroup(masked, at.open)] === ":"; // `{ [A]: x }`
    if (typed || key || !IN_PATTERN.test(at.lead)) return false;
    at = outer;
  }
  return at !== null && isParameters(masked, at);
}

/** Is this mention a method's own name, or a class field's? A plain call or assignment is neither. */
function isMemberName(masked, { index, before, after }, name, reassigned) {
  if (!MEMBER.test(before)) return false;
  if (/^ = /.test(after)) return !reassigned;
  const head = /^\??(?:<[^()]*>)?\(/.exec(after)?.[0];
  if (!head) return false;
  const past = pastGroup(masked, index + name.length + head.length - 1);
  return head.startsWith("?") || /^(?::|\s*\{)/.test(masked.slice(past, past + 20));
}

/** Does this mention declare `name` afresh: a local, a type parameter, a mapped type's key? */
const declaresHere = ({ before, after }) =>
  /\b(?:const|let|var|function\*?|class|type|interface|enum|infer)$/.test(before) ||
  /\b(?:function\*?|class|interface|type) [\w$]+<(?:[^<>()]*,)?$/.test(before) ||
  (/[<,]$/.test(before) && /^ extends\b/.test(after)) ||
  (/[=(]\s*<$/.test(before) && /^,?>\(/.test(after)) ||
  (before.endsWith("[") && /^ in\b/.test(after)) ||
  (/[(=,]$/.test(before) && /^ =>/.test(after));

/**
 * Does the file give `name` to something else as well: a parameter, a local, a method, a type
 * parameter? Then every use may be that one, and telling them apart takes a parser. Errs toward yes,
 * which costs one look by a session.
 */
export function boundAgain(masked, name, spans) {
  const reassigned = spans.some((s) => s.kind === "let");
  return mentions(masked, name, spans).some(
    (m) =>
      declaresHere(m) || isPatternName(masked, m) || isMemberName(masked, m, name, reassigned),
  );
}

/** Why the uses of `name` outside `spans` do not settle that the file itself needs it, or null. */
function refuseUse(masked, name, spans) {
  if (!usedOutside(masked, name, spans)) return "not used in its own file, so it may be deletable";
  if (boundAgain(masked, name, spans)) return "something else in the file has the same name";
  return null;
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
  return refuseUse(masked, name, spans);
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
  const imported = [...masked.matchAll(/^import\b[^;"']*/gm)]
    .filter((m) => mentions(m[0], name, []).length > 0)
    .map((m) => ({ start: m.index, end: m.index + m[0].length, kind: "import" }));
  const declared = [...declarations(masked, name, ""), ...imported];
  const reason = declared.length > 0 && refuseUse(masked, name, [...declared, list]);
  return reason === null
    ? { text: dropFromList(text, list, name) }
    : { reason: reason || "not declared in a plain line of this file" };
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
