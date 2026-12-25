# Operations and the ship loop — the reasons behind the rules CLAUDE.md states

`CLAUDE.md` → *Operations* and *Ship loop* carry each route and rule in a few lines, because every
session pays for that file. This page keeps the full text: Eric's words with their dates, the case
that taught the rule, and the mechanism's detail (#6470). A rule that gets broken because its reason
sat here goes back into `CLAUDE.md`. Where this page and `CLAUDE.md` differ, `CLAUDE.md` holds;
change both in the same PR.

## Grinding through a batch of near-identical chores

"grind through a batch of near-identical, mechanical chores" (the same fix/skill/command applied
across many files/PRs/branches/tickers, low judgment per item) → **`/grind`**
(`.claude/workflows/grind.js`) — fans a chain of steps across items via `pipeline()` at the
per-step-kind floor in [`docs/COMPUTE.md`](../COMPUTE.md) — never a tier chosen for economy.
`steps: [{kind:"script"|"instructions"|"skill"|"prompt", ...}]` composes
a check → fix → re-check chain (`"script"` for an exact command, `"skill"` to fan an existing
`.claude/skills/<name>/SKILL.md` like `/decompose` across a batch, `"instructions"` to point at a
reusable `docs/grind/*.instructions.md` chore spec); `promptTemplate` alone covers a one-off. See
[`docs/grind/README.md`](../grind/README.md) for the step-kind grammar and the
`*.instructions.md` format. Not for cross-item synthesis or a design call, or for anything
touching `envelope.json`'s protected class — those want a purpose-built pass or Eric's gate, not
a cheap fan-out (a `/governor` athlete's own WIP=1 throttle is deliberate for the same reason —
check before fanning a skill/agent that already has one). A run wider than the work spigot's
current position allows is refused outright, with the number to re-batch it in — never truncated.
Every fan-out prints its price line and launches; it waits for Eric only above the thresholds in
[`docs/process/WORKING-AGREEMENTS.md`](WORKING-AGREEMENTS.md) → *Humans steer*.

## The work spigot

