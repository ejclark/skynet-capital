// Visual harness for the weekly planning page (/app/week, plan #8677) — the REAL built shell
// (app/dist) over a stub API serving the committed proposal. Walks all five steps at 390, phone
// frame first (docs/PICTURES.md → Screenshots): last week, your calls, a queue card, your week, the
// lock-in summary, then the locked-in seal. The POST is stubbed too (every /api/** route answers
// with the same stub table), so nothing reaches GitHub.
// Usage: npm run build --prefix app && node scripts/shoot/week-plan.mjs [outdir]
import { readdirSync, readFileSync } from "node:fs";
import { openShell } from "./shell.mjs";

const [latest] = readdirSync("docs/week-plans").sort().reverse();
const plan = JSON.parse(readFileSync(`docs/week-plans/${latest}`, "utf8"));
const lockedAt = "2026-12-15T03:00:00.000Z";
let locked = false;
const record = {
  week: plan.week,
  picks: { [plan.items[4].number]: "first", [plan.items[6].number]: "later" },
  note: "Finish the live chat's filing fixes, then polish the trade form on phone.",
  quietUntil: plan.endsAt.slice(0, 10),
  lockedAt,
  url: "https://github.com/ejclark/skynet-capital/issues/8677",
};

const { page, origin, shoot, close } = await openShell({
  name: "week-plan",
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  stubs: {
    "/api/week-plan": () =>
      locked
        ? { ok: true, record, moves: [] }
        : { plan, record: null, recordUnread: false, canLock: true },
  },
});

await page.goto(`${origin}/app/week`);
await page.getByText("Let's plan the week.").waitFor();
await shoot("week-1-last-week-390");
await page.getByRole("button", { name: "Start →" }).click();
await shoot("week-2-calls-390");
await page.getByRole("button", { name: "On to the queue →" }).click();
for (let i = 0; i < 4; i++) await page.locator(".wk-pick.is-on").click();
await page.locator(".wk-pick", { hasText: "First" }).click();
await page.locator(".wk-pick.is-on").click();
await page.waitForTimeout(400);
await shoot("week-3-card-390");
await page.locator(".wk-pick", { hasText: "Later" }).click();
await page.getByRole("button", { name: "Keep Claude's picks for the rest →" }).click();
await page.locator("textarea").fill(record.note);
await page.getByText("Not until next week's plan").click();
await shoot("week-4-your-week-390");
await page.getByRole("button", { name: "Review →" }).click();
await shoot("week-5-lock-390");
locked = true;
await page.getByRole("button", { name: "Lock in the week" }).click();
await page.getByText("The week is locked in.").waitFor();
await page.waitForTimeout(700);
await shoot("week-6-locked-390");

await page.setViewportSize({ width: 1280, height: 900 });
await shoot("week-6-locked-desktop");
await close();
