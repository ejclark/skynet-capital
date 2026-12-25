import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "@rstest/core";

// WHEN the work dial refuses (`halt`, or the spend brake), the discovery pass SHALL take nothing
// and end green. work-gate.mjs answers a refusal with exit 3, and under `set -euo pipefail` that killed
// the step before the `asks=[]` line written for it: four red runs in a row, 2026-12-21..24, for a
// dial Eric had set on purpose. A gate that is broken (any other exit) still fails the run.

const YML = readFileSync(".github/workflows/moneypenny-discovery.yml", "utf8");
const PLAN = YML.slice(YML.indexOf("- id: plan"));
/** The step's own bash, up to the first line that needs an open gate. */
const GATE = PLAN.slice(PLAN.indexOf("run: |") + "run: |".length, PLAN.indexOf("CEILING="));

describe("the discovery pass at a refused gate", () => {
  let dir = "";
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "discovery-gate-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const run = (exit: number, stdout: string) => {
    const node = join(dir, "node");
    writeFileSync(node, `#!/bin/sh\necho '${stdout}'\nexit ${exit}\n`);
    chmodSync(node, 0o755);
    const output = join(dir, "output");
    writeFileSync(output, "");
    const { status } = spawnSync("bash", ["-e"], {
      input: `${GATE}\necho took=asks >> "$GITHUB_OUTPUT"\n`,
      encoding: "utf8",
      env: { PATH: `${dir}${delimiter}${process.env.PATH}`, GITHUB_OUTPUT: output },
    });
    return { status, output: readFileSync(output, "utf8").trim() };
  };

  it("ends green with nothing taken when the dial says halt", () => {
    const refused = '{"position":"halt","dispatch":false,"reason":"refused: work-mode is halt"}';
    expect(run(3, refused)).toEqual({ status: 0, output: "asks=[]" });
  });

  it("goes on when the gate is open", () => {
    const cleared = '{"position":"normal","dispatch":true,"reason":"cleared","caps":{}}';
    expect(run(0, cleared)).toEqual({ status: 0, output: "took=asks" });
  });

  it("stays red when the gate itself broke", () => {
    expect(run(1, "")).toEqual({ status: 1, output: "" });
  });
});
