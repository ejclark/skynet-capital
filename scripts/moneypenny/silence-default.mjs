// SILENCE DEFAULTS — #9714 slice 2. An ask whose `On silence:` line names an option and a date
// ("B applies on 12-27") has that option applied on that date if Eric has not answered, and the
// lane says so on the issue with a ledger row. Before this, an ask's silence line was a promise
// nothing kept: on the Decisions page (#7944) 8 of 11 asks were 25+ days old, and silence was the
// answer by default because nothing ever acted on it.
//
// RULE 4 IS THE LIMIT, AND IT IS THE INTERROGATION PASS'S AMENDMENT. The issue asked that every
// ask's default apply on its date; CLAUDE.md says "The irreversible class still moves only by his
// hand", and #8954 itself was a held platter, whose default can never be "merge". So a default
// acts only when every question on the ask states (or is guessed into) a class CLASS_MAP calls
// `reversible`, and nothing in its words, the option that would apply, or the silence line names an
// irreversible class's act (RULE_FOUR_ACTS, the same veto `graduatedClass` holds). An unmapped
// class does not act, the conservative default graduation uses too. An irreversible-class ask
// still states its cost of waiting and a date (slice 1); its silence line stays "nothing moves"
// (ask-parse.mjs → `nothingMoves`, which the lint reads so that line needs no date).
//
// "SILENT" MEANS HE HAS NOT HAD THE LAST WORD. If his own comment is the newest one on the issue
// that a lane has not answered, the lane reads his words (reply-resume, the read-back), it does not
// apply a default over them. Once applied, a default is never applied again on that issue: its
// marker is the memory, so a label that comes back asks him instead of re-deciding.
//
// WHAT APPLYING DOES. Exactly what his answer would: the read-back path (`executeReadback`) clears
// the lane's ask from the body, takes `needs-eric` off, unassigns him, comments, and puts `ready`
// on a feedback or plan issue so the build wakes and reads the decision. The ledger row scores
// `decided on his behalf (silence default …)`, rule 5's decided call, so a reversal of his counts
// against the class and can send it back to asking (alignment-graduation.mjs, tightenBack).
import { ruleFour, ruleFourAct } from "../alignment-graduation.mjs";
import { classOf, executeReadback, fromEric, fromLane, ledgerMarkers } from "./answer-readback.mjs";
import { parseAsk, silenceDate, silenceKey } from "./ask-parse.mjs";
import { NEEDS_ERIC } from "./decision-callout.mjs";
import { ghRest, ghRestAll, sh, trustedComment, withRetry } from "./gh.mjs";
import { FOOTER, labelNames, readiesFor } from "./labels.mjs";

export const SILENCE_MARKER = "<!-- moneypenny:silence-default -->";

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const short = (ms) => iso(ms).slice(5);

/**
 * What an issue's comments say about silence: `spokeLast` when his own words are the newest that no
 * lane comment came after, `applied` when a silence default already ran here. Oldest first. Pure.
 */
export function silenceFacts(comments = []) {
  let spokeLast = false;
  let applied = false;
  for (const c of comments) {
    if (fromEric(c)) spokeLast = true;
    else if (fromLane(c)) spokeLast = false;
    if (trustedComment(c) && String(c?.body ?? "").includes(SILENCE_MARKER)) applied = true;
  }
  return { spokeLast, applied };
}

/** Why rule 4 keeps this question's default from acting, else `null`. Pure. */
function veto(item, key, title) {
  const words = `${item.question} ${title ?? ""}`;
  const guess = classOf(words);
  const cls = item.cls || guess;
  if (ruleFour(guess).verdict === "irreversible") return `its words read as "${guess}"`;
  const option = item.options.find((o) => o.key === key)?.text ?? "";
  const act = ruleFourAct(`${words} ${option} ${item.onSilence}`);
  if (act) return `its words name an act of "${act}"`;
  const verdict = ruleFour(cls).verdict;
  if (verdict !== "reversible") return `class "${cls}" is ${verdict}`;
  return null;
}

/**
 * The silence default an ask states and whether it applies now. `null` when the ask states none
 * the lane could carry out: no callout, a PR, no `needs-eric`, an item whose silence line is
 * "nothing moves", names no option on offer, or gives no date. Otherwise
 * `{ applies: true, picks, date }` or `{ applies: false, why }`. `facts` is `silenceFacts`. Pure.
 */
