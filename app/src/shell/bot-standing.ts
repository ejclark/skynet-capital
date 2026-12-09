import type { OwnedAccount } from "../live/settings";

/**
 * WHAT ONE OWNED BOT IS DOING, FROM ITS /api/settings ROW — the strictest hold wins (#8999).
 * Two surfaces read the same row: the member menu's bot rows (menu-bots.tsx) and the Settings
 * account card's switch (bot-switch.tsx). Each once decided for itself, and the card kept saying
 * "active" under the house mode's watch while the menu said "Watching" (#9198). One rule here, so
 * the two never disagree about one bot.
 *
 * "Trading" is a claim that the bot places orders, so it is said only when nothing holds it: its own
 * suspend or the fleet hold ("suspended"), a watch that places nothing, exits included ("watching"),
 * the owner's stop opening or a tripped breaker ("exits", still sells what it holds). The words are
 * the Bots screen's own (src/server/ops-status-service.ts `botStanding`). The two holds only the
 * bots process knows, the house mode and the readiness gate, ride the row as `watching` (#9018).
 * Until the bots process has reported a bot's standing (30 s or more after either process
 * restarts), it is "unreported" (#9084): nothing backs a "Trading" claim yet, nor an "Exits only"
 * one (#9201).
 */
export type BotStanding =
  | { readonly kind: "suspended"; readonly why?: string }
  | { readonly kind: "watching"; readonly why: string }
  | { readonly kind: "exits"; readonly why: string }
  | { readonly kind: "unreported"; readonly why: string }
  | { readonly kind: "trading" };

/** The server's words lead lowercase (they follow "watching: " on the Bots screen); a note leads capitalised. */
const sentence = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

export function botStanding(bot: OwnedAccount, fleetSuspended: boolean): BotStanding {
  if (bot.suspended === true) return { kind: "suspended" };
  if (fleetSuspended) return { kind: "suspended", why: "Held by the fleet-wide suspend" };
  if (bot.watching) return { kind: "watching", why: sentence(bot.watching) };
  if (bot.settings?.watchOnly) return { kind: "watching", why: "Its owner set it to watch only" };
  // "Exits only" still claims the bot sells, and with nothing reported the house mode may place no
  // orders at all (observe), so not reported outranks the breaker and the owner's stop opening
  // (#9201). The holds above it place nothing, so they stay true whatever the bots process says.
  if (bot.standingUnreported) return { kind: "unreported", why: "Standing not reported yet" };
  // The server sends the whole phrase ("the daily-loss breaker", src/alerts/bot-watch.ts), as
  // bot-switch.tsx prints it; wrapping it again doubled the words (#9017).
  if (bot.breaker) return { kind: "exits", why: `Held by ${bot.breaker}` };
  if (bot.settings?.holdOpens) return { kind: "exits", why: "Its owner stopped new positions" };
  return { kind: "trading" };
}