**"stop everything" · "conserve tokens" · "we have spare quota before the reset"** → the **work
spigot** (#3960): one `work-mode:<halt|conserve|normal|surge>` label on the tracking issue that
every autonomous lane reads before it pulls — the build lanes' in-flight cap, the research lane's
per-tick ceiling, a `/governor` cycle's athletes, a `/grind` run's width. `npm run work-gate`
answers "may I, and how much?" (it folds in the #2946 spend breaker); the numbers are
`work-mode.json` and nowhere else. Who may turn it (Eric, 2026-09-30): `halt` and `normal`
anyone, `conserve` only on his explicit phrase ([`docs/COMPUTE.md`](../COMPUTE.md)), `surge`
his alone — raising a cap is the spend class. Every non-normal position carries an `until <date>`
comment and reads as `normal` once it passes, so a forgotten throttle can't starve the repo; a
`bug` + `fast-track` issue still builds under `conserve`, and nothing builds under `halt`.

## A bottleneck surfaced by fan-out

**A bottleneck surfaced by fan-out** (Eric, 2026-09-04: "given we are fanning out process, I
expect a number of new bottlenecks to surface... capture and delegate pursuit of opportunities to
integrate superior solutions") — ToC's own corollary: elevate one constraint and the next binds.
The moment a constraint is *measured* (a rate limit hit, a WIP throttle blocking a batch, a shared
file every lane races, a manual step every session repeats), file it with **`/issue`** + the
**`bottleneck`** label — a capsule with the evidence and its `**Before:**` number, not a hunch — and let
`docs/grind/research-bottleneck.instructions.md` pursue it: a grind run over the open
`bottleneck` issues finds the superior *existing* solution first (bespoke last), battle-tests it,
and leaves a call sheet + routing label (`feedback` / `needs-eric` / `next-slice`) on the issue.
Capture is every session's job the instant it's measured; pursuit is delegated, never Eric's.

## Screenshots of someone else's app

**Screenshots of someone else's app** ("Fidelity's mobile app is amazing", "use this for
inspiration", "reverse engineer this") → **`/teardown`** — redacts first, names the patterns
and the mechanic under each, a borrow / adapt / skip call sheet with falsifiers, a gap table
that reads our code, the vocabulary to ask with next time; lands on the plan issue, images in a
private artifact only (Eric, 2026-09-05, after the Fidelity study: "reverse engineering would be
a good research skill to develop… getting concepts on our radar to add tools to our toolbox").

## A finished Claude Design session

**A finished Claude Design session** → one of the two paths in [`docs/HANDOFFS.md`](../HANDOFFS.md)
— mark the canvas boards `build` and fire the design lane with one tap, or attach the session's
export to a Claude Code session with a one-line ask (Eric, 2026-09-24: "attaching the artifact
from the claude design session is enough for you to take it from here"). Either way Eric's own act
is the go signal; a saved canvas or an idle bundle triggers nothing.

## Drawing or reviewing any diagram

**Drawing or reviewing any diagram** (a PR picture, an issue, a plan's lifecycle, an architecture
page, a reply) → **`/mermaid`** — the type by story, the delta grammar, GitHub's actual renderer
facts and one reference card per type, loaded only then (Eric, 2026-09-25: expert on demand, no
standing tax). Who reads it: [`docs/READERS.md`](../READERS.md).

## Learn everything about X

**"Learn everything about X and fold it into our process"** (a tool's deeper capabilities, a
respected practitioner's repo) → the anatomy in
[`docs/process/CAPABILITY-ADOPTION.md`](CAPABILITY-ADOPTION.md): read exhaustively ·
census what we already do · map the surfaces · ground-truth the runtime · gate first · on-demand
reference · slices as learning loops on a plan issue with a state block. Instances: #3748, #3769.

## Merge posture

**Merge posture** (Eric, 2026-08-20: with Claude authoring ~100% of PRs, a standing pre-merge taste
gate makes him the constraint on everything — severely softened). Structural, feature, and visual PRs
all auto-merge; his taste review happens **live, post-merge** — hand him the deployed route and adapt
from reactions. Hold a PR pre-merge only when he asks, or when Claude has a specific taste fork worth
his eyes before shipping (say so on the PR, and open it with `/ship` and `--hold`:
`scripts/ship.sh open "<title>" --body-file <f> --hold` applies `hold-merge`, which
`pipeline.yml`'s arm job skips). The irreversible carve-outs (workflow files,
credentials/spend/outward-facing) still never auto-merge — **but they board a platter, one touch
per cadence, not one held PR each** (Eric, 2026-09-04: "10 PRs consolidated into 1 or a few PRs
result in fewer touch points... at a higher altitude the ideology still holds up that changes are
part of a singular change" — the items are implementation details he doesn't care about). Same
shape as `/governor` feast mode, pointed at the irreversible class: every protected-path change
that is already green on its own branch boards the open platter as one commit; the platter is a
held PR whose body is a ledger (item · why · verify evidence · revert sha); it merges with a
**merge commit, one commit per item** (the one carve-out from squash, so a bad item reverts
alone); nothing red ever boards. There is no same-file fence — items board *sequentially* onto
one integration branch, so that rule stays with feast mode's parallel athletes (#1347). The
boundary itself never moves — he still merges it; the cost of clearing it drops from N to 1. Mechanism: #1343.
Full merge policy: `.claude/skills/governor/SKILL.md`. Eric will not remember these names — that
is expected and fine; the docs are the memory.

## Branch off the latest main

Branch off latest `origin/main` per change **before editing** (`git fetch origin main && git
checkout -B <branch> origin/main` — fetch first: a cached ref can be genuinely stale or diverged
from the real tip, not just a few commits behind, docs/LESSONS.md 2026-09-04) — branch-first means never needing `git stash`, which is **banned here** (it has silently dropped edits). Small
focused PRs; squash-merge on green; Conventional-Commit subjects, **lowercase-led** (commitlint
rejects a capitalized first word — even "PRs"/"Barad-dûr").

## Auto-merge is the default at open

**Auto-merge (SQUASH by native GitHub auto-merge) is the default at open** — opt-*out*, not opt-in;
hold only for Eric's ask or the carve-outs. **Draft is a harness artifact, never a judgment:
promote it at once.** `pipeline.yml`'s `arm auto-merge` job arms it after `verify` **and**
`integration tests` pass; never arm by hand (#4094: three PRs merged mid-integration-tests,
2026-09-30). A lingering draft is a throughput bug — drafts can't
auto-merge AND skip `verify` (`docs/LESSONS.md`, 2026-08-14).

## Solo-dev review substitute

**Solo-dev review substitute:** with no second engineer, the gates are the reviewer. For
substantive PRs run `/code-review` (and `/security-review`
when the diff touches auth, tokens, input parsing, or anything outward-facing) before opening —
but **commit first, and in a fresh worktree set `origin/HEAD` first** (`git remote set-head
origin -a`). Both skills harvest `origin/HEAD...`, so on uncommitted changes they review an EMPTY
diff and report clean — assurance over nothing (`docs/LESSONS.md`, 2026-08-26, #612). The Coach
gates (`arch:scan`, `dupe:scan`) run inside the test suite ([`docs/COACHES.md`](../COACHES.md)).

## An agent isolated in a worktree

**An agent isolated in a worktree: Claude Code's worktree check reads every Bash command** and
refuses what it cannot show stays inside: git aimed at another checkout (the real protection, never
worked around), a loop or `$(…)` around git, `bash file; echo $?`, `bash -c` whose text names git,
a variable as an argument to sed or node, `find` with `( … )`. On 2026-11-01 those cost 148 agents 129 failed calls.
Spell paths out, even long ones. The tool already reports a non-zero exit, so `echo $?` adds
nothing. Anything longer goes in a script file in your scratchpad, run as `bash <file>`, aimed at
your own worktree. Rail 2 of [`docs/DELEGATION.md`](../DELEGATION.md) has the rest. A workflow agent that ends its turn is done: wait in `until` loops.
**Its first call is `bash scripts/wt-start.sh <branch>`**, which installs `node_modules` the safe
way (a reflink or hard links, never a symlink: #5548). On 2026-11-17 two agents that skipped it
symlinked the primary's install by hand to get biome running.
