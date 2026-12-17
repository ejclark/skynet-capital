import { readFileSync } from "node:fs";

// Ladder-seam wiring gate — every desk execution seam the server hands its routes passes through
// the ladder gate (`ladder-seam-gate.ts`) first.
//
// The routes already ask the ladder before review, but a seam is "the gate" by its own doctrine
// (`trade-service.ts`): anything that reaches `config.submitTrade`, `submitOptionTrade` or
// `submitDraftOrder` must meet the same refusal, so the UI and the routes are never the only
// enforcement. The guard is a wrapper applied at the boot, outside the protected identity gate —
// which makes it one line a refactor could quietly drop while every unit spec stays green. This
// scan is what notices. Tested in both directions: it must FIND the three assignments, and each
// must read from the gated binding, never the raw `desk`.

const BOOT = "src/scripts/serve-dashboard.ts";
const SEAMS = ["submitTrade", "submitOptionTrade", "submitDraftOrder"] as const;

describe("ladder-seam wiring — the boot hands routes only gated seams", () => {
  const source = readFileSync(BOOT, "utf8");
  const gatedBinding = /const\s+(\w+)\s*=\s*gateDeskSeams\(/.exec(source)?.[1];

  it("wraps the desk seams in gateDeskSeams", () => {
    expect(gatedBinding).toBeDefined();
  });

  it.each(SEAMS)("wires %s from the gated binding, never the raw desk", (seam) => {
    const from = new RegExp(`${seam}:\\s*(\\w+)\\.`).exec(source)?.[1];
    expect(from).toBeDefined();
    expect(from).toBe(gatedBinding);
  });
});
