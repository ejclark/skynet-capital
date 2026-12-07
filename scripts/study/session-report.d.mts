// Type surface for session-report.mjs (`allowJs` is off; same arrangement as readout.d.mts).

export function printSession(
  trace: Record<string, unknown>[],
  metrics: { findings: { kind: string }[] } & Record<string, unknown>,
  worldLog?: { unstubbed: string[]; writes: unknown[] },
): void;
