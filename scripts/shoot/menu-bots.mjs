// Visual harness for "Your bots" in the member menu (#7673) — the pause and the fleet halt, two
// taps from any page, from the REAL built shell over stub `/api/settings` and `/api/controls`.
// Frames, phone first (docs/PICTURES.md → Screenshots):
//   · menu-bots-phone    — the fleet owner opens the menu on the Bots page: the halt, then each own bot
//   · menu-bots-confirm  — the halt's confirming step
//   · menu-bots-halted   — the fleet hold and a suspended bot: ■ and the word, not hue alone
//   · menu-bots-desktop  — the same menu with room, no new concept
// The fixture is a sample: the owner's two bots, one trading, one switched off by its owner.
// Usage: npm run build --prefix app && npx tsx scripts/shoot/menu-bots.mjs [outdir]
import { profileStubs } from "./profile-fixture.mjs";
import { openShell } from "./shell.mjs";

const bots = (suspended) => [
  { id: "sauron", name: "Sauron", kind: "bot", hostConfigured: true, profile: null, suspended },
  {
    id: "day-trader",
    name: "The Day Trader",
    kind: "bot",
    hostConfigured: true,
    profile: null,
    suspended: true,
  },
];
const fleet = (allSuspended) => ({
  owner: true,
  fleet: {
    allSuspended,
    bots: [
      { id: "sauron", displayName: "Sauron", suspended: false },
      { id: "day-trader", displayName: "The Day Trader", suspended: true },
      { id: "rumor-trader", displayName: "The Rumor Trader", suspended: false },
    ],
    companionModel: "m",
    companionModels: ["m"],
  },
});

const state = { held: false };
const { page, origin, shoot, close } = await openShell({
  name: "menu-bots",
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  stubs: {
    ...profileStubs([]),
    "/api/onboarding": { viewerName: "Sam" },
    "/api/settings": () => ({
      accounts: bots(false),
      fleetSuspended: state.held,
      timezones: [],
    }),
    "/api/controls": () => fleet(state.held),
    "/api/bots": { houseMode: "observe", bots: [], notRunning: [], canFollow: false, note: "" },
  },
});
const hideDock = () => page.addStyleTag({ content: ".mp-dock{display:none!important}" });
const open = async () => {
  await page.getByRole("button", { name: "Member menu" }).click();
  await page.getByRole("region", { name: "Your bots" }).waitFor();
  await page.waitForTimeout(250); // the menu's 120ms reveal, finished
};

await page.goto(`${origin}/app/bots`);
await hideDock();
await open();
await page.getByRole("button", { name: /Suspend every bot/ }).waitFor();
await shoot("menu-bots-phone");

await page.getByRole("button", { name: /Suspend every bot/ }).click();
await page.getByRole("button", { name: "Yes, suspend all" }).waitFor();
await shoot("menu-bots-confirm");

state.held = true;
await page.goto(`${origin}/app/bots`);
await hideDock();
await open();
await page.getByText("ALL BOTS SUSPENDED").waitFor();
await shoot("menu-bots-halted");

state.held = false;
await page.setViewportSize({ width: 1280, height: 900 });
await page.goto(`${origin}/app/bots`);
await hideDock();
await open();
await page.getByRole("button", { name: /Suspend every bot/ }).waitFor();
await shoot("menu-bots-desktop");

await close();
