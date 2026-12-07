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
 *   at the list's bottom edge until it is used, the member scrolls back there themselves, or a new
 *   line arrives (the list re-anchors on its own then, so the old place is stale).
 * - **Alt+↑ / Alt+↓** do the same from anywhere in the dock, the box included.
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

const topsOf = (list: HTMLElement): number[] =>
  Array.from(list.querySelectorAll<HTMLElement>(".mp-entry"), (e) => e.offsetTop);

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

/** The rewind for one conversation list. `turns` is its message count: a new line forgets the mark. */
export function useRewind(
  list: RefObject<HTMLElement | null>,
  turns: number,
  size: string,
): Rewind {
  const mark = useRef<number | undefined>(undefined);
  const [marked, setMarked] = useState(false);
  const [canEarlier, setCanEarlier] = useState(false);

  const measure = useCallback(() => {
    const el = list.current;
    if (!el) return;
    setCanEarlier(earlierTop(topsOf(el), el.scrollTop) !== undefined);
    if (mark.current !== undefined && reached(el.scrollTop, mark.current)) {
      mark.current = undefined;
      setMarked(false);
    }
  }, [list]);

  // A new line or a new size: the list re-anchors itself, so the old place is no longer the member's.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `turns` and `size` ARE the triggers
  useLayoutEffect(() => {
    mark.current = undefined;
    setMarked(false);
    measure();
  }, [turns, size, measure]);

  const earlier = useCallback(() => {
    const el = list.current;
    if (!el) return;
    const to = earlierTop(topsOf(el), el.scrollTop);
    if (to === undefined) return;
    if (mark.current === undefined) {
      mark.current = el.scrollTop;
      setMarked(true);
    }
    el.scrollTop = to;
    setCanEarlier(earlierTop(topsOf(el), to) !== undefined);
  }, [list]);

  const back = useCallback(() => {
    const el = list.current;
    const to = mark.current;
    mark.current = undefined;
    setMarked(false);
    if (!el || to === undefined) return;
    el.scrollTop = to;
    setCanEarlier(earlierTop(topsOf(el), to) !== undefined);
  }, [list]);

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

  return { canEarlier, marked, earlier, back, onScroll: measure };
}
