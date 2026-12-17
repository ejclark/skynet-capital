import { fixedPct } from "../domain/percent.js";
import { usdCents } from "../ui/usd-cents.js";
import {
  CALL_WORDS,
  DOTS,
  DTE_WORD,
  dayText,
  GOAL_WORDS,
  LEVER_NAME,
  PULSE_MARK,
  PULSE_WORDS,
} from "./position-guidance-rules.js";
import type { PositionGuidance } from "./position-guidance-types.js";

/**
 * POSITION GUIDANCE AS MARKDOWN — the same fixed-order template the UI renders, for chat, the companion and
 * issue comments, at zero model tokens (#3729). Section order and headings are a contract pinned by
 * `tests/options/position-guidance-markdown.spec.ts`; every section always renders, and an empty one
 * says why rather than disappearing (a missing section reads as "nothing to see", which is a claim).
 *
 * Hue never carries meaning (a standing reader is red/green colourblind — CLAUDE.md): confidence and
 * freshness are words plus a shape (●●○, ✓ ~ ✕), never a colour alone.
 */

/** Escape the one character that breaks a table cell. */
const tableCell = (s: string): string => s.replaceAll("|", "\\|");

function header(b: PositionGuidance): string[] {
  const session = b.sessionOpen ? "market open" : "market closed — quotes as of close";
  return [`## ${b.symbol} · ${usdCents(b.spot)} · as of ${b.asOf} · ${session}`, ""];
}

function pulse(b: PositionGuidance): string[] {
  const rows = b.pulse.map(
    (p) =>
      `| ${PULSE_MARK[p.status]} ${p.status} | ${PULSE_WORDS[p.id] ?? p.id} | ${tableCell(p.source)} | ${p.asOf ?? "—"} | ${tableCell(p.note)} |`,
  );
  return [
    "### 1 · Pulse",
    "",
    ...(rows.length
      ? ["| Status | Input | Source | As of | Note |", "|---|---|---|---|---|", ...rows]
      : ["_No pulse reported — treat every number below as unverified._"]),
    "",
  ];
}

function stake(b: PositionGuidance): string[] {
  const s = b.stake;
  const parts = [
    `Shares **${s.shares ?? 0}**`,
    s.costBasis !== undefined
      ? `paid **${usdCents(s.costBasis)}** a share`
      : "paid — (not entered)",
    s.unrealizedPnl !== undefined
      ? `unrealized **${s.unrealizedPnl >= 0 ? "+" : "−"}${usdCents(Math.abs(s.unrealizedPnl))}** (${fixedPct(s.unrealizedPct ?? 0, 1)})`
      : undefined,
    s.cash !== undefined ? `cash **${usdCents(s.cash)}**` : "cash —",
    s.goal ? `goal **${GOAL_WORDS[s.goal] ?? s.goal}**` : "goal — (not set)",
    s.happyToOwnAt !== undefined ? `happy to own at **${usdCents(s.happyToOwnAt)}**` : undefined,
    s.callsSold ? `**${s.callsSold}** call${s.callsSold === 1 ? "" : "s"} already sold` : undefined,
    s.premiumsCollected ? `**${usdCents(s.premiumsCollected)}** premium collected` : undefined,
    s.concentration !== undefined ? `**${fixedPct(s.concentration)}** of portfolio` : undefined,
  ].filter(Boolean);
  return ["### 2 · Your stake", "", parts.join(" · "), ""];
}

function calls(b: PositionGuidance): string[] {
  const rows = b.calls.map((c) => {
    const call = `**${CALL_WORDS[c.call] ?? c.call}**${c.atOpen ? " _(plan for the open)_" : ""}`;
    const reasons = c.reasons.map((r) => tableCell(r.text)).join("<br>");
    const until = c.until ? `<br>_Until ${dayText(c.until.date)}: ${tableCell(c.until.why)}_` : "";
    return `| ${LEVER_NAME[c.lever]} | ${call} | ${DOTS[c.confidence]} ${c.confidence} | ${reasons}${until} | ${tableCell(c.provesWrong)} |`;
  });
  return [
    "### 3 · The calls",
    "",
    "| | Call | Confidence | Why | Come back if |",
    "|---|---|---|---|---|",
    ...rows,
    "",
  ];
}

const MANAGE_WORDS: Readonly<Record<string, string>> = {
  KEEP: "Keep it",
  "BUY BACK": "Buy it back",
  ROLL: "Roll it",
  "LET IT GO": "Let it go",
  "NO ANSWER": "No answer",
};

/** Calls already open — rendered only when there are some (a holder with none has nothing here,
 *  and an empty "managing" section would read as a claim about calls that don't exist). */
function manage(b: PositionGuidance): string[] {
  if (b.manage.length === 0) return [];
  const rows = b.manage.map((m) => {
    const what = `${usdCents(m.strike)} call, ${dayText(m.expiration)} (${m.contracts})`;
    const kept = m.kept === undefined ? "—" : fixedPct(m.kept);
    const call = `**${MANAGE_WORDS[m.call] ?? m.call}**${m.atOpen ? " _(plan for the open)_" : ""}`;
    const reasons = m.reasons.map((r) => tableCell(r.text)).join("<br>");
    const back = m.provesWrong ? `<br>_Come back if: ${tableCell(m.provesWrong)}_` : "";
    return `| ${what} | ${kept} | ${call} | ${DOTS[m.confidence]} ${m.confidence} | ${reasons}${back} |`;
  });
  return [
    "### 3b · Calls you've already sold",
    "",
    "| Contract | Premium kept | Call | Confidence | Why |",
    "|---|---|---|---|---|",
    ...rows,
    "",
  ];
}

