import type { ManageCall } from "../../../src/options/position-guidance-types";
import type { PositionFocus } from "../shell/option-positions";

/**
 * THE HAND-OFF from "Calls you've sold" (#3729) to the Option positions card: the guidance never
 * places an order, it opens the member's existing Close / Roll row for that contract. These two
 * pure helpers are the whole contract between them — the search the trade page navigates to, and
 * the focus the Orders pane reads back — kept out of the route file so they can be specced alone.
 */

/** "Use this" on a call you've already sold (#3729): the Orders pane, that contract marked, and —
 *  for a roll — the suggested target in `?rollTo=` (expiry:strike) for its Roll row to seed. Only
 *  the contract and the roll are read, so a held position with no guidance call can hand off too
 *  (the phone's position cards, #4947). */
export function manageSearch<T extends { section?: string; rollTo?: string }>(
  prev: T,
  call: Pick<ManageCall, "occ" | "rollTo">,
) {
  const next: T & { section: "orders"; manage: string; rollTo?: string } = {
    ...prev,
    section: "orders",
    manage: call.occ,
  };
  if (call.rollTo) next.rollTo = `${call.rollTo.expiration}:${call.rollTo.strike}`;
  else delete next.rollTo;
  return next;
}

export const ROLL_TO = /^(\d{4}-\d{2}-\d{2}):(\d+(?:\.\d+)?)$/;

let lastFocus: { readonly key: string; readonly value: PositionFocus | undefined } | undefined;

/** The handed-off contract, from `?manage=` / `?rollTo=` — undefined unless `manage` is set. The
 *  same inputs return the SAME object, so a re-render never re-fires the row's scroll effect.
 *
 *  `tap` counts the page's hand-offs (#8997). A repeat Close for the contract already in the URL
 *  navigates to the identical search, so the URL alone never changes and the row was neither
 *  scrolled to nor re-keyed (after a partial close it stayed on "Sent and filled." for good). A new
 *  tap is a new focus: the row re-keys on it, comes back idle, and lands again. */
export function focusFrom(manage: string | undefined, rollTo: string | undefined, tap = 0) {
  const key = `${manage ?? ""}|${rollTo ?? ""}|${tap}`;
  if (lastFocus?.key !== key) lastFocus = { key, value: buildFocus(manage, rollTo, tap) };
  return lastFocus.value;
}

function buildFocus(
  manage: string | undefined,
  rollTo: string | undefined,
  tap: number,
): PositionFocus | undefined {
  if (!manage) return undefined;
  const m = rollTo ? ROLL_TO.exec(rollTo) : null;
  const focus: PositionFocus = m
    ? { occ: manage, rollTo: { expiration: m[1] as string, strike: Number(m[2]) } }
    : { occ: manage };
  return tap > 0 ? { ...focus, tap } : focus;
}
