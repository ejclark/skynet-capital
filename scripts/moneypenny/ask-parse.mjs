// THE CALLOUT PARSER — the grammar a `Needs from you` callout speaks (docs/ISSUES.md rule 8), read
// into questions, options, a prediction and a silence line. Split out of ./ask-card.mjs so the
// issue linter can check a callout with the SAME parse the assignment card and the Decisions page
// use (#3981 follow-up): #8183 wrote its options as bold words, the linter's own keyword check saw
// "predicted" and passed it, and the Decisions page showed a three-way choice as "reply yes or no"
// for 13 days. One parser, so the lint and the page can never disagree about what an ask says.
//
// A LEAF. It imports only the fold (../issue-fold.mjs), never ../issue-lint.mjs, so the linter can
// import it without a cycle (ask-card → decision-callout → issue-lint). PURE.
import { aboveFold } from "../issue-fold.mjs";

const CONFIDENCE = /\b(medium-high|high|medium|low)\b/i;
const OPTION = /^[-*]?\s*\**([A-F]\d?)\**\s*(?:\(([^)]*)\))?\s*(?::|—|–|\s-\s)\s*(.+)$/;
// `:(?:\\*\\*)?` takes the bold closing AFTER the colon too (`**On silence:** x`, the CI-repair
// template's own shape), so the value never starts with a stray `**`.
const SUBLINE = (name) => new RegExp(`^[-*]?\\s*\\**${name}\\**\\s*:(?:\\*\\*)?\\s*(.+)$`, "i");
/** `- Cost of waiting:` (or `- If you wait:`): what stays broken while he says nothing (#9714). */
const COST = SUBLINE("(?:cost of waiting|if you wait)");
// A date he can count from: 2026-12-07, 12-07, Dec 7, 7 Dec. "Soon" and "a while" are not dates —
// #8954's ask said "green 266h" and nothing that told him deploys had been broken since 12-07.
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const DATED = new RegExp(
  `\\b(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}-\\d{1,2}|${MONTH}\\s+\\d{1,2}|\\d{1,2}\\s+${MONTH})\\b`,
  "i",
);

/** Does a cost-of-waiting line carry a date he can count from? Pure. */
export const hasDate = (text) => DATED.test(String(text ?? ""));

// THE SILENCE DATE (#9714 slice 2) is stricter than DATED, because an act hangs on it: "keep 3-5
// shapes" must never read as March 5. ISO, a two-digit `MM-DD`, or a month name with a day.
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const SILENCE_DATE = new RegExp(
  `\\b(?:(\\d{4})-(\\d{1,2})-(\\d{1,2})|(\\d{2})-(\\d{2})|(${MONTH})\\s+(\\d{1,2})|(\\d{1,2})\\s+(${MONTH}))\\b`,
  "i",
);
const monthOf = (word) => MONTHS.indexOf(String(word).slice(0, 3).toLowerCase()) + 1;
const validDay = (y, m, d) => {
  const t = Date.UTC(y, m - 1, d);
  return m >= 1 && m <= 12 && new Date(t).getUTCDate() === d ? t : null;
};

/**
 * The date a silence line names, as UTC midnight in ms, else `null`. A date with no year takes the
 * year that puts it nearest `now`, so "01-04" written on 12-28 is next week, not last January. Pure.
 */
export function silenceDate(text, now = Date.now()) {
  const m = SILENCE_DATE.exec(String(text ?? ""));
  if (!m) return null;
  if (m[1]) return validDay(Number(m[1]), Number(m[2]), Number(m[3]));
  const [month, day] = m[4]
    ? [Number(m[4]), Number(m[5])]
    : m[6]
      ? [monthOf(m[6]), Number(m[7])]
      : [monthOf(m[9]), Number(m[8])];
  const year = new Date(now).getUTCFullYear();
  const near = [year - 1, year, year + 1]
    .map((y) => validDay(y, month, day))
    .filter((t) => t !== null)
    .sort((a, b) => Math.abs(a - now) - Math.abs(b - now));
  return near[0] ?? null;
}

/**
 * A silence line that promises nothing happens, the honest line for the irreversible class, in the
 * words open asks use: "nothing proceeds", "nothing builds; it waits on you", "stays latched". Read
 * only when the line names no option (`silenceKey`), so "B applies on 12-27; the old one stays as a
 * fallback" is still a default that acts. Pure.
 */
