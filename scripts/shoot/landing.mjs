// Visual harness for the home screen (/app/, #8189) and Campaign (/app/campaign; the landing page
// of #7077, Campaign mission control since #7487): one window
// at a time — Overview (the question box, your next step, the rest at a glance), Market (the whole
// market), Calendar (R&D's market calendar over one-line stories and events) — from the REAL built
// shell over a stub API. The
// edition is the checked-in one, read through the same `editionView` the server answers with, at a
// pinned instant so its dated items are cut the same way every run. Frames:
//   · home-phone             — 390, the home screen: the tower's still, "Needs you" (two positions
//                              to review, the best quest), the five app tiles two to a row (#8189)
//   · home-desktop           — 1280, the home with room: the taller tower box, the tiles in one row
//   · landing-phone-overview — 390, the first screen: the trail, the Overview window, its ask box,
//                              your next step and the rest at a glance (#7487)
//   · landing-phone          — 390, the Market window: all 12 fund rows (Lines, Week) with their
//                              20-day range marks, the trail showing Overview → Market
//   · landing-phone-lines    — 390, the same numbers as Lines, period Month
//   · landing-phone-tiles    — 390, the same numbers as Tiles, period YTD
//   · landing-phone-calendar — 390, the calendar: R&D's head (arrows, range, Day · Week · Month),
//                              week headers naming closures, the week's stories, then the coming days, ◆ marked
//   · landing-phone-story    — 390, the lead story opened from its one line
//   · landing-phone-ask      — 390, the lead story's asks: "Is this a chance to buy?" answered by the
//                              record, and what members asked about its names (#7077 slice 2)
//   · landing-desktop-overview — 1280, Overview with the waypoints rail beside it
//   · landing-desktop        — 1280, the Market window given room, no new concepts
//   · landing-desktop-calendar — 1280, the calendar with R&D's month grid beside its rows (AT11)
// JPEG ≤100KB (docs/PICTURES.md).
// Usage: npm run build --prefix app && npm run shoot:landing [outdir]
import { campaignById } from "../../src/domain/campaigns.ts";
import { editions, editionView } from "../../src/domain/edition.ts";
import { goHome } from "./lib.mjs";
import { openShell } from "./shell.mjs";

const view = editionView(
  editions(),
  new Date("2026-11-08T15:00:00Z"),
  (id) => campaignById(id)?.title,
);

const held = (symbol, plainName, quantity, price, dayPct, dayTone, weightPct, pl, returnPct) => ({
  symbol,
  display: symbol,
  plainName,
  detail: "",
  isOption: false,
  quantity,
  price,
  dayPct,
  dayTone,
  totalPlRaw: pl,
  returnPct,
  weightPct,
});

const { page, origin, shoot, close } = await openShell({
  name: "landing",
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  stubs: {
    "/api/edition": view,
    // The home's "Needs you" (#8189): one paper account, two positions off their plan, one quest.
    "/api/settings": { accounts: [{ id: "paper-1", name: "Paper", kind: "human" }] },
    "/api/desk/paper-1": {
      generatedAt: "2026-11-08T15:00:00Z",
      desk: {
        id: "paper-1",
        name: "Paper",
        kind: "human",
        // The full position shape: the desktop side panels' held names read price, day move and
        // weight, and crashed on the bare rows the phone home alone needed (#8541).
        positions: [
          held("NVDA", "Shares of NVIDIA", "10", "$182.40", "−1.80%", "neg", 48, -42, "-3.1%"),
          held("AMD", "Shares of AMD", "5", "$141.05", "−0.60%", "neg", 31, -12, "-1.4%"),
          held("AAPL", "Shares of Apple", "3", "$228.90", "+0.40%", "pos", 21, 20, "+2.0%"),
        ],
      },
    },
    "/api/quests": {
      available: true,
      asOf: "2026-11-08T15:00:00Z",
      unread: [],
      quests: [
        {
          source: "position",
          houseCall: "take",
          move: { symbol: "AAPL", label: "Sell a covered call on AAPL" },
        },
      ],
    },
    // The desktop side panels (#8297) stand beside the home at 1280 and read the journal and the
    // filings index; an unstubbed read answers `{}`, and the journal card crashed on it (#8541).
    "/api/journal": { available: true, wishesEnabled: true, notes: [] },
    "/api/feedback": { enabled: true, feedbackCount: 0, recent: [], celebrating: [] },
    // One question a member asked in the campaign, so the frame shows the list (#6949 slice 6).
    "/api/campaigns/questions": {
      campaign: "ai-buildout",
      questions: [
        {
          kind: "name",
          subject: "NVDA",
          question: "Does NVDA usually bounce after a drop this big before its print?",
          askedBy: ["Ana", "Ben"],
          askedAt: "2026-11-08T14:00:00Z",
          state: "waiting",
          ahead: 2,
          found: [],
          suggestion: false,
        },
      ],
    },
  },
});

