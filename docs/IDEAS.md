# Ideas & Backlog

The durable home for ideas so they leave the working context but never get lost. Eric injects
thoughts freely; Claude routes each one here (see the routing convention in
[`CLAUDE.md`](../CLAUDE.md)). The in-session task list is the *working subset* pulled from this file;
this file is the permanent record (the session environment is ephemeral — uncommitted notes die with
it).

**Format:** newest ideas at the top of _Inbox_. When one is picked up, move it to _In progress_, and
to _Shipped_ (with the PR#) when done. Keep entries one or two lines — enough to reconstruct intent.

**Attribution:** every idea records its source and the proximity that exposed it —
`_(src: Eric | Claude · while: <context>)_`. Eric-sourced entries are intent; Claude-sourced ones
(_Side quests_ below) are proposals to prune. Items without a tag predate this convention and are
Eric-sourced.

---

## Inbox (captured, not yet started)

- **Flag test spawns that hand a child the ambient git env.** Under a git hook in a linked worktree an
  inherited `GIT_DIR` outranks `cwd`, so a spec that spawns with `...process.env` reads the pusher's repo:
  `rest-budget.spec.ts` refused a governed-cycle rep's push on a diff it never touched (fixed in #9028), and
  at least four sibling specs scrub `GIT_*` by hand. A spec in `tests/arch/` that every spawn in `tests/`
  spreading `process.env` goes through `hermeticGitEnv()` (or names why not) closes the class.
  _(src: Claude · while: governor cycle 18, 2026-12-07)_
- **Let a dedupe rep read the last rep's call on the same symbol.** Two reps on `refuse` six hours apart
  disagreed: cycle 18's consolidated it into `src/domain/refusal.ts` and renamed two different-job copies;
  cycle 19's judged all six unrelated and added the name to `ignore`. The drill's same-job call is not
  reproducible across reps; having the drill write its per-copy job table into the ignore comment or the
  ledger row, and read the previous one first, would make the second rep confirm or overturn on evidence.
  _(src: Claude · while: governor cycles 18–19, 2026-12-07)_
- **Hold every scheduled workflow to a watcher.** A `schedule:` workflow missing from the repair
  lane's `workflow_run` list can stay red forever unseen (the calendar refresh, 10 runs, #4479). A spec
  in `tests/arch/workflows.spec.ts` that every scheduled workflow is watched, or listed as deliberately
  unwatched with a reason, closes the class. _(src: Claude · while: #4479's push fix)_
- **Commit a `scripts/research/lea-coupon-overweight.mjs` that rebuilds a Liquidity Enhancement print's
  coupon-weighted overweight from MOF's issue workbook and its "Issues Re-opened" page.** The 5-11y and 1-5y
  ledgers score it by hand each print (2026-11-28 close-out used a scratch parse, checked against three stored
  values within 0.017pp). A command turns a recurring manual check into a one-liner.
  _(src: Claude · while: jgb-liquidity-enhancement-5-11y-2026-11-27 close-out)_

- **Reword `.claude/skills/steer/SKILL.md`'s "The bar says whether Claude is listening" bullet to
  name `ackFor` beside `ackAt` and quote today's bar text ("✓ Received — Claude is reading your
  answers back…").** It describes the page, not a stamp, so #6734's writer check passes it, but it
  still teaches the old ackAt-only shape and the old wording. The feedback lane's harness refused the
  write under `.claude/` twice (#7724, #6734) — needs an interactive session.
  _(src: Claude · while: #6734 feedback build)_

- **Count how many suggested tickets get placed, then decide the ticket's *Suggested* section.**
  #7547 shipped Moneypenny's three sized options for all four strategies; its falsifier (by
  2026-12-13, under 1 in 10 suggested tickets placed → revisit the tier thresholds before more
  strategies) has no counter yet: `/trade` drops `?tier=` once the ticket is staged, so nothing ties
  an order back to a suggestion. Carry the tier onto the staged order (or log open and place per
  tier), read the rate on 2026-12-13, and only then decide whether the ticket gets its own
  *Suggested* section (settled fork 1 parked it on this evidence). The long-option delta bands
  (0.65–0.80 / 0.45–0.55 / 0.25–0.35) were the slice-4 session's call, not Eric's; check them in
  the same read. _(src: Claude · while: #7547 slice 4)_

- **A headless PR might start its checks with a body edit, not a commit.** `pipeline.yml` lists
  `edited` in its `pull_request` types, and an edit from the App token starts workflows, so writing
  the headless marker into the PR body (not a comment) could start `verify` with no new commit on
  the branch, and so nothing a still-running session's push could collide with. #7112 shipped
  `update-branch` and a same-tree commit because the brief asked for them; test whether one
  App-token body edit starts a Pipeline run on a job-token PR, then swap if it does.
  _(src: Claude · while: building #7112's act stage; code review flagged the push race)_
- **grind could stop a run when many items block on one cause.** On 2026-11-08 the drift run
  blocked 35 checks over about two hours with the same summary (a macOS-only spec red in the
  pre-push verify), and kept dispatching. A breaker in `.claude/workflows/grind.js`, say three
  items blocked at one step whose summaries share a cause, would stop dispatching and return,
  naming the cause. The cause match is the hard part: summaries are free text.
  _(src: Claude · while: retro on the 2026-11-08 instruction-drift run)_
- **grind could re-run agents an outage killed, once, before it returns.** A DNS outage killed 44
  drift agents mid-step on 2026-11-08 ("agent failed after retries"). Re-running them needed a
  hand-built plan, because a re-run must start from the step each item had reached, not the first.
  grind knows each item's last finished step, so one pass over `errored` items at the end could
  resume each from there.
  _(src: Claude · while: retro on the 2026-11-08 instruction-drift run)_
- **An option play's stop, priced on the contract's own premium.** #6954 slice 4 put a stop on every share play, but `exitSafetyIntents` reads share positions only, so the long call, the LEAP and the spread exit on their target and time rules alone, and a long call can lose its whole premium before 45 days are left. A stop that closes a long contract once its bid is some fraction under its cost (and never on the wheel's sold contracts, which its owner holds to expiry on purpose) would close that gap. The open question is the level: no study prices how far these contracts fall before they pay. Also parked: stop orders held at the broker for shares, so a gap while the bots are down is managed (#6954 gate list). _(src: Claude · while: #6954 slice 4, 2026-11-07)_
- **A held fold could say so when it falls back to a whole read in live mode.** #6597: a wrapper
  dropped `since`, and two folds quietly re-read whole audits in production for hours. The
  fallback is right for offline mode and specs and silent everywhere else. One `emitWarning` per
  store, only when the mode is live, would have named it in the first request's log. A spec now
  guards the publishing wrappers (`tests/observatory/activity-publishing-forwarding.spec.ts`), so
  this is worth building only if a second fallback appears outside that file.
  _(src: Claude · while: retro on #6597, #4612 slice 10)_
- **Dupe and clone budgets can spread a costly helper to every caller.** Both scans count
  definitions, not calls. #599 made `marketDayKey` the one shared helper, and it built an `Intl`
  formatter per call, because a second copy "would have tripped dupe:scan". The `Intl` scan now
  catches that one cost. The general question is whether a consolidation PR should say what the
  shared helper allocates per call.
  _(src: Claude · while: retro on #4612's audit, slice 10)_
- **The bots app still runs under tsx on a 512 MB machine, and no budget measures it.**
  `fly.bots.toml` starts `npm run run:autonomous`, which is the npm → tsx → node chain that #4425
  measured at about 295 MB at boot for the dashboard. #4425 left the bots as a follow-up because
  the trader is stateful. Measure its RSS first; slice 6's gauge only runs in the dashboard.
  _(src: Claude · while: retro on #4425, #4612 slice 10)_
- **A board view by digital team member: each lane's queue and what it ships.** Eric, 2026-11-05:
  "one view in our project could be geared around digital team members roles/personas.. the work in
  their queue that they pump out. This provides an interesting visual." Cheap once two things exist:
  a derived "Role" field the sync writes from labels (the same machinery #6871 B1 built for Priority:
  `feedback` → the build lane, `plan` → the plan lane, `bottleneck` → the research lane), and a way to
  create views without his click (#6883). Needs the IA call first: what counts as a role on the board.
  _(src: Eric · while: #6871 swimlanes, after the view-create 404s)_
- **Hold a cite to the name it points at.** In 18 days at least ten cited rows in the playbook
  anatomy page's appendix came to point at the wrong lines (`wheelPhase` moved from :132-154 to
  :162-184) with every check green, because both cite checks only catch a file that shrank. A cite
  written beside a backticked name could be checked for that name on the cited lines.
  _(src: Claude · while: #6771 slice 1, re-reading the anatomy page)_
- **A round page's read-back time is a session's guess.** Of 50 `readBackAt` stamps in the transcripts, 49 were a whole minute, 7 behind the real time and the median 230 seconds ahead, and the bar prints it as "Read back 9:41 AM". On a page opened later, one behind the press reads as not read at all. Sessions could take the time from `date -u`, or the page could print the time it saw the stamp land. _(src: Claude · while: #6606, 2026-11-01)_
- **A round page open on a second device never hears Done.** The bar reads the press from what this view pressed or opened with, so Done on the phone leaves the laptop's page on "I'm done" with no "Received" until a reload. Reading `doneAt` from each update of the round's record would fix it, and it is the "marked done elsewhere" case. _(src: Claude · while: #6606, 2026-11-01)_
- **Time a verify's wait and its run, per row.** `ship-verify.jsonl` says pass or fail with no duration, so nobody could see verifies slow from minutes to ten-minute timeouts. `waited` and `ran` seconds beside each row would let `npm run meter` report the queue. One verify alone took 78 seconds on 2026-11-01, so the 1,800-second wait fits about 23 in line; a row per run would show when that stops being true. _(src: Claude · while: retro on the verify queue, 2026-11-01)_
- **List the specs that load turns red.** The same names failed on 5-second timeouts at load 25-80 and passed alone: steer-widths, steer-pins-client, trade-chain-tap, guidance-section, RollRow, and fitness.spec's 300 ms hung read. A verify run under a fixed stress load would name them, and each is a false red the queue only hides. _(src: Claude · while: retro on the verify queue, 2026-11-01)_
- **A verify that hangs now stops the queue.** A working queue means one hung verify makes every waiter exit 75 after 30 minutes, with nothing running. It has not been seen, and it needs a limit on the holder that also stops the holder's children. Separately, `SKYNET_VERIFY_LOCKED=1` leaking into an agent's shell would turn the queue off with no line at all. _(src: Claude · while: retro on the verify queue, 2026-11-01)_
- **A worker stage cannot run a review it is asked to run.** The `worker` agent has no Skill tool, and a brief told one to run `/code-review` before opening a PR, so it pushed two branches and opened nothing. A workflow check that a brief naming a skill does not run under `worker` would catch this before launch. _(src: Claude · while: retro on the verify queue, 2026-11-01)_
- **Notice when the harness changes the memory index limit.** `scripts/run-memory.mjs` holds 25,000,
  read by hand from Claude Code 2.1.263, and an upgrade could change it unseen. A check of the
  installed binary needs a pattern that survives minified names.
  _(src: Claude · while: fixing the index limit the post-merge audit confirmed, #6583)_
- **The dupe scan counts same-named per-route constants as copies.** Three of today's dupe
  candidates were names, not code: `BODY_CAP_BYTES` (six routes, six different caps, 1–16 KB),
  `MAX_ID` (next in line, likely the same), and half of `num`/`pct`. The athlete has to diff every
  body and rename the divergent ones to clear the scan — real clarity, but the judgment repeats every
  rep. A scan rule that groups copies by body hash rather than by name would hand the athlete only
  true duplicates. _(src: Claude · while: governor cycles 1–4, 2026-10-26)_
- **The spec-gap scan counts a types-only import as coverage.** A spec that imports a type from an
  untested module clears that module from the gap list without exercising it; two backfill reps
  today had to dodge it on purpose (`Parameters<typeof fn>` instead). Counting only value imports
  would keep the number honest. The same scan also ranks pure-data fixture files first —
  `src/evals/companion/fixtures.ts` (15 scripted conversations, no branching) topped it in cycle 5;
  skipping files with no function or class would stop athletes spending a rep deciding to skip it. _(src: Claude · while: governor cycle 4, 2026-10-26)_
- **Parallel athletes make `tests/scripts/steer-*` and `history-sampler` specs time out.** Six
  distinct specs hit the 5 s timeout today while 4–8 worktrees ran `npm run verify` at once in one
  container; each passed alone, and the merged cycle branches verified green. Not a CI flake on
  record — but if one shows up in CI, these are the suspects (timer- and spawn-heavy).
  _(src: Claude · while: governor cycles 1–4, 2026-10-26)_
- **The spec-gap eye names a target its own drill must refuse.** After cycle 7's first rep,
  `spec-gap-scan --candidate` names `src/playbooks/with-unsubscribed-exits.ts`, inside backfill's
  trading carve-out (`src/playbooks/**`), where the drill stops for a human's word on correct
  behavior; 3 of the 10 largest untested files sit there. The candidate is always the largest file,
  so the coach stays wedged until someone confirms that file's behavior or the eye skips carve-out
  paths for `--candidate` (still counting them in `debt`, listed apart as needing a human).
  _(src: Claude · while: governor cycle 7, 2026-11-02)_ **Done** in governed cycle 14
  (2026-11-23), after the same stall recurred: `--candidate` skips the carve-out and lists it under
  `needsHuman`; `tests/scripts/spec-gap-carve-out.spec.ts` reads the skill's list so the two can't drift.
- **A dedupe rep pays its duplication debt in spec-gap debt.** The shared module a consolidation
  creates is imported by no spec, so the spec-gap eye counts one more untested file each time: of the
  six such modules from governed cycles 7 and 14–16, `src/domain/is-text.ts`,
  `src/scripts/cli-entry.ts` and `src/ui/usd-whole.ts` still have no direct spec (cycle 16 specced
  `src/server/save-body.ts` by hand). The callers' specs exercise the code, but the gate cannot see
  that. Cheapest fix: the dedupe drill writes a direct spec for the module it creates, in the same
  rep, so the two coaches stop trading debt.
  _(src: Claude · while: governor cycles 14–17, 2026-11-24)_
- **IPO discovery runs only when someone types it.** `npm run research:lockups` now files a listing
  from its public S-1 (#5912 slice 3), but no schedule calls it, so "Anthropic's S-1 lands and
  discovery files it within one run" (the slice's falsifier) waits on a person remembering the run:
  the *sense* stage of that loop is manual. A weekly run that opens a PR with any new event files
  would close it; the workflow file is the protected class, so it boards a platter. The deciding
  question: how many days between an S-1 flip and its pricing can the calendar afford to miss? The
  measured gap is 26 days at the median. _(src: Claude · while: #5912 slice 3)_
- **Does a bot's order expectation name its playbook when it states the mechanic?** The wheel's
  public expectation still says "the bot buys 100 shares at $80 and sells covered calls on them
  next" — the wheel's mechanic, read by every member. #4975 kept a bot's reason and expectation
  public; #5043 moved only the name and the retire rule. If a mechanic counts as the playbook
  (#885), the expectation needs the same split; if not, nothing more is owed. The deciding question:
  can a member who reads two such lines say which house play placed them? _(src: Claude · while:
  #5043, the issue's open design question, left open when it closed)_
- **A one-patch lockfile drift makes a worktree pay the whole ~650MB install again.** Worktree
  setup (#5548) shares the primary's install only when its lock matches exactly; this cloud
  session's primary was one patch behind `main` (`@types/node` 26.6.4 vs 26.6.5), so the root
  install fell back to a real `npm ci`. Two cheap options: have the session-start hook refresh the
  primary's install against `origin/main`'s lock, or hard-link copy then `npm install` the delta
  (npm swaps changed packages by replacing files, verified; the hidden lockfile is already a
  separate copy). _(src: Claude · while: #5548, worktree disk)_
- **Every agent worktree's lock names the harness process, not the agent** (`pid 96` on all of
  them), and the harness outlives the agent, so a live lock never clears mid-session. The sweep
  works round it with `--only <worktree>`; the cleaner fix is for whoever creates the lock to
  name the agent's own pid, or unlock when the agent returns. _(src: Claude · while: #5548)_
- **The bots' decision pass is handed no outside events, so an event play never opens.**
  `tradingRoster` composes every roster with an empty event list, so the house `TACO-DJT` and a
  member's event-window play (#5457) have nothing to open on; a shadow test of one records nothing
  and its row says so (`EVENT_FEED_REACHES_BOTS`). Worth a look at whether `TACO-DJT` is dark on
  purpose or a gap, and what would feed it. _(src: Claude · while: #5457 slice 2, shadow test)_

- **The skill we teach is aiming AI, and the system heals its own friction.** Eric, 2026-10-16:
  "we should be improving ai processes for loop engineering and self healing/improving
  architecture. We need people that know how to use ai. With that they can aim ai to work through
  any problem… AI enables our human experience to self heal friction and foster innovation to
  autonomously do what we command to enhance our lives." Two readings, one thesis. **For members:**
  the lesson under options is directing a bot, the same skill this repo uses to build itself (#5451
  P1, "teach them how to build with AI"). **For us:** every loop ends by routing what it learned
  into the layer that prevents a repeat, the way the redesign loop's retro does
  (`docs/process/REDESIGN.md` step i, `docs/process/LEARNING-LOOP.md`). Two guardrails.
  "People that know how to use AI" is the end state, not the entry bar: the app is the ramp from
  "meet people where they are". And "autonomously do what we command" stays inside *safety scales
  to stakes*: self-healing covers reversible friction, never capital or governance (`envelope.json`).
  The next concrete step is the *Align → scope as a general type* item below. #5451 is its second
  domain (a brain-dump, not a screen), which was that item's trigger.
  _(src: Eric · while: running his playbook notes through the redesign loop, #5451)_

### Playbooks that mirror real portfolios, compose, and get played by a team (Eric, 2026-10-16)
One brain-dump, five threads; each is parked with the objection the code raised, so the plan that
picks it up starts from the fork, not the wish.
- **Trading mechanics meet people where they are, and teach them to build with AI.** The member
  isn't only learning options; they're learning to direct a bot. Read as a product rule for the
  bot-creation flow (character sheet, above) and the playbook Store: every step explains what the
  bot will do in plain words and lets the member adjust it by describing intent, not parameters.
  The same "vocabulary over technique" rule CLAUDE.md applies to Eric, pointed at members.
  _(src: Eric · while: brain-dump on trading mechanics)_
- **A mirror playbook: replicate a real portfolio on a paper account.** The household book is
  ~$1M, the same size as the paper accounts we open, so a mirror is 1:1 with no scaling. It's the
  most useful playbook for Eric himself: test a change on the paper copy before the real one.
  Objections to settle in the plan: (1) **the holdings source.** Manual or CSV entry is in
  envelope; a live brokerage link is a credential, so it's Eric's step (`envelope.json`).
  (2) **Visibility.** A mirrored account shows real household holdings to every member inside the
  invite gate. The shared-universe rule allows that, but it should be his explicit choice per
  account, not a default. (3) **Season 1 is bots-only for subscriptions** (#4610), so the mirror
  runs on a bot account. That fits as is.
  _(src: Eric · while: brain-dump on trading mechanics)_
- **Playbooks inside playbooks: a mirror becomes one play in a bigger playbook.** This is the
  fund-of-funds or **sleeve** pattern: the parent gives each child a share of capital and the
  child trades only inside it. The strongest objection is in the code:
  `src/playbooks/with-playbooks.ts` enforces *one position, one decision-maker* per symbol, and two
  nested children holding the same ticker break that. The sleeve shape keeps the rule: ownership
  goes to (playbook, sleeve) instead of the account, and the parent's guards cap the sum. The
  deciding question before slicing: should two sleeves ever hold the same symbol at once? If not,
  nesting is just roster composition plus a capital split. `playbooks/registry.ts` and
  `engine/guards.ts` are not protected (`envelope.json` `$openOnPurpose`, since #928), so the build
  is an ordinary PR. Chaining, the handoff cousin of this, is #6959.
  _(src: Eric · while: brain-dump on trading mechanics)_
- **Eric as game master: recruit Tony or Phil to run bot accounts, up to 6 bots in S1, as teams.**
  This changes a written frame. Era 1 says the only autonomous bots are Eric-account bots
  (`docs/LIVING-UNIVERSE.md` → Era 1), and member-run bots were Era 2. The amended shape keeps
  #4610 intact: invited **co-GMs** operate *house* bot accounts (bots-only subscriptions still
  hold), on teams of human + bot. What's open: does a co-GM's bot count toward their own
  leaderboard row or the team's? Is 6 the cap, or 2 per GM? It needs a line in LIVING-UNIVERSE.md
  before any build, per the write-the-IA-down rule.
  _(src: Eric · while: brain-dump on trading mechanics)_
- **A Vision · JARVIS · Ultron theme (and a "vision quest" arc), with the copyright question
  answered first.** All three are Marvel characters (JARVIS is already a bot alias here). Inside
  the invite gate, a non-commercial homage among friends is low risk. On anything a non-member can
  reach (`/login`, public pages, the repo if it goes public), the names and likeness are the
  exposure. Shapes for Eric: **(a)** Marvel names only behind the gate; **(b)** original names
  that rhyme with the archetypes (the helpful steward, the synthesis, the rogue optimizer), with
  the homage left in lore text; **(c)** generic words only ("vision quest" is a common phrase, not
  a mark). The archetype trio maps well onto bots: assistant, judge, and the cautionary
  autonomous one that ignores guards, which is the safeguards story told as a character. Not legal
  advice; if the repo or `/login` ever goes public, it's worth a real check.
  _(src: Eric · while: brain-dump on trading mechanics)_

- **Align → scope as a general type, beyond redesign.** The redesign loop's front half (his
  unprompted marks first, then ours revealed; the agreed goal · outcomes · problems as the scope;
  the work sized by that scope; a retro routing his notes to process, reader profile and personas)
  fits research briefs and plan issues too. Build it as an anatomy like
  `docs/process/LEARNING-LOOP.md` when a second domain asks for it, not from one example.
  _(src: Eric · while: redesign loop v3, 2026-10-14: "we should have enough ideas on our iterative
  structure that we can recognize opportunities to build additional process / structure")_

- **Put events where planning happens — a direction for the next IA pass, not one surface.** Eric,
  2026-10-10, on Profile → Events: "Having awareness of events is valuable when I am planning my
  day, week, month; integrate the two" — then, asked which two: "that is the direction we want to
  move with our designs, but doesn't have to be this instance. There is still more architecture to
  consolidate, simplify." Read it as a consolidation rule: a date on what you hold belongs beside
  the decision it bears on (a position row, the Overview's day, the trade form), not only on its own
  tab. Candidates to run it against when the next IA pass opens: the Overview's held-events line
  (`held-events-line.tsx`), positions rows, the Events card's own timeline + list split.
  _(src: Eric · while: refining the Events lanes, #5037 R2 follow-up)_

- **R&D's month grid is the same dark block Eric reacted to on Events.** His note on #3977's
  decisions page ("I don't like the overly dark calendar, especially when a large portion of it is
  so empty") was answered on Profile → Events by #5134's lighter tracks; R&D's market board grid
  was left as is on purpose (it is the market board, not your days). Show him the
  live R&D page beside Events and let him place it: carry the lighter tracks over, or keep R&D dark.
  _(src: Eric · while: closing #3977, #5134's follow-up)_

- **Re-baseline in CI on a label, so a visual PR never needs the round trip.** CI already holds
  every actual. A `rebaseline` label on a PR whose only red is screenshot mismatches would run
  `scripts/rebaseline-from-ci.mjs`'s classifier on the run, copy the actuals and push one commit —
  still refusing logic failures and new snapshots, and still asking a human to read the diffs
  first (the label is that read). Lives in `.github/workflows/` (protected, `envelope.json`), so it
  boards the platter as a proposal, never a lane edit.
  _(src: Claude · while: retro on #5079/#5080 red first runs)_

- **Let a drawing keep an approval an approval.** Since the steering page asks nothing without a
  picture, an approve or fork row reaches it only through a design manifest — which makes it a
  design question, so a plan's Approve → ready line and a skipped approval's default no longer
  fire. Fix: a manifest attaches Today + options to the row and keeps its kind and default.
  _(src: Claude · while: #5056, pictures on every decision)_

- **Unisolated workflow agents share the primary checkout's mutable state.** Review and ship
  agents run without `isolation: worktree`, so their working directory is the primary. An `npm ci`,
  an `npm run build --prefix app` (rewrites the `app/dist` the shoot scripts read) or a branch
  checkout there lands on everyone. Worktrees made by older sessions also still carry
  `node_modules` links until their next `worktree-setup.sh` run. Cheapest guard: a `guard-bash.mjs`
  rule that refuses `npm ci`/`npm install` when the target `node_modules` is a symlink, plus a note
  in `docs/DELEGATION.md` that review/ship agents `cd` into the worktree they act on.
  _(src: Claude · while: retro on the 2026-10-09 emptied install)_

- **Make the crawl's report stop saying more than it checked.** Two quiet false passes found while
  writing up why the member tests missed the profile breakage (#4943). The friction ledger's
  `judge` column says `pending (grind)` on every row, and no lane schedules that grind, so it reads
  as a check that is coming and never does. `scripts/crawl/coverage.mjs` labels a screen `covered`
  when a step only loaded it. Cheapest fix: rename `covered` to `visited`, and have the ledger
  headline say how old the ungraded rows are. Or drop the column until something runs it.
  _(src: Claude · while: retro on the 2026-10-08 profile report)_

- **Alert when the bots' price feed is down during market hours.** #4864: the feed failed for days
  and a human noticing "no trades" was the only detector. A market-hours check that the bots app
  logged `authenticated` and saw a tick in the last N minutes (health.json already stamps) would
  page on day one. _(src: Claude · while: retro on #4864)_

- **Fold a stale-echo run into its capsule's drafted lesson.** `lesson-draft.mjs` (#4212) drafts a
  capsule's LESSONS entry at the close, but repair.mjs posts a stale echo (a run that started before
  the fix merged) only after the close, so that run's sha never reaches the entry's `COVERS:` and
  stays in `digest-scan --learning`'s count. Cheapest fix: the stale-echo intent also appends its
  sha to the open `lesson/capsule-<n>` PR's entry, or comments it for the next `/retro`. Worth doing
  if the learning line stops reaching zero because of echoes alone.
  _(src: Claude · while: building #4056 slice 7, from its /code-review)_

- **The two lane prompts still name the board's "In Progress" column.** #4393 slice 4 renamed it
  Building now. `.github/prompts/plan-build.md:130` and `feedback-build.md:165` say "the board's In
  Progress column and the admission gate's cap both count it". The meaning is unchanged; only the
  word is stale. Both files are `envelope.json`'s class, so a one-word edit boards the next platter
  rather than riding a lane PR.
  _(src: Claude · while: #4393 slice 4, the Waiting column)_

- **Re-run the model-fit audit at every model release.** The 2026-10-04 audit (Anthropic's
  `claude-api` → `prompt-audit` procedure, ten surface auditors plus an adversarial refuter each)
  found that the dominant defect was not old-model prompting. It was drift: Babylon-era facts in
  four agents, three files that contradicted the pipeline-arms-auto-merge rule, and model pins one
  generation behind. Every pin and floor is per-model (Opus 5.5 defaults to `medium` effort, and
  Sonnet 5.5 recalibrated its levels), so the next release reopens the same questions. Bank the run
  as a `docs/grind/` chore keyed to a release, not to a calendar date.
  _(src: Claude · while: the model-fit audit, 2026-10-04)_
- **Nine model-fit findings in `.claude/workflows/*.js` were refused as self-modification.** The
  auto-mode classifier blocked an unattended agent from editing `grind.js` and `symbol-sweep.js`.
  The refused findings: F04 (`--base origin/main` is passed to `envelope-scan --check`, which treats
  it as a path), F07/F08 (the sweep's synthesis prompt hard-codes the default eight tickers and a
  40-test count even when `args.tickers` differs), F11 (N per-item envelope agents could be one
  pre-dispatch check), F14 (`whenToUse` is truncated in the workflow listing), F17 (a hard-coded
  cloud path), and three migration-relative comments. The docs half of each already shipped. These
  need an interactive session where Eric approves the edit.
  _(src: Claude · while: the model-fit audit build, batch grind)_
- **Claude call-site follow-ups from the model-fit audit → #6080.** `max_tokens` handling, usage
  logging, the exhaustion note as a system message on Sonnet 5.5 and the judge's pinned effort
  all ship there; discarding a refusal's partial reply on the rail is its next slice.
  _(src: Claude · while: the model-fit audit, 2026-10-04)_
- **Backfill the event ledgers' Rules paragraph onto the current TEMPLATE.** 585 ledgers under
  `docs/research/events/` still say a dated adjacent event "gets proposed" with no horizon, and 543
  say the doc "goes quiet" after close-out. Both contradict `TEMPLATE.md` and the HORIZON LEASH in
  `.github/prompts/event-research.md`, and a pulse reads its own ledger first. It is mechanical, one
  string per file: a `/grind` pass. In the same pass, `tests/arch/event-scan.spec.ts` and
  `tests/domain/research-horizon.spec.ts` still say "opus session" in the present tense, while the
  research lane runs the Sonnet tier.
  _(src: Claude · while: the research-lane model-fit batch, RLI-02/03)_
- ~~**`/api/wire` reads three full ledgers per request to render ~30 rows.**~~ **Measured and
  routed → #4458** (2026-10-02, while building #784 slice 3). The number the item was waiting for:
  **189 ms and 30.4 MB parsed per request at 100k events**, linear, for ONE of the three legs, on a
  `no-store` page. Slice 3 settled the half that was its to settle — the paging *shape*
  (`app/src/live/activity-feed.ts`'s header: the feed pages on the trade cursor, filings ride the
  same `per_page` and have no cursor of their own, because a filing mutates after it is written) —
  and the storage half, a keyset bound at `JsonlKeyedStore` rather than after the join, is now a
  `bottleneck` issue with its own `Before:` row.
  _(src: Claude · while: building #784 slices 1 and 2, the trade feed and the pulse moving onto the bus)_
- **A `--dry-run` that reaches `runCliFlag`, so proving CLI wiring is a free diagnostic.** Today
  `--dry-run` only short-circuits `route()`; every `--claim-*` flag returns before it, so the only
  way to answer "does the event-file plumbing actually reach this flag?" is to run the impure path —
  which is how a smoke test took a real lease and labelled a live issue (docs/LESSONS.md
  2026-10-05). The guard-bash rule now blocks the hazard; it does not answer the question. Threading
  `dry` into the claim functions (decide, print, write nothing) would make the probe cost zero, and
  would let a spec drive the whole CLI branch rather than just the pure half.
  _(src: Claude · while: building #3959 slice 1, after reverting the stray lease)_
- **Derive `allowed_bots` from the dispatching token instead of linting two hand-kept lists.**
  Workflow-lint rule 8 decides reachability from the `if:` spelling, so `!= 'push'` slipped past it
  (#4385 widens it; `event_name == 'issues' || …` still under-flags). Three recurrences (09-05,
  09-25, 09-30) were all "a lane's token changed and its allow-list didn't". A shared constant per
  token (or a composite action that sets both) removes the second edit entirely.
  _(src: Claude · while: retro on the 2026-10-01 failed-run sweep, #4242)_
- **`auditLedger()` could warn on an entry with `SHA: n/a` and no `COVERS:`.** That shape closes no
  incident in the scan, so the entry's own failing runs stay "unlearned" — the backfill-sweep entry of
  2026-09-30 left `decfc83` open that way. Advisory warning, not a failure.
  _(src: Claude · while: retro on the 2026-10-01 failed-run sweep, #4242)_
- **A failed open-issue read makes the board sweep plan a Done move for every card.** `planReconcile`
  cannot tell "no open issues came back" from "every issue is closed", and the sweep's own specs use
  `openIssues: []` as shorthand for the second. The COLUMNS still come out right — `syncIssue`
  re-reads each issue before it writes — so the cost is bounded to ~one `item-edit` per board item
  on a quiet hour, with `isRateLimitExhausted`'s abort as the backstop. Deliberately NOT guarded
  when found: a refusal in the pure function would have meant rewriting four just-merged specs to
  protect against a self-correcting cost. The honest fix is in `reconcileBoard`, which is the layer
  that knows a READ happened — a sentinel (`null` for "not read") rather than an empty list.
  _(src: Claude · while: #4393 slice 1 hardening, reviewing the landed sweep)_
- **A `gh project` failure outside the two classified ones is still a raw stack trace.** `ghProject`
  explains gh's masked owner failure (#3914) and an exhausted quota (#4183); everything else —
  including `Could not resolve to a ProjectV2 with the number 2`, which is what a token WITHOUT
  Projects access says — reaches the log as a `child_process` trace with the useful sentence buried
  on line 5. The first line is honest, so this is log ergonomics, not a wrong answer: one more
  classifier naming "this token cannot see the project — it needs `PROJECTS_PAT`, not the App
  token". _(src: Claude · while: #4393 slice 1, smoking `projects-reconcile.mjs --dry-run` locally)_
- **`Projects v2 setup` is not on the repair lane's watched-workflow list**, so its reds are silent.
  Its 2026-09-30 backfill drained the whole GraphQL hour and failed; nothing filed, and the incident
  was diagnosed from #4183 — a `sync project status` bystander that failed on the drain eight minutes
  later. Add the workflow name to `moneypenny-repair.yml`'s `workflow_run.workflows` list. A workflow
  file, so Eric's merge. _(src: Claude · while: repairing #4183)_
- ~~**A skipped board sync has no scheduled catch-up.**~~ **Closed by #4402** —
  `projects-reconcile.mjs` is that sweep; the hourly cron that fires it is #4393 slice 2.
  `projects-sync.mjs` is eventually consistent by
  design (an issue re-syncs on its next event), but an issue whose LAST event lost its sync stays
  stale, and `projects-backfill.mjs` is `workflow_dispatch`-only. A nightly backfill would close the
  gap now that a sweep costs ~1 `item-list` page instead of one per issue (#4183). A workflow file,
  so Eric's merge. _(src: Claude · while: repairing #4183)_
- **Moneypenny's `Position:` line may read the wrong one of a member's own desks.** A member who
  owns two accounts gets `resolveOwnerIds(email)[0]` (`dashboard-access.ts:98`), while the ticket
  may be on another owned `?desk=`. Own data only, so honesty, not leakage. Honor `?desk=` when it
  is in `resolveOwnedIds`. Unproven: no multi-desk repro yet. _(src: Claude · while: #2224 shape 3
  red-team, H3)_
- **Nobody is told their Council line got a reply.** Replies (#5097) render only under the line on
  Activity → The Council; the member's own line card on the Overview (`council-line-card.tsx`)
  says nothing when someone answers. A "2 replies to your line ›" link there closes the loop an
  argument needs. Eric's pick note also said "the trading section": the Trade page for a symbol
  could show the week's lines tagged with that symbol's play, replies included. _(src: Claude ·
  while: #5097)_
- **NYSE Day Trader's Alpaca keys are rejected** — prod logs `NYSE Day Trader: unauthorized` on
  every boot since #4159, so that bot gets no fill updates until its keys are rotated (a credential
  step, Eric's). The 2026-09-30 outage was this rejection looping. _(src: Claude · while: #4159)_
- **The board's `/events` stream sends no heartbeat.** `streamBoardPatches`
  (`src/server/board-patch-routes.ts`) writes only on a patch, so with the market closed a stream
  whose client vanished is never noticed; `desk-events-route.ts` already pings every
  `HEARTBEAT_MS`. Mirror it plus a fake-timer spec. Latent, not an outage cause; #4143 doubled the
  streams per page (the league card). _(src: Claude · while: root-causing the 2026-09-30 outage)_
- **The Profile screenshot fixture crashes on Milestones and Feedback.** `scripts/shoot/accounts-fixture.mjs`
  stubs the book's endpoints but not the viewer-level sections', so `/app/accounts?section=milestones`
  renders "Something went wrong" ("Cannot read properties of undefined (reading 'length')") on `main`
  as well. Trade's fixture had the same class of gap (an unstubbed `/api/research`), fixed in #4143.
  First step, about 20 minutes: log the `/api/*` paths the section requests, then stub each with an
  honest empty payload. _(src: Claude · while: shooting the tower column, #3977)_
- **Dependabot will offer `mermaid` 12 again.** `scripts/mermaid-lint.mjs` pins `mermaid` to
  github.com's renderer (11.17.2) on purpose, and #4025 bumped it to 12, so the lint was checking
  against the wrong version until the pin was restored. An `ignore` rule for `mermaid` majors in
  `.github/dependabot.yml` stops the re-offer. That file is protected, so it goes on the platter.
  Until then, the dependency reviewer escalates majors rather than merging them.
  _(src: Claude · while: clearing the Dependabot backlog, #4053)_

- **Backfill IV history so position guidance can grade "high" in weeks, not a year.** Daily IV
  recording went live 2026-09-25 (#3742, #3746). But IV rank (`src/research/iv-rank.ts`) needs a
  full, continuous 365-day window, so until ~2027-09 every covered-call or put write stays capped at
  medium (#3729). The question is whether Alpaca serves historical option prices for CRWV back to
  its 2025 listing. If it does, a one-off script could solve a ~30-day at-the-money IV per past
  trading day, with the same tenor and solver the recorder uses, and seed the series. First check,
  about 30 minutes: request one past date's CRWV option bars and see whether they come back, and
  whether both sides are there or only a close (a close solved against a later spot is a fabricated
  IV). _(src: Claude · while: interrogating the position guidance plan, #3729)_
- **"GraphQL is blocked from interactive Claude Code sessions" is false — sweep the claim out of the
  Projects scripts.** It is asserted in `projects.mjs`, `projects-setup.mjs`,
  `projects-backfill.mjs` and `projects.spec.ts`, and it is why three Projects v2 PRs shipped with
  their real IO unverified ("the first `workflow_dispatch` run is the test"). Disproved live while
  repairing #3914: `gh api graphql -f query='query{viewer{login}}'` returns `skynet-envoy[bot]`, and
  `gh project list --owner ejclark` exits 0. What is actually blocked is narrower — the App token
  cannot *see* a personal-account project, so the list comes back empty. The fix is a corrected
  sentence in all four places plus a note on how far a session CAN verify Projects work locally
  (owner-lookup and field reads with a PAT; writes still want the workflow). #3914's header block is
  the corrected version to copy. _(src: Claude · while: root-causing the `unknown owner type`
  sync failure, 2026-09-28)_
- **A Ghost of Yōtei lore layer, translated to mechanics** — Eric wants its "vibes" in the
  app's delightfulness. Translate, never copy: the guiding wind → a motion cue that points at the
  next action (the next rung's door, the next slice); sumi-e ink → the hand-drawn look on GitHub
  (already the sketch register) and SVG ink edges on in-app diagrams; Kurosawa mode → a
  monochrome high-contrast theme that is colourblind-native by construction (the standing reader
  is red/green colourblind); petals and leaves → the fanfare budget on wins. The brand objection
  to settle first, written down before any build: `BRAND.md` sanctions exactly one warm palette
  (the Eye of Sauron); vermilion would be a second, so this is a *placed* lore layer (the mixed
  multiverse is sanctioned) with its palette decided in `BRAND.md`, never a drift. Judged first on
  a Claude Design canvas as 3–5 named shapes on a candidate surface; the placed one ships through
  the forge roster. _(src: Eric ("Ghost of Yotei vibes… theming the mermaid diagrams could be
  amazing", 2026-09-26) · while: the Mermaid handoff)_
- **The ceiling for visual charts, by surface** — GitHub: Mermaid with no theme, the hand-drawn
  look is the richest register, and anything richer is a still image (≤100KB) rendered by the
  app. The app: three.js is already in the tree (`src/three`), so a three.js chart is a piece for
  the forge roster (`/vision` → art-director → piece-wright → set-dresser), with two house limits:
  a chart a member *decides* on stays 2D and honest (perspective on a P/L curve implies something
  false), 3D is for atmosphere and lore surfaces; and mobile-first on trading surfaces. A Claude
  Design artboard can run WebGL (the canvas's live-render board proved a 3.5 MB script loads), so
  a showcase effect can be judged on the canvas before any code. _(src: Eric ("is it possible to
  get to babylon/three.js detailed charts? jw what the upper limit", 2026-09-26) · while: the
  Mermaid handoff)_
- **In-app Mermaid theming rides the first placed member diagram** — a theme is impossible on
  GitHub and free in the app once the in-app renderer (#3748 slice 7a) exists; 7a is held until
  fork 5 on the shape-inventory canvas places the first member diagram (the Wheel, a bot's pass,
  the unlock map). The Yōtei ink register is a candidate theme for that renderer. _(src: Claude ·
  while: the same)_
- **The design → code handoff contract can be a diagram** — `docs/HANDOFFS.md` moves artboards;
  Mermaid is the shared representation both a canvas and a diff read losslessly, for structure and
  behaviour (never look). A design session emits the `sequenceDiagram` or `stateDiagram-v2`
  beside the board and the build lane reads it as the spec, checked by #3748 slices 8–9; the
  storybook under `docs/architecture/` is the round trip back. First test, named by Eric an hour
  later ("I could use claude design to improve the mermaid feedback… mind blown"): a canvas that
  renders 3–5 named shapes of one PR's story side by side (delta flowchart, sequence with
  before/after notes, state machine) for him to react to by eye; the pick comes back as Mermaid
  text into `docs/PICTURES.md` and the pinned lint proves it renders. The picture grammar's own
  taste forks get judged on a canvas instead of a PR. **First test passed** (2026-09-26): the
  round-3 Claude Design session returned Mermaid sources, thirteen rules, two colour snippets and
  renderer facts as text, and they landed as plan #3786 slices 1–5 in under two hours; the live
  probes on #3778 are the round trip back. What stays open is the taste half (ink mode, the second
  layer of detail), judged by Eric on the probe. _(src: Eric ("code through design, and
  design in the code", 2026-09-26) · while: #3760)_
- **In-app engagement signal for explainers** — the member surface has no telemetry at all, so a
  diagram shipped to `/research`, the trading course or a bot's decisions page has no falsifier.
  The minimal instrument: which explainers get opened and for how long, aggregate only (inside the
  invite gate, never per member), surfaced in the secretary digest beside the landing meter. The
  yellow-hat half of every 7b learning loop. _(src: Eric ("the end customers of our web app… learning
  loops", 2026-09-25) · while: #3748 slice 7)_
- **Render Mermaid exactly as github.com does** — the GitHub-version probe fetched GitHub's own
  viewscreen render shell and bundle and drove them locally; the same trick would give the lint a
  render tier that catches what `parse()` cannot (an unknown shape, a missing icon) with GitHub's
  exact renderer. _(src: Claude · while: the 2026-09-25 GitHub-version probe)_

- **Render Mermaid inside the app** — `/research` (`src/server/research-service.ts`, `marked`) and the
  architecture storybook show diagrams as code blocks in-app; first candidate is static SVG rendered
  by the existing Playwright harness at build time, never a client-side mermaid bundle on a member
  surface. _(src: Claude · while: the Mermaid program, #3748)_
- **A quarterly `info` canary** for GitHub's deployed Mermaid version (a comment carrying a mermaid
  block with just `info` prints it); when it reports 12.x, decide on `layout: dagre` pins before
  ELK re-flows every diagram. _(src: Claude · while: #3748 — the pin in scripts/mermaid-lint.mjs)_
- **The vendored "Diagrams first" output-style line** (`docs/vendor/claude-code/output-styles.md`
  L66-81) into `.claude/output-styles/orient.md`: an in-session explanation of code or flow opens with a diagram. Eric
  put AI→human chat in scope (2026-09-25); judge on a week of replies. _(src: Claude · while: #3748)_
- **Digest picture slot** — shipped advisory (#3748 slice 7c: `digest-scan --pictures`); a generated
  `kanban` of the ready queue stays the candidate for a second slot. _(src: Claude · while: #3748)_
- **Prose-in-cells** — the table-as-media rule lets a paragraph in a cell pass as a picture (#3735,
  243 words above the fold); an advisory cell-length note in `checkbody`. _(src: Claude · while: the
  2026-09-25 PR census)_
- **`ship.sh verifybody <pr>`** — re-fetch the stored body, fail on a mangled embed or a missing fold;
  3 of 9 screenshot PRs in the census had an HTML-escaped `<img>` as their opening frame. Promoted
  from L1213. _(src: Claude · while: the 2026-09-25 PR census)_
- **The GitHub-attachment probe** (L1242) is still the real fix for those mangled frames. _(src:
  Claude · while: the census)_
- **Landing-meter columns for engagement** — `comms-scan` learns diagram type / nodes / look, and the
  digest gains Eric's comments and reactions per PR, so "did a richer picture engage more" gets a
  number (his stated alignment signal). _(src: Eric ("stronger engagement is an indicator that we are
  aligned", 2026-09-25) · while: #3748)_

- **Prove a playbook does what its card says, with the retired Collections probe harness.** The
  control-tape method (run on a hand-built tape, re-run with one input neutralised, keep only the
  behaviour that disappears) was Collections' strongest idea and outlived the page. Aimed at a
  tactical playbook, it becomes a behaviour spec: e.g. HC-SAURON's `sentiment-claim` tactic should buy
  into sentiment ≤ −0.5 and NOT on the flattened control. Pairs with #3596's rule trace (a live
  check) as the offline check. Restore `probe-tape.ts` from history rather than rebuild it; see
  `docs/PATTERNS.md` → *discovery*. _(src: Claude · while: 2026-09-23 Collections teardown, #3623)_

- The Barad-dûr 3D landmark (`shell/landmark-hero.tsx`, on a bot's Accounts > Overview) takes up a
  lot of vertical real estate above the fold and disrupts the page's flow — Eric likes the piece
  and wants to keep it, but wants it relocated to something smaller/collapsed (a corner thumbnail,
  a toggle-to-expand panel) rather than removed. Explicitly not the current priority: "it is an
  idea that has merit to chase down but requires time and dedication to finish." Worth an IA pass
  (candidate for `art-director`/`telestrator` once picked up) rather than a quick resize — the
  piece's own dials and camera framing are tuned for the current footprint. _(src: Eric · while:
  2026-09-22 account-page feedback batch, alongside the default-account/booked-P&L/dead-link fixes)_

- `scripts/shoot/straddle.mjs` has been broken on `origin/main` (confirmed pre-existing, not caused
  by this change) since at least the #3407-era ticket-field rename: it fills `ticket.getByLabel(
  "Underlying")`, but `OptionGate`'s own symbol field has been labeled "Symbol" since `SymbolField`
  shipped — `trade.mjs`'s own equivalent scenes use `getByLabel("Symbol")`/`getByRole("region", ...)
  .getByLabel("Underlying")` correctly for the multi-leg builder, never for this single-leg ticket.
  30s timeout on every run; `npm run shoot:trade` covers the same straddle view fine, so this is
  dead weight until fixed or retired. _(src: Claude · while: relocating `.exp-tabs` onto the chain
  header, 2026-09-21 — verifying `npm run shoot:straddle` still ran)_

- The Atlanta Fed's `GDPTrackingModelDataAndForecasts.xlsx` `ContribArchives` sheet — the per-vintage
  archive the whole housing-starts nowcast "ladder" finding was built from — has not extended past
  2026-07-28 as of 2026-09-18, seven weeks stale, while the same workbook's live `Contributions`/
  `ChangeInContributions` sheets keep updating daily. `housing-starts-10-20`'s own
  `FT-housing-starts-10-20-1` scores by 2026-10-23 against this same archive; if it's still stale
  then, that close-out will need the same live-sheet workaround this one used (6-category split
  only, no separate Equipment/IP/Structures). Also worth checking whether the media path move
  (`/-/media/documents/...` → `/-/media/Project/Atlanta/FRBA/Documents/...`, discovered this
  session) broke an automated re-fetch somewhere upstream. _(src: Claude · while:
  housing-starts-2026-09-17 close-out)_
  **Update, `construction-spending-2026-10-01` close-out, 2026-10-05:** still frozen at 2026-07-28,
  now **ten weeks** stale — confirmed across two independent close-outs seven weeks apart, so this
  is a standing property of the data source, not a transient gap. The media path moved a **second**
  time (`cqer/researchcq/gdpnow/` → `research-and-data/data/gdpnow/`, found via the current
  `/cqer/research/gdpnow` landing page's own link list) — two moves in five weeks. One finding that
  resolves half the housing-starts gap: the same workbook's **`ContribHistory`** sheet (singular,
  "Evolution of component contributions ... for 2026q3," distinct from the 6-category
  `Contributions`/`ChangeInContributions` the prior session used) is live, non-archived, and keeps
  the full 8-way split — Equipment, Intellectual Property Products and Structures stay separate
  columns. It only covers the *current* nowcast quarter (reset each quarter), so it does not help a
  cross-quarter archive query, but it removes the "6-category only" caveat for any live-quarter
  forward test — `housing-starts-10-20`'s `FT-…-10-20-1` should read `ContribHistory` directly
  instead of falling back to the coarser sheet if `ContribArchives` is still stale on 2026-10-23.
  _(src: Claude · while: construction-spending-2026-10-01 close-out)_
- `quote-header` and the option chain fetch the underlying price independently; consolidate once
  the chain route is reshaped (Phase 0 tasks #11-13). _(src: Claude · while: quote-header review,
  #2017)_
- Decide the app/src ↔ root src/domain boundary rule: symbol-field.tsx is the first app import of
  root code (the ticker directory, pure data); app/src/live/*.ts hand-duplicates API shapes
  instead. Shared package, path alias, or keep duplicating? _(src: Claude · while: slice 8a symbol
  autocomplete)_

### Prior research/summaries needed re-verification against source 3+ times in one execution pass

Building the meta-orchestrator plan's slices, the same pattern recurred: a documented or
agent-summarized description of a mechanism (envelope-scan's branch scoping, `ship.sh platter`'s
auto-merge behavior, `doc-rot-scan.mjs`'s advisory status) turned out subtly incomplete or wrong once
the actual source was read — each time caught before shipping, none after. Not a new problem to fix,
but a reinforced discipline worth naming: treat a research summary as a lead, not ground truth,
especially before touching anything CI/merge-gating-shaped. Surfaced by `/governor`'s own new
cycle-close retro line's sibling discipline in `/work-issues` and this plan's demonstrated pass.
_(src: Claude · while: executing the meta-orchestrator plan's slices A–D, 2026-09-08)_

### TOKEN-EFFICIENCY.md's "Follow-up slices" list goes stale the moment a slice ships

Slice 6 (repetition miner → `/charter` pipeline) was already built (`scripts/
config-audit-intent-clusters.mjs`) but the doc's slice list still read as open — nothing currently
checks a shipped slice off against its closing PR. `scripts/plan-closure-scan.mjs` already does the
analogous thing for issues (flags a merged branch referencing an issue with no `Closes #N`); a
similar check for a doc's own numbered "follow-up slices" list could catch this class generally, not
just for this one doc.
_(src: Claude · while: executing the meta-orchestrator plan's slices A–D, 2026-09-08)_

### Eric's own brainstorming mid-session is a journaling pattern worth documenting

Riffing/thinking-out-loud mid-session (the GitHub-Projects/event-bus/developer-mode riff banked in
#1977 is the first instance) produced real durable reasoning — feeds into plans, is worth
`/journey`-ing once it produces an actual claim → challenge → resolution exchange. Worth exploring
whether this deserves a standing habit (when to trigger `/journey` vs. a captured-idea issue) rather
than leaving it to whichever session happens to notice.
_(src: Eric · while: the meta-orchestrator audit session, 2026-09-08)_

### Promote the "Raw idea, verbatim" issue-capture block to a real skill once it recurs

The block invented for #1977 (documented in `docs/ISSUES.md`) digests a raw brain dump into
something interrogatable — occurrence #1. Per the rule of three (`docs/COACHES.md`), don't build a
dedicated capture skill/agent yet; promote it once this shape has recurred two more times.
_(src: Eric · while: the meta-orchestrator audit session, 2026-09-08)_

### Widen the repetition-miner slice to catch main-session delegation, not just recurring task shapes

`docs/process/TOKEN-EFFICIENCY.md` follow-up slice 6 (repetition miner → `/charter` pipeline) mines
`data/duel-log.jsonl` for recurring uncodified task shapes. It should also answer a narrower,
unmeasured question: after a heavy-tier main session (Opus/Fable) sequences work into pieces, does
it actually delegate the mechanical pieces to `Agent`/`Workflow` (sonnet-floor per `COMPUTE.md`),
or do the mechanical follow-through inline at its own tier? `config-audit.mjs` only enforces model
floors on subagent frontmatter — it has no signal on main-session behavior, and the duel-log's
`fanout.agent` field is a task label, not the agent-type, so it can't answer this today either. Any
miner built for slice 6 should carry a `fanout.agent`-type field (or equivalent) so this becomes
checkable, not just suspected.
_(src: Claude · while: answering whether Fable-sequenced work should hand off to cheaper models,
2026-09-06)_

### Multi-leg execution — the live 401 gate, and 401 finally earnable

#1671 shipped everything a spread and a zero-DTE order can be gated and taught on without a real
broker call: the catalog (401/501), the curriculum, the rail, the nav's Spread instrument, the
builder's relocation to 401's ticket body, and the zero-DTE gate at option review/submit (#1870,
#1891, #1899). What's left, explicitly out of #1671's own scope ("multi-leg execution stays its own
issue"): the actual `mleg` broker submission in `draft-order-route.ts`'s `submit` (today it
honestly refuses — "no broker call exists yet"), re-deriving the verdict from a fresh account read
the way `option-trade-service.ts` already does for single-leg (the file's own header comment flags
this exact trap for whoever wires it), and only then does 401 become earnable by a real fill — the
rail will keep showing it as "open but never earned" until this lands. Needs real design: which
broker endpoint, margin/collateral computation for a defined-risk spread, how a partial fill across
legs is handled. _(src: Claude · while: shipping #1671 slice 2, 2026-09-06)_

### Fog of war as a reveal mechanic — codified 2026-09-06 → [`FOG-OF-WAR.md`](FOG-OF-WAR.md)

From the 2026-09-05 five-option progressive-reveal exercise on the trade ticket (spotlight · rail
· chapters · fog of war · solo): locked items stay on the board as silhouettes — shape and code,
no words — and sharpen when the step before them completes. Eric picked the rail for the ticket
(#1461) and named fog of war as the other pattern he liked, "just not here/now." Keep it for a
surface where the carrot matters more than the calm — a bot roster, a playbook store, a district
of the tower. The rendered treatment lives in the v1 version of the
[Rail Over the Form](https://claude.ai/code/artifact/fb30db30-cb21-45d7-a338-a5bc39330723) page.
_(src: Eric · while: choosing the trade ticket's reveal treatment, 2026-09-05)_

### Debug after-hours order staging without waiting for the market to open

Tony reported staging a trade after hours that executed as soon as the market opened — that's
observable behavior Sauron's autonomous trading logic could plausibly be driven through directly
(replay/trigger the same code path deliberately), rather than waiting for a live after-hours →
open window to reproduce. Couldn't find an existing tracked issue this maps to (searched issues for
"after hours"/"market open"/"Tony" — no hits) — worth confirming with Eric which bug this is meant
to help debug before building anything, since the technique is only useful attached to a real
target.
_(src: Eric · while: settings-nav session, 2026-09-04)_

### Merge root and `app/` into one npm workspace

Two npm trees means two `npm ci` calls in the `verify` CI job (root + `app/`) and, before today's
cache fix, one of them silently re-fetching from the network on almost every run. An npm workspace
(one lockfile, one install) would remove the second invocation entirely instead of just caching it
correctly — but it's a real migration: build tooling, the Dockerfile, and every CI job that installs
either tree would need re-checking, not a same-session fix.
_(src: Claude · while: retro on the CI verify job's ~7.5-minute install, 2026-09-04)_

### Screenshots in Moneypenny's rail

The 2026-09-03 handoff retired the feedback form and coach box (`app/src/shell/feedback-door.tsx`
et al.) in favour of the Moneypenny right rail, which files through the same lane but has no
attachment control — so the #1020 ability to hand the coach up to three screenshots with a filing
went with the form. The server side (`parseImages`, `sanitizeImages`, the `images` field on both
endpoints) is intact; the rail's composer needs a paste/drop affordance that rides the opening note.
_(src: Claude · while: building the Moneypenny rail, 2026-09-03)_


### `comment-bloat-scan.mjs` can't yet tell WHY from narration, only "cites a ticket"

Found while running the scanner's first real pass (docs/LESSONS.md, 2026-08-30 comment-bloat entry):
most of the 195 flagged lines were legitimate JSDoc field docs with a harmless `(#N)` citation riding
along, not narration worth deleting — the correct fix was almost always "strip the citation, keep the
doc," never a blanket delete. A future drill (and any athlete recruited on the rule-of-three) needs
that distinction built in — e.g. treat a citation embedded mid-sentence as probably load-bearing prose
and a citation that's the *entire* justification ("// Collections (2026-08-26, #588): ...") as the
real narration case — rather than routing every flagged line through the same judgment call by hand.
_(src: Claude · while: comment-bloat DX audit, 2026-08-30)_

**Shipped (#7950, 2026-11-25):** the scanner now reads whole comments and flags one only when a
citation or caller is its entire content; the count went from 2065 lines to 1 comment.

### `repair-watchlist-scan.mjs`'s path fallback can mask a real name-drift

Found while renaming the Moneypenny-branded workflows (#968): the scanner treats a workflow as
"in the watch list" if EITHER its name OR its file path appears in `moneypenny-repair.yml`'s
`workflow_run.workflows` array. The path form exists only for the genuinely-unparseable case (a
broken workflow file that GitHub names after its path instead) — but for a file that parses fine,
listing its path is a coincidental safety net the scanner never meant to rely on, and it silently
hid the fact that the *name* entry was stale during this exact rename. Not fixed here (this PR's
own rename corrected the name strings directly, so nothing depends on the gap right now) — worth a
narrower check that only accepts the path form as a fallback, never as an alternate to a fresh name.
_(src: Claude · while: renaming Moneypenny Events/Repair for GitHub's own UI, 2026-08-30)_

### `mcp__github__issue_read` silently sanitizes markup it displays back

While retrofitting the `Needs from you` callout onto issues #915/#894/#666, the tool's own read-back
showed `<details>`/`<summary>` and the `> [!IMPORTANT]` callout as if they'd been stripped — but a
raw REST `GET` on the same issue proved they were stored correctly. The MCP tool sanitizes its own
display output; it never touched GitHub's data. Cheap trap for a future session: don't judge an
issue's fold/callout by this tool's read-back — verify with a raw REST call (or the web UI) when it
matters, same discipline as the already-documented "GitHub MCP write tools strip `<details>`" trap
for PR bodies (`docs/LESSONS.md`, 2026-08-25) — this is the read-side sibling of that bug, worth a
`/retro` pass to confirm scope and pick a permanent fix.
_(src: Claude · while: retrofitting the Needs-from-you callout onto #915/#894/#666, 2026-08-30)_

### The CI medic can be cancelled before it files

The 2026-08-22 `gh --json` failure produced a medic run that was **cancelled** by the next push's
medic run (concurrency group is per watched-workflow name, `cancel-in-progress: false` — but the
queued run was superseded). A failure that never gets filed is the exact silence the lane exists to
break. Options: key the concurrency group by the failed run id rather than the workflow name, or
have the medic re-scan recent failed runs on each firing rather than only the one that woke it.
_(src: Claude · while: fixing the postmaster's gh field name)_

### Scripted file edits need an anchor-order assertion

`s[:start] + s[end:]` silently duplicates a region when `end < start`, which is what took the
postmaster down on 2026-08-22 (the anchor matched an earlier, identical step shape). Any scripted
edit that computes two offsets should assert their order, and any workflow edit should be diffed
against the last-good file before it is pushed — `git diff <last-good-sha> -- <file>` showed the
duplication instantly once someone looked. _(src: Claude · while: fixing the outage it caused)_

### `/add` should refuse a display name another account already uses
#6077 gave the profile rename a name-collision refusal (display name or slug, `nameTaken` in
`account-service.ts`), but `addParticipant` still checks only the derived id. If Ann renames
herself "Joe", a later member adding "Joe" gets the free id `human-joe` and the board shows two
Joes. Reuse the same check on the add path. _(src: Claude · while: #6077 rename-guard fix)_

### A party campaign needs a reference its author's title can't collide on
Member campaign ids are slugs of the title, unique per author only, and a house id wins
(`readableCampaign` in `src/server/campaign-questions-api.ts`). Since #6949 slice 6 made every
saved campaign the party's, two members titling a campaign "AI plays", or a member titling one
"Energy for AI" (a house id), means a question asked in it by id lands in the other one. No
screen exists yet, so nobody can hit it; before #6948's screen ships, give the party view an
author-scoped reference that never exposes the member key (a hash of the scope), and accept it on
`ask` and `questions`. _(src: Claude · while: #6949 slice 6, a spec fixture titled "Energy for AI")_

### Boot-time quarantine for a store row that collides with the roster
The owner-link PR (#466) closed the write-time hole (`addParticipant` now refuses an id already
claimed by an env-configured account), but a row written *before* that fix shipped — none should
exist, since this deployment never ran the vulnerable code — would still resolve trades onto the
roster account's real credentials, since `resolveOwnerId`/`findParticipant` don't re-check at
boot. Cheap defense-in-depth: at startup, flag any store id that collides with `envRoster` and
refuse to serve it rather than trusting the write-time guard alone. _(src: Claude · while: #466
owner-link security review, red-team verification pass, 2026-08-21)_

### Intent-vs-outcome scoring → per-strategy confidence ratings
Hardcore research mode now records a forward `expectation` on every intent (alongside `strategy`),
and the durable activity ledger records what actually happened. Join them: score each closed trade's
outcome against its stated expectation, aggregate per strategy tag, and the confidence ratings Eric
named as the goal ("build confidence ratings … that drive larger profit margins") fall out — the
ratings then gate sizing (small while unproven, scaling with demonstrated edge). The data collection
side ships with hardcore mode; this is the read side. _(src: Eric ("this will enable us to build
confidence ratings in the future") · while: hardcore research mode build, 2026-08-20)_

### In-app "what's new" member feed built from PR pictures
Extract `## The picture` + Summary from `main`'s squash bodies into a member-facing changelog route —
the engagement flywheel (non-technical friends following along) and the first real consumer of the
Machine-context tier. A taste surface: needs a plan draft and Eric's flip, never smuggled into a
process PR. _(src: Claude · while: hat-team comms research, 2026-08-20)_

### Eric-comment reaction-capture lane (postmaster, second wave)
Route Eric's PR/issue comments through the act/park/profile/question classifier via a postmaster lane
(`issue_comment` from OWNER — real-identity events do fire webhooks; emoji reactions don't, so those
poll on the digest tick instead). Highest-grade landing signal there is; build after the checkbody
gate + digest delivery prove out. Workflow-file carve-out. _(src: Claude · while: hat-team comms
research, 2026-08-20)_

### Digest picture slot — ratchet in only after the digest loop is proven live
**Shipped advisory (#3748 slice 7c):** the template slot and `digest-scan --pictures` exist; `--validate`
prints "ratchet due" once 2 digests carry it, and that PR adds `## The picture` to `digest-scan`
REQUIRED_SECTIONS. The digest picture = `## The picture` blocks harvested from squash bodies via
local git log. _(src: Claude · while: hat-team comms research, 2026-08-20)_

### Long-session journey nudge from duel-log telemetry
Teach `scripts/duel-log.mjs` (or the postmaster audit) a heuristic: a session with many turns and no
code diff is a journey candidate — nudge, never auto-write. Complements the orient-time trigger that
shipped with the comms-research PR. _(src: Claude · while: hat-team comms research, 2026-08-20)_

### IDEAS.md entries have the same wall-of-text disease as Summary bullets had
This file says "one or two lines — enough to reconstruct intent"; recent entries run 10+. Same cure
family as the ≤120-char bullet gate — but measure first whether long entries actually hurt retrieval
before gating a capture surface (the journey lesson: never tax the habit). _(src: Claude · while:
hat-team comms research, 2026-08-20)_

### Options-mechanics event kinds — OPEX, quad witching, VIX expiration, holidays
The `/research` shelf's event horizon renders the curated feed (folded from the old `/calendar`
view, 2026-08-25); the mechanical dates options traders also watch are
all rule-computable offline: monthly OPEX = 3rd Friday (holiday → prior Thursday), quad witching =
Mar/Jun/Sep/Dec subset, VIX expiration = the Wednesday 30 days before the *next* monthly OPEX, NYSE
holidays/early closes published 3 years out. A pure `expiration-calendar.ts` generator (verifiable
against Cboe's annual PDF) would feed these in as new `EventKind`s — which also means extending
`event-scan.mjs --validate`'s kind/source rules, so it's a domain slice, not a view tweak. Known
edge case worth a unit test: Juneteenth (obs) Fri 2027-06-18 collides with June quad witching →
expiration moves to Thu 2027-06-17. Also cheap to seed from published schedules: NFP (first-Friday
rule breaks 3× in 2026 — use the BLS schedule), PPI, PCE; BLS offers no-key iCal feeds as a later
refresh path. _(src: Claude · while: calendar-view integration research, 2026-08-16)_

### Google Finance as an A2A research source — analyst data now, Ask-AI interrogation next
Google Finance's beta surfaces per-symbol analyst ratings, 12-month price targets, and an
AI panel ("Ask AI", Deep Search, auto-generated insights). Eric's read: prompting Google's
finance-grounded AI agent-to-agent has a very high value ceiling. **Spike findings (2026-08-15):**
(1) the analyst block is server-rendered and reachable **unauthenticated** — plain curl through
the egress proxy returned CRWV's full panel (24 analysts, Buy 17/Hold 6/Sell 1, targets
$74/$136.48/$176) with no Google login, so v1 needs none of Eric's credentials; (2) the Ask-AI
textarea exists signed-out but needs a JS browser — blocked in this container by a
Chromium↔egress-proxy TLS wrinkle (curl works; Chromium gets ERR_CONNECTION_RESET; NSS trust
per /root/.ccr/README.md is the likely fix), solvable config not concept-failure; (3) HTML
parsing is brittle — build with the loud-failure discipline (confirm-print-dates precedent).
**Build sequence:** ① a new `analyst-scan` instrument under scripts/research — curl+parse for
ratings/targets per symbol, feeding event-ledger pulse checks and the adjacency sweep (also a
second confirmation source for print dates); ② fix headless-browser proxy trust; ③ the A2A
skill — structured question templates into Ask-AI, answers white-team-validated against Alpaca's
official API (the app's existing data seam) before any ledger cites them; ④ only if signed-out
AI proves limited: revisit authed access — **flagged trade-off, Eric's call**: an agent driving
his logged-in Google session is credential-adjacent (irreversible class), and v1 deliberately
avoids it. _(src: Eric ("A2A style process… my gut tells me this has a very high ceiling") ·
while: post-enablement, 2026-08-15)_

### The fill window is 15 orders — History and Analysis are honest but shallow
The desk reconstructs round trips from `getRecentOrders(limit=15)`, which is the entire fill window
we hold. The views say so out loud (`truncated` → "history begins mid-trade"), but an active account
blows through 15 orders in days, and the trade-analysis stats are only as good as the window behind
them. Two moves: pull deeper (~200) on the desk tabs only, or record fills durably as they stream
through `trade_updates` — the second doubles as the per-fill ledger the metrics-layer plan's Tier 2
is blocked on, and as the entry record `plans/trade-insights-loop.md` wants at close. _(src: Claude ·
while: building the player desk's History/Analysis tabs, 2026-08-13)_

### Limit orders as the educational default on the desk ticket
The desk ticket is market-only. Every "how not to get hurt" lesson in options and equities starts
with *don't send a naked market order into a thin book* — so the teaching-correct default may be a
limit price pre-filled at the mark, with market as the deliberate opt-out. Small UI change, real
pedagogy, and it makes the review screen's "estimates" caveat mostly disappear. Needs a taste call
from Eric before building. _(src: Claude · while: building the desk order ticket, 2026-08-13)_

### Position-detail drill-down — one symbol's whole story on one page
Today a symbol's data is split: the lot sits on Active, its closed history sits on History, its
per-symbol stats sit on Analysis. Every serious platform has a per-position page that assembles all
three plus the entry thesis (which, for bots, we already record in the decision audit trail). This
is the natural next tab once the fill window deepens. _(src: Claude · while: building the player
desk, 2026-08-13)_

### confirm-print-dates source reliability — Nasdaq's calendar API can block the proxy wholesale
`npm run confirm:print-dates` (src/scripts/confirm-print-dates.ts) automates the manual step done
by hand for NVDA (PR #309): cross-references `estimate` calendar entries against Nasdaq's public
earnings-calendar endpoint and opens an auto-mergeable PR for any hit. Built + shipped 2026-08-12,
but its first live run found the source **completely blocked** (every date fetch 503'd from this
environment's egress) — hardened to fail loudly (exit 2, distinct from "checked, found nothing")
rather than silently no-op, but the underlying reliability gap is real and unresolved. Worth: (a)
a fallback source (a second calendar API, or SEC EDGAR's own pre-announcement filings where they
exist) so one source's block doesn't fully starve confirmation, and (b) deciding whether/how to
schedule this as a recurring Routine — a separate yes/no from building the tool itself. _(src:
Claude · while: closing the "research → automatically applied" gap Eric asked about, 2026-08-12)_

### Research-instrument debt — fix earnings-cycle.mjs before its next sweep
The eight-symbol sweep's red teams caught three pipeline defects the instrument itself missed:
(1) no EDGAR acceptance-timestamp handling, so a **midday** 8-K (CRWV 2026-08-11) silently breaks
the after-close/D+1 reaction template; (2) the quarter-dedup can keep a pre-market 8-K or an
investor-day filing and drop real prints (corrupted MRVL's event list); (3) the forward-window
guard excludes the newest print on 5 of 8 tickers — hiding exactly the freshest out-of-sample
point. Fix the instrument first and let the next sweep be its test (open question #6 in
`plans/trade-playbooks.md`). _(src: Claude · while: eight-symbol sweep red-team, 2026-08-12)_

### Constraint-watch automation — a standing scan for the next binding AI constraint
Eric's research method (capital floods each successive AI bottleneck: chips → HBM → networking →
storage → energy) is now a written process: [`research/constraint-watch.md`](research/constraint-watch.md)
(the five-phase clock, false-positive guards, crowding census, tripwires). The natural next step
is a recurring scan — lead-time/earnings-language/shock-day signals checked on a cadence against
the method's tell list, plus the energy study's standing indicator dashboard
([`research/ai-energy-constraint.md`](research/ai-energy-constraint.md)) flagged into the
observatory. Open question #7 of the energy doc asks Eric whether to build it. _(src: Eric ("we
need to be pulling on all the threads… identify insights that have yet to be realized by the
market") · while: AI-energy constraint study, 2026-08-12)_

### Research lab — studies on the site, member-commissioned via the feedback funnel
Planned: [`plans/research-lab.md`](plans/research-lab.md) (draft, awaiting Eric). The `/research`
shelf renders `docs/research/*` in the house shell behind the invite gate; a `research` feedback
kind turns member topics into labelled issues that drive studies through the named sweep
workflow; published docs credit the requester. Eric intends a Claude-design iteration pass on the
reading experience later. _(src: Eric ("build a research lab on stock market opportunities for
everyone to benefit") · while: post-sweep, 2026-08-12)_

### Special-events calendar — own prints, peer prints, product releases
**→ Activated 2026-08-15:** built as the market-event calendar
([`plans/market-event-calendar.md`](plans/market-event-calendar.md) — `src/domain/market-events.ts`,
`scripts/event-scan.mjs`, the event-scan Routine). Kept here for the original framing.
A forward event calendar as a system component (the research instruments only look backward, and
next-print dates are cadence estimates). Track per symbol: its own confirmed earnings dates
(IR-sourced — the playbook plan's date-policy question), **peer prints** (measured to matter:
8/14 of MRVL's pre-print windows contain NVDA's print, supplying ~70% of the return — a playbook
blind to peer events misattributes its edge), product launches, and sector events (PJM auctions,
FERC dockets from the energy watch list). Feeds the playbook windows and the watch-indicators
dashboard. _(src: Eric ("are we tracking special events… NVDA benefits from other tech-adjacent
companies reporting strong AI usage") · while: post-sweep, 2026-08-12)_

### Sell-the-news study — is the pre-trade-and-fade pattern systematically exploitable?
Volume-driven media means events get pre-traded and faded on print. Build an instrument (same
discipline as earnings-cycle.mjs: controls, base rates, red team) measuring fade magnitude vs
coverage volume by event class, before any trade. The reaction-day fade validated on MSFT/GOOG
is this signal's best-evidenced special case — the study would test whether it generalizes to
non-earnings events. _(src: Eric · while: post-sweep, 2026-08-12)_

### Roadmap — Eric's stated build order after Sauron goes autonomous
Season one's premise is **Sauron trading autonomously**; everything below queues behind it.

1. **Sauron autonomous** *(top priority — the season-one premise)*. Readiness pack shipped, so the
   gate no longer pins him to observe. Remaining: credentials + roster + live mode, all Fly switches.
   **Open tension worth Eric's call:** Sauron only acts at sentiment extremes (±0.7) *confirmed by a
   momentum turn*, and sentiment is a lexical score — `(pos − neg) / total` over recent headlines,
   which averages toward the middle. On a flat book he can only BUY, and only on a genuine panic. He
   is therefore authentic but close to **inert**: a season could pass with a handful of trades. Four
   ways out, in ascending intrusiveness: accept rare-but-decisive (in character, quiet season) ·
   widen the universe so an extreme occurs *somewhere* · soften the thresholds (±0.4) · make the
   sentiment signal more responsive. This is a taste call about what season one should feel like.
2. **Browser interface for basic stock trades** — buy/sell equities through our UI, calling Alpaca
   to execute. Note this is also the substrate for play-tagging (see the metrics idea below): trades
   placed through our interface are attributable *for free*, which is the cheap answer to the
   strategy-detection problem.
3. **Sell cash-covered puts and covered calls** — the wheel's two legs. **Prerequisite:** the order
   path is equity-market-orders-only today (`OrderIntent.type: "market"`, no option legs), so this
   step is really "add options to the order path" first, UI second.
4. **Buy long puts and long calls** — directional options, building on step 3's option order path.
_(src: Eric · while: sequencing after the metrics plan — "enabling sauron to trade autonomously is
the top level importance as that's the premise of season one")_

### Two gate-design findings from the deploy doom loop (see LESSONS.md 2026-08-11)
- **A gate must never gate the path it measures.** The unlearned-incident gate counts failed `main`
  runs *and* ran inside the job whose failure it counts, so one red deploy fed itself into 28. Any
  metric-over-history gate needs a structural rule: it reports on the path it measures, it does not
  block it. Candidate mechanism — a `reporting-only` class of gate that prints and never exits 1, or
  moving the incident scan to a scheduled run rather than the test suite.
- **Nothing alerts on a red `main` after a green PR.** Auto-merge reports the PR check; the post-merge
  deploy failure is silent unless somebody looks. Three merges deep before Eric spotted it by eye.
  The cheapest fix is probably a notification on `main` failure, not another gate.
_(src: Claude · while: diagnosing three consecutive failed releases)_

### "Skipped ≠ passed" — audit every gate that can skip itself (see LESSONS.md 2026-08-14)
- A check that skips reports `skipped`, and **branch protection counts that as a pass**. So any gate
  with a conditional `if:` has a second, invisible failure mode next to "goes red": *quietly doesn't
  run, and reads as green*. `verify` sat in exactly that state for every draft-opened PR until the
  `ready_for_review` fix. The class question is what else inherits the shape — `pipeline.yml`'s
  docs-only skip path is the obvious next one to look at, and the deploy job's conditions after that.
- Candidate mechanism: a scheduled scan that reads the check runs on recently-merged commits and
  flags any required check whose conclusion was `skipped` at merge time. That measures the property
  we actually care about (*did the gate run on what shipped?*), which no in-CI gate can measure about
  itself — and it deliberately reports rather than blocks, per the doom-loop finding above.
- Worth pairing with a one-time confirmation that `verify` is in fact a **required** check in branch
  protection. The `types:` fix guarantees the run happens; only branch protection makes it block.
_(src: Claude · while: watching PR #322 merge with `verify: skipped`)_

### Probot as the postmaster's host — the identity is taken, the service is parked
Eric: *"a probot app seems like a superior later abstraction as the postmaster role, to manage logic
for githook events."* The proposal splits in two, and only one half was taken.

- **Taken now — the App *identity*.** GitHub's loop guard is scoped to `GITHUB_TOKEN`; the two
  documented escapes are an App installation token or a PAT. So the App cures the severance class
  outright, needs **no server**, and beats the PAT on every axis (no expiry, installation-scoped,
  acts as its own bot). Shipped as `actions/create-github-app-token@v3` in `postmaster.yml`.
- **Parked — the hosted *service*.** What it would buy: routing in TypeScript with no YAML shim,
  local webhook replay (`probot receive`) instead of push-to-test, and clean reactions to events
  Actions handles awkwardly (review threads, cross-repo, fine-grained comment routing).
- **What it would cost, honestly.** (1) It cannot run `claude-code-action`, so it would dispatch the
  Actions workflow anyway — a *front door*, not a replacement. (2) An always-on service we don't
  have today: if it's down, webhooks are dropped and redelivery is manual, where a failed workflow
  run stays visible and re-runnable in the Actions UI. (3) The original complaint — four workflows,
  482 lines — is already answered: one workflow, ~200 lines that are mostly comments.
- **Why "later" costs nothing.** `route(ctx, deps) → Intent[]` is pure and host-agnostic by
  construction, so migrating swaps `execute()`'s I/O layer and the entry point while every fixture
  spec comes across untouched. That optionality is the decide-then-do split paying rent.
- **The trigger to revisit:** when event routing outgrows what `on:` can express — needing review-
  thread state, cross-repo reactions, or sub-second latency — not before.
_(src: Eric · while: reviewing the postmaster's abstraction after the canary shipped)_

### "Green certifies the wrong noun" — verify the artifact, not the process (see LESSONS.md 2026-08-17)
Third instance of one shape in a single day, so it is a class and not a coincidence: a success signal
that describes a **narrower event** than the one being relied on. `handoff-import.mjs` exited 0 for
"the push happened" while the caller read it as "the contract is clean"; `claude-code-action` exits
`success` for "the session completed" while the workflow's green check reads as "the handoff was
built"; and an issue opened by `GITHUB_TOKEN` is a *written* issue but not an *emitted* event.
- **The habit:** assert on the artifact — is there a branch, a commit, a PR, a claim ref? — never on
  the status of the process that was supposed to produce it. Cheap to apply by hand, and it is what
  actually caught all three.
- **Candidate mechanism:** teach the postmaster's `audit()` an artifact-shaped stall rule — *claim ref
  exists, no branch after N minutes* → comment and warn. That is the check that would have caught the
  21-turn, $0.88, zero-commit build with nobody reading a log, and it fits the auditor's existing
  ceiling (it observes and summons a human; it never reclaims a lock).
- **Sweep the `GITHUB_TOKEN` severance class, don't patch instances.** Three hops found where
  automation writes through `GITHUB_TOKEN` and something downstream is expected to react:
  issue-opened (fixed), PR-opened (found the same night, one hop past the fix), and workflow-made
  pushes (same property, not yet exercised). An auditor rule of the same artifact shape — *PR open
  N minutes with zero check runs* → comment and warn — would catch the whole family. The real fix
  for PR authorship is a credential (fine-grained PAT / App installation token for the `pr create`
  step only) and is **Eric's**, not self-authorizable.
- **Also worth having:** a repo-settings preflight. "Allow GitHub Actions to create and approve pull
  requests" being off cost a canary run, and that class of defect is invisible to every local gate —
  a scripted check of the capabilities the workflows assume would surface it before a dispatch does.
- **And: retire the hourly pickup Routine** once the event path has run clean a few times. It was not
  merely redundant — it *masked* the severed event chain by making a dead path look slow. A backup
  that can conceal the failure of the thing it backs up is a liability, not a safety net.
_(src: Claude · while: fixing the seventh defect of the postmaster cutover)_

### Metrics as the gamification substrate — multi-axis ladders + per-strategy effectiveness
Gamification is *all about metrics*: find the stats worth measuring, then let each one be its own way
onto the leaderboard. Eric's framing, and it sharpens THE-GAME.md's two-ledger idea into something
more extensible.

- **Two axes, deliberately different games.** *Percentage* isolates raw return from size — it removes
  capital as an advantage, so anyone can compete and a small account can top the board. *Raw dollars*
  requires calculated risk and real capital at stake. Neither is "the" leaderboard; both are ladders.
  This directly answers the design's founding problem (a single percent-return board produces one
  winner and several people who stop opening the tab).
  - **Flaw to design around:** a percentage-only ladder is trivially gamed by tiny stakes — a $50
    position up 20% beats a $50k position up 3%. Needs a minimum-stake floor, or a capital-weighted
    tiebreak, before it ships as a ranking.
- **Per-strategy effectiveness as a repeatable template.** "How well does this member run the wheel?"
  generalizes: for any strategy S, the same metric family — times attempted, win rate, average %,
  total $, best single, consistency (drawdown / variance), and % per unit of capital-at-risk. One
  template, many strategies, and the dashboard of insights falls out of it.
- **The detection problem, and the option Eric didn't name.** Measuring "effectiveness of strategy S"
  requires knowing which trades *belong* to S. Two obvious paths: route all execution through our
  interface (heavy), or infer strategy from raw Alpaca fills (Eric's read: more effort than it's
  worth, and he's right — inferring a wheel from bare fills is genuinely hard). **The cheap third
  path is tagging at entry:** a one-line "declare the play" surface where a member says *"opening a
  wheel on NVDA"* once, and every subsequent fill on that symbol links to the declaration. ~1 click
  per play, not per trade — and it is the **same write surface** THE-GAME.md already needs for the
  Sunday Council thesis / called-it scoring. The detection problem and the thesis-capture feature are
  one feature; building either alone is the waste.
- **Bots need no detection at all** — every bot order already carries `reason` + a persona id, so
  per-strategy dashboards can ship for bots *immediately*. Do not block the whole metrics layer on
  solving human-trade attribution; ship bot-side, add humans via opt-in tagging.
- **Honest blocker for the wheel specifically:** the wheel is an options strategy and `OrderIntent`
  is equity-market-orders-only. Wheel effectiveness is not measurable today at any effort — it needs
  the options order path first.
_(src: Eric · while: thinking through gamification metrics — "percentage focuses on/isolates raw
return on investment without the amount/risk factor at stake; raw amount requires more calculated
risk")_

### Candlestick swing day-trading persona — high volume, lower margin
A second experiment persona alongside the Prospector: read intraday candles, enter on a swing, exit
on a swing in our favor. Deliberately **high-turnover / thin-margin**, which is the opposite shape to
the Prospector (few claims, let winners run) — and that contrast is the point: high volume exercises
the live order path far harder per session, which is exactly what surfaces bugs while the market is
only open during Eric's working hours.
- **Build it after the Prospector proves the path.** Same reason the Prospector exists at all — prove
  the plumbing with the simple shape before adding an intraday one.
- **Two real constraints to design against:** (1) the order path is market-orders-only with a
  per-persona cooldown, so "sell into the swing" is coarser than a limit ladder; (2) pattern-day-trader
  rules — Alpaca enforces PDT on paper accounts too, so a high-turnover intraday bot on a sub-$25k
  account can get flagged and blocked. Check the account's equity + PDT status before turning it loose.
- Needs a candle/bar feed: today's `MarketContext` carries quotes + momentum, not OHLC bars — a bar
  source (Alpaca `/v2/stocks/bars`) is a prerequisite.
_(src: Eric · while: designing the warm-up trading experiments — "candle stick day trading, place
trades on a swing, sell on a swing in your favor")_

### A 2D UI/UX agent for `src/observatory` / `src/ui` / the login canvas
First live application of `/charter`. The forge roster (art-director, piece-wright, set-dresser,
render-alchemist) directs 3D work; nothing plays the same role for 2D UI — `ui-librarian` only dedupes
existing code, it doesn't direct new UX. That's a real architectural gap, confirmed by grep (nothing in
`src/observatory`/`src/ui` has a direction-agent, only debt-paydown coverage).
- **Charter verdict: candidate, not yet triggered — do not build now.** The 3D roster earned four agents
  because of REPEATED, high-volume rounds of taste-triggered work (many Eye rebuilds, each with distinct
  planning/building/detailing/research needs). 2D UI has no equivalent recurrence yet — `src/observatory`
  is a handful of files with no history of repeated redirection cycles. Building ahead of that evidence
  risks a second `render-alchemist`-shaped agent: plausible domain, no real trigger yet.
- **The trigger to watch for:** a second or third round of "this dashboard/card/canvas needs real
  direction" from Eric on the same surface — the same rule-of-three logic that killed the capability-scout
  and unpaved-register ideas earlier this session. First round belongs in the main thread (as the Eye
  redesign did), not delegated to an agent that doesn't exist yet.
_(src: Claude · while: chartering the requested agent batch — Eric asked for ux research ops / ux
research / ux design as three of eighteen roles; this is the honest single candidate that survived)_

### Voice profiles — decode Eric, and a rack of borrowable expert lenses
Full reasoning banked in [`JOURNEYS/voice-profiles.md`](JOURNEYS/voice-profiles.md); this is the
pickup list. Four layers, not one artifact — **stance** (the epistemic contract; when to disagree,
what to do with a bad premise), **decode** (how Eric compresses intent into words), **perception /
expression** (a borrowed register, socketed in per skill), **context** (what is true *here*).
Build order: rack → customer conversations → archetypes → personal profile.
- **Instrument first.** Tag corrections for a week as *misread* vs. *never told you* — that ratio is
  the gating number for the whole thesis and nobody knows it. Check what `duel-log.mjs intent`
  already records before building a second instrument.
- **Stance layer is the cheapest and highest-yield slice** — a dozen dials, written as commander's
  intent rather than orders (*"the end state is that when you say 'this looks good,' I can trust
  it"*), plus a `/stance-audit` that re-reads a transcript with no stake in the original answer.
- **Lens test before building any borrowed voice:** *did this expert face a constraint that forced
  them to solve a representation problem we also have?* Descriptive novelists yes; "expert
  architects" no.
- Every derived rule must carry the utterance that produced it — the audit surface, not documentation.
- Later: a `PersonaLore.voice` field so bot personas speak in-character (deferred — product surface).
_(src: Eric · while: the voice-profile thought experiment — "capture the idiolect and prosody of my
voice")_

### The University metaphor — elevate the academy into a full "Skynet University"
Eric likes the university framing; bank it to expand on. The `/learn` academy + risk ladder
(`src/domain/curriculum.ts`, `src/domain/plays.ts`, `RANKS`) is the seed — reframe the whole
learn/experiment/graduate arc as a **university** with a coherent, extensible vocabulary:
- **Majors / faculties** — options fundamentals, the Wheel, directional longs, volatility, risk mgmt;
  each a track with its own 100→400-level courses (the tiers already exist).
- **Degrees gate capability** — graduating a level *unlocks* what a member (or their bot persona) may
  actually trade — the human-side twin of the bot autonomy-readiness eval (ties to the academy
  "graduation → capability" thread already in the inbox). A diploma is a real permission, not a badge.
- **Persona-professors** — the D&D/lore personas (`persona-lore`) teach their specialty (Sauron on
  disciplined order/risk; the Day Trader on momentum) — lore as the faculty, mechanics stay honest.
- **Campus in the empire** — a university building rises in the sim-city cityscape as you matriculate;
  a Living-Universe landmark tying learning to the nation-building metaphor (a natural pairing with the
  founding-reserve / event-ceremony work).
- **Semesters / cohorts / a quad** — friendly, social framing (study groups, co-op) over the friends-
  and-family league; office hours, a syllabus, a transcript (needs the history/persistence layer for a
  real transcript). Keep it celebratory, everyone-graduates-eventually.
_(src: Eric · while: reviewing the founding-reserve / academy engagement work — "I like the university
metaphor, bank it to expand on")_

### Options academy — progression & the in-app play picker (follow-ups to the risk ladder)
The `/learn` academy + `src/domain/plays.ts` risk ladder shipped (PR #178): CCP-first, riskier plays
gated per level. Natural next threads, in priority order:
- **Interactive lessons.** Each academy lesson could summon its play on a mini payoff/forecast canvas
  (reuse the login playcall machinery) so learners *see* the shape, not just read it. _(src: Claude ·
  while: building the options academy)_

### The Eye — volumetric rebuild, and the still-open sun/gravity/electric direction
Shipped (PR #265): the Eye rebuilt as a real raymarched volume — the shipped 2D-skin version showed
empty bloom from behind (the tower's own "drag to orbit" invited exactly that view); now a genuine 3D
density field, correct from every angle, with a round-orb body and an almond gaze-aperture blended by
azimuth (a direct correction — the first raymarch pass made the whole body almond-shaped). Two real
bugs found and fixed mid-build (a wrong-root scale miscalculation, a corona system anchored to the
wrong point in space), both banked in `docs/art/EYE.md` so the next piece doesn't repeat them.
- **Still open: "burns like the sun, gravity containing the outward fire, friction generating electric
  charge."** A physically-motivated redesign, not yet built — the sun-like plasma read, a stronger
  contain-vs-escape dynamic at the boundary, and the electric layer reframed as a genuine consequence
  of that shear rather than decoration. Verbal brief only so far (the intended reference video turned
  out to be the wrong file — see below); next pass should run through `render-alchemist` first.
  _(src: Eric · while: reviewing the volumetric Eye — "the scale of 0-100, this is a 95")_
- **Lesson: a reference video was a fidelity benchmark, not content reference** — a screen recording of
  an unrelated AI-video-generator marketing page was shared to point at production polish (atmospheric
  depth, light falloff, grain, motion), not the literal imagery. Cost a round of clarification;
  `render-alchemist`'s loop now leads with distinguishing "fidelity gap" from "content-match" asks
  before spending a research pass on the wrong question. _(src: Claude · while: extracting reference
  frames that showed no Eye content at all)_

### The forge — 3D strategy, the vision register, and follow-ups (see [`3D-STRATEGY.md`](3D-STRATEGY.md))
Shipped on the gamify branch: the 3D deployment playbook (`docs/3D-STRATEGY.md`), the `/vision`
register skill (Pierce Brown-provenance pastiche generalized from `docs/art/EYE.md`; salience-finding
prose compiled into bounded generation prompts — long prose measurably degrades generators), and the
forge roster (`art-director` → `piece-wright` → `set-dresser`: decompose complex 3D models into
small ground-up pieces, one green screenshot-proven rep each; visual output always waits for Eric's
taste). Follow-ups, in leverage order:
- **Compute prominence** — nothing ranks bots 0..1 yet; `projectWorld` takes a caller-supplied map
  (`project.ts:137`). A small observatory-side rank function unlocks live landmark leveling — the
  cheapest slice that makes the tower *real*. _(src: Claude · while: grounding the 3D strategy)_
- **Ceremony-camera slice** — `Animation.CreateAndStartAnimation` on the existing `__towerCamera`
  + `FramingBehavior` + the pipeline's dormant DOF; fires on topping-out/founding ceremonies.
- **First art-director rep** — run the roster end-to-end on one scene ask (e.g. the energy empire's
  reactor) to shake out the build-sheet format before it matters. _(src: Claude · while: designing
  the forge relay)_
_(src: Eric · while: "guidance on 3D gamification strategies" + "prompt like Pierce Brown" + "sub-agents
to decompose complex 3d models")_

### The game layer — rules, renown, and the season loop (see [`THE-GAME.md`](THE-GAME.md))
Full design banked; this is the pickup list. The premise the design solves: with two never-traded
members in a five-person league, a percent-return leaderboard produces one winner and two people who
stop opening the tab. Three moves — **you play your bot, not the market** (the competitive unit is a
persona, which equalizes honestly *and* is the autonomous-trading north star); **two ledgers**
(equity = the untouched truth, **renown** = a per-unit-of-risk score paying for discipline, called-it
theses, degrees, and building bots — so a flat week can still be a great week); and **renown as the
currency you spend on the city** (the truthful layer — towers, health, construction — stays
unpurchasable; the earned layer — campus, landmarks, district styling — is what you build). Loop:
Sunday Council (commit a thesis) → the week runs → Friday Recap → quarterly Season reset with the
city persisting.
- **History/persistence is recording and being consumed** — renown, ceremonies, seasons and called-it
  need durable *events*. The prod sampler was already on (`fly.toml`); the un-done work was
  consumption, now tracked in [`plans/history-layer.md`](plans/history-layer.md) (realized-P/L
  continuity and the ceremony data path shipped). _(src: Claude · while: designing the game layer)_
- **A pure `renown` module** over history + curriculum + trades, same testable pattern as `reduce.ts`.
- **Degrees as permissions** — `PLAY_LEVELS` 1–4 gate what a bot may trade; needs server-side academy
  progression (already in this file). Makes the ladder a real safety rail, not a badge.
- **Mentor bounty** — renown for helping another member's bot/thesis, so veterans are incentivized to
  want the novices to do well. _(src: Claude · while: designing for the two-novice roster)_
- **Graphics: hybrid, not either/or** — 2.5D isometric for the everyday views, Babylon for hero
  ceremonies (already real in `src/three/`); `WorldState` keeps the choice reversible and per-surface.
  Promote 3D to primary when free-orbit exploration of your own city becomes a core interaction.
- **Eric's forks:** competitive unit (bot-first?) · does renown buy cosmetics? · season length ·
  divisions at five players · mentor bounty worth the complexity?
_(src: Eric · while: "I need to figure out a fun way to gamify the premise of skynet-capital")_

### North-star epic — the Living Universe (see [`LIVING-UNIVERSE.md`](LIVING-UNIVERSE.md))
The cityscape as a multiplayer, SimCity-like shared world that reflects everyone's trades, bots, and
market events — **potentially _the brand itself_**, the addictive hook. **Fun as the flywheel**
(engagement → legibility/trust → capital → autonomy). Reflects portfolio positions, news, economy, and
politics; domain-themed empires; construction = maturing bets; a judgment axis (good bet vs. hype vs.
legal risk) held to an honest, data-sourced standard. Phased:
- **P1 Landmarks from personas** — personas as skyline structures beyond the Eye (display-only). _(src: Eric)_ _(parked 2026-09-30 · revisit 2026-12-31; canonical home [`LIVING-UNIVERSE.md`](LIVING-UNIVERSE.md) → Phased roadmap)_
- **P2 "Your city"** — logged-in cityscape driven by `ParticipantSnapshot` (positions→towers, P/L→health); needs two-modes (#54) + history layer. _(src: Eric)_ _(parked 2026-09-30 · revisit 2026-12-31; canonical home [`LIVING-UNIVERSE.md`](LIVING-UNIVERSE.md) → Phased roadmap)_
- **P3 Market-event vocabulary** — regimes + macro events → city phenomena (oil shock→smoke/traffic, bull→cranes, bear→fog); matrix tracers as the transition/comms medium. _(src: Eric)_ _(parked 2026-09-30 · revisit 2026-12-31; canonical home [`LIVING-UNIVERSE.md`](LIVING-UNIVERSE.md) → Phased roadmap)_
- **P4 Contributable personas** — users add bot personas that join the universe (plugin behind the persona-lore seam). _(src: Eric)_ _(parked 2026-09-30 · revisit 2026-12-31; canonical home [`LIVING-UNIVERSE.md`](LIVING-UNIVERSE.md) → Phased roadmap)_
- **P5 Full ecosystem** — trades/events continuously animate a world that communicates the league's live state; the instrument panel underwriting autonomous real-money trading. _(src: Eric)_ _(parked 2026-09-30 · revisit 2026-12-31; canonical home [`LIVING-UNIVERSE.md`](LIVING-UNIVERSE.md) → Phased roadmap)_
- **Scale across the four views** — the sim-city grammar renders at different zoom: individual = a city,
  comparison = two cities (commonality + contrast), leaderboard = a region/map, bots-vs-humans = country
  vs country where the *units of measure change* (buildings fall off; GDP/territory/development emerge).
  A per-view rendering spec over the existing routes. _(src: Eric)_ _(parked 2026-09-30 · revisit 2026-12-31, or sooner when the leaderboard gets a zoomed-out aggregate view; the four routes now fold into `/app/leaderboard` (#552, #553, #827))_

### Living Universe — event ceremonies, the founding & player agency (see [`LIVING-UNIVERSE.md`](LIVING-UNIVERSE.md))
- **The founding + "key to the city" ceremony** — starting/uninvested capital renders as a landmark
  reserve (an empire *about to rise*, scaled to dry powder); crossing the threshold founds the city in
  the member's name, the post-login twin of the login "key to the city" reveal. _(src: Eric · while: sim-city gamification of starting state)_
- **Events as ceremonies (positive-reinforcement bias)** — deploy capital → ground breaks/construction
  begins; take ~20-30% profit on a sizable position → a building tops out; grow + reinvest → a
  hard-to-miss development/upgrade. Wins get the fanfare; losses render honestly but without punishing
  spectacle. **Depends on the history/persistence layer** (transition events can't be read from a
  snapshot). _(src: Eric · while: sim-city gamification of profit/loss)_
- **Bots as the conduit to nation-building** — first-class: a member's own bots are the primary engine
  that grows their empire and climbs the leaderboard; building a better bot *is* building a better
  nation. Elevates Living Universe P4 (contributable personas); trading authority earns up the
  autonomous-contribution trust ladder. _(src: Eric · while: sim-city gamification / user-contributed bots)_
- **Player-customizable cityscapes → a contributor on-ramp (constraint-elevation)** — let players add
  personal touches to their nation's cityscape; that authoring surface is a *bridge* to learning
  AI/Claude development, turning engaged players into direct project contributors. This **elevates the
  binding constraint (Eric's attention)** per ToC — more contributors = more capacity, fewer single
  points of failure. Eric expects token headroom to support it. Governance-gated (contributions ride the
  autonomous-contribution trust ladder). _(src: Eric · while: sim-city gamification / onboarding contributors)_

### Detail scaling — a higher-order dimension (emergent architecture)
- **Barad-dûr: squeeze more juice from the totem** — the Eye is great; the supporting tower now has a
  faithful fortress pass (stepped tiers, buttresses, forge-slits, iron-horn shoulder crown, bigger
  footprint). Reads subtle at its far-left mid-depth placement — candidate to push prominence/footprint
  further, or promote the Eye tower to a foreground hero element. _(src: Eric · while: refining the Eye of Sauron totem)_
- **A higher-order dimension to keep packing detail at scale** — as rich totems accumulate (Barad-dûr,
  per-domain empires, event ceremonies), the current flat login-canvas / skyline structure will stop
  cleanly absorbing them. Expect to need a broader organizing dimension — e.g. zoomable levels-of-detail,
  a district/region hierarchy, or a dedicated "explore your empire" surface — that lets detail nest at
  multiple scales instead of competing for one canvas. This design **emerges organically** as pieces stop
  fitting cleanly; watch for the seams and formalize the dimension when they appear. _(src: Eric · while: refining the Eye totem — foreseeing detail outgrowing one canvas)_
- **Compose the animation board from Lego pieces (scene-graph refactor)** — the login canvas is one
  large `draw*` monolith; as the sim-city gameboard evolves it needs a **composable piece system**: each
  element (a tower, the Eye, a scanner, a playcall panel, a ceremony, a forecast) is a self-contained
  **piece** with a uniform contract (place / size / z-depth / update / draw / reduced-motion), added to
  the board like Lego instead of hand-wired into one function. Unlocks reuse across the four views + the
  login, independent testing per piece, and the levels-of-detail nesting above. The seam is showing now
  (the board is getting crowded). Likely a **layered scene graph** (layers → pieces) with a shared
  transform/camera. Big refactor — sequence deliberately; until then, prefer adding new board work as
  observatory-side pieces rather than growing the login monolith. _(src: Eric · while: evolving the sim-city gameboard — build onto it like Lego)_

### Living Universe — landmarks that level up (see [`LIVING-UNIVERSE.md`](LIVING-UNIVERSE.md))
- **Persona landmark = a character you level up** — a bot's landmark prominence scales with its standing
  **relative to peers** (rank by return/equity/win-rate). Two mixed expressions: the tower itself grows
  more powerful (height/mass/Eye-blaze/beam reach/aura), and/or the district around it clearly thrives
  (brighter windows, construction, tracers). The landmark IS the scoreboard. Rises and falls as
  standings shift. _(src: Eric · while: the Tower of Sauron as a levelable character)_
  - **First real slice (P1):** in the observatory, render each bot-persona's landmark (the Eye for
    Sauron) into its empire skyline, scaled by rank among bots — snapshot-derivable, connects the login
    Eye motif to the live board. Persistent leveling/accretion leans on the history layer. _(src: Claude · while: capturing the leveling mechanic)_
- **The signal read IS the lead bot as a character** — the on-chart signal/assessment reads like a
  Terminator sizing up the situation (HUD target-lock, threat/opportunity appraisal). That "assessment
  voice" is a *character*, the same way the Tower of Sauron is one: make the lead bot a persona that
  visibly does the detect→assess→recommend, with its own signature look/motion. Each nation (1 human +
  ~2 bots) then has ONE bot serving the control-tower role (detect · correct · maintain) — Sauron's Eye
  is that persona's expression; a Terminator-flavoured bot would express the same mechanics differently
  (reticle/scan-line/HUD instead of a gaze/beam). The mechanics are shared; the skin is the persona.
  Ties to the persona-lore seam (#79) and the levelable-landmark mechanic above. _(src: Eric · while: the signal assessment feeling like a Terminator character — a template for per-nation lead bots)_
- **The player's tower is a personalised landmark on a fixed anchor** — the primary player's tower now
  renders at a STABLE central-left position (a reliable render point); that fixed anchor is the canvas for
  per-user personal touches (silhouette, palette, crown, signature motion) so each member's login/board
  feels theirs. The primary player is likely a HUMAN, and human towers may carry their own distinct
  characteristics (vs. the bot Eye/tower) — form TBD. _(src: Eric · while: anchoring the primary tower centrally + per-user personalisation)_

### Play-feedback system — game-combat model for board telemetry (Eric-directed)
The single terminal that narrates one play (and pushed the hero down / can't show many characters) is
the wrong shape. Model it like a **game**: a character invokes a **play** (attack/defense move from its
playbook); the play **resolves** against the market → **HIT** (paid off) / **MISS** (stopped out) /
**LIVE**; feedback = damage/reward (realized P/L), health (equity delta), loot (rank climb). Must handle
**many characters at once** — a log where every bot's actions stack, not one terminal for one play.
- **Foundation shipped:** `play-feedback.ts` — pure `PlayOutcome` model + `renderPlayFeedbackLog`
  (multi-character, HIT/MISS/LIVE badges, damage/reward coloring, honest idle + escaping), tested. A
  composable board piece (Lego direction). _(src: Eric · while: reframing the terminal-input feedback)_
- **Next:** style + wire it into the observatory (a live "playcall feed" showing every bot's actions),
  then bring it to the login (replacing the terminal's role there); add floating combat-text on resolve
  (the "+$420 · HIT" pop) and health/loot deltas. Full system per Eric's game-move framing.

### Governance — Eric's calls (do not build unattended)
- **Formalize the participation agreement / consent** — the shared universe pools members' trades/
  bots/info; that's authorized by the invite-only agreement. Capture the consent language explicitly
  (surfaced at signup / `/welcome`) so the basis for data-sharing is on record. Eric to define the
  wording; low-stakes (paper) but held to a real-cash integrity standard. _(src: Eric · while: clarifying the shared-universe data boundary)_ _(parked 2026-09-30 · revisit 2026-12-31, or sooner when someone outside the founding group is invited)_

### Larger tasks (need dedicated focus)
- **Login terminal drawer + backstory** — convert the canvas play-panel into a terminal-style DOM
  drawer that opens with a preamble/backstory. (tasks #68/#72; canvas→DOM migration; best done live.) _(parked 2026-09-30 · revisit 2026-12-31, or sooner when a PR next touches the login play panel (`drawTerminal` in `src/server/auth/authenticator.ts`))_
- **Two modes** — intro `/login` = fast preview (gist, gloss details); logged-in = slow, controllable,
  studyable inspection. (task #54) _(parked 2026-09-30 · revisit 2026-12-31, or sooner when the logged-in shell gets a playcall surface)_
- **Decoupled playcall drawer** — a left collapsible drawer housing Signal→Play→profit, decoupled from
  the trend chart, carried into the logged-in view; move the playcall recap into it with a connector
  line to its chart position. (tasks #49 + #51-remainder) _(parked 2026-09-30 · revisit 2026-12-31, or sooner when a PR next touches the login play panel; `authenticator.ts` still keeps the drawer helpers for task #49)_
- **Bot creation as a D&D character-sheet flow** — a guided process that walks a user through standing up
  a bot, leaning into the primary-tower template. Steps: (1) **account setup identical to a human's** —
  reuse the same account flow, no separate path; (2) **build the bot persona / strategy** — a
  character-sheet-style profile builder that defines the strategy it employs (archetype, playbook, risk,
  the tower/landmark skin). Turnaround idea: run persona-building **through GitHub issues** — Claude picks
  up the issue, comments only when it needs user input, and (as trust matures) completes the work and
  closes it (extends the autonomous-issue system below + the persona-lore seam #79). **Hard gate:** this
  hinges on **autonomous bot trades being stable/tested first** — that behaviour is not yet proven, so
  build the creation flow only once autonomy is ready (ties to the north-star pipeline below + Eric's
  irreversible-class calls). _(src: Eric · while: leaning into the primary-tower template — bot onboarding)_
- **Hero-character piece system / skill** — a reusable generator that emits a **high-fidelity primary
  character out of the box** (the caliber of the Barad-dûr tower), configurable as a **board piece**, so
  we can **autonomously create new primary characters from user input** (a persona's character sheet →
  its faithful landmark). Generalises the Sauron work into an archetype template: silhouette + the
  "surrounding area" detail (massif/base/turrets) + crown + a signature **energy/motion** (Sauron =
  fire+electric gaze/beam) + the levelable-landmark hooks + a persona binding. Likely a **Claude skill**
  (documented generation process) that is the visual counterpart to the eval-gated persona flow: the eval
  proves the persona *trades* soundly; this proves it *renders* as a lovable hero. Depends on the **Lego
  pieces scene-graph refactor** (uniform piece contract) and feeds **contributable personas (P4)** +
  bot-creation. Big — needs dedicated focus; Barad-dûr is the first worked example to extract the template
  from. _(src: Eric · while: detailing the Sauron tower — wanting hero fidelity to be systematic + generable)_
- **Lore universe (mixed multiverse)** — give each persona a character card (name, archetype,
  allegiance, one-line legend) surfaced on `/u/:id` and woven into trade narration + cityscape + copy;
  keep the system extensible to adopt others' ideas. Confirm the pantheon direction with Eric before
  broad rollout. (task #79; Sauron + the Eye of Sauron are the first thread.) _(parked 2026-09-30 · revisit 2026-12-31, or sooner when a persona character card or the `/add` class picker ships)_
  - **Real name + character alias (identity duality).** Real names are ideal for accountability —
    within the invite gate, people should know who represents what (consistent with the consensual
    shared-universe boundary). *On top of that*, the gamification warrants a **character alias** people
    brand their personas with — D&D-style: you create and roleplay a character. So a member carries both:
    their real identity (known to the league) and one or more persona aliases (the character on the
    board/leaderboard/cityscape). The alias is the brand; the real name is the record. Bots already have
    aliases (Sauron, JARVIS); this extends the same to humans' personas. Product decisions for Eric:
    where the real name shows vs. the alias, and whether aliases are per-account or per-bot.
    _(src: Eric · while: gamifying persona identity — real names + D&D-style character aliases)_

### Feedback / engagement
- **Gamify feedback as "side quests"** — the core group skews D&D/gamer, so framing idea-contribution
  as accepting/proposing side quests could organically pique interest. v1 shipped (the `/feedback`
  "idea" kind is now a 🗺️ Side quest). Deeper version: a light quest board — proposed side quests
  visible, upvotable, with playful status (open → accepted → shipped), tied into the lore universe.
  _(src: Eric · while: extending the Claude side-quest idea system)_ _(parked 2026-09-30 · revisit 2026-12-31, or sooner when member filings resume at ≥2/week; the v1 label is now "🗺️ Enhancement" (#982))_
- **Timed play events + bounties** — a time-boxed group event where everyone's play is measured over a
  window, with a **bounty** as the prize; adds a fun competitive beat (and pairs with human-vs-own-bot).
  Two constraints to design around: (1) **everyone needs powder to participate** — solve in-app by
  granting a fixed **event stake** (equal starting powder for the event) so entry never depends on a
  member's balance; (2) **funding a real bounty pot** means moving cash between accounts — see the
  Alpaca note below. **Recommended framing:** since the league is **paper**, model the bounty as
  **in-app points / a prize ledger** (no real money movement at all) — sidesteps transfers entirely and
  keeps it low-stakes. A real-cash bounty is a separate, later, governance-gated step.
  - _Alpaca transfer feasibility:_ the normal **Trading API / OAuth** path (individual accounts) has **no
    peer-to-peer transfer** — cash only moves via ACH to an account's **own** linked bank. Moving cash
    **between** accounts (e.g. a "bank"/secondary-bot account funding others) requires the **Broker API**
    "**journal**" endpoints (JNLC cash / JNLS securities) between accounts under one firm — a heavy B2B
    integration (firm onboarding, KYC), not the friends-and-family paper path. And on **paper** accounts
    the cash is simulated, so there's nothing real to journal. ⟹ real-money bounties = live + Broker API
    + Eric's irreversible-class call; the in-app points version needs none of that.
  _(src: Eric · while: brainstorming group engagement — timed events + bounties)_
- **Time-of-day volatility on the login market** — realism enhancement: mornings run hotter (higher
  volatility) than midday; drive the ambient `regimeVol` by a time-of-day curve so the tape breathes like
  a real session. Small, cosmetic; deferred behind the core play work. _(src: Eric · while: calming the playcall candles — market-hours realism)_

### Side quests (surfaced by Claude while working — proposals to prune)
- **A lane PR's screenshots force a second push after the PR exists, and that push is what starts the
  ghost run.** `docs/shots/pr-<n>/` needs the PR number, so every feedback/plan PR with a picture is
  pushed twice. A stable id known before opening (the issue number the branch is already named for)
  would remove the second push. _(src: Claude · while: retro on #5221's 5-day stall, 2026-10-16)_
- **Activity's Feedback pulse mixes open and shipped filings in one flat list.** `/app/feedback`
  (now the Profile page's Feedback section) already built a real Active/All toggle for exactly this (#1308, #1312: shipped filings hidden by
  default); the condensed widget on Activity never inherited it — needs-info, needs-eric, next-slice
  and three "Shipped" badges all sit side by side with no separation beyond a small pill. Same
  boundary as #784's live section-switch fork, one level down. _(src: Claude · while: researching
  Eric's "trades and issues… combining" note on #784, 2026-09-06)_
- **"Weigh in on someone else's idea" still sits where Eric flagged it as out of place.** 2026-08-28,
  #784: "I like this section but it feels out of place." Nine days unaddressed as of 2026-09-06,
  visible in every Activity render since. _(src: Claude · while: the same #784 research pass)_
- **`ship open` should say whether the branch's PR already merged before it pushes.** Twice on
  2026-09-06 a follow-up commit was pushed to a branch whose PR had auto-merged a minute earlier;
  git re-created the branch with an orphan commit (`docs/LESSONS.md`). The pre-push hook now
  refuses that push locally; the cheaper version upstream is `scripts/ship.sh open` reading the
  branch's PR state once (REST, core bucket) at the end of `verify` and printing "merged — restart
  from main" instead of pushing. _(src: Claude · while: the pattern-ledger PRs, 2026-09-06)_
- **Mutation testing — the one gate that measures whether the other nine work.** Portfolio finding:
  `arch` · `dupe` · `clone` · `dead` · `depgraph` · `spec:gap` · `incident` are seven scanners, all
  **static and structural**; `eval:persona` / `eval:safety` are behavioral but example-based. Deep on
  shape, thin on behavior. Mutation testing is diagnostic rather than additive — delete a condition on
  purpose and see whether anything screams; if nothing does, the suite is decorative and we'd never
  have known. **Advanced (2026-08-29):** Eric named the sharper version — `envelope.json`'s file-level
  gate protects the noun when the actual goal is protecting the verb, and stronger tests/fitness
  functions are the mechanism to earn the file back. PoC in #850 (property tests, `option-ticket.ts`);
  the policy fork (does proven behavior ever let a diff skip the hold) is #852, filed for Eric.
  Mutation testing itself is #852's slice 5 — it answers whether a NEW invariant suite is load-bearing,
  which property tests alone can't. _(src: Eric | Claude · while: journey on voice-profiles → today's
  diffAware near-miss)_
- **Metamorphic properties on `eval:persona`** — there is no oracle for what trade a persona *should*
  make, but relations hold regardless: *a bearish persona must not increase exposure when sentiment
  drops.* Asserting relations instead of outputs tests behavior we never enumerated, which is exactly
  where the induction gap lives. _(src: Claude · while: journey on voice-profiles)_
- **Differential window on promotions** — when `/dedupe` or `/decompose` consolidates, keep the
  pre-promotion original for N weeks and assert the abstraction agrees with it. Detects a boiled-out
  condition **without knowing in advance what was dropped**, because the two diverge exactly where the
  discarded condition mattered. The missing partner to `dupe:scan`: we detect duplication and prompt
  consolidation, but never verify the consolidation preserved behavior across the cases the copies
  differed on. Pair with a one-line **discard log** beside each promotion (what was dropped and why) —
  detection tells you *that*, the log tells you *why*. _(src: Claude · while: journey on voice-profiles)_
- **Is `OPERATING-MODEL.md` still load-bearing after its promotion?** It is `CLAUDE.md` with the
  Skynet-specific parts boiled out — a promotion already performed, and the live test case for the
  discard problem. Empirically checkable. _(src: Claude · while: journey on voice-profiles)_
- **`bot-broker` drops `credentials.accessToken`** — `createBotBroker` wires `FetchAlpacaTradingTransport`
  with only `{ baseUrl, apiKey, apiSecret }`, never forwarding `bot.credentials.accessToken`, so an
  OAuth-connected bot ("Connect with Alpaca", Round B) would auth with a blank key/secret instead of its
  Bearer token. Latent today (no OAuth bots yet); real fix before Round B ships. A `.todo` in
  `tests/bots/bot-broker.spec.ts` documents it. _(src: Claude · while: backfilling bot-broker specs)_
- **Sector map from a data source** — `SECTOR_BY_TICKER` is a curated table; as holdings diversify,
  drive it from a real sector feed (or derive) so any ticker themes correctly. _(src: Claude · while: building the empire skyline)_ _(parked 2026-09-30 · revisit 2026-12-31, or sooner when a live board projection sends a held symbol to the `market` fallback in `src/universe/sectors.ts`)_
- **Tie billboard ticker prices to the real sim market** — the marquee prices are independent seeded
  walks; driving them from the actual sim tape (or the `/pulse` cohort data) would make the city
  cohere with the trend it sits under. _(src: Claude · while: adding ticker billboards)_ _(parked 2026-09-30 · revisit 2026-12-31, or sooner when a PR next touches `drawBillboards` in `src/server/auth/authenticator.ts`)_
- **Reduced-motion "distant flash"** — under `prefers-reduced-motion` the storm never fires lightning
  (rainT never reaches the threshold); render one static distant flash so the frozen frame still reads
  as a storm. _(src: Claude · while: adding the rain + lightning storm)_ _(parked 2026-09-30 · revisit 2026-12-31, or sooner when a PR next touches the login storm (`drawWeather`, reduced-motion branch))_
- **Login canvas frame-budget audit** — the login now stacks rain + weather + Eye + city + beams +
  playcall; a quick perf pass (frame cap, offscreen work, DPR cost) would protect the "lovable" feel
  on weaker devices. _(src: Claude · while: layering cityscape effects)_ _(parked 2026-09-30 · revisit 2026-12-31, or sooner when a phone or low-end device report shows the login canvas stuttering)_

### Eric's governance calls (do not build unattended)
- **History / persistence backend** — shipped and recording; consumption tracked in
  [`plans/history-layer.md`](plans/history-layer.md). Still Eric's to settle: retention (keep
  forever vs prune), and whether to add an off-machine backup export beyond Fly's default snapshots.
  Win rate and "which plays worked" still need the per-fill ledger (S7+), not equity samples.

---

## In progress

- The trading-experience parity study (`docs/research/trading-parity-2026-09.md`) — Robinhood ·
  Fidelity · thinkorswim inventoried, Robinhood's engagement mechanics interrogated, the audit
  cross-examined, four lo-fi shapes commissioned; the parity plan issue carries the slices.
  _(src: Eric · while: reviewing the /trade screenshots, 2026-09-21)_

---

## Shipped (recent)

- **IDEAS.md sweep, 2026-10-26** (surge pass): 19 inbox and side-quest entries removed — each
  proven against `origin/main` by the commit that shipped it or the file that now owns it.
  - Shipped: the redesign shoot builds its 3D scene outside `public/three/` (#5703); `issues.mjs`
    falls back to `gh auth token` via `ensureGhToken` (#5060); green-but-unarmed PRs are flagged
    by `stuck-pr-decide.mjs`'s `unarmed` kind (#5589); worktree agents get a provisioned
    `node_modules` (`scripts/worktree-setup.sh`, `390f32a`; `wt-start.sh`, #5198) — both entries;
    a failed feedback build releases its claim lease (`if: failure()` → `--release`, `52c2e45`);
    the real-browser funnel smoke is the required `integration tests` job (#3314); playbooks as
    named plays with their own conditions (`src/playbooks/registry.ts`, #307); server-side,
    fill-earned academy progression, the ladder gating the desk, and graduation → capability
    (`6820888`, #563, #4189); the Council's weekly thesis line (#2502); issue-driven development
    (the feedback lane, `518960f`, with claim leases); the `/add` class picker (#174); the
    `persist-credentials: false` workflow spec rule (#5594); the doc-rot gate (#286).
  - Superseded: Node 22 vs `engines` — `mise.toml` pins Node 24 and `session-start.sh` installs it
    (#1226), a repo fix rather than an environment one; Babylon.js and its package gaps — the scene
    moved to three.js (#3718); the test coverage audit — now the spec-gap gate, the test-backfiller
    and `test-quality-scan` (`713527f`, #972).
  - Left in place, only partly done: the straddle shoot (label fixed in #4353, desktop frame still
    throws), the Roadmap (step 1's open taste call), options-mechanics kinds (OPEX and witching
    shipped; VIX and holidays not), and the red-`main` alert bullet (shares a section with an open one).
- **`readBody` decodes once, as bytes** (#6075, PR #6091): chunks are kept as Buffers and decoded at
  the end, so a multibyte character split across TCP chunks no longer becomes U+FFFD, and the cap
  counts UTF-8 bytes. Four caps too small for their fields in bytes were raised. _(src: Claude ·
  while: #2224 shape 3 red-team, H4)_
- **IDEAS.md sweep, 2026-09-30** (#4056 slice 5): 14 of the 30 oldest entries retired. The evidence
  per entry is in the sweep PR's table.
  - Shipped: feedback triage/auto-fix automation and the autonomous issue system (Moneypenny's
    build lane, `moneypenny-events.yml`, #912, with `envelope.json` as the rails); the north-star
    pipeline (`src/autonomous`, #184, `docs/AUTONOMY-PLAN.md`); the Eye's searchlight and embers (#146, #3718).
  - Superseded: "request feedback access" (#80, `/app/join` #777); the 3-bot board check and WATCHING
    parity (views folded in #552/#553, WATCHING panel dissolved in #146); graph refactor and dead-code
    sweeps (the arch and knip gates plus the decomposer and mortician); `brand.json` (open question in
    `docs/BCP-GRAPHIFY.md`); the `/graphify` skill (`docs/GRAPHIFY.md`; not installed in session containers).
  - Dead: the three empire-skyline ideas. No page has rendered the skyline since #827; #4201 deletes it.
- `integration tests` is a required merge check, beside `verify` (Eric, 2026-09-30, one
  branch-protection call). Since 09-22 it had been advisory: auto-merge fired on `verify` alone,
  and a red e2e rode 10+ merges unnoticed. _(src: Claude · while: root-causing PR #3576)_
- Progressive reveal on the trade ticket — **the rail over a standalone form** (#1461): the
  milestone strip replaces the play picker (#1506); the ticket owns its nav and `?play=` presets
  it, locked segments visible-but-disabled with their reason (#1520). Mockup:
  [Rail Over the Form](https://claude.ai/code/artifact/fb30db30-cb21-45d7-a338-a5bc39330723).
- The straddle view of the options chain — strike centre, calls left, puts right, the
  current-price divider, ITM rails, days to expiry (#1481 slice 1) — PR #1512; slice 2 (scroll-out
  columns both ways, greeks passed through, tap on a cell presets strike + price) — #2017 Phase 1
  (PR #2117). #3299 flagged the "In progress" entry as stale on 2026-09-18.
- `/teardown` — a reference design → patterns, mechanics, a borrow / adapt / skip call sheet;
  `scripts/teardown/redact.mjs` paints over account lines first — PR #1499

- Morning brief reads the full event horizon (CPI/FOMC/sector, not just earnings prints) —
  the pipeline canary, first handoff the build machinery executed end-to-end — PR #371
- Nation skylines on `/bots-vs-humans` — each cohort's holdings aggregated by ticker into one country skyline — PR (this)
- Empire thumbnails on the board — a compact skyline per participant card on `/` (region of cities) — PR (this)
- Empire skyline on `/u/:id` — positions → a domain-themed city (Living Universe P2, first slice) — PR (this)
- Persona character cards on `/u/:id` (lore mechanism half of #79) — persona-lore registry threaded
  via `personaId`, the approach Graphify's `path` query pointed to — PR (this)
- Eye of Sauron crowns a left-side empire tower and commands the tractor beam — PR #88, #89
- Sauron persona (the cold order-imposer bot) — PR #87
- Taller RSI oscillator lane — PR #86
- Cityscape: rain + blue-lightning storm — PR #85
- Cityscape: sparse red/amber accents — PR #84
- Cityscape: market-hours lighting — PR #83
- Cityscape: ticker billboards — PR #82
- In-app self-service feedback funnel + setup runbook — PR #80, #81

- **Lint the workflow files properly (`actionlint`).** `scripts/workflow-lint.mjs` now catches
  duplicate keys, dangling `steps.*` refs, dangling `needs:`, unfiltered `workflow_run`, and prompt
  shims pointing at nothing — but that is five rules hand-written after three incidents.
  `actionlint` covers the whole class — bad `needs:` graphs, undefined `steps.*` contexts
  (the orphaned `tier` step's output was referenced by nothing and flagged by nothing), shell
  problems inside `run:` blocks, expression typos. A devDependency, so it is outside the envelope's
  new-runtime-dep rule. _(src: Claude · while: resolving the #476 duplicate-job merge on PR #474)_

- **Confirm branch protection actually requires `verify` on `main`.** The deploy job's comment
  asserts "merged commits are already verified (branch protection required `verify`)" and skips the
  suite on that basis. The 2026-08-22 undeployed-main incident showed nothing in the system would
  notice if that protection were absent or misconfigured — and a wrong assumption there means an
  unverified commit deploys straight to Fly. Cheap to check (one API read of the branch protection
  rules); worth a spec that reads the live rule and fails if `verify` is not a required check.
  _(src: Claude · while: tracing why PR #492 merged but never deployed)_

- **`incident-scan` never fires in CI — the gate only bites locally.** The `Test (Rstest)` step in
  `pipeline.yml` passes no `GH_TOKEN`, so `tests/arch/lessons.spec.ts` degrades to a clean no-op on
  every CI run; the unlearned-incident budget is enforced only when someone happens to run `npm test`
  with a token in their environment. That is how 7 unlearned incidents accumulated while `main` stayed
  green. Passing `GH_TOKEN` to that step is a workflow-file change (carve-out), so it needs Eric's
  merge — worth pairing with whatever else next touches `pipeline.yml`.
  _(src: Claude · while: reviewing PR #495, which self-reported the pre-existing failure)_

- **Earnings-calendar coverage check.** The MU sweep's red team found the S2 flat-through-print
  guard silently blind to MU because `src/domain/earnings-calendar.ts` had no row — and the gap
  is systemic: every roster addition escapes the guard until someone seeds a row. Worth a spec
  that diffs the traded universe against `UPCOMING_PRINTS` and fails on any uncovered symbol.
  _(src: Claude · while: MU symbol-sweep red team, 2026-08-22)_

- **Retail-flow instrument for constraint peaks.** Eric's hypothesis (2026-08-22): retail
  overinvests in hardware-constraint names expecting AI-style continued growth, then the peak
  produces an emotional pullback. The July-2026 MU tape (−39% on a price-hike *deceleration*)
  confirms the pullback half; the overinvestment half is untestable here — no retail-vs-
  institutional flow data source exists in the repo. Candidate instruments: retail net-flow
  datasets, options open-interest skew by account class, the 6× forward multiple as the
  institutional-refusal proxy. Do not trade the hypothesis before an instrument exists.
  _(src: Eric · while: AI-hardware constraint research, 2026-08-22)_

- **AI monetization + labor-displacement macro thesis.** Eric (2026-08-22): tech companies begin
  monetizing AI near-term; the low/high-performer gap plus fewer-roles pressure produces
  significant layoffs. Adjacent tape evidence already in hand: model-lab revenue is now the
  tripwire that moves the complex (Anthropic ARR whisper-miss broke the 08-18 tape). Parked as a
  research question — what would the tradeable expression even be (software margins? staffing
  firms inverse?) — not buildable until framed.
  _(src: Eric · while: AI-hardware constraint research, 2026-08-22)_

- **Absent vs. vanished: a store's boundary should be able to tell them apart.** `FileAllowlistStore.entries()`
  reports loudly when the blob is unreadable but returns `[]` in silence when the file simply isn't
  there — and those are very different facts. "Never existed" is the normal first-boot state;
  "existed on the last boot and is gone now" is an incident, and it is what a lost volume, a bad
  mount, or an unpinned path all look like. A written-once marker beside the store (or a recorded
  entry count) would let the boundary say which it is. The same blind spot applies to the participant
  store and the history/insight stores.
  _(src: Claude · while: root-causing the guest-list lockout, 2026-08-25)_

- **`SKYNET_AUDIT_DIR` and `SKYNET_HALT_FILE` are inert in production.** Both are read on the
  autonomy path (`src/scripts/run-autonomous.ts`) with **no default** — `SKYNET_AUDIT_DIR` builds a
  `JsonlAuditStore` only when set, and the halt-file check is skipped when unset — and neither is set
  in `fly.toml`. So the deployed bots process writes no decision audit and honors no kill-file. That
  is a safety/observability decision (turning them on changes behavior), not the persistence bug next
  door, so it was deliberately left out of that diff. Worth deciding on its own: the halt file is the
  manual stop for a live autonomous trader.
  _(src: Claude · while: root-causing the guest-list lockout, 2026-08-25)_
  **Partially resolved, 2026-09-22:** `fly.bots.toml` now sets `SKYNET_AUDIT_DIR`/`SKYNET_BOTS_DB_PATH`,
  and `fly.toml` sets `SKYNET_INSIGHTS_DIR` — the decision audit trail (`DecisionDb`) is wired in prod
  (verified while shaping issue #3527). `SKYNET_HALT_FILE` was not checked and may still be open.

- **Bots don't trade options — not restricted, just not built.** The desk's progression ladder
  (`domain/trade-types.ts`, `progression.ts`) is a human-only teaching gate on the manual `/trade`
  ticket; the autonomous loop (`run-autonomous.ts`, every persona, `trading-engine.ts`) never
  references it and never emits an options order — the engine only knows stock buy/sell. So
  "bots shouldn't have to follow the restriction" has no restriction to lift; giving bots options
  means building execution for it into the engine + a persona strategy that uses it, which is a
  real design surface (which structures, how sized, how a persona decides strike/expiry) worth its
  own framing before anyone builds toward it — not a flag to flip.
  _(src: Eric · while: account-connection follow-up, 2026-08-25)_

- **Let a member comment on someone ELSE's feedback from inside the app, not just their own.**
  The Wire (`/wire`, 2026-08-25) surfaces every member's filed feedback so people can see and get
  inspired by each other's ideas, and links each item out to its GitHub issue for the real
  discussion — but `feedback-followup.ts`'s in-app "Follow up" only lets a member comment on an
  issue **they themselves filed** (ownership is checked against their own logged filings). Widening
  that to "comment on anyone's open item" is a real design surface of its own — what identity shows
  on the comment (the same opaque-id-only rule as filing?), throttling shared across all commenters
  posting through one bot token, and whether it's worth building at all versus just teaching people
  the GitHub-native path (create an account, comment there) that already works today at zero
  engineering cost. Deliberately not built in the same slice as The Wire.
  _(src: Eric · while: "let users post directly on the issue," activity dashboard request, 2026-08-25)_

- **Only Eric's `@claude` mentions actually trigger anything today — the onramp copy has to say so.**
  `.github/workflows/claude.yml`'s gate requires `author_association` of OWNER/MEMBER/COLLABORATOR;
  a friend-and-family member who signs up for a fresh GitHub account and tags `@claude` on an issue
  gets silently ignored (by design — no reply rewards an unauthorized mention) unless Eric has
  separately added them as a repo collaborator. The Wire's onramp copy says this plainly rather than
  overpromising, but the actual fix — deciding whether trusted members should get collaborator
  access so the mention they're taught to use actually works — is Eric's call (repo access is the
  irreversible class) and worth deciding once rather than leaving every onramping member to discover
  the gap by a comment that goes nowhere.
  _(src: Claude · while: building The Wire's GitHub onramp, 2026-08-25)_

- **`dashboard-server.ts` is back at its ceiling (870/870) the moment `/wire` landed.** It's the
  single largest "OVER→raised" file in the repo now, and every new top-level route adds another
  branch to its one dispatch function. The Wire PR raised the budget rather than decomposing it
  (out of scope for a feature PR), but the file is a standing decompose candidate — a natural split
  is by route family (trade/research/feedback/wire already delegate to their own `serve*Route`; the
  remaining self-service/account/positions branches could follow the same pattern) rather than
  waiting for the next feature to push it further over.
  _(src: Claude · while: building The Wire, 2026-08-25)_

### `ship.sh verifybody <pr>` — lint what GitHub actually stored, not the file you sent
`checkbody` lints a body **file**; nothing checks the body GitHub ended up with. That gap is exactly
how the fridge rule shipped unfolded on #561 (LESSONS.md, 2026-08-25): the MCP write tools stripped
`<details>` and the file-side lint still passed. A `verifybody` subcommand — fetch the stored body
over REST, pipe it through the existing `cmd_checkbody`, exit non-zero on a mismatch — closes it
mechanically and costs one curl. Could run as a post-open step inside `ship.sh open` itself, so the
check is automatic rather than remembered. _(src: Claude · while: research-lab readability PR, 2026-08-25)_

- **`PRINT_WINDOWS` should DRIVE the guards, not mirror them.** The chain's earnings badge needs the
  same day-counts the S2 entry guard and the playbooks trade on, so `domain/earnings-calendar.ts`
  now names them (`entryFlatDays` 2 · `postPrintFlatDays` 3 · `deadZoneDays` 5) — but
  `engine/guards.ts` and `playbooks/registry.ts` were envelope-protected then, so they still hold
  their own literals and the new constants are copies pinned by spec (`tests/domain/earnings-calendar.spec.ts`).
  The pins make drift loud, not impossible. The end state is a three-line change inside those two
  files to import the constants instead; it is behaviour-identical, and since #928 neither file is
  protected (`envelope.json` `$openOnPurpose`), so it is an ordinary autonomous PR.
  _(src: Claude · while: badging the options chain with earnings proximity, #575, 2026-08-26)_

- **The `ci-medic` repair lane still has no token that can push, generally, not just for #655.**
  `ci-medic.yml` runs with `contents: read` and mints its own push token from
  `vars.APP_CLIENT_ID`/`secrets.APP_PRIVATE_KEY` (unset) or `secrets.HANDOFF_PR_TOKEN`, which has
  no `contents: write` on this repo — confirmed on #655, where a fully root-caused, locally-verified
  fix could not be pushed and had to be handed over as a `git am`-able patch instead. That specific
  bug is moot now (fixed independently by #658/#659, unrelated to this gap), but the credential hole
  is not — the next ci-medic repair that needs to push hits the same wall. Fix is either of the two
  options that comment already named: set `vars.APP_CLIENT_ID` + `secrets.APP_PRIVATE_KEY` for the
  GitHub App (the option both `ci-medic.yml` and `postmaster.yml` are already written for), or
  re-issue `HANDOFF_PR_TOKEN` with `Contents: Read and write`. Either is a credential action, so it
  is Eric's call, not an autonomous one.
  _(src: Claude · while: closing out #655, 2026-08-26)_
### Probe whether a GitHub-hosted attachment survives the markdown-link content filter, where a repo-file URL doesn't
LESSONS.md (2026-08-26): a session-side outbound content-safety layer neutralizes `[text](url)`/
`![alt](url)` markdown links pointing at anything that reads as a media file — confirmed for both
`raw.githubusercontent.com` and `github.com/.../blob/...`, even through `ship.sh`'s plain REST path.
Worked around this time with the waiver line + `SendUserFile`, but every future PR's fridge picture
hits the same wall. Untested: whether a URL from GitHub's own attachment upload flow
(`github.com/user-attachments/assets/...`) is treated differently — if it survives, that is a real
fix for the mechanism (a shoot script that uploads instead of committing to `docs/shots/`), not just
a per-PR waiver. _(src: Claude · while: shipping the /account rotate-path fix, PR #661, 2026-08-26)_
### Chatbot conduit as a right rail in the observatory
Reviewing the GitHub-IA mockups, Eric flagged the "jump to anything" command palette as redundant
with the nav rail — but floated the bigger version: a chatbot interface as a persistent right rail,
which would subsume both palette and search ("becomes unnecessary if we add a chatbot.. perhaps a
conduit/interface to a chatbot right rail"). Materially larger than a fold-in: needs a model
conduit, an auth story, and a UI seam (the redesign's PageLayout pane slot is the natural home).
Revisit once the React shell (issue #738, phase 1) gives it a place to mount.
_(src: Eric · while: GitHub IA mockup review, 2026-08-28)_
### More orchestration so kicked-out tasks run in parallel
This security-fix task ran as a manually kicked-out worktree session, and Eric's read is that a
proper orchestration layer would let several such tasks run concurrently and lift throughput. The
substrate mostly exists — the postmaster lane builds `feedback`-labelled issues in fresh sessions
(docs/plans/issue-centric-orchestration.md), `/governor` dispatches athletes into isolated
worktrees in parallel — so the gap is likely a dispatcher for *ad-hoc* tasks: something that takes
a queue of filed issues (or a review's finding list) and fans each out as its own worktree session
with the ship loop attached, instead of Eric kicking sessions off by hand. Worth a /charter-style
pass over what exists before building anything new.
_(src: Eric · while: mid-flight in the phase-9c security-gap fixes, 2026-08-28)_

### workflow-lint rule: no `${{ steps.*.outputs.* }}`/`${{ needs.*.outputs.* }}` inside a double-quoted `run:` string
Retro'd a live incident: `moneypenny-events.yml` interpolated a JSON-array output directly into
`echo "due=${{ steps.events.outputs.due }}"` — GitHub substitutes the raw text before bash ever
parses it, so every embedded `"` breaks the quoting and corrupts the value, which then failed
`fromJSON()` in a downstream matrix and silently produced a run with a "failure" conclusion and no
failing job (docs/LESSONS.md, 2026-08-30). Fixed at that one site by routing through `env:`
instead. Two more instances exist in `pipeline.yml` (image-tag values, currently safe since tags
never contain `"`, but the same anti-pattern). `scripts/workflow-lint.mjs` deliberately skips
block scalars (`run: |`) today — this check wouldn't need scope-tracking like the others, just a
raw-line regex for `"[^"]*\$\{\{\s*(steps|needs|inputs)\.[^}]*\}\}[^"]*"`, so it's cheap to bolt on
without violating that file's stated design. Didn't build it in the same pass as the fix — one
incident, one prevention.
_(src: Claude · while: /retro on the "Moneypenny Events" UNLEARNED incidents, 2026-08-30)_

### `EventKind` has no slot for a dated corporate-governance change
Apple's CEO handover takes effect 2026-09-01 (Ternus in, Cook to executive chairman; apple.com
newsroom 2026-04-20) — a dated, symbol-keyed checkpoint that makes the estimated 2026-10-29 AAPL
print the first under a new CEO, i.e. exactly the kind of thing the calendar exists to carry. It
could not be filed: `market-events-types.ts`'s `EventKind` union runs earnings / macro-print /
product-launch / sector / rates / opex / geopolitical, and none of them honestly describes a
leadership change. Carried as a ledger thread instead, which means the assessment cadence never
sees it. Worth deciding whether a `corporate` kind (CEO/CFO transitions, spin-offs, index adds,
lockup expiries, shareholder votes) earns its place, or whether these belong outside the calendar
by design — a research PR is the wrong place to widen a shared type either way.
**Partly landed (2026-10-20, #5912):** lockup expiries got their own `lockup-expiry` kind rather than
a shared `corporate` one — a playbook selects its events by kind, and a lockup has its own date rule
(the 424B4's clause, early releases). CEO transitions, spin-offs and votes are still unslotted.
_(src: Claude · while: the aapl-2026-10-29-print interval-elapsed pulse, 2026-08-30)_

### General-purpose "escape hatches" to drive process from a phone
While settling #666 (owner ops-status panel), Eric declined the credential-free degraded-mode
option outright ("degrading quality — no thanks") but named a broader want: read-only status is
one instance of a wider need — lightweight, phone-reachable controls/views for driving process
remotely, in scenarios beyond just bots/deploy health. #666 itself stays scoped to its own EARS
criteria; this is the generalization worth a separate look — what other repo processes would
benefit from a phone-reachable read (or narrowly-scoped write) surface, and whether that's a
pattern worth naming once rather than re-deriving per-feature.
_(src: Eric · while: #666 ops-status panel decision, 2026-08-30)_

### `npm run verify` itself has no stale-upstream warning outside `ship open`
The 2026-09-04 stale-base lesson (docs/LESSONS.md) fixed `scripts/ship.sh open` — the one path this
repo's sessions use to land a PR — to refuse verifying against a branch that's behind
`origin/main`. A session iterating without shipping yet (mid review-fix loop, several pushes into a
CI-red triage) never calls `ship open` again until it's ready, so it gets no such warning in
between, even though the same "green locally, red in CI because CI tests the merged state" risk
applies the whole time. Worth deciding whether `npm run verify` should carry a cheap, advisory-only
freshness check of its own (same `git merge-base --is-ancestor` shape, non-blocking) — or whether
that's over-engineering a case `ship open`'s hard stop already catches at the point that matters.
_(src: Claude · while: /retro on PR #1219's stale-base CI failure, 2026-09-04)_

### The bots boot log makes a healthy process look broken
`src/scripts/run-autonomous.ts` starts the shared clock/news/price connections (line 187), polls news
(line 209) and seeds the daily-loss baseline (line 228) before `credentials.reconcile(bootControls)`
(line 252) applies the bridge-delivered rotated credential — so every boot prints a burst of `401`s
from the dead env credential that are expected noise, and then a healthy tick-driven eval with no
trade signal prints nothing at all. Noise-at-boot plus silence-as-health cost ~2 hours and five of
Eric's approval taps to misread once already (docs/LESSONS.md, 2026-09-04). Worth deciding between
reconciling credentials before the first outbound call, or explicitly labeling the pre-reconcile
failures as expected (`[boot] pre-rotation credential — expected if a key was rotated`) so the log
tells the truth to a skimmer.
_(src: Claude · while: /retro on the sauron log-pull investigation, 2026-09-04)_ — **resolved by #1300** (prime the store credential before anything is built on it).

### The composition root grows with every feature — the god-file detector treats the symptom
Eric, 2026-09-04: "god files are a strong smell that there's multiple points of failure. The
need of a god file detector in itself is a smell but required because of all the other shit
piling up by the design choices." Evidence the same day: `run-autonomous.ts` sits at exactly
biome's 300-line cap, so the health-file wiring (#1301) was routed into `autonomous-live-wiring.ts`
(299 lines) to dodge it — the cap moved the code sideways instead of fixing the shape. The shape:
`runLive()` is a ~250-line composition root where every feature (credential bridge, state DB,
health stamp, beta scout, hardcore roster) lands as inline wiring, so the file grows linearly with
the feature count and every boot-order bug (the 401 burst, the scout re-arm) is a bug *in the
ordering of that one function*. The design fix is a boot pipeline of small stages that register
themselves (each owns its env knob, its boot step, its shutdown, its health verdict) with the root
reduced to `stages.reduce(boot)` — after which the detector has nothing to detect in this cluster.
Candidate for a `/governor` cycle with the `decomposer` athlete; the scout/creds/health/state-db
seams are already isolated modules, so the extraction is mostly moving the wiring, not the logic.
_(src: Eric · while: reviewing #1301's cap dodge, 2026-09-04)_

### `setup-commit-signing.sh` no longer does only commit signing
It now also registers the market-events merge driver (#1324), because it is the one script every
lane runs at `SessionStart` and `.git/config` cannot be a tracked file. The honest name is
`setup-session-git.sh`. Renaming it means editing `.claude/settings.json`, whose `SessionStart` hook
names the path — an envelope-protected edit, so a cosmetic rename
would cost Eric an approval on its own. Worth folding into the next protected-file change that
already needs his click, not raising as its own ask.
_(src: Claude · while: building #1324, the merge-driver wiring, 2026-09-04)_

### Skill and agent frontmatter has the same silent-absence failure mode a workflow meta just had
`/grind` vanished from the Workflow registry for ~55 minutes because its `export const meta`
stopped being a pure literal, and the registry drops such a script silently rather than erroring
(docs/LESSONS.md, 2026-09-04; gate: `scripts/workflow-meta-scan.mjs`). The identical shape exists
one directory over: `.claude/skills/*/SKILL.md` and `.claude/agents/*.md` open with a YAML
frontmatter block (`name:`, `description:`) that the harness parses statically to build the skill
and agent rosters. A malformed block — an unclosed `---`, a `description: >-` fold with a bad
indent, a missing `name:` — would drop that skill or agent from the roster with no error anywhere,
and nothing in `tests/arch/` checks it: `scripts/config-audit.mjs` reads frontmatter *values* for
its compute-routing check but never validates that the block parses or carries both required keys.
Worth a sibling gate to `workflow-meta-scan.mjs` (parse the block with a strict YAML loader,
require `name` = directory/file name and a non-empty `description`), blocking for the same reason:
a roster entry that isn't there is a broken contract, not debt.
_(src: Claude · while: retro on the un-invokable /grind workflow, 2026-09-04)_

### An eye on the `needs-eric` backlog — count and age, the cost research exists to drive down
Eric, 2026-09-04: research capability should "prevent us from `needs-eric` state, as well as
improve our ability to remove that state after the fact." Every other constraint here has an eye
(`*-scan.mjs` + a ratchet budget); this one — the number of open issues waiting on a decision only
he can make, and how long the oldest has waited — is measured by nobody. Baseline at the moment of
writing: 6 open, oldest 9 days (#666), via one REST call
(`GET /repos/ejclark/skynet-capital/issues?labels=needs-eric&state=open`). A `needs-eric-scan.mjs`
in the house shape (REST core bucket only, advisory like the debt gates, `--candidate` naming the
oldest) would make the thesis testable: after a `research-bottleneck` pass over the open set, does
the count fall because the "decisions" turned out to be settled facts, and does it stop growing
because sessions research before they file? The scan would also be the natural feed for the
secretary digest's needs-you tier, so the ones that genuinely are his arrive pre-aged and
pre-researched rather than as a pile.
_(src: Eric · while: reflecting on the day's research/grind work, 2026-09-04)_

### Report at the workflow-view altitude — a ledger over the session's workflow journals
Eric, 2026-09-04, on the Background-tasks panel (workflow → phases → agent · model · tokens ·
time): "That feels like the best altitude of all the views in terms of details I want to see
and/or curate." Every recap and digest should speak that shape, and the data exists, but in three
files, not one (corrected 2026-09-04 by #1352's interrogation run, which read six run directories
on disk): `journal.jsonl` carries `{type, key, agentId, result}` only — no label, model, tokens or
duration. Those live in `agent-<id>.meta.json` (`agentType`, `model`, worktree fields) and in each
`agent-<id>.jsonl` transcript (per-message `usage`, ISO `timestamp`), which run 45–705 KB apiece.
The whole run directory also sits under the *session's own* `~/.claude/projects/…`, so the digest
Routine — a fresh CI session on another machine — cannot read it at all. A workflow-ledger script under `scripts/` (house shape, `--candidate`-less: it reports, nothing ratchets)
that folds those three sources into one table — workflow · chore/phase · agents · model · tokens ·
wall-clock · done/blocked — is still the secretary digest's natural "what ran" tier, but it is the
*second* slice: what a session prints when a run completes should come from the run's own return
value, which needs no file access and survives into an issue comment the digest can reach. Second half, the *curate* part: the
panel's per-agent stop is the only steering today; the ledger could carry the outcome-check verdict
and the routing label applied, so what Eric sees is also what he can send back ("re-run #1327 at
xhigh", "un-board that item"). Rule of three already met — three hand-written status tables today.
_(src: Eric · while: watching the #1343 research run in the workflow view, 2026-09-04)_

### A self-check after a fully-failed research batch, instead of relying on the next unrelated push
The event-research lane is deliberately event-driven with no cron ("cron jobs are generally
terrible", Eric 2026-08-19) — every push is the tick, and the workflow's own header accepts the
residual: "a completely quiet repo checks nothing until the next merge or a manual scan dispatch."
That residual became real on 2026-09-08: `claude-code-action@v1`'s floating tag moved to a broken
release mid-session (docs/LESSONS.md), every matrix leg in two consecutive batches failed, zero PRs
merged, and the self-perpetuating chain went fully silent with nothing to re-trigger it short of an
unrelated push. Pinning the action version (this PR) removes the actual trigger for THIS incident,
but the structural gap survives it: any failure mode that kills 100% of a batch still leaves the
lane dark until something else pushes. A cheap mitigation — e.g. the existing CI-failure repair
lane already fires in real time on `conclusion == 'failure'`; worth checking whether it actually
fired for this incident (I found no capsule issue for it, unconfirmed why) before designing
anything new — is a smaller, separate question than the pin itself.
_(src: Claude · while: root-causing the 2026-09-08 event-research backlog, #2221/pin-PR)_

### Inline fill-timeline row may need a viewport-width cap at 390px, not table-scroll width
The new inline accordion (`blotter-row.tsx`, #2321) replaced the right-rail drawer, but its
`<td colSpan={10}>` inherits the blotter table's own horizontal-scroll width (`min-width: 520px`),
so on a 390px frame the timeline content's flex-wrap kicks in at 520px rather than the visible
viewport — the tail (a fill's timestamp) sits past the fold rather than wrapping onto a new line.
Confirmed by screenshot, not yet judged live. This matches the interrogation's own yellow-loop
item on #2321: judge it live through 2026-09-16 — if it reads as unreadable, the fix is either a
`position: sticky; left: 0` pin on `.row-timeline td` or breaking the timeline out to a sibling
block under the table on narrow widths (a bottom sheet per `docs/PATTERNS.md`), not a redesign.
_(src: Claude · while: screenshotting #2321's inline-accordion slice, 2026-09-09)_

### The desk's `/activity` and `/decisions` feeds share the Activity page's exact pagination gap
`#3187`'s retro found `/api/wire` unreachable past page one because no client read `nextCursor`/
`Link`. The same `per_page`/`before` contract (`src/server/pagination.ts`) also governs
`/api/desk/:id/activity` and `/api/desk/:id/decisions` (`src/server/desk-json-routes.ts`), and
`app/src/live/desk.ts`'s `fetchDeskActivity`/`fetchDeskDecisions` show the identical pattern:
fetch once, never read the cursor, no "load more". A trader-desk page with any real fill history
past 30 rows, or a bot with more than 30 logged decisions, hits the same wall. Not fixed in
`#3187` (scope was the Activity page Eric actually hit) — `tests/arch/pagination-consumer.spec.ts`
only asserts SOME client consumer exists app-wide, so it stays green while these two remain silent.
_(src: Claude · while: retro on #3187 — "what else crosses this shared contract")_

### `scripts/ship.sh`'s REST `api()` helper 415s in this session's proxy environment — missing `Content-Type`
`ship open` on #3195 failed its REST PR-create call with `HTTP 415` from the agent proxy: `"Request
bodies must declare Content-Type: application/json."` `scripts/ship.sh`'s `api()` (around line 53)
sends `-d "$3"` via curl with `Authorization`/`Accept`/`X-GitHub-Api-Version`/`User-Agent` headers
but never `Content-Type: application/json` — curl defaults to
`application/x-www-form-urlencoded` for a bare `-d`, which `api.github.com` itself tolerates but
this session's proxy apparently does not. Worked around this once with a direct PATCH carrying the
header explicitly; the designed fallback (one `mcp__github__*` call) is what the skill already
prescribes, so this isn't blocking — but every `ship open`/`ship merge` in a proxied Claude Code
Remote session will hit the same 415 until `api()` gains `-H "Content-Type: application/json"`.
Cheap, mechanical, one-line fix; not made here to keep #3195 scoped to the reported bug.
_(src: Claude · while: shipping #3195, the /api/wire pagination-consumer fix)_

### A generation-time content gate for assistant replies (`MessageDisplay` hook, prompt/agent type) may not exist yet
Retro'd 2026-09-17: a wake-reply rule in `CLAUDE.md` ("a wake with nothing new to report earns
silence") was already correct and already loaded, and got skipped anyway generating an unneeded
reply to a routine PR-merge confirmation. The harness's hook-event enum lists `MessageDisplay`
among session hooks, but only a `command`-type hook is documented for it — `prompt`/`agent` hook
types are explicitly scoped to tool events (PreToolUse/PostToolUse/PermissionRequest) only. If
`MessageDisplay` (or an equivalent) supported a `prompt`-type hook, it could run a cheap classifier
("does this reply add information the user doesn't already have") before an assistant message is
shown — the actual tier-1 mechanical fix for this whole class of judgment lapse, as opposed to the
partial workaround applied this session (`agentPushNotifEnabled: false`, which silences the push
channel but not the underlying behavior). Not buildable from inside this repo — worth raising as a
capability request to whoever owns the harness, not something to chase here.
_(src: Claude · while: retro on the 2026-09-17 wake-reply lapse)_

### Audit every prose-only judgment rule in CLAUDE.md/orient.md for whether it has a gate behind it
Same retro as above surfaced the general pattern: any rule phrased as "always do X before Y" with
no mechanical enforcement is a rule a model can silently skip under momentum, and the skip is
invisible until a human catches the output. Candidates worth auditing, ranked by consequence if
skipped: the interrogate-before-comply step (Orient step 2 — a compounding directive built straight
from the prompt with no steelman/objection pass), the report-at-altitude doctrine (silence-worthy
wakes vs. genuine escalations), and the envelope "never edit envelope.json to make this pass" line
(currently enforced by `scripts/envelope-scan.mjs`, so likely already fine — worth confirming rather
than assuming). Not a build — a scoping pass to find which of these, if any, could get even a
partial mechanical backstop the way the wake-reply rule just did.
_(src: Claude · while: retro on the 2026-09-17 wake-reply lapse)_

### ITM/OTM quadrant tint on the options chain — subtle, single-hue, deferred
Eric, 2026-09-22, pushing back on an initial red/green suggestion this session declined: his
"tint/gradient" ask meant a subtle, secondary overlay (shade/opacity), not a hard fill, and he'd
resolve the colourblind objection by "changing color" rather than dropping the idea — his own
colourblindness is mild and he's found colourblind-mode remaps in games often make things WORSE for
him specifically. Converged direction, not yet built (he explicitly deferred it — "progressive
improvements as we get there"): extend the chain's EXISTING ITM rail (`.straddle-call-itm`/
`.straddle-put-itm` in `straddle.css`, an accent-coloured box-shadow bar on the strike cell) into a
subtle accent-tinted background wash on the ITM side of each row — one hue (the app's own accent,
never red/green) plus position (which side of Strike) carries the meaning, so it never asks a
colourblind reader to discriminate two hues against each other, and it can't collide with the app's
existing red/green P/L vocabulary elsewhere. Same "real step, not a tone shift" rule this session
already applied to the strike-pick row highlight (PR #3510) — pick a wash opacity that reads as
clearly present without being loud.
_(src: Eric · while: chain header/shading work, `straddle-view.tsx`/`straddle.css`)_

### No net watches for a green PR that stops moving — only for a red one
Found 2026-10-02 while landing plan #3665's last slice: PR #4449 sat `MERGEABLE`, `CLEAN`, not a
draft, both required checks passing, and **unarmed**, for 29 hours. Nothing noticed, because every
net we have watches for red and this failure mode is green. Root cause in `docs/LESSONS.md`
(2026-10-02) and the one-line fix in #4477 — but that fix closes one cause, not the class: #4351 is
the same symptom from a rate-limit cause, so it is already twice. The cheap sweep: over open PRs,
flag any whose check runs are all green and whose `autoMergeRequest` is null and which carries no
`hold-merge` — that single query would have caught both in minutes. Candidate home is the
main-branch tick that already runs `deploy-lag.mjs` and the conflict sweep, so it costs no new
schedule.
_(src: Claude · while: landing plan #3665 slice 5, diagnosing why #4449 never armed)_

### An allowlist that must mirror another list in the same file is drift waiting to happen
Found 2026-10-02 (#4477): `pipeline.yml`'s arm job allow-listed four of the five pull-request
actions the same file's `types:` declares, ~250 lines away. A spec now pins those two lists
together, but that is one instance of a class — `workflow-lint.mjs` is where the class could live
(any `fromJSON([...])` action list in a job must cover its workflow's own `types:`, unless the job
names the exclusion). Worth doing only if a second instance turns up; noted so the second one is
recognised as a pattern rather than re-diagnosed.
_(src: Claude · while: writing the #4477 fix's falsifier spec)_

### Most of a verify's peak memory is its first half-minute
Measured 2026-11-02 (#6668): one verify peaked at 4.8 GiB 28 s in, when both tsc runs, biome and
both test runners' builds overlap, then held near 2 GiB for the remaining four minutes of tests.
`run-p` starts all five at once. Starting the type checks after the tests have their workers, or
the reverse, could cut the burst by about 2 GiB without touching the worker cap, at some cost in
wall time. Worth a measured try if the laptop still strains with the cap in place.
_(src: Claude · while: measuring a verify to set #6668's worker cap)_

## The chat/companion feature will likely change alongside orchestration work

Eric, on why feedback filing is quiet (#3818 open question 4): "no one is really using the app —
tony was a friend testing some things but has been busy, as have i on other features. The chat
feature will likely change w/the feature we're building.. probably a topic we'd want to have
detailed in the backlog somewhere." Not scoped — no shape, no acceptance criteria, no slice. Parked
here per his own instruction rather than built or planned now. Needs its own interrogation pass
(what "the feature we're building" changes about it, specifically) before it's a plan issue.
_(src: Eric · while: #3818 point 3, answering open question 4, 2026-09-27)_

## The faculty's next instruments — a scripted assistant, a nightly round, and variance

Three gaps the change study (`scripts/faculty/`) found in itself, each cheap to try:

- **A recorded assistant in the faculty world.** Offline, Moneypenny has no model, so every member
  who asked her to act ("stop all bots", "cancel my MSFT order") got a canned reply that the round
  cannot count. A small replay of real companion answers would let a round measure whether she
  routes a member to the right control. It is the one surface members reached for in every
  give-up.
- **A nightly faculty round.** The `changes` project pins five optimal paths. A scheduled round over
  the 30 scenarios on `main`, with `regrade.mjs` setting aside its own faults, would catch a member
  surface regressing before a member does. It costs about 30 blind sessions a night.
- **Variance per scenario.** One run per scenario cannot tell a 50% path from a 90% one. Rounds 3–4
  ran twice each and agreed on every pair; three runs on the phone-heavy rows would put an interval
  on "landed".
_(src: Claude · while: running faculty rounds 1–4 on the change-scenarios PR, 2026-11-17)_

### A hold that outlives its reason should surface in the digest, not wait for Eric to notice
#7672 sat five days green under `hold-merge` with nothing protected in it (`docs/LESSONS.md`,
2026-11-22), and the only signal was Eric asking why. `hold-merge` is already the label query for
"what waits on Eric?". Joining it with `envelope-scan` and the PR's check state would give one line
per PR that is held, unprotected, green and over a day old, for `/secretary`'s digest or the steer
page: "held without a protected path; lift it?". That turns a five-day wait into a one-tap
question the next morning.
_(src: Claude · while: clearing #7672's mistaken hold)_

### A close-out hold that one far-off forward test cancels buys a session that can only leave

`closeOutHold` (`scripts/forward-test-pending.mjs`) holds a close-out only when *every* pending forward
test scores inside `closeOutWithinDays`. An event with one in-window row and one row years out (here
`jpx-market-closure-2026-11-23`: FT-1 due 2026-11-25, FT-2 due 2027-01-15) dispatches on D+1 anyway,
before FT-1's own bar has closed, so the session can write the outcome but not the score. Holding to the
latest *in-window* score-by, and leaving the beyond-window row to the `forward-test-due` door, would save
that session. Falsifier: count close-outs dispatched with an in-window row still unscoreable.
_(src: Claude · while: closing out jpx-market-closure-2026-11-23 at D+1)_

- **`forward-test-due` fires on the calendar date, not the release hour.** `advance-services-q3-2026-11-19`
  FT-1 (score-by 2026-12-10) dispatched at 00:30 UTC for a 15:00 UTC release, so the session could only write
  `unscoreable — settles …`, which ends the re-dispatch and leaves a 12/12-base-rate test unscored. Holding a
  macro-print row's dispatch until its event's release time (the ledger's own `10:00 a.m. ET` title text, or
  a `releaseTimeUtc` field) would let one session score it. Falsifier: count `forward-test-due` rows closed
  `unscoreable — settles <same day>` over the next month; zero means the gap is rare, drop this.
  _(src: Claude · while: scoring FT-advance-services-q3-2026-11-19-1 at 00:30 UTC on its score-by day)_
