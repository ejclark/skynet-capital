import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { hermeticGitEnv } from "../support/hermetic-git.js";

/**
 * `platter adopt` in a fresh cloud session (#8834). The daily loops Routine could not adopt
 * dependabot #8731 on 2026-12-03, refused twice for two separate reasons:
 *
 * 1. The clone was shallow, so the item and main shared no commit it could see. The base check
 *    compared an empty sha and blamed "a newer main than the platter".
 * 2. Dependabot's capitalized "chore: Bump …" title became the platter commit's subject, and the
 *    commit-msg hook refused it: commitlint's dependabot exemption is anchored at the end of the
 *    whole message, and the platter commit carries trailer lines after the subject.
 */

const TMP = realpathSync(tmpdir());
const SHIP = resolve("scripts/ship.sh");
const run = (cmd: string, args: string[], opts: Parameters<typeof execFileSync>[2] = {}) => {
  try {
    const stdout = execFileSync(cmd, args, { encoding: "utf8", stdio: "pipe", ...opts });
    return { code: 0, stdout: String(stdout), stderr: "" };
  } catch (error) {
    const e = error as { status?: number; stdout?: Buffer | string; stderr?: Buffer | string };
    return { code: e.status ?? -1, stdout: String(e.stdout ?? ""), stderr: String(e.stderr ?? "") };
  }
};

describe("ship platter adopt — a dependabot title boards as a valid subject (#8834)", () => {
  const lower = (title: string) =>
    run("bash", [
      "-c",
      `source "${SHIP}"; platter_subject_lowercase "$1"`,
      "_",
      title,
    ]).stdout.trim();

  /** The commit `platter board` writes: the subject, a blank line, then its Platter-* trailers. */
  const platterCommit = (subject: string) =>
    `${subject}\n\nPlatter-Item: dependabot/github_actions/anthropics/claude-code-action-1.0.290\nPlatter-Sha: 4c58a8a3ad4a\nPlatter-Verify: verify green 2026-12-03T09:00Z\nPlatter-Paths: .github/workflows/claude.yml\n`;
  const commitlint = (message: string) =>
    run(resolve("node_modules/.bin/commitlint"), [], { input: message });

  const TITLE = "chore: Bump anthropics/claude-code-action from 1.0.276 to 1.0.290";

  it("lowercases the first word after the type prefix, with or without a scope", () => {
    expect(lower(TITLE)).toBe("chore: bump anthropics/claude-code-action from 1.0.276 to 1.0.290");
    expect(lower("chore(deps-dev): Bump the playwright group with 3 updates")).toBe(
      "chore(deps-dev): bump the playwright group with 3 updates",
    );
  });

  it("leaves an already lowercase-led or non-conventional title exactly as given", () => {
    expect(lower("fix(ci): restore the npm cache key")).toBe("fix(ci): restore the npm cache key");
    expect(lower("Bump x from 1 to 2")).toBe("Bump x from 1 to 2");
  });

  it("the platter commit carrying dependabot's raw title fails commitlint — the refusal on 2026-12-03", () => {
    expect(commitlint(platterCommit(TITLE)).code).not.toBe(0);
  });

  it("the platter commit carrying the adopted subject passes commitlint", () => {
    const result = commitlint(platterCommit(lower(TITLE)));
    expect(result.stdout + result.stderr).toBe("");
    expect(result.code).toBe(0);
  });

  it("adopt hands board the lowercased title, not the raw one", () => {
    const source = readFileSync(SHIP, "utf8");
    const adopt = source.slice(source.indexOf("cmd_platter_adopt() {"));
    expect(adopt).toContain('flags+=(--subject "$(platter_subject_lowercase "$title")")');
  });
});

