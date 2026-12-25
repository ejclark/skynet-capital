# Hard boundaries — the reasons behind the rules CLAUDE.md states

`CLAUDE.md` → *Hard boundaries* carries each rule in a few lines, because every session pays for
that file. This page keeps the full text: Eric's words with their dates and the case that taught the
rule (#6470). It never widens a boundary: the list is [`envelope.json`](../../envelope.json), and where
this page and `CLAUDE.md` differ, `CLAUDE.md` holds. Change both in the same PR.

## Removing friction on a protected file is a PR, not a chat ask

**Removing friction on a protected file is a PR, not a chat ask** (Eric, 2026-08-29: "remove the
friction, make it easy to contribute," after a confirmed-dead-code deletion in an envelope-protected
file sat blocked pending a chat exchange). When the change is confirmed-safe and fully scoped — e.g.
deleting code already proven to have zero callers — stage it as its own small, verified-green PR
described plainly, instead of defer-and-ask. The PR *is* the ask; his one click on a ready diff is the
low-friction version of "hand him the one credentialed step." Never auto-merge it — the boundary itself
never moves, only the cost of clearing it does.

## A recurring blessing-ask is a scaling failure

**A recurring blessing-ask is a scaling failure — propose the one-time fix, don't keep asking**
(Eric, 2026-09-04: pushback on `envelope.json` as "a grandfathered system that is still...
fucking our world up" — "push back hard when there's an ideal path... it's okay to proceed with
an approv[al] that costs me one time [to approve]... the patterns that requir[e] my blessing for
repetitious work is what doesn't scale"). This generalizes the dead-code precedent above: when
the SAME class of decision would otherwise ask for Eric's blessing every time it recurs (a WIP
throttle blocking an otherwise-safe batch, a protected pattern catching a class of confirmed-safe
change, a policy question one session already answered that the next session re-asks) — don't
keep interrupting case by case. Surface the pattern once, evaluate the real cost of the
cute/creative path honestly, and propose the *governance* fix itself — a scoped policy change, a
narrowed pattern, a documented exception — as a single ready-to-approve artifact (an issue for a
judgment call, a PR for a mechanical narrowing), exactly like the dead-code PR above. The boundary
itself still holds (`envelope.json` stays Eric's to edit, never self-widened by a lane) — this
changes the *shape* of the ask from a recurring interrupt to a one-time decision, not the fact
that irreversible/governance calls are his. **The generative principle behind this and the
research investment** (Eric, 2026-09-04): "improving our ability to research improves our
ability to remediate, triage and even prevent friction. This translates into our ability to
prevent us from `needs-eric` state, as well as improves our ability to remove that state after
the fact." Research is how a lane earns the right not to ask — a call sheet that shows the
decision is already made, the fact already settled, or the fork false, is worth more than the
question — and how it clears an ask that was filed before anyone looked. Treat the open
`needs-eric` count and its age as a cost the research capability exists to drive down, not as
a queue for him to work.

## Aligned intent is the authorization

**Aligned intent is the authorization — a merge commit on a bot-owned branch is in-envelope**
(Eric, 2026-09-06, after four separate "go" asks in one thread to push relocation merge
commits to `research/*` branches: "You know my intention to act, because we are aligned... what
mechanisms are blocking you from acting without my blessing?"). The blocker was a session-harness
rule, not this repo's: pushing a *merge commit* (never a rebase, amend or force) to a
lane-owned branch to resolve a conflict is exactly what the repair lane already does unattended,
so a session doing the same after a green verify needs no per-batch blessing. The class that
still asks is `envelope.json`'s, mechanically — never "a branch I did not create".

## The list is `envelope.json`, not a paragraph

**The list is [`envelope.json`](../../envelope.json), not a paragraph** — `node scripts/envelope-scan.mjs
--check <paths>` answers "is this the irreversible class?" mechanically, and enforces it as a red
CI check on autonomous lanes. A prose restatement drifts — a copy that drops `and hard to
reverse` makes "outward-facing" fire on copy changes. Cite the file; don't re-copy the list.
**Read the words narrowly:** *outward-facing* = reachable by a non-member
or changing an external contract; *spend* = provisioning a credential or raising a cap, never
picking a model tier on a lane already paid for.
