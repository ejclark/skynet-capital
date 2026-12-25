# What moving to Cloudflare would take

**Status:** a map, not a plan in motion. Nothing here has been built, moved or paid for. The decision
it supports is [ADR-0009](adr/0009-move-to-cloudflare-in-pieces.md). If the steps are taken up, each
becomes a GitHub issue; this page stays as the evidence.

Checked against this repository at `af8f616` and Cloudflare's own docs, read 2026-12-25.

## The short answer

Move the edges, not the core. Three small steps are worth doing even if nothing else ever moves: a
nightly copy of the data somewhere other than Fly, a small read-only summary other apps can use, and
the research pages served as plain files. After that, stop and decide about the dashboard. Leave the
trading bots on Fly.

Money is not a reason to move. Today's bill should be about $8 a month, and the versions after a move
land between $5 and $18.

| | Today | After the first three steps | If the dashboard moves too |
|---|---|---|---|
| Screens and live prices | Fly | Fly | Cloudflare |
| Members' saved data | Fly disk | Fly disk, copied to Cloudflare nightly | Cloudflare |
| Research pages | inside the Fly image | Cloudflare | Cloudflare |
| Summary for other apps | none | Cloudflare | Cloudflare |
| Trading bots | Fly | Fly | Fly |
| Research and repair bots | GitHub Actions | GitHub Actions | GitHub Actions |
| Monthly cost (estimate) | about $8 | about $8 | about $9 |

## What runs today

The host is **Fly.io**, in its Chicago region, chosen in [ADR-0001](adr/0001-host-live-dashboard-on-fly.md).
Two apps, one small always-on machine each (shared CPU, 512 MB).

