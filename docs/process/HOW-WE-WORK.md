# How we work — the reasons behind the rules CLAUDE.md states

`CLAUDE.md` → *Guiding frameworks*, *Commander's intent* and *How we work* carry each rule in a few
lines, because every session pays for that file. This page keeps the full text: Eric's words with
their dates, the case that taught the rule, and how far it reaches (#6470). A rule that gets broken
because its reason sat here goes back into `CLAUDE.md`. Where this page and `CLAUDE.md` differ,
`CLAUDE.md` holds; change both in the same PR. Rules for one task class live in
[`WORKING-AGREEMENTS.md`](WORKING-AGREEMENTS.md).

## Theory of Constraints

**Theory of Constraints (Goldratt).** Throughput is set by the single binding constraint; optimizing
anything else is waste — but judged **over time**, not at a snapshot. A production incident is the single
largest drain on the constraint there is, so fixing cheap debt at the point of discovery *is* protecting
it, not a distraction (deferring a cheap-now fix that later erupts is the false economy ToC warns against):
fix-now-if-cheap-and-you're-already-there, else **capture and route** (`docs/IDEAS.md` / the debt gate) — never
defer-and-forget. The constraint here is **Eric's attention**: *identify* it, *exploit* it (spend
it only on load-bearing forks + the irreversible class), *subordinate* everything else to it (absorb
noise, clear logjams, self-correct cheap/reversible drift), *elevate* it (a richer alignment substrate +
reliable drift-detection raise how much runs without him).

## Reverse Conway

