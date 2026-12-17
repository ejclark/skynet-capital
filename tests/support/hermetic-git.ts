/**
 * A git environment that cannot reach outside the directory you point it at.
 *
 * WHY THIS EXISTS, and why it is shared rather than copied. Git exports `GIT_DIR`,
 * `GIT_INDEX_FILE`, `GIT_WORK_TREE` and friends into the environment of **every hook it runs**.
 * Those variables OUTRANK `cwd`. So a spec that builds a throwaway repo and reaches it only by
 * `cwd` works perfectly under a bare `npm test`, and then — the moment the same suite runs from
 * `.husky/pre-push` — silently operates on the REAL repository instead.
 *
 * That is not theoretical. On 2026-08-26 it cost a session three separate recoveries:
 *  - `tests/arch/envelope.spec.ts` ran `git add -A`, which staged a wholesale deletion of all 845
 *    tracked files into the developer's index (working tree untouched, but `git status` unreadable).
 *  - `tests/arch/doc-rot.spec.ts` ran `git init -q`, which re-initialised the real repository and
 *    flipped `core.bare` to `true` — after which every plain `git` command in the repo answered
 *    `fatal: this operation must be run in a work tree`.
 *
 * The envelope spec was fixed twice, independently, by two sessions that each hit it. The doc-rot
 * spec was missed both times, because the fix lived as a private helper inside the file that hurt
 * first. Hence this module: the scrub is one importable thing, so the next spec that shells out to
 * `git` inherits the fix instead of rediscovering the bug.
 *
 * Prefix-matching every `GIT_*` key is deliberate — an allowlist of the four or five variables you
 * happen to remember is exactly how this recurred.
 *
 * `scripts/ship.sh` has the same shape of leak. When `ship.sh platter board` meets a platter cut
 * from an older `ship.sh`, it re-executes the newer copy with `SHIP_PLATTER_RERUN=1` exported —
 * and that marker then reaches the verify it runs, so every ship spec's child `ship.sh` sees "already
 * re-run" and skips the catch-up the spec is testing (#7551: #7548 was un-boarded from #7424 for
 * this alone). It is scrubbed from the INHERITED environment only, so a spec that means to set it
 * can still pass it in `extra`.
 *
 * The host's global git config leaks in the other direction. A hardened `~/.gitconfig` with
 * `safe.bareRepository = explicit` (the plan lane's runner had it on 2026-12-06) makes git refuse
 * to run inside the throwaway bare `origin.git` a fixture builds, so `wt-start.spec.ts` went red on
 * plain main there and a platter verify un-boarded a green bump for it (#7939). The fixture's bare
 * repo is the spec's own, so it is allowed back here, after the scrub, through git's
 * `GIT_CONFIG_COUNT` pairs (which outrank every config file).
 */
const INHERITED_SHIP_MARKERS = ["SHIP_PLATTER_RERUN"];

export function hermeticGitEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const inherited: NodeJS.ProcessEnv = { ...process.env };
  for (const key of INHERITED_SHIP_MARKERS) delete inherited[key];
  const env: NodeJS.ProcessEnv = { ...inherited, ...extra };
  for (const key of Object.keys(env)) {
    if (key.startsWith("GIT_")) delete env[key];
  }
  env.GIT_CONFIG_COUNT = "1";
  env.GIT_CONFIG_KEY_0 = "safe.bareRepository";
  env.GIT_CONFIG_VALUE_0 = "all";
  return env;
}