| Piece | Where | Leans on |
|---|---|---|
| Dashboard server (`src/scripts/serve-dashboard.ts`) | Fly app `skynet-capital` | one Node process that never sleeps; `skynet_data` disk; one Alpaca order-update connection per member account |
| The React screens (`app/`) | served by the same process | the built files in the image |
| Live updates to the browser | the same process | long open responses and what the process holds in memory |
| Clocks | timers in the process | broker re-sync each minute, history each 5 minutes, options every 30, volatility once a day |
| Members' data, about 47 store files | JSON and JSONL on the disk | `src/storage/json-file-store.ts` and `jsonl-store.ts`; whole files read into memory |
| Decision log | `decisions.db` on the disk | Node's built-in SQLite |
| Research shelf, 1,547 files, 48 MB | in the image, read from disk | a research merge rebuilds and restarts the app (#4420) |
| Sauron, the trading bot (`run-autonomous.ts`) | Fly app `skynet-capital-bots`, own disk | a 15-second loop in market hours; the login's only live price connection |
| Bridge between the two | Fly's private network | a shared secret and a private port |
| Research, repair and triage bots | GitHub Actions | not on Fly at all |
| Deploys | GitHub Actions running `flyctl` | seven workflows mention it |

Outside services stay the same wherever the app lives: Alpaca (paper only), Anthropic, Google and
GitHub sign-in, SEC EDGAR, Resend.

## Piece by piece

### Moves as it is

- **Screens and research files.** Cloudflare serves static files free and without a request cap, up to
  100,000 files of 25 MiB each on the paid plan and 20,000 on the free one [1][2].
- **Sign-in and live updates.** The logic is plain Node crypto and HTTP. The real server answered its
  health, board, research and desk routes and held the `/events` stream open in Cloudflare's local runtime.

### Needs changes

| Piece | Why | The change |
|---|---|---|
| Dashboard server | each object gets **128 MB** of memory [1]; we give Node 512 MB | read less at start and hold less, see "The limit that decides it" |
| Staying awake | an outgoing connection keeps an object alive for 15 minutes at most, then normal eviction applies [3][4] | a repeating alarm, plus reconnect-and-catch-up treated as normal |
| Store files | files written at run time do not last [5] | swap the insides of the two storage seams for the object's own database |
| `decisions.db` | `node:sqlite` is an empty stand-in there [6] | a 25-line adapter; look up at most 100 ids at a time (today `PERSONAS_CHUNK = 500`) [7]; no hand-written `BEGIN` |
| Clocks | timers die with the object | one alarm that works out what is due; alarms can run twice, so each job must be safe to repeat [8] |
| Bridge | no private network between the two hosts | a signed public route, or let the bots push |
| Deploys | `flyctl` | `wrangler`, with the same health check and roll-back |

### Fits badly

- **Cloudflare Containers.** The obvious lift-and-shift, since we already have an image. But "all disk is
  ephemeral by default" [9], and two always-on containers cost more (about $13) than Fly does today.
- **Sauron.** One live price connection per login, a 15-second loop and its own disk. Two copies
  running during a switch could trade twice. The gain is close to nothing.

### Stays where it is

- Research and repair bots on GitHub Actions, and every outside service.

## The limit that decides it

Memory. Measured in plain Node 22 with this repository's own load-test data and page list and a stub
broker, JavaScript heap plus buffers:

| Test data | Peak at start | Peak opening pages | Settled |
|---|---|---|---|
| 60 days, 6 people | 86 MB | 49 to 81 MB | 37 to 51 MB |
| 180 days, 12 people | 199 MB | 93 to 121 MB | 72 to 90 MB |

At the larger size it ran out of memory with the heap capped at 90 MB, and got through with the cap at
112 MB, peaking at 121 of the 128 MB allowed. So it fits a small league and sits on the edge at the
size we test for. That is too close to run on without slimming the start-up read first.

Read these as a warning, not a verdict: they come from Node, not from Cloudflare's enforced limit.

## What was tried

Offline, with made-up data, in Cloudflare's local runtime (wrangler 4.177.0). No account, no deploy.

| Check | Result |
|---|---|
| Node HTTP server and streaming inside an object | works |
| Skynet's server starts and answers | works, start takes 33 ms with small data |
| `node:sqlite` | fails |
| Making the `/data` folder | refused |
| `decision-db.ts` over the 25-line adapter | works, except the 500-id lookup |
| 100 ids in one query, then 500 | 100 works, 500 refused |
| Research files bundled with the code | about 57 MB of the 64 MiB allowed [1]: serve them as files instead |

**Not tried:** a real Cloudflare deploy, the enforced memory limit, real Alpaca connections, real
sign-in, EDGAR from Cloudflare's addresses, and the bots.

## The order

Each step works alone and can be undone alone.

| Step | What changes | What could go wrong | Way back | Size |
|---|---|---|---|---|
| 0. Read the true numbers | disk sizes from the hourly `[stores]` log line, and the real Fly bill | nothing | none needed | no PR |
| 1. Nightly copy | both disks encrypted and copied to Cloudflare storage, 30 kept, one practice restore | a copy nobody has restored is not a backup | switch the job off | 2 to 3 PRs |
| 2. Summary for other apps | Skynet sends one small line a day to a shared database, marked as paper money | paper totals mistaken for real money | stop sending | 2 PRs |
| 3. Research as files | the shelf is served from Cloudflare, so research merges stop restarting the app | stale pages | read from the image again | 2 to 3 PRs |
| **Stop and decide** | go on only for a clear reason: another long Fly outage, or a need for live Skynet data elsewhere | | | |
| 4. Make the server portable, still on Fly | database behind the two storage seams, shorter lookups, slimmer start | a data conversion bug | revert; old files kept beside the new | 4 to 6 PRs |
| 5. Shadow copy for two weeks | a second copy on Cloudflare with a separate test paper account | memory, dropped connections | delete the copy | 2 to 3 PRs |
| **Stop and decide** | go on only if memory stayed under 100 MB and no updates were lost | | | |
| 6. Switch the members | freeze, copy, flip the address, new sign-in return addresses | data written after the switch is only on the new side | flip back within a day; Fly kept stopped with its disk for 30 days; write the reverse copy first | 3 to 4 PRs |
| 7. Bots | stay on Fly; look again after 60 quiet days | two bots live at once | never run two; observe mode first | none planned |

Step 1 comes first because the equity history cannot be rebuilt, today's only copies are Fly's own
daily snapshots kept about five days ([DEPLOY.md](DEPLOY.md)), and a Fly host failure in October
took the site down for about 20 minutes and blocked bot deploys for about two days ([LESSONS.md](LESSONS.md)).

## Cost

Estimates from list prices, for one small league. The real Fly bill was not visible.

| Setup | Per month | How |
|---|---|---|
| Today | about $8 | two 512 MB machines at $3.69 [10] plus about $0.30 of disk; Chicago may differ |
| After steps 1 to 3 | about $8 | inside Cloudflare's free amounts [2][11] |
| Dashboard moved, bots on Fly | about $9 | $5 plan [2] plus one Fly machine |
| Everything moved | $5 to $17.50 | one always-on object uses 336,384 of the 400,000 GB-seconds included; adding the bots brings it to the line, and the next block is $12.50 [2] |
| Both as containers | about $13 | and no lasting disk |

Cloudflare's spending caps cover Workers and Durable Objects separately, apply to the whole account and
stop everything using that product until the next period. They do not cover stored data [12]. An account
shared with another app shares its cap and its outage, so decide on one account or two before step 5.

## Sources

Read 2026-12-25. The date is the one on the page.

1. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), Dec 22 2026
2. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), Dec 21 2026, and [static files billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
3. [Durable Object lifecycle](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/), Dec 22 2026
4. [Outgoing connections keep objects alive](https://developers.cloudflare.com/changelog/post/2026-06-19-outbound-connections-keep-dos-alive/), Jun 19 2026
5. [Files in Workers](https://developers.cloudflare.com/changelog/post/2025-08-15-nodejs-fs/), Aug 15 2025
6. [Node support](https://developers.cloudflare.com/workers/runtime-apis/nodejs/), Aug 12 2026
7. [Object database](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/), Dec 22 2026, and [object limits](https://developers.cloudflare.com/durable-objects/platform/limits/)
8. [Alarms](https://developers.cloudflare.com/durable-objects/api/alarms/), Dec 22 2026
9. [Containers questions](https://developers.cloudflare.com/containers/faq/), Dec 3 2026
10. [Fly pricing](https://docs.fly.io/about/pricing), copy from Oct 27 2026
11. [R2 set-up](https://developers.cloudflare.com/r2/get-started/), Nov 12 2026: storage has a free amount but needs a sign-up step first
12. [Spending limits](https://developers.cloudflare.com/billing/manage/spend-management/), Dec 22 2026