const seg = (label, name) =>
  page.getByRole("group", { name: label }).getByRole("button", { name, exact: true });

await goHome(page, origin);
await page.locator(".home-need").first().waitFor();
await page.waitForTimeout(500);
await shoot("home-phone");

await page.goto(`${origin}/app/campaign`);
await page.evaluate(() => window.localStorage.removeItem("skynet.landing.sector-look"));
await page.reload();
await page.locator(".mctl-window").waitFor();
await page.waitForTimeout(500); // the stage's entrance rise settles (motion.css)
await shoot("landing-phone-overview");

// Into the Market window the way a member gets there: its row under "At a glance".
await page.locator(".mctl-row--go", { hasText: "The whole market" }).click();
await page.locator(".sectors-rows--lines").waitFor();
await page.waitForTimeout(400); // the window's slide settles
await shoot("landing-phone");

await seg("Period", "Month").click();
await shoot("landing-phone-lines");

await seg("View", "Tiles").click();
await seg("Period", "YTD").click();
await shoot("landing-phone-tiles");

await seg("View", "Lines").click();
await seg("Period", "Week").click();
await page.locator(".mctl-link-pill", { hasText: "Calendar" }).click();
await page.locator(".ecal").waitFor();
await page.waitForTimeout(400);
await page.locator(".ecal").scrollIntoViewIfNeeded();
await page.evaluate(() => {
  const top = document.querySelector(".ecal")?.getBoundingClientRect().top ?? 0;
  window.scrollBy(0, top - 100);
});
await shoot("landing-phone-calendar");

const lead = page.locator(".story--lead > .story-row");
await lead.locator(":scope > summary").click();
await page.evaluate(() => {
  const top = document.querySelector(".story--lead")?.getBoundingClientRect().top ?? 0;
  window.scrollBy(0, top - 100);
});
await shoot("landing-phone-story");

await page.locator(".story--lead .story-instinct summary").click();
await page.locator(".story--lead .story-party summary").click();
await page.locator(".story--lead .party-qs").waitFor();
await page.locator(".story--lead .story-ask").scrollIntoViewIfNeeded();
await shoot("landing-phone-ask");

await page.setViewportSize({ width: 1280, height: 900 });
await goHome(page, origin);
await page.locator(".home-need").first().waitFor();
await page.waitForTimeout(1500); // the tower frame compiles and lays over its box
await shoot("home-desktop");

await page.goto(`${origin}/app/campaign`);
await page.locator(".mctl-rail").waitFor();
await page.waitForTimeout(500);
await shoot("landing-desktop-overview");

await page.goto(`${origin}/app/campaign?w=market`);
await page.locator(".sectors-rows--lines").waitFor();
await shoot("landing-desktop");

await page.goto(`${origin}/app/campaign?w=calendar`);
await page.locator(".ecal").waitFor();

await page.evaluate(() => {
  const top = document.querySelector(".ecal")?.getBoundingClientRect().top ?? 0;
  window.scrollBy(0, top - 80);
});
await page.locator(".ecal-grid .eh-grid").waitFor();
await shoot("landing-desktop-calendar");

await close();
