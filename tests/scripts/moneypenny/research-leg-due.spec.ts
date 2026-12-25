import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "@rstest/core";
import {
  dueOnFreshMain,
  legDue,
  legDueNow,
  main,
  openResearchPrs,
} from "../../../scripts/moneypenny/research-leg-due.mjs";

// WHEN another run already holds or landed a leg's event, the leg SHALL start no Claude session;
// and WHEN the check itself cannot tell, the session SHALL run: research must still be collected.

const ID = "ism-services-2027-01-07";

describe("legDue", () => {
  it("runs the session when main still lists the event and no PR holds it", () => {
    expect(legDue({ id: ID, openPrs: [], dueIds: ["other", ID] }).due).toBe(true);
  });

  it("starts nothing while a research PR for the event is open, and names it", () => {
    const a = legDue({ id: ID, openPrs: [9701], dueIds: [ID] });
    expect(a.due).toBe(false);
    expect(a.reason).toContain("#9701");
  });

  it("starts nothing once main no longer lists the event", () => {
    expect(legDue({ id: ID, openPrs: [], dueIds: ["other"] }).due).toBe(false);
  });

  it("does not match on part of an id", () => {
    expect(legDue({ id: "mu-2026", openPrs: [], dueIds: ["mu-2026-12-16-print"] }).due).toBe(false);
  });
});

describe("legDueNow", () => {
  it("skips the scan when an open PR already answers", () => {
    let scans = 0;
    const a = legDueNow(ID, {
      openPrs: () => [9701],
      dueIds: () => {
        scans += 1;
        return [ID];
      },
    });
    expect([a.due, scans]).toEqual([false, 0]);
  });

  it("runs the session, and says so, when the PR read fails", () => {
    const a = legDueNow(ID, {
      openPrs: () => {
        throw new Error("HTTP 403: API rate limit exceeded");
      },
      dueIds: () => [],
    });
    expect([a.due, a.failed]).toEqual([true, true]);
    expect(a.reason).toContain("rate limit");
  });

  it("runs the session when the scan throws or prints something that is not a list", () => {
    const boom = legDueNow(ID, {
      openPrs: () => [],
      dueIds: () => {
        throw new Error("no ledgers");
      },
    });
    const shape = legDueNow(ID, {
      openPrs: () => [],
      dueIds: () => null as unknown as string[],
    });
    expect([boom.due, shape.due, shape.failed]).toEqual([true, true, true]);
  });
});

describe("openResearchPrs", () => {
  it("asks for this repo's own research branch only", () => {
    const asked: string[] = [];
    const open = openResearchPrs(ID, {
      rest: (path) => {
        asked.push(path);
        return [{ number: 12 }];
      },
    });
    expect(open).toEqual([12]);
    expect(decodeURIComponent(asked[0] ?? "")).toMatch(
      new RegExp(`^pulls\\?state=open&head=[^:&]+:research/${ID}$`),
    );
  });
});

describe("dueOnFreshMain", () => {
  const fake = (scan: () => string) => {
    const calls: { cmd: string; args: string[]; cwd?: string }[] = [];
    const run = (cmd: string, args: string[], opts?: { cwd?: string }) => {
      calls.push({ cmd, args, cwd: opts?.cwd });
      return cmd === "node" ? scan() : "";
    };
    return { calls, run };
  };

  it("scans the fetched main in its own tree, never the leg's checkout", () => {
    const { calls, run } = fake(() => JSON.stringify([{ id: ID }, { id: "b" }]));
    expect(dueOnFreshMain({ run })).toEqual([ID, "b"]);
    const tree = calls.find((c) => c.args[0] === "worktree" && c.args[1] === "add")?.args.at(-2);
    expect(calls[0]?.args.slice(0, 1)).toEqual(["fetch"]);
    expect(calls.find((c) => c.cmd === "node")?.cwd).toBe(tree);
    const moves = calls.filter((c) => ["checkout", "reset", "switch"].includes(c.args[0] ?? ""));
    expect(moves).toEqual([]);
  });

  it("cleans the tree up when the scan fails, and passes the failure on", () => {
    const { calls, run } = fake(() => {
      throw new Error("scan broke");
    });
    expect(() => dueOnFreshMain({ run })).toThrow("scan broke");
    const tree = calls.find((c) => c.args[1] === "add")?.args.at(-2) ?? "";
    expect(existsSync(join(tree, ".."))).toBe(false);
    expect(calls.at(-1)?.args).toEqual(["worktree", "prune"]);
  });
});

describe("the CLI", () => {
  const cli = (args: string[], look?: Parameters<typeof main>[1]) => {
    const log: string[] = [];
    const out: string[] = [];
    main(args, { ...look, log: (l) => log.push(l), output: (l) => out.push(l) });
    return { log, out };
  };

  it("writes the output and prints one line", () => {
    const { log, out } = cli([ID], { look: () => ({ due: false, reason: "#1 is open" }) });
    expect(out).toEqual(["due=false"]);
    expect(log).toEqual([`::notice::research leg ${ID}: #1 is open.`]);
  });

  it("fails open with a warning when it is wired without an id", () => {
    const { log, out } = cli([]);
    expect(out).toEqual(["due=true"]);
    expect(log[0]).toMatch(/^::warning::/);
  });
});

describe("moneypenny-events.yml wires it", () => {
  const yml = readFileSync(join(process.cwd(), ".github/workflows/moneypenny-events.yml"), "utf8");
  const job = yml.slice(yml.indexOf("\n  build-events:"), yml.indexOf("\n  assess-judge:"));

  it("checks before the session, and only a clear false stops it", () => {
    const check = job.indexOf("scripts/moneypenny/research-leg-due.mjs");
    const session = job.indexOf("uses: anthropics/claude-code-action@");
    expect(check).toBeGreaterThan(-1);
    expect(check).toBeLessThan(session);
    expect(job).toContain(
      "if: steps.gate.outputs.armed == 'true' && steps.leg.outputs.due != 'false'",
    );
  });

  it("a broken check step cannot fail the leg", () => {
    const step = job.slice(job.indexOf("- id: leg"), job.indexOf("run: node scripts/moneypenny/"));
    expect(step).toContain("continue-on-error: true");
  });

  it("the cost meter reports a leg that was not needed, never a death", () => {
    const at = job.indexOf("name: Record this session's cost");
    const body = job.slice(at, job.indexOf("\n      - if:", at));
    const run = body
      .slice(body.indexOf("run: |") + "run: |".length)
      .replaceAll("${{ matrix.event.id }}", ID);
    const said = (due: string) =>
      execFileSync("bash", ["-e"], {
        input: run,
        encoding: "utf8",
        env: { PATH: process.env.PATH, LEG_DUE: due, GITHUB_STEP_SUMMARY: "/dev/null" },
      });
    expect(said("false")).toContain("not needed");
    expect(said("false")).not.toContain("died");
    expect(said("true")).toContain("died before Claude Code ran");
  });
});
