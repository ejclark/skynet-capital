import type { RefObject } from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * REWIND THE CONVERSATION, THEN COME BACK (#7542). The member asked for "a back button (or keyboard
 * shortcut) to scroll or jump back to earlier messages … without losing the current scroll position
 * when returning." Scrolling up already works; what it lacks is a step and a way home. So:
 *
 * - **↑ Earlier** (the pane's header, beside its size buttons) steps the list up one message at a
 *   time, each landing with that message's first line at the pane's top — the same anchor her new
 *   replies use (`anchorTop` in `moneypenny-dock.tsx`).
 * - The first step remembers where the member was reading. **↓ Back to where you were** then sits
 *   at the list's bottom edge until it is used, the member scrolls back there themselves, or the
 *   list moves on its own (her new reply re-anchoring it, their own line sent), since the old place
 *   is no longer the one they left.
 * - **Alt+↑ / Alt+↓** do the same from anywhere in the dock, the box included.
 *
 * THE PLACE IS A MESSAGE, NOT A PIXEL (#9180). A raw `scrollTop` goes stale the moment the layout
 * moves under it: Expand, Collapse, a phone rotation, another conversation with the same line
 * count. So the place is the conversation, the message at the view's top, and how far into that
 * message (scaled by its height, so a reflowed reply lands at the same line). And a size change or a
 * new line no longer forgets it by itself: only the dock's own re-anchor does (`moved`, bumped when
 * it actually moves the list), because only that takes the member somewhere else.
 *
 * FOCUS STAYS IN THE DOCK (#9180). ↑ Earlier disables at the start, and the way home unmounts once
 * used; either drops focus to the page body, where Alt+↑ / Alt+↓ no longer reach. When the control
 * that had focus goes, focus moves to the next one standing: ↑ Earlier, then the way home, then the
 * list itself.
 *
 * The header is the pane's control strip (size, copy, new conversation), so the step lives there and
 * shows at every size but minimized; the way home appears only once there is somewhere to return to.
 * Both are words with an arrow, never a tint alone (BRAND.md → Accessibility).
 * @category feedback
 */

/** Where the list should sit to show the message before the one at the top of the view: the newest
 *  entry that starts above `scrollTop`, its top less a breath of padding, or undefined at the start. */
export function earlierTop(tops: readonly number[], scrollTop: number): number | undefined {
  for (let i = tops.length - 1; i >= 0; i--) {
    const top = tops[i];
    if (top !== undefined && top < scrollTop) return Math.max(0, top - 8);
  }
  return undefined;
}

/** A scroll position the member has come back to on their own (a couple of px of slack). */
export const reached = (scrollTop: number, mark: number): boolean => scrollTop >= mark - 2;

/** One message's box in the list. */
export interface Box {
  readonly top: number;
  readonly height: number;
}

/** A remembered place: which conversation, the message at the view's top, and how far into it
 *  (`into` px of a message `height` px tall when remembered). */
export interface Place {
  readonly convo: string;
  readonly entry: number;
  readonly into: number;
  readonly height: number;
}

/** The place `scrollTop` shows: the last message starting at or above it (the first, when the view
 *  sits in the list's top padding), or undefined in an empty list. */
export function placeOf(
  boxes: readonly Box[],
  scrollTop: number,
  convo: string,
): Place | undefined {
  let entry = 0;
  for (let i = boxes.length - 1; i >= 0; i--) {
    if ((boxes[i]?.top ?? Number.POSITIVE_INFINITY) <= scrollTop) {
      entry = i;
      break;
    }
  }
  const box = boxes[entry];
  if (!box) return undefined;
  return { convo, entry, into: scrollTop - box.top, height: box.height };
}

/** Where `place` sits in the list as laid out now, or undefined once its message is gone. A message
 *  that reflowed keeps the same share of its height above the view's top. */
export function topOf(boxes: readonly Box[], place: Place): number | undefined {
  const box = boxes[place.entry];
  if (!box) return undefined;
  const into =
    place.height > 0 && box.height > 0 ? (place.into * box.height) / place.height : place.into;
  return Math.max(0, box.top + into);
}

const boxesOf = (list: HTMLElement): Box[] =>
  Array.from(list.querySelectorAll<HTMLElement>(".mp-entry"), (e) => ({
    top: e.offsetTop,
    height: e.offsetHeight,
  }));

const usable = (el: Element | null, dock: HTMLElement): boolean =>
  el instanceof HTMLElement &&
  el !== el.ownerDocument.body &&
  el.isConnected &&
  dock.contains(el) &&
  !(el instanceof HTMLButtonElement && el.disabled);

/** If the control that had focus is gone or disabled, hand focus to the next one in the dock. */
function keepFocus(list: HTMLElement): void {
  const dock = list.closest<HTMLElement>(".mp-dock");
  if (!dock || usable(list.ownerDocument.activeElement, dock)) return;
  const next =
    dock.querySelector<HTMLElement>(".mp-convo-earlier:not(:disabled)") ??
    list.querySelector<HTMLElement>(".mp-rewind-back") ??
    list;
  next.focus();
}

/** Whether focus is in the list's dock now, so it is kept there once the controls re-render. */
const focusInDock = (list: HTMLElement): boolean =>
  list.closest(".mp-dock")?.contains(list.ownerDocument.activeElement) === true;

export interface Rewind {
  /** There is a message above the view to step to. */
  readonly canEarlier: boolean;
  /** A place to return to is remembered. */
  readonly marked: boolean;
  readonly earlier: () => void;
  readonly back: () => void;
  /** The list's scroll handler: keeps both controls honest as the member scrolls by hand. */
  readonly onScroll: () => void;
}

/** The rewind for one conversation list. `convo` names the conversation on screen; `moved` counts
 *  the dock's own re-anchors, each one forgetting the place. */
export function useRewind(
  list: RefObject<HTMLElement | null>,
  convo: string,
  moved: RefObject<number>,
): Rewind {
  const mark = useRef<Place | undefined>(undefined);
  const [marked, setMarked] = useState(false);
  const [canEarlier, setCanEarlier] = useState(false);
  const movedSeen = useRef(moved.current);
  // The last scrollTop seen, so only a scroll DOWN counts as the member coming back: a pane that
  // grows clamps the list upward, and that is the layout, not the member.
  const lastTop = useRef(0);
  const refocus = useRef(false);

  const forget = useCallback(() => {
    mark.current = undefined;
    setMarked(false);
  }, []);

  const measure = useCallback((el: HTMLElement) => {
    setCanEarlier(
      earlierTop(
        boxesOf(el).map((b) => b.top),
        el.scrollTop,
      ) !== undefined,
    );
  }, []);

  // After every render, and after the dock's own anchor (declared before this hook): forget the
  // place only when it no longer holds (another conversation, its message gone, the list re-anchored).
  useLayoutEffect(() => {
    const el = list.current;
    const m = mark.current;
    const reanchored = moved.current !== movedSeen.current;
    movedSeen.current = moved.current;
    if (!el) return;
    if (m && (m.convo !== convo || reanchored || topOf(boxesOf(el), m) === undefined)) forget();
    measure(el);
    if (refocus.current) {
      refocus.current = false;
      keepFocus(el);
    }
  });

  const onScroll = useCallback(() => {
    const el = list.current;
    if (!el) return;
    measure(el);
    const down = el.scrollTop > lastTop.current;
    lastTop.current = el.scrollTop;
    const m = mark.current;
    const to = m && topOf(boxesOf(el), m);
    if (m && down && (to === undefined || reached(el.scrollTop, to))) forget();
  }, [list, measure, forget]);

  const earlier = useCallback(() => {
    const el = list.current;
    if (!el) return;
    const boxes = boxesOf(el);
    const to = earlierTop(
      boxes.map((b) => b.top),
      el.scrollTop,
    );
    if (to === undefined) return;
    refocus.current = focusInDock(el);
    if (mark.current === undefined) {
      mark.current = placeOf(boxes, el.scrollTop, convo);
      setMarked(mark.current !== undefined);
    }
    el.scrollTop = to;
    lastTop.current = el.scrollTop;
    measure(el);
  }, [list, convo, measure]);

  const back = useCallback(() => {
    const el = list.current;
    const m = mark.current;
    if (!el) return;
    refocus.current = focusInDock(el);
    forget();
    const to = m && m.convo === convo ? topOf(boxesOf(el), m) : undefined;
    if (to === undefined) return;
    el.scrollTop = to;
    lastTop.current = el.scrollTop;
    measure(el);
  }, [list, convo, measure, forget]);

  // Alt+↑ / Alt+↓ anywhere in the dock, the box included: the dock is the list's nearest owner.
  useEffect(() => {
    const host = list.current?.closest<HTMLElement>(".mp-dock");
    if (!host) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === "ArrowUp") earlier();
      else if (e.key === "ArrowDown" && mark.current !== undefined) back();
      else return;
      e.preventDefault();
    };
    host.addEventListener("keydown", onKey);
    return () => host.removeEventListener("keydown", onKey);
  }, [list, earlier, back]);

  return { canEarlier, marked, earlier, back, onScroll };
}
