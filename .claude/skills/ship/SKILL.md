---
name: ship
description: >-
  Land a verified branch as a PR the resource-cheap way: local verify + integration tests → push →
  open the PR over REST (the plentiful core bucket) → STOP; the pipeline arms auto-merge after
  integration tests pass. No polling; the merge webhook is
  the completion signal. Use whenever you're opening a PR or merging a green branch in this repo,
  and instead of hand-rolling the GitHub MCP PR dance (which spends the scarce GraphQL bucket by
  the thousands). Wraps scripts/ship.sh.
---

# /ship — the cheap, no-poll path to landing a PR

The mechanics live in `scripts/ship.sh` (a one-time build cost, ~free per run). This skill is the
**policy** that makes the model reach for it instead of the expensive habit. The rule that matters:
**never poll GitHub for status, and never route bulk operations through the GraphQL MCP.**

Before writing the body: the picture grammar is `docs/PICTURES.md`, drawing it is `/mermaid`, and who reads it is `docs/READERS.md`.

The body has to pass `checkbody`, so write to it from the first draft: `## The picture` holds media,
or, with nothing to look at, is left out so the body opens with `## Summary` (#9711; `ship open`
drops a waiver-only section itself). A `feat`/`fix`/`perf` touching `app/` or `src/` must carry a
picture. Media gets a filled caption line, Summary bullets stay
within 120 characters, `raw.githubusercontent.com` URLs pin a commit, every mermaid block renders,
and closing keywords sit only in Summary bullets. Check a draft with `scripts/ship.sh checkbody
<file>`, which needs no network. These limits put what every reader pays for on top and the rest
behind the fold, read on demand (`.claude/skills/issue/SKILL.md`, step 4).

## Why (the constraint this protects)

`git` and repo-scoped **REST** run on your machine / the **core** bucket (15k/hr, barely touched).
The GitHub **MCP** spends **GraphQL** (5k/hr) — one MCP PR-create+auto-merge+read cycle measured
**~6,000 points**, enough to exhaust the bucket by itself; repeated status-polling is what actually
drained it. See `docs/COACHES.md` → *Resource cost is a fitness dimension*.

## The flow

**`CLAUDE.md`, `.claude/**` or `.github/prompts/*.md` in the diff** → before opening, ask `reviewer`
for its process-file lens with `model: "opus"` on the call, and put `Process-file lens: <n> findings`
in the PR body's details. The per-call model overrides the file's Fable, and `docs/COMPUTE.md` routes
a review to Opus. Other docs stay out: taking them too would be about four times the reads.

1. **Verify locally first.** `scripts/ship.sh open` runs `npm run verify` (parity with CI) and
   refuses to push on red — never spend a runner or a PR on a known loser.
2. **Open over REST.** It pushes the branch and `POST`s the PR on the core bucket, printing the PR
   number. (If the proxy blocks REST writes, it exits 2 and tells you to fall back to **one**
   `mcp__github__create_pull_request` call — one call, not thousands.)
3. **Do NOT arm auto-merge by hand.** `pipeline.yml`'s `arm auto-merge` job arms every opened PR
   with the App's token once `verify` **and** `integration tests` pass. Arming by hand the moment a
   PR opens pre-empts that wait: native auto-merge honours only *required* checks, and only
   `verify` is required, so a hand-armed PR merges while integration tests are still running and
   can land red on `main` (`docs/LESSONS.md`, #4094). `ship open` also runs `npm run test:e2e`
   locally on Linux when the pinned Chromium build is installed and the diff is not docs-only
   (screenshot baselines are Linux-only, and cloud sessions ship a different build and must not
   re-download it — elsewhere, it says so and CI is the gate). `scripts/ship.sh automerge <n>`
   stays as the fallback for a PR the pipeline job can't reach (a re-push, where `opened` won't
   fire again) — and it refuses until integration tests passed or were skipped.
4. **STOP. Do not poll.** No `list_pull_requests`, no `pull_request_read`, no status check-ins. The
   merge **webhook** is the completion signal — act when it arrives, not before.

**When the pipeline's arm job didn't fire** (a re-push, a relabel): `scripts/ship.sh automerge <n>`
once integration tests are green — never before. If GraphQL is exhausted, **Eric web-merges** a PR
whose whole pipeline is green; that's the escape hatch, not `ship.sh merge`. (`scripts/ship.sh merge <n>` works only for an *unprotected* base branch — never
`main` here — so it's rarely used.)

## Carve-outs — never auto-land (open the PR, hand to Eric)

