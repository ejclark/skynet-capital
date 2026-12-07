// THE FOLD — where an issue or PR body's first `<details>` starts: everything above it is what a
// reader sees without a tap (docs/ISSUES.md rule 2, docs/PICTURES.md). A leaf with no imports, so
// the linter (./issue-lint.mjs) and the callout parser (./moneypenny/ask-parse.mjs) can share one
// reading of it without importing each other (#3981 follow-up).

/** The text above the fold: the body up to its first `<details`, or all of it. Pure. */
export function aboveFold(body) {
  const at = body.indexOf("<details");
  return at === -1 ? body : body.slice(0, at);
}
