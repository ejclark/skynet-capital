# ADR-0009: Move the edges to Cloudflare first, and keep the core on Fly until it earns the move

- **Status:** Proposed
- **Date:** 2026-12-25

## Context

[ADR-0001](0001-host-live-dashboard-on-fly.md) put the dashboard on Fly.io as one always-on Node process
with a disk. That still holds: the process keeps a live connection per member account and writes about 47
store files. Two things have changed. A Fly host failure in October took the site down for about 20 minutes and
blocked bot deploys for about two days, because a Fly disk lives on one host. No data was lost. And sibling apps are being built on
Cloudflare, so one host for all of them is worth a look.

The evidence, sources and measurements are in [CLOUDFLARE-MAP.md](../CLOUDFLARE-MAP.md). In short: the
server starts and answers in Cloudflare's runtime with small fixes, its start-up read peaks at 199 MB at the
size we test for against a 128 MB limit (121 MB when the heap is held down), and the monthly cost is about the same either way.

## Decision

We will move in pieces, each useful alone:

1. Copy both disks to Cloudflare storage every night, with a practice restore.
2. Send a small read-only summary, marked as paper money, to a shared database other apps can read.
3. Serve the research shelf as static files.

Then we stop. The dashboard moves only for a clear reason, and only after a two-week shadow copy stays
under 100 MB and loses no updates. The trading bots stay on Fly.

## Alternatives considered

- **Move everything at once.** The memory limit, the lost disk and the live connections would all be
  met on the same day, with members' data in the middle.
- **Run our image in Cloudflare Containers.** Least code to change, but the disk does not last and it
  costs more than today.
- **Stay on Fly and do nothing.** Cheapest this month, but the equity history cannot be rebuilt and its
  only copies sit with the same host for about five days.

## Consequences

- Easier: surviving a host failure, sharing results with other apps, merging research without a restart.
- Harder: two hosts to know about for as long as the dashboard stays on Fly.
- We live with an unproven number: memory was measured in Node, not under Cloudflare's enforced limit.
- If the dashboard does move, that decision gets its own record and supersedes ADR-0001.
