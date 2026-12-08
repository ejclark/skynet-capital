---
name: surge
description: >-
  Spend the weekly quota that would otherwise be lost at the reset, on making the repo's systems
  better: turn the work-mode dial to surge until the reset get_usage names, run waves of
  child sessions over the Ready queue and the triage backlogs, flip clear-path issues and audit
  what merged with the two workflows built for it, check in every ~2h, and close with one digest on
  #4153. Use only when Eric says so in his own words — "use the quota before the reset", "use it or
  lose it", "invest the remaining tokens", "surge". Never inferred: surge is his alone (work-mode
  ACTOR_RULES, raising a cap is the spend class).
---

# /surge — use it or lose it, on the system

The first surge (2026-10-26, Eric: "We have 50% weekly tokens left. Invest it all in making our
systems better; use it or lose it") ran by hand: **17 issues readied, 11 shipped, 0 regrets; the
refuters stopped 4 bad calls** (#6006, #4458, #5967, #6079), 164 PRs merged, 0 reverts. This skill
is that run, with its traps written down. The dial and its numbers: `work-mode.json`,
`scripts/moneypenny/work-mode.mjs`, #3960. Compute routing for children: `docs/COMPUTE.md`.

```mermaid
flowchart LR
  D[dial: surge until the reset] e1@--> W[wave of child sessions]
  W e2@--> F[clear-path-flip → post]
  F e3@--> W
  W e4@--> A[post-merge-audit → bug + fast-track]
  A e5@--> W
  W e6@--> C[check-in on #4153 every ~2h]
  C e7@--> W
  W e8@--> G[final digest on #4153]
  G e9@--> N[dial reads normal at the reset]
  e1@{ animate: true }
  e2@{ animate: true }
  e3@{ animate: true }
  e4@{ animate: true }
  e5@{ animate: true }
  e6@{ animate: true }
  e7@{ animate: true }
  e8@{ animate: true }
  e9@{ animate: true }
```

## 1. Turn the dial until the reset

The end time comes from **`get_usage`'s `resetsAt`**, never from a clock rule: the reset read Tuesday
05:00Z on both sides of the 2026-11-01 clock change, and a date alone ran 19 hours past it on
2026-10-26. A surge's label needs no revert scheduled, because it reads `normal` at its end time by
itself, and the reader holds any surge to the next weekly reset whatever its comment says.

1. **Read the reset.** Call `get_usage` and take `resetsAt`, in UTC. Not every session has
   `get_usage`; then call `get_session` with no id (this session) and read
   `external_metadata.rate_limit_info`. Its `resetsAt` (epoch seconds) is the weekly reset only
   when `rateLimitType` reads `seven_day`; any other type is that limit's reset, so fall back to
   `weeklyResetAnchor` and change nothing (2026-11-24: `seven_day`, 1795496400 = 05:00Z). If the
   reading differs from the next reset by `weeklyResetAnchor` in `work-mode.json`, also open a
   small PR correcting the anchor:
   a phone tap's surge and the reader's limit both come from that value.
2. **Set the dial.** One command; the comment quotes Eric's words with a UTC time and carries
   `surge until <resetsAt, e.g. 2026-11-03T05:00:00Z>` (the shape: the 2026-10-26 23:12Z comment on
   #4153):
   `node scripts/issues.mjs update 4153 --add work-mode:surge --remove work-mode:normal --comment-file <c.md>`.
   The comment first or within a minute: the route that follows a tap sees the end date and writes none
   of its own.
3. Confirm with `npm run work-gate`: `position: surge`, `dispatch: true`, `until` your time.

## 2. Waves — finish WIP before starting a wave (hard rule)

Eric, 2026-10-26 23:20Z: *"If churn is a concern, improve orchestration to manage WIP, complete
WIP, then resume making improvements."* **Before every new wave, count agent-owned WIP; if it is
over surge's `inFlightCap` in `work-mode.json` (10 since 2026-11-23), start nothing — finish first.**

| Counts as WIP | How to count it | How to finish it |
|---|---|---|
| Open child sessions | `list_sessions` (yours, not archived) | resume a stalled one; archive a done one |
| Open non-held agent PRs | open PRs without `hold-merge` | drive to green; close a superseded one |
| Stranded green PRs | `node scripts/stuck-pr-scan.mjs --json` | the command the scan names |
| Unposted workflow outputs | flip results not yet through `clear-path-post.mjs`; audit findings not yet filed | post them; file them |

**Eric-held PRs are a separate count** — `hold-merge`, the platter: reported in every check-in as
*clicks owed*, never counted as WIP to finish, never "finished" by a session.

A wave is 4–8 child sessions (`create_session`, tagged `issue:<n>`, cloud, `docs/COMPUTE.md`
routing — never a tier picked to save tokens; this is the one time spare quota is the point).
**Every child gets `source_url: https://github.com/ejclark/skynet-capital` and an
`outcome_branch`.** Name the branch yourself (e.g. `claude/surge-<n>-<slug>`, or the existing
PR's branch when the child is finishing one), pass it as `outcome_branch`, and tell the child in
its prompt to cut and push only that branch. A child created without them has no repo it may push
to, and its own `add_repo` is refused by its permission classifier: on 2026-11-24 six children
in a row (three at 03:29Z, three at 04:01Z) built or diagnosed, then stalled unable to push, and
were respawned at 04:18Z.
**Every child reports back on #4153.** End each brief with: "when done, post a footed
`surge-report` comment on #4153 (`node scripts/issues.mjs update 4153 --comment-file <f>`):
issue, PR, merged / armed / blocked, one line why." A cloud child sends the orchestrator no
note when it ends, and a desktop orchestrator cannot message it back, so GitHub is the one channel
both ends read; each check-in reads these comments next to the PR list. (2026-12-07: eight
wave-1 children launched from a desktop session with no way back.)
Sources, in pull order (`npm run rank`):

- **The Ready queue** — `/work-issues` in each child, one issue per child. The orchestrator
  admits the issue (`node scripts/moneypenny/admission.mjs --check <n>`) and labels it
  `in-progress` before it dispatches, and its prompt tells the child to skip /work-issues' QUEUE
  and `--check` steps and build #<n>: both refuse an `in-progress` issue.
  **For an issue the child will ship in more than one PR, its prompt names the hold, taken once**:
  `node scripts/moneypenny/index.mjs --hold feedback-<n>` (or `plan-<n>`) after admission, never
  before it, since the hold's `session-held` label makes an admission check refuse the issue
  (#8389), and `--release` on every terminal outcome. A label alone comes off at the first merge,
  and the lane then builds the next PR beside the child (#8314).
- **Triage backlogs** — Backlog `feedback` issues that might be clear: batch their numbers into
  **`.claude/workflows/clear-path-flip.js`** (`{issues: [...]}`), save the result as JSON, run
  `node scripts/clear-path-post.mjs <file> --dry-run`, then without `--dry-run`. Gate on its exit
  status, never through `| tail`. Survivors become the next wave's Ready work, for a child only
  once still unclaimed after a tick (§4).
  **Send at most 6 issues per run.** For more, launch runs of 6 or fewer together and post each one
  as it lands. Why: a run caps how many agents it runs at once (2 in a 4-CPU cloud container), and
  its refuters queue behind every judge, so one long list posts nothing until the whole list is
  judged, and a usage stop strands every judged issue (#6711: 0 flips 50 minutes into a run of 33).
  A run of 6 took 5.5 minutes on a laptop (2026-11-10).
- **Debt** — `/governor` cycles (surge allows 8 dispatches a cycle).
- **Fan-out from findings** — a bug found mid-wave is filed `bug` + `fast-track`; the lane
  self-readies it and pulls it next, never a child (§4).

After each wave merges, run **`.claude/workflows/post-merge-audit.js`** (`{prs: [...]}`) over its
PRs; it routes money/state/auth PRs to the deep tier and skips docs-only ones by itself. Ration
`fast-track` to high-severity or member/money findings and send lane-machinery findings through the
clear-path flip instead: a 20-issue fast-track wave drew 162 Moneypenny runs in one hour and spent
the App's REST limit (#6319). File each row of the result's `prevention.proposals` as one `feedback`
issue through `/issue`: it is the spec, gate line or reviewer line for a cause seen twice, and the
workflow writes nothing itself.

**Split a big audit across child sessions.** A cloud container has 4 CPUs, so a workflow runs 2
agents at once: 37 PRs in one run is hours of deep reviews. Give each child 6–9 PRs (one
`create_session` per batch, tagged `audit`), each running the same workflow and filing its own
findings (2026-10-27: one local batch + four children).

## 3. Check in every ~2h

**Run the orchestrator in the cloud** (CLAUDE.md: sessions run in the cloud by default): there
`send_later` schedules each check-in and the session survives the lid closing. A desktop session
has no `send_later`; there, `CronCreate` one recurring job (every 2h, off the :00 and :30 marks)
whose prompt is self-contained (the end time, the wave-1 issues, what to post and when to launch
the next wave) and deletes itself after the reset, plus `request_keep_awake`. It still
dies with the app or a closed lid, so say so in the launch report. (2026-12-07: the skill named
only `send_later`, the desktop orchestrator could not schedule a check-in, and the plan said so
only after Eric asked.) **A scheduled check-in cannot start sessions:** the app refuses
`start_session` on a turn an automated event began. So the check-in feeds the cloud lanes instead,
using clear-path flip runs whose survivors get `ready`, which the lanes build at surge width. It
proposes session-only work (audits, plans with `needs-session`) as cards for Eric to tap. Launch
a wave of sessions only on a turn that Eric's own message began. (2026-12-07 07:05Z: all ten wave-2
starts were refused.) Each check-in posts a short footed comment on #4153 (shape: the 2026-10-26
17:54Z check-in): shipped since the last one, self-readies and refutations, stranded PRs, what is
running, WIP against the cap of 6, and clicks owed. Check the dial still reads surge and `main` has no
reverts.

## 4. Known traps

- **A child's permission classifier may refuse GitHub writes** (a label, a comment, closing a PR
  it did not open). The child reports it; **the orchestrator relays the write** from its own
  session — never route around it inside the child.
- **The 5-hour account limit stalls children.** A stalled child is resumed with `send_message`
  after the window resets — not archived, not respawned (respawning loses its context).
- **Two sessions boarding the merge platter race.** On a rejected push: re-fetch, re-cut the item
  onto the new platter tip, re-verify. Never force-push the platter.
- **A ready issue nothing builds.** The lane takes every ready non-plan issue (#6219); if one
  still sits Ready past a tick, check `pullable()` before re-flipping it.
- **A fresh `fast-track` bug belongs to the lane, not to a child.** The lane self-readies and
  claims an audit's `fast-track` filings within about a minute, and a child dispatched in that
  minute builds the same fix a second time (#8352, #8353, #8355). Give children only what no
  lane will take: `needs-session` issues, protected work boarding the platter, a slice of a
  multi-PR issue the session already holds, and a ready issue still unclaimed after a tick:
  `node scripts/moneypenny/index.mjs --check-claim feedback-<n>` prints `claimed: false` and
  the issue carries no `in-progress`. A plan is the plan lane's as soon as it reads `ready`.
- **Subagent text arrives HTML-escaped** (`&lt;`) — unescape before posting
  (`clear-path-post.mjs` does).
- **A child's clone is shallow.** Its prompt starts with `git fetch --unshallow origin`: merging
  main into an older PR branch fails "unrelated histories" without it (2026-11-25, three children).
- **A child that ends its turn after its PR arms waits forever.** Auto-merge never fires on a
  conflicted PR, and an ended turn does not wake when main moves. Its prompt says: stay in a
  Monitor or `until` loop until the PR is merged, and merge main again whenever it reads `dirty`.
  #8288 went green, then turned dirty when #8286 merged, and its session sat idle until nudged.
- **Park a PR on its blocker, or the red-lane sweep closes it.** The sweep closed #8044, and
  deleted its branch, 3 minutes after the platter that unblocked it merged. Since #8485 it skips a
  PR whose issue has an open native blocked-by link, so record the wait:
  `node scripts/issues.mjs update <issue> --blocked-by <blocker>`.
- **Screenshot baselines come from CI, never from a local re-cut.** `ci shots` plus
  `node scripts/rebaseline-from-ci.mjs <pr> --run <id> --from-git` re-baselines from a cloud
  session (5 of 5 runs, 2026-11-25), and its dry run shows each diff. A cloud container is Linux
  and *can* cut `*-chromium-linux.png` locally, but that skips the review: a local re-cut on #8044
  baked a wrong earnings-chip date into the R&D board's baseline (#8483).
- **A spent model limit leaves work unreviewed, not failed.** When the weekly Fable limit is
  spent, every Fable-floor agent dies, and the post-merge audit lists that PR as unreviewed
  (#8496). Re-run it after the reset. Never review it by hand in the orchestrator.
- **The silent-stall guard retries a quiet lane build once by itself (#9091)**, and adds
  `needs-eric` only when that retry is silent too. Even then it is not a decision of his: the
  repeat goes to a child. #8494's hand retry merged within the hour.

## 5. Close

1. **Final digest on #4153** (`/secretary` shape, the 2026-10-26 22:02Z digest): a picture of what
   merged by lane, Needs Eric in order with a predicted answer each, headlines, the self-ready
   record against `docs/ISSUES.md`'s falsifier (2026-11-19).
2. **Dial back to `normal`** if the reset has not come yet and the spare quota is spent. After the
   reset it already reads `normal`, and the next push to `main` replaces the label with
   `work-mode:normal` and says so on #4153, so next week's tap on surge adds the label.
3. **One census line** in `docs/process/LEARNING-LOOP.md` → *The loop census*: which stage a
   person still did by hand this surge.
4. Archive the children whose PRs are merged or closed (the `issue:<n>` group sweep), then self.
