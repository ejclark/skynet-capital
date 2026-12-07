import { spawnSync } from "node:child_process";
import { delimiter } from "node:path";
import { NO_LIVE_GITHUB_BIN, NO_LIVE_GITHUB_ENV } from "../../rstest.config";

// #8289 slice 2: a test never reaches the real GitHub. In a signed-in session a spec that ran bare
// `gh` spent the one REST allowance every session shares (40 calls per `npm test`, 2026-11-24);
// rstest.config.ts runs every test signed out, the way CI's `verify` job already does. This spec
// fails if that env stops reaching the tests, or stops reaching what a test spawns.
// #8934: blank tokens alone passed on signed-out CI but not on a signed-in Mac, where gh reads its
// keychain. So the first `gh` on PATH is a stand-in that refuses, and this spec checks that too.
describe("no live GitHub in a test", () => {
  it("runs every test with blank tokens and an empty gh config", () => {
    for (const [name, value] of Object.entries(NO_LIVE_GITHUB_ENV)) {
      expect(process.env[name] ?? "", name).toBe(value);
    }
  });

  it("puts the refusing gh first on PATH", () => {
    expect((process.env.PATH ?? "").split(delimiter)[0]).toBe(NO_LIVE_GITHUB_BIN);
  });

  // Each of these returns a token or reaches the API on a signed-in machine running the real gh.
  it.each([[["auth", "token"]], [["api", "user"]], [["pr", "list", "--limit", "1"]]])(
    "leaves a spawned `gh %j` refused before any request",
    (args) => {
      const r = spawnSync("gh", args, { encoding: "utf8", env: process.env });
      expect(r.error).toBeUndefined();
      expect(r.status).toBe(4);
      expect(r.stdout).toBe("");
      expect(r.stderr).toContain("no live GitHub in a test");
    },
  );
});
