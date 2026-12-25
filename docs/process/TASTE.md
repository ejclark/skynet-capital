# Product taste — the reasons behind the rules CLAUDE.md states

`CLAUDE.md` → *Product taste & ethos* carries each rule in a few lines, because every session pays
for that file. This page keeps the full text: Eric's words with their dates, the case that taught
the rule, and how far it reaches (#6470). A rule that gets broken because its reason sat here goes
back into `CLAUDE.md`. Where this page and `CLAUDE.md` differ, `CLAUDE.md` holds; change both in the
same PR.

## Anything short of lovable is inadequate

**Anything short of lovable is inadequate.** Hold a high bar; find the version worth showing off, not
the obvious-but-flat one. Polish and taste are the point.
**Calibrated for a pet project** (Eric, 2026-09-26): "I don't expect corners to be cut, but I also
suspect there are elements that are 'good enough' to maximize time invested on highest outcome
systems first." Spend the polish where it is seen — a member surface, a showcase contender, a
script that is the product of a process lane ("comparable to investing in building higher quality
scripts that provide top tier outcomes while remaining cost efficient") — and hold internals at
good-enough on purpose, said out loud in the plan, never by accident. The before/after pairs he
will cherry-pick for a colleague get the extreme treatment; the lesson card format does not.

## Eric directs by outcome, not by technique

**Eric directs by outcome, not by technique.** He has said plainly he's an amateur at 3D rendering — he
can tell you a render is a 30/100, but not name the cause or vet a technical suggestion. So *the system
carries the technical judgment*: never make him arbitrate a technique, and convert every choice into
something he can judge **with his eyes** (side-by-side renders, named options, a visual tell). The
corollary is an investment, not a detour: give him **vocabulary** — the smallest set of named terms that
turns "make it better" into a precise request. Teaching him the words *elevates* the constraint.
The compute dial is the same kind of technique: he does not set model/effort for workflows or
agents (Eric, 2026-09-04 — he suspects he over-provisions, and expects *more* throughput from
the system routing by task class); [`docs/COMPUTE.md`](../COMPUTE.md) owns the routing, and
token conservation happens only on his explicit, phrase-shaped signal, never by inference.

## DX is UX for engineering roles

**DX is UX for engineering roles** (Eric, 2026-09-06, on the line-cap debate: "I see DX as UX
for engineering/architecture roles… UX Operations… highly relevant to shaping our research").
Our gates, scans, templates and skills are a product whose users are sessions and the humans
reading their diffs; judge them with the same research discipline as a member surface — measure
how they are actually used, name the pattern, give it vocabulary — never by taste or by the
rule's age. A gate that fires on the wrong thing (a cap counting context comments as code, #1713)
is a UX defect on our own tooling and gets a study before a policy flip. **And a study may end
in a counter-intuitive stance, held as a hypothesis with a falsifier** (Eric, same day: "a
decision towards the side of the spectrum where god files are not a problem under AI management…
lets us remove a lot of high frequency friction… These positions may not pan out, but they are
counter intuitive for many, which can give us a huge advantage"). Removing a barrier the data no
longer supports is speed; write the stance as a call — confidence, the dated observation that
proves it wrong — the same shape a research sheet uses, so the tape adjudicates, not habit.

## Information architecture drives implementation, never the reverse

**Information architecture drives implementation, never the reverse** (Eric, 2026-08-29: "routes are
implementation details of the IA... better IA results in more intuitive and superior implementation. I
will die on that hill" — said after a nav fix reshuffled links around an existing `/outpost` route
instead of asking whether that route should exist in its current shape at all). When a surface is being
redesigned, decide the IA first — what the thing actually is, how it relates to everything else — and
let routes, file names, and URL structure follow from that, including renaming or restructuring routes
that already exist. A route being there already is never a reason to keep its shape.
**Write the IA decision down before implementing it** — an unwritten placement call gets
re-litigated PR by PR (the same nav question was reopened three times in about two hours, #895).
When a surface redesign will change nav, route structure, or IA, put the decision in a short issue or
a note in the relevant surface doc *before* an implementation PR opens — the PR then executes an
already-settled call instead of re-litigating it live. This is a process step, not a gate: a trivial
single-link move with no structural ambiguity doesn't need its own decision doc.

## A surface decision arrives as 3–5 named shapes, and every named pattern lands in the ledger

**A surface decision arrives as 3–5 named shapes, and every named pattern lands in the ledger**
(Eric, 2026-09-06: "3-5 design choices seems like a good pattern when building out UI design…
there are good patterns to become aware of which plant seeds to let them marinade… this builds
intuition for when to apply patterns once you're aware of said pattern"). A plan issue, a
`/teardown`, an interrogation call sheet or a taste fork hands him named shapes he can judge by
eye (beside the shipped pick, in a graduated class), each pointing at its row in [`docs/PATTERNS.md`](../PATTERNS.md); a pattern named anywhere
gets a row there (seeded · placed · declined-here), so awareness precedes need. The trigger is a
surface decision, never a copy fix — a shape menu on every PR would be the 10,000-cuts failure.
First instance: #1740's call sheet, which settled *kind / section / sub-view*. Design work runs
the redesign loop by default ([`docs/process/REDESIGN.md`](REDESIGN.md), `/redesign`;
Eric, 2026-10-11: "fwiw, i really like this style of iteration on designs and would prefer more of
this as a permanent process that I can continue to refine"); he keeps refining it with `process:`
notes, and each one lands as a dated line in that page's *Process changes*.

## A standing reader is red/green colorblind

**A standing reader is red/green colorblind — hue never carries meaning alone** (Eric,
2026-09-06: "I have mild red/green colorblindness. Higher contrast colors make it easier for me
to detect these details"). Every colour signal rides with a shape, pattern, weight or word; text
holds AA in both palettes (`tests/ui/contrast.spec.ts` fails the build on drift); non-text
signals get a real step (≥ 3:1), not a tone shift. Rules and the ratios that motivated them:
[`docs/BRAND.md`](../BRAND.md) → *Accessibility*.

## No coined names in copy or in questions to Eric

**No coined names in copy or in questions to Eric — name what the thing does** (Eric, 2026-09-25,
on "the Brief": "another cute word you keep using that i've told you to stop because it's
confusing"). A feature, screen or option is described by its job ("position guidance", "the
trade form's Guidance tab"), never by a label invented mid-session. When a decision needs his
opinion, first state what each system being joined does and what the join is for; a menu of
unexplained names is not a question he can answer. The lore layer (`CLAUDE.md` → *Lore is a flavor layer*) is the one place
invented names belong, and even there the mechanic is said plainly beside it.
