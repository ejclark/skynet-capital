import { readFileSync } from "node:fs";
// @ts-expect-error — the shoot harness is plain ESM JS with no type declarations (scripts/, not src/)
import { goHome, LAST_APP_KEY } from "../../../scripts/shoot/lib.mjs";

/**
 * A shoot that photographs the home after visiting one of the five apps (#8541). The app reopens
 * the last app on a fresh load of bare `/app/` (app/src/shell/last-app.ts, #8189 slice 2), and a
 * shoot's `page.goto` is always a fresh load, so `shoot:landing` went to `/app/` after Campaign,
 * landed on Campaign, and timed out waiting for the home.
 *
 * The browser is faked here: its `goto` applies the app's reopen rule (bare `/app/` with a
 * recorded app lands on that app's root), and `evaluate` runs against the fake's storage. The real
 * rule's file is read below so the key the harness clears cannot drift from the key the app reads.
 */

const APP_ROOTS = ["/campaign", "/accounts", "/trade", "/activity", "/research"];

function fakePage(storage: Map<string, string>) {
  let url = "";
  return {
    url: () => url,
    goto(target: string) {
      const { pathname, search, hash } = new URL(target);
      const recorded = storage.get(LAST_APP_KEY);
      const reopen = pathname === "/app/" && !search && !hash && APP_ROOTS.includes(recorded ?? "");
      url = reopen ? new URL(`/app${recorded}`, target).href : target;
      // The page records the app it lands on, as useRecordLastApp does.
      const app = APP_ROOTS.find((r) => new URL(url).pathname.startsWith(`/app${r}`));
      storage.set(LAST_APP_KEY, app ?? "home");
    },
    evaluate<A>(fn: (arg: A) => unknown, arg: A) {
      const g = globalThis as { window?: unknown };
      const was = g.window;
      g.window = {
        localStorage: {
          removeItem: (k: string) => storage.delete(k),
          setItem: (k: string, v: string) => storage.set(k, v),
          getItem: (k: string) => storage.get(k) ?? null,
        },
      };
      try {
        return fn(arg);
      } finally {
        g.window = was;
      }
    },
  };
}

describe("shoot harness — going home after visiting an app (#8541)", () => {
  const origin = "http://127.0.0.1:4321";

  it("lands on the home, not the app visited before it", async () => {
    const storage = new Map<string, string>();
    const page = fakePage(storage);
    await page.goto(`${origin}/app/campaign`);
    expect(storage.get(LAST_APP_KEY)).toBe("/campaign");

    await goHome(page, origin);
    expect(page.url()).toBe(`${origin}/app/`);
  });

  it("clears the same key the app's reopen rule reads", () => {
    const rule = readFileSync("app/src/shell/last-app.ts", "utf8");
    expect(rule).toContain(`const KEY = "${LAST_APP_KEY}";`);
  });

  it("is how shoot:landing loads the home, both times", () => {
    const script = readFileSync("scripts/shoot/landing.mjs", "utf8");
    expect(script).not.toMatch(/page\.goto\(`\$\{origin\}\/app\/`\)/);
    expect(script.match(/goHome\(page, origin\)/g)).toHaveLength(2);
  });
});
