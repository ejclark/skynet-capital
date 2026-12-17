/**
 * Dollars to the cent, in one place (`dupe:scan`: `cents` was defined five times in `src/`).
 *
 * Only the byte-identical copies live here (the paper-check desk, the companion's tool rows and the
 * edition's sector closes). The two that looked alike but meant something else were renamed for what
 * they do where they stand, bodies untouched: the synthetic market's `nearestCent` nudges by
 * `Number.EPSILON` so a half-cent rounds up, and the order-exit rules' `wholeCents` returns integer
 * cents, not dollars.
 */

/** `1.005` -> `1` (plain `Math.round`): dollars to two decimals, so a row never carries float noise. */
export const cents = (n: number): number => Math.round(n * 100) / 100;
