# The information model — what a signed-in member sees, keyed

_Phase 1 of the route-architecture plan (Eric, 2026-09-26: "figure out the information
architecture first. the tighter we can group information through organized data structures.. the
more this elegance will come out in our designs"). This page is read from the **types**, never
from the pages: every row cites the TypeScript type that defines the entity and the endpoint that
serves it. Slice 1a is the model (§1–§4); slice 1b, the wargame, settled the groups, the joints
and the missing entities (§5–§7) and wrote the decision down (§8); the pages follow._

**How to read it.** Six keys join everything a member sees — **account · symbol · date/range ·
rung · playbook · event** — plus four the code carries that the plan's list left out: **order ·
position · decision · member** — the last under every progression entity, and always the viewer,
never an account (#888) — and an eleventh the wargame found, **persona** (§5.8), and a twelfth the landing page added, **campaign** (§5.9, #6949). A page is a set of
entities that share a key; a *joint* is a key two groups
share. The calendar is the date key made visible; the account switcher is the account key; the
ticket's symbol field is the symbol key.

## 1. The picture

```mermaid
---
title: What a member sees, joined by its keys
---
erDiagram
    accTitle: The information model
    accDescr: The entities a signed-in member sees, joined by the account, symbol, date, rung and playbook keys. Dashed lines are joins the app would need; solid lines exist in a payload today.
    direction TB
    MEMBER["Member (viewer)"] {
        string memberId PK
    }
    ACCOUNT {
        string accountId PK
        string kind "human or bot"
    }
    POSITION {
        string accountId FK
        string symbol FK
        string expiration "options only"
    }
    ORDER_ROW["Order / fill"] {
        string orderId PK
        string accountId FK
        string symbol FK
        string at "date"
    }
    DECISION["Needs-a-decision card"] {
        string accountId FK
        string symbol FK
    }
    GUIDANCE["Position guidance"] {
        string symbol PK
        string untilDate "date"
    }
    MARKET_EVENT["Research event + calls"] {
        string eventId PK
        string date
        string symbols "zero or more"
    }
    PLAYBOOK["House playbook"] {
        string playbookId PK
        string symbols "basket"
        string window "relative, D-20 .. D-6"
    }
    SUBSCRIPTION {
        string accountId FK
        string playbookId FK
        string mode
    }
    RUNG["Rung / milestone"] {
        string code PK
    }
    FILING["Feedback filing"] {
        int issueNumber PK
        string memberId FK
    }
    CALENDAR["Day range (lens)"] {
        string start
        string finish
    }
    MEMBER ||--o{ ACCOUNT : owns
    MEMBER ||--o{ FILING : files
    MEMBER ||--o{ RUNG : earns
    ACCOUNT ||--o{ POSITION : holds
    ACCOUNT ||--o{ ORDER_ROW : places
    ACCOUNT ||--o{ DECISION : needs
    ACCOUNT ||--o{ SUBSCRIPTION : runs
    PLAYBOOK ||--o{ SUBSCRIPTION : "is run as"
    RUNG ||--o{ PLAYBOOK : unlocks
    POSITION ||--o| GUIDANCE : "read for its symbol"
    POSITION }o..o{ MARKET_EVENT : "share a symbol"
    PLAYBOOK }o..o{ MARKET_EVENT : "window sits before"
    CALENDAR }o..o{ MARKET_EVENT : "date in range"
    CALENDAR }o..o{ POSITION : "expiry in range"
    CALENDAR }o..o{ GUIDANCE : "until in range"
```

_Caption — the entities a member sees and the keys that join them, read from `app/src/live/*.ts`
and the server views; solid = a relation a payload already carries, dashed = a join the app would
have to make (section 4)._

## 2. The entity table

One row per entity a signed-in member can see. **Type** is the client model (the payload's
mirror); the server view it mirrors is in parentheses. **Keys** use the vocabulary above.
**Shown today** cites the component that renders it and the page that mounts it. **Gated by** is
what hides or disables it (the fog ledger: `docs/FOG-OF-WAR.md`).

### 2a. The account group — a book

| Entity | Type (file:line) | Endpoint (server file:line) | Keys | Relations | Shown today (file:line) | Gated by |
|---|---|---|---|---|---|---|
| Owned account | `OwnedAccount` `app/src/live/settings.ts:10` | `GET /api/settings` `src/server/settings-api-routes.ts:185` | account · member | member owns 0..n; a bot carries `suspended` | `AccountCard` `app/src/routes/settings.tsx:313,430` · switcher `app/src/routes/accounts.tsx:131` · `AccountField` `app/src/routes/trade.tsx:118` · `PlaybooksRail` `app/src/shell/playbooks-section.tsx:28` · a bot's own settings under its switch on that card (`bot-settings.tsx`, #4535 slice 3b: the hardcore build, the forced daily pick's count) | ownership (the session) |
| Net worth (per account + total) | `AccountNetWorthView` / `AccountsNetWorthView` `app/src/live/networth.ts:62,69` (`src/observatory/networth-json-view.ts:144,151`) | `GET /api/accounts/networth` `src/server/content-api-routes.ts:155` | account · date/range (windows 7D·1M·3M·1Y, `networth-json-view.ts:21`) | all-time high; benchmark delta | `HeadVitals` `app/src/shell/head-vitals.tsx` — the Profile head's one vitals line, net worth · today · cash, on every section (`cockpit-head.tsx`, #5072) · `NetWorthCard` `app/src/shell/networth-card.tsx:43` (`app/src/shell/accounts-overview-section.tsx:75`) · roster `networth-summary.tsx:19` (`accounts-overview-section.tsx:97`) | owned accounts only |
| Equity curve | `EquityCurve` `app/src/live/equity-curve.ts:17` (`src/observatory/equity-curve-json-view.ts:32`) | `GET /api/accounts/:id/equity-curve?range=` `src/server/content-api-routes.ts:159` | account · date/range (7D…ALL, `equity-curve.ts:8`) | vs benchmark bars (`hero-chart.tsx:109`) | `HeroChart` `app/src/shell/hero-chart.tsx:93` (`networth-card.tsx:160`) · `RosterSparkline` `app/src/shell/roster-sparkline.tsx:28` (`networth-summary.tsx:64`, `new-high-ceremony.tsx:102`) | owned accounts only (`src/server/equity-curve-routes.ts:39-41`, 404 otherwise — corrected in 1b) |
| Desk tiles + allocation | `Desk` / `DeskTiles` / `DeskAllocation` `app/src/live/desk.ts:150,117,138` (`src/observatory/desk-json-view.ts:206,165`) | `GET /api/desk/:id` `src/server/desk-json-routes.ts:97` (dispatched `content-api-routes.ts:164`) | account | carries positions · decisions · considerations · landmark | `DeskTilesGrid` `app/src/shell/desk-tiles-grid.tsx:23` (`u.$id.index.tsx:81`) · `MoneyStrip` `app/src/shell/money-strip.tsx:63` (`accounts-overview-section.tsx:81`) · hovercard `app/src/shell/desk-hovercard.tsx:19` (`leaderboard.tsx:268`) | none — any id, no ownership check on reads (`desk-json-routes.ts:114-118`) |
| Position (+ lots, next event) | `DeskPosition` / `PositionLot` / `PositionEvent` `app/src/live/desk.ts:27,12,62` (`src/observatory/position-event.ts:26`) | `GET /api/desk/:id` | account · symbol · position · date (`expiresInDays`, `nextEvent.at`) · event (`nextEvent`, label only) | an option's `symbol` is the OCC symbol (`desk.ts:27`) | `PositionsBlotter` `app/src/shell/positions-blotter.tsx:123` (`accounts-positions-section.tsx:40`, `u.$id.index.tsx:96`) · `MapLens`/`RunwayLens` `app/src/shell/positions-lens.tsx:116,224` · `PositionCards` `app/src/shell/position-cards.tsx:25` · `PositionPage` `app/src/shell/position-page.tsx:279` (`?position=`, #5070 slice 6) | — |
| Option position (+ book greeks) | `OptionPositionRow` / `OptionBookGreeks` `app/src/live/options.ts:177,195` | `GET /api/trade/option-positions?participantId=` `src/server/option-positions-route.ts:56` | account · symbol (`underlying` + OCC) · position · date (`expiration`, `daysToExpiry`) | one row per held contract | `OptionPositionsCard` `app/src/shell/option-positions.tsx:273` (`orders-section.tsx:36`) · read by `money-strip.tsx:74`, `guidance-section.tsx:59`, `positions-blotter.tsx` (time decay, $Δ, and the stock price a sold option's row mark reads, `use-row-marks.ts`) | owned accounts only (`src/server/option-positions-route.ts:59-61`, 404 otherwise — corrected in 1b); `available:false` when unlinked |
| Needs-a-decision card | `Decision` `app/src/live/desk.ts:76` (`src/observatory/decisions-view.ts:43`) | rides `GET /api/desk/:id` | account · symbol · position · decision · date (as words: `clocks`, `decisions-view.ts:116-130`) | `primary.href` → `/trade?desk=&symbol=` (`decisions-view.ts:217`) | `MapLens` column `positions-lens.tsx:116` · the row's fact badge (`app/src/live/position-mark.ts`, drawn by `position-guidance-slot.tsx`; #5070) | — |
| Consideration chip | `ConsiderationChip` `app/src/live/desk.ts:105` (`src/observatory/considerations-view.ts:24`) | rides `GET /api/desk/:id` (`desk-json-routes.ts:223-228`) | account · symbol · playbook | a house playbook matching a held symbol | **served, not rendered** — no component reads `Desk.considerations` (`desk.ts:195`) | — |
| Activity event (fill) + reasoning | `DeskActivityEvent` / `ActivityReasoning` `app/src/live/desk.ts:256,279` (`src/observatory/desk-json-view.ts:312`) | `GET /api/desk/:id/activity` `src/server/desk-json-routes.ts:107,122` | account · order · symbol · date (`at`) · playbook (`reasoning.playbookId`) · decision (`reasoning`) | anchor `#act-<orderId>` (`desk.ts:332`) | `LedgerTable` `app/src/shell/ledger-table.tsx:24` (`accounts.tsx:107-123`) · `RecentOrdersStrip` `app/src/shell/recent-orders-strip.tsx:30` (`option-gate.tsx:535`, `trade-gate.tsx:386`) · `FormStrip` `app/src/shell/form-strip.tsx:57` (`networth-card.tsx:68`) | `available:false` without a ledger |
| Order (working / recent) | `DeskOrderRow` / `DeskOrders` `app/src/live/orders.ts:19,44` | `GET /api/trade/orders?participantId=` `src/server/trade-orders-routes.ts:286`; cancel/replace `:290,277` | account · order · symbol · date (`submittedAt`) | `replaces` / `replacedBy` chain | `OrdersSection` `app/src/shell/orders-section.tsx:18` (`trade.tsx:339`) · `OrderReceipt` `app/src/shell/order-receipt.tsx:44` (the sent ticket, follows `replacedBy`) | unlinked / unreachable |
| Order event (live) | `DeskOrderEvent` `app/src/live/desk-events.ts:18` | `GET /api/trade/events?participantId=` (SSE) `src/server/desk-events-route.ts:30` | account · order | promotes the sent ticket's receipt to "filled" | `readReceipt` `app/src/live/order-receipt.ts:123` | bus wired |
| Alert | `DeskAlert` `app/src/live/alerts.ts:11` (`src/server/desk-alerts-route.ts:38`) | `GET /api/trade/alerts?participantId=` `src/server/desk-alerts-route.ts:31` | account · symbol? · date (`at`) | dismissed by `fingerprint` | `DeskAlerts` `app/src/shell/desk-alerts.tsx:67` (`orders-section.tsx:34`) | `dismissable` |
| Pulse (recap) | `DeskPulse` `app/src/live/pulse.ts:61` (`src/observatory/pulse-json-view.ts:62`) | `GET /api/desk/:id/pulse` `src/server/desk-json-routes.ts:107` | account · date/range (weeks, curve) | streaks; the doubling race | `PulseBody` `app/src/routes/u.$id.pulse.tsx:129` — **desk only** | — |
| Heartbeat | `Heartbeat` / `PlaybookHeartbeat` `app/src/live/heartbeat.ts:18,10` (`src/observatory/bot-heartbeat-view.ts:34,24`) | `GET /api/desk/:id/heartbeat` `src/server/desk-json-routes.ts:107` | account (bot) · playbook · date (`since`, `lastPassAt`) | one verdict per subscribed playbook | `PlaybooksHeadLine` `app/src/shell/heartbeat.tsx:33` — "● Running · 7 playbooks ›" on the Profile head's account row (`cockpit-head.tsx`, #5072) and on `/u/:id`'s head (`account-head.tsx`) · `BotPlaybooksSection` `app/src/shell/bot-playbooks.tsx:26` (`accounts.tsx:263`; the Heartbeat section merged into Playbooks, #5073) | bot accounts only (`accounts.tsx:78`) |
| Decision cycle (a bot's pass) | `DecisionCycle` / `DecisionOutcome` / `RefusedIntent` `app/src/live/desk.ts:345,312,336` (`src/observatory/decision-json-view.ts:80`) | `GET /api/desk/:id/decisions?before=` `src/server/desk-json-routes.ts:107` | account (bot) · date (`at`) · symbol · playbook · order (`activityAnchor`) | forecast (`desk.ts:305`) | `DecisionsSection` `app/src/shell/decisions-section.tsx:178` (`bot-playbooks.tsx:241`; on `/u/:id`, `u.$id.playbooks.tsx:56`) | bot accounts |
| Thesis | `ThesisData` / `ThesisCall` / `ThesisMarker` `app/src/live/desk.ts:433,395,411` (`src/observatory/thesis-json-view.ts:69`) | `GET /api/desk/:id/thesis` `src/server/desk-json-routes.ts:107` | account (bot) · date (`window`, `asOf`, `markers[].at`) · order (`activityAnchor`) | persona id | `ThesisDrawer` `app/src/shell/thesis-drawer.tsx:207` (`accounts.tsx:252`, `u.$id.thesis.tsx:28`) | bot accounts; `BotControls` is a `<fieldset disabled>` for everyone — a prospective subscriber's control, not the owner's (`thesis-drawer.tsx:36-42`; corrected in 1b, §5.2) |
| Landmark (power, health) | `DeskSnapshot.landmark` `app/src/live/desk.ts:164-169` | rides `GET /api/desk/:id` (`desk-json-routes.ts:229-231`) | account (persona-mapped bot) | drives the tower iframe URL | `SauronCard` `app/src/shell/sauron-card.tsx:145` (`accounts-overview-section.tsx:108`) | persona-mapped bots only |
| Book health (findings by level) | `DeskHealth` `app/src/live/book-health.ts:96` (`src/server/book-health-payload.ts:25`, `src/observatory/book-health-view.ts:386`) | rides `GET /api/desk/:id` (`desk-json-routes.ts:414`) | account · playbook (owner's findings only) | a finding is needs-a-decision, keyed account × playbook (#5493) | `BookHealthLine` `app/src/shell/book-health-line.tsx:21` — "■ 1 gate · ◆ 2 signals ›" or "● Balanced", under the bot's head line on the Profile head (`cockpit-head.tsx`) and beside it on `/u/:id` (`account-head.tsx`); its counts open the **Balance section** — `BalanceSection` `app/src/shell/balance-section.tsx:52`, `/accounts?section=balance`, one account's (never "All accounts"), bot or human: the findings gate first, each with its level as a glyph and a word and a link to the play behind it (`balance-findings.tsx`), a play that has a target also reads its active share against it, by the observer's own reading (`book-health-imbalance.ts`, `play-reading.ts`; #5493 slice 4): "62% · under the 70% target by 8 points, signal at 5", a gate as the stronger level with nothing blocked yet, and a play with no target shows nothing new; then the plays most idle first (`balance-plays.tsx`, each with its target line), then the closed trades below; each finding also carries how long it has stood and which way it is going (`standing`, #5493 slice 5: `book-health-history.ts`, sampled hourly into `book-health-history.json` on the volume, 14 days, bounded) — "▲ Worse · standing 3 days" / "▼ Easing" / "▬ Steady" / "✦ New" | non-owners get counts only (#885) |
| Closed trades by who started them (#4450) | `PlaybookPerformanceView.byInitiator` `app/src/live/playbook-performance.ts:53` | `GET /api/outpost/performance` `src/server/content-api-routes.ts:141` | account (bot) · playbook initiator (a playbook's own signal · the forced daily pick · a bot's own rules) | the scoreboard Eric marked on R&D → Playbooks (#5451 P3: "a high level metrics dashboard… belongs in a metrics view"); **moved here, one home** (#5493 slice 3) | `InitiatorSplit` `app/src/shell/initiator-split.tsx:28`, last on the Balance section — this account's split, then every bot's; R&D → Playbooks keeps only each card's own per-playbook numbers | none — the house split is every member's; `mine` only for an account the viewer owns |
| Playbook subscription | `SubscriptionView` `app/src/live/playbook-store.ts:43` (`src/domain/types.ts:162`) | `GET /api/playbook-store?id=` `src/server/subscriptions-api-routes.ts:128`; writes subscribe `:164`, configure `:204` (#4649) | account · playbook · rung (delegation) · symbol (the filter) | account × playbook × mode — the playbook id is a **pair id** (a strategy on a ticker, `src/playbooks/pair-table.ts`, #4469); every join and write keys on it, never on parts | `SubscriptionRow` `app/src/shell/playbook-subscription-row.tsx:53`, first on its card (`playbooks-section.tsx:67` → `research.tsx:112`) | `canManage` (ownership); bots only for now (#4610, `playbook-store.ts:66`); delegation fog — rung 102 or wheels off; a NEW subscription passes what its pair needs — an id that resolves, current research, a print on file for a date-keyed window, a ticker no same-kind pair on the bot trades — the bots app's own roster counted (`src/subscriptions/subscribe-eligibility.ts`, #4469 3a); then, from the account's broker, a price on the feed, the options level, and in session a liquid chain and one contract's cash inside the budget (`src/subscriptions/subscribe-live-needs.ts`); one it already holds is never re-checked; the same checks answer `GET /api/playbook-store/preflight` (`src/server/subscriptions-preflight-route.ts`, #4469 3b part 2) when the owner taps "Check first" in the subscribe form, adding one contract's cash and the idle share for an options pair |
| Pair conviction (an owner's reason to run a pair the study does not back, and its check day; #4469 slice 3c) | `ConvictionView` on `SubscriptionView` (`app/src/live/playbook-store.ts`) | `POST /api/playbook-store/conviction` `src/server/subscriptions-api-routes.ts` (the store's `setConviction`) | account · playbook (the pair id) · date (`checkOn`) | on the check day, a pair below $0 net or failing its strategy's retire test stops opening NEW positions until the owner sets a new date; exits keep running | `ConvictionPanel` `app/src/shell/playbook-conviction.tsx`, on the pair's `SubscriptionRow` (`playbook-subscription-row.tsx`) on R&D → Playbooks; its fields also sit in the subscribe form (`playbook-subscribe-form.tsx`, `playbook-subscribe-bots.tsx`) | `canManage`; a check day still to come and within a year, a reason up to 500 characters (server rules). **Same word as the conviction view (§2e), a different thing** — see §5.4 |
| Quest (one paper move with its reason, the house's base rate and its exits; #7028) + taken quest | `Quest` (`src/domain/quest.ts`, ranked by `rankQuests`); client `QuestsAnswer` `app/src/live/quests.ts` · taken: `src/server/taken-quest-store.ts`, scored by `src/domain/quest-score.ts` | `GET /api/quests[?participantId=]` `src/server/quests-route.ts` · `GET /api/quests/taken` `src/server/quests-taken-route.ts` | account (the owned set; the stake read server-side) · symbol · event (an event quest's calendar row) · campaign (the house campaign that links the event) · order (a taken quest joins its round trip by broker id) | three sources, one ranked list: **positions** (a held call the guidance engine says needs an order, `src/options/position-quests.ts`) · **conditions** (an index 10%+ under its year high, VIX 25+, half cash, `conditions-quests.ts`) · **events** (a campaign-linked event whose ledger carries a buy signal, `src/server/event-quests.ts`); fired from a draft ticket, nothing here places an order | `StoryQuests` (a market quest inside its story, the Calendar window) and `AccountQuests` (the Quests window) `app/src/shell/landing-quests.tsx`; the Overview window's next step (`mission-windows.tsx`) — all on the landing page (§5.9). **Taken quests: served, not rendered** — no screen or chat tool reads `/api/quests/taken` yet (the in-game feedback loop, #7029, is its reader to be) | owned accounts only (anyone else is told the account does not exist); a viewer with no account sees none |

### 2b. The symbol group — a name

| Entity | Type (file:line) | Endpoint (server file:line) | Keys | Relations | Shown today (file:line) | Gated by |
|---|---|---|---|---|---|---|
| Quote | `Quote` `app/src/live/quote.ts:9` | `GET /api/trade/quote?symbol=` `src/server/option-api-routes.ts:343` | symbol | also rides `ChainData.quote` (`options.ts:78`) | `QuoteHeader` `app/src/shell/quote-header.tsx:70` (`trade-gate.tsx:297`, `option-gate.tsx:599`, `chain-section.tsx:156`) | — |
| Bars | `Bars` `app/src/live/bars.ts:18` | `GET /api/trade/bars?symbol=&days=` `src/server/option-api-routes.ts:344` | symbol · date/range (days) | the hero chart's benchmark series | `ChartSection` `app/src/shell/chart-section.tsx:119` (`trade.tsx:337`) · `hero-chart.tsx:109` | — |
| Option chain | `ChainData` / `ChainRow` `app/src/live/options.ts:69,40` | `GET /api/trade/chain?symbol=&type=&exp=` `src/server/option-api-routes.ts:342` | symbol · date (`expiration`, `expirations[]`) | `?exp=` travels between chain and ticket (`expiration.ts:1-6`) | `ChainSection` `app/src/shell/chain-section.tsx:83` (`trade.tsx:356`) · `option-gate.tsx:215` · `draft-leg-form.tsx:55` · `roll-row.tsx:91` · straddle `chain-straddle.tsx:49` → `straddle-view.tsx:77` | rung locks (zero-DTE 501, `chain-section.tsx:56,145`); unlinked / no options |
| Position guidance (the lever calls) | `GuidanceMarket` (served) → `PositionGuidance` / `LeverCall` / `ManageCall` / `WaitingOn` `src/options/position-guidance-types.ts:168,270,196,304,257`; client `GuidanceAnswer` `app/src/live/guidance.ts:24` | `GET /api/trade/guidance?symbol=` `src/server/option-api-routes.ts:346` | symbol · position (stake applied in the browser, `guidance.ts:13-16`) · decision (`call`, `confidence`, `provesWrong`) · date (`until.date`, `DteMark`, `EarningsWindow`, `catalysts`) · event (catalysts, no id) | ledger stance quotes the research call (`:121`); the symbol summary (`SymbolOutlook`, `src/research/symbol-outlook-shape.ts`) rides on the market read and leads the tab as the recap card (`symbol-recap.tsx`, #4807 slice 3); the same summary is served without the broker at `GET /api/research/outlook?symbol=` (`src/server/outlook-route.ts`, #4807 slice 4) for position rows, R&D's symbol view and playbook ticker rows; R&D's symbol view also leads with the **fit finder** under the recap — which strategies the symbol fits, each the pair table's own row (`fitFor` `src/playbooks/fit-finder.ts`, `GET /api/research/fit?symbol=` `src/server/fit-route.ts`, `SymbolFitFor` `app/src/shell/symbol-fit-for.tsx`, #4469 slice 4); a verdict row links to its Store card (`/research?section=playbooks&strategy=`), a strategy with no row for the symbol files the Store picker's research request | `GuidanceView` `app/src/shell/guidance-view.tsx:103` (`guidance-section.tsx:136` → `trade.tsx:345`) · `LeverCard` `guidance-lever.tsx:213` · `GuidanceManage` `guidance-manage.tsx:122` | one read per symbol (~30 broker calls) |
| Ticket / option / spread draft | `TicketDraft`/`TicketPreview` `app/src/live/ticket.ts:17,28` · `OptionDraft`/`OptionPreview` `app/src/live/options.ts:132,93` · `DraftOrder`/`DraftPreview` `app/src/live/draft-order.ts:33,62` | `POST /api/trade/review|submit` `src/server/trade-api-routes.ts:171,155` · `/api/trade/option/review|submit` `src/server/option-api-routes.ts:377,345` · `/api/trade/draft` `src/server/draft-order-route.ts:226` | account · symbol · rung (`code`) · date (`expiration`) · order (the result) | preset by `?play=` ↔ ticket nav (`plays.ts:12`) | `TradeGate` `app/src/shell/trade-gate.tsx:160` · `OptionGate` `option-gate.tsx:107` · `DraftOrderBuilder` `draft-order-builder.tsx:181` (`trade.tsx:142` `DeskTicket`) | feedback gate; per-rung locks; spread until 401; zero-DTE until 501 (`option-gate.tsx:419,458,550`) |
| Wire trade (everyone's fills) + booked P/L | `WireTrade` / `WirePnl` `app/src/live/wire.ts:36,51` (`src/observatory/wire-json-view.ts:52`) | `GET /api/wire[?before=]` `src/server/content-api-routes.ts:57`; `?symbol=` variant (`wire.ts:106`, **no caller**) | account (`whoId`) · symbol · date (`when`) | reasoning + vitals on bot trades | `TradeRow` `app/src/shell/wire-trade-row.tsx:69` (one kind of Activity's single feed, `app/src/live/activity-feed.ts:34`, #784 slice 3; the feed in one block a day, `activity-days.tsx`, #5257) · `PnlStrip` `app/src/shell/pnl-strip.tsx:22` (a summary strip above the feed, not a section) | — (shared universe) |

### 2c. The date group — the calendar

| Entity | Type (file:line) | Endpoint (server file:line) | Keys | Relations | Shown today (file:line) | Gated by |
|---|---|---|---|---|---|---|
| Research event | `ResearchEvent` `app/src/live/research.ts:52` (source `MarketEvent` `src/domain/market-events-types.ts:28`) | `GET /api/research` `src/server/content-api-routes.ts:61` (`researchShelfJson`, `src/observatory/research-json-view.ts:64`) | event · date · symbol (`symbols[]`, empty = market-wide) | kind · impact · `researched` | `EventHorizon` `app/src/shell/event-horizon.tsx:138` (`board-section.tsx:373`) · `CallBoard` `board-section.tsx:59` | day lens fog (`app/src/live/fog.ts:14`) |
| Research call (a ledger's horizon rows) | `ResearchCall` / `HorizonRow` `app/src/live/research.ts:24,15` | `GET /api/research` | event (`eventId`) · date/range (the lens picks a horizon, `research.ts:100`) · decision (call · confidence) · symbol (via its event) | `adjacent` hub events; `lastAssessed` | `CallBoard` `app/src/shell/board-section.tsx:59` · call mix `app/src/live/call-mix.ts:29` | the Today row fogged behind rung 501 or wheels off |
| Research doc (study, ledger) | `ResearchDocLink` `app/src/live/research.ts:7` | `GET /api/research`; the page itself `/research/<slug>` `src/server/research-page-routes.ts:6` | event (a ledger's slug) · symbol (in the slug) | — | `DocList` `app/src/shell/board-section.tsx:195` | — |
| Research symbol (watchlist + next print) | `ResearchSymbol` `app/src/live/research.ts:46` | `GET /api/research` | symbol · event · date (`next.date`) | — | `ResearchFilters` chips `app/src/shell/board-section.tsx:227` | — |
| Day range (a lens around an anchor) | `DayRange` / `Lens` `app/src/live/horizon-range.ts:19`, `app/src/live/research.ts:100` | client-derived (`rangeFor`, `horizon-range.ts:72`); fiscal quarter from `src/domain/fiscal-calendar.ts:19` | date/range · symbol (one symbol snaps the quarter, `board-section.tsx:326-328`) | the query's `on:` + `lens:` tokens (`research.ts:122`) | `EventHorizon` head + lens row `event-horizon.tsx:138` | — |
| Market closure | `ResearchClosure` `app/src/live/research.ts:65` / `MarketClosure` `horizon-range.ts:27` (`src/domain/market-calendar.ts:27`) | rides `GET /api/research` only (`content-api-routes.ts:66-78`) | date | hatched on the grid; counts sessions | `EventHorizon` `event-horizon.tsx:138` | — |
| Market session clock | `MarketSessionView` `app/src/live/market-session.ts:18` | `GET /api/market/clock` `src/server/content-api-routes.ts` (the broker's calendar and clock, shared and cached by `src/server/market-clock.ts`, #8248); the bundled table when it fails, said in the opened panel; the 30-second tick stays local | date | — | `SessionStatus` `app/src/shell/session-status.tsx:44` — the clock widget made compact (the state and the time left over the session's track), the full clock (`market-session.tsx`) one tap down, in place (`__root.tsx:162`, every route; #5037 round 2, #5075) | — |
| **Retired 2026-10-25 (#5994): no tab, no Profile card, writes refused; kept as the record.** Council line (this week) | `CouncilEntry` / `CouncilWeek` `app/src/live/council.ts:8,21` | `GET/POST /api/council` `src/server/council-api-routes.ts:9` | member (`mine`) · date (`week`) · playbook (`playbookId`) | `plays[]` = playbook id + symbol | `CouncilSection` `app/src/routes/activity.tsx:160` | `enabled` |
| Comment on a filing (another member's) | `FilingComment` / `FilingComments` `app/src/live/filing-comments.ts` | `GET/POST /api/feedback/comments` `src/server/filing-comments-api-routes.ts` — the app's own store, never the GitHub thread (#2224 shape 3) | filing (`issueNumber`) · member (`mine`, `ownFilings`) | — | `FilingComments` on each Feedback-pulse card `app/src/shell/filing-comments.tsx` | `enabled`; the filer gets Follow up instead |
| **Retired 2026-10-25 (#5994): no tab, no Profile card, writes refused; kept as the record.** Reply on a Council line (this week) | `CouncilReply` / `CouncilReplies` `app/src/live/council-replies.ts` | `GET/POST /api/council/replies` `src/server/council-replies-api-routes.ts` — the app's own store, no AI, no GitHub (#5097, #2224 option A) | Council line (week × line id) · member (`mine`, `byLineAuthor`) · line version (`earlierLine`) | — | `CouncilReplies` under each line of `CouncilLines` `app/src/shell/council-lines.tsx` on Activity → The Council | `enabled`; folds hide when the read is for another week |

### 2d. The progression group — the member's rungs (member-keyed, never account-keyed)

| Entity | Type (file:line) | Endpoint (server file:line) | Keys | Relations | Shown today (file:line) | Gated by |
|---|---|---|---|---|---|---|
| Play / rung (the ladder) | `PlayInfo` / `PlaysIndex` `app/src/live/options.ts:15,31` (`src/domain/plays.ts:59`) | `GET /api/trade/plays` `src/server/plays-api-routes.ts:126` | rung (`code`, `locked`, `earned`, `opensAfter`) · member (via the linked account) | `gate` = the feedback gate (#1119) | `MilestoneStrip` `app/src/shell/milestone-strip.tsx:32` (`trade.tsx:717`; the trading chapter's own strip retired in #5249) · `RungChip` `rung-chip.tsx:15` (`trade.tsx:215`) · `TicketNav` `ticket-nav.tsx:32` (`trade.tsx:226`) · `LockedPanel` `locked-panel.tsx:17` · `LadderGateCard` `ladder-gate.tsx:11` · day-lens fog `fog.ts:22` | the feedback gate; `wheels` |
| Journey (courses · milestones · checks) | `Journey` / `JourneyCourse` / `JourneyMilestone` / `CheckGate` `app/src/live/learn.ts:83,21,12,51` (`src/observatory/learn-json-view.ts:85`; `src/domain/curriculum.ts:21,33`) | `GET /api/learn` `src/server/content-api-routes.ts:80`; claim/check `src/server/learn-api-routes.ts:68-86` | member · rung (a milestone's `tradeType`) · order (`earned.orderId`) · date (`earned.on`) | celebrations; rank; points | `Chapters` `app/src/shell/milestones-section.tsx:49` · `LadderList` `app/src/shell/ladder-list.tsx` (the trading chapter, #5242) · `Hud` `app/src/shell/course-cards.tsx` · `UnlockBanner`/`CheckGateCard` `app/src/shell/unlock-gate.tsx:89,210` (`milestones-section.tsx:154-160`) · `ProfileMeta` `app/src/shell/profile-meta.tsx:13` | the feedback gate (`learn.ts:89`) |
| Onboarding (M·01) | `Onboarding` / `OnboardingStep` / `OnboardingAccount` `app/src/live/onboarding.ts:28,8,17` (`src/server/onboarding-api-routes.ts:28`) | `GET /api/onboarding` `src/server/onboarding-api-routes.ts:144` | member (`viewerId`) · account (`account`) · rung (`rungsEarned`, `nextUp`) | decides the Profile tab's landing (`__root.tsx:98-111`) | `OnboardingChapter` `app/src/shell/onboarding-chapter.tsx:212` · `MilestoneCard` `milestones-section.tsx:65` · Moneypenny's chips (`app/src/live/moneypenny.ts:71-75`) | — |
| Human playbook (M·03 chapter) | `HumanPlaybook` / `Playbooks` `app/src/live/playbooks.ts:3,15` (`src/domain/playbook-catalog.ts:19`) | `GET /api/playbooks` `src/server/playbooks-api-routes.ts:24` | member · rung (`unlocksAfter`) · playbook (a **different** catalog from the store) | — | `PlaybooksChapter` `app/src/shell/playbooks-chapter.tsx:55` · `MilestoneCard` `milestones-section.tsx:89` | WIP Season 1 — nothing arms |
| Feedback filing + community earn | `RecentFiling` / `FeedbackIndex` / `CommunityCelebration` `app/src/live/feedback.ts:15,32,26` | `GET/POST /api/feedback` `src/server/feedback-api-routes.ts:225` | member · date (`filedAt`) | mirrored as `WireFeedbackItem` `app/src/live/wire.ts:59` on Activity | `RecentFeedback` `app/src/shell/feedback-recent.tsx:89` (`journal-section.tsx`, a wish's row marked "Wish", #8190) · `CommunityUnlockBanner` `community-banner.tsx:16` (`journal-section.tsx`) · `FilingRow` `app/src/shell/wire-filing-row.tsx:20` (the feed's second kind since #784 slice 3, not a widget of its own) | `enabled` (a GitHub token) |
| Moneypenny thread | `MpMessage` / `MoneypennyState` `app/src/live/moneypenny.ts:40,58`; `CompanionIndex` `app/src/live/companion.ts:13` | `GET /api/companion`, chat `src/server/companion-routes.ts:211,215`; thread in this browser keyed by member (`app/src/live/moneypenny-storage.ts:14`) | member | files through `/api/feedback` | `MoneypennyDock` `app/src/shell/moneypenny-dock.tsx` (`__root.tsx`, under every route; it replaced the rail in #7487 slice 2) — the conversation, her moves (`live/moneypenny-moves.ts`) and parked cards with their own exits (`mp-card.tsx`): a research question she drafted ("Ask the research desk" posts to `/api/campaigns/ask`, `live/moneypenny-research.ts`) and a conviction view she drafted (saved and handed over only on the member's tap, `src/companion/companion-convictions.ts`). Each question carries the page's keys (`{ messages, page, keys }`, `live/companion.ts`; #7167 slice 1) — the landing page is the only page that publishes them today (`live/page-keys.ts`) | `companionEnabled` |

### 2e. The house group — the shared universe

| Entity | Type (file:line) | Endpoint (server file:line) | Keys | Relations | Shown today (file:line) | Gated by |
|---|---|---|---|---|---|---|
| Playbook store card | `PlaybookStoreCardView` / `PlaybookStoreView` `app/src/live/playbook-store.ts:18,71` (`src/observatory/playbook-store-json-view.ts:34`; `src/discovery/playbook-store.ts:38`) | `GET /api/playbook-store?id=<account>` `src/server/subscriptions-api-routes.ts:128` | playbook · symbol (`symbols[]` basket) · date (`window` — **relative**, "D-20 to D-6", `src/discovery/playbook-store.ts:48-50`) · rung (delegation) · account (the subscription) | evidence → a research doc (`evidenceHref`) | `PairRow` `app/src/shell/playbook-store-cards.tsx` inside `StrategyCard` `app/src/shell/playbook-strategy-cards.tsx` (`playbooks-section.tsx` → `research.tsx`) — its rules and numbers; `cards[]` is joined to each row on the pair id | full body behind `unlocksAfter`; bots only for now (#4610); delegation fog |
| Strategy card · pair row (#4469 3a) | `strategies[]` on `PlaybookStoreView` (`src/observatory/playbook-store-json-view.ts`; catalog `src/discovery/playbook-store-strategies.ts`) — **what the Store draws since 3b; `cards[]` stays beside it as each row's rules and numbers, joined on the pair id** | `GET /api/playbook-store?id=<account>` (same payload) | strategy · pair id (the playbook key) · symbol (`symbols[]`) · date (`verdictOn`, `shelfOn`, `checkOn` — absolute) · account (the subscription on the row) | evidence in words (`statusLabel`, glyph + word) → that pair's own study (`studyHref`) · the strategy's written shape, its fields and which of them are per ticker: `docs/playbooks/CARD.md` (#6771) | `StrategyCard` `app/src/shell/playbook-strategy-cards.tsx` (`playbooks-section.tsx`), phone-first on R&D → Playbooks: the owner's own pairs lead, then the strategy in one line, then tickers by evidence (✓ ◆ and held rows open; ~ ✗ ? ⊘ folded into one counted line) | as the card; `subscribeRefusal` says why a new subscription would be refused from the code, the calendar and the bot's roster (the live-market checks run at subscribe time, or on "Check first" in the ticker picker's form, `app/src/shell/playbook-ticker-picker.tsx`), `handOff`/`notTrading` what the bot does with a held one — `notTrading` is also the roll call's line for a pair the bots skip · **`steeredBy`** (#5482 slice 5, `src/observatory/steered-by-view.ts`, drawn by `SteeredBy` `app/src/shell/playbook-steered-by.tsx` under the row's evidence): a pair a conviction record steers reads "steered by: AI-dip view · check 2027-01-29 · ✓ 0 pass / ✗ 0 fail / ○ 8 pending", one tap to each claim as a glyph and a word with the day it is scored; the counts are the whole view's, the same for every viewer, members only. A read of the record: no new route, nothing it sizes or sets |
| Authored play (draft, shadow test and promoted, #5457 slices 1–3; #809 slice 3) | `AuthoredPlayView` `app/src/live/authored-plays.ts` (the record `src/playbooks/authored-play-draft.ts`; the model it saves into `src/playbooks/authored-play.ts`; the form as data `src/playbooks/authored-play-form.ts`) | `GET /api/authored-plays`; writes `POST /api/authored-plays/save` (create, or replace with `replaceId`) `POST /api/authored-plays/shadow` (`{ id, on }`: put a draft in its shadow test, or out) `POST /api/authored-plays/promote` (`{ id, on }`: a passed test lets the author's bot trade it, or pauses it) and `/delete` — `src/server/authored-plays-api-routes.ts`; each row carries the bots' report on its test (`shadow`, read from `POST /authored-shadow` on the private bridge, `src/autonomous/authored-shadow-wire.ts`) | member (the author — the session, never a param) · account (`runsOn`, one of the member's own bots) · symbol (exactly one) · playbook (a `U-<account>-<slug>` id, **not a pair id**: it is not in the catalog) | a passed shadow test (`promotionVerdict`, `src/autonomous/authored-promotion.ts`: 10 sessions, 1 closed round trip, 0 guard refusals, no P/L minimum — a label "unvalidated", not the house research bar) → promote, one tap, onto the author's own bot only (a subscription on the normal path, standard size; Season 1 bots only); pause is the same subscription off, exits keep running · each milestone (test started · passed · first promoted · paused) posts one row to Activity's feed (slice 5, below) · no nesting (slice 4) | `YourPlaybooks` `app/src/shell/playbook-drafts.tsx`, its form `AuthorPlaybook` `app/src/shell/playbook-author.tsx` the shadow test under each row `ShadowBlock` `app/src/shell/playbook-shadow.tsx` (a status line, a count, the last five would-be trades) and `PromoteBlock` `app/src/shell/playbook-promote.tsx` (the three checks, the one button, then Pause or Resume; "SIM · unvalidated"), between the mission line and the list on R&D → Playbooks (`playbooks-section.tsx`) | ownership (the bot is one the session owns); bots only to run it (#4610 — a human may author, their bot runs it); a draft never trades (`runnableSpecs` lets only `promoted` through, so neither `draft` nor `shadow` does); a shadow test sends nothing (no order, no change to the bot's account — `tests/playbooks/authored-shadow-wiring.spec.ts`); editing a play ends its test; a promoted play can't be edited, re-tested or discarded (it may hold a position) and runs only through its subscription, so every guard, budget and the position cap apply (`tests/playbooks/authored-promote-live.spec.ts`) |
| Authored-play milestone (a test started · passed · first promoted · paused, #5457 slice 5; #809 slice 6) | `WirePlayItem` `app/src/live/wire.ts` (the ledger entry `PlayMilestone` `src/server/play-milestone-ledger.ts`; the words `src/observatory/play-feed-words.ts`) | `GET /api/wire` → `plays` + `playsEnabled` (`src/server/wire-routes.ts`); written by the authored-plays routes (`play-milestone-sync.ts`), a pass read off the bots' shadow report | account (the bot that runs the play — the name on the row) · symbol · playbook (the member's play name; never its settings or thesis) · date (`at`) | `is:playbook` chip; a pass and a first promotion are cheered, a start and a pause are plain | `PlayRow` `app/src/shell/wire-play-row.tsx` (the fifth kind on Activity's one feed, `activity-feed.ts`) | **members only**: a read with no session gets `playsEnabled: false` and no rows (invite gate, `content-api-routes.ts`); one row per event, ever (idempotent key); every row "SIM · unvalidated", never a return or an edge (`tests/server/authored-feed.spec.ts`); no subscribe-to-another's-play (waits on #809's review slice) |
| Campaign (a market or sector people want to play — a storyline, one anchor, a cast, the forces that move them; #6949) | `Campaign` `src/domain/campaigns.ts` (one checked-in record per file, `src/domain/campaigns/<id>.json`); on the edition as `campaign` / `campaignTitle` (`app/src/live/edition.ts`) | rides the day's edition (`GET /api/edition`, the landing page's read); no route of its own | campaign · symbol (the cast) · event (linked by a cast symbol or a force's prefix, each marked measured · reported · scheduled) · date | scopes the day's stories, its events and its research ask; steers event quests (§2a) | the landing page (§5.9): the edition's stories are a campaign's; a story's "Ask your own" asks inside it (`StoryAsk` `app/src/shell/landing-ask.tsx`). **The word also names the landing tab** ("Campaign", `__root.tsx`, #7487) — see §5.9 | members only (the invite gate) |
| Member campaign (crafted from a form, shared with the party once saved; #6949 slices 3a–3b) | `MemberCampaignView` / `PartyCampaignView` (`src/server/member-campaigns-api-routes.ts`; kept by `member-campaign-store.ts`; compiled by `campaignFromForm`, `src/domain/campaign-form.ts`, into the same record as a house one) | `GET /api/campaigns/mine` · `POST …/mine/save` · `…/mine/delete` · `…/mine/share` · `GET /api/campaigns/party` `src/server/member-campaigns-api-routes.ts` | member (the author, from the session) · campaign · symbol (cast) | "Campaigns are communal" (Eric, 2026-11-07): saved means shared with the party unless held back as a draft; another member can never edit, share or hold one back | **served, not rendered** — no screen calls `mine`, `save`, `share` or `party`, and no chat tool crafts one; the chat reads a question's campaign only as "your campaign" / "a party campaign" (`companion-tools.ts`). No IA home yet (§5.9 *Not yet placed*) | members only; the author alone writes |
| Campaign question (what the party asked, and what its research found; #6949 slice 6, #6952 slices 2b–2c) | `campaign-questions.ts` (`src/domain/`); client `app/src/live/landing-ask.ts` | `POST /api/campaigns/ask` (a question inside a campaign, or bare) · `GET /api/campaigns/questions?campaign=` | campaign · member (the asker by display name) · symbol / sector / market (the subject) | an uncovered name joins the discovery queue (`domain/discovery-queue.ts`), bounded inside the research lane's ceiling; a bare ask a party campaign covers is pointed at it | under each story on the landing page's Calendar window (`StoryAsk`, `landing-ask.tsx`); Moneypenny's "Ask the research desk" card posts to the same route; her `get_my_research_questions` tool reads the member's own | members only; the asker's words only to members who can read the campaign |
| Conviction view (a member's stated view of the market — claims, what proves each wrong and by when, and the pairs it steers; #5482) | `MemberConvictionView` (`src/server/member-convictions-api-routes.ts`; kept by `member-conviction-store.ts`); client `app/src/live/member-convictions.ts` · the records the bots act on: `GET /api/convictions` `src/server/convictions-api-routes.ts` | `GET /api/convictions/mine` · `POST …/draft` (a preview, writes nothing) · `…/save` · `…/delete` · `…/hand-over` · `…/take-back` `src/server/member-convictions-api-routes.ts` | member (the session) · playbook (the ◆ pairs it steers, pair ids) · date (each claim's check day) · account (the member's own bots, through their subscriptions) | a saved view is a draft and steers nothing until handed over; it narrows a pair a bot already runs and never subscribes one; a steered pair names it on its row (`steeredBy`, §2e store card) | "Your convictions" `app/src/shell/your-convictions.tsx` under "Your playbooks" on R&D → Playbooks (`playbooks-section.tsx`), its form `conviction-form.tsx` + `conviction-claim.tsx`, its door `conviction-steer.tsx`; `SteeredBy` on each steered pair row; the chat's door drafts one as a card (`companion-convictions.ts`). `GET /api/convictions` itself has no UI reader | members only; a draft only to its owner; SIM |
| Leaderboard row + compare | `BoardRow` / `BoardCompare` / `BoardSnapshot` `app/src/live/board.ts:32,76,83` (`src/observatory/standings-board-view.ts:71,131`) | `GET /api/board?by=&a=&b=` `src/server/content-api-routes.ts:151` + live patches (`app/src/live/channel.ts:34`) | account (`key`) · member (`meId` on the league card) | `CompareHolding.symbol` (`board.ts:68`) | `FieldLadder`/`CompareSection` `app/src/routes/leaderboard.tsx:251,114` (the compare drawn side by side, `head-to-head.tsx`, #5057; a row's paper top-up marked, `rank-flow.tsx`, #4563) · `LeagueCard` `app/src/shell/league-card.tsx:52` (`sauron-card.tsx:182`) · `PartyWindow` `app/src/shell/mission-windows.tsx` (the landing page's Party window, `fetchBoard("realized")`: members by name with no rank, The Tower apart; #7487 slice 1) | — (shared universe) |
| Ops status (fleet health) | `OpsStatus` `app/src/live/ops-status.ts:18` | `GET /api/ops-status` `src/server/content-api-routes.ts:92` | none (fleet-wide) | — | `FleetHealth` `app/src/shell/fleet-health.tsx:116`, inside the status line's panel; said on the line in words only when degraded (`__root.tsx:162`, every route; #5037 round 2) | `degraded` |
| Fleet controls | `Fleet` / `FleetBot` `app/src/live/controls.ts:15,9` (`src/observatory/settings-view.ts:14`) | `GET/POST /api/controls` `src/server/controls-api-routes.ts:64` | none — fleet-wide (`allSuspended`, every bot; env-allowlist owner). The per-bot switch is Owned account's `suspended` + `POST /api/settings/bot-control` (§5.2) | — | `MissionControl` `app/src/shell/mission-control.tsx:25` (`settings.tsx:437`) | owner |
| Persona class (join) | `PersonaClass` / `JoinIndex` `app/src/live/join.ts:10,17` | `GET/POST /api/join` `src/server/join-api-routes.ts:64` | account (the one being created) | — | `onboarding-chapter.tsx:111` (`ConnectStep` `:96`) | `canAddBots` |

### 2f. The member's concepts — the word they read, and every screen that holds it (#8005)

The cohesion census (`npm run cohesion:census`, `docs/members/cohesion.md`) reads this table. One row
per concept a member meets: the words they read for it, the §2 entities under it, and every screen
that holds it as a section's or a window's body. A joint — a line, a chip, a link inside another
section — is never a home (§8's rule), so it is not listed. A screen's IA group is its `home` in
`docs/members/triage.json` (a §5 group, or none when the IA places it nowhere); a concept whose
screens sit in two groups has two homes, and slice 6 of #8005 settles each to one name and one home.
The **App** cell is the one app that is the concept's home under the phone-of-apps model (§8.4):
exactly one of Game Master, Trade, Journal, Who's who, Scoreboard, Bots, Practice, Home, Settings,
before sign-in or retired (`tests/scripts/ia-apps.spec.ts` fails on none, two or another name).
"Held on" stays today's screens until each move at its step re-points them.

| Concept | A member reads | Entities (§2) | App (§8.4) | Held on |
|---|---|---|---|---|
| `the-book` | Overview · net worth · positions | Net worth · Equity curve · Trade tiles · Position · Option position · Needs-a-decision card | Trade | `/accounts ?section=overview` · `/u/$id` |
| `history` | Ledger · Activity · fills | Activity event · Order · Wire trade (U1: one history, three homes) | Trade | `/accounts ?section=ledger` · `/u/$id/ledger` · `/activity` |
| `balance` | Balance | Book health · Closed trades by who started them | Trade | `/accounts ?section=balance` |
| `pulse` | Pulse | Pulse | Scoreboard | `/u/$id/pulse` |
| `bot-playbooks` | Playbooks (a bot's own) | Heartbeat · Decision cycle · Playbook subscription | Bots | `/accounts ?section=playbooks` · `/u/$id/playbooks` |
| `thesis` | Thesis | Thesis | Bots | `/accounts ?section=thesis` · `/u/$id/thesis` |
| `bots` | Bots · Following | Bot account · Heartbeat · Decision cycle · Followed bot (#8254) | Bots | `/bots` |
| `workbench` | Trade · the ticket · chart · chain | Quote · Bars · Option chain · Ticket / option / spread draft | Trade | `/trade ?section=ticket` · `/trade ?section=chart` · `/trade ?section=chain` |
| `guidance` | Guidance · Outlook · saved positions | Position guidance | Trade | `/trade ?section=guidance` · `/trade ?section=outlook` · `/saved-positions` |
| `watchlist` | Watchlist | none in §2 (#3407) | Trade | `/trade ?section=watchlist` |
| `orders` | Orders · working orders | Order · Order event · Alert | Trade | `/trade ?section=orders` |
| `calendar` | Calendar · Events · Board | Research event · Research call · Day range · Market closure | Scoreboard | `/research ?section=board` · `/accounts ?section=events` · `/campaign ?w=calendar` |
| `research-docs` | a ledger · a study | Research doc | Who's who | `server /research/<slug>` |
| `coverage` | Coverage | none in §2 (#3811) | Who's who | `/research ?section=coverage` |
| `house-playbooks` | Playbooks (the catalog) · Your playbooks · Your convictions | Playbook store card · Strategy card · Authored play · Conviction view · Pair conviction | Bots | `/research ?section=playbooks` |
| `ladder` | Milestones · Onboarding · Trading progression | Play / rung · Journey · Onboarding | Game Master | `/accounts ?section=milestones` · `/accounts ?section=milestones&chapter=onboarding` · `/accounts ?section=milestones&chapter=trading` |
| `human-playbooks` | Playbooks (the chapter) | Human playbook | retired | `/accounts ?section=milestones&chapter=playbooks` |
| `filings` | Journal · your wishes and filings | Feedback filing + community earn (the league's feed carries their mirror, #1977) | Journal | `/accounts ?section=feedback` · `/activity` |
| `chat` | Moneypenny | Moneypenny thread | Game Master | `shell Moneypenny dock` |
| `standing` | Leaderboard · the party | Leaderboard row + compare | Scoreboard | `/leaderboard` · `/campaign ?w=party` |
| `whole-market` | Market · the sectors | the edition's sectors (`src/domain/edition-sectors.ts`) | Game Master | `/campaign ?w=market` |
| `where-things-stand` | Where things stand · your next step | the edition · Quest | Home | `/campaign` |
| `quests` | Quests | Quest | Game Master | `/campaign ?w=quests` |
| `preferences` | Preferences | member preferences (MISSING 24) | Settings | `/settings ?section=preferences` |
| `my-accounts` | Account | Owned account · Fleet controls | Settings | `/settings ?section=account` |
| `owner-tools` | Guests · GitHub | none in §2 (U13) | Settings | `/settings ?section=guests` · `/settings ?section=github` |
| `target-split` | Target | none in §2 (#4607) | Settings | `/settings ?section=target` |
| `status` | the status line | Market session clock · Ops status | Home | `shell status line` |
| `tower` | the tower | Landmark | Home | `shell home tower` |
| `sign-in` | Sign in · welcome | none (before sign-in) | before sign-in | `server /login` · `server /welcome` |

**The calls on today's two-home concepts (#8005 slice 1, 2026-11-23).** §8.4 now names one app for
each (the App cell); the census keeps counting two homes until the move at its step lands. Each stays counted until one
home holds it — the census measures, slice 6 of #8005 settles — but none is an accident any more:

- `history` (book · league) — U1: one history, three homes. Its own plan: #8008.
- `standing` (league · landing) — declared in §5.9: the Party window is the league's standing read
  again, without a rank; the league keeps the ranking.
- `calendar` (R&D · landing) — declared co-location (§5.4): R&D is the house home; Profile → Events
  and the landing page's Calendar window draw R&D's own calendar by the symbol → date joint.
- `filings` (me · league) — declared (§5.6): Profile → Feedback is the home; the `is:feedback` kind
  on Activity's feed is #1977's mirror board, the league's read.
- `guidance` (workbench · none) — `/saved-positions` is Eric's testbed (#3968): its placement is a
  fork held for slice 6 (§8.3), not decided here.
- `tower` — settled here: `/tower` is the frame the home screen's tower draws (#8189; the tower column and Sauron's card drew it before)
  (`vantage.tsx` `COLUMN_SRC`), not a destination, so it has no screen of its own.

## 3. The keys table

| Key | Entities that carry it | Pages already keyed on it | URL carrier today |
|---|---|---|---|
| **account** | owned account · net worth · equity curve · desk · position · option position · decision · activity · order · order event · alert · pulse · heartbeat · decision cycle · thesis · landmark · subscription · board row · wire trade (`whoId`) · onboarding.account | `/accounts` (switcher, `accounts.tsx:355-357`; default from `app/src/shell/default-account.ts:14`) · `/u/$id` (path) · `/trade` (`trade.tsx:626-632`) · `/research?section=playbooks` · `/leaderboard` (compare) | `?account=` (`/accounts`, `/research`) · `/u/$id` · `?desk=` (`/trade`) · `?a=`/`?b=` (`/leaderboard`) |
| **symbol** | position · option position (`underlying` + OCC) · decision · activity · order · alert · quote · bars · chain · guidance · ticket/draft · wire trade · research event (`symbols[]`) · research symbol · research doc (slug) · playbook card (`symbols[]`) · compare holding | `/trade` (`trade.tsx:741-746`) · `/research` (`sym:` scope, `research.ts:134`) · `/accounts` blotter (`?q=` bare term, `desk.ts:184-192`; anchor `#pos-<symbol>`) · `/activity` (`?q=` bare term, `activity-feed.ts:141`) | `?symbol=` `?strike=` `?exp=` `?manage=` `?rollTo=` (`/trade`) · `sym:` token inside `?q=` (`/research`) |
| **date / range** | research event · research call (lens → horizon) · day range · closure · session clock · position (`expiresInDays`, `nextEvent.at`) · option position (`expiration`) · activity (`at`) · order (`submittedAt`) · alert (`at`) · pulse (weeks) · equity curve (range) · net worth (windows) · heartbeat (`since`) · decision cycle (`at`) · thesis (`window`, markers) · guidance (`until`, `DteMark`, earnings window, catalysts) · council (`week`, retired) · filing (`filedAt`) · milestone (`earned.on`) · chain (`expiration`) · playbook card (`window`, relative) | `/research` (the calendar: `on:` + `lens:`, `board-section.tsx:317-328`) · `/trade` (`?exp=`) · `/accounts` blotter (`dte:<N`, `event:before-expiry`, `desk.ts:184-192`) · hero chart range — **component state, not URL** (`hero-chart.tsx:101`) · `/accounts?lens=` is the positions **view** (list · map · runway, `positions-lens.tsx:18`), not a time lens | `on:YYYY-MM-DD` + `lens:day|week|month|quarter|all` tokens inside `?q=` (`/research`) · `?exp=` (`/trade`) · `dte:` / `event:` tokens inside `?q=` (`/accounts`) |
| **rung** | play (`code`, `locked`, `earned`) · milestone (`tradeType`) · onboarding (`rungsEarned`, `nextUp`) · human playbook (`unlocksAfter`) · delegation gate (`unlocksAfter`) · day-lens fog (501) · ticket/draft (`code`) | `/trade` (ticket nav ↔ `?play=`, `plays.ts:12-31`) · `/accounts?section=milestones` · `/research` (fog line) | `?play=` (`/trade`, a preset) · `?section=milestones&chapter=onboarding\|trading\|playbooks` (`/accounts`; the chapter routes `/learn`, `/learn/trading`, `/onboarding`, `/playbooks` redirect there) |
| **playbook** | store card · subscription · heartbeat (`playbooks[].playbookId`) · activity reasoning (`playbookId`) · decision outcome (`playbook`) · council line (`playbookId`, retired) · consideration chip · human playbook (a separate catalog). The id keys every link and record; where a fill, decision chip or roll-call line names a pair to its owner it reads in words, "the wheel on CRWV" (`app/src/live/playbook-name.ts`, #4469 3d), and a non-owner reads neither | `/research?section=playbooks` (the whole catalog) · `/accounts?section=playbooks` (the roll call; `heartbeat` is an alias, `profile-sections.ts`) | **none** — no `?playbook=`; the store lists all cards for one account |
| **event** | research event (`id`) · research call (`eventId`) · ledger doc (slug ends with the id) · research symbol (`next`) · position (`nextEvent`, label + date, **no id**) · guidance (`catalysts`, `EarningsWindow`, **no id**) | `/research` (board + calendar) · `/research/<slug>` (the ledger page) | `/research/<slug>` · `on:` day ≈ the event's day; **no `?event=`** |
| **order** | order row (`id`) · activity event (`orderId`) · order event (`orderId`) · milestone (`earned.orderId`) · decision outcome (`activityAnchor`) · thesis marker (`activityAnchor`) | `/trade?section=orders` · `/accounts?section=ledger` · `/u/$id/ledger` (anchor target) | `#act-<orderId>` anchor — resolves on both ledgers, `/accounts?section=ledger` and `/u/$id/ledger` (`ledger-table.tsx`, `ledger-cards.tsx:93`) · `?section=orders` (`/trade`) |
| **position** | position (account × symbol) · option position (OCC) · decision (`symbol`) · open call / manage call (`occ`) · guidance stake | `/accounts` overview (blotter, lenses) · `/trade?section=guidance` (`?manage=`) | `?manage=<OCC>` (`/trade`) · `#pos-<symbol>` anchor (`/accounts`) |
| **decision** | needs-a-decision card (`id`) · decision cycle (bot) · lever call / manage call (guidance) · research call (house) · thesis call | `/accounts` overview (the row's fact badge) · `/accounts?section=playbooks` · `/trade?section=guidance` · `/research` board | **none** — cards link out to `/trade?desk=&symbol=` |
| **member** | owned accounts (the list) · journey · onboarding (`viewerId`) · filing · Moneypenny thread · council (`mine`, retired) · board (`meId`) · plays (via the linked account) | `/accounts?section=milestones\|feedback` (viewer-level; `/learn`, `/learn/trading`, `/onboarding`, `/playbooks`, `/feedback` redirect there), `/settings`, the dock under every page (#7487 slice 2) | **none** — always the session; never a param |
| **campaign** | campaign (house record) · member campaign · campaign question · the edition (`campaign`) · event quest (its linked event) | the landing page (§5.9) — the edition's stories are one campaign's | **none** — the edition names it; no `?campaign=`, and member campaigns have no page (§5.9 *Not yet placed*) |

**One vocabulary, so n to n costs 2n (#7167).** Every system that points at another — the chat
at a row, a calendar row at a position, the character sheet at an event — speaks these keys, never
a link wired to one other system. Four parts: the keys above; every item on screen addressable by
its key as an anchor (`#pos-<symbol>`, `#act-<orderId>`); the page publishing what it shows on
those keys (the chat's context stamp, MISSING 31); and intents on the same keys (show, highlight,
later filter), whose effect the receiving page owns. Each system connects to the vocabulary once,
so the wiring grows as 2n adapters, not n² pairs. **The boundary it draws:** the page owns the
numbers (its specs check them); the chat owns intent and pointers, and a figure it does state is a
tool field quoted verbatim. Eric, 2026-11-09: "That feels like a useful system structure to enable
highly performant solutions that are also highly efficient as a byproduct of performance." First
instance: Moneypenny links a position as `/accounts#pos-<symbol>` (`src/companion/places.ts`
`positionRow`), and the row lands, opens and outlines (`app/src/shell/position-anchor.ts`).
**Falsifier:** the character sheet (#7019) reuses these addresses with no new plumbing; if it needs
bespoke wiring, the vocabulary is wrong.

**Two vocabulary clashes the lift must resolve** (slice 2a's `useHorizonRange()`): `?lens=` on
`/accounts` is a positions *view* (`positions-lens.tsx:18`) while `lens:` on `/research` is a *time
span* (`research.ts:100`); and "playbook" names two catalogs — the store (`playbook-store.ts:18`,
subscribable, keyed by account) and M·03's human playbooks (`playbooks.ts:3`, a chapter, keyed by
member) — #3622 parked, #3527 recorded the split as deliberate.

## 4. The joints — where two groups share a key

"Client-side today" means both payloads already exist and the join is a lookup over them; "needs
an endpoint" means a field the server knows is not in any payload.

| Joint | Left payload (field) | Right payload (field) | Key | Client-side today? |
|---|---|---|---|---|
| Events × held positions — a *burning day* | `GET /api/research` `events[].symbols`, `events[].date` (`research.ts:52-60`) | `GET /api/desk/:id` `positions[].symbol` (shares) + `GET /api/trade/option-positions` `rows[].underlying` (options — the desk's `symbol` is the OCC code, `desk.ts:27`) | symbol → date | **Yes** — three fetches already made on `/accounts` + `/research`; the server already does the narrow version per position (`nextEvent`, `position-event.ts:26`, and the blotter's `event:before-expiry`, `desk.ts:71`), just not by day. `/api/research` is the whole history (`content-api-routes.ts:66`) — ≈2.5 MB by the panel's measure and fetched only while the Board is active, so a head outside the Board wants a slim range-scoped events endpoint (§7 MISSING 4) |
| Research calls × held symbols | `GET /api/research` `calls[].eventId` → `events[].symbols` | positions as above | symbol | **Yes** — `board-section.tsx:351-359` already scopes the board by `sym:`; feed it held symbols instead of typed ones |
| Playbook windows × the calendar's range | `GET /api/playbook-store?id=` `cards[].window` — a **relative** string ("D-20 to D-6", `src/discovery/playbook-store.ts:48`) | `DayRange` (`horizon-range.ts:19`) | date | **No** — the payload has no absolute dates; the probe knows the event dates server-side. Needs the store view to emit resolved `windowStart`/`windowEnd` per basket symbol (a field, not a new route) |
| Decisions due × range | `GET /api/desk/:id` `decisions[].clocks` — **words** ("Expires in 37 days", `decisions-view.ts:116-130`) | the same payload's `positions[].expiresInDays`, `positions[].nextEvent.at` | position → date | **Yes, indirectly** — join `decisions[].symbol` to its position in the same payload and read the dates there; cleaner if `Decision` carried `dueOn` (a field) |
| Guidance *until* × range | `GET /api/trade/guidance?symbol=` → `LeverCall.until.date`, `ManageCall.until.date`, `WaitingOn.date` (`position-guidance-types.ts:205,257,316`) | `DayRange` | date | **Per symbol, yes** — the engine runs in the browser (`guidance.ts:13-16`); **book-level, no** — one ~30-call read per held symbol; a book-level sheet wants an endpoint (the owner member file's seed, slice 0a) |
| Expirations × range | `GET /api/trade/option-positions` `rows[].expiration` (ISO, `options.ts:183`) | `DayRange` | date | **Yes** — `RunwayLens` already draws a 90-day timeline off it (`positions-lens.tsx:224`) |
| Chain expirations × guidance DTE marks | `GET /api/trade/chain` `expirations[]` (`options.ts:72`) | guidance `dteStrip[]` (`position-guidance-types.ts:212`) | date | **Yes** — both on `/trade`; the chain owns the control (#3407/#3523), guidance marks it |
| Heartbeat verdicts × store cards | `GET /api/desk/:id/heartbeat` `playbooks[].playbookId` | `GET /api/playbook-store?id=` `cards[].id` | playbook | **Yes** — two fetches, one lookup; today the verdict table shows ids only (`heartbeat.tsx:30`) |
| Bot decisions × fills | `GET /api/desk/:id/decisions` `outcomes[].activityAnchor` (`#act-<orderId>`) | `GET /api/desk/:id/activity` `activity[].orderId` | order | **Yes** — the anchor resolves wherever the ledger mounts: the Profile page's Ledger and `/u/$id/ledger` (`u.$id.ledger.tsx`, the plan's dead end 5) |
| Fills × earned milestones | `GET /api/learn` `milestones[].earned.orderId` (`learn.ts:18`) | `GET /api/desk/:id/activity` `activity[].orderId` | order | **Yes** — nothing renders it today (a fill row could say "earned 201") |
| **Retired 2026-10-25 (#5994): no tab, no Profile card, writes refused; kept as the record.** Council lines × playbooks | `GET /api/council` `entries[].playbookId` (`council.ts:13`) | `GET /api/playbook-store?id=` `cards[].id` | playbook | **Yes** — the council already ships `plays[]` (id + symbol) for its selector |
| Wire trades × my accounts | `GET /api/wire` `trades[].whoId` | `GET /api/settings` `accounts[].id` | account | **Yes** — the feed has `is:bot`/`is:human` (`wire.ts:115`) but no "mine" |
| Leaderboard row × desk | `GET /api/board` `rows[].key` | `GET /api/desk/:id` | account | **Yes** — the hovercard does it (`desk-hovercard.tsx:19`) |
| Closures × any calendar outside R&D | `GET /api/research` `closures[]` — the only carrier (`content-api-routes.ts:66-78`) | whichever page mounts a calendar | date | **Yes, with no fetch** — the topbar clock already imports `MARKET_CLOSURES` from `src/domain/market-calendar.ts` (`app/src/live/market-session.ts:1`) and says "Market closed, opens Tue 9:30 ET" on every route; what no page outside R&D renders is the *reason* and the hatched cell (§5.4 ◆, corrected in 1b) |

## 5. The grouping — seven groups, wargamed (slice 1b)

_Settled by the wargame: 86 scenarios (the five member journeys, then rounds by angle — first
week · earnings week · a losing week · rebalance day · a phone-only month · a bot-watcher's audit ·
a four-session week · the closures), 402 steps, 497 distinct entity pairs (984 counted both ways),
five rounds. **Honest count: the run stopped at the round cap, not at two dry rounds — the fifth
round still added links**, so the diminishing-returns criterion in the plan was not reached
mechanically; the cut below is the best over 86 scenarios (modularity 0.122 against 0.090 for the
draft that stood here) and a sixth round that moves an entity between groups is part of every
falsifier. Each group is **one key, one home**, the pairs that put its entities on one screen, the
calls in Eric's words it honours, the red pass's amendments applied, and the dated observation
that moves an entity out. Seven red passes ran, one per group; all seven returned **holds with
amendment** — the amendments are folded in below, marked ◆. The group names are ledger names: a
member reads the job (Overview · Positions · Activity · Market calendar · Milestones · Feedback),
never the name._

### 5.1 The book — what this account holds, what it is worth, what needs a decision

| | |
|---|---|
| **Key** | **account** — owned → all thirteen entities; any account → the open six (tiles · position · decision card · consideration chip · activity · pulse), read-only ◆. Position · order · decision live inside it; date/range is the window it is read over. "All accounts" is the member joint: the `+ total` is member-keyed (`resolveNetWorth`, `app/src/routes/accounts.tsx:82-96`) ◆ |
| **Entities** | Owned account (the switcher facet only — id · name · kind · `suspended`; the credential, timezone and remove facets stay Settings' `AccountCard`, the irreversible class ◆) · Net worth · Equity curve · Desk tiles + allocation · Position (+ lots, next event) · Option position (+ book greeks) · Needs-a-decision card · Alert · Order (working) · Order event (live) · Activity event + reasoning · Pulse · Consideration chip · Book health (findings, per-play numbers — the **Balance** section, #5493 slice 3: the book is the page, a playbook is what a finding drills into) · Closed trades by who started them (the metrics view, moved off R&D → Playbooks, #5451 P3) |
| **Home** | the Profile page `/accounts` (owned; `app/src/routes/accounts.tsx:107-123`) and the any-account page `/u/$id` (reached from the Leaderboard — #2321, never Profile): one page shape, `sectionsFor(kind)` (`accounts.tsx:78`) plus ownership-gated writes (#3345/#3350) |
| **Falsifier** | by the crawl re-run after 2d (target 2026-10-10): the returning-trader journey still acts on an expiring option from `/trade?section=orders`' alert strip rather than the Overview's queue, or Eric asks on the live route for alerts back on Trade → Alert returns to the workbench; Pulse's standing facts read to Eric as "a second net-worth card" → they stay a sub-route of the any-account page and only the week joint (Pulse × Activity 13/13) renders on the book |

**Ledger — one account's orders (#5281, 2026-10-18).** The Profile section once called Activity is
the **Ledger**, `?section=ledger`, and the any-account page's is `/u/$id/ledger` (read-only, the
playbook withheld from a non-owner, #885). It lists the account's orders newest first: what was
done, the cash it moved, the bet and why, with the insights derived from each order and its
related orders (a buy and the sale that closed it) beside it (#5160 round 9). **Overview** is
positions and standing, not "the ledger" (this replaces #5160 round 0's wording); **Activity**
is only the league's feed in the top nav. The old addresses still work: `?section=activity`
resolves to the Ledger (`sectionFromSearch`, `profile-sections.ts`) and `/u/$id/activity`
redirects with its query and `#act-<orderId>` kept. The server path stays
`/api/desk/:id/activity` (a contract other lanes read; members never see it). Wrong if, by
2026-11-15, members or study runs still call this tab "activity" when they describe an order.

*Settled after the rename landed (#5281 slices 3–4, 2026-10-18).* **The wire path is kept.** The
route returns the server's `ActivityEvent` record, the same shape the league feed is built from,
and dozens of call sites read it (study worlds, stability budgets, stubs, server specs); renaming
it would split one record under two names to fix a word no member sees. **No bigger refactor is
built now.** Of the three candidates, the two homes are already one (`AccountLedger` serves both
the Profile section and `/u/$id/ledger`, #5165; "All accounts" stays a bounded merge on purpose),
the shared row is a styling overlap, and pairing a sale with its buy (#5317) came out as a small
join on the round-trip matcher (`roundTripLinks`), not a transaction model. A transaction model
earns its build when a roll (close one contract, open the next, #5160 C) must read as one entry:
that is the single trigger, and it has no issue yet. Wrong if, by 2026-12-15, a Ledger change
needs the same join re-derived in a third place, or a roll is asked for: then file the model.

**Balance — the book read as one system (#5493 slice 3, 2026-10-16).** A section of the Profile
page, `?section=balance`, straight after Overview: one account's, bot or human, never "All
accounts" (`sectionsFor`, `profile-sections.ts`). No new route — the history of homes for
playbooks (#881 → #885 → #3343 → #3623) is the warning against a fifth. **One list, ranked,
not two tabs** (the open question on #5493's 2026-10-16 comment): the findings first (gate, then
signal, each with its play as a link to that playbook's card — the book is the page, the playbook
is what a finding drills into), then the plays most idle first (desktop adds the per-play numbers
beside each row, never new concepts), then the closed trades — the scoreboard Eric marked on
R&D → Playbooks ("a high level metrics dashboard… belongs in a metrics view", #5451 P3), moved
here so there is one metrics home and R&D → Playbooks stays a catalog. The head's health line
opens it. Wrong if, by 2026-11-16, the closed trades are the first thing a member scrolls past to
reach their findings — then the metrics earn their own section. Not yet drawn: the Leaderboard's
and the Profile's own links to the closed trades (#5157, #5168).
**Over time (slice 5, 2026-10-17).** Each finding row also says how long it has stood and which
way it is going, as a glyph and words on the row's second line (▲ Worse · ▼ Easing · ▬ Steady ·
✦ New, then "standing 3 days"), never a new section or chart: the server samples every account's
findings hourly into a bounded file (14 days, one sample an hour), and the owner's payload reads a
finding's run of unbroken samples back. Direction compares against the last day (a level change
beats a number change; under 10% is steady). Nothing is drawn for a finding with no history.

**The evidence.** 165 steps in 71 of 86 scenarios put two or more of these on one screen — inside
weight 343, the densest cluster. Strongest pairs: Equity curve × Net worth 20 steps/15 scenarios;
Option position × Position 20/17; Needs-a-decision × Position 19/18; Needs-a-decision × Option
position 18/16; Activity × Net worth 18/17; Net worth × Owned account 15/14; Alert × Option
position 13/11; Alert × Needs-a-decision 12/11; Alert × Position 10/10; Pulse × Activity 13/13;
Desk tiles × Position 13/11. The #3407 P4 open ask ("alerts strip: Trade or the account page?") is
answered by the data: Alert sits beside the card or the positions 35 times and beside the Ticket 4
(moving Alert to the workbench drops modularity from 0.122 to 0.113) — *"DeskAlerts mounts on
`/trade?section=orders`, the pager on `/accounts`. Neither links the other, and the card's clock
is words, so the reader matches them by name"* (a long call bleeding into expiry, s1); *"The
Monday read on `/accounts` shows no working orders at all. Missed signal: the stale limit fills
into EEM's next event"* (ten days away, s3). Pulse: *"`/accounts` never links the member's own
account page, so a new member cannot reach their own recap from the cockpit: an unreachable page,
not just extra clicks"* (end of week 1, s1).

**Honours** #2953 (net worth first — "IS the page identity"); #3345/#3350 (self-scoped; two homes
by ownership; no "desk" in copy); #2321 (the any-account page stays outside Profile); #3689
(nothing opens over the hero — the `NewHighCeremony` overlay already covers the topbar clock,
`new-high.css:5-9`, flagged); #674 as #3407 holds it (working orders keep a pane on Trade — see
the flagged fork below).

**Moves.** Alert: from `desk-alerts.tsx` mounted only at `orders-section.tsx:34` → the Overview's
queue. Working orders: added to the Overview's queue (cancel/modify are book writes). Pulse: from
`u.$id.pulse.tsx:129` only → the book, in two shapes (below). Consideration chip: served on
`GET /api/desk/:id`, unrendered since the decision pager (`git show 84ef017a4:app/src/shell/decision-pager.tsx`, line 11; retired in #5081) → the position row / Map lens,
owner-only.

**Amendments applied (the red pass).**
- ◆ **The key does not select all thirteen for a non-owner.** Seven entities are served only for
  owned ids — Owned account, Net worth (`src/server/networth-api-routes.ts:18-22`), Equity curve
  (`src/server/equity-curve-routes.ts:39-41`, 404 unless owned — §2a listed it "Gated by: —",
  corrected), Option position (`src/server/option-positions-route.ts:59-61`, corrected), Alert,
  Order, Order event; six ride the open desk payload (`desk-json-routes.ts:114-118`). The key is
  written as two selections, above.
- ◆ **The 390 face is three things, not thirteen.** The Overview already stacks ceremony → net-worth
  card → pager → the character card (664px art) → positions under a sticky head that pins 36–47%
  of the viewport (panel §3). The phone face is **standing (Net worth) · one queue · positions**,
  with Activity and the recap as sections; the other nine render as fields inside those three,
  never as strips (phone-only.md §3-4: "a second screen is a second visit").
- ◆ **One queue, keyed on position, below the standing, still.** The same OCC renders today as a
  card, a position-watch alert, an option-position row and a blotter row, with two acknowledgement
  systems (a localStorage snooze with no date, `git show 84ef017a4:app/src/shell/decision-pager.tsx`, lines 29-45, retired in #5081; a server dismissal by
  `fingerprint`, `desk-alerts-route.ts`). The card id `${kind}-${symbol}` (`decisions-view.ts:206`)
  and `alertFingerprint` (source · priority · symbol · dedupeKey) share the symbol, so the alert's
  priority word + title become the card's clock line and the server dismissal replaces the
  localStorage list (closing MISSING 12). Order-watch alerts (filled · cancelled · rejected ·
  replaced) are Activity rows by the route's own description (`src/alerts/order-watch.ts:14,23-31`),
  never queue items. The queue sits **below** net worth and does not animate (#2953: nothing over
  the hero; #3689: "the ceremony is the only thing that animates" — a position-watch alert is
  re-derived per read and flips with `inTheMoney`, `position-watch.ts:63-83`, so a strip beside
  the hero would be a banner that animates by data).
- ◆ **Order has one home per moment.** The scenarios split Order by moment: placement/modify
  beside the Ticket (7 steps) versus the standing "is anything due" read beside the card, the alert
  and the position (12 steps). **Working orders are the book's**; Trade keeps only the ticket's own
  order through Order event + the `RecentOrdersStrip` already on both ticket gates
  (`option-gate.tsx:535`, `trade-gate.tsx:386`); recent orders are Activity. Retiring the full
  Orders pane from Trade is a **flagged fork — "reverses #674 / your 2026-09-22 workbench call"**
  (`orders-section.tsx:9-16`), judged on the live route, not slipped in.
- ◆ **On the any-account page the card is a read.** Its primary links `/trade?desk=<other>`, which
  silently switches to the viewer's first account (`trade.tsx:630-632`, dead end 4). On `/u/$id`
  the card renders as a read ("this account is deciding…") with no primary, and the Consideration
  chip does not render (#885: subscribe nudges are owner-only).
- ◆ **"All accounts" merges every owned book's cards into one queue by stake** — today the roster
  replaces the pager, the money strip does not render, no ceremony plays, and "Needs you" counts
  `desk.decisions.length` ignoring snoozes with nothing to open (`accounts-overview-section.tsx:77-104`;
  the decision key has no URL carrier, §3). The cross-account gaps are MISSING 9.
- ◆ **Pulse is two shapes.** `DeskPulse` (`app/src/live/pulse.ts:61-67`) carries standing facts —
  `curve.peak/drawdown`, tiles, streaks, the doubling race — and `weeks[]`, the recap keyed on
  date/range that joins Activity 13/13. The standing facts fold into the net-worth card (a second
  fetch, same card — the form strip already shows the trade run, `networth-card.tsx:68`); `weeks[]`
  is the recap section beside Activity. The panel's "Pulse stays a section" rested on a fetch fact,
  not a grouping fact.
- ◆ No split by ownership (every non-owner read uses the open six plus the league's Wire and
  Leaderboard — the same page with gated writes) and no merge with the bot's loop (its reads are
  the viewer's book; its joint is Activity's reasoning + the order anchor).

### 5.2 The bot's loop — is it running, what it decided, what it is subscribed to, the owner's switch

| | |
|---|---|
| **Key** | **account × playbook (any kind)** ◆ — Heartbeat is bot-only (`sectionsFor`); a human account's subscription has no run state (MISSING 21). Date: `since` · `lastPassAt` · the window. Order (`activityAnchor`) joins it to the book's fills |
| **Entities** | Heartbeat · Decision cycle (a bot's pass) · Thesis · Playbook subscription · **the own-bot switch** (`OwnedAccount.suspended` + `POST /api/settings/bot-control`, ownership-gated — `src/server/settings-api-routes.ts:126-151`) ◆ |
| **Home** | two by ownership, said out loud ◆: owned → `/accounts?account=<bot>&section=playbooks` (`heartbeat` is an alias, `profile-sections.ts`) and `…=thesis` (`accounts.tsx:251-252`; the chip in the sticky header, `heartbeat.tsx:73`, #3687); non-owned → `/u/<bot>` gains a Heartbeat section (state + verdict words; playbook ids withheld per #885 until #8254 named them by strategy to every signed-in member) and a fills view keyed by `whoId` ◆ |
| **The Bots screen** | `/bots` (#8254): one card per bot account (`bots-roster.tsx`), each a joint into its own `/u/<bot>/playbooks?checks=open`, never a copy of its checks; Follow is a pin, not a subscription |
| **Falsifier** | the playbook key returned for non-owners of a bot (#8254, 2026-11-24) — reversed if Eric reads a bot's named strategies on another member's view as a leak → `playbookRead` returns `none` for non-owners again; the bot-watcher crawl after 2d still cannot tell "stood down until Monday" from a fault → the group is missing its end-date entity (MISSING 11), not its home; Eric on the live route reads the switch beside the Thesis as "Settings leaked into my book" → only the suspend *state* renders here and the switch returns to Settings |

**The evidence.** 42 steps in 22 scenarios; inside weight 78; a separate group scores higher than
merged into the book (0.122 vs 0.105). Pairs: Heartbeat × Playbook subscription 16/13; Decision
cycle × Thesis 12/11; Decision cycle × Heartbeat 8/8; the switch × Heartbeat 7/7; Subscription ×
Thesis 7/7. Joint to the book by order: Activity × Decision cycle 13/12. *"Pause or unsubscribe is
decided on the evidence from steps 2–4 and should sit next to it. Fleet controls mount on
`/settings` MissionControl, 2 route hops from the evidence. Subscriptions live on R&D → Playbooks.
The owner leaves the account to act on it"* (Sauron hit the restricted rung, s5); *"Taking over a
bot's position safely takes three writes in order: suspend, trade, resume… three routes and about
6 taps, and a missed resume leaves the bot dark"* (the bot's assignment alert, s4).

**Honours** #3350 (bot-only sections stay `sectionsFor(kind)`); #3687 (the heartbeat chip in the
sticky header; Decisions retired into Heartbeat + Activity); #1307 (red on silence — a stood-down
bot must never read as sick); #885 (the playbook key owner-only — see the flag); #3194 (untouched).

**Moves.** The subscription row: from `playbook-store-cards.tsx:141` via `/research?section=playbooks&account=`
→ **one row per playbook beside Heartbeat** — verdict + capital/mode/enabled + the resolved window
and next print — joined on `playbookId` (§4 already lists heartbeat verdicts × store cards as
client-side; the verdict table shows ids only, `heartbeat.tsx:30`); the card's body (evidence,
rules) stays in R&D. **Carry the reversal flag in his words:** #3623 (2026-09-23, "move this
view/view content to research") placed "Subscribe as" in Research; this is the sixth home in four
weeks (#881→#885→#3343→#3623→the bot's page); his 2026-09-26 "bolt on off to the side" is the newer
word. The own-bot switch: from the Settings account card → beside Heartbeat; **Mission Control
never leaves Settings**. **Amended 2026-12-07 (#7673, shape B):** the own-bot switch and Mission Control's
"Suspend every bot" are also echoed in the member menu, two taps from any page on a phone; the panel
itself (per-bot rows for the league, the companion model, lifting the hold) stays on Settings.

**Settled 2026-10-05 — the subscription row stays on R&D** (#4642's settled fork "Homes: configure
on R&D → Playbooks; observe on Activity + Heartbeat. No new route", built in #4649). The move above
is not taken. The row stays on its card and leads it (`playbook-subscription-row.tsx:53`, subscribed
cards first), and the bot's roll call on its Playbooks section links to it: "Change in R&D ›"
(an opened card's "Change or pause it in R&D ›"), `/research?section=playbooks&account=<bot>`,
owner-only (`playbook-cards.tsx`, drawn only when `named`, the owner's `showPlaybooks`).
The link joins observing to configuring without a sixth home. Revisit only if the roll call itself
needs the controls, not just the way to them.

**Amendments applied (the red pass).**
- ◆ **"Fleet controls" was the wrong entity.** `/api/controls` is fleet-wide (`allSuspended`,
  every bot, `companionModel`, the audit line) and answers `{owner:false}` to anyone not
  env-allowlisted (`src/server/controls-api-routes.ts:9-12,75-83`), so "account (kind = bot)"
  selects none of it and a member who owns a bot by join never sees it. The per-bot switch is a
  relation of Owned account (`app/src/live/settings.ts:16-17,74-80`) gated on ownership, "NOT the
  env-allowlist" (`settings-api-routes.ts:126`); it joins here by account. Fleet controls stay in
  Settings with the shell's keyless pair (§5.8); "is it just Sauron, or the whole fleet?" is the
  Ops status × Heartbeat joint.
- ◆ **Thesis carries no owner's switch.** `BotControls` is a `<fieldset disabled>` for everyone
  (`thesis-drawer.tsx:36-42`) whose "Target account" is the *viewer's* human accounts — a
  prospective subscriber's control, shipped locked; the #3186 safeguard ladder has no code in
  `app/src` (one comment). The owner's write controls that exist are exactly the own-bot suspend
  and the subscription's set-enabled/unsubscribe (`subscriptions-api-routes.ts:203-213`); the
  stand-down end date is the MISSING third. §2a's gate "BotControls owner-only" is corrected to
  "disabled for everyone; a non-owner's control".
- ◆ **Landmark leaves for the league** (§5.7): its dials derive from standing and P/L (power = rank
  among bots by return, `src/observatory/standings.ts:4-16`; health = unrealized/basis,
  `src/universe/project.ts:95-109`), nothing from the loop, and its home is the league card
  (#3727). The heartbeat *state* may render as text beside the standing ("quiet by design, not
  sick"); a heartbeat-fed mood stays closed unless Eric opens the fork (#3725, #1307).
- ◆ **The heartbeat vocabulary.** `HeartbeatState` is `beating | stale | market-closed | no-record`
  (`app/src/live/heartbeat.ts:7`); `no-window` is a *playbook verdict* state (`:8`) and `halted` is
  a detail string (`bot-heartbeat-view.ts:40`). A suspended bot's passes still write records with
  `halted = "suspended by owner"`, so in market hours it reads "● Running · checked the market 20s
  ago · halted: suspended by owner" — the fault word with no until. (The word members read for
  `beating` is "Running", `heartbeat.ts` `WORD`, #5044; the enum value stays `beating`.) MISSING 11 is specified against this enum.
- ◆ **390 (a phase-3 note, not a grouping change):** the per-playbook row renders as a card ≤860
  (the verdict table is already four columns); the own-bot switch rides the chip's popover for
  owners (`git show 84ef017a4:app/src/shell/heartbeat.tsx`, lines 80-96; the chip has since retired into `PlaybooksHeadLine`, #5073) — beside the state it changes, no header growth (#3687's budget);
  the suspend → trade → resume path needs the switch reachable from Trade's ticket when
  `?desk=<bot>` — a joint through `AccountField` (`trade.tsx:118`), not a section.
- **The #885 flag, settled for bot accounts (#8254 PR 2, 2026-11-24).** "At this time, we do not
  show what playbooks others are using" (Eric, 2026-08-29) is superseded for **house bots** by his
  newer call (2026-11-10, #6007: "user account and trade information is visible to other users for
  the sake of gameplay"), and a watching screen that cannot say what a bot runs cannot say why it
  skipped. So a signed-in member now reads a bot account's playbook ids, modes and strategy tags on
  its heartbeat, decisions, thesis, Activity rows, positions and the league feed
  (`desk-owner-gate.ts` `playbookRead`: `owner` · `names` · `none`). Still the owner's: the
  broker's words (#4650), a playbook's retire rule (#5043, legacy invalidators cut at read time)
  and the drawn play on the Thesis (#5327); a card's rules and the way to change it render only
  for the owner (`owned`). Unchanged: a human account's non-owner read, and every read from the
  pre-auth side of the invite gate. Names read as strategies, never raw ids ("The wheel on CRWV ·
  Sells puts, then calls on shares it's assigned"; `strategyNaming`), the first step toward
  #6771's one strategy library.

### 5.3 The name on the workbench — the quote, the chart, the chain, the lever calls, the ticket for one symbol

| | |
|---|---|
| **Key** | **symbol** alone ◆ — expiration and rung are sub-keys of the Chain and the Ticket only (Quote has no date; Bars' `days` is a lookback; the lever calls carry no rung — MISSING 35); position is the group's **joint** to the book, carried by the stake and `?manage=`; account is a joint too, and its carrier is broken (`?desk=` not owned falls back to `accounts[0]`, `trade.tsx:628-632`) |
| **Entities** | Quote · Bars · Option chain · Position guidance (the lever calls — the group's joint entity ◆) · Ticket / option / spread draft |
| **Home** | Trade `/trade` — the Bench (#3407): `DeskTicket` `trade.tsx:142`; the chain's default home is the **ticket's accordion** (`option-gate.tsx:189`, Ticket Accordion 2026-09-22 ◆), `chain-section.tsx:83` the standalone pane; `guidance-view.tsx:103`; `QuoteHeader` on every ticket pane. Docked ≥1280 the bench is ticket (+ chain accordion + chart when it is an option ticket, full width, `bench.css:1-14`) + orders; Chain and Guidance dock only when `?section=` names them, one at a time (`trade.tsx:448-449`) ◆. Folded <1280: one pane by `?section=`. Two panes ride the switch that are not one symbol's tools: **Outlook**, the symbol summary that leads the guidance read (§2b), and **Watchlist** (`watchlist-section.tsx`, #4332), the names a member keeps an eye on, one tap onto the bench, placed by #3407's own call: "an auxiliary entry into the bench, never a home" — so it never docks (written here by #8005 slice 1) |
| **Falsifier** | a new round finds the Research call needed beside the ticket more often than beside the position (today a tie, Guidance × Call 23/20 vs Position × Call 23/18) → R&D's call board gets its Trade co-location before the book's; Guidance's no-stake entry reads fall below its with-position reads by more than 3:1 (today ≈27:38 of 65) → the position key wins and Guidance moves to the book with `GET /api/trade/guidance` gaining a participant id ◆; the 390 judge lines for the timed steps still read "cannot tell whether to act without switching panes" after the option ticket carries the lever-call line and the held contract → the group is two panes wearing one name and splits into fill (Ticket · Chain · Quote) and read (Guidance · Bars) ◆ |

**The evidence.** 58 steps in 41 scenarios; inside weight 89; Guidance × Quote 21/20; Chain ×
Guidance 18/16; Quote × Ticket 14/14; Chain × Ticket 12/11; Chain × Quote 11/11. The group's
outward joints outweigh its inside (to the book 208, to R&D 181, to the ladder 57): the workbench
is where the book (a position and its stake), the calendar (the print and the expiry) and the
ladder (the rung) meet one symbol — that is its job. Six timed steps need Ticket × Chain × Quote
as one read under a bell (buy back the call before 15:45 on the train; close the AMZN spread as
one order at 15:40); seventeen carry Guidance × Chain, the roll-or-buy-back read. *"Guidance sees
no stake, because `heldStake` is stock-only, so it offers AAPL entry levers… answers 'should I buy
AAPL?' instead of 'what do I do with this call?'"* (deep ITM call on launch day, s2). **Wire trade
leaves this group** (the draft had it here): it co-occurs with the Leaderboard 11 and Activity 11
times against the Ticket 3 — house data read against standing, not the name.

**Honours** #3407 (the workbench; chain owns expiration; the ladder strip full width across the
top); #1461 (the trade form stands on its own; the calendar presets, never drives); #3729
(research co-located for the ticket's symbol — a joint, not a merge); #1740 (no third band before
the h1 at 390); mobile-first (2026-09-05); #784 ("side by side only when the panes feed each
other") — weakest for the chart: `ChartSection` takes only a symbol and hands nothing back, Bars ×
Ticket is 2 of 58 Ticket steps; **not** reversed here — 2/58 is written as the dated observation
beside PATTERNS:117's falsifier.

**Amendments applied (the red pass).**
- ◆ **Guidance stays, as the group's joint entity.** By pairs it is joined to the book (≈78) and
  R&D (≈54) more than to its group (43, of which Guidance × Quote is mostly satisfied inside its
  own payload — `GuidanceInputs.spot`); 31 of 65 Guidance steps carry no group-mate (the `/accounts`
  triage and wait reads). A split to the book was tested and rejected: `GET /api/trade/guidance?symbol=`
  takes no account (`option-api-routes.ts:346`), the no-stake entry reads have only the symbol key,
  and #3729 names both homes ("in proximity to my positions and the trading form").
- ◆ **The position sub-key selects less than the draft claimed.** `?manage=` is consumed by
  `focusFrom` → the Orders pane's `OptionPositionsCard` (a book entity, `manage-handoff.ts:15-26`);
  `heldStake()` reads the book's payload and is stock-only (`guidance.ts:111-119`), so a held long
  option, short put or spread gets entry levers (MISSING 7). `OpenCall` is calls-only, `ManageCall`
  covered calls only.
- ◆ **Bars has two jobs.** 7 of 12 Bars steps are the benchmark or adjudication read with no
  group-mate (October against the market; "did the forecast come true"). Its home is the chart
  pane; its benchmark read is a joint to the book (`hero-chart.tsx:107-110`), its adjudication read
  a joint to R&D (Research call) and the loop (Decision cycle — MISSING 19).
- ◆ **The phone rule.** At 390 the bench is a five-way exclusive switch (`trade.tsx:113-119`,
  #1749), not a screen; the option ticket is the 390 pane and already carries Quote and the chain
  by construction; the lever-call line and the held contract are the two rows the scenarios ask it
  to carry; Bars stays a tap away (the returning trader skips the chart).
- ◆ **Order event's order key is the joint to the book and the ladder**, with `order-receipt.ts`
  (was `fill-headline.ts`) as its carrier: Ticket × Order event is 9 steps where the fill, the rung and the book meet on
  one order id ("filled" and rung 102 in the same fill).
- ◆ **The incoming carrier is dry where it hurts.** The pager's `tradeHref` builds
  `?symbol=&strike=&exp=` — an *open* preset — for a held contract and bare `?symbol=` for shares
  (`decisions-view.ts:188-193`), never `?manage=<OCC>` nor `&section=guidance`; "Review on Trade ↗"
  on a held call opens a ticket to buy more of it. A slice on the joint, not a grouping change.
- ◆ **The Ticket × Option position border.** `validateSell` reads only the held quantity
  (`src/trading/order-ticket.ts:128-146`) while `heldStake.callsSold` already computes the shares
  promised to open short calls (`guidance.ts:120-127`) — a 60-share trim on 150 shares with one
  call sold reviews clean and leaves the call uncovered (MISSING 16).
- ◆ Merge with R&D tested and rejected: two keys in one group, and it reverses #3623 and #3729's
  co-locate-never-merge. The symbol-scoped wire (`fetchWireForSymbol`, no caller) is a dry symbol
  joint to the league, not a member.

### 5.4 R&D — the calendar, the house calls and ledgers, the closures, the playbook catalog

| | |
|---|---|
| **Key** | **date/range** — the event is its id; symbol and playbook scope it; the doc *rides its event* (its only date is `lastAssessed` — freshness, not the range ◆). The range keeps its own today (`marketToday()`, `board-section.tsx:321-322`); the topbar clock is not this group's ◆ |
| **Entities** | Research event · Research call (a ledger's horizon rows) · Research doc (study, ledger) · Research symbol (watchlist + next print) · Day range (a lens around an anchor) · Market closure · Playbook store card — by **strategy** from #4469: one card per strategy, a row per pair (the wheel is the card, CRWV a row), served as `strategies[]` from 3a and drawn from 3b; no new route — configure here, observe on Activity and Heartbeat · Authored play (draft, in shadow test, promoted) — **a member's own entry in the catalog**, written from a form at the top of Playbooks (#5457 slice 1): one more kind of catalog entry, not a screen and not a route; it is saved, it is the member's, and until it passes its test it does not trade. Its shadow test (slice 2) is a state of the same entry, shown on its own row — a status line, a count and the last would-be trades — never a second screen; promotion (slice 3) is the next state of that entry, shown on the same row as a checklist, one button and then Trading or Paused · **Conviction view** (a member's stated view, #5482 — §2e) and **Pair conviction** (an owner's reason and check day on one subscription, #4469 3c — §2a): two different things under one word, both on this page — a naming collision recorded here, not yet decided (#8005 slice 1) |
| **Home** | R&D `/research` — the house home (#3623): `board-section.tsx` (`CallBoard :59`, `ResearchFilters :227`, `EventHorizon :373` → `event-horizon.tsx:138`); the store `playbooks-section.tsx:67` → `playbook-store-cards.tsx:160` (the card stays, and its subscription row with it — settled 2026-10-05, #4649, with a link from the bot's roll call); the ledger page `src/server/research-page-routes.ts:6`; **R&D → Coverage** (`coverage-section.tsx`, its ring `coverage-ring.tsx`; #3811): where the house's research sits across the 11 GICS sectors — the calendar answers when, Coverage answers where, and a row's tap scopes the Board (`sector:`), so it is the date group's other index, never a group of its own (written here by #8005 slice 1); a member's conviction views as "Your convictions" under "Your playbooks" (`your-convictions.tsx`, #5482's own call: "a conviction lives beside the pairs it steers, no route of its own"), each steered pair naming its view on its row (`playbook-steered-by.tsx`), and the chat drafting one as a card. **Co-located, never merged**, by the symbol → date joint: the calendar head on the Profile page (slice 2·1) and Events on the book (2·2; its range head `book-range-head.tsx`, #5074, and its one-symbol head `events-symbol-head.tsx`, #6082); the band above the Bench (3b); the topbar keeps R&D |
| **Falsifier** | Eric's live reaction to Events on the book is "R&D bolted onto the cockpit" (the panel's own falsifier) → the co-location shrinks to the held-events line and this group stays whole on `/research`; after 2·1 the crawl's eric j1 s3 passes but the judge line still finds the week's calls read on R&D first → the Research call moves to the workbench (a −0.002 cut) rather than being co-located from here; the absolute window ships on the heartbeat/subscription view rather than the store view → the card follows the subscription to the bot's loop (restoring #885's 2026-08-29 "belongs at the account level view — because the trading account is the capital") ◆; a fifth home for research within four weeks (#881→#885→#3343→#3623) is the standing warning against any move that is not a co-location |

**The evidence.** 100 steps in 57 scenarios (inside weight 228). Day range × Research event 36/33
is the strongest pair in the whole matrix; Call × Event 24/20; Range × Call 19/13; Store card ×
Event 17/14; Range × Closure 17/14; Closure × Event 17/13; Range × Store card 15/12; Doc × Call
8/8 (the weakest — the doc holds here by its event). The core holds because it is **one payload**:
six of the seven arrive as one `ResearchShelfData` fetch (`app/src/live/research.ts:74-89`) that
the board parses with one query model (bare terms · `sym:` · `on:` · `lens:`,
`board-section.tsx:302-358`), so splitting any of them puts two carriers on one fetch ◆; the one
entity not in that payload (the store card, `/api/playbook-store?id=`, keyed by account) is the one
the data pulls elsewhere. *"The two joins contradict each other: `inSymbolScope` matches only the
event's `symbols[]`… The FOMC event's `symbols[]` is empty, so a scoped board says nothing about
EEM while the blotter says the Fed is EEM's event"* (the Fed call `sym:EEM` can't find, s2); *"The
date key has four week vocabularies: Council ISO week in UTC, R&D the lens week, Net worth a
rolling 7D, Pulse a Monday-start week"* (finding 4); *"D-20 means two different counts: the
research counts sessions, the engine counts calendar days"* (finding 5).

**Honours** #3623 (R&D the house home; the fold into the Profile page is **not** earned as a merge
— it is earned as two co-locations by the symbol → date joint, 62 scenarios); #3729 ("in proximity
to my positions and the trading form"); #1704 (week default carried with its falsifier — the
four-vocabulary finding and the fogged-day scenarios are that falsifier's data); #1461 (presets,
never drives; the chain owns expiration, #3407/#3523); #3622/#3527 (the two Playbooks co-located
via the rung key, never merged); #1736 (the fiscal-quarter label rides with the range).

**Amendments applied (the red pass).**
- ◆ **The clock leaves.** The Market session clock sat here by fiat: not one step located on
  `/research` lists it (every clock step is on `/accounts`, `/trade`, `/activity`, `/leaderboard`,
  `/onboarding` or `/settings`); its pairs are the book's (decision card 13, position 11, option
  position 11, ticket 10) and a cut with the clock in the book scores 0.133. "Today is the clock"
  is not a join the code makes — the range anchors on `marketToday()` inside the board and the
  clock is a client timer with no range. It is a shell entity (§5.8); its book joint is joint 12.
- ◆ **The store card is held by the call, and the falsifier is now written** (above): its
  strongest pair is the subscription (22/19) and a cut with the card beside the subscription
  scores 0.128 vs 0.122; its "calendar attachment" rests on a join the payload cannot make
  (`window` is "D-20 to D-6", `src/discovery/playbook-store.ts:47-50` — MISSING 1). #3623
  (2026-09-23) holds; the data would accept either.
- ◆ **Council line is R&D's joint to the league, not a member** — it sits beside this group's
  entities in 18 steps (call 8, store card 7, range 5, closure 4) and the league's in 8, and the
  four-session-week scenario needs the Sunday line, the week lens, Labor Day hatched, the Sep-11
  expiry and Friday's CPI in one row. Its week vocabulary is settled by the range (the council's
  ISO-UTC week, `council-store.ts:75-85`, becomes the lens week); its `mine` half renders on the
  book (§5.7). Home unchanged (the league page — #2321 holds, not Profile).
- ◆ **Closure × clock is the joint the key's "today" actually joins** (11 steps, all off
  `/research`). The quoted gap — "Market closure rides only `GET /api/research`… so no trading
  surface can say *fills Monday, market closed Friday*" — is true of the payload but not of the
  client: the topbar clock imports `MARKET_CLOSURES` directly (`app/src/live/market-session.ts:1`),
  computes the early close and the next open around holidays and already says "Market closed,
  opens Tue 9:30 ET" on every route. What no trading surface can say is the **reason** ("Labor
  Day") and the hatched cell; the closure table needs no endpoint to reach the book — the panel's
  slim calendar endpoint is needed for **events**, not closures (joint 1 corrected).
- ◆ **The co-located head is range · arrows · lens only.** At ≤860 the topbar already spends a
  full-width row on the clock (`git show 84ef017a4:app/src/styles/market-session.css`, lines 150-155; the clock has since shrunk into the status line, #5075) and the calendar is a ~290px block at
  390 (#784, never placed); on Trade the fog line travelling with the head would be the third
  carrier of rung 501 on one screen beside the chain's "— locked (0DTE)" chip and the milestone
  strip ("Rung 501 is drawn three times", the door from 202 to 501, s2) — the milestones driving
  the trade form again against #1461. The fog line stays with the board that renders it (joint 8,
  the ladder's); the "today" anchor stays the topbar's.

### 5.5 The ladder — the rungs, the courses and checks, onboarding, the human playbook chapter

| | |
|---|---|
| **Key** | **member × rung** — intended; **served today as the session's first owned account × rung** ◆ (`resolveOwnerId`, `src/scripts/dashboard-access.ts:92`; `/api/trade/plays` and `/api/learn` pass it to `progression.view(participantId, opaqueMemberId)`, `plays-api-routes.ts:117-125`, `content-api-routes.ts:81-87`; order review/submit compute the *traded* account's ladder, `option-api-routes.ts:364-376`). Order joins a rung to the fill that earned it; never account by intent (#888). MISSING 33: a member-keyed ladder read — until it lands the Milestones section is not honestly viewer-level |
| **Entities** | Play / rung (the ladder) · Journey (courses · milestones · checks) · Onboarding (M·01) · Human playbook (M·03 chapter) · the training-wheels preference (`PlaysIndex.wheels` + `POST /api/trade/wheels`, `plays-api-routes.ts:100-137` — no row in §2d until now ◆). **Persona class (join) leaves** for the book ◆ |
| **Home** | a viewer-level **Milestones** section of the Profile page (#888; 2b, #3807) — `shell/milestones-section.tsx`, its chapters `onboarding-chapter.tsx` · `ladder-chapter.tsx` · `playbooks-chapter.tsx`; the routes `/learn`, `/learn/trading`, `/onboarding`, `/playbooks` redirect there — with its chapters as **stacked cards and `?chapter=` as an anchor, never a second switch** ◆; identical on every account selection, the switcher **hidden** (not greyed) with one line saying why ◆. Its rendered joints stay where they are drawn: the strip · rung chip · ticket nav · locked panel on Trade (`trade.tsx:215,226,717`, #3407, #1461), the day-lens fog on R&D (`board-section.tsx:318,392`) |
| **Falsifier** | Eric reads a 5–6 item section switch at 390 as a band (the plan's doctrine falsifier) → the ladder keeps its own route and the Profile page carries only the strip; a round after the fill × rung join renders still finds the rung read first on a chapter page rather than on the fill or the ticket → the strip is the home and the chapter the joint; Eric asks for celebrations on `/learn` again after they move to the fill row → #469's ceremony surface is a graduated takeover, not a row; Eric asks, after 2b lands Milestones and Feedback as two sections, why the hello-gate card and the feedback ledger are on different sections → the two sections merge ◆ |

**The evidence.** 21 steps in 18 scenarios inside (Journey × Rung 16/15) against 90 steps of joints
to the book, 57 to the name, 62 to R&D: Rung × Ticket 20/16, Activity × Journey 15/15, Activity
× Rung 14/14, Rung × Call 13/11, Guidance × Rung 12/12, Chain × Rung 11/10. The rung is read where
it gates (the ticket, the chain, the lever) and where it is earned (the fill), almost never on
its chapter pages. The core (Rung + Journey + Onboarding) holds as **one ledger** because a fill
earns 202 *and* opens the comprehension check in the same event (`progression-service.ts:175-200`;
sold Tuesday, expired worthless, s2), and all three derive from one `progression.view` ◆.
*"`UnlockBanner` renders only on `/learn`… The Profile tab silently switches its landing from
`/learn` to `/accounts` once `onboarding.complete` flips, so the one page that celebrates is no
longer where the tab goes"* (day 1, s5); *"One rung, two predicates. The chain and the server gate
read 501's `locked`… The day lens reads `earned`"* (501 unlocked but not earned, s1).

**Honours** #888 (viewer-keyed; "not repeated inside every account row"); #1461 (locked = visible,
disabled, named; the milestones never drive the trade form); #3407 (the strip full width on
Trade); #3622/#3527 (the human playbook stays the M·03 chapter object); the fog-of-war rule
(2026-09-06); Eric's 2026-09-22 ("a member who's done onboarding wants their book, not the
milestones ToC" — the positive call for the fold; #1119's one-route-per-chapter is the
Claude-derived fork it overturns, row cited) ◆.

**Amendments applied (the red pass).**
- ◆ **The zero-account door is drawn before any fold.** `/accounts` returns early with "connect
  one from onboarding" when `accounts[0]` is undefined (`accounts.tsx:166-174`), so
  `/accounts?section=milestones&chapter=onboarding` loops a first-timer with no account. Either
  the Profile page's empty state **is** the M·01 checklist, or `/onboarding` stays the route for a
  member with no account and the section is its post-connect twin — the lift picks one and the
  crawl's first-timer j1 s2/s4 is the proof.
- ◆ **Onboarding under the sticky head reverses Eric's 2026-09-17 call** ("duplicating [account
  figures] here read as account-status content under a checklist heading") from the other
  direction: the cockpit head renders `AccountSwitcher` + `NetWorthCondensed` on every non-Overview
  section (`accounts.tsx:308-331`). Hence the switcher hides on viewer-level sections, and the
  chapters are cards, not a sub-switch (2 base + 2 bot + Events + Milestones + Feedback = 7 items
  is the third band PATTERNS.md:66-68 forbids).
- ◆ **Persona class (join) is the book's** — keyed "account (the one being created)", gated
  `canAddBots` = owner-only (`join-api-routes.ts:79`), never selected by member or rung; its two
  scenario steps co-occur with Onboarding only because `ConnectStep` hosts the form (Eric,
  2026-09-03: "the form's one home is here, not a join page"). It is Owned account's creation
  form, reached through M·01's connect step by the account joint — same page, different group.
- ◆ **The human playbook renders beside the store on R&D → Playbooks** as the rung-keyed "prove
  by hand" state of the same page — two objects, one surface (#3622/#3527 forbid merging the
  objects; 2c permits co-location); the M·03 chapter card becomes a link into it. This closes
  dead end 7 ("Two catalogs on two routes… R&D's store has no Wheel card", called away, s6).
  Falsifier: Eric reading the two lists as one system and asking which he subscribes to → the
  chapter returns to Profile.
- ◆ **The fill-row celebration renders only where the fill's account is the ladder's account** —
  the ticket's receipt (`readReceipt`) already knows the traded account, so #469's ceremony rides there
  first; `ledger-table.tsx` and `order-receipt.tsx` render no earned/milestone today (verified,
  zero references), and once they do a bot's fill row would celebrate against `ownedIds[0]`'s
  ledger. The claim (`POST /api/learn/claim`) stays on the viewer-level surface until MISSING 33
  lands. `Journey.celebrating` mounts in the cockpit head (viewer-level, every section) with its
  Claim; the Milestones section carries the check gate and the courses.
- ◆ **The fog sentence, corrected.** Not "the fog belongs to one entity drawn by this group":
  FOG-OF-WAR.md's ledger lists six fogs on four groups, each rendered by its host reading the
  plays payload — the rung is a joint read by six fogs; each is placed by the decision tree plus a
  prediction and reviewed live by Eric (predict, place, report). Still true: lifting the range into the cockpit must not carry the day-lens
  fog with it (joint 8).
- ◆ Not merged with Me (§5.6), but the shared surface is named: `Journey.gate` **is** the hello
  (`progression.ts:159-168`, satisfied by first-feedback), and one banner family renders both
  groups' earns (`EngagementUnlockBanner` on `milestones-section.tsx:156`, `CommunityUnlockBanner` on
  `feedback-section.tsx:55`). The split is by job — earned by fills and gating the ticket, versus a
  channel — and flips at no cost (merging changes modularity by +0.004).

### 5.6 Me — my channel to Moneypenny and my filings (the viewer's, never an account's)

| | |
|---|---|
| **Key** | **member** — bounded by exclusion: member-keyed and neither rung- nor account-scoped ◆. Honest split: the filing is member-keyed on the server (`GET /api/feedback` by `opaqueMemberId`); the thread is **member × browser** (`sc.moneypenny.v1.<member>` in localStorage, `moneypenny-storage.ts:6-14`; the only server record is the gate's boolean ack) — MISSING 23 ◆ |
| **Entities** | Moneypenny thread · Feedback filing + community earn (a wish from the journal is one, `source: "journal"`) · journal note (what happened · trade note; private, member-keyed, #8190) (the community banner only — `milestones-section.tsx:153`'s `UnlockBanner` is the ladder's ◆) · member preferences (theme · density · default account · timezone — today localStorage or per-account, MISSING 24 ◆) · **target split** (where the member wants their money to sit — shares, options, cash — stored per member on the server, #4607) |
| **Home** | the Moneypenny dock `moneypenny-dock.tsx` (`__root.tsx`, under every page — shell-level, in the page's flow so it covers nothing; the conversation in one pane (compact or expanded, opened on her latest answer's first line, 2026-11-13; or hidden down to its header and the box so a phone shows the page, #7933), her moves and a one-line box; it replaced the right rail and its ≤860 overlay in #7487 slice 2; a game-master scene is one of its side threads, opened by the "Play a scene from this week's market" move behind `GAME_MASTER_PILOT`, #8191) and a viewer-level **Journal** section of the Profile page (plan 2b, #888; Feedback until #8190, its URL key still `feedback` until #8161 stage 2 moves it into the phone's journal app): `journal-section.tsx` holds the composer (`journal-composer.tsx`: a wish, files through `/api/journal` as a filing whose one home stays the feedback log; or a private note), the filings (`feedback-recent.tsx:89`, `community-banner.tsx:16`) and the member's private notes (`journal-notes.tsx`, `GET /api/journal`, the journal store on the volume — never a copy of a wish); and Settings → Preferences and Settings → Target (`target-split-card.tsx`, #4607 slice 1), the member's own settings — the book reads the target as a joint (the money row's trim-or-add line, `money-target.tsx`) and never owns it (written here by #8005 slice 1); the `is:feedback` kind on Activity's one feed (`?section=pulse` redirects there) is #1977's mirror board and stays in the league |
| **Falsifier** | a round finds a filing needed beside an account's position more often than beside the rail (today Filing × Position 2 vs Filing × Thread 9) → the filing takes an account key and the section moves; Eric on the live 2b route reads the Feedback section under the account switcher as "my account's filings" → it renders with the switcher hidden or leaves for its own route; the section switch overflows at 390 → the filings ledger folds into Milestones as its community chapter (form-level, the group and its key intact), falsified by Eric reading "my filings under Milestones" as a mismatch ◆ |

**The evidence.** 9 steps in 7 scenarios inside (Filing × Thread 9/7) and deliberately little
outside. Apart breaks the filing's only door and her only memory: the rail is the sole way to file
(`feedback-section.tsx:8-18`: "no form here") and the server folds the member's own filings into every
chat turn (`companion-context.ts:67-75`), so a filing without the thread has no entry and an
answer without the filings cannot say "did the snooze thing ship yet?". The dry-join evidence that
keeps it apart from the book: *"under `/accounts`' switcher the selected account implies the filing
is per-account, and on a second account the same filings would repeat"* (end of week 1, s5). Its
cost is keys that never travel: 12 of the 24 thread steps ask her about the page on screen (the
assignment alert s3: *"She reads the human book and can answer 'you hold no GOOG calls', a false
all-clear"*) against 7 pure filing steps and 5 ladder steps.

**Honours** #888 (viewer-level; rendered on every selection); the copy rule (#3729/#3186 — no
coined names in her answers or the section labels); #784 ("trades and issues… have no fundamental
overlap"); #1977 (the mirror board + 👍 tally is Activity's — the A+B go signal is 18 days old,
unbuilt); Eric's 2026-08-25 honesty rule (`src/domain/community.ts:1-9`: the community and
curriculum tracks are "kept deliberately SEPARATE"); FEEDBACK.md's metric ("a member got a real
answer, fast").

**Amendments applied (the red pass).**
- ◆ **The chat does carry context — the wrong one.** Not "no account context payload": the server
  injects `participantId = resolveCurrentId` (the session's single default account,
  `companion-routes.ts:152-166`, `dashboard-identity.ts:9-15`) plus the ladder, the last three
  filings, market open and the clock (`companion-context.ts:45-80`). What it never carried was the
  **page's** key: the client posted `{ messages }` only. Her context was exactly this group + the
  ladder, never the book on screen. **Moved 2026-11 (#7167 slice 1):** the client now posts
  `{ messages, page, keys }` (`live/companion.ts`), and the server checks every key against its own
  copy (`src/companion/companion-on-screen.ts`) — but only the landing page publishes keys
  (`live/page-keys.ts`), so on the book she still cannot see the account on screen.
- ◆ **The falsifier's third clause is already true on the tape**, so it is the amendment: every
  message and every filing gets a context stamp at write time `{route, account, symbol/OCC,
  rung}` — the filing has the slot (`area`, 60 chars, `feedback.ts:66-79`) and loses the rest
  (`assembleInput`, `feedback-api-routes.ts:101-117`). The thread does not "join every group"; it
  cites one (MISSING 31).
- ◆ **The member-key joint with the ladder is named** (rung 0 = say hello; community points feed
  the same score): Thread × Rung 4, Thread × Onboarding 3, Filing × ladder entities 7 — the union
  ≈11 distinct steps exceeds the inside 9. Not a merge; plan 2b already pairs them as two
  viewer-level sections of one page.
- ◆ **Two MISSING entities that make the two rows one thing:** the filing's comment thread (the
  lane's needs-info question is a GitHub comment; the member's reply is `POST /api/feedback/followup`;
  `RecentFiling` carries `status` only, `feedback.ts:15-22` — one conversation, three stores,
  MISSING 31) and the fix's release (`statusFromIssue` maps a closed issue to shipped unless it
  was closed as not planned or still carries `next-slice`, `src/domain/feedback-status.ts:51-58`,
  stamped with the running `APP_VERSION`, `feedback-api-routes.ts:69-76` — false during a deploy
  and after a rollback; the league's mirror uses the same map, MISSING 31).
- ◆ **The third home's cites, corrected:** `app/src/shell/prefs.ts` (under `shell/`, not
  `live/`); `dashboard-identity.ts:9`, not `dashboard-access.ts:92`; and the
  timezone is **per account** (`saveProfile({ id: account.id, … timezone })`, `settings.tsx:47-70`),
  not the viewer's (new phone s2; Tokyo s1 asks for a member one). Preferences enter as the
  group's third entity, MISSING 24.
- ◆ The owner's read of everyone's filings (Eric reads the loop s1–s3) cannot be served by this
  key and belongs to the league's mirror — which carries no filer (`WireFeedbackItem`,
  `wire.ts:59-66`), a MISSING on the league side (30).

### 5.7 The league — everyone's standing, everyone's fills

| | |
|---|---|
| **Key** | **account (`participantId`)** ◆ — `Board.key = Wire.whoId` (`standings-patch.ts:57`, `wire-json-view.ts:76`); member enters only through the league card's `meId`/`ownedIds` (`league-card.tsx:59-63`) and `CouncilWeek.mine`. Council entries are keyed by `opaqueMemberId` (`council-api-routes.ts:22`) and join no board or wire row by design (pseudonymous, `council-store.ts:5-9`). **Date/range is dropped from the key** ◆ — `by=month` is a trailing metric, the council week is ISO-UTC, the wire's `when` is preformatted: three vocabularies, none shared |
| **Entities** | Leaderboard row + compare (**with booked P/L folded in** ◆ — the wire's Booked P&L row and the ladder's `realized` metric read the same `participant.realizedPl`, `wire-data.ts:107-114`, `standings-metric.ts:54`) · Wire trade (everyone's fills) · Council line (the `entries` half; `mine` is a joint into the book ◆) · **Landmark** (from the loop ◆) |
| **Home** | the league page — today two routes, `/leaderboard` (`FieldLadder :251`, `CompareSection :114`) and `/activity` (`TradeRow :379`, `CouncilSection :239`, the feedback pulse `:173`); with Ops status out, booked P/L folded and `Council.mine` on the book it is three sections, **Standing · Fills · Council**, which fits one page at 390 ◆ — whether that is one route or two is the lift's call (2d/3b), flagged: the Activity tab folds only when the three sections hold at 390. `/leaderboard` mounts the same `readLeague` reading (`meId` + `ownedIds`) so the member key exists on the home and the login landing has an "am I OK" line ◆. Its door into a member's book is the any-account page `/u/$id` (never `/accounts`); the rail's forced `← Leaderboard by=equity` (`git show 84ef017a4:app/src/shell/desk-rail.tsx`, lines 78-80 — retired in #3810; the topbar's Leaderboard tab, `__root.tsx:133-135`, forces the same) must keep the metric and the compare pair |
| **Falsifier** | a member-vs-member read is asked for on the live route (first-timer sizes up the owner, s4) and `BoardRow` gains an owning-member field → the key becomes member and Compare takes two members; Eric asks for a rank chip in the sticky header (#3725's rejected seat D) → the row moves to the book as a viewer-keyed field; by 2026-10-15 #1977's mirror board + tally is built into the Feedback section instead of the pulse → the feedback pulse leaves this page; Eric reads the merged page as "the hot mess" (#784) → the two routes stay |

**Moved 2026-10-25 (#5994): the weekly Council retired** — no tab, no Profile card, writes refused
(`docs/members/coverage.md`: `/activity ?section=council` → retire). The league is Standing · Fills;
the council lines in the key, entities, home and evidence below are the wargame's record, and
`council-lines.tsx` / `council-replies.tsx` are mounted by no route (the cohesion census lists both).

**Moved 2026-11-24 (#8253, #8161 shape 5 step 9): the Scoreboard opens on the party's table.** The
league's home is the Scoreboard, at `/leaderboard` this slice (heading "Scoreboard"; the route
becomes `/scoreboard` in slice 2 with a forward for every link). Its opening is no longer a Humans
vs Bots race: the match bar, the cohort cards and the versus line are deleted, server blocks
included. In their place one table: the members together against the house bot, compared on the
average 1M return per seated account (the count it averages said beside it) against the house
bot's own, seats A to Z with no rank, the viewer's own row marked with a glyph and "you". **The
party has one home: the `party` block on `/api/board`** (`src/observatory/standings-party.ts`);
Campaign's Party window and its waypoint and the home's Scoreboard tile are views of it and keep no
copy, so the browser sums no party figure. **A first filled paper order seats a member**
(`src/server/party-seats.ts`, our own journal's `hasFill`); the page stays open to everyone, open
seats are a count and never names, and the seat lights the home tile. Placed by the fog-of-war tree
(`docs/FOG-OF-WAR.md:19`: a scoreboard costs no capital, so the page is never fogged; the seat is
the earned rung) and reported, not asked. The Field, its chips and Compare stay below the table
until slice 2. Falsifier: by 2027-01-15, fewer than 2 members open the Scoreboard in the week after
their first fill (`member-visits` landings).

**The evidence.** 20 steps in 18 scenarios inside (Leaderboard × Wire 11/10; Council × Leaderboard
6/6; Council × Wire 5/5) and 99 steps of joints to the book (Leaderboard × Net worth 11/10;
Activity × Wire 11/10; Pulse × Wire 7/7; Council × Net worth 7/5; Landmark × Leaderboard 6/6) and
57 to R&D. The draft's house group (§5 draft: research events/calls/docs · store · leaderboard ·
wire · council · ops status · fleet controls · persona classes) is **subtracted, not dissolved** ◆:
research to §5.4, the store to §5.4 by #3623, fleet controls and the persona pick to their owners
(§5.2, §5.1), ops status to the shell — what remains is the league. *"`fetchWireForSymbol` has no
caller (`wire.ts:106`), so the 'who else traded this' row shows on zero screens"* (day 1, s3);
*"`FieldLadder` renders no rank numbers and takes no `meId`, so there is no 'you' chip… For a
red/green colorblind reader, the intensity ramp gives little help"* (passed by a friend, s2).

**Honours** #2321 (outside Profile; fill history inline, never a right sheet); #3727 (the league
card on every portfolio; "the card is static"); #3725 (direction only — a rank/mood dial into the
tower widens the fork, said out loud); #1307 (red on silence — and the ladder itself **fails
open**: `rowViews` drops every errored participant, `standings-patch.ts:48`, so a quiet-because-dead
account is absent, not red, and `readLeague`'s `me` goes undefined with the gap sentence — a
defect the lift must close ◆); #2224 (council lifted intact; the week key joins theses); #1704;
CLAUDE.md's shared-universe boundary (#885's playbook fog is the one exception).

**Amendments applied (the red pass).**
- ◆ **Ops status leaves for the shell.** It is keyless and lives on every route by Eric's own call
  (#1296: "This is the home — group-visible by construction, on every route", the pill's own
  header; a line in the status line, #5037 round 2, `fleet-health.tsx`); its six steps split 2 league · 2 book · 2 feedback, every one answered by the pill on
  the route the member is on.
- ◆ **`Council.mine` is the book's joint.** The viewer's own line is read or written in ~25 steps
  beside net worth 7D, their fills, the store card and the research call; everyone's `entries` in
  ~5, three of them dry because entries are pseudonymous. `mine` (member × week) renders on the
  Overview beside the standing (the nearest type to the MISSING wait record, 10); `entries` stays
  the league read; the week is the range's (§5.4).
- ◆ **The Wire is the league's feed with two declared joints**: of ~24 wire steps, ~9 are
  symbol-scoped (served, `wire-routes.ts:113-128`, never called), ~10 are one account's fills (the
  book's `GET /api/desk/:id/activity`, open to any id, which `/u/$id/ledger` mounts — dead end 5),
  ~5 the feed. `symbol` joins into the workbench; `whoId` into the any-account page's Ledger (2d).
- ◆ **Freshness disagrees on the merged page**: `/leaderboard` opens a live channel and prints
  "N live ops applied" (`leaderboard.tsx:13,306,317`); the Activity feed is a one-shot query
  refetched on window focus with no channel (`activity.tsx:404`). The seam is stated on the page
  or closed before the two share one (Eric, 2026-09-25: a pulse check against live sources).
- ◆ **#885 is breached twice inside the group and the tag is not the only leak**: the council tag
  (`activity.tsx:331-332`) and the wire's bot reasoning (`wire-reasoning.ts:28-30,67-69` —
  `playbookId`/`playbookMode`/`strategy`, and the `reason` text names the play) both publish
  playbook names to the whole league. The amendment covers `reasoning.reason` and the strategy chip
  too, or the call is amended out loud; the wire field is labelled "#885 attribution" — the same
  issue asked for it — so the ledger must record which half of #885 wins.
- ◆ **The league's two joints into the book are named**: the league card (account/`meId`, #3727,
  `accounts-overview-section.tsx:108-113`) and `Council.mine` (member/week). The Friday read
  (standing + my line + net worth 7D) needs the book, so its home is the Overview via the card and
  the "apart" cost is zero while the card stays.

### 5.8 The shell — three every-route entities, not a group

Not a group (no shared key): the entities the frame mounts on every route, each keyless or
member-only, homes unchanged, placed here so the "one home, one key" rule is not broken by
entities that have no page.

| Entity | Key | Home (unchanged) | Its joints |
|---|---|---|---|
| Market session clock | date (today · the session · next open) — the broker's hours from `GET /api/market/clock`, drawn on a local 30-second tick by `app/src/live/market-session.ts` (#8248: holidays and half days as the exchange set them; the half day, the viewer's local time and a table fallback said one tap down) | `session-status.tsx` (`__root.tsx`) — the status line: the clock strip made compact, "MARKET OPEN · 1h 28m left" over the session's track; the full clock and the next open one tap down, in place, while the line says only "Hide" (#3689: "static information that should always be visible" — kept, only smaller: #5037 round 2, question 9, Eric 2026-10-10: "secondary"; the widget rather than a badge of words, and said in one spot: #5075) | joint 12 (the book's cards, the working orders, the ticket); closure × clock 11/6 |
| Ops status (fleet health) | none (fleet-wide) | folded into the status line (`fleet-health.tsx:116`; #1296 → #5037 round 2): words on the line only when degraded or unreadable, the rows one tap past the panel's summary | Ops status × Heartbeat ("is it just Sauron, or the fleet?"); fails closed (#1307) |
| Moneypenny dock | member (× browser today) | `moneypenny-dock.tsx` (`__root.tsx`), under every page — the right rail until #7487 slice 2 | Me (§5.6) — the dock is its channel; its pane holds the conversation |
| Member menu | member | `member-menu.tsx` (`__root.tsx`): the top bar's gear and sign-out folded into one button wearing the member's initial (#5037 round 2, question 9); since #7673 it opens on *Your bots* (`menu-bots.tsx`): each owned bot's Suspend, and for the fleet owner the halt with its confirming step, two taps from any page | Settings · sign out · the own-bot switch (§5.2) · the fleet halt (Mission Control's one emergency switch, echoed) |
| Not found | none | the router's default Not Found under `/app/*`; a plain-text 404 elsewhere — an honest answer to a dead link, kept (#8005 slice 1) | none |
| Fleet controls (Mission Control) | none (fleet-wide, env-allowlist) | `mission-control.tsx` (`settings.tsx:437`) — Settings, never a page | the own-bot switch is a *different* entity (§5.2) |

**The persona key.** `DecisionCycle.authorPersona`, `ActivityReasoning.personaId`,
`ThesisData.personaId` (a fallback persona trading on Sauron's broker) ride three payloads and are
not one of §3's ten keys; the "via beta-scout" chip explains itself only in a `title`
(`decisions-section.tsx:117-122`). It joins the book to the loop by order (joint 5) and is MISSING
20 — an eleventh key the lift names, not a group.

### 5.9 The landing page — the day's news, your question, quests by their source (#6948, #7018)

Not one of the seven wargamed groups: a **home of homes**, the page sign-in opens, holding each
group's answer as a joint line and copying no group's section. Decided on #6948 (2026-11-07) and
placed by #7018's redesign rounds (2026-11-07/09); the build is #7077, and round 3's acceptance
tests are its slices 1b (#7144, AT1–AT5) and 1c (AT3 revised, AT5b, AT8, AT9).

| | |
|---|---|
| **Job** | An entry point whose first job is the member's goal (`.claude/rules/member-surfaces.md`): take the mission in their own words or a canned path, then show the whole market and what's coming as avenues to explore, and send them where they want to go. What belongs follows from that job: the mission box with its canned paths · the whole market · the event calendar, R&D's own, with its grid at desktop width (#7077 AT10, AT11). Anything that restates what the page already shows does not belong, a chat answer included (#7167). Eric, 2026-11-09: *"The first objective is to understand the goal; present options. This shoudl help outline features that do/don't belong to help us shape the page template"*. He first kept the overview above the mission box, then reversed it the same day on seeing it drawn (below) |
| **Home** | `/app/campaign` (`app/src/routes/campaign.tsx`) since #8189: `/app/` is the home screen now (§8.5), and Campaign is one app among its tiles; every old Campaign address (`/?w=`, `/?show=`, Moneypenny's `/#story-`/`#event-`/`#calendar` links) forwards here with its search and hash. A member with no account still lands on onboarding. The first tab, labelled **"Campaign"** since #7487 ("Chronicles", his name on #7018 fork d, until then; `__root.tsx`). The Leaderboard leaves the tab bar and keeps its route, reached from Profile's league card ("Full leaderboard ›") |
| **Keys** | date (today's edition) · campaign (#6949) · symbol (a story's cast) · member (your account → quests) · what the party asked in a campaign: each question, who asked it by display name and what its research found, for every member who can read the campaign (#6949 slice 6, `GET /api/campaigns/questions`) |
| **Holds, each with one owner** | the whole market: all 11 GICS sectors and the S&P 500, one SPDR fund each, with each one's move over Day · Week · Month · YTD and where its price sits in its 20-day range, as Lines or Tiles (round 3, AT1–AT3 and AT8; closes checked in beside the edition, `src/domain/edition-sectors.ts`) · the calendar: the edition's stories one line each, then each coming trading day's events under week headers that name closures, ◆ on one a story waits on (AT4–AT5b) · the edition: each story, opened from its line, leads with the reports that bear on it, then works back to what moved (a ▲ ▼ ∿ shape on each line), the rest on tap, one narrator line in a mission voice (#6948 slice 4, sources #6949 slices 4–5) · your own question first, its canned paths under it, an ask beside each story (#7034; discovery #6952) · quests by their source: a market quest under its story, your account's quests after the news (#7028) · who holds an open question (#7034 criterion 9) · on desktop, the tower in the right margin whose Eye lights what Moneypenny points to (`eye-light-layer.tsx`; #7167 criterion 10; right since #7487 slice 4a — superseded 2026-11-12, Eric: "Move it right"; it stood in a left rail from #7018 round 9 / #7216, 2026-11-09, while Moneypenny's rail opened on the right) |
| **Hands on** | the owner-fired ticket with exits → Trade · a story's ledger → R&D · who you are → the character sheet (#7019) · standings → the Leaderboard |
| **At 390, in order** | your question box and its canned paths · the whole market, every row above the fold · the calendar: the week's stories, then the coming days · a story opened: its reports, then what moved, the rest, its ask · quests by source (under their one-line story, #7028). #7208 (slice 1c) shipped Lines first, Bars dropped, the range mark and week headers, with the question box under the overview, before the reversal; slice 1d put the box back on top, its canned paths on one row, and made the calendar R&D's own (`shell/landing-calendar.tsx` over `calendar-head.tsx` and `calendar-grid.tsx`, nothing fogged), with R&D's month grid beside the rows at desktop width. Above 860, each Lines row's range mark widens into its last 20 closes inside their band, a dot at the last close and the two dates over the column (AT12, round 8 Q4 B); at 390 the small mark stays |
| **Windows (#7487, Campaign Mission Control)** | the page holds ONE window on its stage at a time, its address `?w=` (`app/src/live/mission.ts`; Overview, the default, is never written), a trail of the windows reached this session above it and the waypoints beside it from the tablet width (`shell/mission-window.tsx`): **Overview** — where things stand and your next step (`OverviewWindow`, `shell/mission-windows.tsx`) · **Market** — the whole market above (`sector-overview.tsx`) · **Calendar** — the edition's stories with their asks and quests, then the coming days (a `?show=` pivot or an `#event-`/`#story-` link opens it) · **Quests** — the account's quests (`AccountQuests`) · **Party** — the members together against The Tower, by name with no rank (`PartyWindow`, read from `/api/board?by=realized`). Each window is a screen of its own in `docs/members/coverage.md` (#8005 slice 1) |
| **Party is the league's standing, read again** | the Party window reads the same `/api/board` rows the Leaderboard ranks (§5.7) and lists them without a rank — a second home for the standing, declared here rather than hidden: the league keeps the ranking, the Party window is a joint into it (account · member), never a second leaderboard. Falsifier: a member reads the Party window as "the leaderboard" in a blind round (#8005 slice 4) → it becomes one line and a link into `/leaderboard` |
| **Not yet placed** | **member and party campaigns** (`/api/campaigns/mine`, `/save`, `/share`, `/party`; §2e) — served, no screen or chat tool crafts or lists one; **taken quests** (`/api/quests/taken`; §2a) — served, no reader. Each waits for its owning plan (#6949, #7029) to draw its door; the census lists them as homeless until then (#8005 slice 1) |
| **Not here** | a "what's new" part (#7018 r1: "vague, ambiguous direction. no thanks"); a humans-vs-bots grouping or cross-account metrics (#5157: "humans/bots is a property/filter.. not a grouping"); anything about how the app gets built (#7018 comment 1) |
| **Falsifier** | by 2026-12-15, members open the Leaderboard before the landing page's first story on most sign-ins → home is the standings after all; or two child plans build the same piece of this page → the owner map is wrong |

Eric, round 0 (2026-11-07): *"I don't care for the leaderboard as the landing page."* Round 1
(2026-11-08): *"I like having actionable items at the top.. like the search engine experience as
the entry point to direct you to where you want."* Round 3, on the shipped page (2026-11-08):
*"Shouldn't we start with a wholestick overview - there are 11 official GICS stock market sectors…
If we're able to compact this to one liners, we'd be able to leverage/integrate a vertical calendar
format."* Its acceptance tests AT1–AT9 are on #7077; AT6 (a sector opens its stories and
lessons) waits on #6952.

**Why the question box leads: decided twice on 2026-11-09, and the frame won.** Round 3's AT9 moved
it under the market, and in chat he kept that order: his round-1 *"actionable items at the top"*
*"was geared towards singular-ish path oriented workflows"*. Round 5 drew it that way, and on the
frame he reversed it: *"after seeing the visual, i feel that the search menu, canned input for paths
to explore should be listed first. The market conditions is another possible avenue to provide
information that could provoke curiousity and engagement from users."* So this page's first job is
the member's goal, and the market is one avenue to it. Lesson for the loop: settle an order on a
drawn frame, not in words (`.claude/rules/member-surfaces.md`).

**Superseded 2026-11-11 (#7487 slice 2):** a member now types to Moneypenny in the dock under
every page, so the landing page's question box lost its text input and keeps only its canned
paths (`app/src/shell/landing-ask.tsx`); those paths still lead. The call above stays as the
record of how the order was settled.

## 6. The joints — where two groups meet, and what renders on whose page

The wargame's twelve group-level joints. A joint is a shared key rendered on a host page as a
field, a row or a link — never a second copy of the other group's section (co-locate, never
merge: #3623, #3729). **Client-side today** is read against §4: "yes" means both payloads already
exist on the host page and the join is a lookup; "keyed wrong" means the lookup exists but the
scenarios found it joined on the wrong field; "no" means a field the server knows is in no payload.

| # | Between | Key | What is joined (strongest pairs; steps/scenarios) | Client-side today? |
|---|---|---|---|---|
| 1 | The book × R&D — **the burning day**: held positions against the calendar's events, calls and closures | symbol → date/range (event is the id the join lacks) | 62 of 86 scenarios, weight 338, the largest in the matrix: Position × Research event 29/27, Position × Research call 23/18, Day range × Position 20/19, Option position × Event 20/18, Needs-a-decision × Event 13/12, Closure × Option position 11/8. Which held names print or expire in the range, the house call on each, the *sessions* between, and the closures inside a card's "Expires in 7 days". *"The week's decision order is set by which held name prints first, and that is only visible when the week's days and the book sit on the same screen"* (earnings-week Monday, s1) — eric.md j1 s3, a `known_gap`. This is the co-location the wargame **earns** for 2c / 2·1 / 2·2 — never a merge | **Yes, keyed wrong** — the per-position version ships (`DeskPosition.nextEvent`, `position-event.ts:26`, `desk.ts:62`) and by-day is three fetches already made (§4 joint 1); but `nextEvent` carries a label + date and no event id, keeps ONE event per position with the stock tier winning (a Fed decision on a print day is dropped, `position-event.ts:40-44,90-100`), `symbols[]` is matched literally (macro events with `[]` vanish from a `sym:` scope, `board-section.tsx:43-56`; GOOGL never finds a GOOG print). Closures **are** client-side (◆ the topbar clock imports `MARKET_CLOSURES`, `market-session.ts:1`) — what is missing is the reason and the hatched cell; the panel's slim range-scoped endpoint is for **events** (`/api/research` is one ≈2.5 MB payload, `content-api-routes.ts:61-77`). The date key has four week vocabularies and two D-20 counts (MISSING 5) |
| 2 | The book × the name on the workbench — the stake into the lever calls, the card into the ticket | symbol · position (the OCC or the lot); account travels as `?desk=` | 50 scenarios, weight 208: Guidance × Position 25/22, Needs-a-decision × Guidance 16/12, Option position × Guidance 15/13, Position × Ticket 10/9, Order event × Ticket 9/9. *"Rebalance guidance and position guidance are two answers to the same question. Seeing only one of them hides the disagreement, and the disagreement is the signal"* (month-end trim, s4); the pager's lock-in card (≥50%) and the guidance's ManageCall rule 5 make the same call from two engines | **Yes, keyed wrong** — the engine runs in the browser on the book's stake (`guidance.ts:13-16`, `heldStake :117-140`) and the card links `/trade?desk=&symbol=`; but the saved stake and the since-you-last-looked snapshot are per symbol per browser (`skynet-guidance-stake:<symbol>`, `guidance.ts:52-53`), not account × symbol × member, so the bot's page reads the human's stake; `heldStake` is stock-only (MISSING 7); the card's href carries no `?manage=<OCC>` (`decisions-view.ts:188-194` presets an OPEN ticket); `?desk=` not owned falls back to `accounts[0]` (dead end 4); "← Back to account" lands on `/u/$id` (dead end 6); the pager's thresholds (`decisions-view.ts:75-94`) and `ManageCall` (`position-guidance-manage.ts:14-27`) never see each other |
| 3 | The name on the workbench × R&D — the house call beside the lever call; the print and the closures beside the expiry | symbol · event (date via the expiration and the window) | 44 scenarios, weight 181: Guidance × Research call 23/20, Guidance × Event 19/16, Quote × Call 17/16, Chain × Event 11/11, Clock × Ticket 10/10. The ledger's week/month rows and their falsifier against the lever call's confidence; the print date and its estimate/confirmed status against each expiration chip; sessions and early closes against the chain's dates. #3729: "on demand research within the trading section too" | **Partly** (§4: the board scopes by `sym:`; chain expirations × DTE marks are both on `/trade`) — but guidance's ledger stance reads only `events/<sym>-<date>-print` files (`guidance-route.ts:78-87`), so macro ledgers and the week/month rows never reach the Guidance tab (EEM reads "no dated research ledger" two days after the FOMC ledger was updated, `guidance-pulse.ts:206`); catalysts are strings with no event id; freshness is judged by two rules on two routes (`assessmentAge` vs `researchPulse`); `provesWrong` is parsed server-side (`week-study.ts:165`) and dropped by `/api/research`; `expirations[]` are bare dates (`options.ts:72`) with no session count or early-close flag; one symbol has three URL carriers (§3) |
| 4 | R&D × the bot's loop — the store card beside the subscription and the heartbeat; the playbook window on the calendar | playbook · date/range (event: the print the window counts toward) | 25 scenarios, weight 120: Store card × Subscription 22/19, Heartbeat × Store card 14/10, Subscription × Event 11/10, Heartbeat × Event 11/9. A verdict ("no-window", "long") beside the rule that produced it and the window's absolute dates; capital reserved beside the confirmation it waits on. *"If a basket's D-20 window opens next week, the right call is wait rather than reallocate. Only the date join can make that distinction. Impossible today"* (rebalancing across books, s3) | **Yes for verdicts × cards** (two fetches, one lookup; ids only today, `heartbeat.tsx:30`). **No for windows × the range** (§4): `cards[].window` is "D-20 to D-6" (`playbook-store.ts:48-50`) with no `windowStart`/`windowEnd`; G1 enters only on a confirmed print (`registry.ts:72`) and the payload drops `EarningsPrint.status` (`research-json-view.ts:110-111`); the engine counts calendar days (`earnings-calendar.ts:127-130`) where the research counts sessions; the store view takes one `?id=` account; `PlaybookVerdictState` has no "awaiting confirmation". The most-requested MISSING field (1) |
| 5 | The book × the bot's loop — a bot's fill beside the pass that placed it, and who placed it | order (`activityAnchor` ↔ `orderId`) · account (bot) · the persona key §3 lacks | 28 scenarios, weight 112: Activity × Decision cycle 13/12, Activity × Thesis 8/8, Activity × Heartbeat 8/7, Owned account × Subscription 8/6. The fill's price and P/L to the intent, the guardDelta and the forecast; six sells in one minute to the flatten that caused them; a manual fill on a bot's book to its author (*"Blaming Sauron's thesis and its tower for a fallback persona's fill misreads the whole week"*, s5) | **Yes** (§4) — the `#act-<orderId>` anchor resolves on both ledgers, the Profile page's and `/u/$id/ledger` (dead end 5); but the persona key is not one of §3's keys (MISSING 20); the merged All-accounts activity table has no Account column; a hand-placed lot carries no playbook and G1's exit sells every share held (`playbook.ts:344,358-366`); a flatten/halt leaves no row (`safety.ts:182` has no production subscriber) |
| 6 | The book × the ladder — the fill that earned the rung, celebrated beside its explanation | order (`milestones[].earned.orderId` ↔ `activity[].orderId`); the rung stays viewer-keyed (#888) | 36 scenarios, weight 90: Activity × Journey 15/15, Activity × Rung 14/14, Order event × Rung 7/7. A fill and the rung it proved (101, 102, 202), the door that rung opened, the disciplined exit's celebration where it happened. *"The fill and the earn are one moment. The reward belongs on the fill that earned it"* (day 1, s5). This is the surface #469 asks for: 15 scenarios name the fill row and the ticket headline, not a takeover | **Yes** (§4: both payloads exist, "nothing renders it today"). Traps: celebrations mount only on `/learn` and `/feedback`; `['plays']`/`['learn']` are not in `deskQueryKeys` (`desk-events.ts:27-33`) so the strip stays stale after the fill; the rail invalidates `['plays']` on `filedSeq` alone so a plain hello never lifts the gate on Trade; `/api/learn` reads the FIRST owned account (MISSING 33) so a bot's fill earns nothing visible; outcome milestones are written only by the backfill script into a store no route reads (MISSING 29); the ceremony transitions' cue ops are dropped (`board.ts:192`, MISSING 28) |
| 7 | The ladder × the name on the workbench — the rung that locks the ticket, the chain and the lever | rung (member) · symbol (the draft's play and expiration) | 26 scenarios, weight 57: Rung × Ticket 20/16, Guidance × Rung 12/12, Chain × Rung 11/10. The lock's reason as a visible sentence beside the control it disables (the 0DTE chip, the spread, the roll), the path to the rung the lever call needs, one predicate for one rung | **Yes** (`GET /api/trade/plays`; `MilestoneStrip`/`RungChip`/`TicketNav`/`LockedPanel` on `trade.tsx:215,226,717`) — with three defects: the strip reads the session's FIRST owned account's ladder (`plays-api-routes.ts:125`) while option review/submit check the traded account's (`option-api-routes.ts:364-376`), so on a bot's ticket the strip and the refusal can disagree; rung 501 has two predicates (`chain-section.tsx:131` and `option-api-routes.ts:245` read `locked`, `fog.ts:24` reads `earned`); the chain's "— locked (0DTE)" reason lives only in `title` (`option-fields.tsx:96-97,122-137`, dead end 8) and the chain defaults every locked member onto `expirations[0]` on opex Friday |
| 8 | The ladder × R&D — the day-lens fog on the Research call's Today row (and the delegation fog on the store) | rung (501 for the day lens; 102 for subscribe) · date/range (the lens it lands on) | 24 scenarios, weight 62: Rung × Research call 13/11, Day range × Rung 11/7, Rung × Event 10/9, Store card × Rung 7/7. Which horizon row a member may read, counted honestly, and the door's path. Four scenarios show the fog rides the wrong entity: *"The fog would hide a date filter that no rung teaches: information, not a capability"* (print day fogged, s1) | **Yes, wrong in shape** — `fog.ts` reads `['plays']` and fails open (`:21`); `board-section.tsx:320` coerces `lens:day` → `week` for a fogged member; the fog is applied to the shared date key, so lifting `?on=&span=` into the cockpit and Trade (2·1, 3b) would fog exits, expirations and decisions due unless it moves to one entity — the Research call's Today row (`research.ts:207-219`); the held row is served open on the `all` lens, the ledger page and Trade's guidance (`ledger-stance.ts:85`); `HorizonRow` carries no date for the day it describes; the fog copy names 501 and no path and its no-rung branch is stale since #1870; no fog gauge exists (`PlaysIndex` is viewer-only) |
| 9 | The league × the book — my standing beside my own book; everyone's fills beside mine | account (row key ↔ my owned ids) · date/range (the metric window) · order (the fill on the wire is my fill) | 33 scenarios, weight 99: Leaderboard × Net worth 11/10, Activity × Wire 11/10, Pulse × Wire 7/7, Council × Net worth 7/5, Equity curve × Leaderboard 6/6, Landmark × Leaderboard 6/6. A rank change to the curve that caused it and the fill that booked it; "who else traded this" filtered to held symbols; "mine" on the wire; a member's several rows as one member. Rendered by the league card (#3727) and `Council.mine` on the Overview | **Yes** for row × desk (the hovercard, desktop-only) and wire × my accounts (`is:bot`/`is:human`, no "mine", `wire.ts:115`). The per-symbol wire is served and never called (`wire.ts:106`); Compare carries market value only (`board.ts:65-71`); another member's equity curve 404s while their Pulse is open; the board has no week metric, no prior rank and no owning member (`board.ts:32`); the league card's metric is component state; the rail's only exit forces `by=equity` and drops `?a=&b=`; `WirePnl` is one realized total per who with no symbol; `/api/accounts/networth` is owned-only so a non-owned account has no all-time high; the ladder fails open on an errored participant (MISSING 36) |
| 10 | **Retired with the Council (#5994).** The league × R&D — this week's council lines against the calls and the store; the wire against a call's week | date/range (the week — four vocabularies) · playbook (the council tag, the store id) · event | 24 scenarios, weight 57: Council × Research call 8/5, Council × Store card 8/8, Council × Day range 5/4, Wire × Call 5/5. A committed line against the newest call on the same playbook and symbol; a kept refusal scored on Friday. *"The council entry carries only a `playbookId` plus its symbol, so nothing marks the line as contradicted"* (the call refutes this week's council line, s1) | **Yes for lines × playbooks** (`plays[]` ships with the selector). Not for the rest: `CouncilEntry` is `{text, at, playbookId?}` with no symbol, account, horizon or outcome (`council.ts:8-15`); `GET /api/council` answers only the current week, keyed as an ISO week in UTC (`council-store.ts:75-85`) so a Sunday-afternoon line lands in the ending week; the tag selector offers every house playbook with no rung check (`council-form.ts:60`); wire rows carry preformatted `when` (`wire-json-view.ts:70,79`) — a raw `at` + `since`/`until` is the panel's next-slice (MISSING 25); no payload grades a call (MISSING 18) |
| 11 | Me × every group — the thread and the filing carry no page keys | member (only) — the join every scenario wanted was member + the keys on screen (account · symbol · position · range · rung) | Thread contacts: 14 scenarios to the book, 7 to the name, 6 to the ladder, 7 to R&D (Moneypenny × Guidance 4/4, × Decision card 3/3, × Clock 3/3, × Onboarding 3/3; Filing × Ticket 3/2). A question about the contract on screen; a filing that reproduces the state it describes; her answer citing the book's number | **No** — the chat request carries `{ messages }` only (`companion.ts:72`); her tools bind to `resolveCurrentId`, the session's default account (`companion-routes.ts:155`), not the account on screen; her market context is "weekdays", not the calendar (`companion-context.ts:86`); the thread lives in one browser (`moneypenny-storage.ts:14`) and the parked draft in memory; `FeedbackInput` carries `area` only and `FeedbackLogEntry` does not persist it (`feedback-log.ts:25-34`); Follow up is owner-only per filing so a post-merge reaction becomes a new issue. The amendment is the context stamp (MISSING 31) |
| 12 | The shell's clock and R&D's closures × the book and the workbench — today, the session, the next open, against the cards, the working orders and the ticket | date (today · the session · last close → next open) · position (expiration, sessions left) | 35 scenarios carry the clock: Clock × Needs-a-decision 13/11, × Option position 11/7, × Position 11/10, × Ticket 10/10, × Net worth 10/9; Closure × Clock 11/6, × Order 6/4. "Expires in 4 days" as 2 full sessions plus a 3-hour one; a queued order's first eligible session; "today" meaning one date across the clock, the 7D window and a card's clock for a member 13 hours ahead. *"He plans a 15:45 Friday exit that does not exist"* (Thanksgiving week, s1) | **The clock is client-side** (`market-session.ts`, reading `src/domain/market-calendar.ts`) and knows today's closure and an early close only for today (`:56`), `nextOpen` as a string (`:26`); `sessionsIn` exists client-side only for R&D's head (`horizon-range.ts:148-151`); decision clocks are prose that knows no closures (`decisions-view.ts:116-130`) and `Decision` has no `dueOn`; the ticket warns only when the market is closed right now and names no day (`order-ticket.ts:264-265`); the Order row carries `submittedAt` only; the stored member timezone is read by nothing (MISSING 24) — the SPA's clock and calendar are ET-only (`market-session.ts:32`, `horizon-range.ts:37`); the `NewHighCeremony` overlay covers the topbar clock (#3689 flagged). The range a closure needs — last close → next open — does not exist (MISSING 5) |


**Joint 11's boundary: the chat × the page (#7167, 2026-11-09).** The page owns the numbers. A
figure the app shows (a position's P/L, an event's date, a sector's move) is shown by its page,
which specs check, and never retyped in chat. The chat owns intent and pointers: what the member is
after, one line of reading, and links by key (§3) that scroll to the row and outline it. A number
she does state comes verbatim from a tool field and is never computed. The first instance is
`get_my_positions` handing her the server's `unrealizedPl` (#7178). Without it, she got 4 of 5 P/L
figures wrong that the Profile's table priced right. Eric: *"Reducing the footprint of Moneypenny's
response likely cuts content that avoids/prevents this bug… we just need clearer boundaries to
manage the API handoffs"*. The hand-off runs on the shared keys, so each surface connects once
(the pattern *One set of keys, not a wire per pair*, docs/PATTERNS.md).
The landing page is the first page to publish its keys (#7167 slice 1). A question asked there
carries the edition's date, its story ids and its event keys (`app/src/live/page-keys.ts`). The
server checks each key against its own edition and hands her each row's link
(`src/companion/companion-on-screen.ts`), and her `/#story-<id>` and `/#event-<key>` links land on
those rows (`src/domain/edition-keys.ts`). The same slice found that the Page line had never matched
a real request: the browser sends `/app/trade`, and the server knew only `/trade`.
**What the chat may change in the view (#7167 slice 3, settled from #7018 round 4 B).** Only which
of the page's own rows show, and only on the member's tap. When her answer links two or more rows,
a line under it offers the pivot, `/?show=<anchor>,…#calendar`, built from the same keys. The
landing calendar then draws only those rows under a bar with ✕, so ✕ or Back undoes it and the
history is the map. The chat never changes a figure, a date or the page unasked. A pivot's rows are
what the page publishes while it holds, so her next answer points only at what is drawn.

## 7. Missing entities — what the scenarios reached for and no type or endpoint holds

Numbered so the groups above can cite them. Each names the nearest type and endpoint the scenario
found, so a slice starts from the field, not from the page. The first ten are ordered by how many
scenarios asked; 33–36 were added by the red passes; 37 by plan #5496.

1. **Absolute playbook window dates** — resolved `windowStart`/`windowEnd` per basket symbol,
   counted in sessions, plus the print's estimate/confirmed status the window waits on; today
   `PlaybookStoreEntry.window` is the relative string "D-20 to D-6" (`src/discovery/playbook-store.ts:48-50`;
   `playbook-probe.ts:94-107`) on `GET /api/playbook-store?id=` (`subscriptions-api-routes.ts:206`);
   G1 enters only on a confirmed date (`src/playbooks/registry.ts:72`) and the engine counts
   calendar days (`earnings-calendar.ts:127-130`) where the research counts sessions. 8 steps of 8
   scenarios — the most-requested field.
2. **An event id on a position's next event** (and on guidance's catalysts and a thesis call) —
   `NextEvent {label, at, beforeExpiry, scope}` (`src/observatory/position-event.ts:26-35`) →
   `DeskPosition.nextEvent` (`app/src/live/desk.ts:62`) on `GET /api/desk/:id`; `GuidanceInputs`
   catalysts are strings (`position-guidance-types.ts`); `ThesisCall` window/invalidator are free
   strings. Also one event per position only (the Fed on a print day is dropped) and a share-class
   alias GOOG↔GOOGL on the symbol key.
3. **Print-date status and source on the research event** — `EarningsPrint.status`
   `'confirmed'|'estimate'` + `source` (`src/domain/earnings-calendar.ts:29-41`) and
   `MarketEvent.status` are dropped by `researchShelfJson` (`src/observatory/research-json-view.ts:110-111`);
   `ResearchEvent` (`app/src/live/research.ts:52`) has no status; only the chain's earnings badge
   says "expected". With it: the event's date history and its time of day (`MarketEvent.date` is
   date-only, `market-events-types.ts:28` — before-open vs after-close is a 13-hour ambiguity).
4. **The book's events by day** (held positions × research events joined by date) — no type or
   endpoint; §4 joint 1 is client-side over three payloads; macro events with `symbols []` are
   dropped by a `sym:` scope (`board-section.tsx:43-56`). A slim range-scoped calendar endpoint
   (events; closures are already client-side) is the panel's precondition for any head outside the
   Board (`/api/research` is one ≈2.5 MB payload, `content-api-routes.ts:61-77`). **Shipped as
   field-scoped, not range-scoped** (#3977 slice 5): `GET /api/research/calendar` carries every
   event, the closures, and only the calls a calendar prints — 220 KB (42 KB gzipped) against the
   shelf's 2.6 MB (698 KB) on 2026-09-30 — and R&D's grid, Profile's Events and Trade's line read it.
   Whole history on purpose: the arrows and the all lens step client-side, so a range param would
   refetch per step for a payload already small.
5. **A closure-gap range (last close → next open) and sessions-to-expiry** — `DayRange` is
   calendar-anchored (`rangeFor`, `horizon-range.ts:72`); `sessionsIn` is client-side for R&D's
   head only (`:148-151`); `MarketSessionView.nextOpen` is a string (`market-session.ts:26`) and
   knows only today's early close (`:56`); `ChainData.expirations[]` are bare dates
   (`options.ts:72`); decision clocks count calendar days (`decisions-view.ts:116-120`;
   `position-plain.ts:43-49`).
6. **A book-level guidance sheet** — `GuidanceAnswer` is per symbol (`GET /api/trade/guidance?symbol=`,
   `option-api-routes.ts:346`, ~30 broker calls each); nothing aggregates the lever calls across
   held symbols (eric.md's first seed). With it: a macro-tier ledger read in guidance
   (`ledgerFor` builds only `events/<sym>-<date>-print`, `guidance-route.ts:78-87`) and the as-of
   session date on guidance's closed-market line (`guidance-view.tsx:140`).
7. **Manage calls for a held short put and a held long option** — `OpenCall` is calls-only
   (`position-guidance-types.ts:70`), `ManageCall` covers covered calls only
   (`position-guidance-manage.ts:14-27`), `heldStake` is "Stock only" and needs `shares > 0`
   (`guidance.ts:111-123`), so a member holding only a contract gets entry levers for the name.
   Also the print's implied move as a served field (`expectedMove`, `src/options/outlook.ts:109`).
8. **A target allocation (and an over-target decision kind)** — no type or endpoint;
   `DeskAllocation` carries `sharesPct/optionsPct/cashPct` only (`desk.ts:138`); `OwnedAccount` has
   no target; `Decision.kind` is `at-risk | lock-in | idea` (`desk.ts:79`); `TicketPreview` has no
   share-of-book after the fill (`ticket.ts:40-41`). 4 steps of 4 scenarios (eric.md j3 s2).
9. **Cross-account views for a member with several books** — an allocation across "All
   accounts" (`MoneyStrip` renders only when `!allAccounts`, `accounts-overview-section.tsx:77-83`),
   a position by symbol across owned accounts (`accounts-positions-section.tsx:64-80`), a decision
   queue for All accounts (`NetWorthRoster` carries counts only, `:92-97`), an Account column on
   the merged activity table (`ledger-table.tsx:34-50`), and a cash transfer between owned
   accounts (no endpoint in `src/server`).
10. **A wait record** — scope (book · symbol · position), the date or price condition that
    reopens it, and the call it rests on; today `WaitingOn` is recomputed on every read
    (`position-guidance-types.ts:257`; `position-guidance.ts:135-160`), `Decision.clocks` are
    prose with no `dueOn`, "Not now" is a localStorage id list with no date or reason
    (`git show 84ef017a4:app/src/shell/decision-pager.tsx`, lines 29-45, retired in #5081), `CouncilEntry` is `{text, at, playbookId?}` (`council.ts:8-15`),
    and a then-vs-now record lives only in a per-browser `GuidanceSnapshot`. 9 steps across 7
    scenarios (eric.md j4 s2).
11. **A bot stand-down with an end date (and a scheduled suspend)** — `FleetBot.suspended` and
    `PlaybookSubscription.enabled` are booleans (`controls.ts:9-13`; `src/domain/types.ts:162-170`);
    `botControlRequest` takes `suspend|resume` only; suspend feeds the same `blockedReason` as the
    kill switch (`src/autonomous/bot-controls.ts:8-10`) so a planned pause reads as `halted`
    (`bot-heartbeat-view.ts:40`) against `HeartbeatState = beating | stale | market-closed | no-record`
    (`heartbeat.ts:7`); observe mode (`bot-controls.ts:33`) is unreachable from the app; shadow
    intents while stood down are not recorded.
12. **A durable acknowledgement on a Needs-a-decision card** ("the bot owns this", with a reason)
    — the snooze is a localStorage id list per account (`git show 84ef017a4:app/src/shell/decision-pager.tsx`, lines 29-45, retired in #5081) that never
    expires, ignores escalation (a card keyed `${kind}-${symbol}` stays hidden after a 9% drop) and
    the roster's count ignores it. Closed by §5.1's one queue: the alert's server dismissal by
    `fingerprint` (`desk-alerts-route.ts`) replaces the list.
13. **The risk-ladder tier for an account, live and at decision time** — `RiskReading {tier, nextRung}`
    (`src/risk/risk-ladder.ts:79-86`) is computed only inside the bot `SafetyController`
    (`safety.ts:146`), served by no endpoint; `onRiskAlert` fires only from `safety.ts:182` with no
    production subscriber; only proxies exist (`thesis-json-view.ts:128`, `vitals.ts:55`). With it:
    a flatten/halt event row beside the burst of closing fills and a per-feed freshness stamp on
    the Overview (`generatedAt`/`asOf` exist per payload, never shown together).
14. **The order type and stop trigger on an Activity event** — `DeskOrderRow.orderType` +
    `stopPrice` exist (`desk-orders-view.ts:41,127`) but `DeskActivityEvent` (`desk.ts:256`) and
    order-watch's words (`src/alerts/order-watch.ts:23-32`) carry neither, so a stop that fired
    reads as a manual sell; and a queued order's first eligible session (`orders.ts:19` carries
    `submittedAt` only).
15. **Option lifecycle events in the live ledger** (OPEXP · OPASN · OPEXC · OPTRD) and an
    after-the-close expiry state — `getOptionLifecycleActivities` (`alpaca-options-client.ts:457`)
    reaches the ledger only through `src/scripts/backfill-trade-activity.ts:70` by hand; the live
    boot reconcile never pages lifecycle (`serve-dashboard.ts:91` → `activity-backfill.ts:57-68`);
    OPTRD's share leg is deliberately unscored (`option-lifecycle.ts:36-43`) so an assignment's stock
    sale never books; exercised shares carry the strike as basis with the premium lost
    (`desk-json-view.ts:84-86`). 5 scenarios.
16. **A covered pairing and a held spread as one position, with its payoff** — `position-plain.ts:17-19`
    is single-leg by design; `OptionPositionRow` is one row per contract (`options.ts:177`); cards
    key `${kind}-${OCC}` so a bear call spread gets two contradictory cards and "worst case:
    unlimited"; only a draft carries legs (`draft-order.ts:33,62`); `DraftLeg` has no open/close
    intent; `greeks-aggregator.ts:60` already offsets the stock leg against a short call and
    `decisions-view.ts` does not. With it (◆): shares promised to open short calls on the stock
    ticket's preview (`order-ticket.ts:128-146` checks held quantity only while `guidance.ts:120-127`
    knows the coverage), a short-stock state, and a per-position premium tally (today a typed field
    in browser storage, `guidance-stake-form.tsx:31`).
17. **An ex-dividend event kind** — `EventKind` (`src/domain/market-events-types.ts:15-22`) has no
    dividend, so the date an in-the-money short call is most likely to be assigned early is in no
    entity; `position-watch.ts:35`'s assignment window is 7 days and the ManageCall's "no early
    exercise and no dividends" caveat lives in the assumptions block (`position-guidance.ts:167`).
18. **A graded call outcome** (call · falsifier · what happened · the member's action) and
    `provesWrong` on the served Research call — `HorizonRow` carries call · horizon · confidence ·
    tldr · lastAssessed only (`research.ts:15-45`); `week-study.ts:165` parses `provesWrong` and
    `/api/research` drops it; `HorizonRow` carries no date for the day it describes ("Today (D-47)"
    written 09-18 reads as today's call); nothing scores a call, a council call or a declined
    trade's counterfactual. 6 steps of 5 scenarios ("refusals are P&L" has nowhere to be seen).
19. **A forecast grade for a bot's pass** — `DecisionForecast` (`desk.ts:305`, "the structured,
    scoreable half") renders as prose only (`decisions-section.tsx:45-48`) and no endpoint scores it
    against `GET /api/trade/bars`; with it, realized P/L per account per symbol (`WirePnl` carries
    one total) and per-playbook P/L attribution (`ActivityReasoning.playbookId`, nothing rolls it up).
20. **The persona key** — `DecisionCycle.authorPersona`, `ActivityReasoning.personaId`,
    `ThesisData.personaId` (beta-scout trades on Sauron's broker) ride three payloads and are not
    one of §3's keys; the "via beta-scout" chip explains itself only in a `title`
    (`decisions-section.tsx:117-122`); wire rows and thesis markers drop the author.
21. **Per-subscription exposure against target, a lot's playbook commitment, and a
    subscription's run state** — no view says "verdict long, entry skipped: already holding" (G1
    buys only from zero shares, `playbook.ts:344`, and exits by selling every share held
    `:358-366`; the engine emits no intent); `PositionLot` has no playbook or origin field
    (`desk.ts:12-25`); a "following" link from a manual position to the playbook it copies (the
    Consideration chip, served and unrendered); an "awaiting confirmation" heartbeat verdict
    (`heartbeat.ts:9`); ◆ a liveness verdict for a subscription on a **human** account
    (`GET /api/desk/:id/heartbeat` reads a bot's passes only, `desk-json-routes.ts:84`; the store's
    "Subscribe as" lists the human account, `playbooks-section.tsx:28-52`, the server gates on
    ownership only, `subscriptions-api-routes.ts:178-181`, and no executor for it was found in
    `src/autonomous` or `src/playbooks` — "is it waiting, or dead?").
22. **A member last-seen / since-last-visit marker** — no `lastSeen` anywhere in `app/src` or
    `src`; the nearest are the 7D·1M windows, a bot's `sinceLastPassMs` and the per-browser
    guidance snapshot; the SSE bus keeps no replay buffer (`desk-events-route.ts:23`) so a fill
    while the phone sleeps never promotes the headline. 4 steps of 4 scenarios.
23. **Server-side member state that today lives in one browser** — the guidance stake and snapshot
    keyed member × account × symbol (`guidance.ts:52-53` are symbol-only localStorage, so two owned
    accounts holding EEM share one stake and two devices disagree), a ceremony-seen record
    (`new-high-ceremony.tsx:24-40`), the default account (`app/src/shell/default-account.ts`),
    theme and density (`app/src/shell/prefs.ts`), ◆ **the Moneypenny thread** (`moneypenny-storage.ts:6-14`
    — member × browser today; the only server record of a message is the gate's boolean ack,
    `companion-routes.ts:184-191`) and its parked draft (`moneypenny.ts:76`). No endpoint stores any.
24. **Member preferences as an applied key** ◆ — theme · density · default account · timezone,
    member-keyed: `SettingsIndex.profile.timezone` is saved **per account** (`settings.ts:15`,
    `settings.tsx:47-70`) and read by nothing since the legacy card was deleted (#4201); the SPA's clock and
    calendar are ET-only (`market-session.ts:32`; `horizon-range.ts:37,39`), decision clocks state
    no zone, and the settings hint "Sets how your account's day boundaries are drawn"
    (`settings.tsx:115`) is a false signal.
25. **A calendar-month range on the equity curve and a week metric on the board** —
    `EquityCurveRange` is 7D·1M·3M·1Y·YTD·ALL (`equity-curve.ts:8`, trailing) and the hero chart's
    range is component state (`hero-chart.tsx:101`); `parseBoardMetric` has no week (`board.ts:25`);
    a council week keyed to the coming trading week and past council weeks (`GET /api/council`
    answers the current week only); a raw `at` + `since`/`until` on `/api/wire` (`WireTrade.when`
    is preformatted, `wire-json-view.ts:70,79`).
26. **A member-keyed watchlist and watch/reminder with a push channel** — `ResearchSymbol` is the
    house's watchlist (`research.ts:46`) and `DeskPosition` needs a holding; no serviceWorker,
    Notification or PushManager anywhere in `app/` or `src/server`, no web manifest, no email path.
    4 scenarios.
27. **An order-scoped deep link plus a post-login return path** — wire rows link only to `/u/$id`
    (`wire-trade-row.tsx:103`); the auth
    gate redirects to `/login` without the path (`dashboard-auth-gate.ts:43`); the OAuth callback
    always lands on `/` (`oauth-callback.ts:79`) → `/leaderboard`; a rank change or rank history
    (`BoardRow` has no prior rank, `board.ts:32`; `/api/board` takes no `?at=`).
28. **The ceremony transitions rendered** (took_profit · deployed_capital · graduated) —
    `WorldTransition` (`world-transitions.ts:38`) is delivered by `CeremonyChannel` as `/events` cue
    ops that `board.ts:192` drops; the only built ceremony is `NewHighCeremony` for a single owned
    account; a history of highs by date; an all-time high for a non-owned account (`/api/accounts/networth`
    is owned-only; the desk payload carries no high, `desk.ts:150`); contribution by position over
    a range such as "since the last high".
29. **A read path for outcome milestones** — `LadderProgressLogStore` (`src/server/ladder-progress-log.ts`)
    is written by `ladder-activity-detector.ts:37-39` ("first-realized-profit", "first-otm-expiry")
    only through `backfill-trade-activity.ts:87` and read by nothing in `app/src`.
30. **The league's member layer** — the board row's owning member (`BoardRow` `board.ts:32`;
    `BoardViewRow` `standings-board-view.ts:54`), another member's earned rungs (`/api/learn` is
    "the session's OWN journey"), another member's earned milestone on a fill, a human fill's
    stated reason (`WireTrade.reasoning` is bot-only), a reaction or endorsement on another
    member's fill or filing (#1977 A+B unbuilt), ◆ the filer on the Activity pulse item
    (`WireFeedbackItem` `wire.ts:59-66` has no member though the log holds `opaqueMemberId`), and
    a fog gauge — members per rung (`PlaysIndex` is viewer-only; FOG-OF-WAR.md criterion 10).
31. **Filing context and lifecycle** — ◆ a context stamp at write time on every message and every
    filing `{route, account, symbol/OCC, rung, at}` (`FeedbackInput` carries `area` only,
    `feedback.ts:66-79`; `FeedbackLogEntry` `feedback-log.ts:25-34` does not persist it; the chat
    posts `{ messages }`, `companion.ts:72`); ◆ the filing's comment thread — the lane's needs-info
    question (a GitHub comment) and the member's follow-ups (`POST /api/feedback/followup`,
    owner-only), member-keyed and read by both the section and the rail (`RecentFiling` carries
    `status` only, `feedback.ts:15-22`); ◆ the fix's release
    (`statusFromIssue` maps a closed issue to shipped unless it was closed as not planned or still
    carries `next-slice`, `src/domain/feedback-status.ts:51-58`, stamped with
    the running `APP_VERSION`, `feedback-api-routes.ts:69-76`; Moneypenny closes on the push to main
    before the deploy, `feedback-build.md` → step 2 *Receipt*, and a rollback never reopens it).
32. **The guest list and claims as IA entities** — `GuestEntry` (`admin.ts:9`, `GET /api/admin/invite`)
    and `LinkedAccount`/`ClaimView` (`admin.ts:19`, `GET/POST /api/admin/claim`) render in Settings'
    Guest list and Unclaimed accounts (`settings.tsx:421,441`) with no §2 row; `/api/onboarding`
    answers only for the session's own member (`onboarding-api-routes.ts:73`) so the owner cannot
    see a guest's progress; credential health per account (`OwnedAccount` has no key-status field;
    `OnboardingAccount.stale` covers the first human account only); a persona class read against
    the store cards it could run before the account exists (`/api/playbook-store` needs an `?id=`).
33. ◆ **A member-keyed ladder read** — a plays/learn view keyed by opaque member id, or a union over
    the owned accounts' fills. Today `resolveOwnerId` returns the session's first owned account
    (`dashboard-access.ts:92`) and `/api/trade/plays` + `/api/learn` pass it to
    `progression.view(participantId, opaqueMemberId)`, which reads `readFills(participantId)`
    (`progression-service.ts:120,175-180`); only the engagement track is member-keyed. A member
    whose first owned account is a claimed bot climbs the bot's ladder; a covered call filled by
    hand on the bot earns 202 on the bot's ledger while the strip reads `ownedIds[0]`'s. The
    precondition for a Milestones section that is honestly viewer-level (#888).
34. ◆ **The training-wheels preference as a visible control** — `PlaysIndex.wheels` +
    `POST /api/trade/wheels` (`plays-api-routes.ts:100-137`) is a per-account record two fogs read
    (the day lens, `fog.ts:21-23`; the store's delegation gate, `playbook-store.ts:47-53`) and no
    control renders; every ladder refusal reads one sentence (`ladderLockedReason`,
    `progression.ts`) that offers no "turn the wheels off" (#469) — the self-serve wheels-off door
    is gone (#1870, #1671 decision 1) while wheels off still sees through the day lens
    (`fog.ts:25`).
35. ◆ **A rung on the lever call** — `LeverCall` (`position-guidance-types.ts:196-208`) carries lever
    · call · confidence · reasons · provesWrong · until · atOpen and no `unlocksAfter`/`locked`,
    while `PlayInfo` (`options.ts:15-31`) carries code/locked/opensAfter from `GET /api/trade/plays`;
    12 steps read the rung against a lever ("which lever his rungs allow — a cash-covered put is
    201") and a lever call for a locked rung renders with no path beside it.
36. ◆ **A red state on the standing row for an errored account** (#1307 "red on silence") —
    `rowViews` drops every errored participant (`standings-patch.ts:48`), so a quiet-because-dead
    account is absent from the ladder, not red, and `readLeague`'s `me` goes undefined so the gap
    sentence vanishes with the row (`league-data.ts:62-63`). A watcher cannot see Sauron "quiet";
    they see no Sauron.
37. **A market reading per session** (#5496) — `{date, score −100..+100, reading (bull · leaning
    bull · mixed · leaning bear · bear), votes {trend, drawdown, vixLevel, vixTerm, breadth}}`,
    market-wide and the same for every member, plus each reading's graded forward band (median,
    1-in-10 tail, 5%-dip odds) kept apart from it as the forecast. Today per-symbol
    `sentiment`/`momentum` live only inside the bots process (`src/observatory/morning-brief.ts:9,70`)
    and the call mix (`app/src/live/call-mix.ts`) is a posture count, not direction; the rules and
    history exist only as a research instrument (`scripts/research/market-reading.mjs`,
    `docs/research/market-reading-2026-10.md`). Readers: Profile → Events' range head (a strip of
    the 5-session mean), the playbook check (signal at −20, gate at −60, narrowing only; #5482,
    #5483 amendment 3), Moneypenny. Members only; showing it pre-auth is a separate call.

## 8. The IA decision — written down before any lift (#895)

**§8.4 supersedes the homes below where they differ** (Eric's pick of shape 5 for #8161,
2026-11-24: one app per concept, seven apps over one engine). §8.1–§8.3 stay as the record of the
model they built and the forks they held; a route keeps its §8.1–§8.3 home until the move §8.4
names for it lands.

```mermaid
---
title: Seven groups, their homes, and the joints between them
---
flowchart TD
    accTitle: The wargamed grouping and its homes
    accDescr: Each group points at the one page that is its home. The thick labelled edges are the joints, the keys two groups share, rendered on each other's page as a field, a row or a link, never as a second copy of a section.
    BOOK["the book: worth · positions · decisions · fills"] --> PROFILE["Profile page /accounts (owned)<br/>any-account page /u/id"]
    LOOP["the bot's loop: heartbeat · passes · thesis · subscriptions · the owner's switch"] --> PROFILE
    NAME["the name on the workbench: quote · chart · chain · lever calls · ticket"] --> TRADE["Trade /trade"]
    RD["R&D: calendar · events · calls · ledgers · closures · playbook catalog"] --> RESEARCH["R&D /research"]
    LADDER["the ladder: rungs · courses · checks · onboarding"] --> MILESTONES["Milestones, a viewer-level section of the Profile page"]
    ME["me: the Moneypenny thread · my filings"] --> RAIL["the dock under every page (#7487 slice 2)<br/>+ a viewer-level Feedback section"]
    LEAGUE["the league: standing · everyone's fills"] --> LEAGUEPAGE["Leaderboard + Activity"]
    BOOK ==>|"symbol → date"| RD
    BOOK ==>|"position"| NAME
    NAME ==>|"symbol · event"| RD
    RD ==>|"playbook · date"| LOOP
    BOOK ==>|"order"| LOOP
    BOOK ==>|"order"| LADDER
    LADDER ==>|"rung"| NAME
    LADDER ==>|"rung 501"| RD
    LEAGUE ==>|"account · member"| BOOK
```

_Caption — the decision, built by slices 2a–2d (#3807): seven groups, the page each one calls
home, and the nine joints (the league × R&D joint retired with the Council, #5994) (thick edges, labelled with the key they share) that render on each
other's pages as a row, a line or a link; drawn from §5 and §6, classic look because every home
here is shipped — the joints' open defects are §6's right-hand column, and the tower's form
(3a/3b) is not drawn here._

**The grouping, in one paragraph.** A signed-in member's information falls into seven groups,
each with one key and one home. **The book** (key: account — everything an account holds, is
worth, and must decide; owned → the Profile page `/accounts`, any account → `/u/$id`) and
**the bot's loop** (account × playbook — is it running, what it decided, what it is subscribed
to, the owner's switch; the bot-only sections of the same two pages) are the two halves of
Profile. **The name on the workbench** (symbol — the quote, chart, chain, lever calls and ticket
for one name; Trade) is where the book's stake, the calendar's print and the ladder's rung meet
one symbol. **R&D** (date/range — the calendar, events, calls, ledgers, closures and the playbook
catalog; `/research` stays the house home) is co-located onto the book and the bench by the
symbol → date joint, the largest in the matrix, and never merged. **The ladder** (member × rung
— intended; served per first-owned-account today) is a viewer-level Milestones section of the
Profile page whose rendered joints stay where they gate (Trade) and where they are earned (the
fill). **Me** (member — the Moneypenny thread and my filings) is the rail on every route (the dock under every
page since #7487 slice 2) plus a viewer-level Feedback section. **The league** (account across members — standing and everyone's
fills; the weekly council lines retired, #5994) stays outside Profile on Leaderboard + Activity, joined into
the book by the league card. Three every-route entities (the
clock, the fleet's status — one status line, #5037 round 2 — and the rail) are the shell, not a group; the persona key is an eleventh key
the lift names. The rail dimension leaves the frame on every non-Settings route because every
rail today carries either a group's sub-nav (which the group's home now holds as sections) or a
control on a stage that is full width once the column is gone; the tower's form (the panel's
band, §9 of the plan issue) is phase 3's question and is not decided here.

**The copy rule** (#3729, #3186): every name in §5–§8 is a ledger name. What a member reads is
the job — Overview · Positions · Activity · Playbooks · Thesis · Market calendar · Milestones ·
Feedback · Leaderboard · Trade · R&D. "Cockpit", "desk", "the burning day", "the band", "the
crest", "the workbench" never reach copy or an unglossed question to Eric.

### 8.1 The doctrine edits — `app/src/shell/frame.tsx`

`tests/ui/page-sections.spec.ts:49-62` string-matches the lines below, so every edit lands in
slice 2a with the spec updated in the same PR — never routed around. Each row quotes the line
it amends, states the amendment, and writes the observation that reverses it.

| The line today (`frame.tsx`) | The amendment | Falsifier (the dated observation) |
|---|---|---|
| *"the TOPBAR is the app-level navigation dimension; the left rail is a second, per-view dimension — each route hands in its own sub-navigation or controls."* (header, `:4-6`) | **Two dimensions, topbar · stage.** The rail's two jobs are re-homed, never deleted: a group's sub-nav becomes its home page's section switch (the Profile page's Overview · Activity · Heartbeat · Thesis · Milestones · Feedback; the any-account page's Overview · Activity · Pulse · Heartbeat · Thesis); a view's controls sit at the top of its own stage (Activity's kinds, R&D's calendar head, Trade's folded switch). | Eric reading a control at the top of its stage as "plucked from the tiles it controls" (his own 2026-08-28 parked note, #738) → that control returns beside its tile, still on the stage; a Profile link that survives only in the rail (`/feedback`, `/learn` post-onboarding) found dead by the crawl after 2a → the plain link row stays until 2b lands |
| *"the layout is three ordered dimensions — the TOPBAR is the first (app-level navigation), the LEFT RAIL the second (a view's sub-nav OR its controls — a control here drives the content beside it), and the VIEW CONTENT the third. Higher dimensions steer lower ones, never the reverse"* (`:8-12`) | **Two ordered dimensions.** The topbar is first; the page's own head is second — its identity (the standing on the Profile page), its section switch, and, only where a date key drives content, the calendar head; the content is third. Higher still steers lower: content never reconfigures the head, and the head never adds app-level destinations. | Eric reads the head (or the panel's band) as "a second topbar" on the live route by 2026-10-10 (the panel's falsifier) → the calendar head leaves the head for the stage's first row and the section switch alone stays. **Fired on the Profile page, 2026-10-10** (#5037 round 2, built by #5074): Eric read the row as chrome that drove nothing on most sections ("controls that do nothing is an oxy moron"), so its head carries no calendar on any section and the range heads the Events card, the one section it changes; R&D and Trade keep theirs leading their stage |
| *"the rail column is the SAME width on every view — reserved even when a view has nothing to put in it yet — so the content column never shifts left or right as you navigate. A view without rail content gets an empty column, not a wider stage."* (`:14-17`) | **Every non-Settings stage is full width — constant geometry by construction.** Settings keeps its list as a two-column layout inside its own stage, so the one transition that shifts is the gear-icon transition into an *action* page (`__root.tsx:18`), flagged "reverses your call of 2026-08-28 for this transition only", citing #784's 2026-08-29 revisit clause ("we'll likely revisit when we add more content and the design breaks down"). | Eric names the Settings ↔ anything transition as a shift on the live route → Settings' list leaves its stage for the same head-row shape every other page has; `layout-resize-scan.mjs:120` returning `[]` without `.rail` → the scan is fixed in 2a, not the rule |
| *"a KIND is a filter over ONE list — a query qualifier the bar accepts as text, mirrored by a rail toggle (`is:bot` on Activity, `lens:` on Research)."* (`:21-23`) | **Mirrored by a stage toggle.** `lens:` on Research stops being the example: the date key is root URL state (`?on=&span=`, the panel's F5/F10 — `?lens=` is taken on `/accounts` for List · Map · Runway) and the filter box still accepts `on:`/`lens:` and writes the root params — one model, two carriers. | `app/tests/live/research.spec.ts` (18) or a shared `/accounts` link losing its range → the root params are dropped and R&D keeps its own tokens |
| *"a SECTION is a different SHAPE of data on the same page — the rail's section switch (`section-switch.tsx`), exactly one current, URL-stateful via a `section` search param."* (`:24-26`) | **The head's section switch** — the same mechanism, the same exclusivity (#1749: exclusive at every width). A **group's home page** may hold as sections the shapes its group carries *and* the viewer-level sections #888 names (Milestones, Feedback) with the account switcher hidden while they are open, one line saying why. | Eric reads a 5–6-item switch at 390 as a band (the plan's doctrine falsifier; #1740 — no third band before the h1) → the ladder keeps its own route and the Profile page carries only the strip |
| *"a SUB-VIEW is a full view of its own — a nested route plus rail sub-nav (`profile-rail.tsx`). A section that outgrows its page graduates here"* (`:27-29`) | **A sub-view is a nested route plus a link row in its parent's head** — the rail sub-nav is gone; the Profile family's sub-views (`/learn`, `/learn/trading`, `/onboarding`, `/playbooks`, `/feedback`) fold into sections of the Profile page (2b) *after* their doors are drawn (the zero-account door, the non-owned id); the any-account page's (`/u/$id/pulse`, `/thesis`, `/decisions`) fold into its own head's switch (2d). Graduation still exists: a section that outgrows its page becomes a route. | A fold that strands a member (the crawl's first-timer j1 s2/s4 looping on `/accounts?section=milestones` with no account) → that route stays a sub-view until its door is drawn — no redirect before the door |
| *"A section switch is the rail's CONTROL role, never a new dimension: it drives the content beside it and adds no app-level destinations."* (`:30-31`) | **A section switch is the head's control role**, never a new dimension — unchanged in substance. | — |
| *(new line)* | **A GROUP is the set of entities that share one key; a page is one group's home. A JOINT is a key two groups share; it renders on the host page as a field, a row or a link inside an existing section (the held-events line under the net-worth card; the lever-call line on the ticket; the store's verdict row beside the heartbeat) — never as a second copy of the other group's section.** Co-locate, never merge (#3623, #3729). | Eric's live reaction to Events on the book (2·2) is "R&D bolted onto the cockpit" (the panel's falsifier) → the co-location shrinks to the held-events line; a fifth home for research within four weeks (#881→#885→#3343→#3623) is the standing warning against any move that is not a co-location |
| *(new line, #3977, 2026-09-30)* | **The tower's column.** From the bench width's room (the window, less Moneypenny's rail while it was open; since #7487 slice 2 she is a dock under the stage and takes no width), the frame is two columns on every page but Settings: the stage, and the tower's own column from just under the topbar, in the right margin since #7487 slice 4a (Eric, 2026-11-12: "Move it right"; on the left from #7216, 2026-11-09, until the rail it balanced became the dock) — one big tower, unboxed, drawn by the shell's single frame (`vantage.tsx`) so it never reloads between pages; under it only what a page stands there (the league on the Profile page and an account's page). A frame column, never a rail: no navigation, no controls. Eric picked it by eye from a mock ("I never intended to have 2 towers… show the big tower across all screens"); it retires `?shell=watchtower` and the calendar head's crest. | Eric reads the column as a rail or as wasted width on the live route, or Trade's docked bench reads cramped beside it at 1280 (`scripts/shoot/trade-band.mjs` prints the width: 793 rail closed, 761 rail open with the column stepped aside) → the column starts at a wider room, or folds on Trade only |
| *"a BENCH is several SECTIONS that are one instrument's tools and feed each other … DOCKED TOGETHER at the bench width and FOLDED to ordinary exclusive sections below it."* (`:33-42`) | **Unchanged.** One amendment to its inventory, flagged: working orders and the alerts strip are the book's (§5.1); the bench keeps the ticket's own order (Order event + `RecentOrdersStrip`) and the option-positions card — retiring the full Orders pane "reverses #674 / your 2026-09-22 workbench call" and is judged on the live route. The chart stays (2/58 Ticket steps is the dated observation beside PATTERNS:117's falsifier, not a reversal). | Eric on the live route reads alerts or working orders as "part of the ticket" after they move to the book → they return to the folded Orders pane and the book keeps only a count |

### 8.2 What each lift executes (the plan issue's acceptance criteria point here)

| Lift | The IA call it executes | The condition, and whether the wargame met it |
|---|---|---|
| 2a — the rail dimension leaves the frame | §8.1 rows 1–4, 7; every control to the top of its own stage as it is; a plain link row for the Profile family's sub-nav until 2b | unconditional — no group has the rail as its home |
| 2b — viewer-level Milestones + Feedback | §5.5, §5.6: two sections of the Profile page keyed on the viewer, the switcher hidden; the chapters as stacked cards; the zero-account door drawn first | conditional on the door (§5.5) and on MISSING 33 for honesty — the section ships with the "default owned account" caveat stated in its empty state until the member-keyed read lands |
| 2c — research beside the positions | §5.4 + joint 1: **co-location, never a merge** — the calendar head on the Profile page (2·1) and Events on the book (2·2) with the call line as the agenda's text, `/research` untouched; the call beside the ticket's symbol is the band on Trade (3b), tied by data with the position and landing after the book's | **met** — the burning-day joint is the largest in the matrix (62 of 86 scenarios, weight 338); *not* met for the board as a section (the store card and the board's filters stay on R&D; the R&D core is one payload) |
| 2d — the any-account page keeps a non-Profile home | §5.1, §5.2, §5.7: `/u/$id` folds its rail into its own head's switch (Overview · Activity · Pulse · Heartbeat · Thesis), gains the Heartbeat section and a fills view by `whoId`, renders the card as a read, and gets the character card in place of `LandmarkHero` | unconditional — #2321 holds; the route name is the lift's, not the IA's. **Taken 2026-10-11 (#5073):** the address follows the section's name — Heartbeat became Playbooks (#5037 round 2), so it lives at `/u/$id/playbooks` and `/u/$id/decisions` redirects there with the check log open (`?checks=open`, a fill's `#cycle-…` kept). The Store still renders only on R&D (Eric, 2026-09-23); `/u/$id/playbooks` holds the bot's own playbooks, which link to R&D for changes |
| 3a / 3b — the tower's form, the band, the phone face | phase 3, the design panel's input (attached to the plan issue) — not decided here | Eric's eye, on the live flag |

### 8.3 The cleanup calls — #8005 slice 1, 2026-11-23

Eric, 2026-11-23: *"IA cleanup is in scope"*. Written here before any of it was built (#895). A
call is made where the code or an issue already settles it; a taste or placement fork is held for
#8005's slice 6, which reads the blind rounds' evidence first, with its shapes written down here.

| What | The call | Why it is settled, or why it waits |
|---|---|---|
| R&D → Coverage, Trade → Watchlist, Settings → Target | placed: R&D (§5.4), the workbench (§5.3), Me (§5.6) | each one's own plan placed it (#3811, #3407, #4607); the IA had not written it down |
| `server /welcome` | keep, before sign-in | the invite email links it; an invitee needs it, and its links reach the Profile sections in one hop |
| `server /tower` | not a screen: the home tower's frame | the home screen's tower loads `/tower?frame=card` (the column and Sauron's card did until #8189); retiring it would blank it |
| `server /feedback/preview` | retire, as a screen | a JSON endpoint (the feedback form's markdown preview), no caller in `app/src` since the classic form retired; removing the endpoint is dead-code work (`/bury`), not IA |
| unknown URL | keep (§5.8, Not found) | every dead link needs an honest answer; how it looks is polish, not placement |
| Council (§2c, §4, §5.7, §6, §8) | marked retired | #5994 retired it 2026-10-25; the rows stay as the record |
| `/trade ?section=chart` | **held for slice 6** — shapes: (A) keep the Chart pane · (B) fold the price into Guidance · (C) price only in the quote header, no pane · (D) chart only where the bench docks, never a phone pane | the one member who names the chart skips it (returning-trader §4); the blind round (#8005 slice 4) measures whether anyone reaches for it. **2026-11-24 (§8.4):** the fork now sits inside Trade, for the Trade move to place |
| `/trade ?section=orders` | **held for slice 6** — shapes: (A) stays on Trade (#674) · (B) working orders move to Profile → Overview, Trade keeps this ticket's own · (C) a "working" filter on top of the one history (#8008) · (D) a count on Trade that links into the book | moving it reverses Eric's #674 / 2026-09-22 workbench call (§8.1); only he reverses it, on the round's evidence. **2026-11-24 (§8.4):** the book and the ticket are one app, Trade, so (A) and (B) both land in it; only the section placement is left, for the Trade move to place |
| `/saved-positions` | **held for slice 6** — shapes: (A) fold into Trade → Guidance beside live positions · (B) an "outside Skynet" group on Profile → Overview · (C) its own route with a door from Guidance · (D) retire | Eric's own testbed (#3968, closed): "to learn what belongs before deciding placement". **2026-11-24 (§8.4):** the fork now sits inside Trade (a section or retired), for the Trade move to place |
| Two words, one place | Moneypenny names the landing page "the landing page" and R&D "Research", while the tabs say "Campaign" (#7487) and "R&D" (§8's copy rule) | her place names follow the tabs: built in its own small PR |

### 8.4 The phone of apps — one app per concept, seven apps over one engine (#8161 shape 5, 2026-11-24)

```mermaid
---
title: Home launches seven apps; every way in ends on one ticket over one engine
config:
  look: handDrawn
---
flowchart LR
    accTitle: The phone-of-apps model
    accDescr: Home holds the tower, what needs you and one tile per app. Seven apps open from it, each a view over one paper engine. Every trade, from any app or way in, is placed on Trade's one ticket, which writes the one book and the one history.
    HOME["Home: the tower · needs you · one tile per app"] --> GM["Game Master"]
    HOME --> DESK["Trade"]
    HOME --> JOURNAL["Journal"]
    HOME --> CAST["Who's who"]
    HOME --> SCORE["Scoreboard"]
    HOME --> GARAGE["Bots"]
    HOME --> FILM["Practice"]
    GM -->|"a staged trade"| TICKET["Trade's one ticket"]
    DESK --> TICKET
    SCORE -.->|"reads"| ENGINE
    TICKET --> ENGINE["one paper engine: one book · one history · one league"]
```

_Caption — proposed shape, not yet built: Eric's pick of shape 5 (#8161, 2026-11-24, "Build 5"),
written down before any route moves (#895). Each app ships at the build step named in call 2;
until then today's routes stay where they are (call 6)._

Every call below was settled by Eric's pick and #8161's body; this section writes them down and
decides none. Where shape 5 was silent, the three calls at the end were made on evidence and each
carries its falsifier.

**1. The phone shell.** The home screen is the launcher and the page template (#8161 point 18;
built by #8189). From the top: the tower, then "needs you" plus news on what you hold, then one
tile per app. The tower lives on Home only; inside an app, the app picks its own page template.
The launcher replaces the topbar's view tabs as the app-level nav. Inside an app the top row is
Home · the app's name · the status line · the member menu. From desktop width the same tiles may
sit in that row, same entries and order, never an extra destination. Settings stays behind the
member menu and is not an app. The chat dock under every page retires; the chat lives in the Game
Master app.

- **Mobile-first, at 390, in order:** inside an app, Home · the app's name · the status line,
  then the app's own first item; on Home, the tower still · "needs you" · the tiles (#8189).
- **Hue never carries meaning alone:** every tile, duel marker, house-bot marker and filter chip
  pairs a glyph with a word (`docs/BRAND.md` → *Accessibility*).

**2. The apps, each a view over one engine** — one paper engine, one book, one history, one
league. Paper only: no app names a real-money path.

| App | Its job, in plain words | Ships at (shape 5 build order) |
|---|---|---|
| Game Master | Narrates scenes from real events and your holdings, answers questions, never recommends a trade | step 2 (#8191), step 7 |
| Trade | The ticket, positions, orders, the ledger and portfolio value | the Trade move (with #8008) |
| Journal | Wishes, trade notes and a log; says when a wish is picked up and shipped | step 8 (#8190) |
| Who's who | Who does what and whom to ask, generated from `docs/agents/seats.json` | step 8 (#8200 done) |
| Scoreboard | Game days, box scores, the family table, stat lines | step 9, unlocked by a first fill |
| Bots | Bots and their playbooks, watching only until member bots open (#5452) | step 10 |
| Practice | Replays of real past days for practice, no money involved | placed, not scheduled |

**Honest numbers.** Every figure about a member's book reads from code (`/api/desk/:id`) and sits
on a data card; narrator text (the Game Master's scenes, the Journal's lines) carries no digits
about the book.

**3. The rule.** A concept has exactly one app as its home (§2f's App cell). Another app may
present it as a line, a chip or a link that opens the home; it never owns a copy, a second set of
controls or its own computation. Example: a Scoreboard box score shows Trade's own position
read (`/api/desk/:id`); it never computes its own P/L. Today's warning is "Playbooks", one word on
three screens with three meanings: R&D's catalog (`app/src/routes/research.tsx:50-52`), the
Milestones chapter (`app/src/routes/playbooks.tsx:7-13`) and a bot's own
(`app/src/shell/profile-sections.ts:48-51`).

**4. Three ways in, one ticket.** A new member picks one of three pictures: told as a story (the
Game Master), played as a league (team name and crest first, then the same steps in the sports
voice), or plain, just the numbers. Every way in ends, in the same order, on Trade's ticket — the one that
already serves the chat's staged trades (`src/companion/suggest-trades-tool.ts:159`, review and
submit at `src/server/trade-api-routes.ts:173-190`). Returning members skip the choice. Until the
Scoreboard ships, the league way in is the Game Master in the sports voice, crest step first.

**5. Who the other side is.** By default the family table shows the party against the house bot,
with no rank between members (#7487). A head-to-head duel is opt-in, offered once a friend has
played two weeks running. Human or bot is a kind filter (`is:bot` / `is:human`), never a grouping
(#5157) — the Bots vs Humans bar on `/leaderboard` (`app/src/routes/leaderboard.tsx:32-37`) retires
with call 6.

**6. Today's routes, mapped.** Routes move only at the step named; until then each stays where it
is. The File column names every file in `app/src/routes/` but `__root.tsx`, the three shell parts
and the server pages, each in exactly one row (`tests/scripts/ia-apps.spec.ts` checks it); a row
with no file is another part of the file above it.

| Today | File | App | Moves at |
|---|---|---|---|
| `/` the home screen: the tower, "needs you", one tile per app (§8.5) | `index.tsx` | Home | built, #8189 |
| `/campaign` Campaign: "Where things stand" (at `/` until #8189) | `campaign.tsx` | Home's "needs you" | #8189 built the home's rows; the window stays until the Game Master move |
| `/campaign` Campaign: Market, Quests windows | — | Game Master (scenes, side jobs) | steps 2 and 7 |
| `/campaign` Campaign: Calendar window | — | Scoreboard's schedule; scenes cite it | step 9 |
| `/campaign` Campaign: Party window | — | Scoreboard's family table | step 9 |
| `/accounts` Overview, Balance, Ledger, Events | `accounts.tsx` | Trade (Events is the held-events line, a joint) | the Trade move |
| `/accounts` Playbooks, Thesis (a bot's) | — | Bots | step 10 |
| `/accounts` Milestones; `/learn`, `/learn/trading`, `/onboarding`, `/join` | `learn.tsx` · `learn_.trading.tsx` · `onboarding.tsx` · `join.tsx` | Game Master (the guided start and chapters); Trade shows only the connect step to a member with no account | steps 2 and 5 |
| `/accounts` Milestones' Playbooks chapter; `/playbooks` | `playbooks.tsx` | retired; its links point at the bots screen | step 10 |
| `/accounts` Feedback; `/feedback` | `feedback.tsx` | Journal | step 8 |
| `/trade`: Ticket, Chart, Chain, Guidance, Outlook, Watchlist, Orders (`app/src/shell/trade-bench.tsx:38-44`) | `trade.tsx` | Trade, one app with the book | the Trade move |
| `/saved-positions` | `saved-positions.tsx` | Trade (whether it is a section or retires is that move's call) | the Trade move |
| `/activity` | `activity.tsx` | Scoreboard: everyone's fills as a view of Trade's one history; `is:development` deleted | step 9 (the deletion may go sooner) |
| `/leaderboard` | `leaderboard.tsx` | Scoreboard's family table; the Bots vs Humans bar deleted | step 9 |
| `/research` Board | `research.tsx` | Scoreboard's schedule | step 9 |
| `/research` Coverage; the server's write-ups | `server /research/<slug>` | Who's who: the Scout's card and its sources | step 8 |
| `/research` Playbooks | — | Bots | step 10 |
| `/u/$id`, `/u/$id/ledger`, `/u/$id/activity` | `u.$id.tsx` · `u.$id.index.tsx` · `u.$id.ledger.tsx` · `u.$id.activity.tsx` | Trade, read-only for an account you don't own | the Trade move |
| `/u/$id/pulse` | `u.$id.pulse.tsx` | Scoreboard: the account's stat line | step 9 |
| `/bots` the Bots screen: every house bot, why it last skipped, the ones you follow (#8254) | `bots.tsx` | Bots | built, #8254 |
| `/u/$id/playbooks`, `/u/$id/thesis`, `/u/$id/decisions` | `u.$id.playbooks.tsx` · `u.$id.thesis.tsx` · `u.$id.decisions.tsx` | Bots | step 10 |
| `/week` the owner's weekly planning page: last week, his calls, the queue as cards, the lock-in (#8677) | `week.tsx` | Who's who's "This week" section (owner lens only until slice 6) | step 8 |
| `/settings` (`app/src/shell/settings-toc.tsx:16-21`) | `settings.tsx` | not an app: the member menu | — |
| the chat dock under every page | `shell dock` | Game Master | #8191 |
| the tower, on the home screen only (the frame's column before #8189) | `shell home tower` | Home | built, #8189 |
| the status line | `shell status line` | every app's top row (Home's page template) | — |
| the sign-in and invite pages | `server /login` · `server /welcome` | before sign-in | — |
| the tower's frame | `server /tower` | Home's tower frame | #8189 |

**7. The §10 roots this settles.** Each row's own Status cell in §10 carries the same line.

| Root | Shape 5's call | Executed by |
|---|---|---|
| U1, U2 | Trade holds the one history and the numbers; feeds and stat lines present them | #8008 |
| U3 | Eased: fewer sections per app; the shared switch stays #5206's | #5206 |
| U4, U17 | The Journal holds a wish or question, its answer and its status; the chat links to the entry | #8190 |
| U5 | The bots screen holds one play's status, stages and stop switch; the fleet-wide switch stays in Settings | step 10 |
| U6 | The tower lives on Home only | #8189 |
| U7 | R&D stops being a destination: calendar to the Scoreboard, coverage and write-ups to Who's who, catalog to the bots screen | steps 8-10 |
| U8 | The guided start lives in its door app, so no account head renders before an account exists | step 5 |
| U11 | The Milestones Playbooks chapter retires; the catalog lives in the bots screen | step 10 |
| U12 | Placed: a stat line opens Trade's ledger by date, once the ledger takes a date key | step 9 with #8008 |
| U14 | Trade offers options sections only from the options rung; before it, a named, locked door | the Trade move |
| U15 | The chapter writer writes Game Master scenes; the hand-fed edition retires | step 7 |
| U9, U10, U13, U16 | Not settled by IA: research rewording, the ladder's seed rule (#5176), owner tools (#5462), the reward entity | unchanged |

**8. The census contradictions this settles** (#8161, census comment 1).

| # | Shape 5's call |
|---|---|
| 1 | Co-op family table by default, opt-in duels, human or bot as a filter (call 5) |
| 2 | One guided start per way in, all ending on Trade's ticket; the onboarding chapter, Quests' first steps and "choose a bot" fold into it |
| 3 | Eased: the Scoreboard scores process beside P/L in one reporting mode; the reward entity stays open (U16) |
| 4 | The bots screen, watching only; the "Season 1 release" copy retires; the bots-only rule stays Eric's (#5452) |
| 5 | Eased: the bots screen is the one home of playbooks; the pair versus strategy model stays #6771's |
| 6 | Moneypenny's member-facing role becomes the Game Master app; the dock retires; the GitHub App stays out of sight |
| 7 | One history, homed on Trade; one reporting mode for every P/L figure |
| 8 | "Campaign" is the storyline record the Game Master runs; the tab retires; member campaigns (`src/server/member-campaigns-api-routes.ts:63`, no screen yet) live in the Game Master |
| 9 | Held: the north-star beliefs page gets no app now; any later page uses a word other than "conviction" |
| 10 | "Season" is a Scoreboard season with a recorded baseline; "Era" stays for product eras |
| 11 | Not IA: the brand is #6616's |
| 12 | `is:development` deleted (`app/src/live/activity-feed.ts:22`, `:162`); Who's who shows characters, never build lanes; the Journal says "picked up" and "shipped", never a PR title |

Two lower-ranked conflicts close too: working orders on the book or on Trade (§8.3's orders fork)
both land in Trade, so only the section placement is left, for the Trade move; the tower on every
page is #8189's. Placed nowhere until their app ships: the encounter engine
(`src/domain/campaign-encounters.ts:490`, called only by specs and
`src/scripts/campaign-landscape.ts`) feeds Game Master scenes; the journal API
(`src/server/journal-api-routes.ts`, #8219) is the Journal's; the `character` field in
`docs/agents/seats.json` (#8200) is Who's who's.

**Calls made where shape 5 is silent** — decided on evidence, each with the dated observation that
reverses it:

| Call | Falsifier → what moves |
|---|---|
| Coverage and write-ups go to the Scout's card in Who's who | by 2027-01-15, a blind-round member asking "what does the house know about X?" can't reach it in two taps → they move to the Game Master's sources |
| Pulse becomes the Scoreboard's stat line | a lapsed member's first 10 minutes reach for it from Trade → Trade holds it and the table presents it |
| The ladder's home is the Game Master | a member who chose the plain can't find what opens options in two taps → the ladder moves to Trade |

**Every later move cites this section:** #8189, #8191, #8190, #8203 (news on holdings is a Game
Master scene; Trade's badge and Home's strip are joints), #8008, and the issues for steps 3-10
when they are filed. `app/src/shell/frame.tsx`'s doctrine lines and `docs/members/triage.json`'s
homes change in the move that changes the frame or the route, not here.

### 8.5 The home screen as built — §8.4 call 1 (#8189), 2026-11-24

Eric placed it on #8161 (point 18): *"the tower … on the home screen above the app tiles"*; inside
an app, the app picks its own page template. Written here in the slice that builds it (#895).

| | |
|---|---|
| **What it is** | A new place, not a group's page and not a fourth dimension: the app's front door. It holds no group's section; each row is a door into the app that owns the data |
| **Job** | An entry point (`.claude/rules/member-surfaces.md`): show the member what needs them, then every app one tap away. The tower is the identity, so it leads, but it is a picture (`aria-hidden`), never a control |
| **Address** | `/app/` (`app/src/routes/index.tsx`). Campaign moves to `/app/campaign` (§5.9). Routes follow the IA: `/` was Campaign only because Campaign was the front door |
| **At 390, in order** | the tower as a committed still (≤200px tall; no WebGL on a phone until #3977's real-device recheck) · **Needs you**, at most 3 rows: connect a paper account when there is none · positions under Review, counted in words · the best quest (→ Campaign's Quests) · "Nothing needs you right now" when none apply · one tile per app, two to a row: Campaign · Profile · Trade · Activity · R&D, each a glyph, its name and one plain line on what the place does |
| **Desktop adds room** | from 861px the session's one moving tower frame lays over the home's box (`shell/vantage.tsx`), taller; the five tiles sit in one row. No new concept |
| **Reads** | only what the app already reads, under the same keys: `["settings"]`, `["desks", ids]` (Profile's All-accounts read), `["quests"]` (Campaign's). No endpoint, no broker read |
| **The way home** | the topbar's brand is a link named "Home" from every page; the Campaign tab points at `/campaign` |
| **Old addresses** | Campaign's own (`?w=`, `?show=`, `#story-`/`#event-`/`#calendar`) forward to `/campaign` with search and hash, replacing the entry; the board's `?by=`/`?a=`/`?b=` still open `/leaderboard`. Moneypenny keeps writing `/#…`; the dock forwards it before navigating, so a row on the open Campaign lands in place (`shell/campaign-forward.ts`) |
| **Every other page** (slice 2) | no tower: the frame's column and the boxed card art are retired (`frame.tsx`, `sauron-card.tsx`); the league sits in Profile's Overview and an account's Overview at every width; Activity's order detail sits beside the list from the tablet width, never over it |
| **Returning** (slice 2) | a fresh load at bare `/app/` (sign-in, a new tab, a reload) reopens the root of the last of the five apps used, never its last exact address; home or nothing recorded shows the home; a Home tap always shows the home (`shell/last-app.ts`, a per-browser `localStorage` record read inside try/catch) |
| **From 1024: the side panels** (#8297) | the tower and the tiles keep the middle; left: what you hold (only when you hold positions, so it heads the panel) · Needs you · the market clock; right: the Journal (the composer and your last note) · the Scoreboard card. Each shows once: the middle drops its own Needs you and Scoreboard tile, and the top bar's folded clock steps aside. The Scoreboard (`/leaderboard`) takes the same panels with its card folded to one line. Not yet: the week's 15 campaign names (no client read; lands with the Game Master app) and the scene steps (the scene is still a thread in the dock). Shape A of three, the default; Eric's pick stays open to 2026-11-30 (`app/src/shell/side-panels.tsx`) |
| **Falsifier** | by 2026-12-21, Eric or a blind round (#8005 slice 4) reads the home as a tap standing between a member and trading: then `/app/` opens Trade by default and the home is reached from the brand alone |

## 9. What the model contradicts in the plan

Where the plan file's claims about pages or entities are wrong by the code — each with the line
that proves it (written in slice 1a; §5–§8 supersede where they disagree).

1. **Thesis is already a cockpit section.** The plan says the desk's "remaining exclusives — Pulse,
   Thesis — become sections" of `/accounts`; `ThesisDrawer` already mounts there
   (`app/src/routes/accounts.tsx:71,252`). The only desk-exclusive payload is **Pulse**
   (`u.$id.pulse.tsx:129`); Decisions render inside Heartbeat (`bot-playbooks.tsx:241`) *and* on
   `/u/$id/decisions`.
2. **The calendar is not blind to the book — the server already joins one event per position.**
   "It knows nothing about *your* book" is true of the calendar control, but `DeskPosition.nextEvent`
   (`position-event.ts:26`, `desk.ts:62`) and the `event:before-expiry` filter (`desk.ts:71`) are
   the burning-day join, per position, shipped. What is missing is the *by-day* direction.
3. **Playbook windows are relative strings, not dates.** "The store cards already carry a window"
   — they carry `"D-20 to D-6"` (`src/discovery/playbook-store.ts:48-50`); no date join is
   possible client-side (joint table). The wargame's "playbook windows × range" needs a field.
4. **Decisions carry no due date.** `Decision.clocks` are sentences (`decisions-view.ts:116-130`);
   "decisions due × range" joins through the position, not the card.
5. **Four keys the plan's list omits: `order` (6 entities), `position` (5), `decision` (5) and
   `member` (8)** — counted from the keys table. Anchors, earned milestones, SSE fills and thesis
   markers key on the order id; every progression entity keys on the viewer, never the account
   (#888) — "the account key is the profile" is only true of the book half of Profile.
6. **The store view takes an account, nothing else.** "R&D's calls/ledgers … keyed by the column's
   range and the account's symbols" — `/api/playbook-store?id=` (`subscriptions-api-routes.ts:206`) and
   `/api/research` (no params, `content-api-routes.ts:61`) accept neither a range nor a symbol
   server-side; the scoping the plan wants is client-side over both payloads (joints 1–2), which is
   possible today.
7. **`?lens=` already exists and means something else.** The plan's carrier list (`?account=`,
   `?section=`, `?play=`, `on:`/`lens:`/`sym:`) misses `/accounts?lens=list|map|runway`
   (`positions-lens.tsx:18`) — a positions *view*, colliding in name with R&D's time lens.
8. **"Who else traded this" does not render.** `fetchWireForSymbol` (`wire.ts:106`) has no caller,
   and `Desk.considerations` (`desk.ts:195`) is served but unrendered since the pager replaced the
   rail (`git show 84ef017a4:app/src/shell/decision-pager.tsx`, line 11; the pager retired in #5081) — neither is on any page the shapes re-home.
9. **The desk reads are open to any id.** `/api/desk/:id` finds the participant and answers with no
   ownership check (`desk-json-routes.ts:114-118`) — the plan's dead end 4 holds on reads as well
   as on the write controls it names.
10. **The hero chart's range is not URL state.** "The calendar's range" cannot key the equity chart
    today: its range lives in component state (`hero-chart.tsx:101`) and speaks a different
    vocabulary (7D·1M·3M·1Y·YTD·ALL, `equity-curve.ts:8`) from the lens (day·week·month·quarter·all).

## 10. Upstream problems found in redesigns — what one screen can't fix alone

Eric, 2026-10-14: *"The plan assumes the changes are nested within the target area. This creates a
blind spot when IA has upstream inefficiencies, which is often… These may be bigger overhauls that
are deferred, but we should be capturing context to identify what problems remained needing solved
to take on the bigger jobs/overhauls."*

A redesign session (`docs/process/REDESIGN.md`, step c's upstream pass) tags each problem **here**
(the screen can fix it alone) or **upstream** (its root sits in a group, a joint, a missing entity,
the shell or a shared component — §5–§8). An upstream problem is never patched in a screen as if it
were local: it gets a row here, or a line added to the row it shares a root with. A screen may still
draw the best in-area workaround when its goal needs one, and says so on the frame.

**When a row becomes an overhaul:** cited by 3 or more screens, or blocking a screen's agreed goal.
Then the curator files one plan issue (`/issue`, `enhancement` + `plan`) that opens with the row as
its evidence, and the row points at it. Until then it waits here, with its context intact.

| # | Root, and where it sits | Screens that hit it (where it surfaced) | Why one screen can't fix it | Workaround in place | Status |
|---|---|---|---|---|---|
| U1 | **One history, three homes** — the league feed, Profile Activity and `/u/<id>/activity` each list orders with their own controls and rows (§5.1, §5.7) | activity, profile-activity, profile-overview (#5143 digest 2026-10-11: "one history, one set of controls"; two "Activity" labels 50px apart) | Merging lists moves a route and the nav; no single screen owns the order list | none | **plan filed as #8008** (3 screens; with U2) · **§8.4 (2026-11-24):** settled: Trade holds the one history; executed by #8008 |
| U2 | **Derived numbers on a log** — P/L, booked totals and Pulse's headline numbers sit on feeds instead of the book's ledger (§5.1) | profile-activity (Eric #5160: "a transaction log separately which cares about the transaction, not the enriched/derived data"), member-pulse, activity (booked strip) | Moving the numbers needs the Overview's ledger to exist first; each feed alone can only delete them | none | **plan filed as #8008** (3 screens; with U1) · **§8.4 (2026-11-24):** settled: Trade holds the numbers, feeds and stat lines present them; executed by #8008 |
| U3 | **A section switch that can't hold its sections at 390** — tabs cut off with no cue, a head taking half the first screen (§5.8, the shell) | trade-ticket, trade-chain, member-pulse, saved-positions (a third viewer section), activity (clipped chips), profile-milestones (#5169 round 1, 2026-10-18: the head and switch take about a fifth of the first screen at 390, above the page's own title), settings (#5170 round 1, 2026-10-18: the last tab cut in half at 390) | The switch and head are one shared shell component; a screen fixing its own copy forks it | none | **filed as #5206** (7 screens) · **§8.4 (2026-11-24):** eased: fewer sections per app; the shared switch stays #5206's |
| U4 | **A filing's answer lives away from the conversation that made it** (§5.6) | profile-feedback, moneypenny | Joins Profile → Feedback with the Moneypenny panel; neither screen owns both | none | waiting (2 screens) · moved 2026-11: the chat now drafts a follow-up on the member's own filing, posted only on their tap (#7286); the lane's question still reaches them only on Profile → Feedback; the chat's filing card now ends with where its filing stands, "Filed as issue #N" plus the Feedback row's status words, read live (#8673) · **§8.4 (2026-11-24):** settled: the Journal holds the wish, its answer and status, the chat links to it; executed by #8190 |
| U5 | **One play's status, safety stages and stop switch spread over three places** — Thesis, Playbooks, `/settings` (§5.2) | profile-thesis, profile-playbooks | Re-homing controls crosses three routes; §5.2's moves are proposed, not built | none | waiting (2 screens) · **§8.4 (2026-11-24):** settled: the bots screen holds one play's status, stages and stop switch, the fleet-wide switch stays in Settings; executed at step 10 |
| U6 | **Desktop adds no room** — the 3D landmark or league rail sits beside content that keeps an 800px column (§5.8) | research, profile-feedback, research-playbooks (#5163 r15: "having the confidence and how it trades in the same screen when possible is huge."; its build #5448 grows a third column when the room returns); saved-positions (#5181 round 0, Eric 2026-10-14 on the tower beside the page: "I wish there was a better design to keep the core elements of the eye in the tower without permanently locking up so much real estate.") | The rail is the shell's frame, on every route | none | **filed as #5207** (4 screens) · **§8.4 (2026-11-24):** settled: the tower lives on Home only; executed by #8189 |
| U7 | **R&D as a destination, not a capability** — research, calls and playbooks live on their own screen (§5.4) while the book, the bot's loop and the workbench are where they're used | the round page's own test (Eric, #5350 round 0, 2026-10-14: "long term, i feel like R&D is a feature that belongs folded into other system(s). identifying newsworthy and public datasources to glean information helps recognize patterns and/or opportunity to forecast trades. Strategies codify patterns to enable AI driven automation."); research-playbooks (#5451 r0 page note, 2026-10-16: "I like the idea of converting R&D onto Playbooks; research/curiosity converted to engagement and action.") | Folding R&D into other screens re-homes a whole group and its routes; no single screen can do it | none | waiting (2 notes; long term) · **§8.4 (2026-11-24):** settled: calendar to the Scoreboard, coverage and write-ups to Who's who, catalog to the bots screen; executed at steps 8-10 |
| U8 | **The Profile head assumes an account** — with none linked, the head still renders account rows (a "No account linked yet — connect one in Onboarding" line pointing at the page it sits on, "Net worth shows once an account is linked", a section switch offering Activity and Events, both empty) above the onboarding chapter (§5.5 amendments, §5.8) | onboarding (#5162 round 3, 2026-10-18: the head takes about 300px of the 844px first screen at 390, and keeps step 1's first tap 1.16 screens down even after the chapter's own fixes; Eric, round 1: "nothing meaningful can happen until after that point") | The head and its section switch are one shell part every Profile section shares; the profile-overview redesign owns them, and hiding account rows for a no-account member is a head state, not a chapter change | none — the chapter fixes only what sits under the head | waiting (1 screen) · **§8.4 (2026-11-24):** settled: the guided start lives in its door app, no account head before an account; executed at step 5 |
| U9 | **A call's words go stale while its date stays fresh** — a ledger's horizon row is authored once and each later check appends a new *Last assessed* stamp without rewording the call, so a card can say "read the 2026-09-09 September edition" under "checked Oct 7" (§5.4; `docs/process/EVENT-RESEARCH.md`) | research (#5158 round 1, 2026-10-18: the EIA card; its why line "Still 15 days out" on an event already past) | The board shows calls exactly as authored and never rewrites one; only the research lane's check (or the contract) can reword a row or mark it unchanged-since | none — the card shows *checked* beside the call | waiting (1 screen) |
| U10 | **The ladder opens every rung for an account that traded before it existed** — the seed rule turns training wheels off for any account with a filled order when its progression record is first created (`src/server/progression-service-support.ts:31`), so that member climbs nothing (§5.5, §2d) | learn-trading (#5176 round 3, 2026-10-18: Eric's own account reads "nothing is locked", so the chapter's locks and "what opens each level" never show him; Eric, 2026-10-11 on #5171's page: "This section is intended to be a progression the blocks functionality until it has been manually executed"); trade-chain (#5171, the same note: options offered "when … options trading hasn't been unlocked") | The lock is the progression service's seed rule and a policy call (should pre-ladder accounts climb from rung 101?); the chapter and the chain only draw what the server decides | none — round 3 draws the chapter with training wheels on, labelled illustrative | waiting (2 screens; the deciding question is on #5176, 2026-10-11) |
| U11 | **The human playbook chapter sits apart from the playbook catalog** — Profile → Milestones carries a Playbooks chapter ("prove a play by hand, then arm it") while R&D → Playbooks lists the playbooks a member would prove and arm (§5.5 amendments: the chapter card becomes a link into R&D's page, unbuilt) | profile-milestones (#5169 round 0 redraw, 2026-10-13, and round 1, 2026-10-18: the chapter reads "0 / 4" and "Season 1" with nothing to do on this page) | Joining the chapter to the catalog moves content across two groups (§5.5 ladder, §5.4 R&D) and their routes; Milestones can only link out | none — the card stays as it is | waiting (1 screen; related to U7) · **§8.4 (2026-11-24):** settled: the chapter retires, the catalog lives in the bots screen; executed at step 10 |
| U12 | **A record can't open the trades that made it** — Pulse's weeks, runs and biggest dip are dated, but the Ledger takes no date in its address (`narrowingFromSearch` reads only `symbol` and `playbook`, `app/src/shell/account-ledger.tsx:40`), so the Pulse × Activity joint (13/13, §5.1) stays unrendered (§3: date/range has no URL carrier on the account's Ledger) | member-pulse (#5180 round 1, 2026-10-18: "a week can't open its trades"; the +$55 week of Sep 28 is a −$230 loss and a +$285 win, visible only by filtering Activity by hand) | The fix is a date key on Activity's route and its list; Pulse can only link to it once that exists | none — round 1 writes what made each week under its bar ("1 won · 1 lost") | waiting (1 screen) · **§8.4 (2026-11-24):** placed: a stat line opens Trade's ledger by date once it takes a date key; executed at step 9 with #8008 |
| U13 | **The owner's tools have no home of their own** — every bot's switches, Moneypenny's model and the unclaimed accounts render inside one member's Account section, under that member's own account card (§5.8 places fleet controls in "Settings, never a page") | settings (#5170 round 1, 2026-10-18: the switch that stops every bot sits under Eric's own card at 390; Eric, 2026-10-10: "more features are being pushed into drawers/section where they belong"); #5462 (Eric, 2026-10-16: "Similar to an admin panel with application the ability to manage app level feature toggles, configurations.") | An owner's area of its own adds a section or a route, a nav move; #5462's admin panel would hold the same tools and its grants, so the home is decided there, not in one screen | Settings round 1 draws a folded drawer inside Account (works around U13) | waiting (1 screen; joins #5462) |
| U14 | **Options tools offered before options open, and beside a stock ticket**: the bench docks the chain under whatever ticket is open, Buy stock included, and the section switch offers Chain and Outlook on every rung; neither reads the member's rungs (§5.3 the bench, §5.5 the ladder) | trade-chain (#5171 round 2, 2026-10-18: with options rungs 201–501 locked, the desktop frame docks the full chain under a Buy stock ticket and the phone switch offers Chain; Eric, round 1: "I don't like how features for options are available when 1) \"buying stock\" is selected, 2) options trading hasn't been unlocked"), trade-ticket (#5174, the order form that frame showed) | Which sections dock beside the ticket, and which tabs the switch offers, is the bench's rule (`trade.tsx`), shared by the ticket, chain and outlook; the chain alone can only stop trading from itself | the chain's round 2 draws it read-only with one line naming the rung that opens options (proposed, awaiting his pick) | waiting (2 screens) · **§8.4 (2026-11-24):** settled: Trade offers options sections only from the options rung, a named locked door before it; executed at the Trade move |
| U15 | **Nothing writes the day's edition** — the landing page's stories, key facts and dated reports are hand-fed; the landscape read is unbuilt (§5.9, §7) | landing (#7018 round 1, 2026-11-08: every frame drawn on hand-fetched closes) | The edition is #6949 slice 5's data and #6948 slice 4's voice; a screen can only render what they write | #7077 slice 1 renders hand-fed data | waiting (1 screen) · #6949 closed without an edition writer (`src/domain/edition.ts`: still written by hand); owned by #6948 · **§8.4 (2026-11-24):** settled: the chapter writer writes Game Master scenes, the hand-fed edition retires; executed at step 7 · **#8252 (2026-11-24):** the writer exists (`src/domain/edition-writer.ts`, `npm run edition:write`): numbers from code only, words by template and checked against the cards; its weekday run boards the platter |
| U16 | **No reward a quest can carry** — a quest record has no reward field (#7028); the only honest reward today is a ladder rung's first fill (`src/domain/curriculum.ts`); loot and Renown are designed, unbuilt (`docs/THE-GAME.md` Moves 2–3, forks 1–2) | landing (#7018 round 0, Eric: "quests to steer research/development, level up, and acquire loot") | Rewards are a game-layer entity (§2d) behind Eric's open THE-GAME forks; a screen can only show what is earned | the cash quest shows "+35 pts on your first real put sale" | waiting (1 screen; Eric's forks 1–2) · #7028 closed with no reward field on a quest |
| U17 | **A member's question has no route** — an ask is stored and read by nothing, and no line says who holds it (#7034 slices 3–4, #6952 slice 2b) | landing (#7018 rounds 1–2: "R&D is on it" drawn as proposed) | Routing a question to research is a lane and a queue inside the work gate, not a page | none — the frames caption it proposed | **resolved** by #6952 slice 2b and #7034 on 2026-11-11 — an uncovered question joins the discovery queue, which `moneypenny-discovery.yml` drains inside the lane's ceiling; the reply says where it stands and her `get_my_research_questions` reads it back · **§8.4 (2026-11-24):** settled: the Journal holds the question, its answer and status; executed by #8190 |

Seeded from the commons digest posted on #5143 (2026-10-11, 16 IA moves from 10 screens); later
rows are added by redesign sessions as they find them.