- **Workflow files** (`.github/workflows/**`) — high blast radius; Eric's one-click.
- **Credentials / spend / outward-facing *and hard to reverse*** (CLAUDE.md hard boundaries). The
  authoritative list is `envelope.json` — `node scripts/envelope-scan.mjs --check <paths>` answers
  "is this a carve-out?" mechanically. "Outward-facing" means reachable by a non-member or changing
  an external contract, NOT "a user can see it"; on a web app the loose reading catches every copy
  change, which is exactly how this gate over-triggered.
- **Visual/taste work Eric asked to eyeball first.** Say so on the PR: a `Held for taste…` line,
  `Platter: no`, or the `taste` label. A protected PR held for any other reason is boarded onto
  the platter by `ship platter adopt` (#7939; `scripts/platter-sweep-decide.mjs` reads those signals).

For these: `scripts/ship.sh open` to create the PR, but do **not** arm auto-merge.

## Batching — and the platter, for the carve-outs above

Prefer one PR over many (fewer pushes, fewer opens, fewer merges = less of every finite resource).
For ordinary auto-merging work: assemble athlete branches locally with `git`, verify once, `ship
open` once.

For the **carve-outs** — the changes Eric merges by hand — that same shape is the **platter**
(#1343). The boundary never moves; only its cost does: without the platter, each protected-path change
costs Eric a separate hand-merge.

```
scripts/ship.sh platter open <item-branch>   # cut platter/<date> off main, board item 1, open it HELD
scripts/ship.sh platter board <item-branch>  # catch up to main; board the next item; push; refresh the ledger
scripts/ship.sh platter ledger [--body]      # the table (or the whole PR body), read from git
scripts/ship.sh platter sync                 # re-post the ledger; refuses if the range ≠ GitHub's count
```

- **One commit per item; either button lands it** (2026-11-01: 20 of 27 landings were squashes
  despite a body that said never). A merge commit keeps the items in `main`'s history, so `git
  revert <item sha>` drops one; a squash collapses them, and one item then reverts through
  `scripts/ship.sh platter revert <pr> <sha>`, which fetches `refs/pull/<pr>/head` (GitHub keeps it
  after deleting the branch) and reverts the one commit onto a fresh branch off `main`. The PR
  body says so above the fold; `node scripts/platter-merge-scan.mjs` reports whether every landed
  item's commit is still fetchable.
- **Nothing red boards.** `board` runs `npm run verify` on the post-board tree and un-boards the
  item on red. This matters more than it looks: `pipeline.yml`'s `verify` triggers on `pull_request:
  branches: [main]`, so a PR based on a platter branch runs **no CI at all** — the platter PR is the
  union's first CI run, and local verify per board is the only per-item proof that exists.
- **Never a workspace.** A conflicting item catches up to `main` on its own branch and re-boards;
  nothing is ever fixed on the platter. `board` does merge `main` into a platter that is behind
  before it squashes, then boards with `main`'s copy of `ship.sh` (#5390): a catch-up, so the
  item commit holds only the item's own files. If `main` conflicts with a boarded item it aborts
  and the platter is re-opened; `--no-merge` refuses instead of merging.
- **No same-file fence.** Feast mode's "two items must not touch the same file" comes from parallel
  athletes. The platter boards sequentially onto one integration branch, so same-file items are fine
  in order — a conflict is just an item that has to catch up first.
- **Cadence:** ship the platter when `node scripts/digest-scan.mjs --due` says a digest is due (5
  landed commits, or the 7-day heartbeat). An item ships alone instead only when it is **hot**:
  `scripts/incident-scan.mjs` names an unlearned incident it fixes, or a deploy is blocked on it.
  Anything else waits for the cadence — "it feels urgent" is not the test.
- **It is never armed**, by two independent mechanisms: `--hold` applies `hold-merge` (which
  `pipeline.yml`'s arm job skips) and the diff is protected (which `checkarm` refuses, exit 5).
- **`--hold` labels.** Any held PR, platter or not, gets `hold-merge` — so "what is waiting on
  Eric?" is a label query rather than a guess.
- **A hold needs one of three reasons, said on the PR:** the diff is protected (`envelope-scan`
  says blocking), Eric asked in his own words to hold *this* PR, or a design call you name on the PR
  for his eyes before it ships. "Submit it, I'll merge it" is permission, not a hold: ship it on the
  default. A label added by hand is the same decision as `--hold`. A wrong hold costs more than
  it looks: the PR drifts into conflicts while it waits, and the session cannot lift its own hold
  without his word (#7672 sat five days on that misread; `docs/LESSONS.md`, 2026-11-22).
- **`--hold` waits ~20s after promoting, then checks `verify` once** (#4168). The draft's own run can
  cancel the real `verify` and leave a skipped check, which branch protection reads as a pass. If
  the latest `verify` is skipped or cancelled, ship adds a marker to the PR body. That edit fires an
  `edited` event, which starts a real run. The output says when it did this. `SHIP_REVERIFY_WAIT`
  sets the wait.

## Stacked slices

A slice that builds on an unmerged PR stacks on it instead of waiting (Eric, 2026-11-12).

- **Open the child with `base` set to the parent's branch**, so its diff shows only its own slice.
  Its PR body carries the line `Stacked on #<parent>` above the fold. Lanes and scripts read that
  line to find the parent.
- **After every push to the parent, merge the parent's branch into the child** (merge, never
  rebase). `stack-sync` refuses a child that lacks the parent's final head, because keeping the
  child's side would silently revert a parent review fix pushed after the child was cut.
- **When the parent squash-merges**, GitHub deletes the parent's branch and retargets the child to
  `main`. The child still carries the parent's original commits, so merging `main` conflicts on every
  file both touched.
- **Then, on the child branch:** `node scripts/stack-sync.mjs <parent> --push`. It proves that
  `main`'s copy of each conflicting path is exactly the parent's final head copy, keeps the child's
  side, commits the merge and pushes with `--no-verify` (CI runs the suite). If `main` changed a path
  after the parent's head, it aborts and names the paths: that merge is a real one to read by hand.
  `--dry-run` shows the plan and commits nothing.
- **Never arm a stacked child, by hand or with `ship.sh automerge`. It arms itself once its base is
  main.** `ship.sh automerge` refuses a PR whose base is not `main` (exit 7), and
  `stuck-pr-scan.mjs` does not report one as stuck.

## Mechanics & traps (this skill owns the landing detail)

- **Verify while you work, not at the push.** After a batch of commits, start
  `bash scripts/verify-locked.sh` with `run_in_background`; it stamps the tree green, and the
  pre-push hook then skips that exact tree instead of running a 10–15 minute verify at push time.
  On 2026-11-17 a session pushed 7 times and waited out a fresh verify on every one. Check a push's
  own exit status: `push; echo EXIT` reports the echo's success, not the push's.

- **No `git stash`, ever.** It has silently dropped stashed edits in this environment (the incident
  is banked in `docs/LESSONS.md`). Branch-first (`git checkout -B <branch> origin/main` *before
  editing*) makes stash unnecessary.
- **Commit subjects are lowercase-led** — commitlint rejects a capitalized first word, including
  proper nouns ("PRs", "Barad-dûr"). Conventional-Commit types; imperative mood.
- **PR bodies go over REST (`ship.sh`), never through the GitHub MCP write tools** — those silently
  strip `<details>`/`<summary>`, so the whole brief lands above the fold while the tool reports
  success (`docs/LESSONS.md`, 2026-08-25). `ship.sh checkbody` lints the *file*, not what GitHub
  stored. If a body must go through the MCP tools anyway, keep the below-fold content short, then
  re-read the PR and count the `<details>` before calling it done.
- **Promote drafts immediately.** Some Claude Code environments force every PR open as a draft —
  that is a property of the tool, never a readiness judgment. A lingering draft is a throughput bug
  twice over: drafts can't auto-merge (silently converting a trivial PR into a request for Eric's
  attention), and drafts skip `verify` (`docs/LESSONS.md`, 2026-08-14 — draft-by-default once merged
  code with no CI at all). The moment a PR opens: mark it ready (the pipeline's arm job then arms it after integration
  tests), unless a carve-out genuinely applies.
- **The merge-arming axis is whose token arms it, not REST-vs-native** (2026-08-22). Native
  auto-merge lands as the identity that ARMED it; arming with `GITHUB_TOKEN` produces a push that
  triggers no workflows (GitHub's loop guard) — it took out the deploy, the receipt scan, and the
  stall audit at once, silently. Arm with a real identity. `node scripts/deploy-lag.mjs` answers
  "is `main` actually deployed?"; the full story lives in that script's header.
- **Catching a branch up to `main` (a merge conflict, or `ship open`'s stale-base guard below): use
  `git merge origin/main --no-edit`, never a hand-written message.** commitlint requires
  Conventional-Commit format and only exempts git's own auto-generated `Merge branch 'X' into Y`
  text — a custom sentence fails the commit-msg hook (`docs/LESSONS.md`, 2026-09-04). `ship open`
  never verifies a branch that's behind `origin/$base` (same date's lesson): it merges `origin/$base`
  in with `--no-edit` first, and refuses when that merge conflicts or under `--no-merge`, because local
  `npm run verify` tests the checked-out tree, not the actual PR-merge state, so a stale base can
  pass locally and still fail CI on a check that only exists once `main`'s own newer commits are
  folded in.