const LONG_WORDS: Readonly<Record<string, string>> = {
  "TAKE PROFIT": "Take profit",
  "TIME STOP": "Time stop",
  HOLD: "Hold",
  "NO ANSWER": "No answer",
};

/** Long calls the member bought — rendered only when they hold one (#5709). */
function longCalls(b: PositionGuidance): string[] {
  if (b.longCalls.length === 0) return [];
  const rows = b.longCalls.map((m) => {
    const what = `${usdCents(m.strike)} call, ${dayText(m.expiration)} (${m.contracts})`;
    const worth = m.multiple === undefined ? "—" : `${m.multiple.toFixed(1)}× paid`;
    const call = `**${LONG_WORDS[m.call] ?? m.call}**${m.atOpen ? " _(plan for the open)_" : ""}`;
    const reasons = m.reasons.map((r) => tableCell(r.text)).join("<br>");
    const back = m.provesWrong ? `<br>_Come back if: ${tableCell(m.provesWrong)}_` : "";
    return `| ${what} | ${worth} | ${call} | ${DOTS[m.confidence]} ${m.confidence} | ${reasons}${back} |`;
  });
  return [
    "### 3c · Calls you hold",
    "",
    "| Contract | Bid vs paid | Call | Confidence | Why |",
    "|---|---|---|---|---|",
    ...rows,
    "",
  ];
}

function waiting(b: PositionGuidance): string[] {
  return [
    "### 4 · Until / waiting on",
    "",
    ...(b.waitingOn.length
      ? b.waitingOn.map((w) => `- [ ] **${dayText(w.date)}** — ${w.label} _(${w.source})_`)
      : ["_Nothing dated on the calendar — the calls stand until prices or the research change._"]),
    "",
  ];
}

function strip(b: PositionGuidance): string[] {
  return [
    "### 5 · Expiry dates",
    "",
    ...(b.dteStrip.length
      ? [
          "| Expiry | Days left | Usable? | Events before it |",
          "|---|---|---|---|",
          ...b.dteStrip.map(
            (m) =>
              `| ${m.expiration} | ${m.dte} | ${DTE_WORD[m.verdict]} | ${tableCell(m.catalysts.join("; ")) || "—"} |`,
          ),
        ]
      : ["_No expirations listed._"]),
    "",
  ];
}

function ladder(b: PositionGuidance): string[] {
  const rows = b.ladder.map((r) => {
    const kind = r.lever === "covered-calls" ? "call" : "put";
    const outcome =
      r.lever === "covered-calls"
        ? r.returnIfCalled === undefined
          ? `100 shares sold at ${usdCents(r.strike)}`
          : `100 shares sold at ${usdCents(r.strike)}: ${fixedPct(Math.abs(r.returnIfCalled), 1)} ${r.returnIfCalled >= 0 ? "above" : "below"} what you paid`
        : `you buy 100 at ${usdCents(r.effectiveEntry ?? r.strike)} a share`;
    const flag = r.deltaDisagreement !== undefined ? " ⚠ data check: feed and model disagree" : "";
    return `| ${r.expiration} (${r.dte}d) | ${usdCents(r.strike)} ${kind} | ${usdCents(r.bid * 100)} | ${fixedPct(r.annualizedYield, 1)} | ${fixedPct(r.probAssigned)} / ${fixedPct(r.probTouch)} | ${outcome} | 1 of ${r.maxContracts}${flag} |`;
  });
  return [
    "### 6 · Strike ladder",
    "",
    ...(rows.length
      ? [
          "| Expiry | Strike | You receive now | ≈ a year, if repeated | Chance exercised at expiry / chance the price touches the strike first | If exercised | Contracts |",
          "|---|---|---|---|---|---|---|",
          ...rows,
        ]
      : ["_No strike passes our checks — see the calls above for why._"]),
    "",
  ];
}

function changes(lines: readonly string[] | undefined): string[] {
  const body =
    lines === undefined
      ? ["_First look at this symbol — nothing to compare yet._"]
      : lines.length
        ? lines.map((l) => `- ${l}`)
        : ["_Nothing moved since you last looked._"];
  return ["### 7 · What changed since you last looked", "", ...body, ""];
}

function assumptions(b: PositionGuidance): string[] {
  const r = b.richness;
  const richLine =
    r.basis === "iv-rank"
      ? `Option prices judged against their own past year (${r.ivRank?.toFixed(0)} on a 0–100 scale).`
      : r.basis === "iv-vs-realized"
        ? "Option prices judged against how much the stock has actually moved — a full year of option-price history isn't collected yet."
        : "No read yet on whether option prices are high or low.";
  return [
    "### 8 · Assumptions & disclosure",
    "",
    ...[richLine, ...b.assumptions].map((a) => `- ${a}`),
    "",
    `_${b.disclosure}_`,
  ];
}

/** Render guidance. `changed` is `diffGuidance(previous, guidance)` — undefined on a first visit. */
export function guidanceToMarkdown(
  guidance: PositionGuidance,
  changed?: readonly string[],
): string {
  return [
    ...header(guidance),
    ...pulse(guidance),
    ...stake(guidance),
    ...calls(guidance),
    ...manage(guidance),
    ...longCalls(guidance),
    ...waiting(guidance),
    ...strip(guidance),
    ...ladder(guidance),
    ...changes(changed),
    ...assumptions(guidance),
  ].join("\n");
}
