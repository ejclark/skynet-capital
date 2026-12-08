import { useEffect, useState } from "react";

/** setTimeout fires at once past this delay (a signed 32-bit millisecond count). */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/**
 * Re-render the caller once the clock reaches `at` (#9194). A rule that reads `Date.now()` at render
 * (the 30-minute hold an ask to file keeps on the move row, `filingHeldUntil`) changes its answer
 * when time passes, and nothing in the store changes with it, so without this the screen keeps the
 * old answer until something unrelated re-renders it: in a tab left open, for days.
 *
 * Two triggers, because a timer alone is not enough. A timer set for `at` covers a page in view. A
 * tab in the background, or a laptop that slept, can run its timers late (browsers throttle hidden
 * tabs, and a suspended machine's timers may not count the time it slept), so the page coming back
 * into view (`visibilitychange`, `focus`, `pageshow`) re-renders it too once `at` has passed. No `at`
 * schedules nothing.
 */
export function useRenderAt(at: number | undefined): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (at === undefined) return;
    // Once is enough: the re-render reads the clock past `at`, and later focus events add nothing.
    let fired = false;
    const wake = () => {
      if (fired || Date.now() < at) return;
      fired = true;
      setTick((n) => n + 1);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      const wait = at - Date.now();
      if (wait <= 0) return wake();
      timer = setTimeout(arm, Math.min(wait, LONGEST_TIMER_MS));
    };
    arm();
    const onVisible = () => {
      if (document.visibilityState === "visible") wake();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", wake);
    window.addEventListener("pageshow", wake);
    return () => {
      if (timer !== undefined) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", wake);
      window.removeEventListener("pageshow", wake);
    };
  }, [at]);
}
