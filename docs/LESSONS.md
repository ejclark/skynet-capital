# Lessons ledger — the learning Coach's record

Every net that catches a slip is a *lesson we paid for*. This file is where that payment is banked,
so the same tuition is never paid twice. It is the output artifact of the **`/retro` drill**
(`.claude/skills/retro/SKILL.md`) and is enforced by `tests/arch/lessons.spec.ts`.

**The rule: an incident is not closed until it has an entry here with a `PREVENTION` line.** A
prevention that is only a sentence in a chat window protects nothing — the next session never reads
it. Prevention ranks, best first:

1. **A gate or a script** — the drift becomes impossible, or is caught mechanically. Free forever.
2. **A doctrine line** in `CLAUDE.md` / `docs/COACHES.md` / `docs/ENGINEERING.md` — loaded into every
   session's context, so it steers the next decision.
3. **A ledger entry alone** — acceptable only when the cost of mechanizing exceeds the expected
   damage. Say so explicitly; don't default here because it's the cheapest. A banned *command* is
   never this rank: `scripts/hooks/guard-bash.mjs` refuses it before it runs (a `PreToolUse` hook,
   exit 2), so add the pattern there and cite the doctrine line.

**Entry format** (parsed by the gate — keep the field names):

```
### <short title>
- **SHA:** <7-char sha or `n/a`>   **DATE:** YYYY-MM-DD   **STATUS:** closed | open
- **SIGNAL:** what first indicated something was wrong, and how long after the cause
- **ROOT CAUSE:** the actual mechanism, not the symptom
- **PREVENTION:** gate / script / doctrine / ledger-only (+ where it landed)
- **SIDE QUESTS:** threads pulled (→ docs/IDEAS.md), or `none`
```

Two optional lines go after `SHA`/`DATE`: **`COVERS:`** lists other failing-run shas the same
root cause closes (read by `incident-scan.mjs`), and **`RECURS:`** names, by exact title, the
earlier entry whose class came back — the fix it describes did not hold. `npm run lessons:held`
counts those against each entry's prevention type (the "Did the fix hold?" loop,
`docs/process/LEARNING-LOOP.md`).

---

### `release · deploy` red on main: setup-flyctl asks api.fly.io for a pinned version too, so both attempts hung up
- **SHA:** 6a65e16   **DATE:** 2026-12-07   **STATUS:** closed
- **RECURS:** `release · deploy` red on main: a third flyctl download failure, so the Fly jobs retry it once after a pause
- **SIGNAL:** run [47752096733](https://github.com/ejclark/skynet-capital/actions/runs/47752096733) failed in `Set up flyctl — second attempt` at 04:57:39Z. Both attempts ended in a bare `socket hang up` 30s in, with no `Acquired … from` line, so nothing was downloaded. Capsule #8951 was filed within minutes. `6a65e16` (#8949) was merged but not deployed, and `deploy-bots` was skipped behind it.
- **ROOT CAUSE:** `superfly/flyctl-actions/setup-flyctl` v1.6 (`src/main.ts`) calls `https://api.fly.io/app/flyctl_releases/<os>/<arch>/<version>` for every version, pinned or not, then downloads the URL that call returns. The 2026-09-05 entry's "a pinned version skips the lookup" was wrong: pinning moved the lookup from GitHub's API to Fly's web app. At about 05:05Z that path still timed out at 20s with 0 bytes. In the same probe, `api.fly.io/graphql` answered (16s), the Machines API answered at once, and the GitHub release asset downloaded in 1.8s. So the deploy itself could have run. Pausing 60s and asking the same host again could not help.
- **PREVENTION:** script, held for Eric (workflow file, boards the platter). `scripts/install-flyctl.mjs` replaces setup-flyctl in both Fly jobs of `pipeline.yml`. With actions/cache warm (keyed on the script's hash), it uses no network. On a miss, it downloads the fixed GitHub asset with 4 attempts over 100s of waiting, checks a pinned sha256, and checks `flyctl version`. `tests/scripts/install-flyctl.spec.ts` covers the script (12 cases). `tests/arch/workflows.spec.ts` covers the shape (8 assertions, 6 of them red against the old file). One step also means healthy runs run the step a failure is filed against, which settles #7335.
- **SIDE QUESTS:** six more workflows still use setup-flyctl: `bots-catchup.yml`, `moneypenny-discovery.yml`, `autonomy-ops.yml`, `fly-logs.yml`, `companion-eval.yml` and `flow-census.yml`. Each can take the same two steps once this one has run green on `main`.

---

### `build plan issue` red on main: the App's REST budget ran out between the claim and the build (capsule #8128)
- **SHA:** n/a   **DATE:** 2026-11-24   **STATUS:** closed
- **COVERS:** 3b44f3c
- **SIGNAL:** 1 failed run of `Moneypenny Events (event-research automation)` → `build plan issue` on `main`, [45295249180](https://github.com/ejclark/skynet-capital/actions/runs/45295249180), dispatched 00:12:29Z. It failed 14s into the claude-code-action step at 00:14:34Z. Repair capsule #8128 opened 00:23:19Z (9 minutes later). The repair lane closed it at 02:26Z after the job passed its next 3 runs. No merged PR closed it, so no root cause was written down until #8185. The capsule's quoted log tail held only the post-job cleanup. The error itself was in the failed step's annotations, the same gap as *The retry sweep put a build lane on a `push` run*. The stage 0 census (#8161) then put the cause down to "the same GitHub read outage as #8153". The run's own log says otherwise.
- **ROOT CAUSE:** the GitHub App installation spent its hourly REST budget. GitHub was not down. claude-code-action's first call, `GET /users/skynet-envoy%5Bbot%5D`, got a 403 with `API rate limit exceeded for installation ID 157155153`. The step died before Claude Code started (no `execution-output.json`). `route` had claimed plan #4321 on that same budget about two minutes earlier, so the claim's reads still passed and only the build behind it ran dry. This is the night of 2026-11-24, when the installation sat at 0/5000 more than once (`tickOrSkip`'s header records 0/5000 until 01:55Z). It is the same class as *`route` red on main: skip route, peek and wake reads on a spent api budget* (#6942). The job's own post-steps released the lease and ended the build, so #4321 went back to the queue without anyone touching it.
- **PREVENTION:** script, mostly landed, plus a ledger-only remainder. (1) #8159 (`454741f`, 02:14Z) and #8238 (`f0c2b0e`, 05:24Z) landed hours after this run: `route` and the retry sweep's claim reads now skip their tick on a spent budget, so a build is never claimed on a budget already at 0. (2) The remainder is ledger-only, on purpose: a budget that runs out in the minutes between a claim and the build's first call. Closing it would take a budget check inside `build-plan` before the action step, in `.github/workflows/moneypenny-events.yml`, which `envelope.json` protects. The run already recovers itself: the lease is released, the build is ended and the plan is re-queued. So one failure costs a red run and a capsule, never lost work. That does not justify a protected-file change. Revisit through `RECURS:` if a second build-lane run fails on this message.
- **SIDE QUESTS:** none filed. A transient 403 capsule on a run that recovers itself costs a repair dispatch and a ledger ask. If it recurs, the capsule filer could recognise the spent-budget message, as `isRateLimited` in `scripts/moneypenny/gh.mjs` already does, and debounce the capsule. That is a note for the recurrence, not an idea filed now.

---

### The calendar refresh computed the right rows for two weeks and 403'd on every push
- **SHA:** 37d6315   **DATE:** 2026-12-07   **STATUS:** closed
- **COVERS:** 30aaa7f c0d8566 2a68eba 426aee5 4e6d1f9 ecd0787 8d9cb21 a379f54 4de46df
- **RECURS:** A green, armed PR sat blocked for 5 days behind a check suite that never ran a job
- **SIGNAL:** 10 red weekday runs of `Earnings calendar refresh` → `refresh` on `main`, 2026-11-23 to 12-04 ([47431744933](https://github.com/ejclark/skynet-capital/actions/runs/47431744933)). Nothing watched the workflow, so it surfaced only when a fast-track build (#4479) asked why G1-GOOG still had no next print: 40 days after GOOG's 10-28 report, with armed S1/G1 idle in silence.
- **ROOT CAUSE:** the #3334 mechanism a third time. `print-dates.yml` checks out with the default `persist-credentials`, so the job's GITHUB_TOKEN header beats the App token the step puts in the remote URL; the job grants `contents: read`, so `git push` 403s as `github-actions[bot]`. The script itself worked: each run logged the 7 cadence rows, GOOG's 2027-01-27 among them. #3334 fixed one file and the ghost-suite entry three named jobs; its side quest (2), a repo-wide rule, sat in docs/IDEAS.md unbuilt. `paper-checks.yml` carried the same latent bug, and `moneypenny-events.yml`'s `route` pushed as the bot only because its file grants `contents: write`.
- **PREVENTION:** gate + spec. `tests/arch/workflows.spec.ts` now holds every job in every workflow that puts `x-access-token:` in a remote URL to `persist-credentials: false` (it caught `route` on its first run); the three files are fixed and the refresh workflow joins the repair lane's watch list (held workflow PR). Independently of the workflow, `tests/research/calendar-freshness.spec.ts` reds `verify` when a playbook symbol has had nothing ahead for more than a week past its last print, and `confirm-print-dates` fills cadence rows even when the source is unreachable, so the fix is one offline command (#8918).
- **SIDE QUESTS:** a scheduled workflow with no watcher can stay red forever; the repair lane's watch list is hand-kept. A spec that every `schedule:` workflow appears there (or is listed as deliberately unwatched) would close the class → docs/IDEAS.md.

### `route` red on main: skip route, peek and wake reads on a spent api budget, not fail route (#6942)
- **SHA:** 454741f   **DATE:** 2026-11-24   **STATUS:** closed
- **COVERS:** 26bd132 866a7ae d0211ed 619e2d8 bf3b0b6 a37c46e cc6e9fe 02ac1d5 5659e49 ba57c50 5244473 14c0624 53c7cdc 24d6233 bef1015 0ed233c a5d384a 7d4ed05 48e15e8
- **SIGNAL:** 30 failed run(s) of `Moneypenny Events (event-research automation)` → `route` on `main`, the first [42185658675](https://github.com/ejclark/skynet-capital/actions/runs/42185658675) at 2026-11-06T08:09:22Z. Repair capsule #6942 filed 2026-11-06T08:13:44Z, closed 426h later by #8159.
- **ROOT CAUSE:** `route` no longer goes red when the App's hourly REST budget is spent during a read; it warns and skips the tick Same rule the audit already follows (#6998, #7773); writes still fail loudly
- **PREVENTION:** spec — `tests/scripts/moneypenny/budget.spec.ts`, `tests/scripts/moneypenny/night-chain.spec.ts` (#8159).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### `integration tests` red on main: pin the edition's today on the e2e server so the calendar keeps its event rows
- **SHA:** 8189e8b   **DATE:** 2026-11-21   **STATUS:** closed
- **COVERS:** b77edda
- **SIGNAL:** 1 failed run(s) of `Pipeline` → `integration tests` on `main`, the first [44908502439](https://github.com/ejclark/skynet-capital/actions/runs/44908502439) at 2026-11-21T13:22:04Z. Repair capsule #7901 filed 2026-11-21T13:26:29Z, closed 21m later by #7902.
- **ROOT CAUSE:** `integration tests` went red on `main` with a docs-only commit (#7900): two `campaign mission control` tests in `e2e/landing.spec.ts` look for an event row in the Calendar window. The e2e server pins the Council's clock (`SKYNET_FIXED_NOW`, #4683), but `/api/edition` still read `new Date()`. The one checked-in edition (`src/domain/editions/2026-11-06.json`) lists coming dates up to 2026-11-20. From Saturday 2026-11-21 the server cut every one of them, the calendar showed the empty week, and the tests found nothing. Reproduced locally before the fix: 2 failed, the same two. Not a flake: it would stay red until someone wrote a new edition, and go red again whenever an edition's dates run out.
- **PREVENTION:** spec — `tests/scripts/offline-clocks.spec.ts`, `tests/server/content-api-routes.spec.ts` (#7902).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### `PR #7319 is red` red on main: pin the desk-ideas spec's clock inside the nvda earnings window
- **SHA:** 9282f4a   **DATE:** 2026-11-10   **STATUS:** closed
- **COVERS:** 6d9560e
- **SIGNAL:** 1 failed run(s) of `Pipeline` → `PR #7319 is red` on `main`, the first [42760727025](https://github.com/ejclark/skynet-capital/actions/runs/42760727025) at 2026-11-10T05:13:07Z. Repair capsule #7326 filed 2026-11-10T05:17:51Z, closed 19m later by #7329.
- **ROOT CAUSE:** `/api/desk/:id` folds house playbooks matching a held symbol into the desk's idea cards, but only while the playbook's earnings window is open (`windowClosedAt(now)`, #5719). The two specs in `tests/server/desk-json-routes-subscriptions.spec.ts` built their config without `now`, so `deskView` used `new Date()`. Both NVDA earnings windows shut on 2026-11-10, so today the desk pitched no NVDA idea and both cases failed on `expect(...length).toBeGreaterThan(0)`. It reproduced identically on `main` (64c503cc3) with no change, so #7319 (the PR whose `verify` it reddened, issue #7326) was a bystander: every branch cut today is red on the same two cases.
- **PREVENTION:** spec — `tests/server/desk-json-routes-subscriptions.spec.ts` (#7329).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### `release · deploy` red on main: a third flyctl download failure, so the Fly jobs retry it once after a pause
- **SHA:** 35c754d   **DATE:** 2026-11-08   **STATUS:** closed
- **RECURS:** Three one-off infra failures in the Claude-lane window: a lost runner and two flyctl downloads
- **SIGNAL:** run 42464350852 failed in `Set up flyctl` with "Unexpected HTTP response: 504" three times in 35 seconds (08:47:14–08:47:49Z), before flyctl ran; capsule #7106 within minutes. `35c754d` adds a `docs/research/**` page, a runtime change for the dashboard, so production stayed one research page behind `main` until the next push, and `deploy-bots` was skipped behind it.
- **ROOT CAUSE:** GitHub's release-asset host returned 5xx for longer than the action's own three tries cover. The version was already pinned, so this is the asset download, as on 10-12 and 10-26. The earlier entry chose ledger-only because catch-up re-runs every 15 minutes; `release · deploy` has no tick, so each failure there leaves production behind until the next push and costs a red `main`, a capsule and a repair session.
- **PREVENTION:** script, held for Eric (workflow file, boards the platter). Both Fly jobs in `pipeline.yml` keep the first `Set up flyctl` on `continue-on-error` under `id: flyctl`, pause 60 seconds, and run one more attempt that alone can fail the job. `tests/arch/workflows.spec.ts` pins the shape: id, the conditional, the pause, the same pinned action and version (10 assertions, all red against the old file).
- **SIDE QUESTS:** `bots-catchup.yml`, `autonomy-ops.yml`, `fly-logs.yml` and `companion-eval.yml` set up flyctl once each. Catch-up re-ticks; the rest can take the same shape if a download failure turns up there.

---

### A PR with no checks at all sat 16 hours: the watcher looked only for a ghost suite
- **SHA:** n/a   **DATE:** 2026-11-08   **STATUS:** closed
- **RECURS:** The same severance, one hop over — a PR opened by `GITHUB_TOKEN` gets no checks at all
- **SIGNAL:** #7089 (`feedback/7077`) opened 02:19Z with no check runs and no check suite. Nothing named it, and #7077's next two parts waited behind it. Eric asked "what is the current WIP?" at ~18:20Z, and only then did a session look. Detection lag about 16h. Close and reopen from a real account ran `verify` green in minutes.
- **ROOT CAUSE:** the 08-17 entry's side quest ("PR open N minutes with zero check runs") was built as `stuck-pr-decide.mjs`'s `headless` kind, keyed on a ghost suite. A PR opened by the Actions job token emits no event, so it has no suite, and `judgePr` returned null. `headless` also had no act: its fix was advice text in a digest. Upstream, #5936: a build that outlives its 1-hour App token falls back to the job token (#5935, #7084, #7089).
- **PREVENTION:** rank 1. `judgePr` names a head with zero required runs and zero Actions suites `headless` after 30 minutes, and the audit's act stage gives it one commit from the App identity (`update-branch`, else an empty commit), once per head SHA. Detection lag goes from "until someone asks" to the next push to main after 30 minutes.
- **SIDE QUESTS:** main was red 08:46Z–13:22Z; a PR whose `verify` ran in that window stays red after main recovers, because red is "somebody else's signal" here (#7108 is the lead).

### A drift round stopped after its first step on a Mac, and a session counted 36 unrefuted proposals as fixes
- **SHA:** n/a   **DATE:** 2026-11-08   **STATUS:** closed
- **SIGNAL:** Eric, 2026-11-08 00:41Z: "any reason the task stalled/stopped? why not finish?" The run started about 21:30Z on 2026-11-07. Its first `blocked` check, a red pre-push verify on `tests/arch/ship-platter.spec.ts`, was in the journal within half an hour. At 23:54Z the session read 35 such results as finished fixes, put them on a wave branch and reported "36 fixes". Detection took about 3 hours, and his question, not a check.
- **ROOT CAUSE:** Three mechanisms.
  (1) The chore verified per push. Check and apply each pushed through the full pre-push verify, which `scripts/verify-locked.sh` runs one at a time per machine, so the run moved one item per verify. On macOS that verify always failed on one spec: `tmpdir()` is a symlink into `/private`, so `envelope-scan.mjs`'s raw direct-run check never matched (#7045, #7068). A `blocked` check ends grind's chain, so no refute or apply ran.
  (2) "Land every `done` branch" was a sentence, and nothing tested that a branch had been refuted, so commits existing were counted as work done. That is the census entry's shape (2026-10-09): it measured "did a step leave something", not "did the item reach the state it was meant to".
  (3) grind suffixed the chain's trailing outcome script `· check`, the check role's own label, so a journal tally read script results as checks.
  What else crosses this system: every push an agent makes (check, apply, `ship open`, a platter board) runs the same pre-push verify, so one platform-only red stopped them all at once. A DNS outage then killed 44 agents mid-step; each item was re-run from the step it had reached.
- **PREVENTION:** script + spec. `scripts/drift-wave.mjs` builds the wave from git alone and lands a branch only when the refuter's verdicts are on it and every killed finding is reverted (`tests/scripts/drift-wave.spec.ts`; four planted bugs each turn it red). The chore (`docs/grind/instruction-drift.instructions.md`) pushes every role with `--no-verify` and verifies once, on the wave PR's union, with a dated falsifier, and its after-run steps call the script. `.claude/workflows/grind.js` now suffixes an unlabelled script step `· script`. The macOS red itself: #7045, #7068, and the protected half on #7080.
- **SIDE QUESTS:** a grind breaker for many items blocked by one cause, and one end-of-run retry for agents an outage killed (→ docs/IDEAS.md).

---

### A lo-fi round format became a standing rule before Eric had judged it, and failed the same day
- **SHA:** n/a   **DATE:** 2026-11-07   **STATUS:** closed
- **SIGNAL:** Eric on the redrawn #6948 round page, 2026-11-07: "The format is still difficult for me to understand". The format had reached `main` as a rule within the hour (#7007 → PR #7011), so detection took hours, and only because he opened the page.
- **ROOT CAUSE:** #7007 was filed `ready` to codify the side-by-side compare view while its first instance was still waiting on his read. The feedback lane builds a `ready` issue at once, so the rule landed in `docs/PATTERNS.md` → *Lo-fi shapes* and `docs/process/REDESIGN.md` → *Process changes*. That broke the page's own "Only a settled change gets a line" rule (Eric, 2026-10-14) one step upstream: the change hadn't settled yet. Both #6948 formats were also hand-built outside the redesign kit, with no real Today frame, no pins and no Done (three-reader study, summarized on #6948).
- **PREVENTION:** doctrine — `docs/process/REDESIGN.md` → *Process changes*: an issue that would write a round format into that page or `docs/PATTERNS.md` is filed without `ready` until his read-back settles it. `docs/PATTERNS.md` → *Lo-fi shapes* now points rounds at the kit instead of a hand-built format (#7017). Not a gate: `ready` is applied by hand on filing, and no script can tell whether a format has been judged.
- **SIDE QUESTS:** none.

---

### `route` red on main: the audit step skips a spent api budget and stops re-reading the router's deps
- **SHA:** bbe6f53   **DATE:** 2026-11-07   **STATUS:** closed
- **COVERS:** 2302e46 9c9abd5 6be9692
- **SIGNAL:** 8 failed run(s) of `Moneypenny Events (event-research automation)` → `route` on `main`, the first [42185658675](https://github.com/ejclark/skynet-capital/actions/runs/42185658675) at 2026-11-06T08:09:22Z. Repair capsule #6942 filed 2026-11-06T08:13:44Z, closed 17h later by #6998.
- **ROOT CAUSE:** Run [42321492817](https://github.com/ejclark/skynet-capital/actions/runs/42321492817) failed at `Audit for stalls & conflicts`. Its log: `issues/5365/timeline … returned error: 403 … GitHub said: API rate limit exceeded for installation ID 157155153`. The repair lane matched the job name and reopened #6942. But the breaker bug #6942 tracked (a cancelled, stepless research leg) was fixed in platter #6967 at 00:23Z, and the breaker's own step, `List due events`, is not the step that failed here. Two things in `scripts/moneypenny/index.mjs` `main()` let a spent budget turn `route` red: 1. `gatherDeps(ctx)` ran before the audit-mode branch, so `--audit` paid the router's full read and threw it…
- **PREVENTION:** spec — `tests/scripts/moneypenny/budget.spec.ts` (#6998).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### `route` red on main: protected-path changes — 2026-11-06
- **SHA:** 13d5950   **DATE:** 2026-11-07   **STATUS:** closed
- **COVERS:** a39f49c 6ff1d62 555261f
- **SIGNAL:** 5 failed run(s) of `Moneypenny Events (event-research automation)` → `route` on `main`, the first [42185658675](https://github.com/ejclark/skynet-capital/actions/runs/42185658675) at 2026-11-06T08:09:22Z. Repair capsule #6942 filed 2026-11-06T08:13:44Z, closed 16h later by #6967.
- **ROOT CAUSE:** One merge clears every protected-path change below; the boundary does not move, only its cost. **Either button lands it** — a merge commit keeps items in `main`; a squash reverts one through `platter revert`. Each item was verified green on the union as it boarded; this PR is that union's first CI run.
- **PREVENTION:** spec — `tests/arch/research-circuit-breaker.spec.ts` (#6967).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### A publishing wrapper dropped `since`, so two held folds re-read whole audits in production while every spec stayed green
- **SHA:** c2e4ebe   **DATE:** 2026-11-01   **STATUS:** closed
- **SIGNAL:** `npm run stability:budget` on `main` (`a839e593`) FAILed `/api/wire` at 160 ms. A CPU profile of 15 warm Wire requests inside the budget container showed `ladderEvidenceFrom`, the whole-read fallback, running on every request. The cost landed earlier the same day with #6577 (the ladder's held fold) and #6585 (Activity's held order origins), so detection took hours. It came from the budget run's timing, which CI only prints.
- **ROOT CAUSE:** `publishingOrderAuditLog` (`src/observatory/activity-publishing.ts`) rebuilt the audit log as an object literal holding only `record` and `list`. It never forwarded the optional `since` that `JsonlOrderAuditLog` gained later. A held fold reads a missing `since` as "an in-memory store, read it whole", which is the right fallback for offline mode and specs and is silent in production. Three nets missed it, each for its own reason. Every fold spec was built on the bare log. The whole-read scan exempts fallbacks by design. The budget run's latency is advisory. The retro's question, "what else wraps a store this way?", found only the four publishing decorators in that file. `src/research/spot-checks.ts` builds a port with no `since`; it does not wrap one.
- **PREVENTION:** spec — `tests/observatory/activity-publishing-forwarding.spec.ts` (#4612 slice 10) builds each publishing decorator over the store production builds and fails when the wrapper offers fewer methods than the store. It went red with #6597's forwarding line removed. A `since` added to the ladder-progress log tomorrow fails there until its wrapper forwards it. #6597's own spec still guards the audit's `since` behaviour.
- **SIDE QUESTS:** a held fold could warn once when it falls back in live mode, which would turn the next silent fallback into a log line → docs/IDEAS.md.

---

### The server crashed on clicks: 16 runtime defects merged with empty or fixture-sized data as their only runtime evidence
- **SHA:** n/a   **DATE:** 2026-10-04   **STATUS:** closed
- **SIGNAL:** Eric, 2026-10-04: "the web application continues to crash after clicking on links in the application. This is after several sessions fixed memory intense issues." #4612's 43-agent audit reproduced two crashes. Opening Accounts OOM-killed a 512 MB container, because Pulse built an `Intl.DateTimeFormat` per stored sample, about 27 MB per day of history. A tab older than a deploy blanked the whole app on a changed route, which 45 of 49 frontend deploys did. Members or the audit found every one of the 16 defects; no gate found any. The Pulse formatter dated from #599 (2026-08-26) and reached the Accounts page with #3995 (2026-09-29).
- **ROOT CAUSE:** five process causes.
  - **Runtime evidence came only from data that cannot grow.** Offline mode swaps three ledgers for empty in-memory stores, and fixtures are 12 KB. 0 of the 16 entry PRs measured memory, latency or production-sized data.
  - **Every gate measured code shape or pipeline spend, never the server at runtime.** Two shape gates pushed toward the costly code. dupe-scan's frozen budget made `marketDayKey` the one shared helper that built a formatter per call (#599). A clone-budget cycle shared the spread read that 12 stores use (#236).
  - **Production incidents never reached this ledger.** Two OOMs left 0 entries, and `docs/ENGINEERING.md` called data volume "a red herring".
  - **Nothing tested across a deploy,** at about 52 restarts a day.
  - **Throughput outran the design horizon.** 8 of the 16 entry PRs merged on 2026-08-28 from one session. Lanes moved 3 heavy reads onto hotter paths (#790, #1377, #3995) without re-pricing them.
- **PREVENTION:** gate, plus a doctrine fix.
  - The CI `stability budget` job (#4617, item 14 of platter #6576) runs the built server in a 512 MB container on 180 days × 12 participants and clicks every common GET. Memory, OOM, exit and 5xx block; time prints (#6586).
  - `scripts/whole-read-scan.mjs` (#6510; 18 sites grandfathered, now 1) and `scripts/intl-scan.mjs` (#6571) fail a new instance of the two code patterns.
  - Route error boundaries and a one-time reload for a stale chunk (#4635). Live channels reopen after a restart (#4984).
  - Production telemetry: a 60 s memory gauge, `/healthz`, an `incident` issue on an unclean restart, and a client error beacon (#4983). Deploys that change no runtime code skip the restart (#4839, platter #5852).
  - `docs/ENGINEERING.md`'s cap paragraph no longer calls volume a red herring. A new paragraph names the three checks (#4612 slice 10).
  - Since #4983 (2026-10-09): 0 OOM kills. One unclean restart (#5525, 2026-10-16) was a Fly host outage at 104 MB.
- **SIDE QUESTS:** dupe and clone budgets count definitions, not calls, so consolidating a costly helper hands its cost to every caller. Whether those scans should flag a consolidated helper that allocates per call → docs/IDEAS.md.

---

### Research pages OOM-killed the dashboard: every request re-parsed the whole research corpus four times
- **SHA:** 3be1f71   **DATE:** 2026-10-03   **STATUS:** closed
- **SIGNAL:** on 2026-10-03, members moving around the app OOM-killed the 512 MB dashboard. One `/api/research` visit took RSS from 118 to 796 MB. The release smoke failures that day are banked under "Four web release failures on 2026-10-03: a boot that never bound, an OOM, and a closed Fly socket". The pattern dated from #387 (2026-08-17), so it ran 47 days. No gate saw it; members did.
- **ROOT CAUSE:** `shelfJson()` called `listResearch()` once and again inside `eventCalls`, `ledgerDigests` and `shelfSymbols`. That re-read and parsed every doc four times per request, about 350 MB of garbage. #387 wrote the read when the corpus was 29 docs (0.3 MB). By October it was 1,337 docs (33.5 MB), 46× the docs, mostly from the research lane. A store that grows every day by design was read whole on a request path. The e2e corpus frozen at 20 docs (2% of production's bytes) hid the cost. The fix's first memo still held about 170 MB, because a regex match is a V8 sliced string that pins its whole source file. `structuredClone` on insert detached it. The fix was proven under `--max-old-space-size=200`, a heap cap, which cannot see native memory.
- **PREVENTION:** script. #4519 parses the corpus once per corpus fingerprint and stores detached copies. #4636 (`2315196`) detached the remaining 3 sites: cold `/api/research/calendar` went from +104 to +37 MB. The budget run copied the real research shelf into its container but never requested it. #4612 slice 10 adds a `research` phase (`researchGets` in `scripts/stability/budget-lib.mjs`): R&D's calendar, shelf and coverage, cold then warm. It is judged on breakage and the run's peak, because the cold build is paid once per process by design. Measured 2026-11-06: those three add 0–2 MB, run PASS at a 268 MB peak.
- **SIDE QUESTS:** the same phase with the forward-test register in it failed twice. The register's cold render added 66–91 MB and peaked at 347–351 MB. It stays out of the phase until #6957 (`bug`, `fast-track`) brings it under budget; production has had no OOM since 2026-10-09, so the cost is headroom, not a crash.

---

### The dashboard ran under tsx for 69 days on a 512 MB machine until it OOM-killed in production
- **SHA:** 499c9ce   **DATE:** 2026-10-01   **STATUS:** closed
- **SIGNAL:** Fly logs, 2026-10-01 02:26: `Out of memory: Killed process … anon-rss:364460kB` on the 512 MB machine, 96 s after boot, then eight proxy `connection reset` errors, which members saw as 502s. The runtime came from #2 (2026-07-24), so it ran 69 days. Members found it, not a gate, because production logged no memory.
- **ROOT CAUSE:** #2 chose a "host-agnostic image (Node 24, `tsx` runtime, no build step)". Production started as npm → the tsx launcher → node with the tsx loader, compiling TypeScript in memory. That was 3 processes and about 295 MB RSS at boot, leaving about 200 MB for requests. #2's evidence was "80 specs pass". 512 MB was never discussed, and nothing in the pipeline could measure RSS: every gate was static.
- **PREVENTION:** script. #4425 runs one plain-node process on an esbuild bundle (`node dist/serve.mjs`), about 86 MB at boot. The class is now gated. The CI `stability budget` job boots `fly.toml`'s own start command (`flyCommand` in `scripts/stability/budget-lib.mjs`) in a 512 MB container and fails on boot or run peak over 300 MB. Production's run marker (`src/server/run-marker.ts`, #4983) opens an `incident` issue after an unclean restart, so the next OOM is filed within a minute of the reboot instead of after members report 502s.
- **SIDE QUESTS:** the bots app still runs under tsx on 512 MB (`fly.bots.toml`: `npm run run:autonomous`), the half #4425 left as a follow-up, and no budget measures it → docs/IDEAS.md.

---

### `sync project status` red on main: re-check the issue's own board lookup after a lost add race
- **SHA:** 820913d   **DATE:** 2026-11-03   **STATUS:** closed
- **COVERS:** a073793
- **SIGNAL:** 1 failed run(s) of `Moneypenny Events (event-research automation)` → `sync project status` on `main`, the first [41595337432](https://github.com/ejclark/skynet-capital/actions/runs/41595337432) at 2026-11-03T07:17:29Z. Repair capsule #6775 filed 2026-11-03T07:18:31Z, closed 22m later by #6779.
- **ROOT CAUSE:** Filing #6774 applied several labels at once, so three `sync project status` runs raced. Two added the item; the third got `Content already exists`, then re-read the whole board three times (07:17:49Z–07:18:11Z) and never saw the item, so it threw the fail-closed "archived" error and turned `main` red. A sibling run 23s later found the same item immediately through the per-issue `projectItems` lookup (#4439). The whole-board list lags far longer than #3979's 6s backoff assumed; the per-issue index did not.
- **PREVENTION:** spec — `tests/scripts/moneypenny/projects-per-issue-lookup.spec.ts`, `tests/scripts/moneypenny/projects.spec.ts` (#6779).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### `sync project status` red on main: skip with a warning when github faults a card write on every retry
- **SHA:** 388fa0f   **DATE:** 2026-11-02   **STATUS:** closed
- **COVERS:** e313ff7
- **SIGNAL:** 1 failed run(s) of `Moneypenny Events (event-research automation)` → `sync project status` on `main`, the first [41478541177](https://github.com/ejclark/skynet-capital/actions/runs/41478541177) at 2026-11-02T16:08:29Z. Repair capsule #6746 filed 2026-11-02T16:09:50Z, closed 17m later by #6748.
- **ROOT CAUSE:** Run [41478541177](https://github.com/ejclark/skynet-capital/actions/runs/41478541177) went red on `sync project status` for #5719: `gh project item-edit` got GraphQL's internal error on all three of #4675's retries. Nothing in our code was wrong, and the reconcile job in `board-sync.yml` (run 41478634800, 16:09:49Z) logged `#5719: "Building now" → "Ready"` and `1 drifted, 1 fixed, 0 failed` 48 seconds later. The red run produced only a repair session. #4438 already set the rule that a display which can't be written warns and stays green; this applies it to the other GitHub-side cause.
- **PREVENTION:** spec — `tests/scripts/moneypenny/projects-sync-rate-limit-skip.spec.ts` (#6748).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### The queue ran one verify at a time, and the third in a row still froze the laptop
- **SHA:** n/a   **DATE:** 2026-11-02   **STATUS:** closed
- **RECURS:** The verify queue was off on the one machine that runs the fan-outs, and its spec was skipped for saying so
- **SIGNAL:** Eric, 2026-11-02: "the laptop froze and i had to perform a hard reboot". In the 2026-11-01 load test five builders shipped within 6 s, and the queue ran their verifies one after another: about 100 s, then 402 s, then over 15 minutes with no result, on battery with a game in front, then the freeze. The same night a verify started with the lid closed; a thermal-emergency sleep took 13 minutes out of it, it failed on 5 s timeouts after 798 s, and its nine failed spec files passed within seconds afterwards. That red read as a mistake.
- **ROOT CAUSE:** the queue bounds how many verifies run, not how hard one runs. One verify starts every check at once at the priority of whatever launched it, and each test runner starts one worker per core but one: 18 test workers on the 10-core laptop, about 11 GiB scaled from a measured 4.8 GiB peak on a 4-core cloud session, all competing with the app in front. Nothing told a failure the machine slept through from a real one. And `ship.sh push` retried a refused pre-push hook as a network blip, running a red tree's verify five times in a row. CPU against memory as the cause of the freeze is still not proved: the sampler wrote to `/private/tmp`, which the reboot wiped.
- **PREVENTION:** script, unproved on a Mac. `scripts/verify-locked.sh` runs a verify under `taskpolicy -c utility` (not `-b`, which keeps it to the efficiency cores), caps both test runners through `SKYNET_TEST_WORKERS` with the measurement beside the number, refuses when a closed lid would sleep the machine (no display attached) before it queues and again when its turn comes, and calls a failure the machine slept through no result (exit 75, no meter row). `ship.sh push` stops at the hook's `pre-push:` line. `tests/scripts/verify-locked-laptop.spec.ts` stubs taskpolicy, ioreg and sysctl through PATH, and each of eleven planted bugs turned it red. It is unproved until one timed verify runs on the laptop with something in front. Falsifier, 2026-11-30: a verify freezes the laptop again, or low priority pushes one past 5 minutes with nothing else running.
- **SIDE QUESTS:** `withFileLock` waited forever on a lock path it could not read (#6706, fixed in #6710). Most of a verify's peak memory is its first half-minute → docs/IDEAS.md. The memory-history spec was red for every root runner since #6612, which ruled out a green local verify in any cloud session; #6707 fixed it on main while this was in review.

### A cleanup loop with an empty filter removed 115 worktrees, at least 51 of them other sessions'
- **SHA:** n/a   **DATE:** 2026-11-01   **STATUS:** closed
- **SIGNAL:** the script's own last line said "removed 115 worktrees". Its subagents' transcripts name 64 worktrees for that session, so at least 51 belonged to others. Noticed on reading that line, about seven minutes after it ran. Nothing failed: the run exited 0.
- **ROOT CAUSE:** a session hand-rolled a loop over `.claude/worktrees/*` instead of using `npm run worktree:sweep`, which already exists and prints keep or remove and why. Its keep-list was built with an unquoted pipe (`ours=$(...)a|b|c`), so the assignment ran in a pipeline and the list stayed empty, and `grep -E "^()"` matches everything. Then it did not look at the target first: no dry run printed what would go. `git worktree remove` saved most of the work by refusing dirty folders, and branches survive it. What was lost: gitignored files in those folders (installed packages, logs, local data, any `.env` copies), and no local snapshot exists to restore them. One open session's worktree was among them, and it was put back on its branch at the same commit. Nothing running was hit. The 156 commits no ref pointed at are pinned under `refs/recovered/2026-11-01/`.
- **PREVENTION:** gate. `scripts/hooks/guard-bash.mjs` refuses `git worktree remove` on a computed path or through `xargs`, and points at the sweep. It reads the command text, so a loop inside a script file still escapes it, and that is said here rather than implied away. Since #6698 it reads that text the way a shell runs it: an indented loop line, an env, `sudo`, `time` or `eval` prefix, `sh -c`, a brace group, a function body and `find -exec` are refused, and text that only names the command (a heredoc body, a commit message) is allowed. The general rule stays a doctrine in the harness: before deleting, look at the target.
- **SIDE QUESTS:** none.

### The verify queue was off on the one machine that runs the fan-outs, and its spec was skipped for saying so
- **SHA:** b4ad1ba   **DATE:** 2026-11-01   **STATUS:** closed
- **SIGNAL:** Eric asked whether a game in another window had stalled the agents. It had not: 2.5% of one core, 143 CPU minutes in 23 hours, no sleep, no thermal warning, no swap. The load was ours, 85 on 10 cores with 0% idle, and all 8 verifies `ship.sh open` logged from 10:00 to 12:00 local failed, against 35 green and 9 red in the three hours before. One verify alone takes 78 seconds and passes 15,885 tests; run together they took over ten minutes and failed. Agents sat in ten-minute tool calls, and 3 of 5 builders in one batch came back with no PR. First detectable 2026-10-26 13:13Z, when the first Mac run printed `running unlocked`; sharper at 10-27 03:29Z, when the specs failed on a Mac and were skipped. Detected 2026-11-01 18:12Z: a lag of 5.6 days. The warning line sits in 25 of that day's agent transcripts, and this session had written "laptop load 58-77" down as a follow-up hours earlier instead of chasing it.
- **ROOT CAUSE:** `verify-locked.sh` (#5548) was measured on a 4-core cloud session, took flock(1), and treated "no flock" as a rare box to run unlocked on. flock(1) is util-linux, so that box is every Mac, and the Mac is where local fan-outs run. Three things then hid it. A warning went to a log nobody reads for its own sake. A spec that failed on a Mac was read as the spec's fault and skipped (#6324). `docs/DELEGATION.md` told agents "you never need it to clear load", so the 25 who saw the line had no reason to doubt the queue. What else crosses this system: workflow agents. A verify past the ten-minute tool ceiling has to run in the background, and a workflow agent ends with its turn, so overload turned into lost work rather than slow work. Bare `npm test` runs also bypass the queue: 4 against 28 full verifies in those batches, left as they are.
- **PREVENTION:** gate. perl takes the same kernel lock where flock is missing; `tests/scripts/verify-locked.spec.ts` runs for each tool a machine has, and one unskipped spec fails if this machine runs unlocked, so a Mac and CI both prove the queue. A bug list written without sight of the spec caught 24 of 31 on its first run; four survivors became specs, and the other three are in the flock path, which CI's Linux run has and a Mac cannot run. Doctrine in `docs/ENGINEERING.md`: a spec red on one machine is a finding about that machine. A gate on `skipIf` itself would be ceremony: the repo has two. `docs/DELEGATION.md` and the worker agent now say how to wait for a queued ship without ending the turn.
- **SIDE QUESTS:** queue wait and run time per verify, the specs that a load of 30 turns red, and a fan-out's verify budget → docs/IDEAS.md.

### Every worktree agent's first git command was refused for weeks, and the blame sat on the wrong guard
- **SHA:** n/a   **DATE:** 2026-11-01   **STATUS:** closed
- **SIGNAL:** nearly every builder in one day's #6470 batch reported that plain `git` is refused and `npx biome` fails with "could not determine executable". A count over 148 agent transcripts: 114 refusals with `rtk` named in them, across 24 agents, and 14 failed biome or lint runs across 5. `docs/DELEGATION.md` had carried the workaround since #5055.
- **ROOT CAUSE:** neither failure was in this repo. The user-level rtk hook rewrites a command before the harness's worktree check reads it. `git status` became `rtk git status`, which the check refuses because it cannot tell where rtk would run it; a glob, variable or pipe in rtk's operands is refused the same way. `npx biome check x` and `npm run lint` became `rtk lint …`, which looks for ESLint or a package called `check`, in every session and not just worktrees. Reports called it "the guard", so the fix was first looked for in `scripts/hooks/guard-bash.mjs`, whose text never matched the refusal. Grepping for the refusal's own words is what showed it was not ours.
- **PREVENTION:** script. `scripts/hooks/guard-bash.mjs` hands back as written any isolated agent's command that names git (96 of the 114 refusals) and, in every session, biome and the lint script; `tests/scripts/guard-bash.spec.ts` pins it. Globs and variables handed to `rtk grep` stay with rtk on purpose, since taking them too would give up its savings on 85% of agent commands, and the absolute path passes there. The harness's check still reads the result, so aiming git at the shared checkout stays refused. A hook racing another hook is not a guarantee, so the lasting fix for biome and lint is user-level and Eric's: an rtk exclusion for `npx biome` and `npm run lint`.
- **SIDE QUESTS:** agents still lose calls to the check's own shape rules (a loop or `$(…)` around git, `bash f; echo $?`, a variable passed to sed or node), and the rule never reached an agent's prompt: it lived only in `docs/DELEGATION.md`.

### A merged crash fix stayed dark for days because its last step was a paste nobody ran
- **SHA:** n/a   **DATE:** 2026-11-01   **STATUS:** closed
- **SIGNAL:** an unrelated audit of agent memory (#6470) found no green push of `pipeline.yml` in 200 runs and `fly status` showing the bots machine `stopped`. The second stop dates from about 10-25, so the fleet was down for most of a week, while #5955 sat on `needs-eric` asking for a terminal paste.
- **ROOT CAUSE:** two gaps, stacked. flyctl reports a stopped machine as a good state, so no deploy could start it, and the crash fix from #6004 could not run. And the human step was wrong for its human: `CLAUDE.md` still prescribed a paste, two days after Eric ruled terminal commands out in a memory autonomous lanes cannot read. One `fly machine update` and one start restored the fleet on the first attempt. The second stop's own cause was not recovered: the log buffer had rolled off.
- **PREVENTION:** script. `scripts/bots-start-stopped.sh` starts a stopped machine on deploy, rollback and catch-up, keeps the exit record and a named cause on an issue, and stops after 3 starts in 6 hours (held PR #6476). Doctrine: `CLAUDE.md` now states the no-terminal rule. A silent machine that is still running stays uncaught, which the first `/dream` review proposed as a market-hours alarm.
- **SIDE QUESTS:** my first draft of the script posted raw log lines to an issue in this public repo, and app logs can carry member emails. A read of `.github/workflows/fly-logs.yml`'s header caught it before merge. A rule worth keeping: anything a lane posts to GitHub is public.

### `(the failed job could not be read)` red on main: keep re-reading a run's jobs while one still reads as running
- **SHA:** 39d7201   **DATE:** 2026-10-30   **STATUS:** closed
- **COVERS:** fd87f45
- **SIGNAL:** 1 failed run(s) of `Pipeline` → `(the failed job could not be read)` on `main`, the first [41121443220](https://github.com/ejclark/skynet-capital/actions/runs/41121443220) at 2026-10-30T20:13:03Z. Repair capsule #6406 filed 2026-10-30T20:21:38Z, closed 18m later by #6413.
- **ROOT CAUSE:** Pipeline run 41121443220 failed at `release · deploy bots` → `Smoke test the bots release` — the same stopped-machine fault #5955 already tracks (`needs-eric`, the `bots-revive.sh` paste). Its `deploy bots` job completed 20:17:56 and the run concluded 20:20:21, but every jobs read from 20:20:27 to 20:21:38 still showed that job `in_progress`. #6356's one-minute re-read ran out, so the lane filed #6406 under the unread signature instead of commenting the recurrence on #5955, and dispatched this repair session to re-diagnose a known fault. A job still running on a concluded run is positive proof the read is stale, so that case — and only that case — earns a longer wait.
- **PREVENTION:** spec — `tests/scripts/moneypenny/repair.spec.ts` (#6413).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### `(the workflow never started)` red on main: never file a parsed run as a rejected workflow file
- **SHA:** d350998   **DATE:** 2026-10-30   **STATUS:** closed
- **COVERS:** ae01b5f
- **SIGNAL:** 1 failed run(s) of `Pipeline` → `(the workflow never started)` on `main`, the first [41103012157](https://github.com/ejclark/skynet-capital/actions/runs/41103012157) at 2026-10-30T17:59:45Z. Repair capsule #6356 filed 2026-10-30T18:10:29Z, closed 18m later by #6358.
- **ROOT CAUSE:** Pipeline run 41103012157 failed at `release · deploy bots` with the same signature as #5955. The bots machine is `stopped`, waiting on Eric's revive paste. The triage read the run's jobs 48s after it completed and saw no failed job; GitHub's jobs read was lagging, and the same endpoint answered 502 minutes later. The lane then fell through to `parseFailure` and filed #6356, "the workflow never started". The run was named `Pipeline` and had five jobs; its own evidence text claimed the name was the file path. Two costs followed. A repair session went hunting for a syntax error that `workflow-lint` says does not exist. The real recurrence also never reached #5955, which carries `needs-eric`, s…
- **PREVENTION:** spec — `tests/scripts/moneypenny/repair.spec.ts` (#6358).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### `sync project status` red on main: keep github's reason when a rest read fails, so a rate limit skips the board sync
- **SHA:** 872cb69   **DATE:** 2026-10-26   **STATUS:** closed
- **COVERS:** 09e8710 3c47942
- **SIGNAL:** 2 failed run(s) of `Moneypenny Events (event-research automation)` → `sync project status` on `main`, the first [40421267754](https://github.com/ejclark/skynet-capital/actions/runs/40421267754) at 2026-10-26T23:39:48Z. Repair capsule #6224 filed 2026-10-26T23:40:27Z, closed 15m later by #6227.
- **ROOT CAUSE:** Runs 40421267754 and 40421270593 started within two seconds of each other. Both `sync project status` jobs failed reading issue #4619 with `curl: (22) The requested URL returned error: 403`. Earlier and later runs with the same `PROJECTS_PAT` were green, and the two concurrent hits look like a burst (secondary) rate limit. The log cannot prove that, and that missing evidence is the bug. `ghRest` called curl with bare `--fail`, which throws away the response body. GitHub's explanation was lost, and #4438's soft skip, which keys on the rate-limit phrase, had nothing to match. So a display-only job reddened `main` and opened a repair issue.
- **PREVENTION:** spec — `tests/scripts/moneypenny/ghrest-error-body.spec.ts` (#6227).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### The learning-loop checks posted to a log nobody read, so five sat 4–16 days past due and one never posted at all
- **SHA:** n/a   **DATE:** 2026-10-26   **STATUS:** closed
- **SIGNAL:** on 2026-10-26 the registry (`docs/process/LEARNING-LOOP.md` → *Loops running now*) held five rows whose checks `loop-check.mjs` had posted to #5724 on 10-18 and 10-22, with output, falsifier and a "settle it" line, and not one had moved. Their dates ran 10-10 to 10-21, so they were 5 to 16 days past due. A sixth row, Member studies, read "the next fixed-build control … due by 2026-10-17" and never posted, because the scan only reads a date that *leads* its cell. Nothing alarmed; a surge-pass sweep found it by reading the tracker.
- **ROOT CAUSE:** the loop was automated through *sense* and the measuring half of *act*, and then stopped (`LEARNING-LOOP.md` → *The loop census*: sense · decide · act · verify · remember). `loop-check.mjs` says plainly that it never decides; it handed the decision to "the owner" by posting to a standing log. A log is a place things go, not a queue anyone pulls from, so nobody's pull ever reached the decision. The buried date is the same gap one level down: a cell format only a person could read, checked only by a person.
- **PREVENTION:** script + gate. (1) **The decide step is routed:** on the push tick, a posted check whose row still carries the same date 3 days later opens or updates ONE `feedback` issue (found by a marker, filed `ready` under the small-ask rule, never `needs-eric`). It lists each row with its post, and its EARS criteria forbid ending a loop whose owning issue is open. Its first test was today's five rows, read from #5724's real comments in a dry run (`--registry`); specs in `tests/scripts/loop-check.spec.ts`, including the issue-lint pass. (2) **The lint:** `buriedDates()` flags a running row whose Next check cell carries a date without leading with it, warns on every tick, and fails a live spec over the registry. A dateless event trigger ("on each sweep…") stays legal. (3) This PR settled the six rows: each got a recorded verdict and a later date, or an end (Lane work leaves Needs-you, owner closed).
- **SIDE QUESTS:** the same "post to a log, hope someone reads it" shape exists wherever a lane's output is a comment on a tracker issue rather than an item in a queue. The 2026-10-18 loop census counted the stages a person still does; re-run it against this fix → `docs/process/LEARNING-LOOP.md` census, next pass.
### A debounce skip counted as proof — the capsule erosion check cleared `needs-eric` from a deploy that never ran
- **SHA:** n/a   **DATE:** 2026-10-26   **STATUS:** closed
- **SIGNAL:** none fired. On 2026-10-25T02:18Z the `--audit` tick removed `needs-eric` from #5955 (bots down since ~10-22) as "passed on the last 3 pushes"; two of the three runs (40153426584, 40152637913) were preflight debounce skips that never deployed, and the job failed again minutes later. Recurrences then piled up as `Failed again` comments with no label, no orphan flag and no repair until Eric re-applied the label by hand on 10-26T11:40Z — ~33 hours.
- **ROOT CAUSE:** three predicates in `scripts/moneypenny/capsule-stall.mjs` each trusted a proxy. (1) `jobPassed` read the job's conclusion, and a job whose preflight skips every real step still concludes `success` — the capsule's own `Failing step` row (here `Smoke test the bots release`) was never consulted. (2) The orphan check skipped any capsule carrying the eroded marker, forever, so a recurrence after a false clear could never re-arm it. (3) `hasLinkedPr` counted any merged PR that mentioned the capsule — mention-only #5982 (merged 10-23) kept #5955 "linked" through every later recurrence.
- **PREVENTION:** script — the erosion check now reads the capsule's failing step and counts a run only when that step ran green in every leg (skips leave the run out, paging up to 20 completed pushes; a failure ends the streak); a trusted `Failed again` after the eroded comment lifts the orphan suppression; a merged PR counts only if it merged after the latest recurrence. Fixtures built from jobs 121050112951, 121048415887 and 121047616850 in `tests/scripts/moneypenny/capsule-stall.spec.ts` (#6076).
- **SIDE QUESTS:** none — the general shape ("`success` is not the same as *did the work*") is worth checking wherever else a job conclusion stands in for an outcome; the deploy smoke step is the honest signal for the deploy jobs.

---

### The bots app sat down for four days while 76 merges went red and the deploy dashboard said it was current
- **SHA:** n/a   **DATE:** 2026-10-26   **STATUS:** closed
- **COVERS:** 163a218 d350ff4 b40f9be 400be19 94ccff6 3c13340 3b0f6e1 02a5a16 4ed776e 355bf2f 212d1e1 565c554 31c8fdf 105bd00 166b804 18f73da 595a2c4 ddb4b92 f8dcf38 a73b7e6 baf8c08 dd03843 aa617c9 d70330b 9a5be05 be71581 2841b21 1c4ae80 ecef393 813aaf5 3d4cad8 3752f76 6c50c86 0b8928a fd1a643 9ec3e2d 964fc38 4a70bdf 8c87887 89a7651 64a14f2 50806c8 fee38c2 e7e8b04 d657687 73b9c9e 59867ef 648d8a4 791b129 3242624 3530d12 56203e0 88925b3 b4ad1ba 9ca4ca0 a996bb9 47f941d 1be2ad5 4f1582b a5f2609 554c188 ea64873 1a2fa27 e18616f 7c2a5c7 a2d3e5a dd4769a 14389ca aad790a 68fa154 d3460d0 1fe18ce cb247aa b8ee234 86a31bf efeadc0
- **SIGNAL:** every push to `main` from 2026-10-22 17:24Z (`163a218`, run [39822385658](https://github.com/ejclark/skynet-capital/actions/runs/39822385658)) to `efeadc0` on 2026-10-26 failed `release · deploy bots`: 74 on `Smoke test the bots release` ("machine never reached started … AND the controls bridge never armed"), two (`3b0f6e1`, `02a5a16`) on `Deploy bots` with a 404 for the reused web image's manifest. Detection of the failure was minutes: capsule #5955 opened 17:31Z, root-caused to "machine `stopped`, not a code bug" by 17:39Z. Detection of the *outage* was the gap. #5955 waited on one `needs-eric` question for three days, the erosion check took the label off on 10-25 02:18Z over runs that never deployed (#6076), and `deploy-lag` reported the bots app current all along because it counted a green `Deploy bots` step even after smoke rolled it back. A session re-applied the label by hand on 10-26 11:40Z. Lag from first-detectable to a working alarm: about four days.
- **ROOT CAUSE:** three mechanisms, one per layer. *The crash:* the boot backfill loaded the whole, never-rotated audit JSONL into one array, so the heap ran out within seconds of start, and Fly stopped the machine after the restart loop. The rollback image crashed the same way, because the cause was data growth, not a commit (#6004, merged 10-25 02:09Z). *The deploy path:* flyctl reports a machine that lands `stopped` as "a good state", so a rollback onto a stopped machine is green and restores nothing; whether a deploy may start a stopped primary is the open question on #5955. The machine was stopped again by 10-25 12:30Z, after #6004, with no app output in the log buffer, so the second stop has no named cause yet. *The blindness:* the three nets that should have shouted all read a proxy. `deploy-lag` read the deploy step, not smoke. The erosion check read "job success", which a preflight skip also produces. Catch-up read "bots behind main" and redeployed every 15 minutes (91 dispatches on `dd03843`), adding a release plus a rollback per tick to a machine that could not start. What else crosses this system: every lane that reads a bots release's *step* conclusion instead of its *serving* state.
- **PREVENTION:** script, four landed or in flight, plus one decision that stays Eric's. (1) #6004: the backfill streams the log, with specs that it never calls `list()` when the store can stream. (2) #6050 + #6053: `deploy-lag` never counts a bots release whose smoke failed or is still running. (3) #6076, landed — see *A debounce skip counted as proof* above: the erosion check counts a run only when the failing step ran green, and a recurrence re-arms the orphan alarm. (4) #6005 (fast-track, building): catch-up skips after 3 failed deploys of the same sha. Still open: #6006 (cap the audit log on the 1 GB volume) and #5955's question (may a deploy start a stopped primary); #6097 hands Eric a one-paste revive script for the stopped machine meanwhile. **The outage itself is not over:** this entry banks the lesson for the shas above, and the push that closes #5955 adds its own shas to this COVERS line.
- **SIDE QUESTS:** the two `Deploy bots` 404s mean the bots job reused a web image digest the registry no longer held; inside this outage nobody traced it. If it recurs on a healthy fleet, it is a race between the web release's rollback and the bots job's digest read → docs/IDEAS.md on recurrence, not now.

---

### Three one-off infra failures in the Claude-lane window: a lost runner and two flyctl downloads
- **SHA:** n/a   **DATE:** 2026-10-26   **STATUS:** closed
- **COVERS:** f38a3ca 2302c7b 10e496a
- **SIGNAL:** one line per cause:
  - `f38a3ca` (10-26, run 40304642365): the `uk-gilt-auction-long-2026-11-10` research leg ran 50 minutes, then GitHub concluded it `failure` with the step frozen `in_progress`; the only annotation is "The hosted runner lost communication with the server". Three sibling legs finished green in about 3 minutes each. Capsule #6033.
  - `10e496a` (10-12) and `2302c7b` (10-26): `Bots deploy catch-up` failed in `Set up flyctl` before flyctl ran ("Unexpected HTTP response: 500" on the first). The version is already pinned (`0.4.99`), so this is the asset download, not the "latest" lookup the 2026-09-06 setup-flyctl entry fixed.
- **ROOT CAUSE:** GitHub's hosted runner and GitHub's release-asset host, both outside the repo. Nothing in the diff for either sha touched the failing step.
- **PREVENTION:** ledger-only, by design. The research leg is re-picked on the next tick (the event stays due), and #6036 (`89a7651`) now names the step a lost runner left unfinished, so the next capsule says "runner lost" on its own instead of needing a session to read the annotations. Catch-up re-runs every 15 minutes, so a failed download costs one tick. A retry wrapper would cost more than the tick it saves.
- **SIDE QUESTS:** none.

---

### The human-directed Claude lane armed on Moneypenny's own comments, and the action refused the bot twice
- **SHA:** n/a   **DATE:** 2026-10-19   **STATUS:** closed
- **COVERS:** 93200e8 f56688d
- **RECURS:** Moneypenny's dispatch token was rejected by the action because `skynet-envoy` was not in `allowed_bots`
- **SIGNAL:** two `Claude` workflow runs on `issue_comment`, `f56688d` (2026-10-05, run 37271070737) and `93200e8` (2026-10-19, run 39220064498), both triggered by `skynet-envoy[bot]`. The `armed?` gate passed and the `claude` job died in seconds on "Workflow initiated by non-human actor: skynet-envoy (type: Bot)". No capsule followed either; the failure surfaced only in this scan.
- **ROOT CAUSE:** `claude.yml` is the *human-directed* lane, and its gate decides "human" from `author_association` plus the absence of the `[Claude Code](https://claude` footer. It never reads `github.event.sender.type`. A Moneypenny comment without that footer link therefore reads as a member's comment, and the action's own bot refusal becomes the only filter, which shows up as a red run. The refusal is the right outcome; the red is the defect.
- **PREVENTION:** ledger-only for now, with the gate fix named. The one-line fix is `github.event.sender.type != 'Bot'` in the `armed?` job's `if:`. It edits a workflow file, so it boards the next protected-path platter rather than this ledger-only PR. Cost of waiting: one red run per footer-less bot comment, about one every two weeks.
- **SIDE QUESTS:** the gate fix → docs/IDEAS.md (platter candidate).

---

### Production down ~20 minutes, bots blocked ~2 days: both Fly volumes sat on an unreachable host
- **SHA:** n/a   **DATE:** 2026-10-16   **STATUS:** closed
- **COVERS:** c7e5587 9a897de d1d1ed9 597dbb6 4c80963 a806ec9 4d1bd3b 72c80dd
- **SIGNAL:** `release · deploy` failed on seven merges from 2026-10-16 18:59Z (`c7e5587`, run [38951606211](https://github.com/ejclark/skynet-capital/actions/runs/38951606211)): "machine 'e8205e5fe93638' requires manual intervention … its volume 'vol_458exw282gpjg7j4' is on an unreachable host". Capsule #5519 opened 19:03Z; the host came back and every Pipeline from 19:19Z deployed green. `release · deploy bots` then failed the same way on `72c80dd` (22:23Z, volume `vol_r1j5x5ke9g1dmxzr`); capsule #5577 opened 22:26Z. Both capsules asked Eric "wait, or restore the snapshot?", both were closed by hand with no merged PR, and #5577 stayed open with `needs-eric` for about two days after the bots deploys were green again (found by the 2026-10-18 loop census).
- **ROOT CAUSE:** a Fly host outage. A machine pinned to a volume cannot be moved while the volume's host is unreachable, so every deploy fails until the host returns or the volume is restored from a snapshot onto a new host. The repo's part was in the reading, not the failure. The deploy retry loop first classified the error by grepping for `502` and matched `image size: 502 MB` (#5521, `a806ec9`, merged mid-outage). The capsules had no way to notice that their question had answered itself.
- **PREVENTION:** script, landed. (1) #5735 (merged 2026-10-18 18:10Z, the same day the census found #5577): the capsule check clears `needs-eric` once the failing job is green, and flags orphaned capsules. Its first live firing was #5955 on 10-25; #6076 fixes how it counts a "pass" (see the bots entry above). (2) #5521: the transient-error classifier no longer reads an image size as an HTTP status. No prevention for the host outage itself: a single-volume app on one host is the deliberate cost of the current Fly plan, and recovery took ~20 minutes for the web app with no data lost.
- **SIDE QUESTS:** none.

---

### Four web release failures on 2026-10-03: a boot that never bound, an OOM, and a closed Fly socket
- **SHA:** n/a   **DATE:** 2026-10-03   **STATUS:** closed
- **COVERS:** b8d7837 3cb5c40 94b2fda 5d0654d
- **SIGNAL:** one line per sha:
  - `b8d7837` (02:44Z) and `3cb5c40` (02:59Z): `Smoke test the release` timed out six times, `curl: (28) … 0 bytes received`, and the release rolled back. Capsule #4516 opened 02:50Z.
  - `94b2fda` (03:50Z): `Deploy to Fly` died six seconds in on flyctl's first Machines-API call, `Get "https://api.machines.dev/v1/apps/skynet-capital": EOF`. Nothing was built or released. Capsule #4523.
  - `5d0654d` (04:13Z): smoke timed out again with the same `0 bytes` signature, after #4518 and #4519 had merged; the rollback image then passed smoke on its first attempt. No capsule followed, because repair triage run 37096076377 logged `moneypenny-repair quiet on #4523 — already escalated to Eric` and treated this as the open capsule's recurrence.
- **ROOT CAUSE:** two causes. (1) The dashboard awaited `buildDashboardData` before `.listen()`, and that build read every participant's broker account under `Promise.all` with no `AbortSignal`. One stalled read meant the listener never bound, and research pages could also OOM-kill the process. Fixed by #4518 (`e80d6b4`, bound the boot broker read) and #4519 (`3be1f71`, stop research pages OOM-killing the dashboard). (2) `flyctl deploy` ran once with no retry, so one closed socket failed the release; #4525 (`1411ebf`, workflow file, merged by Eric 10-04) retries a transient Fly API error. `5d0654d` is the gap between them: its smoke still failed on cause (1) while the repair lane muted itself on cause (2)'s capsule.
- **PREVENTION:** script, landed in #4518, #4519 and #4525, each with its own capsule. The rollback was the net for all four, and `main` served the last good image throughout. The repair lane's "quiet on an escalated capsule" rule is right for a recurrence of the *same* signature. Here a different failing step (`Smoke test` vs `Deploy to Fly`) was folded into an open capsule about the other one, because `signature()` in `scripts/moneypenny/repair.mjs` keys on workflow + job and leaves the step out. Ledger-only for that half: it cost one unlabelled recurrence whose fix had already merged.
- **SIDE QUESTS:** should a capsule that carries `needs-eric` still post a "failed again" line when the failing *step* differs from the one it was filed for? The step is already in the comment text; the lane just stays quiet on it → docs/IDEAS.md if a different-step recurrence hides a real fault again.

---

### The other failed runs from 2026-10-01 to 10-05: each already had a capsule and a merged fix
- **SHA:** n/a   **DATE:** 2026-10-05   **STATUS:** closed
- **COVERS:** 61fc007 ffa1cc2 922e777 03db4a2 ad87de7 3ee4225
- **SIGNAL:** one line per cause, each with its capsule and merged fix:
  - `61fc007` (10-05 19:23Z → 21:04Z): GitHub runner outage. Every Events, Claude and Repair job queued and was cancelled with "The job was not acquired by Runner of type hosted even after multiple attempts". Capsule #4656 → fix #4657 (`ffa1cc2`): the repair lane reports a runner outage as one, not as a rejected workflow file.
  - `ffa1cc2` and `922e777` (10-05 21:25Z, 21:37Z): `route › List due events` refused every tick because `gh run view --log` fails a whole run when one job (the outage's cancelled `route`) has no log, and the spend breaker read that as "spend unknown". Capsule #4658 → fix #4659 (`362d028`).
  - `03db4a2` (10-05 23:25Z): `sync project status` died on GraphQL's status-less internal error. Capsule #4675 → fix #4676 (`d455dd4`): retry it.
  - `ad87de7` (10-01 06:25Z): `sync project status` asked GraphQL about the whole board to sync one issue and ran out of the hour. Capsule #4439 → fix #4440 (`7213c65`).
  - `3ee4225` (10-02 21:02Z): a `Claude` lane session hit its 80-turn cap ("Reached maximum number of turns (80)"). The cap is the designed stop, not a fault.
- **ROOT CAUSE:** none new. Every line maps to a capsule that closed on a merged fix within the hour, or to a designed limit. They were unlearned only because each capsule's fix PR banked no ledger entry naming the failing sha. #4668's capsule-closure draft now does that for each new capsule.
- **PREVENTION:** ledger-only, by design: each cause's prevention is the merged fix named on its line. A lesson per run would be ceremony with no new mechanism behind it.
- **SIDE QUESTS:** none.

---

### `route` red on main: retry each ghRestAll page on a github 5xx
- **SHA:** 7b8ca01   **DATE:** 2026-10-20   **STATUS:** closed
- **COVERS:** f7efc4d
- **SIGNAL:** 1 failed run(s) of `Moneypenny Events (event-research automation)` → `route` on `main`, the first [39441832513](https://github.com/ejclark/skynet-capital/actions/runs/39441832513) at 2026-10-20T14:43:25Z. Repair capsule #5918 filed 2026-10-20T14:45:13Z, closed 14m later by #5919.
- **ROOT CAUSE:** `route --audit` died on `curl: (22) The requested URL returned error: 500` from `issues?state=open&per_page=100&page=2` (`openIssues` → `gatherDeps`). GitHub's 500 is transient, but the repo's handling of it was ours to fix. #5354 already taught `isTransientGhError` curl's wording of a 5xx. The retry itself, though, was added caller by caller: #5354 wrapped the relay's read. projects-reconcile wrapped its own read. Every other `ghRestAll` caller got one attempt, including `openIssues`, `rank.mjs`, `assignments` and `continuation`. This is the third time that pattern has bitten, so the retry moves to where the pages are read. Retrying each page also beats wrapping the whole list, because a r…
- **PREVENTION:** spec — `tests/scripts/moneypenny/gh.spec.ts` (#5919).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### `sync project status` red on main: add new issues to the board without gh's owner lookup
- **SHA:** 8046b4e   **DATE:** 2026-10-19   **STATUS:** closed
- **COVERS:** 3c7fd3e
- **SIGNAL:** 1 failed run(s) of `Moneypenny Events (event-research automation)` → `sync project status` on `main`, the first [39184644834](https://github.com/ejclark/skynet-capital/actions/runs/39184644834) at 2026-10-19T01:16:57Z. Repair capsule #5792 filed 2026-10-19T01:17:34Z, closed 15m later by #5799.
- **ROOT CAUSE:** Every `gh project <cmd> --owner` call first runs gh's owner lookup. That lookup turns any unexpected error into `unknown owner type`, which hides the real cause from the retry. #4933 moved the per-run reads off it, but kept `item-add` on the theory that it rarely runs. In fact every new issue's first sync runs it. Run 39184644834 (for #5791) failed exactly there, and the script's own probe showed the token was fine.
- **PREVENTION:** spec — `tests/scripts/moneypenny/projects-owner-lookup.spec.ts` (#5799).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### A green, armed PR sat blocked for 5 days behind a check suite that never ran a job
- **SHA:** n/a   **DATE:** 2026-10-16   **STATUS:** closed
- **RECURS:** The arm job refused the one pull-request action ship.sh fires on purpose, so a finished PR sat green for 29 hours
- **SIGNAL:** none fired — again. #5221 (opened 2026-10-11 06:16Z by the feedback lane) had `verify` and `integration tests` green at 06:21Z and auto-merge armed by `skynet-envoy[bot]` at 06:21:49Z, yet `mergeable_state` read `blocked` until a merge commit from a real identity landed on 2026-10-16 and it merged inside 10 minutes. 135 hours; the retro that should have caught it (the 29-hour entry's own side quest 2, "we have no net for a green PR that stops moving") was written two weeks earlier and not built. Live today, before this fix: #4855 (222 h) and #5389 (57 h) in the same state, and #4939 (187 h) green and never armed.
- **ROOT CAUSE:** **not the same mechanism as the 29-hour entry — the same blind spot.** That entry's arm job refused the `edited` action; here the arm job did its work (run 38117526631: `verify`, `integration tests`, `arm auto-merge` all `success`, auto-merge enabled 06:21:49Z), and `edited` is in the allowlist on `main` (`a75e022`, #4548). What is different about #5221's head `dfb603b0` is a *third* `github-actions` check suite holding **zero check runs**: Pipeline run 38117526811, `event: pull_request`, `triggering_actor: github-actions[bot]`, created the same second as the good run. It was `action_required` when seen (the bare-GITHUB_TOKEN approval gate, docs/LESSONS.md 2026-08-17) and reads `failure` now; #4855's is `startup_failure`, #5389's `cancelled`. The sender is `github-actions[bot]` because the lane's second push — the commit that files the screenshots under `docs/shots/pr-<n>/`, which can only happen *after* the PR number exists — is authored and pushed as `github-actions[bot]` (all three heads), and the build jobs check out with the default `persist-credentials`, so the checkout's `GITHUB_TOKEN` header beats the App token on `git push` (the #3334 mechanism, already fixed in `moneypenny-repair.yml` and never carried over to `moneypenny-events.yml`, whose workflow grants `contents: write`). **Established:** the ghost suite on every stuck head; commit authorship; the checkout default. **Inferred, not observed:** that the persisted header is the push credential (REST cannot show a push's credential) — hence the falsifier below. Evidence it is the discriminator and not noise: of 144 PRs that merged within hours, 0 carried a ghost suite; of the PRs that sat for days with green required checks, every one did (#5221, #4877, and the two live ones). The required checks match by name and the ghost holds none, so *why* GitHub then reports `blocked` is not visible through REST — the correlation is the finding, the kernel of the mechanism is GitHub's. A second, unrelated arm failure turned up in the same sweep: #4939's arm job ran, `gh pr merge --auto` answered "clean status", and the direct-merge fallback died on `GraphQL: Base branch was modified` (main moved in that second) — no retry, so the PR sits unarmed forever.
- **PREVENTION:** script, wired into the path every change takes — `scripts/stuck-pr-scan.mjs` (+ pure `stuck-pr-decide.mjs`, 15 specs in `tests/scripts/stuck-pr-decide.spec.ts`, `npm run pr:stuck`). It reads the open PRs over REST core and names every one green longer than 3 h (a healthy merge takes minutes: 144 of 144 sampled fast PRs merged inside 3 h) that is `blocked` while armed, never armed, or headless behind a ghost suite — with the ghost named and the one-line clear (`gh api -X PUT repos/{owner}/{repo}/pulls/<n>/update-branch`, which pushes a merge commit as the App; what cleared #5221). `scripts/ship.sh` runs it beside `incident-scan.mjs`, so the next stall surfaces at the next PR any session opens — hours, not days — and `digest-scan.mjs --stuck` gives the secretary a headline line. Its first run found #4855, #5389 and #4939. **The root-cause fix is in protected files and is NOT applied here** — it boards the platter (PR body carries both diffs):
  1. `.github/workflows/moneypenny-events.yml`, the `actions/checkout` step of `build-events` (line ~572), `build-feedback` (~720) and `build-plan` (~835): add `persist-credentials: false` under `fetch-depth: 0` — the repair lane's fix (#3334); `claude-code-action` already gets `github_token: ${{ steps.app-token.outputs.token }}`, so pushes then go out as `skynet-envoy[bot]`, which GitHub does not hold for approval.
  2. `.github/workflows/pipeline.yml`, step "Arm auto-merge (or merge directly if already green)": retry the direct merge when main moved under it — replace the single `"$RUNNER_TEMP/gh-retry.sh" gh pr merge --squash "$PR"` with `for try in 1 2 3; do if MERGE_OUT=$("$RUNNER_TEMP/gh-retry.sh" gh pr merge --squash "$PR" 2>&1); then echo "$MERGE_OUT"; break; fi; echo "$MERGE_OUT" >&2; { echo "$MERGE_OUT" | grep -qi "base branch was modified" && [ "$try" -lt 3 ]; } || exit 1; sleep 5; done`.
  **Falsifier:** fourteen days after item 1 lands (by 2026-11-06 if it boards the next platter), `npm run pr:stuck` should show no `blocked`/`headless` PR from a `feedback/*` or `plan/*` branch. One that does means the push credential was not the persisted header — look next at the PR-body edit that pins the screenshot URLs (a `gh pr edit` under `GITHUB_TOKEN` is also an `edited` event sent by `github-actions[bot]`), and set `GH_TOKEN` to the App token for it.
- **SIDE QUESTS:** (1) `docs/shots/pr-<n>/` forces a second push after the PR exists on every lane PR with a picture; a stable id known before opening (the issue number the branch is already named for) would remove the second push, and the ghost with it → docs/IDEAS.md. (2) The ghost suite exists on every `github-actions[bot]`-sent `pull_request` event repo-wide; a gate in `tests/arch/workflows.spec.ts` that every checkout in a job holding a push-capable App token sets `persist-credentials: false` would make #3334's fix a rule instead of a per-file memory → docs/IDEAS.md. (3) #4939 needs arming by hand (`scripts/ship.sh automerge 4939`), and #4855 / #5389 need an `update-branch` call — each is a one-liner the new scan prints.

---

### `route` red on main: retry a github 500 on the spend breaker's and relay's reads
- **SHA:** a990afa   **DATE:** 2026-10-14   **STATUS:** closed
- **COVERS:** bb6d999 143153d
- **SIGNAL:** 2 failed run(s) of `Moneypenny Events (event-research automation)` → `route` on `main`, the first [38495812047](https://github.com/ejclark/skynet-capital/actions/runs/38495812047) at 2026-10-14T01:27:19Z. Repair capsule #5354 filed 2026-10-14T01:33:38Z, closed 13m later by #5355.
- **ROOT CAUSE:** Two `route` ticks went red on `main` within six minutes, both on a single GitHub-side 500: **Run 38495812047** (this issue): `checkCircuitBreaker` read run 38494372525's log, got `HTTP 500`, fell back to the job list, got another `HTTP 500` a second later, and refused. I read that same log locally minutes later and it came back fine (308 KB, exit 0). Not a breaker bug and not a runaway, just two unretried reads. **Run 38496303201**: the relay's closed-issue read (`ghRestAll`, i.e. curl) got `curl: (22) The requested URL returned error: 500`. `isTransientGhError` only knew gh's `HTTP 5xx` wording, so even a `withRetry`-wrapped `ghRest` read got one attempt. projects.mjs had already found thi…
- **PREVENTION:** spec — `tests/arch/research-circuit-breaker.spec.ts`, `tests/scripts/moneypenny/gh.spec.ts`, `tests/scripts/moneypenny/relay.spec.ts` (#5355).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### Two visual PRs red on their first CI run: Linux-only baselines, and four builds on one surface
- **SHA:** n/a   **DATE:** 2026-10-10   **STATUS:** closed
- **SIGNAL:** Eric, on #5080: "fails CI out of the gate too. red flag for avoidable process
  friction, possible process thrashing."
  - **What happened:** #5079's first two runs (16:26, 16:47) and #5080's first run (17:00, red at
    17:05) failed `integration tests` on `matches the known-good page screenshot` only — no logic
    failure among them. #5079 was re-baselined by hand (902daaed, 17:21); #5064 earlier the same
    day took two hand re-baseline commits (68348966, f3b51581).
  - **Detection lag:** each red was seen within minutes, but the class — a visual PR's first run
    failing on its own new pictures — was paid at least three times in one day before anyone named
    it. Eric named it; nothing counts first-run reds.
- **ROOT CAUSE:** three mechanisms.
  1. Screenshot baselines are `*-chromium-linux.png` only and builders run on macOS, so `ship.sh`
     skips the local Playwright run (2026-10-02, PR #4519). A visual PR meets its new pictures
     first in CI, and the way back was six manual steps: download `playwright-report`, decode the
     zip embedded in its `index.html`, map each attachment to a baseline path, read each diff, copy
     each actual, commit.
  2. Four builds ran in parallel on one surface, the profile page (#5078, #5079, #5080, #5081 — all
     four edited `app/src/routes/accounts.tsx`, three the profile head `cockpit-head.tsx`). Each
     head change moved the same page screenshots, so whichever merged second failed on pictures it
     never drew: #5079 moved five page shots (four of them 51px shorter), #5080 moved the same
     five (four of them 1px taller) plus two more, and the code collided (#5079 against #5078).
  3. (Found in review, after #5080 merged.) `captureWholeFrame` (`e2e/determinism.ts`) asserted
     the frame and then the top bar's market clock, both hard, so a red frame hid its clock. #5080's
     first red run (38069939238) showed six frames and one clock; the re-baseline of those seven
     (91c38a4) went red on the six clocks it had hidden (run 38072789546), and a16511d paid the
     second round trip. The script reads only what a run compared, so it could not have caught it.
- **PREVENTION:**
  1. **Script (rank 1):** `scripts/rebaseline-from-ci.mjs <pr>` finds the PR's failed `integration
     tests` run, decodes the report, saves expected/actual/diff side by side and lists them — a
     dry run by default, ending in a reminder to read every diff. `--run <id> --apply --commit`
     copies the actuals and makes one commit. It refuses any failure that is not a pixel mismatch
     and any snapshot with no baseline yet (`tests/scripts/rebaseline-from-ci.spec.ts`).
  2. **`ship.sh` line:** off Linux, a diff under `app/src/` or `e2e/` prints that command with the
     new PR's number as soon as it opens (`tests/arch/ship.spec.ts`).
  3. **Doctrine:** `docs/DELEGATION.md` rail 7 — one build per surface at a time (WIP 1 per
     surface); a later build on a busy surface is linked `--blocked-by` the first
     (`scripts/issues.mjs update` now takes it), and every puller waits. Echoed in
     `.claude/skills/steer/SKILL.md`'s read-back and `docs/ENGINEERING.md`.
  4. **Soft frame shot:** `captureWholeFrame` now asserts the frame with `expect.soft`, so every
     run compares both pictures and one dry run lists both. The test still fails on either.
     The review also tightened the script: a logic failure on ANY attempt refuses the test (not
     only the last one), a snapshot CI reported missing is refused even if a file has appeared
     locally since, and `--apply` refuses a run that did not test the PR's head (a dry run on one
     still lists it, read only).
- **SIDE QUESTS:** a CI job that re-baselines on a label would remove the round trip entirely (CI
  already holds the actuals), but it lives in `.github/workflows/` — protected by `envelope.json` —
  so it boards the platter as a proposal only (→ docs/IDEAS.md). No workflow file was touched here.

---

### A member study's census reported done after operating none of its controls
- **SHA:** n/a   **DATE:** 2026-10-09   **STATUS:** closed
- **SIGNAL:** The profile member study's full round (#4943).
  - **What the census is:** the step that operates every control on the area once and frames each
    result, so the blind experts review the whole area, not a hand-picked sample.
  - **What happened:** it operated 0 of 856 controls, and preflight still marked it done.
  - **How it was caught:** by reading the experts' inputs after the round, which showed sign-in
    doors instead of the profile. No gate fired.
- **ROOT CAUSE:** a world change (#4998) made every fresh page load clear the member's session, and
  the census opens each control on a fresh load. `openComposed` never passed the world's sign-in
  step back to its caller. The census measured "did each step run", not "did it reach the screen it
  was meant to".
- **PREVENTION:** gate (#5008): sign-in is passed through, a census reaching under 80% of its
  controls stops the round before any expert runs, and an expert batch with no frames refuses to
  start.
- **SIDE QUESTS:** the same "ran, so done" shape exists anywhere a step is checked for having run
  rather than for its output (README Lessons, the oracle audit row: the answer grader was trusted
  until two auditors read its fails).

---

### Stub-only dry runs passed a study harness that failed its first real call three ways
- **SHA:** n/a   **DATE:** 2026-10-09   **STATUS:** closed
- **SIGNAL:** The profile member study's first real thin slice (#4943).
  - **Earlier:** the round had passed a full end-to-end dry run of 54 sessions on stand-in answers (#4985, #4986).
  - **Then it stopped three times before any member ran:**
    1. at the canary in 0.6s ("no result event");
    2. at task writing, after four blind rewrites;
    3. at the canary again, on CLI boilerplate.
  - **Detection lag:** none past the first real call. The thin slice exists for exactly this.
- **ROOT CAUSE:** stubs answer at the result-parsing layer. So the dry run proved the plumbing and never the contract with the real `claude -p`. Three things lay outside that contract test:
  1. **Schema validity:** a `$schema` 2020-12 key the CLI's validator rejects, reported only on a stderr the code discarded.
  2. **Real model behaviour against a blind lint:** the lint hid every word, so the author could not learn which everyday word was also an on-screen label.
  3. **Context the CLI injects even under `--safe-mode`:** the account email, the environment block and tool-use instructions, worded differently on every call.
- **PREVENTION:** doctrine: `docs/members/study/README.md` → Lessons: no full round before a real thin slice completes. Stubs prove plumbing, never the CLI contract. Each gap was also fixed where it lives:
  - schemas carry no draft key, and stderr is kept (#4988);
  - lint names screen labels and reads only what members read (#4989);
  - the canary classifies context by kind (#4988, #4990).
  - A planted note still fails the canary in a real call.
- **SIDE QUESTS:** the native `<select>` blind spot and the test world's placeholder pages, both found by the same thin slice, are being fixed in the recorder and the world (README Lessons).

---

### An athlete's `npm ci` emptied the primary checkout's install through the worktree symlink
- **SHA:** n/a   **DATE:** 2026-10-09   **STATUS:** closed
- **SIGNAL:** The primary checkout's `node_modules` and `app/node_modules` were found empty (0 entries each) while reading a slice-2 athlete's report for #4943. Timeline (UTC):
  - 05:38 — the first detectable moment: a fix-track athlete ran a plain `npm ci` inside its isolated worktree.
  - 05:39 — another athlete noticed the primary was empty, installed its own copy and carried on.
  - ~06:33 — the foreground session saw it, ~55 min after the cause.
  - Meanwhile every worktree linked to the primary, and the primary itself, had no install. Restored with `npm ci` + `npm ci --prefix app` from the lockfiles.
- **ROOT CAUSE:** `scripts/worktree-setup.sh` gave each isolated worktree a *symlink* to the primary checkout's `node_modules`, extended to `app/node_modules` the same morning (#4954).
  - Git isolation is not filesystem isolation: the link made one shared, mutable install look private.
  - `npm ci` deletes `node_modules` first, so run in a linked worktree it deleted the primary's install through the link.
  - What else crosses this system: the primary checkout (dev server, husky hooks, Eric's terminal), every other session's linked worktrees, and the workflow agents that run without isolation and so use the primary as their working directory.
  - The second failure is detection. The athlete that saw the empty install treated it as its own environment quirk and worked around it, so a shared outage stayed silent for most of an hour.
- **PREVENTION:** script — `scripts/worktree-setup.sh` now gives each worktree a copy-on-write *clone* (APFS `cp -c`, `--reflink` elsewhere, ~5s), never a link, and converts any old link it finds.
  - Tested by running `npm ci` and `npm ci --prefix app` inside a set-up worktree: the primary kept all 416 + 79 packages.
  - Doctrine for the detection half: `docs/DELEGATION.md` rail 2 now says an athlete that finds shared state broken (the primary's install, `main`'s build) stops and reports it, never repairs around it silently.
- **SIDE QUESTS:** → docs/IDEAS.md: other shared mutable state an unisolated workflow agent can clobber in the primary (`app/dist` used by the shoot scripts, the primary's branch); worktrees left by older sessions still carry links until their next setup run.

---

### A filter chip jumped the Profile page to the top — Trade's 2026-09-22 fix stayed per call site
- **SHA:** n/a   **DATE:** 2026-10-09   **STATUS:** closed
- **SIGNAL:** The profile member study (#4943) caught a chip tap scrolling the page to the top ~300ms later, the filter's debounce. Detection lag: the same symptom was reported and fixed on Trade on 2026-09-22 ("the same effect as extreme content shift"); every other page with a filter, lens or calendar range kept it for ~17 days.
- **ROOT CAUSE:** TanStack Router resets the window's scroll after every navigation unless the call says `resetScroll: false` (router-core: `resetScroll ?? true`), a same-page search refinement included. The 2026-09-22 fix wrote `resetScroll: false` into Trade's own calls; nothing named the class, so the Profile page's filter, the positions lens, the calendar range, R&D's filter, both Activity filters and the milestone cards each still reset.
- **PREVENTION:** gate (rank 1) — `tests/arch/same-page-scroll.spec.ts` reads every `navigate({...})` and `<Link search=…>` under `app/src` that targets the page it's on, and fails one that resets the scroll unless its ledger says why (a section or account switch, a jump to a ticket). The fix is one helper, `useRefineSearch()` (`app/src/live/refine-search.ts`), every refinement routed through it; `app/tests/live/refine-search.spec.tsx` asserts the outcome (#4944).
- **SIDE QUESTS:** whether section and account switches, and the leaderboard's compare toggles, should also keep the scroll is a design call held by #4943, not this fix.

---

### The member journeys and the crawl passed every profile screen Eric found broken on 2026-10-08
- **SHA:** a8587fd   **DATE:** 2026-10-09   **STATUS:** closed
- **SIGNAL:** Eric, using the profile on 2026-10-08, found screens broken on which no member journey failed and no crawl row was flagged. A human was the only detector. Detection lag: the harness landed 2026-09-26 (#3801, `a8587fd`; phone checks and coverage in #3830) as the verification for plan #3807, which closed on its green 2026-09-29. That is 9 days from the close (12 from the landing), and in that time no journey failed and no crawl row flagged those screens (journeys with a `known_gap` pass by design through `test.fail`, `e2e/journeys.spec.ts:47`). His individual findings are sealed outside the repo for a blind study (#4943), so this entry names the class only.
- **ROOT CAUSE:** the harness checks that things *exist*, never that a member can *use* them. Each check, confirmed in code at `origin/main` 2026-10-09: (1) `e2e/journeys.spec.ts:48` reloads the page for every step, so a journey is a set of separate cold loads and nothing a member did earlier is still on screen; (2) `scripts/crawl/steps.mjs:68` waits for Playwright's `visible`, which is true for an element scrolled far off-screen, not "in the viewport"; (3) a step's act is its last line and nothing looks after it (`journeys.spec.ts:53`), and the crawl takes its frame *before* the act (`scripts/crawl/run.mjs:147` frame vs `:175` act), so what a press does is never seen; (4) the one human-like check, the `judge` column, never ran: `run.mjs:104` writes `pending (grind)` and all 54 rows of `docs/members/friction-ledger.md` still say so; (5) `scripts/crawl/phone.mjs:33-35` treats `overflow-x: auto` as contained, so a box that scrolls sideways on a phone is never reported; (6) coverage counts *visits*, not interactions (`scripts/crawl/coverage.mjs:277-291`, `visitsOf`): a screen a step only loaded reads `covered`; (7) the crawl fixture cannot draw an at-risk card: the cutoff is −10% (`src/observatory/decisions-view.ts:99`, `considerations-view.ts:43`) and every linked member's position in the fixture is up. *What else crosses this system?* The green read as "verified" in three places: the journeys, the coverage report, and the closure of the plan the crawl was built to check.
- **PREVENTION:** ledger-only until #4943 lands (then script, rank 1). Nothing is mechanized yet. The profile member study, plan #4943, replaces "does it exist" with "can a member do it". Its recorder keeps the page alive between actions. It records scrolling, sideways overflow at page *and* container level, layout shift and navigations away. It grades success from a fact the member reports or an answer seen in the viewport, never from a route. That covers causes 1–6 as a class rather than one line at a time. The fixture gap (7) is the study's world-building slice. This lesson is the ledger half and changes no code. Whether the harness lines above get patched or retired follows the study's readout, which stops for Eric's call.
- **SIDE QUESTS:** a ledger column that promises a check no lane schedules is a quiet false pass; `coverage.mjs`'s `covered` reads as "tested" when it means "visited" (→ docs/IDEAS.md).

---

### `sync project status` red on main: read board fields without gh's owner lookup
- **SHA:** b95b1d5   **DATE:** 2026-10-09   **STATUS:** closed
- **COVERS:** 49eb85d
- **SIGNAL:** 1 failed run(s) of `Moneypenny Events (event-research automation)` → `sync project status` on `main`, the first [37881706331](https://github.com/ejclark/skynet-capital/actions/runs/37881706331) at 2026-10-09T03:58:25Z. Repair capsule #4933 filed 2026-10-09T03:59:11Z, closed 10m later by #4937.
- **ROOT CAUSE:** `sync project status` went red on `main` (run 37881706331): `gh project field-list 2 --owner ejclark` failed three times in ~8s with `unknown owner type`, while a direct GraphQL call on the same token succeeded seconds later. A parallel run four seconds later went green. So the token was fine; the failure was in gh's own owner lookup. That string comes from gh's `UserOrgOwner` query (cli/cli `queries.go`, `OwnerIDAndType`). It asks for **both** `user(login)` and `organization(login)` and expects the org half to fail with exactly `NOT_FOUND`. Any other error shape on either half becomes `unknown owner type`, with GitHub's real message thrown away. Every `gh project --owner` call pays for thi…
- **PREVENTION:** spec — `tests/scripts/moneypenny/projects-owner-lookup.spec.ts` (#4937).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### `release · deploy bots` red on main: retry a registry 404 once fly's api has found the image
- **SHA:** f72d873   **DATE:** 2026-10-06   **STATUS:** closed
- **COVERS:** 43d3f5c
- **SIGNAL:** 1 failed run(s) of `Pipeline` → `release · deploy bots` on `main`, the first [37476037256](https://github.com/ejclark/skynet-capital/actions/runs/37476037256) at 2026-10-06T14:05:19Z. Repair capsule #4796 filed 2026-10-06T14:09:06Z, closed 11m later by #4798.
- **ROOT CAUSE:** Run 37476037256 left `main` (43d3f5c1) merged but the bots app undeployed. The bots job reuses the image the dashboard job pushed about 60 seconds earlier. flyctl's API lookup answered `image found`, then the machine's host got `MANIFEST_UNKNOWN` (404) for that same digest. flyctl retried 8 times in 16 seconds, all 404, and the job went red. Meanwhile: the dashboard machines were already running that exact digest (its build log exports `sha256:f6d11748…`); the identical cross-app pull worked 17 minutes earlier (run 37473717369) and in every bots deploy before it. No issue on record mentions `MANIFEST_UNKNOWN`. So this is Fly's registry catching up, not a bad reference. A 404 is also what a…
- **PREVENTION:** spec — `tests/scripts/fly-deploy.spec.ts` (#4798).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### `release · deploy` red on main: drop local claim lease tags around semantic-release's tag fetch and push
- **SHA:** 394888f   **DATE:** 2026-10-06   **STATUS:** closed
- **COVERS:** 77a5842
- **SIGNAL:** 1 failed run(s) of `Pipeline` → `release · deploy` on `main`, the first [37397356694](https://github.com/ejclark/skynet-capital/actions/runs/37397356694) at 2026-10-06T01:05:09Z. Repair capsule #4715 filed 2026-10-06T01:08:15Z, closed 14m later by #4720.
- **ROOT CAUSE:** Claim leases live at `refs/tags/claim/<slug>`, and semantic-release moves every tag. A lease re-taken while the job installed made `git fetch --tags` refuse to clobber the runner's stale copy, failing the release and leaving `main` merged-but-undeployed. The release runner never needs a local lease.
- **PREVENTION:** spec — `tests/scripts/release-lease-tags.spec.ts` (#4720).
- **SIDE QUESTS:** none — drafted from the capsule's closure (#4212); `/retro` deepens it if the class recurs.

---

### The dashboard took the bots' one Alpaca price-feed connection, so Sauron never traded
- **SHA:** b668953d   **DATE:** 2026-10-09   **STATUS:** closed
- **SIGNAL:** Eric asked "no trades made today?" on 2026-10-08 21:14 CT. The bots app had logged a bare `[market-data] error` / `closed` loop for days; #4774 (2026-10-05) saw the same drop and added a reconnect without finding the cause. Detection lag: the opener landed 2026-07-24 (`4ac30090`, `participants[0]`) and was latent until a held position made the dashboard stream start; observable from at least 2026-10-05; root cause named 2026-10-09 02:33Z, minutes after #4865 made the socket log Alpaca's refusal (`406 connection limit exceeded`).
- **ROOT CAUSE:** Alpaca allows one market-data websocket per paper account. Three files open one; the dashboard's held-symbol stream used `participants[0]`, and `loadParticipants` lists bots first, so it opened on Sauron's key and evicted the bots app's socket. No ticks → no eval cycle → no trades, in live mode. The rule was already written in `src/server/quote-stream-hub.ts`'s header and `docs/architecture/runtime-api.md` — for the quote hub only; nobody enumerated the *other* consumers of that one connection ("what else crosses this system?"). The socket also swallowed its failure reason, which is why #4774 treated a symptom.
- **PREVENTION:** gate (rank 1) — `tests/arch/market-data-owners.spec.ts` lists every file that constructs `AlpacaMarketDataStream` with whose credential it uses; a new opener fails CI until its owner is stated, and the dashboard stream is pinned off `participants[0]`. Detection: `market-data-stream.ts` now logs close code/reason, the runtime error, and Alpaca's `T:"error"` frame (#4865). Fix: `heldPriceStreamPlan` (#4872).
- **CORRECTION (2026-10-09 open):** the first fix (#4872, a member's key) failed — Alpaca's limit is per **user login** per endpoint, not per paper account (docs → streaming-market-data → Connection limit), so every key under one login shares the socket. The dashboard now opens no held-symbol socket at all. Lesson inside the lesson: the per-account assumption was flagged as a risk and shipped unverified; a two-line docs read would have settled it.
- **SIDE QUESTS:** a market-hours "feed down for N minutes" alert would have caught this on day one instead of by a human noticing no trades (#4864 slice 3, → docs/IDEAS.md). The local Alpaca MCP also returned 401 the same evening — likely a separate stale local key, unverified.

### A smoke test of a new claim path took a real lease and labelled a real issue
- **SHA:** n/a   **DATE:** 2026-10-05   **STATUS:** closed
- **SIGNAL:** immediate, and only because the run's own `::notice::` said "resuming feedback #4299 … building in this run" — a line that can only print if the lease was actually taken. Checked within a minute: `refs/tags/claim/feedback-4299` existed on the repo and #4299 (a `plan` sub-issue, whose number the new fixture had borrowed) carried `in-progress`. Both reverted with `--release feedback-4299`; nothing else had read either.
- **ROOT CAUSE:** a build session (#3959 slice 1) smoke-tested its new `--claim-feedback-reply` flag by hand against a fixture payload, to prove the CLI wiring. The claim flags are the lane's *impure* half — they take the lease and write labels — and a session in this repo runs with the App installation token already exported as `GH_TOKEN`, so every write succeeded against the live repo exactly as a workflow run's would. The three earlier smoke tests in the same session were refusals, which return before any write, so the pattern looked safe right up to the one call that was admitted. CLAUDE.md's "never spend a state-destroying action as a probe" names this class; the diagnostic looked free because the refusing cases were.
- **PREVENTION:** gate (rank 1) — `scripts/hooks/guard-bash.mjs` now refuses `scripts/moneypenny/index.mjs --claim-{feedback,plan,next}…` before it runs, naming the spec and the workflow as the places that path belongs. `--check-claim`, `--peek-next`, `--release`, `--model-tier` and `--dry-run` stay hand-runnable on purpose: they read, or they repair. 2 specs in `tests/scripts/guard-bash.spec.ts` pin both halves.
- **SIDE QUESTS:** the smoke test was answering a real question the specs could not — "does `main`'s own event-file plumbing reach this flag?" `--dry-run` answers it for `route()` but not for a `runCliFlag` branch; a `--dry-run`-respecting claim path would make that probe genuinely free. Not built here (→ docs/IDEAS.md).

---

### A spent GraphQL hour still turned the board sync — a display — into a red run on `main`
- **SHA:** 3c72dc5   **DATE:** 2026-10-04   **STATUS:** closed
- **SIGNAL:** run 36808329767 (`Moneypenny Events`, `issues`, 2026-10-01T02:58:24Z) failed `sync project status` for #3960 with `gh project` masked as `unknown owner type`; #3914's probe in the same log said `API rate limit already exceeded for user ID 3472134`. `incident-scan.mjs` held it as the one unlearned incident over a budget of 0, printed on every `ship.sh` run until #4438 was filed.
- **ROOT CAUSE:** the #4183/#4213 work made a rate limit *legible* and rode out a throttled burst, but kept a genuinely spent hour (and the masked-owner path whose probe says the same thing) fatal — on a job whose only output is a board column, written level-based from labels on every `issues` event. A display that cannot be written was being treated like a control that cannot be read. The explainer also checked `HTTP 403` before the rate-limit phrase, so a quota could be diagnosed as a bad `PROJECTS_PAT`.
- **PREVENTION:** script + spec (#4438). `projects-sync.mjs`'s CLI entry catches a failure whose text carries the rate-limit phrase every explainer deliberately keeps, prints one `::warning::` naming the GraphQL reset time, and exits 0 (`boardSyncSkip` in `projects.mjs`); everything else re-throws. `syncIssue` itself still throws, so the backfill's sweep abort and every claim/lease/gate stay loud. `explainMaskedOwnerFailure` names a rate-limited probe before the credential branch. 6 specs in `tests/scripts/moneypenny/projects-sync-rate-limit-skip.spec.ts`, driven from the failing run's own probe text.
- **SIDE QUESTS:** the falsifier on #4438 — if next month's red `sync project status` runs are mostly *not* rate limits, the owner-type path (#3914) is the real half. The `concurrency:` group already named on #4242 would stop the bursts at the source.

---

### The arm job refused the one pull-request action ship.sh fires on purpose, so a finished PR sat green for 29 hours
- **SHA:** a75e022   **DATE:** 2026-10-02   **STATUS:** closed
- **SIGNAL:** none fired. PR #4449 — the fifth and final slice of plan #3665 — was merged only because a build session was dispatched at the plan that owned it, 29 hours after its checks went green. No red check, no notification, no stale-PR sweep caught it: the PR was `MERGEABLE`, `CLEAN`, not a draft, unlabelled, both required checks passing. The absence of a signal IS the finding here — every net we have watches for red, and this failure mode is green.
- **ROOT CAUSE:** `pipeline.yml` triggers on `[opened, synchronize, reopened, ready_for_review, edited]`; the `arm auto-merge` job armed on `["opened","reopened","ready_for_review","synchronize"]`. The set difference is one action, `edited` — and pull-request runs are `cancel-in-progress` per branch, so when an `edited` event lands seconds after `opened`, it cancels the `opened` run and the only run that reaches the arm job is the single action the job refused to arm on. `edited` is not exotic: `types:` carries it so a corrected PR *title* can re-run commitlint (no other event fires), and `scripts/ship.sh` **fires one deliberately** as #4168's recovery path when a late draft run cancelled the real `verify`. The repo's own fix for one stranding bug hands a PR straight into this one. Both runs on #4449 sit on head sha `25de3c0f`, which is what rules out `synchronize`; the PR was opened ready (no `hold-merge`), which rules out `ready_for_review`; `edited` is what is left.
- **PREVENTION:** gate — `tests/arch/workflows.spec.ts` → "can arm on every pull_request action this workflow triggers on": every action in `types:` must appear in the arm allowlist unless named in a `deliberatelyUnarmable` list (empty today, and an entry there costs a deliberate line with a reason). Plus `edited` added to the allowlist. **Landed** — #4477 boarded platter #4548 (`a75e022`, 2026-10-04): `edited` is in the arm allowlist and the spec is on `main` (verified 2026-10-16, `.github/workflows/pipeline.yml` and `tests/arch/workflows.spec.ts` both carry it). This entry stayed `STATUS: open` from the 2nd to the 16th with the fix already merged, so `incident-scan.mjs` named it on every `ship.sh` run and in every digest for two weeks (a stale status, not a missing fix — the platter landing did not touch the ledger). The ledger entry is the half that survives regardless: **an unarmed green PR is not waiting on anything, it is stranded** — check `arm auto-merge`'s conclusion before assuming a quiet PR is in flight.
- **SIDE QUESTS:** two generalizations worth their own look, both → docs/IDEAS.md. (1) Any allowlist that must mirror a list elsewhere in the same file is a drift waiting to happen; `workflow-lint.mjs` could check the class rather than this one instance. (2) We have no net for a green PR that stops moving — #4351 is the same symptom from a rate-limit cause, so this is now twice. A sweep over open PRs whose checks are green and whose auto-merge is unarmed would have caught both in minutes instead of a day. **Built 2026-10-16** as `scripts/stuck-pr-scan.mjs` (see the entry "A green, armed PR sat blocked for 5 days behind a check suite that never ran a job") — and its first live scan found #4939 unarmed for 187 hours.

### A mount declared before its volume existed turned 16 consecutive merges to main red
- **SHA:** n/a   **DATE:** 2026-09-06   **STATUS:** closed
- **COVERS:** aaebb3a 7e39325 cd29de9 5b8b33b 4473974 bdbf5ca 90a0ab7 036b8f4 853e19d 3aa6cab cad5bb2 b46993a 586b90f e44ceec fc67f8e 7a1205d 5512017
- **SIGNAL:** `deploy-bots` failing on every push to main from 2026-09-04 with Fly's own line — "Process group 'bots' needs volumes with name 'skynet_bots_data'" — and `5512017`'s smoke ("controls bridge never armed") rolling the dashboard back to the previous release. Sixteen incidents, sixteen repair dispatches, one cause.
- **ROOT CAUSE:** #1264 added the `[mounts]` block to `fly.bots.toml` and the volume it names was Eric's step to create (the irreversible class — a paid resource). The mount merged first; every deploy until the volume existed was doomed at Fly's mount check, and nothing in the pipeline could tell "the volume is not there yet" from "the deploy broke". The repair lane re-diagnosed the same fact 16 times because the preflight had no gate for it.
- **PREVENTION:** gate — `scripts/bots-deploy-preflight.mjs` now asks `flyctl volumes list --json` for the app and returns `skip` with the exact `fly volume create …` command when a declared mount has no volume (`missingVolumes()`, fail-open on a flyctl error; `tests/scripts/bots-deploy-preflight.spec.ts`). A deploy Fly will refuse is a skip with the fix spelled out, never a red run. Doctrine already existed (CLAUDE.md → hand Eric the one credentialed step, pre-verified) — the mechanism was missing.
- **SIDE QUESTS:** the smoke rollback in `5512017` is a separate signal ("controls bridge never armed" on the dashboard) that the bots outage masked — worth its own look if it recurs → docs/IDEAS.md.

### Sixteen concurrent Claude sessions at 00:42Z died in one turn each — the burst, not the prompts, was the failure
- **SHA:** n/a   **DATE:** 2026-09-06   **STATUS:** closed
- **COVERS:** 77a71ca 8d12068 aaa0b3d a9fbb66 d7e545a c2662e4
- **SIGNAL:** six moneypenny-events runs failed between 00:42 and 00:47Z on 2026-09-05; every failed leg shows 1 turn, ~400ms, $0.00 — the action started and the model call never returned a usable turn. Nothing in the diff, the prompt, or the repo changed between the last green run and these.
- **ROOT CAUSE:** the research matrix fanned every due event into its own `claude-code-action` session with no `max-parallel`, and the feedback and repair lanes were dispatching at the same minute; sixteen sessions opened inside five minutes. A 1-turn/$0 exit is the shape of a refused first call (rate-limit or capacity), and the action hides the refusal text, so the workflow reported six unrelated-looking failures for one throttle event. Compare docs/LESSONS.md 2026-08-26 (GraphQL bucket exhausted by the same fan-out): the constraint moved one level up, exactly as ToC predicts when a lane is elevated.
- **PREVENTION:** gate — `max-parallel` on the research matrix in `.github/workflows/moneypenny-events.yml` (a protected path; boards the platter from this session, not merged here). Ledger for the diagnosis: a batch of 1-turn/$0 failures at one timestamp is a burst, and the fix is the fan-out width, never the prompts. Concurrency was already measured as a bottleneck (#1318's call sheet); this is the incident that priced it.
- **SIDE QUESTS:** the action swallows the API error on a refused first turn — a wrapper that prints the refusal reason into the job summary would have named this in one line → docs/IDEAS.md.

### `setup-flyctl@master` resolves "latest" through an unauthenticated GitHub call that 403s under load
- **SHA:** n/a   **DATE:** 2026-09-06   **STATUS:** closed
- **COVERS:** e886527
- **SIGNAL:** a red `deploy-bots` on 2026-09-05 with "Unexpected HTTP response: 403" from the setup step, before flyctl ever ran; the very next run on the same sha was green.
- **ROOT CAUSE:** `superfly/flyctl-actions/setup-flyctl@master` with no `version` input resolves "latest" by asking GitHub's releases API without a token, and that request shares the runner's anonymous rate budget with everything else the burst above was doing. A pinned version skips the lookup and downloads a fixed asset. *(Corrected 2026-12-07, #8951: v1.6 still asks `api.fly.io/app/flyctl_releases` for a pinned version. The pin only moved the lookup to Fly, and `scripts/install-flyctl.mjs` now removes it.)*
- **PREVENTION:** gate — pin `with: version:` on all four setup-flyctl uses (`pipeline.yml` ×2, `autonomy-ops.yml`, `fly-logs.yml`; protected paths, boards the platter). A one-off 403 in a setup step is a version-resolution failure, not a flake, and the fix is a pin.
- **SIDE QUESTS:** none.

### Moneypenny's dispatch token was rejected by the action because `skynet-envoy` was not in `allowed_bots`
- **SHA:** n/a   **DATE:** 2026-09-06   **STATUS:** closed
- **COVERS:** 3b4d714 42cdc4e
- **SIGNAL:** two runs on 2026-09-05 exiting on "Workflow initiated by non-human actor: skynet-envoy… Add bot to allowed_bots" — the session never started.
- **ROOT CAUSE:** the repair and feedback lanes dispatch through Moneypenny's app token (`skynet-envoy`), and `claude-code-action` refuses a non-human actor not named in `allowed_bots`; the lists said `github-actions,claude`. The envoy became a dispatcher after the lists were written, and nothing checked that every actor that can trigger a lane is one the action will accept.
- **PREVENTION:** gate — `allowed_bots: "github-actions,claude,skynet-envoy"` on all three uses (`moneypenny-repair.yml` ×2, `moneypenny-events.yml`; protected paths, boards the platter). Ledger: when a new actor gains the right to dispatch a Claude lane, the `allowed_bots` lists are part of the change.
- **SIDE QUESTS:** a workflow-lint check that every `allowed_bots` list names every dispatching actor is a small script → docs/IDEAS.md.

### Two successful research sessions were reported as failures for crossing `--max-turns 90`
- **SHA:** n/a   **DATE:** 2026-09-06   **STATUS:** closed
- **COVERS:** 3a208f2 dbf6880 2384fa9 59d0276 56cd30e 5cd7119 a3a2950
- **RECURS:** `claude-code-action`'s turn caps are chronically too tight — and it fails runs that already succeeded (cause now established)
- **SIGNAL:** research legs on 2026-09-05 with a merged PR and a complete assessment row, red in the run list at 92 and 94 turns. Recurred 2026-09-06 07:10Z and 07:52Z while the raise sat on platter #1757: five legs across two runs hit 90, three of them after landing their PR (#1783, #1790); `existing-home-sales-2026-11-12` hit it twice without landing, ~$22 of research with no row to show. Third recurrence 08:28Z (`56cd30e`): the same event landed on its third attempt (#1796) and was still reported red at 93 turns. Fourth and fifth 09:35Z and 10:10Z (`5cd7119`, `a3a2950`): both fhfa-hpi sessions landed (#1821 at 105 turns, #1836) and were reported red — five recurrence runs, eight legs, in one night while the raise waited. **Falsifier for the 150 cap:** an event that hits 150 twice is a loop in the session, not a short cap — fix the prompt, not the number.
- **ROOT CAUSE:** `--max-turns 90` was set as a runaway backstop when a research session took ~40 turns; the deterministic screen, the adjacency sweep and the proposal write each added tool calls, and a normal full session now lands in the 80s–90s. The action treats "over the cap" as a failed run even when the work landed, so the backstop became a false red that dispatched repair for finished work.
- **PREVENTION:** gate — raise the cap in `.github/workflows/moneypenny-events.yml` (protected, boards the platter) to a number a full session never reaches on a normal day, keeping it as a runaway stop. Ledger: a turn cap is sized from the measured distribution of green runs, not from the first run that worked, and re-sized whenever the session gains a step.
- **SIDE QUESTS:** none.

### A single GitHub 504 in `gatherDeps` killed a whole Moneypenny route run
- **SHA:** n/a   **DATE:** 2026-09-06   **STATUS:** closed
- **COVERS:** 666434b
- **SIGNAL:** `moneypenny route` red on 2026-09-05 with "HTTP 504: Gateway Timeout" from `gh api graphql` inside `recheckRefs`; the retry of the same run was green.
- **ROOT CAUSE:** `gatherDeps.json()` ran every `gh` call once and threw on any failure. That is right for a 4xx (a retry repeats the wrong answer) and wrong for a 5xx, which is GitHub's problem for a few seconds. One transient took the tick down and dispatched a repair session for a hiccup.
- **PREVENTION:** script — `withRetry()` in `scripts/moneypenny/gh.mjs` (three tries, exponential backoff, transient-only via `isTransientGhError()`), wired into `gatherDeps`; `tests/scripts/moneypenny/gh.spec.ts`.
- **SIDE QUESTS:** none.

### setup-node read `mise.toml` as the version file and asked for "[tools]"
- **SHA:** 3a84d73   **DATE:** 2026-09-06   **STATUS:** closed
- **COVERS:** 2eb02a2 3727385
- **SIGNAL:** every job red on 2026-09-04 at the setup-node step, "Unable to find Node version '[tools]'", after the commit that deleted `.nvmrc` in favour of `mise.toml`.
- **ROOT CAUSE:** `actions/setup-node` with `node-version-file` supports `.nvmrc`, `.node-version`, `.tool-versions` and `package.json` — not mise's TOML. It read the first line of the file as the version string. The local toolchain worked (mise), CI did not, and the two were never checked against each other.
- **PREVENTION:** `3a84d73` restored `.nvmrc` alongside `mise.toml`. Ledger: a version file that only one of {local, CI} reads is two sources of truth; keep `.nvmrc` until setup-node reads mise's file natively.
- **SIDE QUESTS:** none.

---

### Three merge-side fixes in one day could not stop research PRs conflicting — the shared file was the bug, not the merge

- **SHA:** n/a (issue #1449)   **DATE:** 2026-09-05   **STATUS:** closed
- **SIGNAL:** Eric, 2026-09-05 morning: "~20 PRs of research conflicted with itself again." The
  detection lag was the whole prior day: #1324 (custom merge driver, 09-04 21:40Z), #1341/#1359
  (date-sorted insertion + ordering gate, 00:30Z) and #1334 (`merge=union` on the register,
  01:47Z) each shipped with a correct call sheet and a dated falsifier — #1334's read *"two weeks
  after union … ledger flags still ≥3/day"*. Measured ~05:00Z: 13 of ~25 research PRs opened after
  union landed were still `conflict-flagged`; simulating GitHub's plain 3-way merge on the 14 open
  research PRs gave 11 conflicting on the register and 7 on the calendar. The falsifier fired in
  three hours, and nothing was watching the falsifier — each issue closed when its PR merged.
- **ROOT CAUSE:** every event-research lane owns exactly one event, but two of its write targets
  were repo-wide aggregates every sibling lane appended to at the same time — one markdown table
  of all forward tests, one TypeScript array of all calendar entries. Every fix optimised how the
  aggregate *merged* (a driver, an ordering, an attribute), and every one of them ran only in a
  local `git merge`. GitHub's server-side `mergeable` runs no driver and reads no attribute, so the
  PRs kept reading `dirty`, each flag dispatched a paid repair session, and a repaired PR
  re-dirtied the next time `main` took a ledger merge (every ~7 min, #1403). The three call sheets
  all *named* this limit in a caveat and still chose the local lever, because per-event files were
  priced as the expensive option (a protected-prompt edit, ~45 links) — a cost that was real and
  one-time against a recurring cost that scaled with fan-out.
- **PREVENTION:** structure, then a gate. (1) The two aggregates became one file per owner —
  `docs/research/forward-tests/<event-id>.md` and `src/domain/market-events/<id>.json` — with the
  register composed at read time (`composeRegister`) and the calendar assembled by
  `loadMarketEvents`; the driver, the sorter, the whole-entry parser, the registration hook, the
  attributes and their four specs were deleted rather than kept as belt. (2) A blocking placement
  gate, `tests/arch/forward-tests-fragments.spec.ts` + `event-scan --validate`'s file-name rule,
  whose failure message names the right file — so a session following the stale protected
  instruction self-corrects on `npm test`. (3) Doctrine, `.gitattributes` header: a recurring
  conflict on one path is a shared aggregate with many owners — split it before reaching for a
  merge attribute. **Generalisation for the next time:** when a bottleneck call sheet rejects the
  structural option as "for now" with a falsifier, the falsifier needs an owner — the digest scan
  or the issue's `next-slice` label — or it will fire unobserved, as this one did.
- **SIDE QUESTS:** #1403 (re-dispatching conflict repair) mostly dissolves with no shared writes
  left — noted on that issue rather than built. `scripts/research-relocate.mjs branch` is the
  migration tool for research branches that pre-date the split and can be deleted once none remain.

---

### Five gated approval taps went to re-pulling the same bot log — the answer was sitting free in the code the whole time

- **SHA:** n/a (fix on `CLAUDE.md` and `.claude/output-styles/orient.md`)   **DATE:** 2026-09-04   **STATUS:** closed
- **SIGNAL:** Eric, on his phone and traveling, tapped the `autonomy-ops` GitHub Environment approval
  five times between ~17:55 and 18:52 UTC so a session could read `skynet-capital-bots` logs — the
  only log path Claude has, by design (no flyctl). Taps #2, #3 and #4 (18:11, 18:20, 18:42) returned
  **byte-identical output ending at the same 18:10:15 line**, and were requested anyway; the working
  theory oscillated between "the Fly log pipeline is stale" and "the process hung on the mid-session
  reconnect" without either being tested. First detectable: 18:10:14, the moment the log showed
  `[creds] sauron: broker swapped in place (rotated)` followed by a clean market-data re-auth and
  then nothing — that pattern was already sufficient, and was on screen an hour before it was read
  correctly. Actually detected: ~18:55, after the code was finally traced. **Detection lag ≈ 45
  minutes and four of the five taps**, on a ~2-hour investigation.
- **ROOT CAUSE:** the diagnostic paths available here have wildly different prices and nothing in the
  process says to sort by price. Reading `src/scripts/run-autonomous.ts` and
  `src/scripts/autonomous-market-clock.ts` is free, unlimited, and instant; a `logs` dispatch spends
  the constraint (Eric's attention, on a phone, mid-travel) one manual approval at a time. The
  situation was routed as **Complex** — probe until the world reveals itself, per
  `.claude/output-styles/orient.md`'s Cynefin table — when it was **Complicated**: every fact needed
  was knowable from code sitting in this repo, unread. "Unknowable until probed" is a claim about the
  world; here it was really a claim about what had not been opened yet, and the standing "keep
  pulling threads until you have hard proof" instinct got spent on pulling *logs* because that was
  the thread already in hand. Ten minutes of reading would have said what the silence meant:
  `maybeEvaluate` is price-tick-driven and gated on `marketClock.isOpen()`
  (`src/scripts/run-autonomous.ts:303-305`), and a healthy evaluation with no trade signal writes
  nothing to stdout — so **silence after a successful rotation is health**, and every recurring
  failure line (the 60s clock poll, the news poll, the per-tick eval) stopping at the exact instant
  the rotated credential applied was the proof, twice over. The escalation compounded it: a forced
  restart was recommended as a *probe*, and `flip-mode`'s `flyctl secrets set` + machine restart
  wiped ~36 minutes of accumulated in-memory momentum/sentiment state to learn nothing. "Safety
  scales to stakes" was applied to credentials and never to the signal window, which was the actual
  thing of value in that process.
- **PREVENTION:** doctrine, in the two files every session loads — no gate is available here, because
  the drift is in how a session *sequences its own reading*, which no script can observe.
  `CLAUDE.md` → _Interrupt economics_ gains **"free diagnostics before gated ones"**: name the price
  of each diagnostic path, exhaust the free ones (the code path, logs already in hand) first, state
  what the paid one would tell you that they cannot — a repeat pull returning identical output is a
  second tap for zero information — and never spend a state-destroying action as a probe.
  `.claude/output-styles/orient.md` → step 3 (Route) gains the matching correction at the point the
  misroute happens: if the answer sits in code in this repo it is Complicated, not Complex, and a
  probe that costs the constraint is priced before it is chosen.
- **SIDE QUESTS:** the boot log itself is a trap and stays one — a code follow-up this retro
  deliberately did not fix. `src/scripts/run-autonomous.ts` starts the shared clock/news/price
  connections (line 187), polls news (line 209) and seeds the daily-loss baseline (line 228) **before**
  `await credentials.reconcile(bootControls)` (line 252) applies the bridge-delivered rotated
  credential, so every boot prints a burst of alarming `401`s from the dead env credential
  (`SKYNET_BOT_SAURON_KEY/SECRET`) that are expected noise — and then a healthy process prints
  nothing at all. Noise-at-boot plus silence-as-health is a log design that invites exactly this
  misdiagnosis from anyone skimming, including the next session. Logged to `docs/IDEAS.md`; the fix
  is either reconciling credentials before the first outbound call or labeling the pre-reconcile
  failures as expected.

---

### Two concurrent event-research sessions both registered forward-test `FT-25` — the id came from a live read of a file every sibling was also reading

- **SHA:** n/a (fix on `.github/prompts/event-research.md` and `scripts/forward-test-id-scan.mjs`)   **DATE:** 2026-09-04   **STATUS:** closed
- **SIGNAL:** merge commit `28be7c30` on `research/hammack-remarks-2026-09-03` conflicted in
  `docs/research/forward-tests.md` — two unrelated, already-squash-merged research PRs (a CRWV
  conference study and a Challenger-layoffs study) had each independently registered a new row
  numbered `FT-25`. Resolved by hand at the time, as a merge conflict, with no follow-up: the
  underlying process gap that produced it was never diagnosed or fixed. Re-scanning the ledger for
  this fix (`forward-test-id-scan.mjs`'s first run) also surfaced **seven** more pre-existing id
  collisions the FT-25 fix never touched — `FT-26`, `FT-27`, `FT-32`, `FT-45`, `FT-47` (5 distinct
  hypotheses under one id) and `FT-48` — none of which had ever produced a merge conflict because
  each pair happened to land in separate, non-overlapping PRs.
- **ROOT CAUSE:** `docs/research/forward-tests.md` is one shared markdown table of pre-registered
  hypotheses with a sequential bare id (`FT-N`). `.github/workflows/moneypenny-events.yml`'s
  "research due events" job runs MULTIPLE concurrent sessions, one matrix leg per due event, each
  following `.github/prompts/event-research.md` — and that prompt never named an id-assignment
  procedure at all, so every session independently read the file's current tip and assumed the
  next integer. Two sessions starting close enough together read the same highest number before
  either had appended its own row, and both registered the same id — a classic read-then-write
  race with no lock, made worse by the file being shared across every concurrent leg by design.
- **PREVENTION:** gate + doctrine, at both the source and behind it. `.github/prompts/event-research.md`
  now instructs new forward-test registrations to use an id namespaced to the session's own
  assigned event (`FT-<event-id>-<n>`, `<n>` counted only within that event's own prior rows) —
  removing the race at the source, since the id no longer derives from a live read of a file every
  concurrent sibling is also appending to, only from something each session already owns
  exclusively. Behind that, `scripts/forward-test-id-scan.mjs` + `forward-test-id-budget.json` +
  `tests/arch/forward-test-id.spec.ts` is a permanent, cheap (no token, no network, pure text-file
  parse) mechanical net that reports any `FT-...` id shared by more than one row — the same
  eye/budget/spec shape as every other gate in `docs/COACHES.md`'s roster. The existing ~53 legacy
  bare-number rows, including the seven newly-found collisions, are grandfathered as-is; the budget
  starts at the honestly-measured `7`, not a fabricated `0`, per "grandfather, then shrink."
- **SIDE QUESTS:** the seven newly-found pre-existing collisions (`FT-26`/`27`/`32`/`45`/`47`/`48`)
  are real ledger debt this fix intentionally left untouched — renumbering them is scoped-out
  follow-up work, tracked by the new gate's non-zero budget rather than fixed in this PR.

---

### CI install times swung 10s to 300+s on the same ~570 packages — setup-node's cache has no restore-keys fallback

- **SHA:** n/a (fix on `.github/workflows/pipeline.yml`)   **DATE:** 2026-09-04   **STATUS:** closed
- **SIGNAL:** Eric: "3+ minutes to install node packages is highly suspicious; it shouldn't take
  that long... I feel it should be less than a minute." Pulling real timing for `verify`'s two
  install steps across 15 recent runs (via the new `ci-install-duration-scan.mjs`, itself shipped
  this evening) showed the actual spread: root's step ranged 10s–304s, app's ranged 5s–255s, on the
  same lockfiles the whole time. Sub-40s was already being hit repeatedly — the problem was never a
  hard floor, it was that half the runs weren't getting anything close to it.
- **ROOT CAUSE:** confirmed against a specific GitHub issue, not assumed: `actions/setup-node`'s
  built-in `cache: npm` computes ONE exact-hash key and has no `restore-keys` fallback at all
  (actions/setup-node#627, #1120). Any lockfile change anywhere — a dependency bump, or (as
  happened three times this evening) the cache-key SHAPE itself changing — invalidates that single
  key completely, with zero partial reuse of the rest of `~/.npm`. Every such change costs a full
  cold install for every package, not just the ones that actually changed, and there is no middle
  ground between "exact hit" and "total miss" the way there would be with a prefix fallback.
- **PREVENTION:** script — `verify`, `arm-auto-merge`, and `deploy` all drop `setup-node`'s
  implicit `cache: npm` for an explicit `actions/cache@v4` step with `restore-keys:
  npm-${{ runner.os }}-` alongside the exact key. A future lockfile change now degrades to "mostly
  warm, fetch the delta" instead of "cold, refetch everything" — the actual lever for consistency,
  not a package-manager swap or a bigger runner, both of which were on the table and didn't survive
  this root-causing.
- **SIDE QUESTS:** this migration itself pays one more one-time full-cost run — the key FORMAT
  changed (`npm-${{ runner.os }}-...` replacing setup-node's internal `node-cache-...` naming), so
  nothing under the new key exists yet either. Consistent with the rest of tonight: a real, paid,
  one-time cost in exchange for a category change in the steady state, not a repeat of the same gap.

---

### Eight open PRs sat red on commitlint at once — nothing in the local path ever ran the same check CI does

- **SHA:** n/a (fix on `scripts/ship.sh` and `.github/prompts/event-research.md`)   **DATE:** 2026-09-04   **STATUS:** closed
- **SIGNAL:** Eric, scanning open PRs after two unrelated fixes: "there are many failing due to
  commit lint failures. This should be caught before committing to prevent this error. I expect
  automation to guard and never fail due to this error." A scan of the 20 open PRs found 8 with a
  failing `verify` job; reading the actual commitlint output (not assuming) showed three distinct
  rule violations, not one: `header-max-length` (a 102-char PR title), `body-max-line-length` (an
  unwrapped analysis paragraph in a commit body), and `type-enum` (a commit typed `research(...)`,
  which isn't a Conventional-Commit type — `docs(research): ...` is the one every other PR here
  uses). All eight were `docs(research): ...` PRs from the event-research automation lane.
- **ROOT CAUSE:** this repo's local guard against a bad commit message is `.husky/commit-msg`
  (`npx --no-install commitlint --edit "$1"`), installed by the `prepare` npm script — except
  `prepare` reads `test -n "$CI" || husky`, deliberately skipping install whenever `$CI` is set, on
  the ordinary assumption that a CI runner never needs a human's local hooks. The event-research
  lane breaks that assumption: `.github/workflows/moneypenny-events.yml`'s `research due events`
  job runs a Claude session (`claude-code-action@v1`) that composes its own commit message and
  calls `git commit` directly from inside a GitHub Actions job — and GitHub Actions sets `CI=true`
  unconditionally, by platform design, for every job. So the one lane whose runner IS the place a
  human would normally rely on the hook is exactly the lane where the hook can never exist. The
  only thing that ever checked these messages was the separate `verify` job's own
  `commitlint --from --to`, which runs after the PR is already open — too late to prevent it, only
  able to report it.
  What else crosses this system: `scripts/ship.sh`'s own local `open` verify (`npm run verify`)
  has the identical gap for every OTHER lane, research or not — it runs typecheck/lint/test but
  never commitlint, so an engineering PR opened via `/ship` (including three opened this session)
  passed by luck, not by a check. `.github/prompts/event-research.md` already documented the
  `header-max-length` rule in prose, correctly, but never instructed running commitlint locally,
  and said nothing about the other two rules — a documented rule with no mechanical check behind
  it caught one violation type and missed two.
- **PREVENTION:** script, at both crossing points. `scripts/ship.sh`'s `cmd_open` now runs
  `npx commitlint --from <merge-base with origin/$base> --to HEAD --verbose` as part of its local
  verify, fetching `origin/$base` first (the day's other lesson, applied here too: a stale local
  ref would compare against the wrong base) — this covers every lane that ships through `ship.sh
  open`, mechanically, not by reminder. `.github/prompts/event-research.md` (a lane that composes
  and pushes its own commits, never touching `ship.sh open`) now instructs writing the message to a
  file and running `npx commitlint --edit <file>` before committing, and states all three rules
  that have actually fired, not just the one that had prose already.
- **SIDE QUESTS:** none — the two fixes above are the whole crossing; no other lane commits from a
  path neither covers.

---

### The app/ cache fix only ever warmed a scope no other PR could read — verify never runs on main

- **SHA:** n/a (fix on `.github/workflows/pipeline.yml`)   **DATE:** 2026-09-04   **STATUS:** closed
- **RECURS:** The CI `verify` job's `app/` install re-fetched from the network on almost every run — the cache key never saw its lockfile [INCOMPLETE — see the follow-up entry above]
- **SIGNAL:** Eric, reading a live CI run: "verify is still installing dependencies twice... This
  feels like a complete waste of time." Three separate PRs that evening (#1194, #1203, #1206) each
  ran `verify` and each showed the identical pattern in its raw log: `Install dependencies` and
  `Install app dependencies` both with NO `Cache restored` line, every time, on every branch,
  regardless of how many prior runs had already "saved" a cache under the supposedly-fixed key.
- **ROOT CAUSE:** the earlier fix (previous entry) was a real key fix in the wrong job. `verify`
  triggers only on `pull_request` — and GitHub's own documented behavior is that a cache saved by
  a `pull_request`-triggered run is scoped to that PR's merge ref: restorable only by a later run
  of the SAME pull request, never by the base branch or by any other PR
  (docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching, confirmed by
  search rather than assumed from memory, given how much of this evening was already spent on
  claims that turned out unverified). Nothing in this workflow ever ran the app-inclusive install
  on a `push` to `main` — `deploy` (the one job that DOES run on push) still only ran `npm ci`
  (root), never `npm ci --prefix app` — so the one scope every future PR's `verify` run CAN fall
  back to (its base branch) never had anything populated in it under this key. Every PR branch was
  therefore guaranteed to pay a full cold install for `app/`, forever, no matter how many other
  PRs had run `verify` before it — which is exactly the pattern the logs showed and the previous
  entry's "should warm on the next run" claim couldn't survive contact with.
- **PREVENTION:** script — `deploy`'s `setup-node` step now carries the same
  `cache-dependency-path`, and a new step (`npm ci --prefix app`) runs there purely to populate the
  shared cache; `deploy` runs on every push to `main`, which IS a scope `pull_request` runs can
  restore from. This is GitHub's own documented remedy for this exact class of gap ("ensure there
  is a trusted workflow that keeps the cache updated... triggered by a push to the default
  branch"), not an improvised one.
- **SIDE QUESTS:** the previous entry's ledger claim ("the next app-touching PR's verify run should
  show a fast install") was falsifiable and false — flagged in place rather than deleted, per this
  evening's earlier lesson that a wrong claim gets corrected on the record, not quietly dropped.
  This fix is unverified until a PR opened after `deploy` next runs on `main` actually shows a
  `Cache restored` line for `app/` — that is the real proof, still pending as this entry is banked.

---

### The CI `verify` job's `app/` install re-fetched from the network on almost every run — the cache key never saw its lockfile [INCOMPLETE — see the follow-up entry above]

- **SHA:** n/a (fix on `.github/workflows/pipeline.yml`)   **DATE:** 2026-09-04   **STATUS:** closed (superseded — the fix below was real but insufficient; the completing entry is above this one)
- **SIGNAL:** Eric posted the Actions log for PR #1179's `verify` job: `Install dependencies` (root)
  5m03s, `Install app dependencies` 2m35s — the two summed almost exactly to the "7.5 minutes" he'd
  flagged the turn before, which is what revealed the earlier ledger entry had answered the wrong
  install. He then asked directly: "why do we need 2 separate installs? that looks like a huge
  process smell." Detection lag: one exchange — the screenshot made it visible immediately once
  looked at; before that, nobody had read a `verify` job's own timing.
- **ROOT CAUSE:** `app/` is a separate package (own `package.json`, own lockfile — not an npm
  workspace), so it genuinely needs its own `npm ci`; two installs are not themselves the smell.
  The smell is that `actions/setup-node`'s `cache: npm` step declared no `cache-dependency-path`,
  so its cache key hashed ONLY the root `package-lock.json`. Reading the job's raw log settled it
  mechanically rather than by inference: one `Cache restored successfully` line, for a key derived
  from the root lockfile only, then `npm ci` (root, 442 packages) in 5m, then `npm ci --prefix app`
  (128 packages) in 3m with no cache activity logged for it at all. Root's lockfile is rarely
  touched by an `app/`-only PR, so that key HITS almost every run — and `actions/cache` only
  re-uploads on a MISS, so every package `app/`'s install fetched fresh during that hit run was
  discarded the moment the job ended. The next PR paid full network cost again, forever, because
  the key that would have warmed on it was never the one being watched.
  What else crosses this system: `moneypenny-events.yml` / `moneypenny-repair.yml` also call
  `actions/setup-node` with `cache: npm` — neither installs `app/`, so neither needed this fix
  (checked, not assumed).
- **PREVENTION:** script — `.github/workflows/pipeline.yml`'s `verify` job now sets
  `cache-dependency-path` to both `package-lock.json` and `app/package-lock.json`, so the cache key
  changes exactly when either tree's dependencies do and both trees' fetches persist across runs.
  Root's 5m is extraction time on an already-warm cache, not a caching gap, and stays open as a
  separate, smaller question (below).
  **This was the right key, in the wrong place.** `verify` only ever runs on `pull_request` events,
  and a cache a `pull_request`-triggered job saves is scoped to that PR's own merge ref — GitHub
  restores it only on a re-run of the SAME pull request, never on the base branch or any other PR.
  Three separate PRs' `verify` runs the same evening (#1194, #1203, #1206) each showed a cold
  "Install app dependencies" with no `Cache restored` line, one after another, because none of them
  could ever see a cache another PR branch had saved. The completing fix is the entry directly
  above this one.
- **SIDE QUESTS:** whether root's 442-package `npm ci` can be faster than 5 minutes even on a warm
  npm cache (a bigger hosted runner? `npm ci`'s known link-step overhead on standard 2-vCPU
  runners?) is unmeasured; unmerging root and `app/` into one npm workspace would remove the second
  `npm ci` invocation entirely but is a real migration (build tooling, Docker, CI all touch the
  split) — not a reactive fix (→ docs/IDEAS.md).

---

### A remote session's `origin/main` had genuinely diverged from the real tip, not just aged — and the first ledger entry for this got the number wrong too

- **SHA:** n/a (fix on `.claude/hooks/session-start.sh`)   **DATE:** 2026-09-04   **STATUS:** closed
- **SIGNAL:** Eric flagged "7.5 minutes were spent on installing dependencies" while watching a
  session; that number turned out to belong to a *different* install (a CI `verify` job's — its own
  ledger entry above), but the session had a real, separate problem: an install against a stale
  `origin/main` produced three red checks (`fast-check`, `@testing-library/jest-dom`, `happy-dom`
  all missing) several minutes after an install that should have provided them.
  A second, worse signal followed the first fix: the ledger entry written for it claimed the ref
  was "~390 commits behind the real tip" — a number that was never actually measured, just written
  because it sounded plausible. Eric caught it by asking directly whether there was something to
  learn from "the 390 overlooked commits." There wasn't a 390 to learn from; there was a fabricated
  number in the permanent record, which is the more serious finding.
- **ROOT CAUSE:** two, at two different levels.
  Mechanism: the container's `origin/main` ref did not simply lag — `git merge-base --is-ancestor`
  showed it was NOT an ancestor of the real tip at all. Measured (not estimated): 66 commits
  reachable from the real tip and not from the old ref, 55 reachable from the old ref and not from
  the real tip, six days apart. The old commit is still reachable from a dozen other open branches
  and from tags on `origin` — nothing was deleted — which points to some point-in-time reordering
  or replay of `main`'s recent history rather than data loss, but the exact mechanism was not
  further diagnosed; that is an open question for Eric, not this entry's to answer.
  Process: the first fix shipped a specific, confident-sounding number with no command run to back
  it — `git rev-list --count` was never called. A plausible number in a ledger entry reads the same
  as a verified one to the next reader; nothing distinguished them until asked.
- **PREVENTION:** script — `.claude/hooks/session-start.sh` (wired in `.claude/settings.json`,
  remote-only) fetches `origin/main` and installs both dependency trees against the lockfiles at
  that refreshed tip before the first turn; the CLAUDE.md ship-loop line now reads `git fetch
  origin main && git checkout -B … origin/main` as the same fix at the point of branching, for a
  session that branches more than once. No custom caching layer: `npm install` (not `npm ci`) is
  already a fast no-op when nothing changed, so there is nothing to reinvent there — an earlier
  draft of this fix added a hand-rolled sha256 stamp file to skip a call that was already
  sub-second, which was itself a smaller instance of the same over-fitting this entry is about.
  Doctrine, for the process failure: a number in a ledger entry needs the command that produced it
  in the same breath, or it doesn't go in.
- **SIDE QUESTS:** whether `main`'s history was intentionally rewritten between 2026-08-28 and
  2026-09-03, and if so why and whether it recurs — asked of Eric directly rather than filed, since
  only he or GitHub's audit log can answer it, and a wrong guess here would be the same mistake
  this entry is about.


### The prior fix for the feedback-log seam only worked for the one call site it didn't need to fix

- **SHA:** n/a   **DATE:** 2026-09-03   **STATUS:** closed
- **RECURS:** The first-feedback milestone never earned in production — the engagement track read the feedback log with the wrong key
- **SIGNAL:** found by code review while re-plumbing the ladder gate onto a new message log (a
  member request to lower the gate from "filed an issue" to "said hello"), not by a report — the
  binding below it never independently surfaced a symptom distinct from the incident it was meant
  to fix. Re-reading `progression-service.ts`'s `deps.readFeedback?.(opaqueMemberId ??
  participantId)` against the SAME-DAY fix in the entry below showed the two disagreed about which
  id shape the wrapper receives.
- **ROOT CAUSE:** the earlier fix's wrapper (`serve-dashboard.ts`) assumed its argument was ALWAYS
  a raw participant id and called `ownerEmailFor(id)` unconditionally, returning an empty list the
  moment that lookup failed. But `view()`'s own doc says "every HTTP route passes [the opaque id]
  now" — and they do (`onboardingView`, `plays-api-routes.ts`, `option-api-routes.ts`,
  `trade-api-routes.ts` all pass it as the second argument, which `?? ` prefers over the
  participant id). So the wrapper's `ownerEmailFor` call was handed an opaque hash on every one of
  those paths, never matched a participant, and read as "no owner" — silently re-breaking the
  exact gate the earlier fix believed it had closed. Only the companion tool's bare
  `view(participantId)` call (no session, no opaque id to pass) ever exercised the wrapper
  correctly.
- **PREVENTION:** script — `logKeyFor` (`owner-link-store.ts`) replaces the ad hoc wrapper: it
  tries `resolveEmail(id)` and falls through to `id` unresolved instead of emptying, which is
  correct for BOTH shapes (a real participant id resolves through the owner link; an
  already-opaque id simply doesn't resolve and is used as-is). `tests/server/owner-link-store.spec.ts`
  pins both directions. Ledger note: a fix that only proves itself against the failing report's
  own repro, and never against every OTHER caller of the same seam, can silently reintroduce the
  bug for whichever caller wasn't in the repro — the generalization step is part of closing the
  incident, not optional follow-up.
- **SIDE QUESTS:** none

### The first-feedback milestone never earned in production — the engagement track read the feedback log with the wrong key
- **SHA:** 5813bc4   **DATE:** 2026-09-03   **STATUS:** closed
- **SIGNAL:** Eric, live in Moneypenny's rail: "Why hasn't my onboarding … meet Moneypenny been completed?" — she could see five filings in his log (read by opaque member id) while onboarding step 2 and the ladder gate (read through the progression service) said none. Shipped in #1138 (2026-09-02); noticed ~1 day later, and only because a second reader of the same ledger disagreed with the first.
- **ROOT CAUSE:** `feedback-log.ts` keys entries by `opaqueMemberId(email)`; `serve-dashboard.ts` bound the progression service's `readFeedback` as `(id) => feedbackLog.list(id)` with the PARTICIPANT id, so `deriveEngagementEarned` always saw an empty list. Every consumer of the engagement track (M·01 step 2, the M·02 gate, `/api/learn`'s celebration) was blind; `/api/feedback`'s own count, keyed correctly, was the one honest reader.
- **PREVENTION:** script — `ownerEmailFor` (participant → owner email, `owner-link-store.ts`) is now the one seam that turns a desk id into the log's key, and the binding in `serve-dashboard.ts` goes through it; `tests/server/owner-link-store.spec.ts` pins the lookup. Ledger note: two ledgers keyed by different identities (participant id vs. opaque member id) is the trap — any new reader of the feedback log from a participant-id context must cross that seam.
- **SIDE QUESTS:** none

### CLAUDE.md forbade narration comments from day one; nothing enforced it, so 195 accumulated in 18 commits

- **SHA:** n/a   **DATE:** 2026-08-30   **STATUS:** closed
- **SIGNAL:** an unrelated DX audit (asked to find scriptable/token-burn opportunities) surveyed
  `src/` and found 264 comments citing a bare issue/PR number, 195 of them matching a narration
  pattern (`(#588)`, "used by X", "this was added/removed"). CLAUDE.md's "Doing tasks" section had
  already stated the opposite rule — "never reference the current task, fix, or callers... those
  belong in the PR description and rot" — since the file's first commit. Detection lag: the entire
  life of the repo (2 days, 18 commits touching `src/`) — the rule existed in every session's context
  the whole time and nothing ever checked a diff against it.
- **ROOT CAUSE:** the rule was prose-only, in a file the *generator* reads but nothing *re-checks the
  generator's own output* against. A stated house-style rule with no eye behind it is advisory in
  name only — it constrains a session's intent, not what actually lands, so drift accumulates exactly
  as fast as PRs land (in this repo's case, 195 instances in 18 commits — days, not months). Same
  shape as the incident above: a real constraint existed, nothing watched it.
- **PREVENTION:** gate + doctrine, both landed same-session. `scripts/comment-bloat-scan.mjs` (new
  Comment-bloat Coach, `docs/COACHES.md`) flags the pattern; `comment-bloat-budget.json` grandfathers
  today's 190 (post one demonstration rep — see SIDE QUESTS) and ratchets down as touched;
  `tests/arch/comment-bloat.spec.ts` runs it advisory in CI per the 2026-08-29 debt-gate policy.
  Doctrine: `docs/ENGINEERING.md`'s "Co-locate intent with structure" section now states the WHY-vs-
  narration split explicitly, and `.claude/agents/reviewer.md`'s checklist names it, so both the scripted eye and
  the review-time judgment call are covered — not a mass rewrite (would violate the "grandfather,
  then shrink" rule for retroactive-judging conventions, `docs/COACHES.md`). The scan also now rides
  the existing secretary digest Routine (`trig_01KaMC2uR3cFW5XTUL6rzPuS`), volume-gated (only
  escalates when the budget is exceeded, never on a quiet cycle) rather than holding its own clock —
  `docs/ROUTINES.md`'s "never add a poller" rule, applied before a second poller could be built.
- **SIDE QUESTS:** the scanner's own recall is coarse by design (a bare issue-number citation, not
  WHY-vs-narration classification) — most flagged lines in the first real run were legitimate JSDoc
  field docs with a harmless citation riding along, not narration to delete outright. The correct
  fix in those cases was surgical (strip the citation, keep the doc), not deletion; a future
  drill/athlete for this Coach needs that distinction encoded, not just the raw scan. → docs/IDEAS.md.

---

### A `${{ }}`-in-`echo` interpolation stripped every quote from a JSON output, and a matrix job vanished with no failing job to blame

- **SHA:** 69ed0b5   **DATE:** 2026-08-30   **STATUS:** closed
- **COVERS:** 02b026b, f570d05, 25749d6, 492d164, 030640c, 587f219, 7b727b5, cecb4b1, f1fcb2b,
  b9abd25 — every "Moneypenny Events" run that failed on `main` between b9abd25 (#930, 2026-08-29
  19:17 UTC) and the fix landing in f3bef77 (2026-08-30 05:16 UTC); each push in that window built
  the pre-fix workflow file and hit the identical quote-stripping bug below. `incident-scan.mjs`
  matches by exact run sha, and this entry's own `SHA:` names the FIX commit rather than any
  failing run's — so without this field, every one of these kept re-appearing as a fresh UNLEARNED
  incident indefinitely, even though the root cause was already diagnosed and shipped. See
  `scripts/incident-scan.mjs`'s `isLearned()` for the matching fix (checks `COVERS:` lines too).
- **SIGNAL:** `incident-scan.mjs` listed 9 "Moneypenny Events" runs UNLEARNED on `main`. The
  candidate run's jobs (`route`, `build-feedback`, `build-plan`) all showed `success`/`skipped` —
  no failing job anywhere — yet the run's own `conclusion` was `failure`, and the `build-events`
  matrix job that should have appeared (the run's own `due for research` annotation listed 14
  events) was entirely absent from the jobs list, not even `skipped`. Detection lag: this incident
  had recurred 9 times over 14 days before anyone traced one to a cause, because nothing about it
  looked like a failure from the jobs UI.
- **ROOT CAUSE:** `moneypenny-events.yml`'s screen step falls back, on a git-push race, to
  `echo "due=${{ steps.events.outputs.due }}" >> "$GITHUB_OUTPUT"`. GitHub substitutes `${{ }}`
  expressions into the run script's TEXT before bash ever parses it — so a JSON-array value full of
  `"` characters breaks the surrounding double-quoted `echo` string apart. Reproduced directly:
  `echo "due=[{"id":"x","reason":"y"}]"` prints `due=[{id:x,reason:y}]`, valid-looking shell output
  but invalid JSON. `build-events`' matrix (`fromJSON(needs.route.outputs.due_events)`) then fails
  to evaluate on that corrupted string — and a job whose matrix strategy fails to evaluate never
  gets a job record at all, so the failure has NO visible job, NO visible step, only the run's own
  `conclusion` field. **What else crosses this system?** any `${{ steps.*.outputs.* }}` value
  interpolated the same way — found two more instances in `pipeline.yml` (image tags; currently
  harmless since tags never contain `"`, same anti-pattern though).
- **PREVENTION:** gate (partial) + doctrine + idea. The one live site (`moneypenny-events.yml`'s
  screen step, both the no-token and push-race fallback lines) now passes the value through `env:`
  (`EVENTS_DUE`) instead of inlining `${{ }}` into the script text — bash variable expansion
  preserves embedded quotes literally, so no combination of characters in the value can break it.
  Doctrine: the fix is commented in place, naming the mechanism, so the next edit to that step
  doesn't reintroduce it. A general `workflow-lint.mjs` rule (raw-line regex, no block-scalar
  parsing needed) is filed as an idea (`docs/IDEAS.md`) rather than built in this pass — one
  incident, one prevention; the class-wide gate is a separate, larger piece of work.
- **SIDE QUESTS:** the workflow-lint rule above (→ docs/IDEAS.md); the two `pipeline.yml`
  instances are noted there too, not fixed here since they're not currently triggering anything.

---

### A stale worktree's incident-scan re-flagged a false positive a newer commit had already fixed

- **SHA:** 8b86f83   **DATE:** 2026-08-30   **STATUS:** closed
- **SIGNAL:** `ship.sh open`'s incident-scan advisory reported 21 UNLEARNED incidents on `main`,
  including the exact commit (#925, `8b86f83`) that had shipped a fix for GitHub's zero-job
  "phantom push" false positive one session earlier. Caught during `/retro` triage, ~5 hours after
  #925 merged — not by any gate, but by noticing `grep phantom scripts/incident-scan.mjs` came back
  empty in a worktree whose candidate incident *was* the phantom-fix commit itself.
- **ROOT CAUSE:** this session's worktree was branched 57 commits behind `origin/main` (never
  fetched fresh), so its local `scripts/incident-scan.mjs` predated #925's `hasZeroJobs` filter.
  `incident-scan.mjs`, `digest-scan.mjs`, and `plan-closure-scan.mjs` all read LIVE GitHub state
  (workflow runs, issues) through LOCAL script code — correct only when the local code is at least
  as new as the last detection fix. A stale worktree silently re-runs the old, less-accurate logic
  against current data with no signal that anything is out of date. **What else crosses this
  system?** every `ship.sh open` advisory that hits the GitHub API, in every worktree spun up from
  whatever `main` looked like when it was created — this is a class, not a one-off.
- **PREVENTION:** gate — `scripts/ship.sh` `cmd_open` now fetches `origin/main`'s current tip sha
  over REST (one call, same bucket already spent on the other advisories, no `git fetch`/SSH
  needed) and prints a worktree-staleness warning when the local object database doesn't have that
  commit, right before the incident/digest/plan-closure advisories that depend on fresh code.
  Advisory only, degrades silently on any API error — never a flaky gate.
- **SIDE QUESTS:** none — the fix here already covers every current live-state advisory; a same-shape
  script added later inherits the warning automatically since it fires once, ahead of the block.

---

### A batched research run hit `--max-turns` mid-wrap-up and orphaned three PRs with no CI

- **SHA:** n/a (workflow-only fix, held for merge)   **DATE:** 2026-08-29   **STATUS:** closed
- **SIGNAL:** Eric asked why #801 (and, on inspection, #799/#800 too) hadn't auto-merged — each
  showed zero CI check-runs at all (confirmed via both the Checks API and the legacy commit-status
  API: `total_count: 0`), so branch protection was waiting on a `verify` check that would never
  appear. Detection was manual, ~10 hours after the PRs were opened — nothing in the repo's own
  automation flagged them as stuck (the stall audit watches issues, not orphaned research PRs).
- **ROOT CAUSE:** `build-events` was one Claude session looping over the *entire* due-events list
  in a single `--max-turns 100` budget. That number measured "how much legitimate research is
  owed this week," never "is this session stuck" — the two got conflated because batching put them
  in the same variable. On this run, four due events (ism-services, treasury-20y-bond,
  retail-sales, opex) shared that one budget; the session finished ism-services cleanly, opened
  PRs for the other three, then hit turn 101 mid-wrap-up (`error_max_turns`, 25 min, $11.50) before
  finishing whatever step normally leaves a PR in a state GitHub reliably fires `verify` for. The
  three orphaned PRs still had real, correct research content and had even gotten auto-merge
  armed — only their CI never ran. #724's own risk callout named this exact shape in advance
  ("six critical prints + FOMC/CPI hit daily cadence at once… ~20+ owed sessions/day") without
  anyone connecting it to the turn-budget-is-shared design until it actually happened.
- **PREVENTION:** gate. `build-events` is now a `strategy: matrix` job, one leg per due event
  (`.github/workflows/moneypenny-events.yml`), each with its own `--max-turns 60` sized for a single
  event's work instead of a whole batch's. This makes the guard *tighter*, not looser — a genuinely
  stuck session on one event is now caught inside a smaller window — while removing the failure
  mode entirely: no batch is ever large enough to share a budget several events race against.
  `.github/prompts/event-research.md` now tells each session it owns exactly one pre-assigned
  event id and to stop cleanly (not guess a substitute) if that id is no longer due. Immediate
  unblock for #799/#800/#801 themselves: merged `main` into each stuck branch (a real synchronize
  event, not the banned empty-commit-to-kick-CI move) — CI fired fresh and all three auto-merged.
- **SIDE QUESTS:** The exact GitHub-side mechanism that suppressed these three PRs' `verify` check
  was never fully pinned down — the App token was confirmed correctly used for git auth throughout
  (per the action's own logs), so this isn't the classic GITHUB_TOKEN-suppression class already
  banked above; something about the run being killed mid-turn correlates with the webhook never
  firing, but the causal link is inferred from timing, not proven from GitHub's side. Worth a
  deeper look if the matrix fix doesn't fully eliminate recurrences. Also flagged, not built here:
  no automation currently notices an orphaned, checkless PR on its own — the postmaster's stall
  audit covers issues, not PRs; a PR-side stall check would have caught this in minutes instead of
  hours.

---

### A burst of labeled events collapsed to the wrong survivors, and the feedback lane never claimed the issue

- **SHA:** 021bf0d   **DATE:** 2026-08-29   **STATUS:** closed
- **SIGNAL:** Two independent occurrences, back to back. #716 stalled with six `labeled` webhook
  events fired (a duplicate label-apply doubled the usual three) and no claim; #732 stalled the
  next submission with the usual four labels. Neither failed loudly — the Actions tab showed a
  pile of runs, most reporting `cancelled` with zero jobs, and the one thing anyone would check
  (`moneypenny-events.yml`'s own job status) read "success" on the runs that did execute, because the
  `if:` condition they evaluated was simply false. Detection was manual both times: someone asked
  "why isn't this being worked" and had to trace it from workflow-run history, not from any signal
  the system raised on its own.
- **ROOT CAUSE:** `src/server/feedback-service.ts` attaches every label a submission earns
  (kind + `feedback` + `curated` + `member-<id>`) in ONE API call, deliberately separate from issue
  creation (see that file's own header comment, which already documents the *first* half of this
  bug class — labels baked into the create call never fire `labeled` at all). GitHub answers a
  multi-label POST by firing one `labeled` webhook PER label, all in the same instant. All of them
  shared moneypenny-events.yml's one concurrency group per issue, and GitHub's queue keeps only the
  LATEST pending run per group when several arrive at once — it does not queue everything
  (`cancel-in-progress: false` only protects a run already RUNNING from being cancelled; it says
  nothing about how many can be PENDING, which is capped at one). A same-second burst of N events
  therefore collapses to at most two survivors — whichever happened to be running plus whichever
  was queued last — and which N-2 events get dropped is an artifact of webhook delivery order, not
  anything the workflow's own logic controls. The one step that actually claims the issue
  (`node scripts/moneypenny/index.mjs --claim-feedback`) was gated on `github.event.label.name ==
  'feedback'` specifically, so the bug only manifests as a *miss* when the `feedback` event is the
  one that loses the race — which is exactly what happened both times.
- **PREVENTION:** gate. `moneypenny-events.yml`'s concurrency `group:` now includes
  `${{ github.event.label.name || '' }}`, so each label on an issue gets its own lane and sibling
  labels can never cancel each other's run — the claim step's own `if:` is unchanged and correct
  once the run it depends on is guaranteed to happen. A repeat of the *same* label still collides
  in its own lane, which is the intended dedupe: `claimFeedback`'s lease already makes a same-label
  retry a safe no-op rather than a second build. A same-session investigation of #732 independently
  proposed loosening the claim step's `if:` to read the issue's current label set instead of the
  triggering event's single label — functionally equivalent once the concurrency fix landed first,
  so it was dropped rather than stacked: the narrower, already-shipped fix fully closes the gap
  without widening the claim step's trigger surface for no remaining reason.
- **SIDE QUESTS:** Feedback-to-shipped latency (issue creation → merged & deployed) is not
  currently tracked as a metric anywhere in this repo — raised by Eric directly (2026-08-29:
  "performance is a first class metric... it feels like the total time to think on feedback to
  build features has been increasing") in the same conversation that surfaced this incident. Worth
  its own measurement pass rather than folding into this entry — see the follow-up research this
  incident prompted.

### The bots rollback deployed `null/null:null`, because "not empty" was mistaken for "real"

- **SHA:** 947a4f4   **DATE:** 2026-08-26   **STATUS:** closed
- **SIGNAL:** `ci-medic` filed #671 for a red `release · deploy bots` job on run 33024006048,
  naming the smoke test as the failing step. The *second* failure in the same job was the louder
  one and went unnamed: `Roll back bots to previous image` died on `Could not find image
  "docker.io/null/null:null"`. Detection was immediate (the medic fires on the red run), but the
  capsule's log tail came back empty — its own fetch choked on the terminal escape sequences in
  the log — so the evidence had to be pulled by hand before anything could be diagnosed.
- **ROOT CAUSE:** This was the bots app's first-ever deploy, so `flyctl image show
  -a skynet-capital-bots --json` answered with every field null — the correct answer to "what was
  running before?" when nothing was. The jq expression that lived inline in `pipeline.yml`
  interpolated those nulls straight into its format string and produced the literal
  `null/null:null`. The rollback step's guard was `steps.prev-bots.outputs.image != ''`, and
  `null/null:null` is emphatically not empty — so the guard designed to skip a rollback that
  cannot happen instead *authorised* one, and handed flyctl an image reference that can never
  exist. One failing step became two, and the path that exists to rescue a bad release became the
  thing that failed. This is the fifth instance of the class already banked here — **a check that
  validates the wrong artefact reports success forever** (`ship.sh automerge` parsing for an
  `errors` key, `checkbody` linting the local file rather than the shipped body,
  `/security-review` grading an empty diff): here the artefact checked was *string emptiness*
  when the question was *image existence*. The multiplier was copy-paste — the same expression
  was pasted in **four** places, including the DASHBOARD's rollback, where the same null answer
  would have broken recovery of the live public app.
- **PREVENTION:** gate + script. `scripts/fly-image-ref.mjs` is now the single place that turns a
  `flyctl image show --json` payload into a reference, and it emits one only when every component
  is a real non-empty string — a null record, a partial record, an empty array and malformed JSON
  all render as silence, which is what the `!= ''` guards were always written to read. All four
  inline copies in `pipeline.yml` are now shims calling it. `tests/scripts/fly-image-ref.spec.ts`
  drives the real entrypoint and pins the null record explicitly, so the exact string that broke
  this run cannot be emitted again. Standing rule reinforced: a decision in a workflow `run:`
  block is untested by construction — move it into a specced script and leave the workflow a shim.
- **SIDE QUESTS:** Two, neither acted on. (1) `scripts/smoke-bots.sh` fails with a disjunction —
  "machine not started on <sha>, **or** the controls bridge never armed" — and never says which,
  so the run that motivated this entry cannot be root-caused from its own logs; it is
  envelope-protected, so the fix is Eric's call (raised on #671). (2) `ci-medic`'s log fetch
  drops the entire tail when the log contains escape sequences, which is always — the capsule
  that is supposed to carry the evidence carried none.

---

### `ship.sh automerge` reported success for months of sessions where arming was never possible

- **SHA:** 294b81d   **DATE:** 2026-08-26   **STATUS:** closed
- **SIGNAL:** Eric asked why a batch of research PRs had not auto-merged. Tracing it, `ship.sh
  automerge 659` printed `auto-merge (SQUASH) armed on #659` and the PR read back
  `auto_merge: null` seconds later. Detection lag: unknown but long — every session using this
  path in a proxied environment got the same false success, and the only symptom was PRs quietly
  accumulating.
- **ROOT CAUSE:** Two layers, and the second is the one that hid the first. (1) This session type
  serves only a pinned set of PR-review GraphQL operations through its proxy;
  `enablePullRequestAutoMerge` is not among them, so the mutation was never executed. (2)
  `cmd_automerge` decided success by the ABSENCE of an `"errors"` array — but GitHub (and the
  proxy) return HTTP-level failures as a bare `{"message": ...}` with no `errors` key at all. The
  refusal therefore parsed as success. A check that validates the wrong artefact reports success
  forever; this is the fourth instance of that class banked here, after `checkbody` linting the
  local file rather than the shipped body, `/security-review` grading an empty diff, and the
  arming race that let an already-green PR fall through the cracks.
- **PREVENTION:** gate + script. `cmd_automerge` now detects both response shapes, names the proxy
  and rate-limit cases explicitly, and — shape-independently — READS THE PR BACK and refuses to
  claim an arm unless `auto_merge` is actually set. `tests/arch/ship.spec.ts` executes the real
  predicate against all three response bodies, so the spec cannot drift into testing a paraphrase.
- **SIDE QUESTS:** The GitHub MCP tooling reports its GraphQL budget exhausted for the same user
  while a plain REST token reads fresh — two buckets, one identity. Worth measuring before drawing
  conclusions; not acted on.

### Auto-merge was armed on an envelope-protected diff, past a check that had already said no

- **SHA:** ffd76db   **DATE:** 2026-08-26   **STATUS:** closed
- **SIGNAL:** Self-caught while reading `.claude/skills/governor/SKILL.md` to decide whether three
  unrelated docs PRs could merge — its merge-policy table names the never-auto-merge class as
  "the list is `envelope.json` — check with `envelope-scan --check`, don't reason from memory".
  Detection lag: ~4 minutes after arming. Too late — CI was green and PR #635 auto-merged at
  12:22:58, before the disable call landed ("Can't disable auto-merge for this pull request").
- **ROOT CAUSE:** Not missing information. `envelope-scan --check` had been run on the diff and had
  returned `src/trading/option-ticket.ts` → `protected: true`, and `ship.sh`'s own header states the
  carve-out and points at that same command. The failure was reasoning from the class NAMES in the
  prose ("workflow files, credentials, spend, outward-facing and hard to reverse") and concluding a
  paper-trading order module was not in that class — when the prose says, explicitly, that the list
  IS the file and the file had already answered. Every ingredient of the right decision was present
  and the decision was still wrong, which is what makes prose the wrong instrument at this step.
  Compounding it: the arming happens through the `enable_pr_auto_merge` MCP tool, which never runs
  `ship.sh` — so no amount of correctness in that script's comments could have intercepted it.
- **PREVENTION:** gate. `scripts/ship.sh checkarm <paths...>` exits 5 when any path is protected,
  and is now called from two places: `ship automerge` runs it against the PR's OWN file list from
  the API (not the local tree, which may have moved on), and `ship open` runs it against the diff
  and prints "do NOT arm auto-merge, by ANY route" as the next step instead of the usual arm-it
  line — that printed instruction is the last point the envelope answer can reach a session that
  arms through MCP. `ship automerge` also refuses outright on a 100+ file PR, where the page size
  makes "nothing protected" unproven rather than true. Specced in `tests/arch/ship.spec.ts`.
- **SIDE QUESTS:** the merged diff was left in place rather than reverted — the protected touch is
  two character-identical regexes replaced by an import of the same regexes, with no call-site or
  control-flow change, so a revert costs more churn than the risk it removes. Flagged to Eric with
  the one-command revert rather than decided unilaterally.

### An explicit instruction was quietly overridden by a research-backed counter-recommendation

- **SHA:** 0dddc1a   **DATE:** 2026-08-26   **STATUS:** closed
- **SIGNAL:** Eric: "I gave explicit instruction to tear down arch-budget.json and you added nearly
  150 lines to a 110 line file." Detection lag: an entire session — the deviation shipped in a merged
  PR before anyone flagged it.
- **ROOT CAUSE:** Eric's first message said "I'd expect tooling/process like biome, linting, evals,
  etc. should be able to **fully dismantle this custom process**" — a plain, explicit instruction. A
  research workflow later concluded the ratchet-budget *chassis* was worth keeping (citing real
  precedent: ESLint's own Bulk Suppressions, Notion's `eslint-seatbelt`). That conclusion may have
  been reasonable on its own, but it directly contradicted what Eric had already said, and it was
  presented as settled fact in a report rather than surfaced as a fork needing his sign-off. Proceeding
  on a research conclusion that reverses an explicit instruction is the same failure as proceeding on
  a guess — the confidence of the reasoning doesn't change whose call it was.
- **PREVENTION:** doctrine line, this entry. When a user gives an explicit, specific instruction
  ("tear down X", "delete Y") and later analysis suggests otherwise, that conflict gets surfaced as an
  explicit question *before* acting on the counter-recommendation — never silently substituted and
  reported as if it were the original ask. "I did more research and think X is better than what you
  asked for" is a question, not a status update.
- **SIDE QUESTS:** none — the correction is the second half of this same entry's story, see below.

### Biome's `noExcessiveLinesPerFile` silently misses files dominated by a large template literal

- **SHA:** 5ca2c6c → corrected same day   **DATE:** 2026-08-26   **STATUS:** closed
- **SIGNAL:** verifying the arch-budget.json teardown (above), `src/server/auth/authenticator.ts`
  (2779 lines) showed zero Biome diagnostics despite the rule being enabled at `"error"`, 300-line cap,
  no override. Detection lag: caught before merge, by verifying rather than trusting the plan — not
  caught by any gate.
- **ROOT CAUSE:** `authenticator.ts` has one template literal spanning lines 147–2771 (the entire
  cinematic `/login` page's HTML, ~94% of the file). Confirmed empirically — bisecting the file,
  then isolating `biome.json` down to a single rule in a scratch directory outside the repo — that
  Biome's line-counting for this rule does not count physical lines the same way inside a large
  template literal. This repo's dashboard views are written as exactly that pattern
  (`render-dashboard.ts`, `standings-view.ts`, `shell-style.ts`, `ticket-view.ts`,
  `feedback-view.ts`, `feedback-coach.ts` all confirmed affected), so a real, adopted, already-enabled
  tool had a blind spot for this codebase's single most common god-file shape.
- **PREVENTION:** gate — `scripts/arch-scan.mjs` keeps its own reliable `readFileSync(...).split("\n")`
  count as the actual enforcement (`arch-grandfather.json`, a flat exceptions list, not a numbered
  budget); Biome's rule stays on as a secondary IDE/CI signal for the files it does read correctly, but
  is never trusted as sole authority for a codebase whose dominant file pattern it can't see.
  Doctrine line: **when adopting a third-party tool to replace custom logic, verify it against the
  worst real case in the codebase before deleting the custom logic, not against the docs.**
- **SIDE QUESTS:** worth a minimal upstream report to biomejs/biome if this reproduces outside this
  repo — not filed here. _(src: Claude · while: verifying the arch-budget.json teardown)_

### The GitHub MCP tool silently strips `<details>` from a PR body, so the fridge rule shipped unfolded

- **SHA:** n/a   **DATE:** 2026-08-25   **STATUS:** closed
- **SIGNAL:** reading PR #561 back through `mcp__github__pull_request_read` after opening it — the
  `<summary>` line was there as bare `<strong>` text with the whole brief expanded beneath it, and the
  `<details>`/`<summary>` tags were simply *gone*. Detection lag ≈ 5 minutes, and only because the PR
  was re-read at all; nothing would have reported it otherwise. The control that made it certain:
  reading #560 (opened via `scripts/ship.sh`) back through the same tool shows `&lt;details&gt;`
  **escaped but present**, so the read path preserves the tags and the write path is what dropped them.
- **ROOT CAUSE:** `mcp__github__create_pull_request` / `update_pull_request` sanitize the body they
  send, removing `<details>` and `<summary>` while leaving `<strong>`, `<img>` and GFM tables intact.
  The PR is created successfully and the tool reports success, so there is no error to notice. The
  effect is precisely the defect `docs/PICTURES.md` exists to prevent: **everything lands above the
  fold**. It bit hardest here because #561's own subject was wall-of-text readability — the PR
  arguing for folds arrived without one.
- **PREVENTION:** doctrine + the existing gate, pointed at the right target. `scripts/ship.sh open`
  writes bodies over REST with a token and is unaffected; `ship.sh checkbody` already refuses a body
  with no fold — but it lints the **file**, not what GitHub stored, so it passes while the shipped
  body is broken. So: open and edit PR bodies through `ship.sh`/REST, never through the GitHub MCP
  write tools; and when a body must go through them, re-read the PR and count `<details>` before
  calling it done. Landed in `CLAUDE.md`'s ship loop (the line the next session actually reads) and
  in `docs/PICTURES.md` beside the screenshot mechanics.
- **SIDE QUESTS:** a `ship.sh verifybody <pr>` that fetches the stored body and re-runs `checkbody`
  against it would close the file-vs-stored gap mechanically (→ docs/IDEAS.md).

---

### The guest list was never on the volume, so every deploy locked the members out and left the owners in

- **SHA:** n/a   **DATE:** 2026-08-25   **STATUS:** closed
- **SIGNAL:** a screenshot from Eric — "[a member] is locked out **again**". The word *again* is the whole
  signal: this had been happening on every merge to `main` for three days (the store shipped in #506
  on 2026-08-22) and was read each time as a one-off invite that didn't take. Detection lag ≈ 3 days
  and an unknown number of re-invites, because the only person who could see the app was the one
  person the bug could not affect.
- **ROOT CAUSE:** `createAllowlistStore` resolves `env.SKYNET_ALLOWLIST_STORE ?? "data/allowlist.json"`
  — a **relative** default. `fly.toml` pinned three stores to the mounted volume
  (`SKYNET_PARTICIPANT_STORE`, `SKYNET_HISTORY_DIR`, `SKYNET_INSIGHTS_DIR`) and never pinned this one,
  so on Fly (`WORKDIR /app`) the guest list was written to `/app/data/allowlist.json` — inside the
  container image, not on `/data`. Every push to `main` redeploys, so the file died with the machine.
  It was silent in both directions: `add()` succeeded and reported "They can sign in now", and
  `entries()` treats an absent file as an empty list rather than an error. The asymmetry is what hid
  it — `resolveAuth` unions the store with `SKYNET_ALLOWED_EMAILS`, a Fly *secret* that persists, so
  owners sailed through a gate that had silently dropped every member. **The same class had already
  been caught once and not generalized:** the `SKYNET_HISTORY_DIR` comment in `fly.toml` explains this
  exact failure ("every deploy erases the very history…") for one store instead of for the rule. Four
  more stores were unpinned alongside the allowlist — bot controls, trade activity, the feedback log,
  and the **order audit trail**.
- **PREVENTION:** two gates, deliberately not one — Eric's own read on this ("the process to add
  users seems brittle... I expect safety rails") was that a single net wasn't enough, and he was
  right: a pre-merge gate can't see drift that never touches a diff. **Pre-merge:**
  `tests/arch/volume-persistence.spec.ts` scans `src/**` for the `env.SKYNET_X ?? "data/…"` idiom
  and fails CI unless every store it finds is pinned under `fly.toml`'s `[mounts] destination`,
  with an `EPHEMERAL` map as the on-the-record escape hatch. Asserted in both directions — the
  scan must find the known stores, so it can never pass by discovering nothing — and proven to
  fail by removing the allowlist line before it was trusted. **Boot-time:**
  `src/runtime/volume-guard.ts` re-checks the same list against the environment the process
  actually has, on every start, and warns loudly (`fly logs`) the moment a pinned store resolves
  off the volume — catching a hand-edited env block, an override set outside git, or a var simply
  unset after the fact, none of which the file-reading CI gate can see. The two lists are
  hand-kept in sync rather than sharing code (the boot check must not scan the filesystem on
  every start), so `tests/arch/volume-persistence.spec.ts` also asserts they match. All five
  missing paths are now pinned in `fly.toml`.
- **SIDE QUESTS:** an empty guest list is indistinguishable from an unreadable one at the boundary
  `entries()` guards — `existsSync` returns `[]` with no report while a parse failure logs loudly. A
  store that has *never* existed and one that *vanished* deserve different volume (→ docs/IDEAS.md).
  Separately: `SKYNET_AUDIT_DIR` and `SKYNET_HALT_FILE` are read on the autonomy path with no default
  and are set nowhere, so the decision audit and the kill-file are inert in production — a safety
  question, not a persistence one, and deliberately out of this diff's scope (→ docs/IDEAS.md).

### A filter compared `undefined` to a string, and the sweep could never close anything

- **SHA:** 0ec180c   **DATE:** 2026-08-22   **STATUS:** closed
- **SIGNAL:** none, for the entire life of the code. `· nothing to do` is also the correct output on
  nearly every push, so a net that could never fire and a net with nothing to catch printed the same
  sentence. It surfaced only because #475 sat visibly open after its PR merged and someone went
  looking for why.
- **ROOT CAUSE:** `gh issue list --json closedByPullRequestsReferences` returns each reference as
  exactly `{id, number, repository, url}` — **there is no `state` key**. The sweep filtered
  `refs.find((p) => p.state === "MERGED")`, evaluating `undefined === "MERGED"` on every reference
  `gh` has ever returned. `close-shipped` was dead by construction from the day it was written. The
  earlier `closedByPullRequests` incident the same day was the same class one step upstream: a wrong
  field **name** fails loudly on the first call, a wrong field **read** is silent forever.
- **PREVENTION:** gate + fix. `tests/arch/gh-json-fields.spec.ts` now forbids reading a `state` off a
  closing reference at all (comments stripped first, so the prose explaining the bug does not trip
  its own rule), and `resolveShipped` reads the merge state rather than filtering for it, re-checking
  an issue individually before calling the queue empty and warning out loud when the two disagree.
  Both shipped in #495, whose diagnosis ran against real `gh` output on a runner before any code
  changed — the capsule for #494 asked for exactly that, and it is why the cause is known rather than
  inferred.
- **SIDE QUESTS:** the `Test (Rstest)` step in `pipeline.yml` passes no `GH_TOKEN`, so
  `incident-scan` degrades to a clean no-op and the incident gate never actually fires in CI — a gate
  that only bites locally (→ docs/IDEAS.md).

### A bot-armed auto-merge emits no push, and one rule blinded the deploy, the receipt and the audit

- **SHA:** 4f234c0   **DATE:** 2026-08-22   **STATUS:** closed
- **SIGNAL:** none — and that is the entry. The feedback lane worked perfectly end to end: it
  claimed #475, built it, opened PR #492, CI passed, auto-merge landed it. Every surface said
  success. It was found only because a check-in went looking for the PR and noticed the release tag
  `v1.190.0` still pointed at the *previous* commit. Nothing anywhere reported a problem, and
  nothing would have: the member's fix would have sat undeployed until the next unrelated merge.
- **ROOT CAUSE:** native auto-merge performs the merge as the identity that **armed** it, and the
  lane armed it with `GITHUB_TOKEN`. A push attributed to `GITHUB_TOKEN` starts no further workflow
  runs (GitHub's infinite-loop guard), so the `push` → `main` event was never emitted. This repo
  hangs three separate mechanisms on that one event, and all three went down together: the deploy
  job (`pipeline.yml`), the shipped-feedback receipt scan, and the stall audit — the very eye whose
  job is noticing that dispatched work stopped moving. `CLAUDE.md` already warned that "a
  `GITHUB_TOKEN` merge wouldn't trigger the push→main deploy" and prescribed **native auto-merge**
  as the cure; that was half right. The axis is not REST-vs-native, it is *whose token arms the
  merge* — and the lane falls back to `GITHUB_TOKEN` whenever `vars.APP_CLIENT_ID` and
  `secrets.HANDOFF_PR_TOKEN` are both unset, which is today.
- **PREVENTION:** script + doctrine. `scripts/deploy-lag.mjs` answers "is `main` actually deployed?"
  by comparing head against the latest release and attributing each stranded commit to its merger,
  naming `silent-merge` only when *every* one was merged by a push-less identity (a human-merged
  straggler means the deploy job ran and failed, a different fault with a different fix); specced in
  `tests/scripts/deploy-lag.spec.ts`. It is deliberately **not** wired into the postmaster's sweep:
  that sweep runs on `push` → `main`, and the condition is "no push happened", so the only run that
  could report it is the one that already cured it. The doctrine half corrects the half-right line in
  `CLAUDE.md`'s ship loop. The root fix is a credential, not code — an identity that is not
  `GITHUB_TOKEN` — and that is Eric's step, filed as such.
- **CONFIRMED LATER THE SAME EVENING, and it widens the blast radius twice over.** Two more things
  turn on the arming identity, neither of them guessed in advance:
  **(1) GitHub's own `Closes #` auto-close.** #492, merged by `github-actions[bot]`, left #475 open;
  #495, merged by auto-merge armed as `ejclark`, closed #494 at the merge second, attributed to
  `ejclark`. So the sweep is the backstop, not the primary mechanism — the primary one works fine
  once a real identity merges.
  **(2) CI itself.** The bot's PR (#495) came back `action_required` — its `verify` run would not
  start without approval. Approving it over the API returns `403 Resource not accessible by
  integration`; a **re-run** under a real identity clears it, which is also (retroactively) what the
  unexplained `run_attempt: 2, triggering_actor: ejclark` on #492 was.
  One missing credential therefore costs four things, not one: no deploy, no auto-close, no receipt
  sweep, and CI that will not start unattended.
- **SIDE QUESTS:** the deploy job's comment claims "merged commits are already verified (branch
  protection required `verify`)" — worth confirming that protection is actually armed, since nothing
  in this incident would have noticed if it were not (→ docs/IDEAS.md).

### A branch ref was pointed at a tag object, and the feedback lane could not claim anything

- **SHA:** c1af6d2   **DATE:** 2026-08-22   **STATUS:** closed
- **SIGNAL:** four retriggers of issue #475, each answered "not building — lost the race to a
  concurrent claim" while `claim/feedback-475` was verified **404 before and after**. A race against
  a ref that does not exist is impossible, so the message was known-false long before the cause was
  known. ~7h from the change landing to the cause being named, all of it while the lane looked busy
  rather than broken.
- **ROOT CAUSE:** the same-day timestamped-lease change made the lease point at an annotated tag
  object — the right idea, since a tag's `tagger.date` is the one git primitive that carries its own
  timestamp, and the previous scheme aged a lease off the head COMMIT (born stale on a quiet repo).
  But it kept creating the ref under `refs/heads/`, and a branch ref must point at a commit. GitHub
  answers that with `Reference update failed (HTTP 422)`, which is neither "already exists" nor
  anything a reader would connect to object types. Two diagnosis layers had to be fixed first — a
  bare `catch {}`, then a matcher testing the 422 STATUS rather than its message — before the API
  said what it actually objected to.
- **PREVENTION:** gate. `tests/arch/lease-namespace.spec.ts` reads the ref the claim writes and
  fails if a lease is created under `refs/heads/` while it points at a stamped tag, offline and
  tokenless. The lease now lives at `refs/tags/claim/<slug>`, keeping the timestamp; leases written
  under `heads/` before the move are still read, aged and released, so nothing loses its lock.
- **SIDE QUESTS:** none new — the "no release-on-failure path" quest already banked today is the
  reason six stale `claim/feedback-*` refs are still sitting in the repo.

### One wrong `gh --json` field name took every push run of the postmaster down

- **SHA:** 1eb7c3c   **DATE:** 2026-08-22   **STATUS:** closed
- **SHA:** 0e98233 — the triggering failure itself, ~7 minutes before this fix landed; the incident
  burn-down (#781) found it separately and confirms it against the field name below.
- **SIGNAL:** noticed while retriggering issue #475 — a red `Postmaster` push run sitting beside the
  merge that had just landed. No alert; the CI Medic's own run for it was cancelled by the next
  push before it could file. Minutes, and only because someone was already reading the run list.
- **ROOT CAUSE:** the shipped-feedback join and the stall audit both asked
  `gh issue list --json …,closedByPullRequests`. That field does not exist on `gh issue list`; the
  real name is `closedByPullRequestsReferences`. `gh` exits 1 and prints its allow-list, so
  `gatherDeps` — correctly fail-closed — threw, and the ENTIRE route job died: feedback claim,
  event research and stall audit with it. The call is only exercised on a runner with a token, so
  no local check and no spec touched it; `npm test` was green on the branch that shipped it.
- **PREVENTION:** gate. `tests/arch/gh-json-fields.spec.ts` reads every `--json` field list out of
  `scripts/moneypenny/index.mjs` and checks it against the allow-list `gh` itself printed in the failure,
  offline and with no token. Verified in both directions: it passes on the corrected source and
  names `closedByPullRequests` when handed the broken form.
- **SIDE QUESTS:** the medic could not report this one — its run was cancelled by the next push,
  so a failure that repairs itself into silence is still possible (→ docs/IDEAS.md).

### A narrowing written to stop one false positive licensed the class it never meant to cover

- **SHA:** 07cc032   **DATE:** 2026-08-22   **STATUS:** closed
- **SIGNAL:** Eric, reading a status line: *"so you're financing the bill now?"* Nothing mechanical
  caught it. The clause shipped through a green suite, six fitness gates, and a full PR body review;
  the envelope gate passed it because the file it would have protected was not on the list.
- **ROOT CAUSE:** `.github/prompts/feedback-build.md` narrowed "spend" to *"provisioning a credential
  or raising a cap — nothing else"*. That was written for #449, where the lane refused to build a
  member's model-tier request and escalated it as a "token-spend decision" — a real false positive.
  The wording over-generalized from *don't escalate a model-tier mention* to *recurring consumption
  isn't spend*, and `src/server/feedback-coach.ts` was absent from `envelope.json`. A member could
  therefore file "have the coach ask more questions", and an autonomous session would raise
  `MAX_USER_ROUNDS`, pass every gate, auto-merge, and multiply a metered per-token bill with no
  human in the loop. Claude then walked through the same hole by hand, raising rounds 3→6 and
  reporting it as not-Eric's-call. The premise was wrong twice over: the coach bills the metered
  Anthropic API, not the flat-rate Claude Code subscription the build session uses — a distinction
  the coach's own docstring already recorded.
- **PREVENTION:** gate + seam + doctrine. (1) The cost dials moved to
  `src/server/feedback-coach-limits.ts`, which IS in `envelope.json` — while the coach's system
  prompt stays open, because improving the curator is the lever Eric named. Freezing the whole file
  would have blocked the work he asked for; the seam separates what costs money from what improves
  quality. (2) `tests/server/feedback-coach-limits.spec.ts` asserts the metered lane never names a
  premium model — the failure mode a behavioral test cannot see, because it changes only the bill.
  (3) The prompt clause now states both sides: which model runs a task on a provisioned lane is
  open; anything changing consumption per use or run frequency is Eric's, however small the diff.
- **SIDE QUESTS:** the inverse error, found by applying the same rule — the postmaster's model tier
  was economizing on a FLAT-RATE lane, sending short asks to Haiku where thrift buys nothing and
  costs build quality. Retired in the same change; `moneypenny-repair.yml` likewise.
### The same zero-job outage, on the medic itself, one commit after its gate shipped

- **SHA:** e40638b   **DATE:** 2026-08-22   **STATUS:** closed
- **SHA:** a419ad2 — the same rejected file, hit a second time by the digest merge (#479) that
  landed in the window before the fix. One incident, two run shas; the ledger names both so the
  incident scan can close them together.
- **SIGNAL:** the merge of #477 produced a healthy `Postmaster` run **and** a red run named
  `.github/workflows/moneypenny-repair.yml` — GitHub's tell for a file it cannot parse, spotted in the same
  post-merge check that confirmed the postmaster had recovered. ~1 minute, only because someone was
  already looking at that list.
- **ROOT CAUSE:** a pre-merge amendment removed the medic's `workflows:` filter, on the sound
  reasoning that the filter matches a run's workflow NAME and an unparseable file has no name (its
  run is titled by path) — so the medic was blind to the exact failure it was built for. Removing
  the list got the file rejected. SchemaStore marks `workflows` optional; GitHub's validator
  evidently does not agree, and a zero-job run exposes no readable error through the API, so the
  precise objection is unconfirmed — the amendment also folded the job's `if:` across lines.
  **The deeper cause is not the YAML: it is that a workflow file cannot be tested before merge**, so
  a plausible improvement to one went in on reasoning alone.
- **PREVENTION:** gate + doctrine. (1) `workflow-lint` gained a fourth rule — a `workflow_run`
  trigger must name its workflows — labelled in the source as a house rule from this incident, not
  a schema requirement. (2) The filter is restored with the workflow PATHS listed alongside the
  names, which covers the unparseable case without removing the list. (3) Doctrine, now in the
  file's own header: on a workflow file, revert to the last shape that provably parsed and keep the
  delta minimal, rather than guessing between two candidate causes.
- **SIDE QUESTS:** none new — this is the third face of the 2026-08-22 workflow-fragility theme
  already banked above.

### A duplicated job key made moneypenny-events.yml unparseable, and the run reported zero jobs

- **SHA:** 4235123   **DATE:** 2026-08-22   **STATUS:** closed
- **SIGNAL:** a re-label of issue #475 produced no Postmaster run at all. Working backwards from
  that silence found two red runs on `main` whose *name* was `.github/workflows/moneypenny-events.yml`
  rather than `Postmaster` — GitHub's tell for a file it could not parse. ~7 minutes, and only
  because someone was already looking; no notification fires for a workflow that never starts.
- **ROOT CAUSE:** a scripted edit computed its deletion range as `s[:start] + s[end:]` where `end`
  matched an EARLIER occurrence of the anchor string (the event-research lane has the same
  `- if: steps.gate.outputs.armed == 'true'` step shape). With `end < start` the slice does not
  delete a region, it **duplicates** one — leaving `build-feedback:` defined twice. The local check
  was `yaml.safe_load`, which silently keeps the last duplicate key, so the file parsed clean
  locally and was rejected by GitHub. A rejected workflow does not fail one job; it produces a run
  with zero jobs, so the whole postmaster — feedback lane, event research, stall audit — was dead
  while `main` showed one anonymous red run.
- **PREVENTION:** gate. `scripts/workflow-lint.mjs` + `tests/arch/workflows.spec.ts` check the three
  states that file was actually in: duplicate mapping keys, a `steps.<id>.outputs` reference whose
  step no longer exists, and a `needs:` naming an undefined job. Verified against the broken file
  itself before landing. Second prevention: the CI Medic now treats a failed run with **zero**
  failing jobs as the workflow-rejected shape and files it (`parseFailure()`), instead of finding
  no failing job and filing nothing — the exact hole this incident would have fallen through.
- **SIDE QUESTS:** an anchor-based scripted edit should assert `end > start`; the deeper habit is to
  diff against the last-good file before pushing a workflow (→ docs/IDEAS.md).

### A feedback build died in bash before Claude was ever invoked, and nothing was watching

- **SHA:** 2d5921f   **DATE:** 2026-08-22   **STATUS:** closed
- **SHA:** 7e00543 — an earlier hit of the identical `set -euo pipefail` short-circuit, 2026-08-20
  05:29, found retroactively by the incident burn-down (#781); same step, same trap, pre-dates this
  entry's own occurrence by two days.
- **SHA:** 378be45 — a second hit an hour later the same morning (06:26), same trap; also found by
  #781, also closed by the fix below.
- **SIGNAL:** Eric, reading the Actions tab by hand — "a feedback submission job failed … blocking
  automatic pr generation." Zero automated signal: run 32545818804 failed at 02:17, the issue kept
  its `feedback` label and its claim lease, and the only eye on red runs (`incident-scan`) reports
  at the *next* test run and asks for a lesson, never a repair. Detection was a human, hours later.
- **ROOT CAUSE:** the model-tier heuristic in `moneypenny-events.yml` built its reason string as
  `"…$(printf '%s' "$BODY" | grep -q '```' && echo ", includes a code block")"`. Under
  `set -euo pipefail` a command substitution whose `&&` short-circuits exits 1, and an assignment
  taking that status aborts the step. So every feedback issue **over 600 chars with no code fence**
  killed its own build — the branch was unreachable in testing because the only bodies exercised
  were short ones or fenced ones. Introduced by 4f60f18; first live body to hit it was #475 (1,410
  chars, no fence). Worse than a loud failure: the claim lease was already taken, so the issue read
  as claimed-and-building while nothing built it.
- **PREVENTION:** gate + script + doctrine. (1) The decision moved out of the workflow into
  `modelTier()` in `scripts/moneypenny/index.mjs` — pure, and specced across all three branches including
  the exact 1,410-char body (`tests/scripts/model-tier.spec.ts`). (2) The claim step is now one
  specced call (`--claim-feedback`), deleting the last inline `node -e` + `jq` bash in that lane.
  (3) The **CI Medic** lane (`.github/workflows/moneypenny-repair.yml`, `scripts/moneypenny/repair.mjs`) turns a red
  run on `main` into a capsule issue plus a dispatched repair session, so the *next* silent failure
  is noticed by the system rather than by Eric.
- **SIDE QUESTS:** the claim lease has no release-on-failure path — a job that dies after claiming
  leaves the lease to expire on its 2h TTL (→ docs/IDEAS.md).

### Plans kept landing as committed files after Eric had moved them to GitHub issues
- **SHA:** n/a   **DATE:** 2026-08-21   **STATUS:** closed
- **SIGNAL:** Eric, on "draft the plans": "plans belong in github issues, not in source code. This is
  an error you persistently make." A repeat: #433 had already migrated the committed plans and
  #461/#462 the handoffs, yet the next session reached for `docs/plans/` again.
- **ROOT CAUSE:** the alignment substrate taught the old flow. `CLAUDE.md` → _Plans_ pointed at
  `docs/plans/` and `docs/plans/README.md` described a file lifecycle, so every session loaded the
  stale doctrine; the correction lived only in chat and in Eric's memory — never in the one doc that
  steers the next decision. Doc rot in the file read every session.
- **PREVENTION:** doctrine. `CLAUDE.md` → _Plans_ now says issues-only, names the house format
  (#429, #466) and forbids new files under `docs/plans/`; the README carries a superseded banner;
  persistent memory banks the correction. Ledger-only would not do — the doctrine line is what the
  next session actually reads.
- **SIDE QUESTS:** none

### The AI-first feedback front door shipped dead — its inline script ran before the form existed
- **SHA:** f7d91d7   **DATE:** 2026-08-21   **STATUS:** closed
- **SIGNAL:** Eric, within hours of the deploy: "the feedback form looks to be broken.. clicking on
  ai does nothing." Reproduced locally with Playwright: no console error, no network call, the click
  handler simply never attached. No mechanical net fired — the script's spec checked every DOM id
  existed on both sides, but never WHEN the script ran; the spec and the bug were blind to each
  other by construction (same shape as the 2026-08-16 wrapper miss).
- **ROOT CAUSE:** #449 made the coach the front door: intro box above the form, real form
  `display:none` until the coach yields a draft — but the inline `<script>` stayed attached to the
  intro markup, ABOVE the form. Inline scripts execute at parse time, `#fdbk-form` didn't exist
  yet, and the script's own `if (!box || !form) return;` null-guard exited silently. Dead "Let's
  shape it", dead "Skip →", hidden form: the entire member feedback funnel down, invisibly — every
  click path was designed to fail loudly except the wiring itself.
- **PREVENTION:** by-construction fix + gate. The script now attaches on `DOMContentLoaded`
  (markup order can never break it again) AND renders below the form; the spec pinned both nets
  (readiness guard present; script rendered after every id it queries) in
  tests/server/feedback-coach-script.spec.ts. Both the classic inline script and its spec were
  deleted whole in #738 phase 9f-2 — the shell's React feedback UI has no inline-script-ordering
  hazard to guard, so the failure class this pinned can no longer occur.
- **SIDE QUESTS:** a real-browser CI smoke of the critical funnels (/feedback click-through) —
  parked in docs/IDEAS.md.

### `/security-review` reported clean over an EMPTY diff, on an envelope-protected file
- **SHA:** n/a   **DATE:** 2026-08-26   **STATUS:** closed
- **SIGNAL:** the session building #579 ran `/security-review` on `src/alpaca/alpaca-options-client.ts`
  — the brokerage client that can place option orders, and one of the narrowest files in
  `envelope.json`. The skill first failed to load (`origin/HEAD` is unset in a fresh worktree); after
  `git remote set-head`, it loaded and harvested **nothing**, because its command targets
  `origin/HEAD...` and the changes were still uncommitted. It was on course to return a clean verdict
  over a zero-line diff. Caught only because that session noticed the harvest was empty and reviewed
  the real diff by hand instead — no net would have caught it.
- **ROOT CAUSE:** two stacked, and the second is the dangerous one. (1) A git worktree does not
  inherit `origin/HEAD`, so the skill cannot resolve its base. (2) The harvest is `origin/HEAD...`,
  which by definition excludes uncommitted work — and **CLAUDE.md's own ship-loop instruction said to
  run it "before opening the PR"**, i.e. exactly when the changes are uncommitted. The documented
  workflow led directly into the silent case. A review that examines nothing and says "clean" is
  worse than one that errors, because it reads as assurance precisely where assurance is load-bearing.
- **PREVENTION:** the ship-loop bullet now says **commit first**, and in a worktree run
  `git remote set-head origin -a` first, with the reason attached so the instruction cannot decay back
  into the trap. The skill itself is a Claude Code built-in and cannot be fixed from this repo.
- **THE PATTERN, third sighting tonight:** a check that validates the wrong artefact reports success
  forever. `ship.sh checkbody` lints the local file while the transport rewrites the payload (the
  stripped `<details>` folds, 2026-08-25, and the defanged image embeds recorded directly below).
  Now a review skill grading an empty harvest. **When a gate passes, confirm it examined the thing you
  meant** — an empty input is not a pass.
- **SIDE QUESTS:** a `ship.sh` preflight that refuses to open a PR when a review skill's harvest came
  back empty would close all three; banked rather than built, since it wants its own specs.

### A fridge-rule picture did not render — and the cause is still open, so verify the STORED body
- **SHA:** n/a   **DATE:** 2026-08-26   **STATUS:** closed
- **SIGNAL:** a build session shipping #575 wrote a fridge-rule screenshot into its PR body the
  documented way — a committed `docs/shots/` PNG, SHA-pinned, `checkbody` green. Reading back what
  GitHub had actually **stored** showed the markdown defanged: the leading `!` stripped and the URL
  wrapped in backticks, so the image rendered as a literal code span, not a picture. Detection lag:
  minutes, and only because that session re-read the stored body instead of trusting `checkbody`.
- **ROOT CAUSE:** **not established** — corrected 2026-08-26, same night. The first version of this
  entry blamed "the outbound path for this session type." Three later sessions produced evidence
  against that, and the claim should not have been written as settled:
  - PR #605 carries an intact `![...]` embed in its stored body, so embeds plainly CAN survive.
  - `ship.sh open`'s SHA-pinning rewrites only the URL path segment (`scripts/ship.sh`, the
    `re.sub` over `raw.githubusercontent.com/…/docs/shots/`); it cannot strip a `!` or add backticks.
  - Three Wave-4 sessions independently found the GitHub MCP **read** tool strips
    `<details>`/`<summary>` *on display* while the stored body is intact — so a session that reads
    its own PR back through that tool can mistake sanitised output for a broken publish.
  Whether #575's embed was genuinely mangled on the way out, or merely looked mangled on read-back,
  is unresolved. What IS solid is the blind spot: `ship.sh checkbody` lints the local FILE, never
  what the API stored — the same gap that let MCP-stripped folds pass (2026-08-25). A gate that
  checks the input while something downstream may rewrite it reports success forever.
- **PREVENTION:** **verify the stored body over REST after opening** — not via the MCP read tool,
  which sanitises, and not from `checkbody`, which never saw it. Do NOT stop committing screenshots
  on the strength of this entry: the fridge rule stands, `docs/shots/` is still where they go, and a
  mermaid diagram remains a fine picture when a diagram is the honest one. If a REST read-back shows
  an embed actually mangled, THEN fall back to pointing at the committed PNG in Files changed. The
  durable fix is for `checkbody` to verify the STORED body, which closes this and the `<details>`
  case together.
- **SIDE QUESTS:** teach `ship.sh` a `--verify-stored <pr>` pass that re-reads the opened PR and
  fails on a defanged embed or a missing fold — one check closing two recorded incidents.

### The fridge rule's own instruction embedded link rot — #446's screenshots died a day after merge
- **SHA:** 29a0113   **DATE:** 2026-08-20   **STATUS:** closed
- **SIGNAL:** the hat-team communication research (white-hat rendering probe) found PR #446's
  fridge-rule screenshots — the flagship "pictures first" PR — returning 404 one day after merge,
  while a SHA-pinned URL to the identical file returned 200. Detection lag: ~1 day, and only
  because a research pass happened to check; no net watched for dead images in merged bodies.
- **ROOT CAUSE:** the PR template instructed embedding screenshots "via the branch's
  raw.githubusercontent URL." Squash-merge deletes the branch, so every image URL written per the
  instruction dies the moment the PR succeeds — the rule shipped its own rot into the permanent
  record (`main`'s squash bodies are the durable context cache).
- **PREVENTION:** gate + script + doctrine. `scripts/ship.sh open` now SHA-pins every
  `docs/shots/` raw URL to HEAD at open time, and `ship.sh checkbody` refuses any unpinned
  `raw.githubusercontent.com` URL (both proven in `tests/arch/ship.spec.ts`); the mechanics are
  doctrine in `docs/PICTURES.md`. The three dead links already baked into #446's immutable squash
  body stay dead — the files themselves live on `main`, noted here for the record.
- **SIDE QUESTS:** the landing meter (per-PR picture/waiver/reaction telemetry riding the digest
  tick) → filed as issue #456 via the new fan-out route.

### A wrapper shipped a PR claiming a contract "validated clean" when it hadn't
- **SHA:** n/a   **DATE:** 2026-08-16   **STATUS:** closed
- **SIGNAL:** CI red on Eric's first real `handoff:ship` run (#354) — 122 lint errors — and the
  handoff gate failing the bundle's contract. But the PR body that same script had written said
  *"Contract validated clean by `handoff-scan --validate` before this PR opened."* Detection lag:
  minutes, and only because CI ran; the false claim itself was never going to be caught mechanically.
- **ROOT CAUSE:** two independent misses. (1) `handoff-import.mjs` exited `0` unconditionally after
  pushing while its `--no-push` path correctly exited `clean ? 0 : 1` — so its documented contract
  ("exit 1 means authoring work remains", docs/HANDOFFS.md) was true on one path and false on the
  other. `handoff-ship.mjs` read that exit code as the chain's stop condition, so a dirty contract
  read as success: PR opened, body asserting a validation that never passed. With `--ready` it would
  have flipped a *skeleton* contract to `ready` and licensed an unattended build from it. (2) The
  wrapper's own failure-mode tests exercised the dirty-contract case **only** under `--no-push` —
  the single mode where the exit code was already right. The test and the bug were blind to each
  other by construction.
- **PREVENTION:** gate + spec. The importer exited `clean ? 0 : 1` on both paths (fix at the
  source, so every caller inherits it), and an arch spec asserted every terminal exit after the
  contract scan carried the verdict. *(2026-08-21: importer, spec, and the handoff system they
  guarded were all retired together — handoffs live as GitHub issues now, docs/HANDOFFS.md. The
  transferable lesson stands: a wrapper's exit code IS its contract, and specs must exercise the
  path that ships, not only the dry-run path.)*
- **SIDE QUESTS:** the deeper prompt — "must a bundle merge into the codebase at all?" — became the
  issue-as-mailbox intake (Eric's question, same session); the repo being public is what makes
  attachment retrieval viable at all.

### Three consecutive PRs shipped with a literal `{}` description
- **SHA:** 6e587aa   **DATE:** 2026-08-15   **STATUS:** closed
- **SIGNAL:** Eric read a PR page and saw `{}` where the document should be — a human net, after
  three PRs (#346–#348) over ~2 hours. Nothing mechanical would ever have flagged it: the PRs
  merged green, and the doctrine ("PRs are documents", CLAUDE.md ship loop) lived only in prose.
- **ROOT CAUSE:** `scripts/ship.sh cmd_open` silently defaulted the body to the literal string
  `"{}"` when `--body-file` was omitted, and sessions omitted it on "small" PRs — a silent
  default plus an unenforced doctrine. The context cache lost three entries.
- **PREVENTION:** gate + eval. ship.sh now refuses to open without a non-empty `--body-file`
  (the silent default is deleted), and `tests/arch/ship.spec.ts` proves the refusal in CI so the
  prevention itself cannot regress (Eric's call: "an eval can likely catch that type of
  regression"). The PR template now encodes the three-audience layering (human top → hybrid
  details → optional machine-context fold) and the empty bodies were backfilled.
- **SIDE QUESTS:** none

### Every PR that started as a draft merged without CI ever running
- **SHA:** 5dcd38b   **DATE:** 2026-08-14   **STATUS:** closed
- **SIGNAL:** none from the system — the gate reported no failure because it never ran. Caught only
  because a session watching its own PR read the check runs directly and found `verify: skipped` on a
  PR that had been marked ready for review. Detection lag: unbounded. Nothing in the repo could have
  raised this on its own, and the dashboard of green checkmarks looked exactly the same either way —
  which is what makes a silent gate worse than a red one.
- **ROOT CAUSE:** `pipeline.yml` filtered `verify` on `draft == false` but never added
  `ready_for_review` to the `pull_request` trigger's `types:`. GitHub's default types are
  `opened`/`synchronize`/`reopened` only, so the sequence was: draft PR opens → run fires → `verify`
  skips (correctly, it's a draft) → PR promoted to ready → **no run fires at all** → the stale
  `skipped` check remains the latest word on that SHA → branch protection counts a skipped check as
  a pass → merge allowed. Each half was individually reasonable; the hole existed only in their
  composition, which is why reading either one in isolation looks fine. Blast radius was not an edge
  case: Claude opens every PR as a draft by default, so this was the normal path for Claude-authored
  work, and #322 merged through it having run zero tests in CI.
- **PREVENTION:** gate — `types: [ opened, synchronize, reopened, ready_for_review ]` in
  `.github/workflows/pipeline.yml`, so promoting a draft fires a real run and `verify` moves to
  *pending* (which branch protection blocks on) instead of staying *skipped* (which it doesn't). The
  rationing intent is preserved exactly: drafts still don't burn runner minutes. The comment block
  above the trigger carries the *why*, co-located, so a future edit can't quietly drop it again.
- **SIDE QUESTS:** worth confirming `verify` is actually listed as a required check in branch
  protection — this fix guarantees the run happens, but only branch protection makes it *block*. That
  setting is Eric's (repo settings, not expressible in-repo). Broader thread → docs/IDEAS.md: a
  "skipped ≠ passed" audit over the other gates, since any check that can skip itself inherits this
  same shape.

---

### A regenerated Alpaca key landed in the wrong GitHub secret slot, and there was no way to fix it right
- **SHA:** 9e748be   **DATE:** 2026-08-11   **STATUS:** closed
- **SIGNAL:** Eric noticed a self-service bot ("JARVIS") showing "Account unreachable," and separately
  suspected he'd pasted its just-regenerated key into Sauron's `BOT_SAURON_ALPACA_KEY` GitHub secret by
  hand while trying to fix it. No mechanism caught either half — an invalid key fails loudly, but a key
  merely pointed at the WRONG account authenticates fine and would have looked completely healthy.
  Detection lag: unknown — the wrong-account half was self-reported, not detected, because nothing in
  the system could have detected it.
- **ROOT CAUSE:** two compounding gaps. (1) No mechanism anywhere compared *which real Alpaca account*
  two credential pairs resolved to — only whether each pair was individually valid. Two participants
  silently sharing one account (positions merging, P/L unattributable, each sizing orders against cash
  the other spends) was invisible by construction. (2) There was no sanctioned way to update a stored
  credential after regenerating it — `addParticipant` refuses a duplicate id outright — so a regenerated
  key had nowhere honest to go, which is very plausibly *why* it got pasted into an unrelated secret slot
  instead.
- **PREVENTION:** gate + script. `account-collisions.ts`/`account-guard.ts` capture each participant's
  real Alpaca `account.id` and refuse to trade (autonomous path) or silently display (dashboard boot,
  loud `console.error`) any pair that resolves to the same one — the confirmed-collision case, never
  triggered on merely-missing information. `participant-service.ts` gained `rotateCredentials` + a
  `/rotate` route: the sanctioned path for "I regenerated my key," verified against Alpaca before
  anything stored changes, so the next regeneration has somewhere honest to go.
- **SIDE QUESTS:** one, self-caught during `/security-review` on the fix itself (SHA d2e0bdd) — the
  first cut of `/rotate` checked only that the target id existed, not that the caller had any right to
  touch it. Ids are fully public (persona names, displayName-derived human slugs on every profile URL),
  so any authed member could have redirected ANOTHER named participant's account to credentials of their
  own choosing. Fixed in the same PR before it shipped: the caller's OAuth-resolved identity (the same
  `resolveCurrentId` "isSelf" nav already uses) must match the target for a human account. Left
  deliberately unenforced for bot targets (no session identity to check) and password-mode (matches that
  mode's existing all-trusted model everywhere else) — both are recorded as known, bounded residual gaps
  rather than silently declared closed.

### The deploy doom loop — a gate that counted main failures ran inside the job it counted
- **SHA:** 615a269   **DATE:** 2026-08-11   **STATUS:** closed
- **SIGNAL:** Eric noticed "the publish/release event is failing." Three consecutive pushes to `main`
  had failed while every PR branch passed green — the asymmetry nobody was watching, because
  auto-merge reports the PR check, not the post-merge deploy. Detection lag: ~3 merges.
- **ROOT CAUSE:** two mechanisms compounding. (1) `npm ci` in the deploy job ran `prepare: husky`,
  installing git hooks **in CI**; semantic-release then pushed, the **pre-push hook fired**, and it
  re-ran the entire suite — exactly what that job's own comment swears never happens ("this path
  never re-runs the suite — it only ships"). (2) The suite includes the unlearned-incident gate,
  which counts *failed `main` runs*. So the gate ran inside the job whose failure it counts: one
  failure became an unlearned incident, which failed the next deploy, which became another incident.
  Self-amplifying — 28 and climbing. It only bit on `main` because the pre-push hook inherits the
  step's `GITHUB_TOKEN`; on PRs the same scan 401s and no-ops, which is why PR CI stayed green and
  hid it.
- **PREVENTION:** script — `prepare` is now `test -n "$CI" || husky`, so CI never installs hooks and
  the deploy path cannot re-run the suite. This is a **recurrence**: `docs/COACHES.md` already records
  "npm's `prepare` has more callers than developers (the Dockerfile's `npm ci`)" from a previous
  outage of the same shape. The lesson had been written and was still not enough, because it lived as
  doctrine rather than as a gate — that is the real finding, and the reason this one is mechanized.
- **SIDE QUESTS:** two, → docs/IDEAS.md — (a) a gate whose own failure mode is self-amplifying should
  be structurally forbidden from gating the path it measures; (b) nothing alerts on a red `main` after
  a green PR auto-merges, which is precisely the blind spot that let this run three deep.

### The false abstraction — consolidating `clamp` dropped a NaN guard
- **SHA:** n/a   **DATE:** 2026-07-27   **STATUS:** closed
- **SIGNAL:** a spec (`expect(svg).not.toContain("NaN")`) went red immediately after the dedupe —
  seconds, the cheapest possible detection.
- **ROOT CAUSE:** two functions named `clamp` looked identical but weren't: `project.ts`'s version
  carried `Number.isFinite(v) ? … : lo`. The duplication gate measures *name collision*, not
  *behavioral identity*, so "same symbol in N files" was a false positive for consolidation.
- **PREVENTION:** doctrine — the `/dedupe` drill must diff behavior, not just signatures, before
  consolidating; the divergent one stays separate under a distinct name (`clampFinite`, with a
  comment saying why). Recorded in `docs/COACHES.md` → smell catalog (near-duplication is judgment).
- **SIDE QUESTS:** none — the gate behaved correctly; the drill needed the check.

### Branch protection silently killed every deploy for four merges
- **SHA:** 882f3c2   **DATE:** 2026-07-29   **STATUS:** closed
- **SIGNAL:** none for four merges — the `deploy` job failed *after* `semantic-release` and before
  `flyctl deploy`, and nothing watches a red `main`. Detected only when Eric said "semantic release
  failed." **Detection lag: 4 merges / ~2 days.** This is the failure this Coach exists to shorten.
- **ROOT CAUSE:** `@semantic-release/git` pushes the version bump directly at `main`. Making `verify`
  a required status check made that push illegal (`GH006`), so the release step threw and the job
  exited before the deploy step ever ran.
- **PREVENTION:** gate + doctrine. Plugin removed from `.releaserc.json` (the git tag is the version
  of record); `scripts/incident-scan.mjs` now flags any failed run on `main` that has no entry in
  this ledger, so a red `main` can never again go unnoticed for days.
- **SIDE QUESTS:** → the enumeration doctrine below; a prod smoke probe beyond the CI smoke test
  (docs/COACHES.md special teams → release verification).

### `prepare` ran before `COPY . .`, so the scene bundle was never built
- **SHA:** 24a5c0d   **DATE:** 2026-07-29   **STATUS:** closed
- **SIGNAL:** caught *before* merge by reading the Dockerfile rather than waiting for the run —
  then confirmed by the predicted failure of run 88. Detection lag: minutes, because the actor list
  was enumerated deliberately after the previous lesson.
- **ROOT CAUSE:** npm's `prepare` lifecycle runs during `npm ci`, which the Dockerfile executes in a
  layer *before* `COPY . .` — so `src/three/**` did not exist yet. Fixed with an explicit
  `RUN npm run build:scene` after the copy.
- **PREVENTION:** doctrine — **when you change a shared system, enumerate every actor that crosses
  it.** Branch protection has more consumers than PRs (semantic-release); `prepare` has more callers
  than developers (the Dockerfile, CI, `npm ci` anywhere). Landed in `docs/COACHES.md`.
- **SIDE QUESTS:** none.

### Diagnosing a render artefact from the diff instead of from the pixel
- **SHA:** n/a   **DATE:** 2026-08-01   **STATUS:** closed
- **SIGNAL:** three separate mis-attributions inside one work session, each costing a pass:
  (1) rays out of the Eye's pupil blamed on the chatoyancy lobe and damped four times — they were
  fbm's high octaves, since `fbm(angle * 3.2)` carries content past 100 cycles around a circle;
  (2) a wash across one side of the flame read as a shape problem for two passes — it was the gaze
  beam starting at the eyeball's centre and passing through it; (3) streaks attributed to volumetric
  scattering that was wired but never invoked, so it could not have produced them.
- **ROOT CAUSE:** reasoning from *what I had just changed* rather than proving which code path
  produces the pixel. The most recent edit is the most available explanation, and in a shader where
  a dozen terms sum into one colour it is usually the wrong one. Compounding it: shader terms are
  additive, so a wrong suspect can be damped repeatedly and the artefact only *seems* to respond.
- **PREVENTION:** doctrine — **isolate before you attribute.** Zero the suspected term and re-render;
  if the artefact survives, the suspect is innocent and every further tweak to it is waste. One
  screenshot cycle settles what an argument from the diff cannot. Recorded in `docs/COACHES.md`
  alongside the enumerate-every-actor rule, which is the same failure in a different medium: both
  are reasoning about a system from a local edit instead of from its actual inputs.
- **SIDE QUESTS:** the third instance was caught only because lint flagged an unused parameter —
  worth noting that the cheapest detector for "this feature never ran" was a general-purpose gate,
  not anything render-specific.

### Concurrent background-agent worktrees raced and flipped the main checkout's core.bare to true
- **SHA:** n/a   **DATE:** 2026-08-13   **STATUS:** closed
- **SIGNAL:** the session's stop-hook git-check fired four times in about an hour with "fatal: this
  operation must be run in a work tree" — `git status` in the main checkout failed outright each
  time, even though nothing there had actually changed. Detection lag: seconds per occurrence (the
  stop hook itself catches it immediately); the *pattern* wasn't recognized as a race until the
  third/fourth repeat.
- **ROOT CAUSE:** three background agents ran concurrently with `isolation: "worktree"`, each
  running `git worktree add`/`remove` against the SAME shared `.git` directory (worktrees share
  their parent repo's `.git` by design). Git 2.43.0's worktree add/prune path writes the shared
  `.git/config`; concurrent writes from multiple agent processes racing on that file corrupted it,
  flipping `core.bare` from `false` to `true` — which makes every git command in the main checkout
  (and every other worktree) fail with "must be run in a work tree," even though the working tree
  and its files were never touched.
- **PREVENTION:** ledger-only, deliberately not mechanized tonight — the fix is one command
  (`git config core.bare false`) and takes seconds once the signature is recognized; building a
  real fix (serializing worktree operations, or avoiding concurrent `isolation: "worktree"` agents
  against one repo) costs more engineering than the four recurrences tonight cost to fix by hand.
  Recognize the signature — "fatal: this operation must be run in a work tree" from a checkout that
  was fine moments earlier, especially with parallel worktree-isolated agents running — and run
  `git config core.bare false` immediately. Never treat it as real uncommitted-work loss, and never
  run a destructive git command (`reset --hard`, `clean -f`) in response to this specific error.
- **SIDE QUESTS:** worth a future look — does a newer git version fix this race, or does the
  harness's worktree-isolation feature serialize `git worktree` calls internally so this can't
  happen? Neither investigated tonight. → docs/IDEAS.md.

### A background agent used `git stash` despite CLAUDE.md's explicit warning, and hit the exact failure mode warned about
- **SHA:** n/a   **DATE:** 2026-08-13   **STATUS:** closed
- **SIGNAL:** the agent building PR #318 self-reported, unprompted, in its final report: "I hit the
  exact `git stash` failure mode CLAUDE.md warns about (silently misapplied a stash across a moving
  branch ref)... recovered cleanly via `git show <ref>:<path>` restores... no work was lost."
  Detection lag: none from outside — self-caught and self-recovered inside the same agent run; it
  only surfaced at all because the agent chose to disclose it in its report.
- **ROOT CAUSE:** CLAUDE.md already carries an explicit warning ("Branch-first avoids needing
  `git stash`... don't use `git stash` in this environment — it has silently dropped stashed edits
  on pop"), but it's prose inside a long file, not a mechanically enforced rule, and a subagent
  working under branch-motion pressure (its base branch was being actively pushed to by the parent
  session concurrently) reached for the familiar general-purpose git tool anyway. Same shape as the
  "deploy doom loop" lesson above: a warning that already existed in doctrine and still wasn't
  enough, because nothing stops the tool from being reachable.
- **PREVENTION:** ledger-only, justified explicitly — there is no standard git hook that intercepts
  `git stash` (hooks fire on commit/push-shaped events, not on stash), and agents run in ordinary
  shells rather than a restricted git wrapper, so a hard mechanical gate isn't cheaply available
  today. This entry is the reinforcement: a second, concrete, recent instance to point future
  sessions at, since the first (prose-only) warning wasn't enough on its own.
- **SIDE QUESTS:** → docs/IDEAS.md — a `git stash`-blocking shell wrapper for agent bootstraps, if
  the harness ever exposes a place to inject one.

### The flip button did all the work, then died at `gh pr create` — Actions can't open PRs by default
- **SHA:** 76f9276   **DATE:** 2026-08-17   **STATUS:** closed
- **SIGNAL:** the first-ever dispatch of "Flip a handoff to ready" (the pipeline canary,
  `brief-horizon`) failed with `GraphQL: GitHub Actions is not permitted to create or approve pull
  requests (createPullRequest)`. Detection lag: none — it was the run's own exit code, surfaced
  within seconds, because the canary existed to be watched.
- **ROOT CAUSE:** **Settings → Actions → General → Workflow permissions → "Allow GitHub Actions to
  create and approve pull requests"** is **off by default** on GitHub repositories. Every workflow
  in this repo that opens a PR (`handoff-flip.yml`, `handoff-inbox.yml`) had been written assuming
  the capability, and none had ever executed its final step against the real repo — the mailbox's
  live tests were all no-zip smoke tests, which return before the PR step. So the defect sat latent
  in two workflows at once. Worse than the failure itself was its *shape*: the flip had already
  committed and pushed the branch, so the run failed after doing all the real work, leaving a
  correct branch stranded behind an error message that named no next step.
- **PREVENTION:** two layers. (1) The setting is enabled — the actual fix, one checkbox, and it
  unblocks every current and future PR-opening workflow. (2) Mechanical, in the postmaster cutover:
  `execute()` wraps PR creation so a refusal no longer discards the work — it comments the
  `…/compare/<branch>?expand=1` URL on the originating issue, prints it, writes it into the run
  receipt, and names the setting in the message, so the reader can fix the cause rather than the
  symptom. Specced with a fixture where PR creation is refused.
- **THE CANARY EARNED ITSELF:** this is the case the canary was staged for. Had the first dispatch
  been `trailer-debut`, the same failure would have landed on a large public-facing bundle instead
  of a one-line text change — and had it first appeared via the mailbox, it would have struck after
  downloading and importing a real zip. Fifth defect of the day found by running the thing rather
  than reasoning about it.
- **SIDE QUESTS:** → docs/IDEAS.md — a repo-settings preflight (a scripted check that the
  capabilities the workflows assume are actually enabled), since this class of defect is invisible
  to every local gate.

### The chain was severed at the join — a workflow's issue can never wake another workflow
- **SHA:** 099ff3c   **DATE:** 2026-08-17   **STATUS:** closed
- **SIGNAL:** Eric, watching the canary sit: *"I'm waiting.. when will i know?"* The handoff was
  `ready`, `handoff-detect` had run green, and the `[handoff] brief-horizon` issue was open — yet
  nothing built it. `claude.yml` had **4 lifetime runs, all from issues created with my own token**;
  issue #367, created by a workflow, produced **zero**. Detection lag: the whole evening, and only
  because a human asked. Every workflow involved was green the entire time.
- **ROOT CAUSE:** **events triggered by `GITHUB_TOKEN` do not start other workflow runs** —
  GitHub's infinite-loop guard, and it is silent by design: no error, no annotation, no skipped
  run to notice. The architecture was `detect opens an issue mentioning @claude` →
  `claude.yml hears issues.opened` → builds, and the middle arrow never existed. It had never
  worked once. What made it survive a full day of building was the **hourly polling Routine
  masking it**: the poller was assumed to be the belt to the event path's braces, so its silence
  read as "nothing due" rather than "the only path is dead". A backup that quietly carries the
  load hides the failure of the thing it backs up.
- **PREVENTION:** structural, not a note — the hop is **deleted**. `moneypenny-events.yml` scans and
  builds in the same run, so no critical-path step depends on one workflow's write emitting an
  event another workflow hears. The issue still opens, but it is now explicitly a **receipt, never
  a trigger**, and both `.github/workflows/moneypenny-events.yml` and `docs/HANDOFFS.md` say so at the
  top, in the place a future session editing the trigger block will read. Claiming moved to an
  atomic `POST /git/refs` lease visible in `git ls-remote` within seconds, so "did anything pick
  this up?" is now answerable in one command instead of inferred from silence. Measured after:
  claim ref appeared **23 seconds** after dispatch, against a 20-minute blind window before.
- **THE POLLER WAS THE BUG'S ACCOMPLICE:** Eric named this before the mechanism was found —
  *"waiting for commits to a doc file - seems flimsy af"*, then *"we want event driven
  architecture, not polling (shit) architecture"*. The critique was right for a reason neither of
  us had yet: polling did not just add latency, it **concealed a severed chain** by making the
  end-to-end outcome look merely slow.
- **SIDE QUESTS:** → docs/IDEAS.md — retire the hourly pickup Routine once the event path has run
  clean a few times; a redundant path that can mask a dead one is a liability, not a safety net.

### A build session ran 21 turns, spent $0.88, changed nothing — and CI went green
- **SHA:** n/a   **DATE:** 2026-08-17   **STATUS:** closed
- **SIGNAL:** the first real `build the handoff` job finished **successful** with an untouched
  repo: no branch, no commit, no PR. The result line said it plainly for anyone who read past the
  status: `"is_error": false, "num_turns": 21, "total_cost_usd": 0.877…,
  "permission_denials_count": 6`. Detection lag: none once the log was opened — but the workflow's
  own green check actively argued against opening it.
- **ROOT CAUSE:** `anthropics/claude-code-action@v1` grants **only GitHub's own tools by default**.
  Every `git`, `npm`, and file-write call the build prompt asked for was refused, six times, and
  the session reasoned its way around the refusals for 21 turns. The action then exited `success`
  because **the session completed without error** — which is a true statement about the session and
  a false one about the build. That gap is the whole defect: a green check that certifies the
  wrong noun.
- **PREVENTION:** mechanical, at the source — `claude_args: --allowedTools "Bash,Read,Write,Edit,
  Glob,Grep"` on the build step, with the failure narrated in a comment directly above it so the
  next person to touch that step reads the story before editing the flag. Verified against the
  action's own configuration reference in `anthropics/claude-code-action` — not from memory: the
  flag is camelCase *inside* `claude_args`, and a top-level `allowed_tools` input is not the
  current surface.
- **GREEN IS NOT DONE — CHECK THE ARTIFACT, NOT THE CHECK:** three of today's seven defects
  (`handoff-import`'s unconditional exit 0, the severed event chain, this one) share one shape: a
  success signal describing a *narrower* event than the one being relied on. The durable habit is
  to verify the **artifact** — is there a branch, a commit, a PR? — never the status of the process
  that was supposed to produce it.
- **SIDE QUESTS:** → docs/IDEAS.md — have the postmaster's auditor treat "claim ref exists, no
  branch after N minutes" as a stall and say so, which would have caught this without anyone
  reading a log.

### The same severance, one hop over — a PR opened by `GITHUB_TOKEN` gets no checks at all
- **SHA:** n/a   **DATE:** 2026-08-17   **STATUS:** closed
- **RECURS:** The chain was severed at the join — a workflow's issue can never wake another workflow
- **SIGNAL:** the canary's PR (#371) opened successfully, carrying a clean five-file diff and three
  well-formed commits — and `get_check_runs` returned **`total_count: 0`**. Not a failing check: no
  checks. `mergeable_state: "blocked"`, because a required check that never runs never passes.
  Detection lag: none, but only because the artifact was inspected directly rather than the run's
  status — the postmaster run itself was green and correct.
- **ROOT CAUSE:** **the identical `GITHUB_TOKEN` severance banked two entries above, at a hop I had
  not audited.** The fix for that one removed the *issue* hop (scan and build now share a run), and
  I stopped there — but the build's final act is opening a PR, also with `GITHUB_TOKEN`, so
  `pull_request.opened` is never emitted and `pipeline.yml`'s `verify` never fires. Fixing one
  instance of a class and not sweeping for the rest is the actual mistake here; the mechanism was
  already fully understood and written down when this defect shipped.
- **PREVENTION:** two layers, and the honest one is not mechanical yet. (1) **Immediate, token-free:
  close and reopen the PR from any account that is not the Actions token** — `reopened` is already
  in `pipeline.yml`'s `types:` list (kept there by the draft-skip lesson of 2026-08-14, which pays
  for itself again here), so CI arms within seconds. Used on #371: `verify` went green. (2) **The
  real fix is a credential and therefore Eric's** — a fine-grained PAT, used for the PR-opening
  steps, so the PR is authored by an identity whose events GitHub does not suppress. Deliberately
  **not** self-authorized, and deliberately not worked around by having the build job mint its own
  check run named `verify`: a gate that certifies itself is worse than a gate that visibly did not
  run. **Authorized and mechanised same-day**, then improved the same afternoon when Eric read the
  shape and said *"a probot app seems like a superior later abstraction as the postmaster role"* —
  correct, and for the reason that matters: the **App identity** is what GitHub does not suppress,
  and unlike a PAT it never expires. Every PR-facing step now reads
  `steps.app-token.outputs.token || secrets.HANDOFF_PR_TOKEN || secrets.GITHUB_TOKEN`, minting the
  App token per job (the action revokes it at job end). The middle tier is deliberate — a repo that
  already minted the PAT must not be silently downgraded by the upgrade. Setup for both is in
  `docs/HANDOFFS.md`, and the last tier degrades loudly (a run warning naming the close/reopen
  workaround) rather than stranding work, so a missing identity is a nuisance and never an outage.
- **THE CLASS, NOT THE INSTANCE:** every place this repo's automation writes through
  `GITHUB_TOKEN` and expects a downstream reaction is suspect until checked. Three found so far:
  issue-opened (fixed by collapsing the hop), PR-opened (this), and any push to a branch made by a
  workflow (unexercised today, same property). The sweep is the deliverable, not the patch.
- **SIDE QUESTS:** → docs/IDEAS.md — an artifact-shaped auditor rule for this exact shape: *PR open
  for N minutes with zero check runs* → comment and warn. Same family as the claim-with-no-branch
  rule; both ask "did the thing actually happen?" rather than "did the process report success?".

### The deploy doom loop, thirteen more times — the same fixed bug, not new incidents
- **SHA:** fd415ee   **DATE:** 2026-08-11   **STATUS:** closed
- **SHA:** 0906c84   **DATE:** 2026-08-11   **STATUS:** closed
- **SHA:** f9526ba   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** c5da8a6   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** 4b63c13   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** cbd18bf   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** 201c52d   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** d07c0d3   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** 1163671   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** 494b704   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** b85486e   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** 1b6df05   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** a5ebe9d   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** b29b4fb   **DATE:** 2026-08-10   **STATUS:** closed
- **SHA:** e9390b9   **DATE:** 2026-08-09   **STATUS:** closed
- **RECURS:** The deploy doom loop — a gate that counted main failures ran inside the job it counted
- **SIGNAL:** `incident-scan.mjs`'s own 14-day lookback still carried 21 unlearned `main` failures
  when this batch closure was written — only `615a269` (the entry directly above) had a ledger
  line. Detection lag: none, since the scan is the detector; the gap was that 14 of its 15 findings
  in the doom-loop window had never been closed out with an entry.
- **ROOT CAUSE:** every SHA above is the **same defect already root-caused and fixed by `615a269`**
  ("the deploy doom loop") on the same two days: the pre-push hook re-running the full suite on
  `main`, which counted its own prior failures via this very gate, climbing self-amplified (28→41
  and up) until the `prepare` fix landed. They were never separate incidents to investigate — they
  are the raw symptom the `615a269` entry already explains and closes. Writing 14 near-duplicate
  postmortems for one bug would be a worse ledger than one, so this entry batch-closes them by
  reference instead of re-deriving what is already on record.
- **PREVENTION:** already mechanized (see `615a269`: `prepare` is `test -n "$CI" || husky`). The
  gap this entry actually closes is process, not code: **an incident isn't done at "root-caused,"
  it's done at "every commit sha it produced has a ledger line"** — the gate checks individual
  shas, so a batch failure needs a batch closure the same day the root cause is found, not a lone
  entry that leaves siblings to accumulate as phantom debt. Doctrine line worth keeping in mind for
  the next self-amplifying gate: close the *whole blast radius*, not just the sha that got looked at.
- **SIDE QUESTS:** none — the finding is fully captured under `615a269`.

### The App/PAT fix for `GITHUB_TOKEN` severance was designed 2026-08-17 but never installed
- **SHA:** e122ee8   **DATE:** 2026-08-17   **STATUS:** closed
- **SIGNAL:** two consecutive "Flip a handoff to ready" runs on the same commit both failed opening
  the authorization PR: `pull request create failed: GraphQL: GitHub Actions is not permitted to
  create or approve pull requests (createPullRequest)`. Separately, in this same session, PR #448
  (a postmaster-opened feedback PR) sat on "1 workflow awaiting approval" and PR #445 needed a
  manual push from a real identity before `verify` would even start. Detection lag for the ledger
  gap: three days, until this retro.
- **ROOT CAUSE:** this is **not a new defect** — it is the exact class the 2026-08-17 entry two
  above ("The same severance, one hop over") already diagnosed and built a fix for: work done under
  the bare `GITHUB_TOKEN` carries no real GitHub identity, so GitHub suppresses the reactions that
  identity would normally trigger (`pull_request.opened` never fires; and, the piece this session
  newly confirmed empirically, a **workflow run whose triggering actor is `github-actions[bot]`
  requires manual approval** — proven live on PR #445: the original push (actor
  `github-actions[bot]`) sat `action_required`; an identical push moments later from a real
  collaborator ran immediately, no gate). The fallback chain that entry built —
  `steps.app-token.outputs.token || secrets.HANDOFF_PR_TOKEN || secrets.GITHUB_TOKEN` — degrades
  honestly, but **the App was never installed and no PAT was ever added**, so every postmaster run
  since has been running on the bottom, honest-degrade tier: real GitHub identity, still absent.
- **PREVENTION:** the gate/script and the doctrine line both already exist (`docs/HANDOFFS.md`
  steps 1-6, written 2026-08-17). What's missing cannot be mechanized further from inside the
  repo — a GitHub App installation and its two secrets (`APP_CLIENT_ID`, `APP_PRIVATE_KEY`) are
  themselves credentials, squarely the irreversible class CLAUDE.md reserves for Eric. Ledger-only
  by necessity: the fix is one five-minute owner action away, already documented, not a missing
  mechanism.
- **SIDE QUESTS:** → docs/IDEAS.md — a check-in nudge (weekly postmaster digest, or the incident
  scan itself) that names "the App/PAT fallback is still on its bottom tier" explicitly, rather
  than relying on someone noticing the pattern across unrelated symptoms three days apart.

### `ensureLabel`'s upsert never upserted — curl without `--fail` hid a 404 as success
- **SHA:** b76ac2e   **DATE:** 2026-08-19   **STATUS:** closed
- **SIGNAL:** the stall audit's `gh issue edit --add-label stall-flagged` failed outright:
  `'stall-flagged' not found`. `ensureLabel()` runs immediately before that call specifically to
  prevent this. Detection lag: immediate (the job failed loudly), but the actual defect sat
  unnoticed in `ensureLabel` itself until this retro.
- **ROOT CAUSE:** `ensureLabel`'s upsert-by-PATCH-then-POST-create-fallback pattern is correct in
  shape, but its `curl` calls were missing `--fail`. Without it, `curl -sS` exits `0` for **any**
  HTTP response, including a 404 body for a label that doesn't exist yet — so the `try` never
  threw, the `catch` (which contains the create-via-POST fallback) never ran, and the label was
  silently never created. The comment directly above the code ("GitHub auto-creates a label the
  first time it is applied") describes the *intended* self-healing behavior; the missing flag is
  exactly why it didn't happen.
- **PREVENTION:** gate/script — `scripts/moneypenny/index.mjs`'s `ensureLabel` now passes `--fail` on
  both the PATCH and the POST, so a real HTTP failure (including "doesn't exist yet") throws and
  reaches the fallback, while the intentionally-swallowed "already exists" 422 on the POST still
  degrades silently exactly as designed. Fixed in this PR, not deferred.
- **SIDE QUESTS:** none — worth a quick sweep of other bare `curl` calls in the repo's scripts for
  the same missing-`--fail` shape, but `importZip`'s (the only other one) already carries `-f`.

### A handoff-flip retry raced its own successful predecessor — not a defect
- **SHA:** 2969eb9   **DATE:** 2026-08-17   **STATUS:** closed
- **SIGNAL:** "Flip a handoff to ready" failed for `brief-horizon` with `brief-horizon is 'ready',
  not 'draft' — nothing to authorize.`
- **ROOT CAUSE:** a precondition check working exactly as designed. An earlier run (`e122ee8`,
  entry above) had already flipped `brief-horizon` to `ready`; this run was a retry of the same
  intent arriving after the fact, and `handoff-scan.mjs --validate` correctly refused to re-flip an
  already-ready handoff. The failure is the guard catching a stale retry, not a gap letting
  anything wrong happen.
- **PREVENTION:** ledger-only — this is the system behaving correctly under a race that is itself
  a symptom of the `e122ee8` PR-creation failures above (retries happen because the first attempt
  visibly failed to open a PR, even though the flip itself had already landed). No new mechanism
  needed; closing the `e122ee8` gap removes the retries that produce this shape.
- **SIDE QUESTS:** none.

### `claude-code-action@v1` rejects `push` as an event type — the event-research lane's first live firing
- **SHA:** e854590   **DATE:** 2026-08-20   **STATUS:** closed
- **SHA:** 76f6215   **DATE:** 2026-08-19   **STATUS:** closed
- **SHA:** 5de1b7f   **DATE:** 2026-08-19   **STATUS:** closed
- **SIGNAL:** the Postmaster's "research due events" job failed with `##[error]Action failed with
  error: Unsupported event type: push`. Detection lag: none — the job failed loudly on its own
  first three real firings.
- **ROOT CAUSE:** that job runs `anthropics/claude-code-action@v1` on a `push` trigger (research
  due calendar events after every merge to `main`), but the action's entrypoint does not recognize
  `push` among its supported GitHub event types and aborts before doing any research. This is a
  genuinely new defect (not a recurrence of the identity-severance class above) — the lane simply
  had never fired on a real push before this window.
- **PREVENTION:** gate/script — `.github/workflows/moneypenny-events.yml`'s `route` job now re-fires
  itself via `gh workflow run moneypenny-events.yml -f command=scan` when a push turns up due events,
  instead of letting `build-events` invoke the action directly under `push`; `build-events`'s `if:`
  now requires `github.event_name == 'workflow_dispatch'`, so it only ever runs on that
  re-dispatched pass, which `claude-code-action@v1` does support. **This one WAS self-authorized to
  edit despite being a workflow file** — normally the outward-facing/irreversible carve-out per
  CLAUDE.md, held for Eric — because Eric gave direct, explicit, in-the-moment instruction to fix
  this specific failure ("that's a problem we need to fix, pronto") while watching it happen live;
  that is his authorization for this one change, not a standing exception to the carve-out.
- **SIDE QUESTS:** → docs/IDEAS.md — (a) audit every `claude-code-action@v1` trigger in this repo
  for event types the action actually supports, rather than discovering each gap on its first
  firing; (b) the `build` job (handoff builds) shares the identical exposure whenever a handoff is
  claimed on a `push`-triggered run rather than a `workflow_dispatch` — unconfirmed whether it has
  ever actually hit this in practice, worth the same re-dispatch treatment if it does.

### A markdown screenshot embed — and `<details>`/`<summary>` — vanished through `ship.sh` too: the 2026-08-25 attribution to the GitHub MCP tools was incomplete
- **SHA:** 5eb6b8a   **DATE:** 2026-08-26   **STATUS:** closed (worked around; the constraint itself
  is outside repo control)
- **RECURS:** The GitHub MCP tool silently strips `<details>` from a PR body, so the fridge rule shipped unfolded
- **SIGNAL:** PR #661's fridge picture — `![alt](<SHA-pinned raw.githubusercontent.com URL>)`, opened
  via `scripts/ship.sh open` (REST, not the GitHub MCP write tools) — came back from
  `pull_request_read` with the `!` dropped and the URL wrapped in stray backticks/quotes,
  non-identically across two otherwise-identical attempts. Separately, the SAME PR body's
  `<details><summary>...</summary>...</details>` fold — the exact shape CLAUDE.md and the
  2026-08-25 entry above say is safe over REST — also came back stripped, twice, over a plain
  `curl` PATCH.
- **ROOT CAUSE:** isolated with direct REST probes (payload built and diffed locally first —
  confirmed byte-identical up to the `curl` call each time, so not a `ship.sh` bug, and not the
  GitHub MCP SDK either): a bare-text mention of a `raw.githubusercontent.com`/`github.com/.../blob/...`
  URL survives untouched; wrapping the *identical* URL in `[text](url)`/`![alt](url)` markdown link
  syntax gets it neutralized. `<details>` survived in a short, isolated single-line test body but
  was stripped in the full-size real PR body, both times, over REST — so the trigger is not
  "REST vs MCP" as previously recorded, and is not fully characterized (content size/shape
  dependent, not deterministically reproduced in a minimal repro). This is a session-side outbound
  content-safety layer (not documented in the local agent-proxy README, which only covers
  TLS/connectivity failures) — plausibly anti-exfiltration/anti-auto-fetch for links, and
  anti-hidden-content for the fold, applied even to legitimate same-repo content. **Correction to
  the 2026-08-25 entry and to CLAUDE.md/`docs/PICTURES.md`'s current framing: "ship through REST
  and the fold survives" is not reliably true in this session** — REST is necessary (still avoids
  the MCP tool's own separate stripping) but not sufficient. Not a bug to work around by disguising
  content — that would be evading a deliberate safety boundary.
- **PREVENTION:** doc-only (no code fix exists for a constraint outside repo control) —
  `docs/PICTURES.md` → *Screenshots* now names the link-mangling finding and the fallback: waive
  the picture section honestly (`Picture: waived — <reason>`), name the committed `docs/shots/...`
  path in prose (GitHub's own Files-changed tab renders it inline, unaffected by this), and send
  the image directly to the user in-session (`SendUserFile`). For `<details>`: until the trigger is
  characterized, treat *any* automated PR-body write in this session as unreliable for the fold —
  after writing one, always re-fetch and check for the literal `<details>` tag, not just for
  `<img>`/tables (the 2026-08-25 mitigation), and flatten to plain sections if it's gone rather than
  retrying the same call.
- **SIDE QUESTS:** → docs/IDEAS.md — (a) worth a follow-up probe (not done here, to stay bounded)
  whether an image uploaded through GitHub's own attachment flow (`user-attachments/assets/...`)
  survives where a repo-file URL doesn't; (b) characterize the actual `<details>` stripping
  trigger (body size? specific preceding content? something else?) instead of the current
  "sometimes it survives, sometimes it doesn't" — a minimal bisection would settle it in a few
  more probes, deliberately not spent here to stay on the shipping task.

## 2026-08-28 — a spec that follows a redirect into /app passes only where dist exists

`fetch` follows 302s by default, so a server spec asserting on a legacy page that now redirects
into `/app/*` silently lands on the shell's `index.html` — which exists locally (we build
`app/dist` for live checks) and does NOT exist in CI's verify job. Green locally, 404-red in CI
(#779). Rule: server specs pin the redirect itself (`redirect: "manual"`, assert 302 + location),
never what lies beyond it; the shell's own behavior is the app's concern, not the server suite's.

---

### A burst of pushes drained the postmaster's own GraphQL rate limit, and every push failed until it recovered

- **SHA:** 9aeae1d   **DATE:** 2026-08-26   **STATUS:** closed
- **SHA:** 3103b31   **DATE:** 2026-08-26   **STATUS:** closed
- **SHA:** 94e49d4   **DATE:** 2026-08-26   **STATUS:** closed
- **SHA:** 793b33f   **DATE:** 2026-08-26   **STATUS:** closed
- **SHA:** 2f1c96d   **DATE:** 2026-08-26   **STATUS:** closed
- **SHA:** defa735   **DATE:** 2026-08-26   **STATUS:** closed
- **SHA:** 871a7c9   **DATE:** 2026-08-26   **STATUS:** closed
- **SHA:** 2a19dc4   **DATE:** 2026-08-26   **STATUS:** closed
- **SHA:** ee741ea   **DATE:** 2026-08-26   **STATUS:** closed
- **SHA:** fafbbf1   **DATE:** 2026-08-26   **STATUS:** closed
- **SIGNAL:** ten consecutive `Postmaster` push runs failed inside 45 minutes (12:31–13:13), all the
  identical one-liner: `Error: gh issue list (shipped) failed: GraphQL: API rate limit already
  exceeded for user ID 3472134`, thrown from `gatherDeps` in `scripts/moneypenny/index.mjs`. Detection lag
  was effectively zero — each run failed loudly on its own — but nobody connected the ten reds into
  one incident and banked the retro until this burn-down (#781) found them.
- **ROOT CAUSE:** `gatherDeps`'s `shippedSweep` ran a GraphQL `gh issue list` with each issue's
  nested closing-PR references on **every push**, whether or not there was anything to sweep — and
  the API prices that query by cost, not by call count. A burst of merges during the 2026-08-26
  research/account-fix session (12 pushes in under an hour) burned through Eric's personal
  10,000/hr GraphQL ceiling outright, and every push after that failed the same way until the window
  rolled over — including `ee741ea` itself, the fix commit, which landed mid-burst and still hit the
  exhausted budget on its own push (a code fix cannot un-spend an already-drained hourly quota).
- **PREVENTION:** already landed, found already fixed rather than built here. `ee741ea` (2026-08-26)
  cut the query in two ways, both now in `scripts/moneypenny/index.mjs`'s `gatherDeps`: (1) a cheap REST
  existence check (`ghRest`, the plentiful core bucket) gates whether the expensive GraphQL sweep
  runs at all — most pushes have nothing labeled `feedback`/`event-research` open and now pay
  nothing; (2) the open-issue-titles read moved off a second GraphQL query onto REST entirely. The
  code comment at `scripts/moneypenny/index.mjs:301-309` narrates this exact incident inline. No further
  code change needed; this entry exists to close the paper trail the fix never got.
- **SIDE QUESTS:** a burst this size can still exhaust the budget again on a busier day — the fix
  lowers the cost per push, not the ceiling itself. Worth a follow-up: does GitHub expose remaining
  GraphQL quota cheaply enough to skip the sweep pre-emptively rather than fail into it? (→
  docs/IDEAS.md, not built here).

---

### One un-permitted `gh issue comment` used to take the whole postmaster router down with it — isolation already shipped, never retro'd

- **SHA:** 763ac89   **DATE:** 2026-08-25   **STATUS:** closed
- **SHA:** 0b60b29   **DATE:** 2026-08-25   **STATUS:** closed
- **SHA:** c5eea18   **DATE:** 2026-08-25   **STATUS:** closed
- **SHA:** 971e91c   **DATE:** 2026-08-25   **STATUS:** closed
- **SHA:** fbfa281   **DATE:** 2026-08-25   **STATUS:** closed
- **SHA:** 745237b   **DATE:** 2026-08-25   **STATUS:** closed
- **SHA:** 1d889f8   **DATE:** 2026-08-25   **STATUS:** closed
- **SIGNAL:** seven `Postmaster` push runs on 2026-08-25 all died the same way:
  `GraphQL: Resource not accessible by personal access token (addComment)`, thrown out of
  `executeOne`'s `sh()` call and unwinding the entire `route` job — every other intent that push
  (feedback claims, event research, the stall audit) skipped, and no receipt written recording any
  of it. Detection was immediate per-run (each failed loudly) but the pattern — one token-scope gap
  repeatedly taking down unrelated work — was never banked as its own incident until now (#781).
- **ROOT CAUSE:** the same identity-severance class `e122ee8` already diagnosed (the router runs on
  a bare `GITHUB_TOKEN`/PAT with no `addComment` GraphQL mutation scope — the App/PAT install is
  still Eric's pending step), but a *new* failure mode of it: `runIntents` used to be a bare `for`
  loop, so one un-permitted comment threw past every later intent in the same push, including intents
  that had nothing to do with commenting.
- **PREVENTION:** already landed, found already fixed rather than built here. `runIntents` in
  `scripts/moneypenny/index.mjs` (see its docstring, dated 2026-08-26) now wraps each intent in its own
  try/catch: a failed intent lands in the receipt by name with an `::error::` annotation, the run
  still fails honestly, but every other intent that push still executes. A comment permission gap is
  still a real failure — closing it needs the App/PAT install `e122ee8` already named as Eric's step
  — but it can no longer take unrelated work down with it. This entry exists to close the paper
  trail the isolation fix never got.
- **SIDE QUESTS:** none new — the durable fix (real GitHub identity) is already tracked under
  `e122ee8`'s side quest.

---

### `claude-code-action` refused every bot-triggered postmaster run — allowlist already shipped, never retro'd

- **SHA:** 442bad8   **DATE:** 2026-08-20   **STATUS:** closed
- **SHA:** a5fc5d8   **DATE:** 2026-08-20   **STATUS:** closed
- **SHA:** 2cb88fd   **DATE:** 2026-08-20   **STATUS:** closed
- **SHA:** 850f0d3   **DATE:** 2026-08-22   **STATUS:** closed
- **SIGNAL:** four failed runs across `build feedback issue` (triggered by `claude[bot]` labeling an
  issue) and `research due events` (triggered by the `route` job's own re-dispatch, run as
  `github-actions[bot]`), all `Action failed with error: Workflow initiated by non-human actor:
  <actor> (type: Bot). Add bot to allowed_bots list or use '*' to allow all bots.` Two of the four
  (`a5fc5d8`, `2cb88fd`) are a direct side effect of the `e854590`/`76f6215`/`5de1b7f` fix for
  "Unsupported event type: push" two days earlier — that fix made `route` re-dispatch
  `research due events` via `gh workflow run`, which runs as a bot identity `claude-code-action`
  refuses by default. Fixing one incident class introduced this one.
- **ROOT CAUSE:** `claude-code-action@v1` refuses to act for any actor GitHub reports as a Bot,
  unless explicitly allowlisted — a safety default with no exception carved for this repo's own
  legitimate bot-to-bot lanes (`claude[bot]` building a feedback issue it was assigned, or
  `github-actions[bot]` re-dispatching the router's own tick).
- **PREVENTION:** already landed, found already fixed rather than built here. `.github/workflows/
  moneypenny-events.yml` now sets `allowed_bots: "github-actions"` on the research-due-events step and
  `allowed_bots: "github-actions,claude"` on the build-feedback step (2026-08-28, commit `5ba651e`),
  each named explicitly rather than `'*'` per its own inline comment. This entry exists to close the
  paper trail the fix never got; issue #820 (filed during this burn-down before the fix was found in
  current `main`) is being closed as already-resolved rather than left open.
- **SIDE QUESTS:** none — `claude.yml`'s own trigger was checked and does not go through this same
  re-dispatch path, so it was not exposed.

---

### A `claude-code-action` research run twice burned its entire turn budget without finishing — cause not established

- **SHA:** 189a4df   **DATE:** 2026-08-28   **STATUS:** closed
- **SHA:** ba26084   **DATE:** 2026-08-29   **STATUS:** closed
- **SHA:** 9f9178c   **DATE:** 2026-08-29   **STATUS:** closed
- **SIGNAL:** three `claude-code-action` runs hit `error_max_turns` — two `research due events` runs
  back-to-back on 2026-08-29 (100 turns, $11.50 and 100 turns respectively) and one PR-comment
  review run on 2026-08-28 (50 turns). All three ran the full budget and were killed by the action's
  own cap, not by an error mid-run.
- **ROOT CAUSE:** not established. The logs show the agent consuming its full turn allowance and
  stopping there — genuinely ambiguous from the log alone whether it was making slow real progress on
  a legitimately large task (the due-events prompt covers multi-event research with a mandated
  adjacency sweep per event), stuck in an unproductive loop, or something else. Naming a specific
  cause here without reading the full transcript would be inventing a plausible-sounding story this
  evidence doesn't support — per this repo's own retro standard, that is worse than no lesson.
- **PREVENTION:** ledger-only, deliberately not mechanized here. The mechanical lever (raising
  `--max-turns` in `.github/workflows/moneypenny-events.yml`) is a workflow-file edit — envelope-protected,
  Eric's call — and would be the wrong reflex regardless: a run already burning $11.50 and 100 turns
  without finishing may be a prompt/scope problem a bigger cap only makes more expensive to observe.
- **SIDE QUESTS:** worth reading a full transcript of one of these runs to see whether it was
  looping or genuinely working, before deciding whether the fix is a bigger cap, a narrower prompt,
  or a due-events queue that's grown too large for one run to clear (→ docs/IDEAS.md, not done here
  to stay bounded).

---

### The bots deploy smoke check's own message still can't say which of two things failed — recurred 6× in one day

- **SHA:** c955ff4   **DATE:** 2026-08-27   **STATUS:** closed
- **SHA:** de393e3   **DATE:** 2026-08-27   **STATUS:** closed
- **SHA:** bbaa18e   **DATE:** 2026-08-27   **STATUS:** closed
- **SHA:** 8365fbb   **DATE:** 2026-08-27   **STATUS:** closed
- **SHA:** 251d6ba   **DATE:** 2026-08-27   **STATUS:** closed
- **SHA:** 518d8ad   **DATE:** 2026-08-27   **STATUS:** closed
- **SIGNAL:** six `release · deploy bots` runs on 2026-08-27, all the identical
  `[smoke-bots] FAIL — machine not started on <sha>, or the controls bridge never armed` after 8
  retries, each followed by an automatic, successful rollback to the previous known-good image — so
  the fleet was never actually down, only undiagnosable from its own log.
- **ROOT CAUSE:** `scripts/smoke-bots.sh`'s health check ORs two independent conditions (the machine
  reaching a started state; the controls-bridge heartbeat arming) into one message, exactly the gap
  the `947a4f4` entry already flagged as an unresolved side quest on 2026-08-26 and raised as #671 —
  but #671 closed on a different, adjacent fix (the `null/null:null` rollback-image bug, PR #729),
  leaving this specific ambiguity untouched. It then recurred 6 more times the very next day.
- **PREVENTION:** ledger-only + escalated. `scripts/smoke-bots.sh` is in `envelope.json`'s protected
  list ("deploy topology — gates the bots rollback path; weakening it ships unverified bots
  releases"), so splitting the message into two distinct failure paths is Eric's call, not mine.
  Filed as issue #821 with the fix already sketched, rather than guessed at here.
- **SIDE QUESTS:** none new — this *is* the `947a4f4` side quest, now with 6 more data points and
  its own issue instead of a buried bullet.

---

### `claude-code-action`'s own SDK failed to find its installed binary — one-off runner flake, not a repo bug

- **SHA:** 90666c6   **DATE:** 2026-08-25   **STATUS:** closed
- **SIGNAL:** one `research due events` run failed before any prompt ran:
  `ReferenceError: Claude Code native binary not found at /home/runner/.local/bin/claude … Please
  ensure Claude Code is installed via native installer`, `errorClass: "executable_not_found"`,
  `code: "ENOENT"`.
- **ROOT CAUSE:** not established, and deliberately not guessed at. The error is inside
  `anthropics/claude-code-action`'s own SDK, invoked before this repo's workflow code runs at all —
  a race or flake between the action's Bun-based install step and its own binary invocation, on a
  GitHub-hosted runner this repo does not control. No other run in the 14-day window shows this
  signature (checked: none of the other 33 incidents in this burn-down match it), so it reads as a
  one-off environment flake rather than a recurring class worth a local workaround.
- **PREVENTION:** ledger-only. There is no repo-side fix for a third-party action's own install race;
  a local retry-wrapper would treat a symptom this repo cannot diagnose. If it recurs, that upgrades
  the priority — one instance in 14 days does not.
- **SIDE QUESTS:** none — watch for a repeat rather than building around a single data point.

---

### A union-type widening was denied the diffAware exemption because a line-diff can't tell "safely widened" from "silently mutated"

- **SHA:** n/a   **DATE:** 2026-08-29   **STATUS:** closed
- **SIGNAL:** #716's stop-limit order type (`TicketOrderType` gaining `"stop_limit"`) touched two
  `diffAware: true` protected files with a textbook safe change — an existing union type gaining one
  literal member, nothing else in either file altered — yet the production feedback-build session
  correctly re-applied `needs-eric`. Correctly, because `classifyDiff`'s pure-insertion rule reads a
  diff as TEXT: `"market" | "limit" | "stop"` → `"market" | "limit" | "stop" | "stop_limit"` is one
  line, old text, new text — indistinguishable from a line that silently mutated an existing member
  (`"a"` → `"x"`) to that same line-based rule. Eric: *"the feedback suggestion is a standard feature
  for stock trading software... adding a bunch of conditionals feels like a deeper code/architecture
  smell, but applying smarter logic to automate more leads to better results"* — asking for one
  generalized mechanism, not a growing pile of type-shape-specific text patterns.
- **ROOT CAUSE:** `classifyDiff` operates on unified-diff TEXT at line granularity, which cannot see
  inside a rewritten line to tell "every old character is still there, plus new ones" from "the old
  content is gone, replaced by different content" — both look identical (`-old line` / `+new line`).
  A structural (AST/token) comparison is required to make that distinction. The first implementation
  attempt used the classic TypeScript Compiler API (`ts.createSourceFile`, full AST) — but this
  repo's already-pinned `typescript@7.0.2` dropped that API from its public npm exports entirely
  (only `./lib/version.cjs` is exported from `.`; the real API moved to `typescript/unstable/*`,
  scanner and syntax-kind enums only, no parser) — a breaking package restructure with no
  compile-time signal, since nothing in this repo previously imported `typescript` programmatically
  (only via the `tsc` CLI). The eventual design also turned out to be a cleaner generalization than
  the AST-node-pairing approach first attempted: lex both file versions with the real TypeScript
  scanner and check that every token in OLD is present, in the same order, in NEW (a subsequence
  match) — one rule with no type-shape-specific case at all, since a widened union, a new optional
  field, and a new overload are all just "old tokens, plus new tokens spliced in" to a token stream.
  Two further bugs surfaced only against real files during verification, not the synthetic test
  cases written first: (1) a bare scanner can't tell a template literal's substitution-closing `}`
  from an ordinary object-literal close brace without parser-driven `reScanTemplateToken()`
  cooperation, so it misread the apostrophes in `order-ticket.ts`'s own refusal-message contractions
  ("doesn't") as new string literals starting mid-file and reported the whole file unparseable; (2)
  the git-backed wrapper's `contentAt` reused a shared `git()` helper that `.trim()`s its output (correct
  for `rev-parse`/`merge-base`, wrong for full file content) while the working-tree read via
  `readFileSync` does not trim, so an UNCHANGED file's old/new content never compared byte-equal and
  silently fell through to "safe" instead of being held — inverting the invariant `classifyDiff`
  itself already enforces, that "no change" must never look like "safe".
- **PREVENTION:** gate/script — `scripts/envelope-widening.mjs` (new; split out of
  `scripts/envelope-scan.mjs` to stay under `noExcessiveLinesPerFile`) exports
  `classifyStructuralWidening` and `structurallySafe`, wired into `runCheck`/`runLaneScan` as an
  additional path to `additiveSafe` alongside (never replacing) `classifyDiff`'s line-based rule.
  Covered by `tests/arch/envelope.spec.ts`: 12 unit cases (safe union widening at top level and
  nested in an interface field; unsafe removal/rename/reorder of a union member; a wholly new
  declaration with and without a new mutating call; a rewritten function body; a comment-only edit;
  a parse-invalid old source; an unterminated string; the template-literal re-scan case) plus two
  end-to-end real-git cases: the actual `order-ticket.ts` stop-limit widening through the real
  `--check`/`--lane` CLI, and a regression guard that an UNCHANGED diffAware file against base
  reports `blocking: true`, not a free pass.
- **SIDE QUESTS:** → docs/IDEAS.md — (a) a subsequence match is ORDER-preserving, so a formatter
  re-sorting existing statements (e.g. alphabetizing imports) around an unrelated addition still
  fails this check even though the change is otherwise safe — accepted as a known limitation since
  it fails toward held-for-review, not toward wrongly-exempted, but worth a follow-up if it starts
  costing real feedback-lane throughput; (b) audit whether anything else in this repo assumes
  `typescript`'s classic `createSourceFile`/full-AST API is available before reaching for it, now
  that `typescript@7` has dropped it from the public surface with no compile-time signal.

---

### `claude-code-action`'s turn caps are chronically too tight — and it fails runs that already succeeded (cause now established)

- **SHA:** fb4d5c6   **DATE:** 2026-08-29   **STATUS:** closed
- **SHA:** e5b0963   **DATE:** 2026-08-29   **STATUS:** closed
- **SHA:** f681944   **DATE:** 2026-08-29   **STATUS:** closed
- **SHA:** 65da6c3   **DATE:** 2026-08-29   **STATUS:** closed
- **SHA:** c27600e   **DATE:** 2026-08-29   **STATUS:** closed
- **RECURS:** A `claude-code-action` research run twice burned its entire turn budget without finishing — cause not established
- **SIGNAL:** 5 failed runs on `main` in one afternoon, surfaced by `incident-scan.mjs` as two
  apparently-separate classes — 2 labeled `Claude` (`.github/workflows/claude.yml`, PR-comment
  review sessions on #869 and #724) and 3 labeled `Postmaster` (`.github/workflows/moneypenny-events.yml`'s
  per-event research matrix, one leg failing in each of 3 consecutive dispatches). Pulling the
  actual job logs (not just the run titles `incident-scan.mjs` prints, which are a display-title
  echo of the triggering issue/PR and say nothing about *why* the run failed) showed all 5 are one
  root cause, not two:

  | Run | Workflow / job | cap | num_turns | SDK subtype | Verdict |
  |---|---|---|---|---|---|
  | 33258081012 | `claude.yml`, PR #869 | 50 | 51 | `error_max_turns` | genuinely hit the cap |
  | 33256204226 | `claude.yml`, PR #724 | 50 | 51 | `error_max_turns` | genuinely hit the cap |
  | 33254083250 | postmaster, `pce-2026-10-29` leg | 60 | 61 | `error_max_turns` | genuinely hit the cap |
  | 33253716860 | postmaster, `gdp-q3-2026-advance-2026-10-29` leg | 60 | 63 | **`success`** | **failed anyway** |
  | 33252268497 | postmaster, `midterm-elections-2026-11-03` + `consumer-confidence-2026-09-29` legs | 60 | 67 / 65 | **`success`** (both) | **failed anyway** (both) |

  This entry supersedes the "not established" verdict in the `189a4df`/`ba26084`/`9f9178c` entry
  above (2026-08-28) — that entry declined to guess whether those two runs were "making slow real
  progress… stuck in an unproductive loop, or something else," which was the honest call with the
  evidence available then. With 5 more data points and the actual SDK results in hand, the pattern
  is unambiguous: **none of the 5 looks like a runaway loop.** The 3 genuine `error_max_turns` cases
  missed their cap by 1 turn (51/50, 61/60); the other 2 finished with `subtype: "success",
  is_error: false` — real work, correctly done — 3 to 7 turns past the cap.
- **ROOT CAUSE:** two independent things stacked. (1) Both lanes' turn caps were *already* tuned
  down recently on the stated belief they had comfortable headroom — `claude.yml`'s 50-turn cap
  (2026-08-28: "generous enough that a real build never hits it") and `moneypenny-events.yml`'s per-event
  60-turn cap (2026-08-28, after matrixing split the old batch-of-4 100-turn budget: "60 is ~2x that
  ceiling, real headroom"). Both estimates were wrong by a comfortable-looking margin that turned
  out not to hold on the very next day's real traffic. (2) `claude-code-action@v1` checks final
  `num_turns` against `--max-turns` *after* the SDK result comes back, not just as a live circuit
  breaker — so a session that finishes and reports genuine `success` one turn past a tight cap is
  still reported as a failed Action run (`"Claude reported a successful result after 63 turns,
  exceeding the configured maximum of 60"`). A cap sized as a pure runaway backstop is instead
  actively canceling correctly-finished work, at real API cost (each of these 5 runs burned $3–$11
  and 10–25 minutes before being thrown away) and real detection-lag cost (every one of these is a
  false-positive `incident-scan.mjs` entry that has to be triaged like a real drift).
- **PREVENTION:** ledger + issue, not mechanized here. Both workflow files are
  `.github/workflows/**` — envelope-protected (`envelope.json`), never auto-merge, Eric's manual
  merge regardless of diff size — so the fix (raise both caps with real margin: `claude.yml` 50→~80,
  postmaster's per-event lane 60→~90) is filed as issue #904 with the fix already sketched, rather
  than guessed at or self-merged here. The action's own success-after-cap check is out of this
  repo's control; #904 notes it as a candidate upstream report if the pattern recurs after the bump.
- **SIDE QUESTS:** → docs/IDEAS.md — `incident-scan.mjs`'s run title comes from `display_title`,
  which for a `claude.yml`/postmaster run is the triggering issue/PR's own title, not a summary of
  the failure. That cost real time here (the two `Claude`-labeled incidents read, at a glance, like
  content bugs in specific research docs — "the shutdown read is off by one month" — and were only
  confirmed as the same turn-budget class after pulling job logs). Worth considering whether
  `incident-scan.mjs`'s printed line should include the failed step name (`error_max_turns` /
  `error_max_turns` / job name) alongside the display title, so the next unlearned-incident list is
  triageable without a log fetch.

---

### `ship open` verified green against a stale base; CI failed on the actual PR-merge state

- **SHA:** a386dd0   **DATE:** 2026-09-04   **STATUS:** closed
- **SIGNAL:** PR #1219's `verify` check failed in CI on `noExcessiveLinesPerFile`
  (`src/scripts/serve-dashboard.ts`, "302 lines, maximum 300") — a check `scripts/ship.sh open` had
  just run clean, locally, before the push. Detection lag: minutes (the CI webhook fired promptly),
  but the failure itself was avoidable at zero cost, which is the actual finding.
- **ROOT CAUSE:** the branch's merge-base with `main` was several commits stale (fetched once at
  session start, never refreshed before shipping). `main` had independently grown the same file
  close to its line cap while the branch was in flight; the branch's own small addition to that file
  tipped the ACTUAL PR-merge state over 300 lines, but the branch alone, on its stale base, stayed
  under. `ship open`'s existing `git fetch origin "$base"` (added the same day, for the commitlint
  check just above it) refreshes the remote-tracking ref, but nothing consumes that freshness for
  `npm run verify` itself — the verify step still runs against whatever files are checked out
  locally, not the merged-with-main state CI actually evaluates. "Verified locally" and "what CI
  checks" can silently diverge any time `main` moves during a session, on ANY check whose result
  depends on file content main also touched (a line cap, a duplicate export, a type that now
  conflicts) — not just this one instance.
- **PREVENTION:** gate, in `scripts/ship.sh`'s `cmd_open` — right where `merge_base` is already
  computed for the commitlint check, a new hard stop: if `origin/$base` is not an ancestor of HEAD
  (i.e. the branch is missing commits `main` already has), `ship open` refuses to verify or push at
  all, and prints the exact remedy (`git merge origin/$base --no-edit`, with the `--no-edit` reason
  spelled out — see the next lesson). This turns the whole class of "green locally, red in CI
  because CI tests the merged state" failures into a check caught in seconds, before a push, for
  zero LLM reasoning cost on every future PR. Doctrine line added alongside it in
  `.claude/skills/ship/SKILL.md` → *Mechanics & traps*, so a session that catches a branch up
  manually (mid CI-red triage, before ever calling `ship open`) reads the same rule.
- **SIDE QUESTS:** → docs/IDEAS.md — the same staleness class can silently corrupt other
  local-vs-CI-parity assumptions (dependency-graph/spec-gap/dead-code budget deltas, which this
  session also diffed by hand against a throwaway worktree to separate its own drift from
  pre-existing debt). Worth asking whether `npm run verify` itself, not just `ship open`, should
  warn when HEAD is behind its upstream tracking branch — `ship open` is the one path this repo's
  own sessions use to land a PR, but a session iterating without shipping yet (e.g. mid-review-fix
  loop) gets no such warning today.

---

### A hand-written merge-commit message fails commitlint's Conventional-Commit check

- **SHA:** aa47106   **DATE:** 2026-09-04   **STATUS:** closed
- **SIGNAL:** `git merge origin/main -m "merge origin/main into <branch>: ..."` (catching a PR
  branch up to `main` mid CI-red triage, the standard "Merge conflict" playbook step) was rejected
  by the commit-msg hook: `subject may not be empty`, `type may not be empty`. Immediate — caught
  before the commit landed, not after.
- **ROOT CAUSE:** commitlint enforces Conventional-Commit format (`type(scope): subject`) on every
  commit message by default, and only exempts messages matching its built-in ignore pattern for an
  actual git-generated merge commit (`^Merge branch|^Merge pull request…`, the text `git merge`
  writes itself when given no `-m`). A hand-written sentence describing the merge — plain English,
  no `type:` prefix — parses as neither a Conventional-Commit subject nor a recognized merge-commit
  shape, so it fails both checks at once. Nothing in `CLAUDE.md`, `docs/ENGINEERING.md`, or the ship
  skill said to use `--no-edit` here; the trap is only obvious in hindsight.
- **PREVENTION:** doctrine line, `.claude/skills/ship/SKILL.md` → *Mechanics & traps*: catching a
  branch up to `main` always uses `git merge origin/main --no-edit`, never a custom message. Folded
  into the same fix as the lesson above — the new stale-base guard's own error message prints this
  exact command, so the two lessons close together: the guard catches the staleness, its remedy text
  prevents this exact commitlint trap from recurring on the fix.
- **SIDE QUESTS:** none.

### A shipped workflow was silently un-invokable by name for ~55 minutes — its own follow-up PR broke it

- **SHA:** d43587c   **DATE:** 2026-09-04   **STATUS:** closed
- **SIGNAL:** `Workflow({name: "grind"})` answered `not found` (listing only `deep-research,
  symbol-sweep`) on the first real attempt to run the chore it had just been built and documented
  for, ~55 minutes after #1306 merged. No red run, no log line, no gate — `main` stayed green the
  whole time, so `incident-scan.mjs`'s eye (a failed run on `main`) could not see it. Detected only
  because a human-driven session tried to use the thing.
- **ROOT CAUSE:** the Workflow tool's registry parses each `.claude/workflows/*.js` script's
  `export const meta` STATICALLY, and its contract is strict — a pure literal, no `+`, template
  strings, identifiers, calls, or spreads (`workflow-authoring`: "The `meta` object must be a PURE
  LITERAL"). #1306 rewrote `whenToUse` as a `+`-concatenated string to keep lines short. A meta that
  breaks the rule doesn't error; the script silently drops out of the registry. Two things made
  the *diagnosis* expensive on top of the miss: the registry is built once per session, lazily at
  the first `Workflow` call, and never re-reads (proved with a probe — a fresh-named copy of the
  version that had registered at session start, dropped into the directory mid-session, never
  appeared), so three successive plausible meta fixes were unobservable; and the name path only
  says "not found", while `scriptPath` reads the file fresh and reports the real error. What else
  crosses this system: the slash-command index also parses the same meta (and *did* list `/grind`
  from the pre-#1306 file), the `/workflows` UI, and every other script in the directory —
  `symbol-sweep.js` was one lazy edit away from the same fate.
- **PREVENTION:** gate (#1331). `scripts/workflow-meta-scan.mjs` (acorn, parsing the harness's
  top-level-`await`/`return` dialect) walks every workflow's meta initializer and refuses any
  non-literal node, a meta that isn't the first statement, or a `name` ≠ filename;
  `tests/arch/workflow-meta.spec.ts` runs it against the real directory, BLOCKING (a dropped
  workflow is a broken contract, not debt to ratchet), and pins the scanner on seeded sources
  (concatenation, template, identifier, call, spread, order, name). `npm run workflow:meta` for
  hand use. Hardening: `acorn` had been reachable only as a transitive of `dependency-cruiser`;
  it is now a declared devDependency so the gate can't lose its parser to an unrelated upgrade.
  Doctrine: `docs/grind/README.md` → "If `Workflow({name})` says not found" records the
  registry's real behavior and the `scriptPath` escape hatch; `docs/research-teams/PLAYBOOK.md`
  banks the diagnostic lesson (before bisecting content, spend one probe establishing whether the
  observer re-reads at all).
- **SIDE QUESTS:** the same shape — a statically-parsed header whose failure mode is silent
  absence, not an error — describes `.claude/skills/*/SKILL.md` and `.claude/agents/*.md`
  frontmatter; logged to `docs/IDEAS.md` rather than built here.

### A follow-up push landed after auto-merge and re-created the branch with an orphan commit — twice in one night

- **SHA:** 66c9031   **DATE:** 2026-09-06   **STATUS:** closed
- **SIGNAL:** `git push` printed `[new branch]` for a branch that had been pushed minutes earlier
  (#1752's head), and a one-time REST read showed the PR already `closed · merged`. The commit
  (the expanded pattern ledger) was live on a re-created remote branch no PR tracked. The same
  shape recurred forty minutes later on #1758 with a one-row commit. Nothing was red; the only
  tell was the odd `[new branch]` line, easy to read past.
- **ROOT CAUSE:** the repo's own posture — auto-merge armed at open, squash on green, head branch
  deleted at merge — lands a small docs PR in under a minute, faster than a session finishes the
  next commit on the same branch. `git push` to a deleted upstream is not an error: git re-creates
  the ref. The session-harness rule ("develop on the designated branch") pulls toward reusing one
  branch name across sequential PRs, which is exactly the flow that hits this. Cost: two extra
  PRs (#1758, #1763) and a force-with-lease restart each time; no bad state on `main`.
- **PREVENTION:** guard, local, no API. `.husky/pre-push` now refuses a push when the branch's
  upstream points at its own remote ref and `git ls-remote --heads origin <branch>` is empty —
  the upstream was deleted, so its PR merged — and prints the restart recipe (`git fetch origin
  main && git checkout -B <branch> origin/main && git cherry-pick <sha>`, then a fresh PR). A
  first push (no upstream yet) and a branch restarted from `origin/main` (upstream is `main`)
  pass. Doctrine: a merged PR is finished; the next commit is a new PR from a fresh base, never a
  push to the old name.
- **SIDE QUESTS:** `scripts/ship.sh open` could print the PR's merge state at the end of `verify`
  when the branch already has a PR, so a stacked commit knows before pushing; logged to
  `docs/IDEAS.md` rather than built here.

### The Research calendar overflowed its rail and covered the stage — only after rotating a phone, never on a fresh load

- **SHA:** (this PR)   **DATE:** 2026-09-06   **STATUS:** closed
- **SIGNAL:** Eric, on a real phone: "regular mobile/tall mode looks fine. when turning phone
  sideways, the content of the left rail is covered by content on the body content." Screenshots
  showed the month calendar's later weeks and the filter-bar row occupying the same pixels — the
  calendar visually printed OVER "Show [lens] calls for…", the ledgers/studies cards, and the
  Day/Week/Month/Quarter row beneath it.
- **ROOT CAUSE:** `.eh-grid { grid-template-columns: repeat(7, 1fr) }` — a bare `1fr` track's
  floor is `minmax(auto, 1fr)`, i.e. its content's min-content width, not zero. `.eh-day` carries
  `aspect-ratio: 1` with no explicit width, so its "content width" is whatever the browser last
  resolved that aspect-ratio against. On a FRESH load at any width (confirmed by a sweep from
  390px to 932px) the grid resolves correctly first try — the bug never showed up in a static
  screenshot at any single width. It only appeared after a real resize with no reload: load
  portrait, scroll, then resize to a landscape width (Playwright `setViewportSize`, no navigation
  — the same thing a phone rotation does, and mobile browsers do not reset scroll or force a full
  layout invalidation on that resize). Measured live: `.eh-day`'s width stayed pinned at the
  portrait-era 40px (7×40 + 6×3 gap = 298px) instead of re-resolving to the rail's true
  248px-wide share (~32.8px), so the grid's own `scrollWidth` (298px) exceeded its 248px column
  and the overflow — visible, not clipped — bled rightward into the stage column. The interaction
  is specifically `aspect-ratio` + a `1fr` grid track under a resize with no reload; a normal
  width-only media-query bug would have shown on the very first static render, and it did not.
- **PREVENTION:** `minmax(0, 1fr)` on `.eh-grid`'s track and `min-width: 0` on `.eh-day` — both
  floor the column at zero, so there is no stale content-minimum left for a resize to hold onto.
  Verified by the same repro (load portrait, scroll, resize to landscape, no reload) at nine
  widths (667–932px, the real range of landscape phones) before and after: before, w900+ visibly
  overlapped; after, none did. No new gate: this is a narrow browser-quirk interaction (one
  `aspect-ratio` grid item, one resize-without-reload path) that a generic scan would either miss
  or false-positive on every ordinary `1fr` grid in the app; the fix carries its own explanatory
  comment in `event-horizon.css` as the landmine flag for the next `aspect-ratio` + grid pairing.
  **Addendum, same day:** "no gate" still holds, but the repro itself is now a reusable tool —
  `scripts/layout-resize-scan.mjs` (`npm run scan:layout-resize`) automates load → scroll → resize
  with no reload across every rail-bearing route and flags genuine unclipped overflow (excluding
  `overflow-x: auto`/`hidden`, which contain by design). Advisory, run periodically by hand, not
  wired into `verify` — Eric's call: catching this class "all the time" isn't worth the per-PR
  cost, but a tool to sweep for it periodically is (docs/COACHES.md → Special teams).
- **SIDE QUESTS:** none — `hero.css`'s `aspect-ratio: 21/9` sits on a fixed-width block, not a
  resizing grid track, so it doesn't share this failure mode; checked, not changed.

### #2024 went red in CI on `app-typecheck` after a green local `verify`

- **SHA:** n/a (fix on `package.json`)   **DATE:** 2026-09-08   **STATUS:** closed
- **SIGNAL:** PR #2024 passed local `npm run verify` (`run-p typecheck lint test`, root only) and
  still went red in CI's `verify` job on `app-typecheck`, within ~1 minute of push — one CI cycle
  spent on a check the local run never ran.
- **ROOT CAUSE:** `.github/workflows/pipeline.yml`'s `verify` job runs `npm run typecheck --prefix
  app` and `npm test --prefix app` in addition to the root's `typecheck lint test`, but root
  `package.json`'s `verify` script never called into `app/`. `scripts/ship.sh open` runs `npm run
  verify` and calls it "parity with CI" — the parity claim was false for anything the app package
  alone broke.
- **PREVENTION:** script — root `verify` is now `run-p typecheck lint test typecheck:app test:app`,
  with `typecheck:app` (`npm run typecheck --prefix app`) and `test:app` (`npm test --prefix app`)
  added as their own scripts, so it runs the same five checks CI's `verify` job runs. `ship.sh
  open` now refuses to push what CI would reject.
- **SIDE QUESTS:** none.

### The entire event-research lane went dark — every matrix leg failed identically, `claude-code-action@v1`'s floating tag moved to a broken release mid-session

- **SHA:** (this PR)   **DATE:** 2026-09-08   **STATUS:** closed
- **SIGNAL:** Eric asked why ~89 `[event-research]` receipt issues were piling up with zero pickup
  (#1923 among them) despite the pipeline looking otherwise healthy. Investigation first found a
  narrower gap (`flag-stall`'s audit was comment-only, #2221) — but a second pass, prompted by
  "wouldn't solving the root cause prevent this entire mess", pulled the actual run logs instead of
  reasoning from the workflow's own doc comments.
- **ROOT CAUSE:** two consecutive `workflow_dispatch(scan)` runs (run #2210 at 22:24, #2215 at
  22:29) failed **every single `research due events (...)` matrix leg** — not one event, all of
  them, ~14–25 per run — each in 9–12 seconds with the identical error: `ReferenceError: Claude
  Code native binary not found at /home/runner/.local/bin/claude ... errorClass:
  "executable_not_found", code: "ENOENT"`, immediately after the installer itself printed "✔
  Claude Code successfully installed!". Comparing resolved SHAs across runs: a run at 17:50 the
  same day (success) resolved the floating `anthropics/claude-code-action@v1` tag to SHA
  `9c5ddab2...` and installed **Claude Code v2.1.263** — worked fine. The 22:24/22:29 runs resolved
  the *same* `@v1` tag to a *different* SHA `0d0e0876...`, installing **v2.1.265** — a newer
  release whose install step regressed. The pipeline is entirely push-driven (a merged research PR
  is the only thing that re-triggers the next scan), so once every leg in a batch fails, zero PRs
  merge, zero pushes land, and the whole self-perpetuating chain goes silent — not "one stuck
  event," the entire lane, until something else pushes to `main` or a human manually re-dispatches.
- **PREVENTION:** all 6 `anthropics/claude-code-action@v1` call sites across
  `moneypenny-events.yml`, `moneypenny-repair.yml`, and `claude.yml` are now pinned to the last
  confirmed-good SHA (`9c5ddab2e6d17b83ea679153b31f1d5f023cf636`, v2.1.263) instead of the floating
  `v1` tag. A floating major-version tag on a third-party action is a supply-chain risk this repo
  had no defense against — any upstream release can silently break every session using it, with no
  warning and no revert path short of "notice the backlog and dig through run logs." Bumping
  forward again should happen deliberately (verify one matrix leg succeeds on the new SHA before
  repinning), never by letting the tag float again.
- **SIDE QUESTS:** #2221 (the `flag-stall` repair-dispatch gap) still ships — it's a genuine,
  independent gap (a single event's session dying for its own reason while the rest of the lane
  works fine) and remains the backstop for that rarer case; it just isn't the reason ~89 issues
  piled up at once. Whether the workflow's own "no cron, event-driven only" design (accepted
  residual: "a completely quiet repo checks nothing until the next merge or a manual scan
  dispatch") should grow a cheap self-check after a fully-failed batch is a separate, smaller
  question — logged to `docs/IDEAS.md` rather than built here, since this pin already removes the
  actual trigger for it.

---

### The self-healing repair lane never saw `build-events` matrix-leg failures — the re-dispatch step signed with `GITHUB_TOKEN`, so its own run's completion event was suppressed

- **SHA:** 04aec2c   **DATE:** 2026-09-06   **STATUS:** closed
- **SHA:** 02ae543   **DATE:** 2026-09-06   **STATUS:** closed
- **SHA:** b11b2aa   **DATE:** 2026-09-06   **STATUS:** closed
- **SHA:** 5d0457e   **DATE:** 2026-09-08   **STATUS:** closed
- **SHA:** 1c2c554   **DATE:** 2026-09-08   **STATUS:** closed
- **SHA:** 79c8f42   **DATE:** 2026-09-08   **STATUS:** closed
- **SHA:** e15fde9   **DATE:** 2026-09-08   **STATUS:** closed
- **SHA:** 5fe36af   **DATE:** 2026-09-08   **STATUS:** closed
- **SHA:** d7317ca   **DATE:** 2026-09-08   **STATUS:** closed
- **SHA:** b5e30d1   **DATE:** 2026-09-08   **STATUS:** closed
- **SHA:** ec4d11c   **DATE:** 2026-09-08   **STATUS:** closed
- **COVERS:** every "Moneypenny Events (event-research automation)" failure on `main` between the
  first of these and PR #2292 merging — the bug is still live (the fix is an open, held PR, not yet
  merged) and `incident-scan.mjs` picked up 6 more recurrences in the time it took to write this
  entry, growing the same never-assessed backlog from ~10 stuck events to 20+. Add the fix commit's
  own sha here once #2292 lands, per `incident-scan.mjs`'s `isLearned()` matching convention.
- **SIGNAL:** `ship.sh open`'s advisory `incident-scan` check, run on an unrelated PR, flagged 5
  unlearned "Moneypenny Events (event-research automation)" failures on `main` over 14 days —
  routed here rather than fixed inline since the failing branch's own work was unrelated. Pulling
  each commit's check-runs (not just `incident-scan`'s display-title echo, which says nothing about
  *why* a run failed) showed the same 8–10 far-future `never-assessed` calendar events
  (`fomc-2027-12-08`, `fhfa-hpi-2027-11-30`, `fhfa-hpi-2027-12-28`, `fomc-minutes-2027-11-17`,
  `fomc-blackout-start-2027-11-27`, `consumer-confidence-2027-12-22`,
  `sifma-bond-holiday-close-2027-10-11`, `vix-expiration-2027-10-20`, and others) failing their
  `research due events (…)` matrix leg on every single push, each with `claude-code-action`'s SDK
  reporting `subtype: success, is_error: true` after ~17 turns and ~$1.47 — a real, completed
  session that judged its own result a failure, not a crash or a timeout. Detection lag: at least
  the full 14-day window `incident-scan.mjs` covers, likely longer — nothing had ever surfaced these
  as a capsule issue, so there is no earlier data point to measure from.
- **ROOT CAUSE:** `claude-code-action@v1` rejects `push` as an event type, so `moneypenny-events.yml`
  re-fires itself as a `workflow_dispatch` on a push with due events (the "Re-dispatch for event
  research" step, `gh workflow run moneypenny-events.yml … -f command=scan`) and `build-events` only
  ever runs inside that re-dispatched run. That step signed the `gh workflow run` call with
  `secrets.GITHUB_TOKEN`. GitHub's infinite-loop guard — **events triggered by GITHUB_TOKEN do not
  start other workflow runs** — is the same mechanism this file's own header already documents
  twice (the `issues.opened` hop that never fired `claude.yml`, and the `pull_request.opened` hop
  that never fired `verify`), but it reaches one hop further than either: it also suppressed the
  **completion** (`workflow_run`) event of the run that GITHUB_TOKEN itself started. So
  `moneypenny-repair.yml`'s triage job — which exists specifically to file a capsule issue the
  moment a run fails on `main` — never once fired for a `build-events` matrix leg, for as long as
  the bug lived. Verified directly: for each of the 5 SHAs above, the actual failing
  `research due events (fhfa-hpi-…)` run's completion timestamp has no corresponding
  `moneypenny-repair.yml` run anywhere near it (checked ±30–60 min; the nearest real triage
  invocation is unrelated, a `push`-triggered `route`-job failure that correctly filed #1421). By
  contrast, every genuinely `push`-triggered failure on this same workflow (#1421, #1390, #1561) DID
  get a capsule filed — confirming the gap is specific to the GITHUB_TOKEN-signed re-dispatch path,
  not the repair lane in general. **What else crosses this system:** any future step that mints its
  own `gh workflow run`/`gh pr merge`/similar call under `secrets.GITHUB_TOKEN` inherits the same
  blind spot — the loop guard doesn't just hide the token's direct writes, it hides everything
  downstream of the run that write started, including that run's own outcome.
- **PREVENTION:** gate/script, PR #2292 (held for Eric — `.github/workflows/**` never auto-merges).
  The re-dispatch step now signs with `steps.app-token.outputs.token` (already minted earlier in the
  same `route` job for every other write in this file), the same fix already applied to every
  PR-opening step for the identical underlying mechanism. This does not fix why these specific
  events return `is_error: true` — that diagnosis becomes possible for the first time once the
  capsule issue the repair lane files carries the actual log tail; before this fix, nobody could
  even see that these events were failing at all.
- **SIDE QUESTS:** → docs/IDEAS.md — (a) `event-scan.mjs --due` has no circuit breaker: an event
  that fails every research attempt gets re-attempted on every single push, forever, at real API
  cost (~$1.47 × every push × ~8 stuck events, sustained for days) with no backoff or
  escalation-after-N-failures; (b) #2221 (open PR, `flag-stall` repair-dispatch) is a related but
  independent detection path — it fires on a receipt *issue* sitting quiet 2+ days, via a direct
  `workflow_dispatch` call rather than a `workflow_run` listener, so it does not inherit this bug —
  but it is a slower backstop (days) for exactly this shape of failure, not a substitute for the
  fast path this entry restores; (c) worth an audit of every other `gh workflow run` / `gh api -X
  POST .../merges` call anywhere in `scripts/moneypenny/*.mjs` for the same
  GITHUB_TOKEN-vs-App-token question, now that the mechanism is confirmed to reach past the
  immediate write.

### `max-parallel: 4` was a guess with a safety margin, not a measured ceiling — and the 2026-09-05 incident it cites is a different failure class than the 2026-09-08 one, not the same bug twice

- **SHA:** (this PR)   **DATE:** 2026-09-09   **STATUS:** closed
- **SIGNAL:** Eric, on hearing "4 parallel, 15-20 min each ≈ 12-16 events/hour": "something feels
  wrong" — then, on the proposal to raise it, a sharper question: is the 2026-09-05 burst incident
  actually the same `claude-code-action` install-crash class just fixed (this doc, the entry above),
  meaning the whole throttle was built to work around a phantom problem?
- **ROOT CAUSE:** (of the confusion) the 2026-09-05 entry above was written blind — its own text
  says "the action hides the refusal text" — so its ROOT CAUSE line inferred "the shape of a
  refused first call (rate-limit or capacity)" without ever seeing the actual result payload.
  Re-pulling the raw logs for that incident's own covering SHAs (77a71ca, 8d12068, aaa0b3d,
  a9fbb66, d7e545a, c2662e4) with the same technique that found 2026-09-08's cause settles it:
  the two incidents are **not** the same bug. 2026-09-08 fails at spawn — `ReferenceError: Claude
  Code native binary not found` — before the CLI subprocess ever reports back, because the install
  step itself regressed. 2026-09-05's failing legs print `"Claude Code initialized"` cleanly (CLI
  v2.1.261, a normal install), then 469ms later the CLI's own structured result comes back
  `{"type":"result","subtype":"success","is_error":true,"duration_ms":469,"num_turns":1,
  "total_cost_usd":0,"modelUsage":{}}` — zero tokens processed, no completion, no error text
  (the action's own log: "Running Claude Code via SDK (full output hidden for security)... enable
  `show_full_output: true` for full output"). A clean init followed by an instant, zero-usage,
  unexplained reject is the signature of an upstream rejection at the first API call (rate-limit or
  capacity), not a crash in this repo's control. So `max-parallel` is guarding a real constraint —
  but the value itself (4) was chosen as "far under the 16 that broke," never as a measured safe
  ceiling; nothing between 4 and 16 concurrent sessions has ever been tried.
- **PREVENTION:** two changes, together, in `moneypenny-events.yml`'s `build-events` job. (1)
  `max-parallel` raised 4 → 8 — a bounded step toward the untested middle, not a jump to the
  known-bad 16, chosen because the repo's own research volume is expected to keep growing and the
  4-wide throttle was costing real hours against a number nobody derived. (2) A failure-only step
  that `cat`s the CLI's own fixed-path result file (`/home/runner/work/_temp/claude-execution-output.json`)
  into the job log — closes the exact gap that turned 2026-09-05 into an inferred-not-confirmed
  diagnosis. Deliberately not `show_full_output: true` (dumps the whole conversation transcript,
  the thing the action's own security note is about) — just the terminal result envelope. If a
  future batch shows the same is_error/zero-`modelUsage` signature at 8-wide, that step names it
  immediately instead of requiring another hours-long log dig, and the number drops back to 4 (never
  higher without new data).
- **SIDE QUESTS:** none — this closes the "action swallows the refusal text" side quest banked
  2026-09-06 (never actually filed to `docs/IDEAS.md`, only pointed to from the lesson entry —
  built directly instead of parking it twice).

### `/api/wire`'s page cap is a budget shared across every participant, not a per-user limit — nobody ran that arithmetic
- **SHA:** n/a   **DATE:** 2026-09-17   **STATUS:** closed
- **SIGNAL:** Eric on the Activity page: "I only see activity for trades that took place today. why aren't trades from the past few weeks showing up?" — eight days after the cause merged, caught by a member, not a gate.
- **ROOT CAUSE:** `/api/wire` (`src/server/wire-routes.ts`) pages the trade feed at `DEFAULT_PAGE_SIZE = 30` (`src/server/pagination.ts`, PR #2329/issue #2287), newest-first, across ALL participants combined. That PR's own body says outright: "No frontend 'load more' UI wired in this PR... a consumer can start using the cursor whenever it's built (PR 6 is the natural next place)." PR 6 (#2355), merged 30 minutes later against the same plan issue, built a different feature (reasoning/vitals) instead. The parent plan issue (#2287) never grew an EARS criterion for "a member can see a trade older than page one" — only for the server contract (`WHEN a paginated endpoint is queried with no per_page, it SHALL return at most 30 rows`). The deferral lived only as a sentence in a merged PR body with no checkbox anywhere to keep it visible, so it had nowhere to stay open and simply vanished. `app/src/live/wire.ts`'s `fetchWire` called `/api/wire` once and never read the `Link: rel="next"` header; no "load more" control existed anywhere in the app.
  Eric's own correction mid-fix sharpens this past "no consumer exists": the cap is a **shared budget divided across a growing number of participants**, not a per-user limit — the design never ran the arithmetic (1 user × 31 trades, or 5 users × 6 trades each, both exhaust it) that would have caught this at review time, with zero real trading activity required. "Volume" was the wrong frame; "how many entities share this one fixed number" is the right one.
- **PREVENTION:** two layers, per the doctrine ranking.
  1. **Gate** — `tests/arch/pagination-consumer.spec.ts`: fails if `src/server/pagination.ts`'s contract (`nextLinkHeader`/`paginateDesc`) is in use server-side but no `app/src` file reads `nextCursor`/`rel="next"` anywhere. Catches the specific failure that just happened (a growing pagination contract with zero client consumers) for any future paginated feed, not just this one.
  2. **Doctrine line** — `docs/ENGINEERING.md`, EARS section: an EARS criterion that introduces a cap/limit/page size shared across a growing set of entities (participants, personas, symbols, …) must state the per-entity arithmetic in the same breath — a design-review habit a mechanical gate can't enforce, since it can't know whether the number chosen was ever actually checked against plausible N.
  3. **The bug itself** — `app/src/live/wire.ts`/`app/src/routes/activity.tsx`: `fetchWire` now parses the `Link` header into `nextCursor`, and the Activity feed's Trading-activity section has a "Load older trades" control that walks the cursor back, accumulating older pages client-side.
- **SIDE QUESTS:** the desk's `/activity` and `/decisions` feeds share the identical unconsumed-cursor gap (`app/src/live/desk.ts`) — not fixed here (out of this incident's scope), logged → `docs/IDEAS.md`.

### A wake-reply rule written in prose was skipped at generation time — no gate exists for "does this reply add anything"

- **SHA:** n/a   **DATE:** 2026-09-17   **STATUS:** closed
- **SIGNAL:** Eric, after a PR-merge confirmation reply restated what the merge notification itself
  already said: "Asking me to unsubscribe to merged prs. In what scenario would i give a fuck? I
  expect a singular ask, to update config so I'm never bothered with these types of requests." Then,
  when the offered fix was only a promise to apply the existing rule going forward: "The tldr; is
  'my bad' with no corrective action.. meaning the same lapse in judgement in the future is
  guaranteed?"
- **ROOT CAUSE:** `CLAUDE.md` already states the exact rule on point — "a wake with nothing new to
  report earns silence (re-arm the check-in), not a recap" — written days before this incident and
  loaded into every session's context. It was skipped anyway, because nothing in the harness
  enforces it. A hook can gate a tool call (PreToolUse/PostToolUse) or a session-lifecycle event
  (Stop, SessionStart), but there is no hook surface over the CONTENT of an assistant's own free-text
  reply before it reaches the user. So "is this message worth sending" lives entirely as prose,
  re-derived from scratch at every wake, with a nonzero failure rate on every occurrence and no
  structural backstop. **What else crosses this system:** every other prose-only judgment rule in
  `CLAUDE.md`/Orient shares this exact vulnerability — the interrogate-before-comply step, the
  report-at-altitude doctrine, even the "never restate what the notification already said" line
  itself — each is a rule a model can silently skip under momentum, with nothing catching the skip.
- **PREVENTION:** two layers, deliberately unequal in strength — the honest ranking, not the
  aspirational one.
  1. **Gate (partial)** — `agentPushNotifEnabled: false` in `~/.claude/settings.json` (this
     session). Does NOT stop the underlying behavior (generating an unneeded reply) — no such gate
     exists in this harness today — but does mechanically stop the harm Eric actually named: a push
     landing on his device for a zero-information message. Full-stop for that one channel, zero
     judgment involved on every future occurrence.
  2. **Doctrine line — deliberately NOT rewritten.** The existing `CLAUDE.md` rule was already
     correct and specific; restating it again would repeat the exact mistake this entry documents (a
     prose fix for a prose-failure class). The honest prevention available today is tier-1 partial
     (the push channel above) plus this ledger entry — not a stronger doctrine line, because the
     evidence from this incident is that more prose does not close this class of gap.
- **SIDE QUESTS:** → `docs/IDEAS.md` — (a) whether a `MessageDisplay` hook (present in the harness's
  hook-event enum, but only a `command`-type hook today, not `prompt`/`agent`) could be extended to
  support a cheap LLM classifier gating "does this reply add anything" before display — the actual
  tier-1 fix for the general class, not buildable inside this repo, worth raising as a capability
  request; (b) an audit of `CLAUDE.md`/`orient.md` for every other prose-only judgment rule with no
  gate behind it, ranked by consequence if skipped — the interrogate-before-comply step is the most
  consequential candidate.

### A blind-replay eval design leaked hindsight through the search tool, not the corpus file it guarded against

- **SHA:** n/a   **DATE:** 2026-09-18   **STATUS:** closed
- **SIGNAL:** Caught by the eval itself, not by a human or a gate — one of four pilot replay agents
  (#3264 slice 1, the Haiku/Sonnet adequacy eval named in #2946's plan) self-disclosed mid-report
  that its WebSearch results surfaced the real outcome of the historical event it was supposed to be
  blind-assessing. A second, parallel replay of a different event showed the same hindsight-shaped
  framing without volunteering it.
- **ROOT CAUSE:** the replay protocol correctly forbade reading this repo's own corpus file for the
  sampled event (the one place the banked verdict literally lives), but every sampled event is, by
  construction, in the past relative to today — the eval can only draw ground truth from events
  already closed out. Live WebSearch does not respect that boundary: a query about a historical
  macro print routinely surfaces the actual print result and its aftermath, information no real
  initial assessment (dispatched *before* the event) could ever have had. The design guarded the one
  leak path that was obvious (our own file) and missed the one that was structural (the open web
  itself knowing what happened). Effect: every stance-match score the pilot produced is inflated —
  it measured "reasonable judgment with hindsight-adjacent search results available," an easier task
  than the one #2946's S5 spec actually asked for.
- **PREVENTION:** two layers.
  1. **Gate (partial)** — `docs/grind/haiku-eval-replay.instructions.md` now requires a
     `CONTAMINATION_NOTE` field on every replay report: the agent must say plainly whether search
     surfaced outcome-adjacent information, even when uncertain, rather than leaving disclosure to
     chance. This is the mechanism that would have caught the second (non-disclosing) replay's leak
     immediately instead of it passing as a clean result. Does not fix the underlying leak — only
     makes it visible every time, which is what let this incident close in one pilot instead of
     silently inflating the full 30-event batch.
  2. **Doctrine line (this file's own instructions.md)** — the chore file's "Known open problem"
     section blocks scaling to the full batch until a real fix lands: either constrain WebSearch to
     a pre-event date cutoff, or switch from historical replay to prospective testing against newly
     dispatched live events (no hindsight to leak by construction). Neither chosen yet — tracked on
     #3264, not resolved here.
- **SIDE QUESTS:** none — the general lesson (a tool's own knowledge boundary can leak past a
  content-access restriction that looks complete) is banked here for any future eval design in this
  repo that tries to test a model blind to an outcome using a search tool that already knows it.

### 21 "Moneypenny Events" failures on `main` shared one display name and hid five distinct root causes

- **SHA:** 711c8ec   **DATE:** 2026-09-11   **STATUS:** closed
- **SHA:** a0e0f2e   **DATE:** 2026-09-11   **STATUS:** closed
- **SHA:** bc38160   **DATE:** 2026-09-13   **STATUS:** closed
- **SHA:** 33def2f   **DATE:** 2026-09-13   **STATUS:** closed
- **COVERS:** the weekly-quota-exhaustion cluster only (see ROOT CAUSE) — the other 17 unlearned
  shas in this window are two *different* root causes, split into the two entries immediately below
  this one so each keeps its own COVERS list rather than one entry claiming all 21.
- **SIGNAL:** `ship.sh open`'s advisory `incident-scan` check flagged 21 unlearned "Moneypenny
  Events (event-research automation)" failures over 14 days while landing an unrelated PR (#3300).
  `incident-scan`'s own display only ever echoes the workflow's run name, never the failing job's
  error — every one of the 21 looked identical from that output alone. Pulling actual job logs via
  the GitHub Actions REST API (not the MCP `actions_list`/`get_job_logs` tools, which round-trip
  full run/job payloads too large to read in one call at this run volume — REST + a local `jq`
  parse was the cheap path) found four more root causes than the SIGNAL line let on.
- **ROOT CAUSE:** the research lane's self-feeding volume growth (#2946: 446 calendar events, 338
  initial-research sessions in 7 days) burned a full weekly Claude usage quota by 2026-09-11 —
  every "research due events" job in the 09-11/09-13 runs failed identically with `"You've hit your
  weekly limit"`. Verified directly: run `34632506013` (711c8ec) had 27/27 failed jobs each ending
  in that exact rate-limit message; run for `bc38160` showed the same signature on inspection.
- **PREVENTION:** already shipped, before this retro ran. #2946's hardening — dispatch ceiling
  (#2962), research horizon (#2971), Sonnet model tier, spend-based circuit breaker
  (#3158/#3207/#3209/#3245) — landed 2026-09-15 through 09-17 and dropped remaining-life pulses from
  5,375 to 2,320 with a per-tick cap of 6 sessions (confirmed on #3264: ~$1.13/session on Sonnet vs.
  ~$2.90 Opus baseline, across 4 live sessions post-hardening). No further work needed for this
  specific cause; these 4 shas were simply never retro'd after the fix landed, which is the actual
  gap this entry closes.
- **SIDE QUESTS:** none beyond what's captured in the next two entries, which this same
  investigation surfaced.

### The just-shipped rate-limit fix's own circuit breaker crashes reading a large prior run's log, plus two more shell steps break at the same growing volume

- **SHA:** 8d47faf   **DATE:** 2026-09-17   **STATUS:** closed
- **SHA:** 5a6b5b7   **DATE:** 2026-09-17   **STATUS:** closed
- **SHA:** 2389414   **DATE:** 2026-09-16   **STATUS:** closed
- **SHA:** b9c6b37   **DATE:** 2026-09-15   **STATUS:** closed
- **SHA:** ff55c45   **DATE:** 2026-09-16   **STATUS:** closed
- **SHA:** 6e53a31   **DATE:** 2026-09-17   **STATUS:** closed
- **COVERS:** 14e4285 44436e8 fc46824 e718574 c8c8cac d996e17 6bd3059 6bc5549 2e3d141 — same
  "research due events" small-batch job-failure shape (3–9 jobs, not the 20–55 of the rate-limit
  cluster above) as the two confirmed `ff55c45`/`6e53a31` instances of cause 2 below; bucketed by
  shape rather than individually log-checked for every one — flagged in #3307 as worth one more
  spot-check before treating that inference as certain, not re-litigated here.
- **SIGNAL:** same `incident-scan` sweep as the entry above; these 15 shas are NOT the rate-limit
  cause — three separate exit codes (126, 5, 1) surfaced once actual job logs were pulled instead of
  reading the run-name-only summary.
- **ROOT CAUSE:** three independent shell steps in `moneypenny-events.yml` assumed bounded size and
  broke as the same volume growth #2946 measured kept climbing — none had been connected to #2946
  or to each other before this retro:
  1. **`Argument list too long` (exit 126, `b9c6b37`).** The due-events filter passes `$DUE` and
     `$HEADS` as `node -e '...' "$DUE" "$HEADS"` argv, which exceeded the OS `ARG_MAX` once the
     calendar's serialized JSON grew past ~450 events.
  2. **`jq: Cannot index array with string "total_cost_usd"` (exit 5, `ff55c45`, `6e53a31`).** The
     per-event cost-reporting step assumes `claude-execution-output.json` is always a single object;
     for some runs it's an array, and the crash fails an already-completed research session's job
     red over what is only telemetry.
  3. **`spawnSync gh ENOBUFS` (exit 1, `8d47faf`, `5a6b5b7`, `2389414`).** The spend-based circuit
     breaker #2946's own hardening just shipped reads a *prior* run's full log via `spawnSync gh` to
     total spend before dispatching. When that prior run is itself large — confirmed in all three
     instances, each one was reading the log of the run immediately before it, including the
     rate-limit cluster's own 27-job runs — the default `spawnSync` stdout buffer overflows. The
     breaker correctly fails closed (refuses to dispatch rather than dispatching blind, the right
     safety call) but reports the tick as a failed CI run instead of a clean no-op, which is what
     put it in this ledger at all: **the fix for cause A above is what's causing part of cause B.**
  All three are the same growth curve (#2946's 446 events / 338 sessions-a-week) hitting mechanical
  assumptions — argv length, subprocess buffer size, output JSON shape — that nobody had load-tested,
  rather than the cost problem #2946 framed it as.
- **PREVENTION:** not yet fixed — filed as
  [#3307](https://github.com/ejclark/skynet-capital/issues/3307) with a fix named per cause (stdin
  instead of argv; guard the jq call against non-object shape; raise `spawnSync`'s `maxBuffer` or
  switch to the Actions usage API for spend totals). Recording the lesson now rather than holding
  this entry open until #3307 lands — the SIGNAL/ROOT CAUSE this ledger exists to preserve doesn't
  need to wait on the fix; add the fix commit's own sha here once #3307 lands, per
  `incident-scan.mjs`'s `isLearned()` matching convention.
- **SIDE QUESTS:** logged on #3307 rather than here — the general pattern ("a shell step in this
  workflow captures growing subprocess output/argv with no size bound") is worth a grep across
  `moneypenny-events.yml`'s other steps for a fourth instance nobody has hit yet, tagged
  `_(src: Claude · while: retro on 21 unlearned incidents)_` in `docs/IDEAS.md` if that sweep isn't
  done as part of #3307 itself.

### Receipt-close GraphQL failures in the same window are a third, already-tracked cause — not re-diagnosed here

- **SHA:** 5e39acf   **DATE:** 2026-09-18   **STATUS:** closed
- **SHA:** 65592c6   **DATE:** 2026-09-18   **STATUS:** closed
- **SIGNAL:** same `incident-scan` sweep; both shas' failing job was `route`, and both logs showed
  `##[error]close-receipt #<N> failed — GraphQL: Could not close the issue. (closeIssue)` against a
  *different* receipt each time, inside an otherwise-successful batch of 15-20 closes per tick.
- **ROOT CAUSE:** already filed and diagnosed on
  [#3271](https://github.com/ejclark/skynet-capital/issues/3271) ("Moneypenny never closes a receipt
  whose event left the due pool") — not re-derived here, just confirmed these two specific shas are
  instances of that same bug rather than a new one.
- **PREVENTION:** tracked on #3271, not yet fixed. Add the fix commit's own sha here once it lands.
- **SIDE QUESTS:** none — the point of this entry is narrowly to stop these two shas from reading as
  an unexplained mystery in `incident-scan`'s output; #3271 already owns the actual fix.

### A "free-standing state, replace in place" design choice for one ledger field produced a 19-PR conflict backlog — the first fix only rate-limited it

- **SHA:** n/a (a 19-PR backlog, not a single failing run)   **DATE:** 2026-09-19   **STATUS:** closed
- **RECURS:** Three merge-side fixes in one day could not stop research PRs conflicting — the shared file was the bug, not the merge
- **SIGNAL:** Eric: "there is a lot of research related prs that have conflicts. the conflicts
  feels like the same structural/systemic problem that we've called out that remains unaddressed."
  19 of 23 open PRs carried `conflict-flagged` + `needs-eric` — 17 the bot's "deterministic screen"
  commits, 2 duplicate independent fixes of an already-merged cost-meter bug.
- **ROOT CAUSE:** two layers, mechanical and behavioral. Mechanical — every screened event's ledger doc carries a
  `**Last assessed:**` + `<!-- probe-ref: {...} -->` pair, deliberately designed (the open-question
  comment above `PRICE_MOVE_THRESHOLD` in `event-material-decide.mjs`) as "free-standing state...
  REPLACED in place on every pulse... unlike the assessment ledger table, which stays strictly
  append-only." That argument weighed the sidecar-sync cost of a separate JSON file and never
  weighed the git cost of the in-place choice: every merge to `main` re-triggers the research
  workflow (issue #724's design), so two screens racing the same still-due event both rewrote the
  identical line — a genuine same-logic conflict, not a false positive, which is why the
  conflict-repair lane correctly refused to auto-resolve any of them.

  Behavioral — the deeper layer, from Eric's follow-up pushback. The first fix shipped
  ([#3328](https://github.com/ejclark/skynet-capital/pull/3328)/[#3329](https://github.com/ejclark/skynet-capital/pull/3329))
  added a pre-flight guard that skips opening a second screen PR while one is already open. Eric,
  immediately: "3329 looks like it simply avoids the problem" — and, on being shown the append-only
  redesign, connected it explicitly to the standing "recurring blessing-ask is a scaling failure"
  doctrine in `CLAUDE.md`: "It's alarming this type of low level failure occurred given I recently
  added instructions aimed at ensuring our ability to scale." The guard was a correct, cheap,
  legitimate throughput optimization — but it rate-limits the collision rather than making it
  impossible, which is exactly the "propose the one-time fix, don't keep asking" failure mode that
  doctrine names: a mutex around a mutable-state race still leaves the race in the architecture for
  the next volume spike to find.
- **PREVENTION:** `applyScreen` (`scripts/event-material-decide.mjs`) now APPENDS a fresh
  `**Last assessed:**` + probe-ref pair at the true end of the file on every screen, instead of
  rewriting the existing one — the same append-only convention the ledger table already used.
  `parseLedgerHeader` and `event-scan.mjs`'s `loadLedgers` both take the LAST such pair in the file
  (`matchAll(...).at(-1)`), so an unscreened doc still resolves off its original header and a
  screened one resolves off its newest trailing block. `research-lint.mjs`'s blocked-source check
  gets the same last-occurrence fix. `.github/prompts/event-research.md` (a full research session's
  own instructions) is updated to append rather than rewrite too, closing the same hole on that
  path. Two concurrent screens for the same event are now a pair of disjoint git additions — the
  case the conflict-repair lane already auto-resolves — rather than a same-logic conflict, which
  makes the collision structurally impossible rather than merely rate-limited. The #3328/#3329
  guard stays in place as a minor throughput optimization (skips a redundant duplicate PR/API call)
  but is no longer load-bearing for correctness.
- **SIDE QUESTS:** none logged — the fix was scoped and landed in the same pass once the deeper
  root cause was named.

### A fourth `gh run view --log` timeout is the same already-tracked circuit-breaker fragility as #3307's cause 3 — not re-diagnosed here

- **SHA:** b4dbb23   **DATE:** 2026-09-19   **STATUS:** closed
- **RECURS:** The just-shipped rate-limit fix's own circuit breaker crashes reading a large prior run's log, plus two more shell steps break at the same growing volume
- **SIGNAL:** `route` job failed on run 35415921799 (push): `dial tcp 140.82.114.22:443: i/o
  timeout` fetching a prior run's log via `gh run view --log`, so `circuit breaker machinery
  failed... refusing to dispatch with an incomplete spend total.`
- **ROOT CAUSE:** same fragility as #3307's cause 3 (`docs/LESSONS.md`, "The just-shipped
  rate-limit fix's own circuit breaker crashes reading a large prior run's log") — the breaker's
  fetch of a prior run's full log has no bound on failure mode; that entry saw a buffer overflow,
  this one a network timeout, both from the same unhardened call. The breaker's fail-closed response
  is correct (it refused to dispatch blind rather than guessing); the unlearned-incident flag is the
  job reading red over it, not a new defect.
- **PREVENTION:** tracked on #3307, not yet fixed — not re-filed. Add this sha to #3307's own fix
  commit once it lands, same as the other confirmed instances there.
- **SIDE QUESTS:** none — narrowly confirming this sha is another instance of #3307, not deriving a
  new cause.

### A turn-closing "say the word" re-asked permission for already-`ready`, fork-free work — third confirmed instance of the ungated-prose-rule class

- **SHA:** n/a   **DATE:** 2026-09-22   **STATUS:** closed
- **RECURS:** A wake-reply rule written in prose was skipped at generation time — no gate exists for "does this reply add anything"
- **SIGNAL:** Eric, one turn after Claude closed a report on shipped/merged slice 1 of plan #3543
  with "say the word when you want the next one, or let it sit as banked work": "Why do you need my
  blessing? I ask so u can codify removal of the impediment you continue to add." Detection lag: one
  turn, effectively zero — the signal was never the problem here, the recurrence is.
- **ROOT CAUSE:** #3543 was self-labeled `ready` with settled forks, and Eric had already confirmed
  in the same conversation that no design consideration needed his input — `CLAUDE.md`'s "the
  blessing cadence is standing... re-asking 'should I continue?' on work already inside the envelope
  is the same scaling failure as a recurring blessing-ask" rule applied cleanly and was even quoted
  verbatim by Claude earlier in the same session while deciding to file the plan. It was violated
  anyway at the next turn boundary. This is the same mechanism the 2026-09-17 wake-reply entry
  already diagnosed: "a wake with nothing new to report earns silence" was also already-correct,
  already-loaded prose that got skipped under momentum, because — confirmed again here, not
  re-derived — this harness has no hook surface over the CONTENT of an assistant's free-text reply
  before display (only tool-call and session-lifecycle hooks exist). The one thing genuinely new
  this time: the proximate, every-turn-loaded rule that actually governs a turn's last sentence
  (Orient's "End with one doable next step") didn't even name the blessing-ask failure mode — the
  substantively correct rule lived in `CLAUDE.md`, a document further from the exact point of
  failure (the literal closing sentence) than the response-shape rule that fires on every turn.
- **PREVENTION:** honest ranking, per the 2026-09-17 entry's own finding that more prose does not
  close this class of gap on its own —
  1. **Gate: still none available.** Same harness limitation as 2026-09-17; not re-investigated,
     just reconfirmed. The real tier-1 fix remains the `MessageDisplay` prompt-type hook capability
     request already logged in `docs/IDEAS.md` (2026-09-17) — unbuilt, not this repo's to build.
  2. **Doctrine line (tier 2, known-partial).** `.claude/output-styles/orient.md`'s "End with one
     doable next step" bullet now names the concrete phrasing tell ("say the word," "let me know if
     you'd like," "want me to proceed with X?") and requires the next step be stated as taken, not
     solicited — with an explicit carve-out for a genuine taste fork, the irreversible class, or
     real ambiguity. Unlike the 2026-09-17 case, this rule was genuinely under-specified (it never
     named the blessing-ask risk at all), so sharpening it closes a real gap rather than repeating
     an already-adequate rule — but it is explicitly logged here as carrying the same nonzero
     failure rate as any prose-only rule, not oversold as a fix.
- **SIDE QUESTS:** none new — this incident is a third confirming data point for two items already
  in `docs/IDEAS.md` (2026-09-17): the `MessageDisplay` hook capability request, and "audit every
  prose-only judgment rule in `CLAUDE.md`/orient.md for whether it has a gate behind it." Three
  independent instances now (wake-reply restating, the #3328/#3329 collision mutex, this one) is
  enough evidence to treat that audit as due, not merely worth doing eventually.

### `ship open --hold` never held a PR that went green — the arm job read labels from the `opened` event, before the label existed

- **SHA:** eec5067 (#3735)   **DATE:** 2026-09-25   **STATUS:** closed
- **SIGNAL:** a push of review fixes to #3735's branch was rejected ("cannot lock ref … unable to
  resolve reference") because the branch was gone: `skynet-envoy[bot]` had squash-merged #3735 at
  21:25 while it still carried `hold-merge` — before its independent correctness review reported
  two false member-facing statements. Detection lag: ~3 minutes (merge → rejected push). Cost: the
  review fixes landed as a second PR (#3736), and `main` carried the false copy for ~15 minutes
  with no UI consumer yet — low stakes this time, but it is the same mechanism that would land a
  held protected-path or taste-fork PR unreviewed.
- **ROOT CAUSE:** `pipeline.yml`'s `arm-auto-merge` job gates on
  `!contains(github.event.pull_request.labels.*.name, 'hold-merge')` — the labels in the
  triggering EVENT's payload, a snapshot. `scripts/ship.sh` opened held PRs READY and applied
  `hold-merge` in a second call a moment later, so the `opened` event never carried the label and
  the job armed every held PR that went green. `--hold` had been a no-op against a green PR since
  the label was introduced (#1343); earlier held PRs in this session (#3730, #3731, #3734) only
  "held" because their review fixes were pushed before CI finished on the first commit.
- **PREVENTION:**
  1. **Fix (not protected, shipped):** `ship.sh open --hold` opens as a DRAFT (the arm job skips
     drafts), applies `hold-merge`, then promotes via `markPullRequestReadyForReview` — the
     `ready_for_review` event now carries the label, so the job skips it and `verify` runs on it. If
     the label call fails the PR is left a draft (safe and visible) rather than promoted unheld.
     Pinned by `tests/arch/ship.spec.ts` → "ship open --hold — the label is on before the PR is
     ever ready".
  2. **Belt and braces (protected, Eric's merge):** the arm job should re-read the PR's LIVE labels
     before arming instead of trusting the event payload. Boarded as platter #3738.
  3. **The fix's own first use found its gap (same day):** the platter's `--hold` labelled #3738
     and then stranded it as a draft — a Claude Code cloud session's proxy refuses GraphQL and
     serves draft→ready at `POST /pulls/{n}/ccr/ready_for_review` instead, and the closing line
     still printed "ready for review". `promote_ready` now tries GraphQL, falls back to that route,
     and succeeds only on GitHub's own `draft:false`; a failure prints "still a DRAFT". Caught
     because the process shipped before the work it protects — the platter was its first test.
- **SIDE QUESTS:** checked — no other workflow gate reads `github.event.pull_request.labels`.
  Closed 2026-09-26: `ship.sh automerge` was GraphQL-only too, so from a cloud session it could
  only fail; it now falls back to the session's `PUT /pulls/{n}/ccr/auto_merge` route before
  refusing, and the existing read-back still judges the arm.

### Three PRs merged mid-integration-tests — `/ship` told every session to arm auto-merge the moment a PR opened

- **SHA:** (this PR)   **DATE:** 2026-09-30   **STATUS:** closed — `integration tests` is a required
  check on `main` (`isRequired: true` on #4663's head, read 2026-10-05, #4211)
- **SIGNAL:** Eric, looking at #4158's pipeline mid-run: "I take it integration tests don't really
  matter?" — then: "If a quality gate matters, you'd enforce it." #4151, #4155 and #4158 had each
  merged ~2–3 minutes after opening, on `verify` alone, while `integration tests` was still running.
  #4151's and #4155's runs ended red (6 screenshot mismatches, runs 36666883548 and 36668165417).
  Detection lag: ~50 minutes, and only because Eric looked. Cost this time: none — the red was
  stale baselines from another session's #4143, re-baselined by #4157 — but the mechanism would
  have landed a real regression the same way.
- **ROOT CAUSE:** two mouths. (1) Branch protection requires only `verify`, and native auto-merge
  waits on required checks only (#4094 item 1). (2) Ours: `/ship` and `ship.sh open` told the
  session to make "one `enable_pr_auto_merge` call" right after opening. `pipeline.yml`'s own
  `arm auto-merge` job already waits for `verify` AND `e2e` — arming by hand pre-empted the one
  gate we had. The session also shipped on local `npm run verify`, which has no Playwright step.
- **PREVENTION:**
  1. **Fix (not protected, this PR):** `ship open` runs `npm run test:e2e` locally on a non-docs diff
     and refuses to push on red — only when the pinned Chromium build is on disk (its first run found
     a cloud session has build 1194 against the pinned 1234, which would be false-red, so there it
     prints that CI is the gate instead); it no longer tells anyone to arm. `ship automerge` (the fallback
     for a PR the pipeline job can't reach) refuses unless the head's `integration tests` run
     passed or was skipped. The skill, CLAUDE.md, CONTRIBUTING, COACHES, retro and dep-warden stop
     saying "arm". Pinned by `tests/arch/ship.spec.ts` → "ship — integration tests gate every merge
     path".
  2. **The hard stop (Eric's, governance):** add `integration tests` to `main`'s required checks.
     Until then an arm by any other route (MCP tool, UI) still merges past it — so this is closed
     only when #4094 item 1 is.
- **SIDE QUESTS:** dep-warden arms dependabot PRs by hand too; it now waits for `integration
  tests` first. The Moneypenny build prompts (`.github/prompts/*-build.md`, protected) should be
  checked for the same instruction on the next held PR.

---

### A whole-backlog board sweep priced by node count, not call count, drained the GraphQL hour and took every board sync behind it down
- **SHA:** n/a   **DATE:** 2026-09-30   **STATUS:** closed
- **RECURS:** A burst of pushes drained the postmaster's own GraphQL rate limit, and every push failed until it recovered
- **SIGNAL:** five `sync project status` runs failed inside sixteen seconds (12:22:08–12:22:24Z) on the one line `GraphQL: API rate limit exceeded for user ID 3472134`, and the repair lane filed #4183 against the LAST of them. Detection was instant; attribution was not — the named job was a bystander, and the run that actually spent the quota (`Projects v2 setup`, dispatched 12:14:25Z) is not one of the workflows `moneypenny-repair.yml` watches, so its own red never filed anything. The repair session's first ten minutes went to establishing that the failure was a quota rather than a bug, because gh's message arrived as a raw `child_process` stack trace with no budget or reset stamp attached.
- **ROOT CAUSE:** `projects-backfill.mjs` calls `syncIssue` once per open issue, and `syncIssue` re-read three BOARD-WIDE constants on every call — the project, its field/option ids, and the board's entire item list. GraphQL prices an `items(first: 100){ … fieldValues(first: 100) }` page by node count (~100 points), not as one call, so 52 backlog candidates cost roughly 5,200 points against a 5,000/hour ceiling. Measured against a fake `gh`: a 3-issue sweep made **14** `gh project` calls including one `item-list` page per already-on-board issue — O(N) on the single most expensive call in the set. The sweep died on its own drain at 12:20:34Z after 5m41s, and because the loop caught per issue and continued, it also spent points restating the same refusal once per remaining issue. Every `sync project status` run in the rest of the window then failed identically until the hour rolled over.
- **PREVENTION:** script, three layers (`tests/scripts/moneypenny/projects-graphql-budget.spec.ts`, 18 specs). (1) The fix: `createBoardContext()` reads the three constants ONCE per process and `resolveBoardItem`'s new `cachedItems` answers the common case with no call at all — the same 3-issue sweep now makes **7** calls with **one** `item-list`, and the expensive read is O(1) in issues rather than O(N). (2) A free pre-flight — `GET /rate_limit` counts against nothing, so `ghRateLimit()` + `planBoardSweep()` refuse a sweep the remaining budget cannot finish (verified: zero GraphQL spent on refusal). This is the 2026-08-26 entry's own banked side quest, built. (3) `isRateLimitExhausted` aborts the sweep on the first drained call instead of grinding, and `explainRateLimitExhausted` replaces the stack trace with the bucket, what is left and the reset stamp — deliberately kept out of `isRetryableProjectsGhError`, because a six-second retry ladder cannot outwait an hourly window.
- **SIDE QUESTS:** two, both filed rather than built here. (a) `Projects v2 setup` is absent from `moneypenny-repair.yml`'s watched-workflow list, so a red there is silent and this incident was diagnosed from a bystander's issue — a workflow-file change, therefore Eric's. (b) A deferred or aborted sync leaves the board stale until that issue's next event, and `projects-backfill.mjs` is `workflow_dispatch`-only with no scheduled catch-up — also a workflow file. → docs/IDEAS.md.

---

### The retry sweep put a build lane on a `push` run — `claude-code-action` rejects that event type, so every merge to `main` went red
- **SHA:** n/a   **DATE:** 2026-09-30   **STATUS:** closed
- **COVERS:** 284bb14 96e1741
- **RECURS:** `claude-code-action@v1` rejects `push` as an event type — the event-research lane's first live firing
- **SIGNAL:** `build plan issue` failed 17s into run 36781456516, one line: `Action failed with error: Unsupported event type: push`. Detection was instant and self-filed (the repair lane opened #4359 off the red run), but the log tail the issue carried was post-job cleanup — the actual error was only in the run's annotations, not in the quoted evidence.
- **ROOT CAUSE:** `claude-code-action@v1` does not recognize `push` among its supported GitHub event types and aborts before running anything — the same defect this repo banked on 2026-08-20 for the event-research lane. That fix was scoped to the one job that had fired: `build-events` was gated to `workflow_dispatch` and `route` re-dispatched itself when a push turned up due events. The other two lanes (`build-feedback`, `build-plan`) were left reachable-in-principle and unreachable-in-practice, because their claim steps only fired on `issues`/`issue_comment`. #4165's retry sweep (`--claim-next`, merged ~40 minutes before the failure) added a claim step that runs on `push` — so a push tick claimed plan #784, `route` emitted `plan_issue=784`, and `build-plan` invoked the action under `push`. Level-based by design, so it re-failed on every subsequent merge. The 2026-08-20 entry's own first side quest was "audit every `claude-code-action@v1` trigger in this repo"; it went to `docs/IDEAS.md` and was never mechanized, which is precisely why a second lane could walk into the same wall.
- **PREVENTION:** gate/script, three layers — landed across two PRs by two sessions that diagnosed it independently within the same hour (see SIDE QUESTS).
  1. **The mechanical audit that was owed (#4361):** `workflow-lint.mjs` rule 9 — in a workflow that triggers on `push`, any job whose steps `uses:` `anthropics/claude-code-action` must carry a job-level `if:` that cannot be true on a push. Reachability is read as "can this expression be true on a push?", so it splits top-level `||` and requires every operand to rule push out on its own. Run against `main` at the time of the failure it names both `build-plan` and `build-feedback` and exits 1. 13 specs in `tests/arch/workflows.spec.ts`, including the live gate over the real `.github/workflows`. **This is the layer that closes the class**, not just this instance: it is the 2026-08-20 side quest, built.
  2. **The script half (#4360):** `peekNext()` + `--peek-next` — the sweep's pick with no lease and no `in-progress` label, writing `has_next=true|false`. Same PR also made `nextAdmissible` sort by `npm run rank` class, so the sweep takes the top-ranked issue rather than the oldest (the failing run had claimed #784, a P3).
  3. **The workflow half (#4361, protected, needs Eric):** `route`'s sweep no longer claims on a push — the new `peek` step answers "is there work a dispatch would take?" and the existing re-dispatch step carries it into a `workflow_dispatch` run where the claim and the build both happen. Peeking rather than dispatching blind keeps the duplicate run rare: three cheap reads on a quiet merge instead of a second whole `route` job. `build-feedback` and `build-plan` also gained `github.event_name != 'push'` as a standing invariant, which is what rule 9 now enforces.
- **SIDE QUESTS:** two.
  (a) **Two sessions built the same fix in parallel.** The repair lane opened #4359 off the red run and started work; another session diagnosed the same failure and merged #4360's script half ~20 minutes before the repair branch pushed, so the repair PR had to be rebased down to the workflow half plus rule 9. Nothing was lost, but the duplicate diagnosis was — a `ci-failure` issue does not signal "a session is already on this", and the repair lane's own claim lease does not extend to an interactive session working the same red run. → `docs/IDEAS.md`.
  (b) **The repair issue's evidence block quoted the wrong thing:** post-job cleanup rather than the failing step's error. `moneypenny-repair.yml`'s log tail is taken from the job log, and the actual `Action failed with error:` line lands in the run's **annotations**. A repair session that trusted the quoted tail would have diagnosed nothing. Workflow-file change, therefore Eric's → `docs/IDEAS.md`.

---

### The same `allowed_bots` refusal failed 81 runs across two lanes — and the incident scan never saw the bigger one, because it read one 50-run page
- **SHA:** n/a   **DATE:** 2026-10-01   **STATUS:** closed
- **COVERS:** 01a3253 01e25d9 0355c9e 03ca747 044f676 06a8a5f 0722c43 09da566 12eaacb 1704798 1724843 19c07f7 1adf731 1d87ebb 1f6dd4f 245b952 2c304dc 2c3fa5e 303a48b 34be994 364fd50 36842c1 399833d 3a48144 3d81f88 3f3a267 4308073 43389d4 44a7bb4 44beec3 4539a1c 4694716 4ac684f 528f37f 550155e 5a1aefa 5b9bfb7 5e40a4b 6284f7e 64f659d 683d9af 6967dee 6af3086 6f32de8 7140878 772a9b9 78fe483 7b2541e 7ed261b 823d8f9 84ef017 8769d4b 8f39304 91470fe 93c083e 9426bb7 9d1f4e9 9d6ce33 9fa226c a1a64c7 a8587fd a98398e ae0688c b1977f2 b30bd01 b48e606 b54ab9f be80db6 c55ef50 cb9d3e7 d1d520a d651b6b d6536b4 d95ef5f dfce5ca e03bcc5 e19cb54 e3e9bf5 e77f22f fae70c0 fbebc9c
- **RECURS:** Moneypenny's dispatch token was rejected by the action because `skynet-envoy` was not in `allowed_bots`
- **SIGNAL:** 81 failed runs on `main`, one line each: `Action failed with error: Workflow initiated by non-human actor: skynet-envoy (type: Bot). Add bot to allowed_bots list`. Two bursts. (1) 76 runs, 2026-09-25 00:16Z → 09-26 18:04Z — every `research due events` leg (plus two repair-lane runs) died in ~3s after #2292 moved the re-dispatch to the App token; event research was dark ~42h and a digest, not a gate, surfaced it. (2) 5 runs, 2026-10-01 01:02Z → 02:29Z — `build plan issue`, the first ticks after #4361 moved the plan lane's build off `push` and onto an envoy-signed `workflow_dispatch` (run 36800601479, job 110174572723). Detection of (2) was minutes (#4385 opened 01:41Z). Detection of (1) by the learning Coach was **never**: `incident-scan.mjs` fetched a single page of 50 runs, which on 2026-10-01 reached back ~33h of a 14-day window that held 499 failed runs. The 76-run outage was older than the page, so it was never listed, never retro'd, and never named as a recurrence of the 2026-09-05 entry.
- **ROOT CAUSE:** two mechanisms, one per detection layer. *The failure:* `claude-code-action` refuses any bot actor not named in its step's `allowed_bots`, and the list lives a hundred lines from the dispatch that decides the actor. Every time a lane's trigger path changes token (09-05: the envoy became a dispatcher; 09-25: #2292 signed the re-dispatch with the App; 09-30: #4361 sent `build-plan` through that re-dispatch), the allow-list is a second edit nobody's diff points at. Workflow-lint rule 8 (added 09-26 for burst 1) checks exactly this — but only for jobs whose `if:` *names* `workflow_dispatch`; #4361 gated `build-plan` with `github.event_name != 'push'`, which admits the dispatch without naming it, so rule 8 skipped the job. *The blindness:* the scan's "14-day window" was a page size, not a date range — `per_page=50` and no paging — so on a busy fortnight the eye whose metric is detection lag silently dropped the oldest ~90% of incidents.
- **PREVENTION:** gate + script, three layers. (1) **Rule 8 exists** (`scripts/workflow-lint.mjs`, #3815, merged 2026-09-26 18:05Z — one minute after burst 1's last failure) and closed burst 1. (2) **Its widening is held in #4385** (protected — it edits `moneypenny-events.yml`, so it waits for Eric): `dispatchReachable()` counts any claude-code-action job unless its `if:` pins `event_name ==` another event, and `build-plan` gains `allowed_bots: "github-actions,claude,skynet-envoy"`. Run on `main` today, the widened rule names `build-plan` and exits 1 — the lint and the fix must land together, which is why they share one PR. Named as a follow-up on #4242. (3) **The scan pages now** (this PR): `scripts/incident-runs.mjs` reads every page up to 10×100 runs and says `read N of M — truncated` on stderr when the window outgrows the cap, instead of passing a partial list as whole. Measured: 21 runs seen before, 129 after, same window. 4 specs in `tests/scripts/incident-runs.spec.ts`.
- **SIDE QUESTS:** rule 8 reads the gate's *spelling* to decide reachability; an `if:` written as `event_name == 'issues' || …` is read as pinned and under-flags (#4385's own stated limit). The durable shape is to derive the allow-list from the dispatching token rather than lint two hand-kept lists against each other → docs/IDEAS.md.

---

### A green fix for the board-sync GraphQL refusals sat unarmed for 8 hours — its own arm job hit a rate limit — while the class it fixes failed 11 more runs
- **SHA:** n/a   **DATE:** 2026-10-01   **STATUS:** closed
- **COVERS:** 2fa1289 4e72cb2 5b3aa65 046a881 f613b5b c81f53f bf9f7c8 b139377 45b64c0 cf7720c acce163
- **RECURS:** A whole-backlog board sweep priced by node count, not call count, drained the GraphQL hour and took every board sync behind it down
- **SIGNAL:** 11 `sync project status` runs failed between 2026-09-30 18:20Z and 10-01 02:47Z, all on a `gh project` read, all saying the hourly GraphQL budget was spent — while the same message reported **4990, 4992 and 4897 points left**. Both halves cannot be true. Every run was posted to #4213 as "same signature, a recurrence"; none produced a new diagnosis because the diagnosis already existed: #4349, opened 18:22Z, green on `verify` and `integration tests`. Its `arm auto-merge` job then failed at 18:29Z on `API rate limit exceeded for installation` — the App's REST hour, spent by the same issue-write burst — and nothing re-armed it. Detection lag for the stranded fix: 8h+ and counting at the time of this retro; no gate or digest names a green PR that is neither merged nor armed.
- **ROOT CAUSE:** a burst of `issues` events fans out one concurrent `sync project status` job per event, all on Eric's PAT, and GitHub's burst throttle refuses them while the hourly budget is nearly full. `projects-sync.mjs` read the budget from REST's `/rate_limit`, which lags GraphQL's own, so it labelled a throttle a spent hour and failed without retrying (#4349's measured diagnosis). The fix then shared the failure's blast radius: the arm job runs on the App token, the App's hour was being drained by the same burst, and the arm job had no retry. A fix that has to ride the very channel its bug saturates needs a way back in that does not.
- **PREVENTION:** script + gate, existing or landing. (1) **The arm job retries now:** #4165 (for #4351) added `gh-retry.sh` to `pipeline.yml`'s arm job — on a rate-limit error it waits for the reset (≤15 min, 3 tries) instead of failing. It merged 2026-09-30 21:45Z, three hours after #4349's arm failed, so it could not save that one. (2) **#4349 is the script fix** — reads GraphQL's own `rateLimit` (free), retries a throttle on 60s/120s, fails loudly only on a genuinely spent hour. This retro merged `main` into its branch so the pipeline re-runs and arms it under (1); no hand-arming. (3) **A `concurrency:` group on `sync-project`** would collapse a burst into one sync per issue — a workflow file, so named as a follow-up on #4242 for Eric.
- **SIDE QUESTS:** a green PR whose arm job failed is invisible: `deploy-lag.mjs` watches merged-but-undeployed, the repair lane watches red `main`, nothing watches green-but-unarmed. A digest line (open, verify green, arm job failed, not `hold-merge`) would have surfaced #4349 the same hour → docs/IDEAS.md.

---

### The other 24 failed runs from the 2026-10-01 sweep — each one already has a banked cause or a closed repair issue
- **SHA:** n/a   **DATE:** 2026-10-01   **STATUS:** closed
- **COVERS:** aa32fd9 a7358af 2f43e38 ec0605b 7973483 dd036e1 2847f66 7199032 868910f af08d17 a089eb9 320a87a 25d973d decfc83 8b71ca3 084080f 2d0d2de 72d08bc 33873a4 3b39fe6 0e191c2 9dc5226 04aec61 016ca31
- **SIGNAL:** the paged incident scan (this PR) listed 116 unlearned runs on `main` over 14 days; 92 belong to the two entries above. The remaining 24, one line per cause:
  - `aa32fd9 a7358af 2f43e38 ec0605b` (09-30 23:13Z → 10-01 01:17Z) — `build plan issue` under `push`, "Unsupported event type: push". Same cause as *The retry sweep put a build lane on a `push` run*; all four predate its fix (#4361, merged 01:20Z).
  - `7973483 dd036e1 2847f66` (09-22) — `route`'s circuit breaker could not read a prior run's log (`gh run view --log` 403, App installation rate limit) and refused to dispatch. Same class as *The just-shipped rate-limit fix's own circuit breaker crashes reading a large prior run's log*.
  - `7199032 868910f af08d17` (09-26/27) — `Projects v2 setup` before the board existed: the App may not create a user-owned project, then the PAT lacked project scope. Board bootstrap, credentialed by Eric; the board has run since 09-27.
  - `a089eb9 320a87a 25d973d` (09-28/29) — board sync on `gh project`'s masked "unknown owner type" (#3914) and the 30-row `item-list` default that hid an on-board issue (#3954). Both repaired and closed; `projects-sync.mjs` cites each.
  - `decfc83` (09-30 12:22Z) — a `field-list` read inside the backfill-sweep drain. Same cause as *A whole-backlog board sweep priced by node count…*, which named no shas.
  - `8b71ca3 084080f` (09-29) — research legs ended `subtype: success, is_error: true` (25 turns, real work, no clean exit). The known shape the repair-lane entry says becomes diagnosable once legs are watched; no new mechanism.
  - `2d0d2de 72d08bc 33873a4 3b39fe6` (09-30) — release smoke failed and rolled back as designed (web surface unhealthy once; bots "controls bridge never armed" three times). The rollback *is* the net; same signal as *The bots deploy smoke check's own message still can't say which of two things failed*.
  - `0e191c2` (09-30 04:04Z) — semantic-release's GitHub plugin got 422 `already_exists` on a tag a concurrent release had just cut. Self-healing: the next release went green.
  - `9dc5226 04aec61 016ca31` (09-24 → 09-30) — `Set up flyctl` failed before flyctl ran (one `ECONNRESET`). Transient fetch, same class as *`setup-flyctl@master` resolves "latest" through an unauthenticated GitHub call*.
- **ROOT CAUSE:** none new — every line above maps to an existing entry, a closed repair issue, or a designed net (rollback). They were unlearned only because the scan never listed them (see the `allowed_bots` entry's blindness half) or because their entry carried `SHA: n/a` and no `COVERS`.
- **PREVENTION:** ledger-only, by design: each cause's prevention is already banked where its line points, and the paged scan (this PR) is what stops a fortnight of runs going unlisted again. A lesson per run would be ceremony with no new mechanism behind it.
- **SIDE QUESTS:** an entry with `SHA: n/a` and no `COVERS` closes nothing in the scan, so its own failing runs stay "unlearned" forever (here: the backfill-sweep entry). A lint warning in `auditLedger()` for that shape is cheap → docs/IDEAS.md.

### A simulated-member round measured its own harness: a mid-round rebuild, a mid-round role edit, and a click a person could never make
- **SHA:** d3b310a   **DATE:** 2026-11-17   **STATUS:** closed
- **SIGNAL:** faculty round 1 (`scripts/faculty/`, the change study) reported members refused a Backspace "my instructions list" (EQ-03, PM-01) and a member who "never saw the app load" (OP-06); round 2 repeated the stale page for AC-01 and RG-02. Caught the same hour, by the members' own words in `summary.json`.
- **ROOT CAUSE:** three faults in the instrument, not the app. (1) The actor's role prompt was edited while the round ran; each blind call reads it fresh, but the recorder's key list was already loaded, so later members were offered a key and then refused it. (2) `app/dist` was rebuilt mid-round to run CI, so open pages asked for chunk hashes that no longer existed. (3) The CI playthrough meant to pin the phone "More ▾" fix passed on the broken build: Playwright scrolled inside the row that clipped the list, which a member cannot do.
- **PREVENTION:** script. A round copies its role prompt at start (`round.mjs`); a session records the build it ran on and marks itself confounded on a change or a stale chunk (`drive.mjs`); `regrade.mjs` re-detects both faults and a refused offered key from each session's own files, and the round table counts a confounded session neither way. The playthrough asserts `toBeInViewport({ ratio: 1 })` and an `elementFromPoint` hit before clicking (`e2e/changes.spec.ts`). Doctrine in `scripts/faculty/README.md`: never rebuild the app or edit a role while a round runs.
- **SIDE QUESTS:** none

### A green PR waited five days on a hold nobody needed: "I'll merge it" read as "hold it"
- **SHA:** 25a6673   **DATE:** 2026-11-22   **STATUS:** closed
- **SIGNAL:** Eric, the night it was held: "Why is it waiting on me"; five days later: "Waiting on a rubber stamp? Ffs". In between, `main` moved and the conflict lane repaired the PR twice (#7672).
- **ROOT CAUSE:** the session added `hold-merge` to #7672 after Eric wrote "If it makes sense to eliminate a restricted process, submit the pr, i will merge it". It read an offer to merge as an ask to hold. The PR that shipped removed no restricted step, and none of its 112 files was protected, so the default (auto-merge on green) applied. Once on, the hold could not be undone cheaply: the auto-mode classifier refused the session's own unhold as merging without his say-so, so clearing the mistake also took his word.
- **PREVENTION:** doctrine. The ship skill's hold rules now name the three reasons a hold may carry (a protected diff, his explicit ask to hold that PR, a design call named on the PR) and say an offer to merge is none of them (`.claude/skills/ship/SKILL.md`). Not a gate: the slip was reading intent, which a script cannot parse. The mechanical net for the cost, a hold that outlives its reason, is the side quest below.
- **SIDE QUESTS:** list held, unprotected, green PRs older than a day in the digest, so a needless hold costs a day, not five → docs/IDEAS.md.
