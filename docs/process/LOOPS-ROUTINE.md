# The loops Routine — what one daily session does, and when it does nothing

Plan #7311, slice 5. The Routine's prompt on claude.ai says little more than *"Follow
`docs/process/LOOPS-ROUTINE.md` in this repo."* The steps live here, in a reviewable file, so the
claude.ai side cannot drift from them. **Armed 2026-11-11 on Eric's word in chat** ("Yes, daily"):
`daily-loops`, `trig_01LowrNbHyLV24CMCqcYSNm3`, no connectors, and its row is in
[`docs/ROUTINES.md`](../ROUTINES.md) (house rule: arming is his, and the row is part of arming).

## Why a clock at all

Both loops are event-driven by design: the audit starts at 6 merged code PRs, the flip starts when the
lanes' pullable queue is below the work dial's cap. What no repository event does is *notice* either
condition: a merge is not a tick for the flip, and a queue draining is not a tick for the audit. One
daily read of both due-checks is the cheapest honest notice: a quiet day costs two REST reads for the
due-checks and ends there (ROUTINES.md → *No-op must be free*); the scorecard (step 6, #8199) adds
about 20 more, the price of sensing #8161's numbers every day. The platter sweep (step 4, #7939)
rides the same clock for the same reason: a held PR going green, or main moving under the platter,
is no event either; a quiet day costs one more read.

**The debt step (step 7, #4527) is the one step that runs every day the dial allows, due or not.**
The four debt eyes name a target nearly every day, and before this step only a surge started a
governor cycle: 0 of 41 reps from 2026-11-07 to 12-07 began outside one, while duplication went
294 → 460 and dead code 282 → 418 (the 12-08 call sheet on #4527). Call 4 of
[`WORKING-AGREEMENTS.md`](WORKING-AGREEMENTS.md) → *Humans steer* gives a seat only Eric's phrase
starts an event or a schedule, and #8161 settled that a step on this Routine is a doc PR, not a new
arming. It goes last so the audit, flip, platter, graduation and scorecard never wait on a 45–90
minute cycle. Its free scan is the four eyes' `--candidate`, which are local and cost no REST read.

**Run time: daily at 10:00 America/Chicago, after the morning steer** (settled 2026-11-11, the
predicted answer to #7311's open question). The next surge measures whether a weekday-only schedule
would have missed a loop.

## The steps, in order

1. **Ask the dial.** `npm run -s work-gate`. Exit 3 (`halt`, or the spend breaker tripped) → reply
   "loops: halted, nothing run" and stop. Exit 1 → a control is unreadable: reply with the error and
   stop. `conserve` is not a stop (#7311: it halves the batch): `flip-due.mjs` halves its own list, and
   the audit run takes half of the printed `prs` (rounded up, `deep` ones first) and leaves `through`
   off, so the marker stays and the rest are listed again next run.
2. **Audit.** `node scripts/audit-due.mjs`.
   - `due: false` → note it, go to step 3.
   - `due: true` → run the `post-merge-audit` workflow with the `run:` args the script printed
     (`prs`, `through`, `file: true`). The filing and the marker move are the script's job
     (`scripts/audit-file.mjs`); the session files nothing by hand and edits no marker.
3. **Flip.** `node scripts/flip-due.mjs --json`. It is due when the lanes are starved **or** the pile is over the line (more than 20 un-readied `feedback` a flip could judge, or the oldest of them over 14 days; #8037, #9044: blocked, open-sub-issue parents and recent refusals do not count), and `because` says which. The list may carry `plan` issues untouched for 14 days.
   - `due: false` → note it, go to step 4.
   - `due: true` → run the `clear-path-flip` workflow with `{issues: [<the listed numbers>]}` (at most
     6), save its returned object as JSON, run `node scripts/clear-path-post.mjs <file> --dry-run`,
     and when that prints no refusal run it again without `--dry-run`. Exit 1 from the post script
     stops the flip and is reported, never retried in a loop.
4. **Platter** (#7939: every rubber-stamp merge reaches Eric as one platter PR, kept conflict-free).
   `node scripts/platter-sweep.mjs` prints `rebuild` (an open platter to re-open from main, or null)
   and `adoptable` (PRs held only because their paths are protected, and protected dependabot
   patch/minor bumps). Neither → note it, go to step 5. Otherwise, in this order:
   - `rebuild` set → `scripts/ship.sh platter rebuild <its number>`. Items that will not re-board
     are left off and named on the new PR and on their issues; nothing is fixed on the platter.
   - each `adoptable` PR, oldest first → `scripts/ship.sh platter adopt <number>`. A refusal (a
     red verify on the union, a conflict) is reported and the PR stays as it was; never retried in a
     loop. `refused` needs no action: those PRs keep their own path.
   - Every `adoptable` PR that did not end on the platter is kept for step 8 as `skipped #N
     (<reason>)`: the script's own refusal line, or why the step stopped before it (the rebuild
     failed, the session ran out of time). An adoptable PR never leaves this step unnamed (#8894:
     #8731 was adoptable from 2026-12-01 and two runs left it off with no reason anywhere). The
     digest's *Unseen* line names it too, with the same command, so a skip is caught next morning
     even if this line is never read.
5. **Graduate** (#7939 slice 3, rule 3 of [`ALIGNMENT.md`](ALIGNMENT.md)). Run
   `node scripts/moneypenny/answer-readback.mjs --ledger --apply`, then
   `node scripts/alignment-graduation.mjs --json` (advisory: it always exits 0).
   - Rows added by the read-back → commit them on a `docs/` branch off `origin/main` and open a
     normal PR with `/ship`, or carry them in the graduation PR below when there is one.
   - `unmapped` lists each class that meets rule 3 but has no row in `CLASS_MAP`, so nothing can
     graduate it (#8894). Keep each as `held unmapped <class>` for step 8; adding the row is its
     own reviewed PR (see *What it may not do*), never this run's.
   - `eligible` empty and `sendBack` empty → note it, go to step 6.
   - For each class in `eligible`: look for an open PR whose head is its `branch`
     (`gh api "repos/{owner}/{repo}/pulls?state=open&head=ejclark:<branch>"`). One is open → note
     it and skip. None → `git fetch origin main && git checkout -B <branch> origin/main`,
     `node scripts/alignment-graduation.mjs --body "<class>" > <scratch>/body.md` (first: once the
     row is written the class is no longer `eligible` and `--body` refuses),
     `node scripts/alignment-graduation.mjs --graduate "<class>"`, commit
     (`docs(alignment): graduate <class> to decide and report`), then
     `scripts/ship.sh open "<that subject>" --body-file <scratch>/body.md --hold`. One PR per class,
     never two classes in one.
   - For each class in `sendBack`: the same branch steps with `--send-back "<class>"` and a normal
     `/ship` PR (no `--hold`): sending a class back only returns asks to him, so it needs no tap.
   - Then `node scripts/profile-scan.mjs --misses --route` (#8197): every miss no line in
     `docs/members/eric.md` or `docs/READERS.md` cites as `ALIGNMENT <date> · <ask id>` goes to ONE
     ready `feedback` issue (opened, or its body refreshed), which the build lane closes by editing
     the profile. `profile clean` → nothing filed. Keep `profile <clean|routed N>` for step 8.
6. **Scorecard** (#8199, the sense step of #8161 stage 3). `npm run -s loop:scorecard -- --json`
   prints #8161's six numbers, each with its goal and its source, and a ready-made `clause`. It
   always exits 0 and never gates: a row it cannot read says `unavailable`, one whose source is not
   built yet says `pending`. Keep the `clause` for step 8. This step decides and builds nothing: an
   off-goal row is reported, never acted on here. About 20 REST reads.
7. **Debt** (#4527: one governor cycle a day, so the debt coach no longer waits for a surge). Last on
   purpose; see *The debt step* above. The allowance is step 1's `caps.governorDispatches`: 4 at
   `normal` (one rep per coach), 1 at `conserve`, 8 at `surge` (`halt` never gets here).
   - **An open cycle PR → skip.** `gh api 'repos/{owner}/{repo}/pulls?state=open&per_page=100' --jq
     '.[] | select(.head.ref | startswith("refactor/governed-cycle-")) | .number'`. A number → keep
     `governor skipped (open #N)` for step 8 and dispatch nothing. Yesterday's cycle still in CI is
     open work, and today's reps would only collide with it.
   - **A cycle still running → skip.** A running cycle has no PR yet (#9251). It claims its cycle
     branch before it dispatches (the claim bullet below, #9355), its reps push their own branches,
     and the PR opens only after the last wave (`.claude/skills/governor/SKILL.md` step 2). The
     chore's WIP and collision checks read open PRs only, so they cannot see it either. So read the
     pushed branches:

     ```bash
     git fetch -q --prune origin '+refs/heads/main:refs/remotes/origin/main' \
       '+refs/heads/refactor/governed-cycle-*:refs/remotes/origin/refactor/governed-cycle-*' \
       '+refs/heads/refactor/decompose-*:refs/remotes/origin/refactor/decompose-*' \
       '+refs/heads/refactor/dedupe-*:refs/remotes/origin/refactor/dedupe-*' \
       '+refs/heads/refactor/bury-*:refs/remotes/origin/refactor/bury-*' \
       '+refs/heads/test/backfill-*:refs/remotes/origin/test/backfill-*'
     { git log -1 origin/main --grep='^refactor: governed cycle' --format='%ct landed'
       git for-each-ref --format='%(committerdate:unix) %(refname:lstrip=3)' \
         'refs/remotes/origin/refactor/governed-cycle-*' 'refs/remotes/origin/refactor/decompose-*' \
         'refs/remotes/origin/refactor/dedupe-*' 'refs/remotes/origin/refactor/bury-*' \
         'refs/remotes/origin/test/backfill-*'
     } | awk -v now="$(date +%s)" '$2 == "landed" { last = $1; next }
       $1 > last && $1 > now - 10800 { print $2 }'
     ```

     A branch printed → keep `governor skipped (running <branch>)` for step 8 (the first one
     printed) and dispatch nothing. A branch counts only when its head is newer than the last
     governed cycle on main **and** under 3 hours old. Rep branches stay on origin after their cycle
     lands, because `delete_branch_on_merge` removes only the PR head. On 2026-12-10 there were 147
     of them, so counting every one would skip every day. The reps of a landed cycle were all
     committed before its squash merge, so they drop out. Three hours is twice the 45–90 minute
     cycle, so a cycle that died with no PR stops blocking by the next day's run. The fetch is git,
     not REST, and takes under a second.
   - **Every eye clean → skip.** Run `node scripts/arch-scan.mjs --candidate`, `node
     scripts/dupe-scan.mjs --candidate`, `node scripts/dead-scan.mjs --candidate` and `node
     scripts/spec-gap-scan.mjs --candidate`. All four `candidate` null (or absent) → keep `governor
     clean` and dispatch nothing.
   - **Leave the dead-code rep out when a script does it.** `node scripts/bury-exports.mjs --next`:
     `next: script` → drop the `bury` item from the roster. The evening job in `print-dates.yml` takes
     that file for 0 tokens. `next: none` → drop it too. `next: waiting` names an open PR a rep
     would collide with → drop it and end the governor clause with `, dead code waits on #N`, every
     day it is true, so a forgotten PR never stops the clean-up unseen. `next: session` names a real
     judgment (a deletion), so the rep runs. No answer, or a failed command → the rep runs.
   - **Claim the cycle before dispatch.** Push the cycle branch now, before any rep starts (#9355).
     The guard above reads only pushed refs, and the first rep branch lands 10–35 minutes after
     dispatch (2026-12-07, -09 and -10), so an unclaimed cycle reads as "not running" for that
     long. The claim is one empty commit on `origin/main`, pushed without touching the working tree:

     ```bash
     git fetch -q origin '+refs/heads/main:refs/remotes/origin/main' \
       '+refs/heads/refactor/governed-cycle-*:refs/remotes/origin/refactor/governed-cycle-*'
     n=$({ git log origin/main --grep='^refactor: governed cycle' --format=%s
       git for-each-ref --format='%(refname:lstrip=3)' 'refs/remotes/origin/refactor/governed-cycle-*'
     } | grep -oE 'governed[ -]cycle[ -][0-9]+' | grep -oE '[0-9]+$' | sort -n | tail -1)
     n=$(( ${n:-0} + 1 ))
     c=$(git commit-tree -p origin/main -m "chore: claim governed cycle $n" \
       -m "claim $(date -u +%FT%TZ) $$-$RANDOM" 'origin/main^{tree}')
     git checkout -q --detach
     git push -q origin "$c:refs/heads/refactor/governed-cycle-$n" &&
       echo "claimed refactor/governed-cycle-$n"
     ```

     `<n>` is one more than the highest number in the governed-cycle merges on main and in the
     cycle branches already on origin. A cycle that opened no PR leaves its branch behind, so its
     number is never reused. The push only creates the branch, so if a racing session claimed `<n>`
     between this fetch and this push, git refuses it (the second `-m` is a nonce, so two claims made
     in the same second are never one identical commit that both pushes "succeed" with): the command exits non-zero, prints no
     `claimed` line, and this run keeps `governor skipped (claim refused)` and dispatches nothing.
     The push runs the repo's pre-push hook, and nothing else in it can refuse a claim (#9432). The
     claim has `origin/main`'s exact tree, so the hook's verify skips it (`scripts/verify-locked.sh`).
     The detach leaves HEAD on the same commit and touches no file, so a HEAD left on an earlier
     step's merged branch does not trip the hook's "origin/<branch> is gone" refusal.
     A cycle whose reps all fail leaves the claim behind with no PR. The guard stops counting it
     after three hours.
   - **Otherwise run one cycle** by `.claude/skills/governor/SKILL.md`, steps 3–5: the roster in
     `node scripts/cleanup-next.mjs --json` order, the `grind` workflow over
     `docs/grind/governor.instructions.md` (its price line prints and it launches), then the reps
     merged onto the claimed branch (`git checkout -B refactor/governed-cycle-<n>
     origin/refactor/governed-cycle-<n>` first, so every later push is a fast-forward) and one PR
     opened with `scripts/ship.sh open`, a ledger row per rep in the shape of #9028 and #9050. At `conserve`, dispatch
     only the first coach in the order and name the rest as deferred. At `surge`, the skill's waves
     apply.
   - **A rep that fails verify or push is left out of the cycle PR and is not retried in this run.**
     It is named in step 8 as `failed <drill>` and the next day's cycle starts from a fresh `main`.
     Nothing parks, and nothing asks Eric. A cycle where every rep skipped or failed opens no PR.
   - Keep `governor <clean|skipped (open #N)|skipped (running <branch>)|skipped (claim refused)|opened #N, R reps>[, failed <drill>, …][, deferred
     <drill>, …][, dead code waits on #N]` for step 8.
8. **Report in one line.** `loops: audit <due|not due>[, filed N bugs, M proposals] · flip <due|not
   due>[, readied N of M] · platter <clean|rebuilt #N → #M>[, adopted N][, skipped #N (<reason>); …] ·
   graduate <none|opened #N for <class>|PR open|sent back <class>>[, held unmapped <class>, …] · profile <clean|routed N> · governor <step 7's clause> · scorecard <n> open · <n> asks · <n> two-home · journeys
   <green|red|unknown> · phone <value|pending> · back <value|pending>` (the last clause is step 6's
   `clause`, verbatim; a number it could not read is `?`). A day with nothing due and a governor that
   is `clean` or `skipped` ends here: that line is the whole run. The Routine writes no digest of its
   own.

## What it may not do

- Edit a schedule (its own or another), the work dial, `envelope.json`, or `flip/refusals.jsonl` or the
  audit marker by hand (the scripts own them).
- Flip an issue the scripts did not list, or flip past the clear-path workflow's own refusals.
- Use `fast-track` beyond what `audit-file.mjs` applies (member, money and state findings, five a run,
  #6319).
- Run on a `due: false` day beyond the cheap reads: the two due-checks, the platter sweep, step
  5's ledger read, check and profile scan, and step 6's scorecard. Step 7 is the one exception, and
  only when an eye names a target and no cycle PR is open.
- Merge, arm or un-hold the platter, or push any branch but the `platter/<date>` it rebuilds or
  boards onto, step 5's `alignment/graduate-*` or `docs/` branches, and step 7's
  `refactor/governed-cycle-*`, `refactor/{decompose,dedupe,bury}-*` and `test/backfill-*`. It never
  force-pushes and never resolves a conflict on a platter.
- Merge or arm a cycle PR, retry a failed rep in the same run, dispatch past `governorDispatches`,
  hand-pick a debt target the eye did not name, or edit a `*-budget.json` upward (the drills' own
  `--update` only ever lowers one).
- Board a PR the sweep did not list as `adoptable` (a taste hold, a major bump, a red PR), or
  rebuild a platter it did not name.
- Merge, arm or label-strip a graduation PR, or open one for a class the check did not list as
  `eligible`. The graduation is his tap; `--graduate` refuses a class that is not eligible, and
  rule 4's classes (`CLASS_MAP` in `scripts/alignment-graduation.mjs`) never are.
- Edit `CLASS_MAP` to make a class eligible. Adding a class to it is its own reviewed PR.

## Kill switch

Pause the Routine in claude.ai → Routines. Both loops stay runnable by hand: the same two scripts and
the same two workflows, in a session. The debt step alone turns down with the dial (`conserve` → 1
rep, `halt` → none) or with a revert of the PR that added it; `/governor` stays runnable by hand.

## Falsifiers (copied from #7311, checked on the dated rows of [`LEARNING-LOOP.md`](LEARNING-LOOP.md))

- Audit: under 0.3 confirmed defects per audited PR across the next 30 audited PRs (check 2026-12-01).
- Flip: any hour on 2026-11-11..17 with admissible lane capacity and 0 pullable items.
- If the Routine runs a week and every run was `due: false` on both, the clock costs more than it
  notices: retire its row to *Retired* in the same change.
- Debt (#4527's 12-08 call sheet): by 2026-12-28, fewer than 20 rows in
  `loop-iterations/governor-*.jsonl` dated on days with no surge (#4153's surge comments), or a
  governed-cycle PR reverted. The cost to watch: about 8–9M tokens a day at `normal` (the ledger's
  mean is 1.94M a rep).
