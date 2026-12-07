// PROJECTS V2 PRIORITY SYNC — the write routes for one issue's Priority card, split out of
// projects-sync.mjs (a pure move, no behaviour change). The decision is projects-priority.mjs's
// `planPriority`; `syncPriority` applies it through an injected `io`, so each route is provable
// without a network call. projects-sync.mjs re-exports it, so no caller's import moved.
import { SYNCED_PRIORITY } from "./projects.mjs";
import { planPriority, wantedPriorityOf } from "./projects-priority.mjs";

/**
 * Bring one open issue's Priority card in line with its labels — or, when a human dragged the card,
 * carry the drag back to the labels FIRST (Eric, 2026-11-04: "Drag sets priority"). Every write
 * arrives through `io`, so each route is provable without a network call:
 *   io.readFresh()        → this card as GitHub sees it now, or undefined
 *   io.setPriority(name)  · io.setRecord(text) · io.addLabel(name) · io.removeLabel(name)
 *
 * `fresh` says whether `item`'s values were read moments ago. A sweep's are from its start, and a
 * drag made since would be overwritten by a stale "write" — so before acting on held values, the
 * card is re-read (one point) and re-planned. Order is load-bearing (projects-priority.mjs header):
 * Priority before its record; labels (old off, new on) before the record on a drag.
 *
 * Returns the plan it applied, or `{action: "skipped", reason}`.
 */
export function syncPriority({ issue, item, fresh = false, ready = true, io }) {
  if (issue?.state === "closed") return { action: "skipped", reason: "closed" };
  if (!ready) {
    return {
      action: "skipped",
      reason: `no "${SYNCED_PRIORITY}" field on the board yet — projects-setup.yml creates it`,
    };
  }
  const wanted = wantedPriorityOf(issue);
  const planFor = (card) =>
    planPriority({
      current: card?.priority ?? null,
      synced: card?.syncedPriority ?? null,
      wanted,
      labels: issue?.labels,
    });
  let plan = planFor(item);
  if (!fresh && plan.action !== "none" && plan.action !== "foreign") {
    const now = io.readFresh();
    if (now) plan = planFor(now);
  }
  if (plan.action === "write") {
    io.setPriority(plan.value);
    io.setRecord(plan.value);
  } else if (plan.action === "record") {
    io.setRecord(plan.value);
  } else if (plan.action === "drag") {
    // Remove before add: with no P label for a moment, a sync reading in between still sees the
    // card off its record and re-plans the same drag. Two P labels at once would let `classOf`
    // pick the old lane and overwrite the drag.
    for (const name of plan.remove) io.removeLabel(name);
    for (const name of plan.add) io.addLabel(name);
    io.setRecord(plan.lane);
  }
  return plan;
}