export function silenceDefault(issue, { now = Date.now(), facts = {} } = {}) {
  if (!issue || issue.pull_request || (issue.state ?? "open") !== "open") return null;
  if (!labelNames(issue.labels).includes(NEEDS_ERIC)) return null;
  const items = parseAsk(issue.body);
  if (!items.length) return null;
  const picks = [];
  let date = 0;
  for (const [i, it] of items.entries()) {
    // The option named decides it, not the words around it: "nothing moves" names none.
    const key = silenceKey(it);
    const at = silenceDate(it.onSilence, now);
    if (!key || at === null) return null;
    const why = veto(it, key, issue.title);
    if (why) return { applies: false, why: `rule 4: ${why}; it stays his` };
    picks.push({ item: i, key });
    date = Math.max(date, at);
  }
  if (facts.applied) return { applies: false, why: "a silence default already ran here" };
  if (facts.spokeLast) return { applies: false, why: "his reply is unanswered; it is read first" };
  if (now < date) return { applies: false, why: `applies on ${iso(date)}` };
  return { applies: true, picks, date };
}

/** One ledger row per question, scored as rule 5's decided call. Pure. */
export function silenceRows({ number, title = "", items, picks, date, now = Date.now() }) {
  return picks.map(({ item, key }) => {
    const it = items[item] ?? {};
    const conf = it.confidence && !String(it.forecast).includes(it.confidence);
    return {
      date: iso(now),
      cls: it.cls || classOf(`${it.question} ${title}`),
      ask: `#${number} · ${String(it.question ?? title)
        .replace(/\s+/g, " ")
        .slice(0, 140)}`,
      predicted: it.forecast
        ? `${it.forecast}${conf ? ` (${it.confidence})` : ""}`
        : "— (no prediction recorded)",
      given: `${key} (silence default)`,
      score: `decided on his behalf (silence default, ${iso(date)})`,
      key: `${number}/silence-${iso(date)}/${item}`,
    };
  });
}

/** The comment that says what applied, why, and how to undo it. Pure. */
export function silenceComment({ items, picks, date, rows }) {
  const said = picks
    .map(({ item, key }) => {
      const text = items[item]?.options.find((o) => o.key === key)?.text ?? "";
      const lead = picks.length > 1 ? `${item + 1} → ` : "";
      return `${lead}**${key}**${text ? ` (${text.replace(/\s+/g, " ").slice(0, 160)})` : ""}`;
    })
    .join(", ");
  return [
    `No answer by ${short(date)}, so the default this ask set for silence applied: ${said}. \`${NEEDS_ERIC}\` is off and the assignment is gone. To reverse it, reply here and a session reads it; a reversal counts as a miss for the class.`,
    "",
    ...rows.map((r) => `- Alignment ledger: ${r.score} (predicted ${r.predicted})`),
    "",
    SILENCE_MARKER,
    ...ledgerMarkers(rows),
    "",
    FOOTER,
  ].join("\n");
}

/** A due default as the intent index.mjs executes, through `askOnce` under the issue's lease. Pure. */
export function silenceIntent(issue, found, now = Date.now()) {
  const items = parseAsk(issue.body);
  const rows = silenceRows({ number: issue.number, title: issue.title, items, ...found, now });
  const body = silenceComment({ items, ...found, rows });
  return {
    kind: "silence-eric",
    number: issue.number,
    title: issue.title,
    criterion: 1,
    why: `silence default due ${iso(found.date)}`,
    said: body.split("\n")[0],
    body,
    ready: readiesFor(issue, { kind: "option" }),
  };
}

/**
 * Apply one default, after re-reading the issue and its comments: the plan was made from a read that
 * can be minutes old, and a reply he posted since then outranks the default.
 */
export function executeSilence(
  intent,
  { run = sh, retry = withRetry, read = ghRest, rest = ghRestAll, now = Date.now() } = {},
) {
  const n = intent.number;
  const issue = retry(() => read(`issues/${n}`));
  const found = silenceDefault(issue, { now, facts: silenceFacts(rest(`issues/${n}/comments`)) });
  if (!found?.applies) return `· #${n} — silence default no longer due (${found?.why ?? "none"})`;
  executeReadback(intent, { run, retry, read: () => issue });
  return `🤫 #${n} — ${String(intent.said ?? "").slice(0, 120)}`;
}
