import { cachedDateTimeFormat } from "../domain/intl-format.js";
import { escapeHtml } from "../ui/escape-html.js";
import type { ParticipantSnapshot } from "./participant-snapshot.js";

/**
 * Shared render atoms used across every observatory view: currency/percent formatting, the P/L
 * color class, the bot/human chip, the labelled stat tile, and the profile-link helper. Pure
 * string formatters with no view-specific knowledge — the floor of the atomic grammar
 * (`docs/COACHES.md`).
 */

export function formatCurrency(value: number): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$${Math.abs(Math.round(value)).toLocaleString("en-US")}`;
}

/** A signed dollar change: "+$500", "−$500" with a real minus (U+2212, #5053), and a plain "$0"
 *  when the amount rounds to zero — a flat day is neither a gain nor a loss. */
export function formatSigned(value: number): string {
  const whole = Math.round(value);
  if (whole === 0) return "$0";
  return `${whole > 0 ? "+" : "−"}$${Math.abs(whole).toLocaleString("en-US")}`;
}

export function plClass(value: number): "pos" | "neg" | "flat" {
  if (value > 0) return "pos";
  if (value < 0) return "neg";
  return "flat";
}

/** A signed percent change: "+3.40%", "−3.40%" with a real minus (U+2212, #8925), and a plain
 *  "0.00%" when the move rounds to zero at `digits` — the same rule as `formatSigned` beside it and
 *  the client's `signedPercent` (`app/src/ui/numbers.ts`), so a day-change line never mixes a
 *  hyphen with a minus, and "+0.00%" never claims a gain the figure does not show. Client parsers
 *  read U+2212 as negative. */
export function formatSignedPercent(value: number, digits = 2): string {
  const magnitude = Math.abs(value).toFixed(digits);
  if (Number(magnitude) === 0) return `${magnitude}%`;
  return `${value > 0 ? "+" : "−"}${magnitude}%`;
}

export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

/** The zone's short name right now ("EDT"); shared formatter, `domain/intl-format.ts`. */
export function tzAbbrev(timezone?: string): string {
  if (!timezone) return "UTC";
  try {
    const parts = cachedDateTimeFormat("en-US", {
      timeZone: timezone,
      timeZoneName: "short",
    }).formatToParts(new Date());
    return parts.find((p) => p.type === "timeZoneName")?.value ?? timezone;
  } catch {
    return timezone;
  }
}

/** An activity row's time in the viewer's zone; shared formatter, `domain/intl-format.ts`. */
export function formatActivityTime(iso: string, timezone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return cachedDateTimeFormat("en-US", {
      timeZone: timezone ?? "UTC",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return iso;
  }
}

export function chip(snapshot: ParticipantSnapshot): string {
  if (snapshot.kind === "bot") {
    const persona = snapshot.personaId ? escapeHtml(snapshot.personaId) : "bot";
    return `<span class="chip chip-bot">BOT · ${persona}</span>`;
  }
  return `<span class="chip chip-human">HUMAN</span>`;
}

/** Slugified id → the profile URL for a participant. Ids are already URL-safe. */
export function profileHref(id: string): string {
  return `/u/${encodeURIComponent(id)}`;
}

/** A labelled stat tile (reused across summary strips and the individual hero row). */
export function tile(
  label: string,
  value: string,
  opts: { lead?: boolean; cls?: string } = {},
): string {
  return `<div class="tile${opts.lead ? " tile-lead" : ""}">
        <span class="tile-label">${label}</span>
        <span class="tile-num num${opts.cls ? ` ${opts.cls}` : ""}">${value}</span>
      </div>`;
}
