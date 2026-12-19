# Engineering Practices — Skynet Capital

These are the non-negotiables. They exist so the codebase scales to many personas and a
live dashboard without turning into a swamp. Every PR is held to them.

## Architecture decisions

Significant, hard-to-reverse decisions (a new host, an auth model, a data-flow seam, a CI/CD
pipeline) are recorded as [Architecture Decision Records](adr/README.md) in `docs/adr/`. When a
PR makes such a decision, add an ADR in the same PR. Routine changes don't need one.

## Stack

| Concern | Tool | Why |
|---|---|---|
| Language | TypeScript (strict, ESM) | Types are the cheapest documentation and the first test. |
| Lint + format | [Biome](https://biomejs.dev/) | One fast tool, zero-config drift. `npm run lint` / `lint:fix`. |
| Unit / BDD tests | [Rstest](https://rstest.rs/) (`@rstest/core`) | Fast, Vitest-compatible API, globals on. `npm test`. |
| Browser / E2E / autonomous scripting | [Playwright](https://playwright.dev/) | Reserved for the dashboard's E2E layer and any browser-driven data-gathering or execution. Not needed by the headless engine yet. |

`tsc` runs with `strict`, `noUncheckedIndexedAccess`, and `verbatimModuleSyntax` — the
compiler is the first line of defense, so we keep it maximally paranoid.

## Test-Driven, Behavior-Driven

- **TDD:** write the failing spec first, then the code that makes it pass. Tests are not an
  afterthought — they are how we design the interface.
- **BDD, not implementation testing:** specs assert on *observable behavior* — the intents a
  persona produces, the fills a broker returns, the equity after a cycle — never on private
  fields or call counts. This is what lets us refactor internals freely.
  - See `tests/personas/news-fader.spec.ts`: it feeds a market and asserts "sells the position",
    with no knowledge of *how* the decision is reached.
- **Test doubles — the vocabulary that keeps this rule enforceable, not just aspirational**
  (Fowler, "Mocks Aren't Stubs"): a **stub** answers a canned call, a **fake** is a working
  shortcut implementation (fine, both classic style), a **mock** asserts on *how* it was called
  (call count, call arguments) — that's the coupling this rule forbids. "Mock" the noun (a test
  double) is fine; "mock" the verb, as in *asserting on the mock's call history*, is the anti-
  pattern. `scripts/test-quality-scan.mjs` flags `toHaveBeenCalledTimes`/`toHaveBeenCalledWith`/
  `.mock.calls`/`spyOn` in a new spec as an advisory note (never gated — a real system boundary
  can be a legitimate exception a script can't judge, docs/ISSUES.md's same taste-is-never-gated
  doctrine).
- Spec structure mirrors behavior: `describe("when <situation>") → it("<expected behavior>")`.

### Visual regression — the widest HONEST frame, never the widest frame

Playwright screenshots (`e2e/**`) are the suite's visual sense. Three rules, in order — each one
was earned by a measurement, cited where it was taken (#3325, 2026-09-19):

**The CI check is named "integration tests", not "e2e"** (#3333, 2026-09-19 — "e2e" reads as
testing a live/deployed system, and misled a reader). The directory, npm scripts (`test:e2e*`)
and internal job id say `e2e`; `integration tests` is the CI display name alone. `playwright.config.ts`'s
`webServer` builds the checked-out commit fresh and boots it as a throwaway local server against
static `fixtures/offline/**` data, on both its CI triggers (pull request and push to `main`). It
is always testing a candidate build, never the running Fly.dev deployment — `scripts/smoke.sh` in
the `deploy` job is the only check that touches the real deployed app, and it runs separately,
post-deploy.

1. **Determinism is a precondition, not a tolerance setting.** Every screenshot spec calls
   `freezePage()` from `e2e/determinism.ts` before `page.goto` — seeded `Math.random`, pinned
   clock, reduced motion, and a bundled mono face (`e2e/fonts`) under every named family in the
   mono stacks, so the OS's installed fonts never choose the glyphs (#8014). A render that does not reproduce cannot be adjudicated by a diff, by a
   human *or* by an AI reviewer; the tolerance is not the fix. The tell that this rule is being
   broken is a screenshot scoped small "because it's flaky", or a `maxDiffPixelRatio` that keeps
   creeping up. `/login` had both: clipping to one text element kept the corruption under a 0.02
   tolerance until it drifted to 0.07–0.08 and would have failed the next code-touching PR.
2. **Default to the whole frame; scoping narrower needs a stated reason in the spec's own
   comment.** A clipped shot only ever catches regressions inside its clip — the footer, the
   below-the-fold layout and anything escaping its container are invisible to it. Scope narrower
   for *sensitivity* (one surface needing a tighter tolerance than the page can carry), never to
   dodge nondeterminism — that is rule 1's job.
3. **"Whole frame" means the viewport unless the page genuinely scrolls.** `fullPage: true` is
   not automatically wider. It resizes the layout viewport to capture, which clears canvas
   bitmaps; on a fixed-viewport composition like `/login` that returned a baseline with the entire
   cinematic stage WIPED and ~40% dead space, 1.39MB for strictly less information than the 1.1MB
   viewport shot. Use `fullPage: true` on real scrolling document pages; use the viewport on
   fixed compositions, and say which you chose and why.

Baselines are committed PNGs, so they carry repo weight — one per surface, not one per component.
Re-baseline with `npm run test:e2e:update`, and never as a reflex: a diff is a finding until
something explains it. Baselines are Linux-only, so off Linux re-baseline from CI's own run:
`node scripts/rebaseline-from-ci.mjs <pr>` saves each failing shot's expected, actual and diff for
reading, then `--run <id> --apply --commit` copies the actuals over the baselines. It refuses
anything that is not a pixel mismatch on an existing baseline. A cloud session, whose proxy refuses
the artifact's blob host, adds `--from-git`: it reads the same report from the
`refs/ci-shots/pr-<n>/run-<id>` ref that pipeline.yml's `ci shots` job pushes on a failed PR run,
once that job is on main (#8295).

### Requirements in EARS (the upstream half of BDD)

Before the failing spec, state the **requirement** in **EARS** (Easy Approach to Requirements
Syntax). One requirement per statement, a **named system**, a single **verifiable** response, the
word **shall**. Five patterns cover ~everything; reach for the simplest that fits:

| Pattern | Template | Cue |
|---|---|---|
| **Ubiquitous** (always true) | `The <system> shall <response>.` | — |
| **Event-driven** | `WHEN <trigger>, the <system> shall <response>.` | WHEN |
| **State-driven** | `WHILE <state>, the <system> shall <response>.` | WHILE |
| **Unwanted behavior** | `IF <condition>, THEN the <system> shall <response>.` | IF/THEN |
| **Optional feature** | `WHERE <feature is present>, the <system> shall <response>.` | WHERE |
| **Complex** | combine, e.g. `WHILE <state>, WHEN <trigger>, the <system> shall <response>.` | — |

**EARS *is* our BDD grammar, one layer up** — the mapping is mechanical, which is why we adopt it:
the `WHEN/WHILE/IF/WHERE` clause becomes the `describe("when …")`, and the `shall <response>`
becomes the `it("<response>")`. So one EARS line ⇒ one spec.

> **EARS:** `WHEN the persona sees the position at its take-profit target, the persona shall close it.`
> **Spec:** `describe("when the position hits its take-profit target") → it("closes the position")`.

Write EARS acceptance criteria in plans, issues, and PRs; the `/ears` drill
(`.claude/skills/ears/SKILL.md`) classifies a raw request into these patterns and scaffolds the
matching specs. Anti-patterns EARS kills: vague "should/support/handle", compound requirements
(one `shall` per line), and unverifiable responses (if a spec can't assert it, rewrite it).

**A shared cap over a growing set of entities gets its arithmetic run at design time, not
discovered live** (Eric, 2026-09-17, on `/api/wire`'s 30-row page cap silently hiding a member's
own older trades: "our concern is identifying constraints at scale... one user having more than 30
trades, two users having 15 trades, 5 users having 6 trades — basic math problems"). For a cap,
the question is not "how much data exists" (a five-person league with modest activity crosses the
exact same cap a thousand-user one would) but "how many entities share this one fixed budget, and
what does each one's slice look like at plausible N." When an EARS criterion introduces a
limit/cap/page size shared across participants, personas, symbols, or any other growing set, state
the per-entity math in the same breath — a sentence, not a model: "at 5 active participants this is
6 rows each," caught by reading the requirement, never by waiting for real accounts to hit it.
`tests/arch/pagination-consumer.spec.ts` catches the one specific failure mode this produced (a
paginated contract with zero client consumers); it cannot catch the design gap itself — that's a
review habit, not a mechanical gate.

**For runtime cost, volume is the question: price a read at the ledger's length a year out, not
today's** (#4612 slice 10). The cap rule above sets volume aside; cost cannot. The reads that
OOM-killed production twice (#4425, #4519), and 10 of the 16 defects #4612's audit traced, each
merged with only empty or fixture-sized data as runtime evidence. Every append-only store here
grows with no retention, so a request or boot path that reads a whole ledger, or builds an object
per row, gets slower and heavier each day with no code changing. Three checks price it, so review doesn't have
to remember:
- `npm run stability:budget` runs the built server in a 512 MB container on 180 days × 12
  participants and clicks what a member clicks. CI runs it on every PR that changes what the server
  ships, and memory and breakage block.
- `scripts/whole-read-scan.mjs` fails a new whole read on a request or boot path.
- `scripts/intl-scan.mjs` fails an `Intl` formatter built inside a function body.

A heap cap (`--max-old-space-size`) is not memory evidence: formatter memory is native, so measure
RSS. A held fold that falls back to a whole read when its store lacks `since` is still a whole
read in production if a wrapper drops the method (#6597).

**Automated enforcement.** The red-green-refactor loop is backed by deterministic gates, so the
suite runs whether or not anyone remembers:
- **Pre-commit** (husky) auto-formats staged files; **pre-push** runs the full `npm run verify`
  (typecheck + lint + tests) and blocks a red push.
- **CI** re-runs verify on each PR; auto-merge only fires on green. The ratchet gates (arch, dupe,
  clone, dead, dep-graph, spec-gap, incidents, doc-rot) run inside its test suite as advisory
  reports that never turn it red (`tests/support/advisory-scan.ts`).
- Shared test data lives in `tests/support/builders.ts` — specs state only the fields they care
  about. No copy-pasted fixtures.

### Member playthroughs — the acceptance line is the step (#7031)

A change a member can see (a file under `.claude/rules/member-surfaces.md`'s paths, or a server
response that surface renders) carries its acceptance line into a playthrough step. The steps live
in `e2e/journeys/<member>.journey.json`; the schema is [`docs/members/README.md`](members/README.md),
and CI plays every step before a PR merges (the default `npx playwright test`, which the
integration-tests job runs).

1. **Write the step first, from the acceptance line.** Add a step to the member the change is for,
   or edit the step whose EARS line the change alters; its `ears` is the issue's or plan's line
   word for word, and its `expect` asserts the outcome that line asks for.
2. **Watch it fail on `origin/main` before the code.** Run it there
   (`npm run test:e2e:journeys -- -g "<member>.*<step id> —"`) and say in the PR body that it was red. A step
   that passes before the change proves nothing about the change.
3. **Never mark it `known_gap`.** That mark is the ratchet for a defect already found and not yet
   fixed; a step written for the PR's own acceptance line is expected to pass when the PR lands.
   Deleting or loosening an existing step to get green is a finding, never a fix.
4. **A change with no member-visible effect adds no step**, and says so in one line of the PR body.

These steps are a regression net, not a stand-in for a person's look at the rendered screen: the
journeys once passed every screen Eric then found broken (`docs/members/study/README.md`).

## DRY, with a bias toward one owner per concept

- Valuation math lives once in `src/domain/portfolio.ts`. The engine, guards, and reports all
  call it — nobody re-derives "equity".
- Risk lives once in `src/engine/guards.ts`. Personas never check cash or limits; the engine
  clamps every intent through one guard pipeline. Add a limit there and every persona inherits it.
- Signal math (momentum, sentiment) is computed by the market-data port, not inside personas.

## Decomposition — explicitly named modules, no dumping grounds

A generic `utils.ts` becomes a junk drawer that does everything and is safe to change nowhere.
We don't have one, and we won't add one. Instead:

- Helpers live in the **explicitly named module they belong to**: portfolio math in
  `domain/portfolio.ts`, persona-reasoning helpers in `personas/persona.ts`, risk in
  `engine/guards.ts`.
- If a helper doesn't have an obvious named home, that's a signal the concept it serves hasn't
  been named yet — name it and give it a file, don't file it under "utils".
- **Co-locate intent with structure.** Record *why* next to *what* — a header comment, a cited contract
  doc — so the reasoning can't drift from the code it governs (`src/three/pieces/eye-shader.ts` narrates
  why each attempt failed and cites `docs/art/EYE.md`; that's the gold standard). Intent kept in a distant
  doc rots; intent co-located can't. Structure is Graphify's job, intent is the memory layer's — pair them.
- **WHY earns its place; WHAT/history doesn't.** A comment stating a non-obvious invariant (the gold
  standard above) is intent. A comment whose only content is a bare issue/PR number, "used by X", or
  "added for the Y flow" is narration — git blame and the PR already carry that, and it rots the moment
  the number stops being resolvable.
  `node scripts/comment-bloat-scan.mjs` flags the "only content" case (advisory, `docs/COACHES.md`'s
  Comment-bloat Coach); a WHY that cites its source with `(#N)` is kept. A longer history paragraph
  is not something a pattern can judge: `/code-review` and `reviewer` weigh it against this split.
- Folder structure encodes the architecture, so structure alone tells you where behavior lives:

```
src/
  domain/     pure types + pure math (no I/O, no mutation)
  ports/      interfaces at the system boundary (BrokerPort, MarketDataPort)
  adapters/   concrete implementations of ports (in-memory for tests, Alpaca for the paper account)
  personas/   strategies — pure decide(context, portfolio) => intents
  engine/     orchestration + risk (owns the cycle, owns the guards)
```

## Ports & Adapters (Hexagonal)

The engine depends on **interfaces**, never on concrete brokers or feeds. That's what lets the
same engine drive the in-memory paper simulator in tests and a live Alpaca paper account in
production with no code change. New execution or data backends are new adapters, nothing else.

## Component libraries & consistent look/feel

UI is built from a shared component library — reusable, modular
components with one source of truth for look, feel, and behavior. No bespoke one-off widgets,
no god components. The same principle the backend already follows, applied to the frontend.

Where that layer lives today: primitives in `app/src/ui/` (barrel `index.ts`, contract in its
README), indexed by the generated `app/src/ui/CATALOG.md` (`npm run ui:catalog`) — read it before
building a part. Domain widgets stay in `app/src/shell/`; root `src/ui/` is the legacy server-side
string-HTML helpers, which the React app does not import. Extract a primitive only after a shape
repeats three times or a house rule fixes it, never ahead of need — the study behind this is
`docs/research/component-library-study.md`.

## State management — the deliberate stance

The question of whether a tool like **Redux Toolkit** helps is really a question about
*legibility*: a single, explicit, serializable state shape with typed transitions is far cheaper
to read, extend, and reason about (for humans and for agents) than mutations scattered across
modules. We buy that principle in full. Where we apply it differs by layer:

- **The dashboard (React, `app/`): TanStack Query + Zustand.** Server state and client state are
  different problems, and each has a purpose-built home: Query holds the server's copy (the board
  snapshot, patched in place by the SSE stream via `setQueryData` — see `app/src/live/channel.ts`),
  Zustand holds what only the client knows (connection status, seq position —
  `app/src/live/connection.ts`). Both are explicit, typed, serializable, and inspectable; the
  server/client boundary is visible in the code instead of by convention inside one store.
- **The headless engine: adopt the *pattern*, not the dependency.** Engine and account state is
  already an explicit, typed, serializable shape (`Portfolio`, `CycleReport`) with transitions
  modeled as data (`OrderIntent` → `OrderResult`). That is a reducer in spirit. Pulling a
  React-oriented state library into a Node trading loop adds weight for no gain — the value is the
  *shape and the discipline*, and we already have those. If the engine's state graph grows complex
  enough to warrant a formal event-sourced store, we revisit then, with that evidence in hand.

The through-line: state is explicit, typed, and serializable everywhere, because that is what
makes the system cheap to extend — including by an agent reading it fresh.

## Lovable DX / UX

- Every `OrderIntent` carries a human-readable `reason`. Replaying a session reads like a
  narrative, which is exactly what the weekly touch-point recaps and the learning loop need.
- `npm run lint:fix` and `npm test` are the whole inner loop. Fast feedback, no ceremony.
- Errors are values where it matters: brokers return a rejected `OrderResult` with a `reason`
  rather than throwing, so callers handle outcomes uniformly.
- **A member surface never carries a placeholder for work that is not `ready`.** A cell, column,
  field or glossary term whose only content is a dash "until #N lands" is residue of an unbuilt
  plan: cut it and bank the shape in `docs/PATTERNS.md` (*declined here*). The two honest waits
  are an empty state keyed to *data* (it says what fills it) and a fog door
  (`docs/FOG-OF-WAR.md`: a capability withheld behind an earnable rung, named). Neither cites an
  issue number in member copy. First instance: Model projects, #5961.

## Change communication — commits & PRs are documents

Commits and pull requests are the project's durable record: how a non-author (a teammate, a future
bot, Eric six months on) reconstructs *what changed and why*. As engagement grows, more members will
read PRs to follow along — many **analytical but non-technical** (they think like engineers without the
formal background). Write for them. Structure follows the inverted pyramid: **most important first, the
weeds below the fold.**

**Commits — concise and articulate.** [Conventional Commits](https://www.conventionalcommits.org)
(enforced by commitlint), lowercase-led subject, imperative mood ("add", not "added") — the classic
[Chris Beams rules](https://cbea.ms/git-commit/). The subject says *what*; the body says *why* and any
non-obvious *how*. One logical change per commit — in-PR commits are working granularity that helps a
reviewer (and Claude) navigate before merge.

**Squash-merge is configured to use the PR title + PR description**, so on `main` the **PR description
becomes the squash commit's body** and `semantic-release` analyzes it. Two consequences: the **PR title
must be a valid Conventional-Commit subject** (it becomes the commit subject and drives the version
bump), and the **PR description — not the in-PR commit bodies — is the durable record**. Write it as the
thing a future reader will `git log` on `main`.

**Issues — the same contract, one audience wider.** An issue is read by a human deciding whether to
care *and* by a zero-context build session that has nothing else. One-line ask, metadata table, 2–4
talking points and a picture above the fold; the brief inside one `<details>`. Grammar and the
research behind it: [`ISSUES.md`](ISSUES.md); gate: `npm run issue:lint`; drill: `/issue`.

**PRs — picture first, then a fold** (mirror [`.github/pull_request_template.md`](../.github/pull_request_template.md);
picture grammar: [`PICTURES.md`](PICTURES.md); structure machine-checked by `scripts/ship.sh checkbody`):

1. **The picture** — the fridge rule: something judgeable by eye in ~10 seconds, before any prose.
   Chosen by change type (before/after screenshots for UI, a Mermaid picture that parses under GitHub's version (`npm run mermaid:lint`) for structure, a
   table for config), captioned, SHA-pinned. Trivial change → no picture section at all, so the
   body opens with its Summary (#9711): the honest skip *is* the proportional form, and
   `comms-scan` still counts it. A `feat`/`fix`/`perf` touching `app/` or `src/` cannot skip.
2. **Summary** — 1–3 bullets, ≤120 chars each, plain language: what ships. A changed route earns a
   "Review live after deploy: /route" bullet — the live page is Eric's fastest review format.
3. **`Needs from you` — only when a human decision gates this merge.** A `> [!IMPORTANT]` callout,
   still above the fold, one numbered line per decision (closed question or named choice, reason
   trailing). Omitted entirely on the ordinary PR; present ⇒ open ready for review with
   auto-merge unarmed (`ship open --hold`) — never a draft, which skips `verify` and reads as
   unfinished work (Eric, 2026-09-04, #1304)
   (same rule as issues — [`ISSUES.md`](ISSUES.md) rule 7, Eric 2026-08-30).
4. **Everything else below the fold** (`<details>`): Why, EARS acceptance criteria, the file-level
   walkthrough, trade-offs (link an ADR for hard-to-reverse calls), verification, risk/rollback,
   follow-ups. The weeds are one click away; the top stays a ten-second read.

**Quality bar — succinct & high-signal.** The description is `main`'s commit body; make every line earn
its place:

- **Lead with the outcome, not the process.** The top is what's *true after merge*, judgeable at a
  glance by a non-technical reader.
- **Don't restate the diff.** The diff already shows *which lines* changed; the description says *why it
  matters* and *what it enables*. Cut any bullet that just narrates code.
- **1–3 Summary bullets.** If the Summary needs more, it's probably two PRs (or a batched suite whose
  bullets should each name a shipped capability, not a step).
- **No filler, no hedging.** Drop "this PR does…", "various improvements", "as requested". Name the *one*
  non-obvious decision, not every obvious one.
- **Pictures tell the truth.** Every node/edge names something real in the diff; the picture states what
  changed, never how good it is; the caption carries provenance. Full honesty rules: `PICTURES.md`.

Keep it proportional — a typo fix is one Summary bullet, not a populated template (don't tax
flow with ceremony; see the interrupt-economics principle). The template is a layout to populate, not a
checklist to satisfy.

### Guarding the shared record (higher-stakes trust)

Members are welcome to open issues suggesting *how information is presented* — clearer summaries, better
templates, naming. These are valuable. But changes to the **shared communication standard itself** (this
section, the PR template, the commit convention) shape everyone's environment, so they clear a **higher
review bar** than a feature: Claude reviews them **at Eric's level of scrutiny**, because a well-meaning
but muddying change can quietly pollute the record and hurt everyone's experience. This is the
autonomous-contribution trust ladder applied to the record: additive/display contributions are low-risk;
edits to shared standards are not, and are gated accordingly (see
[`LIVING-UNIVERSE.md`](LIVING-UNIVERSE.md)).

### Releases and the protected `main`

`semantic-release` runs on every push to `main` (the `deploy` job) and does three things: work out the
next version from the Conventional-Commit history, create the **git tag + GitHub Release**, and bump
`package.json` **in the runner's workspace** — which is the same workspace `flyctl deploy` then ships,
so the deployed app reports the correct version (`src/server/auth/app-version.ts`).

**It deliberately does NOT push the version bump back to `main`**, so `.releaserc.json` leaves out the
`@semantic-release/git` plugin: branch protection correctly rejects a direct push (`GH006: Changes must
be made through a pull request. Required status check "verify" is expected.`), and a release step that
pushes to `main` fails **every deploy**. The version of record is the **git tag**, not the
committed `package.json`, so the repo's `package.json` version will lag; that is expected.

To restore the committed bump, the release identity needs a branch-protection bypass on `main` (an
Eric-only governance change) — then `@semantic-release/git` can be added back.

### When `main` goes red

`main` is red when a `Pipeline` run on a push to it fails: `integration tests` (two PRs, each green
alone, that regress together — `pipeline.yml` runs the suite again after every merge for exactly
this) or `release · deploy` / `release · deploy bots` (a failed smoke test rolls back to the
previous image on its own). Both `verify` and
`integration tests` are required checks, so a red on a PR blocks its merge; a red on `main` blocks
nothing and reddens every branch cut from it. On 2026-09-30 one stale screenshot baseline on `main`
turned 19 of the next 34 branches' first `integration tests` run red in six hours; outside that
window it was 1 in 119 (#4211).

Two things happen without anyone: the repair lane (`moneypenny-repair.yml`) files one
`[ci] Pipeline — <job>` issue labelled `ci-failure` and starts a session on it, and
`npm run incident:scan` counts the run until `docs/LESSONS.md` names the fixing sha. What a session
does:

1. **Check `main` before debugging your own red.** `gh run list --workflow pipeline.yml --branch
   main --event push -L 3` — if `main` fails the same spec, your branch inherited it; don't fix it
   there.
2. **Look for the `ci-failure` issue before diagnosing.** If one is open, comment on it before you
   start, or leave it to the repair session — two sessions once built the same fix in parallel
   (`docs/LESSONS.md`, the #4359/#4360 entry).
3. **Fix `main` with one PR.** Revert the culprit when the cause isn't obvious in minutes;
   re-baseline a screenshot only after looking at the diff image and seeing the intended change.
   Never skip the spec or re-run until green — since 2026-09-30, no commit has gone from red to
   green on a re-run, so a red is a real red.
4. **Unstick the branches.** Once `main` is green, merge `origin/main` into each branch that
   inherited the red (a merge commit, never a rebase or force-push) so its checks run again.
5. **Bank it.** `/retro`, ending in a `docs/LESSONS.md` entry that names the fixing sha.

## Instruction files — one home, present tense

An instruction file is anything a session or lane reads as orders, e.g. `CLAUDE.md`, a skill or a
lane prompt; the one list is `scripts/instructions/scope.mjs`. Its reader has nothing but the text,
takes every sentence as current, and cannot ask which of two copies is right. Write them by three
rules:

1. **One rule, one home.** State a rule in exactly one file; every other file that needs it links
   to that home (`docs/ISSUES.md` → *Ready — the one definition*) instead of restating it. A fact
   gets the same treatment: link the file that owns a count, a threshold or a label name (the
   constant in the script, `work-mode.json`) rather than copying the value. Why: two copies drift
   apart, because an edit reaches one and the reader of the other follows the old rule. Files that
   disagree were the largest class in the 2026-10-04 instruction audit (its counts are in #5318),
   67 of 275 raw findings.
2. **Rules are in the present tense.** Write the rule as if it were the only version there ever
   was: no "used to", "no longer" or "is now" measured against a version the reader never saw, and
   no PR or incident story inside the rule. A pointer to where a mechanism lives (its plan issue,
   the citation behind a number) stays; the story of how the rule got there belongs in the PR,
   `docs/LESSONS.md` or `git log`. Why: the reader cannot see the old version, so the comparison
   tells them nothing, and it turns false the next time the rule changes (52 of the audit's 275).
3. **A quoted reason stays.** Eric's words with their date — `(Eric, 2026-09-06: "…")` — are the
   rule's why, not its archaeology: they let a session carry his intent to a case the rule never
   named. Rule 2 never strips them.

Two checks hold these after the fact. `npm run agent-surface:scan` notes, as advice, history in a
rule file (what it fires on: `scripts/instructions/history.mjs`). The instruction-drift chore
([`docs/grind/instruction-drift.instructions.md`](grind/instruction-drift.instructions.md)) is the
model's read of every changed instruction file for files that disagree, stale facts and rules
written as history; its check C has a before/after for rule 2.

## House gotchas (recurring traps)

- **A spec red on one machine is a finding about that machine.** Fix the machine's path or file it;
  never skip the spec to get green. The verify queue's specs were skipped on macOS in #6324 because
  they failed there. They were right: the queue did nothing on a Mac for six days, and that is where
  the fan-outs run (`docs/LESSONS.md`, 2026-11-01).
- **A script's direct-run check is `if (isMain(import.meta.url))`** from `scripts/is-main.mjs`
  (#7046; `scripts/study/` takes it from `./compat.mjs`). Node resolves `import.meta.url` through
  symlinks and leaves `process.argv[1]` as typed, so a raw comparison of the two skips `main()` and
  exits 0 silently on every macOS `/tmp` path. `tests/arch/is-main.spec.ts` fails on a raw one.

- **The inline login-canvas JS is a TS template literal** — no backticks or `${}` inside it, ever
  (the recurring TS1005 trap: the embedded script lives inside a template string, so those tokens
  terminate or interpolate the host literal).
- **The React shell is fluid — never cap a view in bare pixels** (Eric, 2026-09-04: "the page
  template should be fluid and take full screen real estate", every view, present and future). The
  frame fills the window up to `--shell-max` and the stage takes the rest; a view sizes its panels by
  shape with `var(--col-read)` (forms, prose) or `var(--col-wide)` (grids, lists) from
  `app/src/styles/theme.css`. `tests/ui/fluid-shell-css.spec.ts` fails any `max-width: <n>px` in a
  view stylesheet — a 640px card looks right on a laptop and leaves two-thirds of a monitor empty.
- **New styles start from the phone and break only at the named widths** — phone ≤ 700 · tablet
  ≤ 860 · panels ≥ 1024 · bench ≥ 1280 (`docs/BRAND.md` → *Four named widths*; JS imports them from
  `app/src/shell/widths.ts`). Write the base rule for 390px and widen with `min-width` at one of
  those edges; a new number in a media query needs a reason stronger than "it looked right here".
  Existing off-set widths are not mass-rewritten — `npm run breakpoints:scan` lists them.
- **Honor `prefers-reduced-motion` for anything animated** — every animated surface needs the
  reduced-motion path, not just the cinematic ones.
- **`lightweight-charts` throws under `happy-dom`** (`app/rstest.config.ts`'s test environment) —
  `createChart` calls `getRgbStringViaBrowser()` to resolve a colour via a detached element's
  `getComputedStyle`, and happy-dom hands back the raw hex instead of `rgb(...)`, which the
  library's parser rejects (`Failed to parse color: #191919`). Not a canvas problem — a null 2D
  context is tolerated fine. Fix: pass a small custom hex parser via `layout: { colorParsers: [...] }`
  (`LayoutOptions.colorParsers`, `typings.d.ts`) — verified end to end (candles + a volume overlay +
  a second pane all construct, `chart.remove()` tears down clean). Prefer not mounting the chart in
  specs at all where possible — spec the pure data-mapping layer (bars → series data) instead; use
  the `colorParsers` shim only for a deliberate mount smoke-test. The package's licence is
  **Apache-2.0**, not MIT, which carries an attribution clause the library satisfies by default via
  `attributionLogo: true`; leave that option alone unless Eric routes a `docs/BRAND.md` call to
  remove it. (#2017 Phase 1 chart-section spike, 2026-09-08.)
