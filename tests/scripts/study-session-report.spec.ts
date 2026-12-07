import { afterEach, beforeEach, describe, expect, it, rstest } from "@rstest/core";
import { printSession } from "../../scripts/study/session-report.mjs";

/**
 * The recorder's console report reads every trace record session.mjs wrote, and a phone `type`
 * with no keyboard (#8126) writes a refused record with no before, after or scroll (#8227).
 */
describe("printSession — a trace carrying a refused record", () => {
  let log: ReturnType<typeof rstest.spyOn>;
  beforeEach(() => {
    log = rstest.spyOn(console, "log").mockImplementation(() => undefined);
  });
  afterEach(() => {
    log.mockRestore();
  });
  const lines = () => log.mock.calls.map((call: unknown[]) => String(call[0]));

  const played = {
    step: 1,
    action: { kind: "scroll", dir: "down", screens: 1 },
    before: { view: "/app/", textHash: "a" },
    after: { view: "/app/", textHash: "a" },
    scroll: { before: 0, after: 844, samples: [0, 844] },
    shifts: [],
    settled: true,
    blocked: [],
    findings: [],
  };
  const refused = {
    refused: "no keyboard is open: nothing is focused for typing",
    ms: 1200,
    action: { kind: "type", text: "NVDA" },
    focused: "nothing",
    findings: [],
  };

  it("says what was refused and why, and still reports the played actions around it", () => {
    printSession([played, refused], { findings: [], steps: 1 });
    expect(lines()).toContain("  refused type: no keyboard is open: nothing is focused for typing");
    expect(lines()).toContain("  #1 scroll down 1");
    expect(lines()).toContain("  findings: 0 (none)");
  });
});