describe("ship platter board — a shallow clone compares real shas (#8834)", () => {
  // Plays just enough GitHub for a board to finish: no item PR to read or close, the platter's PR #7
  // whose head is the pushed sha and whose commit count is the platter's real range past main. A
  // board never reaches the real API from a spec.
  const STUB_CURL = `#!/usr/bin/env bash
url=""
for a in "$@"; do case "$a" in http*) url="$a" ;; esac; done
case "$url" in
  *"/pulls/7") out='{"commits":'"$(git rev-list --count origin/main..HEAD)"',"head":{"sha":"'"$(git rev-parse HEAD)"'"}}' ;;
  *"platter/"*) out='[{"number":7}]' ;;
  *"/pulls?"*) out='[]' ;;
  *) out='{}' ;;
esac
printf '%s\\n__SHIP_HTTP__200' "$out"
`;

  let root: string;
  let work: string;
  let env: NodeJS.ProcessEnv;
  const git = (cwd: string, args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8", env, stdio: "pipe" });
  const commit = (cwd: string, file: string, subject: string) => {
    writeFileSync(join(cwd, file), `${file}\n`);
    git(cwd, ["add", "."]);
    git(cwd, ["commit", "-q", "-m", subject]);
  };

  /** An origin whose main holds one seed commit carrying this ship.sh; returns the seed checkout. */
  const makeOrigin = () => {
    root = mkdtempSync(join(TMP, "ship-adopt-shallow-"));
    const bin = join(root, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "curl"), STUB_CURL, { mode: 0o755 });
    writeFileSync(join(bin, "npx"), "#!/usr/bin/env bash\ncat >/dev/null\nexit 0\n", {
      mode: 0o755,
    });
    env = hermeticGitEnv({
      GH_TOKEN: "test-token-never-used",
      PATH: `${bin}:${process.env.PATH ?? ""}`,
    });
    const seed = join(root, "seed");
    git(root, ["init", "-q", "--bare", "-b", "main", "origin.git"]);
    git(root, ["clone", "-q", join(root, "origin.git"), "seed"]);
    git(seed, ["config", "user.email", "spec@example.com"]);
    git(seed, ["config", "user.name", "spec"]);
    // main carries this ship.sh, so the stale-script refusal lets the board through.
    mkdirSync(join(seed, "scripts"));
    writeFileSync(join(seed, "scripts", "ship.sh"), readFileSync(SHIP));
    writeFileSync(join(seed, "envelope.json"), readFileSync("envelope.json"));
    git(seed, ["add", "."]);
    git(seed, ["commit", "-q", "-m", "chore: seed"]);
    git(seed, ["push", "-q", "origin", "main"]);
    return seed;
  };
  const cloneShallow = () => {
    git(root, ["clone", "-q", "--depth", "1", `file://${join(root, "origin.git")}`, "work"]);
    work = join(root, "work");
    git(work, ["config", "user.email", "spec@example.com"]);
    git(work, ["config", "user.name", "spec"]);
  };

  /**
   * Origin: main is seed → b → c, and the item branched from seed (the dependabot PR, opened before
   * main moved on). The work clone is one commit deep, as a cloud session's 50 are against a busy
   * main, and its platter is cut from main's tip, as `platter open` cuts it.
   */
  const setUp = (itemFromSeed = true) => {
    const seed = makeOrigin();
    if (itemFromSeed) git(seed, ["checkout", "-q", "-b", "fix/item"]);
    else git(seed, ["checkout", "-q", "--orphan", "fix/item"]);
    commit(seed, "item.txt", "fix: the item");
    git(seed, ["push", "-q", "origin", "fix/item"]);
    git(seed, ["checkout", "-q", "main"]);
    commit(seed, "b.txt", "feat: main moves on");
    commit(seed, "c.txt", "feat: and on");
    git(seed, ["push", "-q", "origin", "main"]);

    cloneShallow();
    git(work, ["checkout", "-q", "-b", "platter/2026-12-03", "origin/main"]);
    git(work, ["push", "-q", "origin", "platter/2026-12-03"]);
  };

  /**
   * #9067: the platter is already open on origin, cut at b with one item boarded, and main has moved
   * on to d past the clone's one-commit cut-off, the normal state of a platter held for a week. The
   * item branched from d. The clone then does what `cmd_platter_adopt` does with an open platter:
   * fetch it and check it out from FETCH_HEAD. Neither side's history reaches a shared commit, so
   * the catch-up merge refused "unrelated histories" before the board ever deepened the clone.
   */
  const setUpBehind = () => {
    const seed = makeOrigin();
    commit(seed, "b.txt", "feat: main moves on");
    git(seed, ["push", "-q", "origin", "main"]);
    git(seed, ["checkout", "-q", "-b", "platter/2026-12-01"]);
    commit(seed, "boarded.txt", "fix: an item already boarded");
    git(seed, ["push", "-q", "origin", "platter/2026-12-01"]);
    git(seed, ["checkout", "-q", "main"]);
    commit(seed, "c.txt", "feat: and on");
    commit(seed, "d.txt", "feat: and on again");
    git(seed, ["push", "-q", "origin", "main"]);
    git(seed, ["checkout", "-q", "-b", "fix/item"]);
    commit(seed, "item.txt", "fix: the item");
    git(seed, ["push", "-q", "origin", "fix/item"]);

    cloneShallow();
    git(work, ["fetch", "-q", "origin", "platter/2026-12-01"]);
    git(work, ["checkout", "-q", "-B", "platter/2026-12-01", "FETCH_HEAD"]);
  };
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const board = () =>
    run(
      "bash",
      [SHIP, "platter", "board", "fix/item", "--no-verify", "--subject", "fix: the item"],
      {
        cwd: work,
        env,
      },
    );

  it("deepens the clone and boards the item, carrying only the item's own change", () => {
    setUp();
    expect(git(work, ["rev-parse", "--is-shallow-repository"]).trim()).toBe("true");
    const { code, stdout, stderr } = board();
    expect(stderr).not.toContain("Not a valid object name");
    expect(stderr).not.toContain("newer main than the platter");
    expect(stdout).toContain("boarded fix/item as");
    expect(code).toBe(0);
    expect(git(work, ["show", "--name-only", "--format=", "HEAD"]).trim()).toBe("item.txt");
  });

  it("refuses by name, not as a newer main, when the item shares no commit with main", () => {
    setUp(false);
    const before = git(work, ["rev-parse", "HEAD"]);
    const { code, stderr } = board();
    expect(code).toBe(1);
    expect(stderr).toContain("shares no commit with origin/main");
    expect(stderr).not.toContain("newer main than the platter");
    expect(stderr).not.toContain("Not a valid object name");
    expect(git(work, ["rev-parse", "HEAD"])).toBe(before);
  });

  it("catches up an open platter behind main before boarding, from a shallow clone (#9067)", () => {
    setUpBehind();
    expect(run("git", ["merge-base", "HEAD", "origin/main"], { cwd: work, env }).code).not.toBe(0);
    const { code, stdout, stderr } = board();
    expect(stderr).not.toContain("did not complete cleanly");
    expect(stderr).not.toContain("unrelated histories");
    expect(stdout).toContain("merged origin/main into the platter (2 commit(s))");
    expect(stdout).toContain("boarded fix/item as");
    expect(code).toBe(0);
    expect(git(work, ["show", "--name-only", "--format=", "HEAD"]).trim()).toBe("item.txt");
    expect(git(work, ["log", "--format=%s", "HEAD~1"]).split("\n")).toContain(
      "fix: an item already boarded",
    );
  });
});
