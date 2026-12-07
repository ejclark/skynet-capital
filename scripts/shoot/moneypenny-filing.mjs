// Visual harness for a filing's card in Moneypenny's chat — from the REAL built shell (app/dist)
// over a stub API. #8673 (a member: "did the filing go through? … should I file it again?"): every
// filing card says where it stands. Two frames at 390px, the pane expanded:
//   moneypenny-filing-draft  an earlier card filed and being built, one dropped, and a fresh draft
//                            of hers waiting on the member's tap, its consent line above Submit
//   moneypenny-filing-filed  the same pane after the tap: "Filed as issue #N · waiting to be picked"
//   moneypenny-filing-asking the member asks to file again: her question, and no canned moves (#7668)
// Also the frame for the chat's buttons and chips (#8674, #7668, #7543): same surface.
// Usage: npm run build --prefix app && npm run shoot:moneypenny-filing [outdir]
import { profileStubs } from "./profile-fixture.mjs";
import { openShell } from "./shell.mjs";

const onboarding = {
  linked: true,
  viewerId: "member-jordan",
  viewerName: "Jordan",
  milestone: { id: "onboarding", code: "M·01", title: "Onboarding", desc: "" },
  steps: ["connect", "first-message", "first-trade"].map((id) => ({
    id,
    title: id,
    detail: "",
    points: 10,
    route: "/app/accounts",
    done: true,
  })),
  done: 3,
  total: 3,
  points: 30,
  totalPoints: 30,
  complete: true,
  account: { id: "human-jordan", displayName: "Jordan", equity: 1_000_000, cash: 1_000_000 },
};

const filing = (issueNumber, title, status) => ({
  issueNumber,
  title,
  kind: "feature",
  filedAt: "2026-12-01T10:00:00Z",
  url: `https://github.com/example/app/issues/${String(issueNumber)}`,
  status,
});
let filed = false;
const feedbackIndex = () => ({
  enabled: true,
  coachEnabled: false,
  followupEnabled: false,
  appVersion: "1.129.0",
  feedbackCount: 2,
  celebrating: [],
  recent: [
    filing(812, "Show the strike beside the premium", "building"),
    ...(filed ? [filing(840, "Keep the dock's moves on one row", "open")] : []),
  ],
});

const { page, origin, shoot, close } = await openShell({
  name: "moneypenny-filing",
  viewport: { width: 390, height: 844 },
  quality: 62,
  stubs: {
    "/api/onboarding": onboarding,
    ...profileStubs([{ id: "human-jordan", name: "Jordan", kind: "human", suspended: false }]),
    "/api/companion": { enabled: true, disclosure: "" },
    "/api/join": { wired: true, canAddBots: false, classes: [], timezones: [] },
    "/api/playbooks": { linked: true, unlocked: 0, total: 4 },
    "/api/learn": {
      linked: true,
      rank: "Wheeler",
      points: 120,
      totalPoints: 295,
      courses: [],
      celebrating: [],
      engagementCelebrating: [],
      pendingChecks: 0,
    },
  },
});

// Later routes win in Playwright: the filing door answers per method, her chat as a stream.
await page.route("**/api/feedback", (route) => {
  if (route.request().method() !== "POST") return route.fulfill({ json: feedbackIndex() });
  filed = true;
  return route.fulfill({
    json: { ok: true, number: 840, url: "https://github.com/example/app/issues/840" },
  });
});
let turn = 0;
await page.route("**/api/companion/chat", (route) => {
  turn += 1;
  // the second turn: the member asked to file again, and she asks her first question
  if (turn > 1)
    return route.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream" },
      body: 'event: delta\ndata: {"text":"happy to file it. what is missing, and where?"}\n\nevent: done\ndata: {}\n\n',
    });
  return route.fulfill({
    status: 200,
    headers: { "content-type": "text/event-stream" },
    body: [
      `event: handoff\ndata: ${JSON.stringify({
        kind: "feature",
        title: "Keep the dock's moves on one row",
        details: "On a phone the moves wrap to three rows and push the box down.",
      })}\n\n`,
      'event: delta\ndata: {"text":"here is the draft. nothing is filed until you tap."}\n\n',
      "event: done\ndata: {}\n\n",
    ].join(""),
  });
});

const card = (title, details, stamp) => ({
  role: "draft",
  text: `[feature] ${title}\n\n${details}`,
  filing: stamp,
});
const seeded = {
  messages: [
    { role: "user", text: "the premium should show the strike next to it" },
    card(
      "Show the strike beside the premium",
      "On the trade form the premium reads alone; the strike sits two rows up.",
      { state: "filed", number: 812, url: "https://github.com/example/app/issues/812" },
    ),
    { role: "user", text: "and the header could show my rank" },
    card("Show my rank in the header", "The header could carry the member's rank.", {
      state: "dropped",
    }),
    { role: "mp", text: "Moneypenny · dropped — nothing was filed." },
  ],
  introDone: true,
  threads: [],
  flow: "idle",
  note: "",
  coach: [],
  kind: "idea",
};
await page.addInitScript((blob) => {
  localStorage.setItem("sc.moneypenny.v1.member-jordan", blob);
  localStorage.setItem("mp-dock-expanded", "1");
}, JSON.stringify(seeded));

await page.goto(`${origin}/app/accounts?section=milestones&chapter=onboarding`);
const pane = page.getByRole("region", { name: "Conversation with Moneypenny" });
await pane.getByText(/Being built/).waitFor();
const box = page.getByLabel("Message Moneypenny");
await box.fill("the moves wrap to three rows on my phone");
await box.press("Enter");
await page.getByRole("button", { name: "Submit" }).waitFor();
await page.waitForTimeout(300);
await shoot("moneypenny-filing-draft");

await page.getByRole("button", { name: "Submit" }).click();
await pane
  .getByText(/waiting to be picked/)
  .first()
  .waitFor();
await page.waitForTimeout(2400);
await shoot("moneypenny-filing-filed");

// #7668: the member asks to file again; while she asks her questions the row holds no canned moves.
await page.getByRole("button", { name: /^File (new )?feedback$/ }).click();
await pane.getByText(/what is missing, and where/).waitFor();
await page.waitForTimeout(300);
await shoot("moneypenny-filing-asking");

await close();