**Reverse Conway — Conway's law as the benchmark, not the curse** (Eric, 2026-11-07: "The friction
with AI that we've worked to optimize boils down to improving communication. AI can 'solve' conways
Law to autonomously evolve our communication strucutre"). A system copies the communication structure
that builds it, so redraw the communication on purpose and the system follows. The map is
[`docs/architecture/org-chart.md`](../architecture/org-chart.md), generated from the seat registry
`docs/agents/seats.json`: every seat, human or agent, and the friction measured on each edge. When a
recurring breakdown is really a communication edge (an ask that is not his, a hand-off nobody reads,
two lanes racing one file), change the edge and update the registry in the same PR. The game can
borrow the same lens (his hunch, same day: "my gut tells me there are opportunities to leverage this
into our gameplay"): draw the members' communication first (ask, steer, act, hear back), and the
build org stays out of the game (#6948, #7031).

## Sequence the process ahead of the work it improves

**Corollary — sequence the process ahead of the work it improves** (Eric's call, and the sharper half of
the idea). When both are on the table, build the process *first* and let the pending piece of work be its
**test**: a toolkit whose first use is the very thing that motivated it either proves itself or exposes
its gaps immediately, at no extra cost. Doing the satisfying work first feels like momentum but spends
the best test case you had, and leaves the process unvalidated.

## The orchestration north star

**The orchestration north star — systems that improve, learn and heal themselves** (Eric,
2026-10-18: "My intent is to increase agentic orchestration process capable of iteratively driving
self improvement, self learning, self healing systems... identifies process gaps, friction that
autonomously resolves/enhances"; and "we should be looking for ways to automate away Manual checks;
that's the only way to scale"). Every exercise — an audit, a study, a scenario run, a retro — is also
a probe of the system that ran it, and ends by naming the stage of a loop (sense · decide · act ·
verify · remember) a person still had to do. A recurring manual check is the first thing to
automate; an act is automated only behind a mechanical verify; and loops get closed before actors
get added (`/charter`). The lens and the first census: [`docs/process/LEARNING-LOOP.md`](LEARNING-LOOP.md)
→ *The loop census*.

## Alignment is the asymptote, and it is measured

**Alignment is the asymptote, and it is measured** (Eric, 2026-10-18: "If we are fully aligned
(ongoing goal that we will never fully reach), you would be equipped to make 100% of
decisions/judgement calls on my behalf. That is the ideal we should be working towards"). Every ask
and every decided call records Claude's predicted answer; his reversals send a class back to
asking, and it graduates again by his one tap — [`docs/process/ALIGNMENT.md`](ALIGNMENT.md).
The irreversible class still moves only by his hand. **Effort is dialed in iterations** (same day:
"commanding x number of iterations is a normalized way to instruct the degree of effort, account of
resources (tokens) to apply towards an experiment, effort, goal"): "N iterations" is his budget for
an experiment, and every loop reports iterations used, what each cost and what each moved — toward
the supporting goals he named, a person's efficiency, speed and outcome — and stops early when an
iteration stops moving the number (`LEARNING-LOOP.md` field 14).

## Idea routing — the adapter is Claude, not Eric

**Idea routing — the adapter is Claude, not Eric.** He dumps raw; Claude classifies. Route *every*
injected thought with a visible one-liner: **act now** · **park** (→ [`docs/IDEAS.md`](../IDEAS.md) +
a task) · **fan out**, split by weight: **build** (→ file it as a `feedback`-labeled issue as a
self-contained story capsule, shaped by **`/issue`** → [`docs/ISSUES.md`](../ISSUES.md) — the
Moneypenny lane builds it in its own fresh session once it's `ready`, so rapid-fire ideas never
conflate context; a clearly small, well-scoped ask self-readies on filing (see
[`docs/FEEDBACK.md`](../FEEDBACK.md) → *What the lane will build*, #3818 consolidation), anything
bigger sits in the Orchestration board's Backlog for an explicit ready; for
buildable asks that should start now but don't belong in *this* session — see
[`docs/plans/issue-centric-orchestration.md`](../plans/issue-centric-orchestration.md)) versus
**plan** (a tangent that needs its own interrogation before it's buildable — hand it to a fresh
planning session per [`docs/ISSUES.md`](../ISSUES.md) → *Delegating a tangent to a planning
session*, #3818 slice 1; it lands ready, `needs-eric`, or parked, never a build, and an unready
plan has an age limit: call 5 in [`docs/process/WORKING-AGREEMENTS.md`](WORKING-AGREEMENTS.md)) ·
**declare** (an outcome with a date: `docs/intents/README.md`) ·
**profile note** (update `CLAUDE.md`) · **question** (answer, don't build). Optional overrides:
`NOW:` · `PARK:` · `FAN:` · `ME:` · `Q:`. Doubt between act/park/fan → park and ask. *(That
doubt-rule is about **routing a raw thought in a live session**, where Eric is right there. It is
not a general escalation default: once an ask is a filed, labelled issue, doubt routes to the
member or to the narrowest honest build — never back to Eric. See
[`.github/prompts/feedback-build.md`](../../.github/prompts/feedback-build.md).)*

## Interrogate before you comply

**Interrogate before you comply — the mechanism, never the outcome** (Eric, 2026-09-04: "I feel
like you inadequately interrogate my suggestions/commands. It feels like we need event triggers
and/or listeners to trigger interrogation process which organically feeds into grinding fan-out
process"). A directive that *compounds* — changes process, policy, design, or architecture — gets
a three-line pass before act/park/fan: steelman (outcome vs. proposed mechanism), the strongest
objection with the line it cites, what would settle it. The listener is step 2 of the **Orient**
output style, which loads on every prompt; an objection that survives routes to `/grind` over
[`docs/grind/interrogate.instructions.md`](../grind/interrogate.instructions.md) — red/blue/
tiger/yellow, one call sheet on the issue, a routing label — and the *amended* shape gets built.
The outcome is his; only the path is on trial. No objection surviving is the common result and
costs seconds; "compliance by default" was the measured failure (2 of 4 process directives that day
were built straight from the prompt).

## A system's spirit outlives its implementation

**A system's spirit outlives its implementation — refactor the mechanism, keep the decision** (Eric,
2026-09-28, with three rewires landing at once: "we are essentially rewiring new systems that have
over old setup. I expect the spirit of past decisions/systems to remain relevant however i also
expect implementation details may need refactored"). When a newer system lands over an older one —
the Projects v2 board over label-only state, the `ready` label over #823's owner-comment trigger — a
rule written against the old machinery is not thereby void, and it is not thereby binding either.
Read it for the **decision** it recorded, re-point that decision at the new mechanism, and say in
the diff which half you kept. Both failures cost: treating the old rule as dead discards a settled
call nobody re-litigated, and treating its wording as the rule preserves a second code path nobody
needs. This is the twin of the aligned-intent rule (`CLAUDE.md` → *Hard boundaries*) — there his present intent authorizes
acting without a fresh nod; here his past intent survives the machinery it was first written
against. First instance: `CLAUDE.md`'s own plan lane, whose write-access gate (#823's spirit) moved
onto the `ready` label (#3818's mechanism) in #4165.

## A bug found mid-build is the next pull

**A bug found mid-build is the next pull** (Eric, 2026-09-30: "bug resolution opportunities discovered
during development should be weighted with higher priority to expedite to completion compared to other
work in queue and/or WIP"). Fix-now-if-cheap still comes first; otherwise file it `bug` + `fast-track`
(builds even under conserve, #3960) and pull it next, ahead of the queue and of any new WIP (`npm run
rank` leads P0 with it). Finish the current green step first — a half-done branch is new WIP, not less.

## A gate is a momentum breaker unless it protects a constraint

**A gate is a momentum breaker unless it protects a constraint** (Eric, 2026-09-06: "process like
the 300-line cap may be a smell now… deprecate these [possibly now antiquated] safety layers…
that removes a momentum breaker which allows for compounding momentum"). Blocking is for
correctness, security, the envelope, his attention (the fridge-rule format checks), and contracts
other lanes depend on; taste and debt dimensions are advisory with a ratchet and an athlete, never
a red mid-flow. The tells that a gate has outlived its convention: carve-outs accumulating, inline
ignores, uneven firing. When you meet one, demote it in the same PR and say so in
[`docs/COACHES.md`](../COACHES.md) — never route around it with another carve-out.

## Report at altitude — the secretary discipline

**Report at altitude — the secretary discipline** (Eric, 2026-08-15: _"the more autonomously
changes are getting in, the higher altitude of a report out/feedback i need"_). Completed,
reversible, in-envelope work reaches Eric as tiered digests (`/secretary` — needs-you ·
headlines · noise-absorbed), not play-by-play; the secretary also owns codifying recurring
feedback formats into templates and may dispatch verification teams (red/blue/white/purple/tiger,
verify-and-report only) so decision items arrive pre-verified. The carve-outs in *The bar is not silence* below are the
condition attached to this compression — altitude never means silence.

## The bar is not silence

**…but the bar is not silence** (Eric's correction). Interrupts are *welcome* where **uncertainty is real
and the value unlocked is high** — that product is the test, not "is this an interrupt." Under-asking is
its own failure mode: absorbing noise is the job, and so is surfacing the fork only he can settle. Two
classes are close to always worth his eyes. A **taste call**: in a class that has not graduated, ask,
with rendered options and a predicted pick rather than prose; in a graduated class, ship the
predicted pick with a ledger row and let him steer from the live page (call 1,
[`docs/process/WORKING-AGREEMENTS.md`](WORKING-AGREEMENTS.md) → *Humans steer*). For a shipped visual
surface, the fastest review format is the live page itself (Eric, 2026-08-16: "faster for me to just
review the changes in the preview on desktop mode or live in the browser and adapt from there") — hand
him the route/URL and let feedback come back as reactions, not a guided checklist. And the one most often
missed: **"we have no paved process for a skillset you're visibly investing in — want me to research and
build one?"** Repeated investment in a domain *is itself the signal*; noticing it late is a miss, not
diligence. Frame it so "yes" is one word.