export const nothingMoves = (text) =>
  /^\W*nothing\b|\bnothing (?:is|gets) (?:decided|done|spent|merged|applied)\b|\bstays\b|\bwaits? (?:on|for) (?:you|eric|his)\b|\bno change\b/i.test(
    String(text ?? ""),
  );

/**
 * The option a silence line says applies, if it names one that is on offer: `B applies on 12-27`,
 * `option B`, `the predicted pick (B)`, or "the predicted answer" alone. `null` for prose the lane
 * cannot carry out as a letter, so it is never applied. Pure.
 */
export function silenceKey(item) {
  const text = String(item?.onSilence ?? "");
  const keys = new Set((item?.options ?? []).map((o) => o.key));
  const named =
    // A bare leading letter only when punctuation or a verb of applying follows: "A session
    // decides" opens with the article, not option A.
    /^\**([A-F]\d?)\**(?=\s*(?:[:,.—–(-]|$)|\s+(?:applies|apply|stands|goes ahead|ships|wins|is applied|takes effect)\b)/.exec(
      text,
    )?.[1] ??
    /\b(?:option|pick|answer|letter)\s+\**([A-F]\d?)\b/i.exec(text)?.[1] ??
    /\(\**([A-F]\d?)\**\)/.exec(text)?.[1] ??
    (/\bpredict(?:ed|ion)\b/i.test(text) ? item?.predicted : null);
  return named && keys.has(named) ? named : null;
}

/**
 * The lines of the `> [!IMPORTANT]` / `Needs from you` callout above the fold, after its heading,
 * blanks dropped — or `null` when there is none. Pure.
 */
export function calloutLines(body = "") {
  const lines = aboveFold(body ?? "").split("\n");
  // Every alert, not only the first: a lane's ask can land below an unrelated note, and the rule
  // (`hasDecisionCallout`) counts it, so this has to find it too or he is never asked.
  for (const [start, line] of lines.entries()) {
    if (!/^>\s*\[!IMPORTANT\]/.test(line)) continue;
    const callout = [];
    for (const l of lines.slice(start + 1)) {
      if (!/^>/.test(l)) break;
      callout.push(l.replace(/^>\s?/, "").trim());
    }
    const head = callout.findIndex((l) => /needs from you/i.test(l));
    if (head === -1) continue;
    return callout.slice(head + 1).filter(Boolean);
  }
  return null;
}

/**
 * The one decision an issue waits on: the first numbered item of its `> [!IMPORTANT]` / `Needs
 * from you` callout above the fold, else the first plain callout line after the heading. `null`
 * when there is no callout — the "no stated decision" case. Pure.
 */
export function decisionLine(body = "") {
  const rest = calloutLines(body) ?? [];
  const pick = rest.find((l) => /^\d+\.\s+/.test(l)) ?? rest[0];
  return pick ? pick.replace(/^(\d+\.|[-*])\s+/, "") : null;
}

const confidenceOf = (text) => CONFIDENCE.exec(text ?? "")?.[1]?.toLowerCase() ?? null;

/** `### Predicted answers` rows are free-form tables (#6948); take item N's prediction cell as prose. */
function proseForecast(body, n) {
  const at = String(body ?? "").search(/^###\s+Predicted answers/im);
  if (at === -1) return null;
  for (const row of String(body).slice(at).split("\n")) {
    const cells = row.split("|").map((c) => c.trim());
    if (cells.length < 4 || !new RegExp(`^${n}\\b`).test(cells[1])) continue;
    return cells[2] || null;
  }
  return null;
}

/**
 * Every numbered item of the callout with what it says about itself. Sub-lines belong to the item
 * above them. An unnumbered callout is one item: its first line is the question. Pure.
 *
 * @returns {{ question: string, options: {key: string, text: string, predicted: boolean}[],
 *   predicted: string|null, confidence: string|null, forecast: string|null,
 *   onSilence: string|null, unblocks: string|null, cls: string|null, cost: string|null }[]}
 */
export function parseAsk(body = "") {
  const lines = calloutLines(body) ?? [];
  const numbered = lines.some((l) => /^\d+\.\s+/.test(l));
  const items = [];
  let cur = null;
  const open = (question) => {
    cur = {
      question,
      options: [],
      predicted: null,
      confidence: null,
      forecast: null,
      onSilence: null,
      unblocks: null,
      cls: null,
      cost: null,
    };
    items.push(cur);
  };
  for (const l of lines) {
    const head = /^\d+\.\s+(.+)$/.exec(l);
    if (head) {
      open(head[1]);
      continue;
    }
    if (!cur) {
      if (numbered) continue; // a lead-in line above item 1
      open(l.replace(/^[-*]\s+/, ""));
      continue;
    }
    const cost = COST.exec(l);
    const silence = SUBLINE("on silence").exec(l);
    const unblocks = SUBLINE("unblocks").exec(l);
    const cls = SUBLINE("class").exec(l);
    const predicted = SUBLINE("predicted").exec(l);
    const option = OPTION.exec(l);
    if (cost) cur.cost = cost[1].trim();
    else if (silence) cur.onSilence = silence[1].trim();
    else if (unblocks) cur.unblocks = unblocks[1].trim();
    else if (cls) cur.cls = cls[1].replace(/\*+/g, "").trim().toLowerCase();
    else if (predicted) {
      cur.forecast = predicted[1].trim();
      cur.predicted = /^\**([A-F]\d?)\b/.exec(cur.forecast)?.[1] ?? null;
      cur.confidence = confidenceOf(cur.forecast);
    } else if (option) {
      const flagged = /predicted|recommended/i.test(option[2] ?? "");
      cur.options.push({ key: option[1], text: option[3].trim(), predicted: flagged });
      if (flagged) {
        cur.predicted = option[1];
        cur.confidence = confidenceOf(option[2]);
        cur.forecast ??= option[1];
      }
    }
  }
  for (const [i, item] of items.entries()) {
    // A prediction named in a `Predicted:` line marks its option in the card's table too.
    for (const o of item.options) if (o.key === item.predicted) o.predicted = true;
    item.forecast ??= proseForecast(body, i + 1);
    if (item.forecast && !item.confidence) item.confidence = confidenceOf(item.forecast);
  }
  return items;
}

/**
 * What a callout leaves out of the card, per item: the digest lists these under "callout
 * incomplete". The cost of waiting is the one part he reads first (#9714): without it a stalled fix
 * for broken deploys read as "green 266h" for 12 days and nobody said deploys were broken.
 */
export function missingParts(items = []) {
  const gaps = new Set();
  if (!items.length) gaps.add("a question");
  for (const it of items) {
    if (!it.cost) gaps.add("a cost of waiting");
    else if (!hasDate(it.cost)) gaps.add("a date on its cost of waiting");
    if (!it.options.length) gaps.add("options");
    if (!it.forecast) gaps.add("a prediction");
    if (!it.onSilence) gaps.add("a silence line");
    // A default that acts needs a day to act on (#9714 slice 2); "nothing moves" needs none.
    else if (silenceDate(it.onSilence) === null && (silenceKey(it) || !nothingMoves(it.onSilence)))
      gaps.add("a date on its silence line");
  }
  return [...gaps];
}

/** The cost of waiting an ask states: the first item's that names one, else `null`. Pure. */
export const costOf = (items = []) => items.find((it) => it.cost)?.cost ?? null;

/** Fewer predicted picks than this cannot read as "all the same" by accident of a short page. */
export const FLAT_MIN = 3;

/**
 * The one confidence every predicted pick on a page shares, or `null` when they vary (#9714 slice
 * 3). On #7944 every pick read "medium": a rating that never moves carries no evidence, and the
 * page should say so rather than look sure. `asks` is the page's parsed asks (`[{ items }]`); only
 * items with a prediction count, an unrated one breaks the run, and under `FLAT_MIN` rated picks
 * nothing is flagged. Pure.
 */
export function flatConfidence(asks = []) {
  const picks = [...asks].flatMap((a) => (a?.items ?? []).filter((it) => it.forecast));
  if (picks.length < FLAT_MIN) return null;
  const first = picks[0].confidence;
  return first && picks.every((it) => it.confidence === first) ? first : null;
}

/**
 * The `Cost of waiting:` line anywhere in a text that has no callout — a held PR's body — else
 * `null`. Quote marks, bullets and bold are stripped, so `> - **Cost of waiting:** x` reads `x`. Pure.
 */
export function costFromText(text = "") {
  for (const raw of String(text ?? "").split("\n")) {
    const m = COST.exec(raw.replace(/^>\s?/, "").trim());
    if (m) return m[1].replace(/^\*+\s*/, "").trim() || null;
  }
  return null;
}
