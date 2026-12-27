/**
 * MONEYPENNY'S SCRIPT — the pure half of the rail (design handoff 2026-09-03, §6). Everything
 * she says that ISN'T the real coach's own words lives here as data and total functions: the
 * intro that plays once per account, the onboarding steer, and the keyword routing that decides
 * whether a note is feedback to file, a setup question, or something to nudge toward. Pure so the
 * specs can pin every branch without a DOM or a network; the store (`moneypenny.ts`) is the only
 * thing that acts on what this returns.
 *
 * Design principle carried whole: look for organic openings to steer the conversation toward
 * completing onboarding. The name is always capitalized — "Moneypenny ·" opens her first line.
 * A place she names is a link, written `[words](/path)` — only paths on `src/companion/places.ts`'s
 * allow-list render as one (#5238).
 */

import type { FeedbackKind } from "./feedback";

/** Where the conversation is: waiting on a setup yes/no, a feedback note, or its one follow-up. */
export type Flow = "idle" | "setup" | "fb" | "fb2";

export interface IntroContext {
  readonly connected: boolean;
  readonly firstTradeDone: boolean;
  readonly marketOpen: boolean;
  /** The thread already has messages — she says hi again and steers, never re-introduces. */
  readonly returning?: boolean;
}

const WHO =
  "Moneypenny · hi, I'm Moneypenny — your assistant here. ask me questions any time, report a bug and it gets fixed, suggest an enhancement or a new feature and it gets built.";
const ASK = "any immediate questions or support items? just ask.";
const STEER_SETUP =
  "i see your alpaca paper account isn't connected yet — that's the first step of [onboarding](/onboarding). want a hand setting it up?";
const STEER_TRADE_OPEN =
  "your account is connected — the last step is your first trade. [open Trade](/trade) and buy a stock (rung 101): review the order, confirm, and the fill unlocks the next play. the regular session should be open right now — it confirms with alpaca before any fill.";
const STEER_TRADE_CLOSED =
  "your account is connected — the last step is your first trade. [open Trade](/trade) and buy a stock (rung 101). the regular session is closed right now (9:30 am–4:00 pm et, weekdays); an order placed now waits for the open.";

export const SETUP_PATH = [
  "Moneypenny · the short path: create a free account at alpaca.markets → switch it to Paper Trading → increase the paper balance to $1,000,000 → generate api keys → paste the key and secret on the [onboarding page](/onboarding). the step-by-step cards live there, with links.",
  "stuck on a specific step? tell me which number and i'll walk you through it.",
];
const SETUP_PATH_PLANT = [
  SETUP_PATH[0] as string,
  "stuck on a specific step? tell me which number and i'll walk you through it. and if something on our side looks broken, say “file an issue” and i'll open one for the team to fix.",
];
const SETUP_DECLINED =
  "Moneypenny · no problem — the step-by-step cards are on the [onboarding page](/onboarding) whenever you're ready. anything else on your mind?";
export const FB_OPEN =
  "Moneypenny · happy to file it. what's confusing, broken, or missing? a sentence or two is plenty.";
export const FB_QUESTION =
  "Moneypenny · got it. one question — where in the app does this bite you, and what would a good outcome look like?";
/** A question about a filing already made, answered as a check, never as a new filing (#7543):
 *  "file" is the word for sending something new, "check" the word for asking where one stands, and
 *  this line says which one happened. Her Journal (`/feedback`) shows every filing's status. */
export const STATUS_CHECK =
  "Moneypenny · checking, not filing: nothing new was filed. every filing you've made shows where it stands in your [Journal](/feedback): waiting to be picked, up next, being built or shipped. the card in this chat that filed it says the same.";
export const NUDGE =
  "Moneypenny · i can help you get set up, explain how it works, answer questions, or file your feedback. tell me what's on your mind — or tap a suggestion below.";
export const FEEDBACK_OFF =
  "Moneypenny · feedback isn't switched on in this deployment yet, so your note wasn't sent.";

export interface Chip {
  readonly label: string;
  readonly msg: string;
}

const FILE_CHIP: Chip = { label: "File feedback", msg: "I want to file feedback" };

/** Right after a filing, the two filing moves name what each does (#8674): one adds to the issue
 *  just filed (her `draft_followup` card, posted only on the member's tap), the other starts a
 *  new one. "File feedback" alone left a member unsure which of the two it would do. */
export function afterFilingChips(issue: number): readonly Chip[] {
  const n = `#${String(issue)}`;
  return [
    { label: `Add to issue ${n}`, msg: `I want to add something to issue ${n}` },
    { label: "File new feedback", msg: "I want to file new feedback" },
  ];
}

/** The suggestion chips, from where the member is (NN/g: a suggestion earns its place only when
 *  it fits the moment) — a parked draft's two exits first; right after a filing, the two filing
 *  moves (`afterFilingChips`); then the next onboarding step. `justFiled` is the issue the member
 *  filed a moment ago, set only when she can draft a follow-up on it (the live chat is on and she
 *  has a linked account, the only member the server gives the follow-up tool, #9063). */
export function chipsFor(state: {
  readonly draft: boolean;
  readonly connected: boolean;
  readonly firstTradeDone: boolean;
  readonly justFiled?: number;
}): readonly Chip[] {
  if (state.draft)
    return [
      { label: "Submit", msg: "submit" },
      { label: "Never mind", msg: "never mind" },
    ];
  if (state.justFiled !== undefined) return afterFilingChips(state.justFiled);
  if (!state.connected)
    return [{ label: "Help me get set up", msg: "How do I get set up?" }, FILE_CHIP];
  if (!state.firstTradeDone)
    return [
      { label: "Walk me through my first trade", msg: "Walk me through my first trade" },
      FILE_CHIP,
    ];
  return [{ label: "How am I doing?", msg: "How am I doing on my account?" }, FILE_CHIP];
}

export const HI_AGAIN = "Moneypenny · hi again.";
export const CHAT_DOWN =
  "Moneypenny · i couldn't reach your account just now — say that again in a moment and i'll pick it up.";
export const DRAFT_DROPPED = "Moneypenny · dropped — nothing was filed.";

const ANSWER_FAILED = "Moneypenny · i couldn't answer that just now: ";

/** A failed live answer, in the failure's own words when it has any (the throttle's, the
 *  server's) — never a scripted stand-in that pretends nothing happened. */
export function answerFailed(reason: string | undefined): string {
  const why = reason?.trim();
  return why ? `${ANSWER_FAILED}${why}` : CHAT_DOWN;
}

/** Her line is `answerFailed`'s: she did not answer the line before it (#9003). */
export function isAnswerFailed(text: string): boolean {
  return text === CHAT_DOWN || text.startsWith(ANSWER_FAILED);
}

/** One similar open issue as a card line: its number links to its page when the server sent
 *  one. Square brackets in a title would read as a link of their own, so they become round. */
function similarLine(issue: {
  readonly number: number;
  readonly title: string;
  readonly url?: string;
}): string {
  const label = `#${String(issue.number)}`;
  const title = issue.title.replace(/\[/g, "(").replace(/\]/g, ")");
  const ref = issue.url?.startsWith("https://") ? `[${label}](${issue.url})` : label;
  return `- ${ref} ${title}`;
}

/** The draft as the member sees it before anything files — kind, title, details, and the one
 *  line of consent. Its exits are the card's own buttons (#7614), so the text never lists them
 *  again (#7541: the same choice said twice, and still saying "reply submit" after it was answered). */
export function draftCard(draft: {
  readonly kind: string;
  readonly title: string;
  readonly details: string;
  readonly match?: { readonly words: string };
  readonly similar?: readonly {
    readonly number: number;
    readonly title: string;
    readonly url?: string;
  }[];
}): string {
  // A matched draft says what it adds to (#8005 slice 7): the member sees, before "submit", that
  // this files as one more voice on a problem already recorded, not a new feature.
  const known = draft.match?.words ? `\n\nAdds to ${draft.match.words}` : "";
  // Open reports that read like this one (#4286): a look before "submit", never a block. Its own
  // paragraph, apart from "Adds to", so a card carrying both stays readable at 390px; no line at
  // all when nothing matched.
  const similar = draft.similar?.length
    ? `\n\nMight already be filed:\n${draft.similar.map(similarLine).join("\n")}`
    : "";
  return `[${draft.kind}] ${draft.title}\n\n${draft.details}${known}${similar}${DRAFT_ASK}`;
}

/** The card's one line of consent (#7541) — only while the draft waits on the member's tap. Its
 *  verb is the one word that files (`SUBMIT`, #7935): "send" files nothing (#8989). */
const DRAFT_ASK = "\n\n— nothing is filed until you submit it.";
/** The lines cards carried before; saved conversations still hold them: before #7541, and
 *  between #8920 and #8989. */
const OLD_DRAFT_ASKS = [
  `\n\n— reply "submit" to file it, or "never mind" to drop it.`,
  "\n\n— nothing is filed until you send it.",
];

/** A view's, follow-up's or research card's consent line (#7541), written by its own lane. */
const TAP_ASK = /\n\n— nothing is (?:saved|posted|asked) until you tap\.$/;

/** A card with a stamp (#8673, #9059), without its consent line: the stamp at its foot says where
 *  the card stands instead, so it never says "nothing is filed" above "Filed as issue #N", or
 *  "nothing is saved until you tap" above "Handed to your bots". */
export function settledCard(text: string): string {
  for (const ask of [DRAFT_ASK, ...OLD_DRAFT_ASKS])
    if (text.endsWith(ask)) return text.slice(0, -ask.length);
  return text.replace(TAP_ASK, "");
}

/** The intro, three beats: who she is, the open question, and the onboarding steer that fits.
 *  Mid-thread (`returning`) it is one beat: hi again, plus the steer. */
export function introLines(ctx: IntroContext): {
  readonly lines: readonly string[];
  readonly flow: Flow;
} {
  const lines = ctx.returning ? [HI_AGAIN] : [WHO, ASK];
  if (!ctx.connected) {
    lines.push(STEER_SETUP);
    return { lines, flow: "setup" };
  }
  if (!ctx.firstTradeDone) lines.push(ctx.marketOpen ? STEER_TRADE_OPEN : STEER_TRADE_CLOSED);
  return { lines, flow: "idle" };
}

const YES = /^(y\b|yes|sure|ok|okay|please|help|yeah|yep)/i;
const NO = /^(n\b|no\b|nah|nope|not now|later|no thanks|skip|pass)/i;

/** A clear yes or no to the setup offer — anything else is a real message, not an answer. */
export function isSetupAnswer(text: string): boolean {
  const t = text.trim();
  return t.length <= 40 && (YES.test(t) || NO.test(t));
}
const FEEDBACK =
  /feedback|bug|broken|wrong|doesn'?t work|error|crash|idea|feature|confus|missing|wish|issue|stuck|file (it|an issue|one)/i;
const BARE_FEEDBACK = /^i (want|would like|'?d like) to (file|give|leave|send)/i;

/** A member's line that opens a filing with her: the "File feedback" move's own words, a bare
 *  "i want to file…", or "i want to add something to issue #N" (#8674's move). */
export const FILING_ASK =
  /^i (want|would like|'?d like) to (file|give|leave|send|add something to issue)\b/i;
const SETUP = /key|secret|alpaca|balance|connect|paper|onboard|set ?up|sign|account/i;
/** Asking where a filing stands: a status word, and a filing the member already made. */
const STATUS_WORDS =
  /\b(status|update on|news on|progress|where(?:'s| is| are| does| do)|what happened|any word|been (built|fixed|picked)|is it (built|fixed|done|shipped)|check on)\b/i;
/** A filing that already exists, never a filing noun on its own (#9002): "a bug", "the status
 *  bar", "report" as a verb or in a market headline all hold the words and ask nothing about a
 *  filing. It must be an issue number (with or without "#", or the issue link her filed line
 *  prints), the member's own ("my last two bug reports"), or one they say was sent ("the issue I
 *  just filed", "the issue you filed for me"). #9071 widened it back to the wordings #8953 had
 *  answered. "idea" and "feature" are filing kinds; "ticket" is the order form, never a filing.
 *  #9195 put back what the parent of #9016 answered: "wish" (the Journal's word for a filing), a
 *  describing word with a hyphen or "&" ("my stale-price bug", "my P&L bug"), "issue number N",
 *  "yesterday's bug" (never "report": "yesterday's jobs report" is a market one), and "the status
 *  of the issue", where "status of" sits right against the filing, so it cannot be the status bar.
 *  #9202 added the verb-first shape ("I filed a bug yesterday…", "we reported two bugs"), where the
 *  filing noun must be the verb's object (SENT_OBJECT, narrowed by #9298), and the verbs "raised",
 *  "requested" and "logged" with "had"/"'d" ("the issue I had filed", "the feature I'd requested"). */
const FILING = "(?:(?:issue|bug|feedback|filing|request|report|idea|feature)s?|wish(?:es)?)";
/** A filing noun with no "report": in "Friday's jobs report", "report 3" or "the report's status"
 *  it is as likely a market one. The shapes away from "my" and a sent verb use this one. */
const FILED = "(?:issue|bug|feedback|filing|request|idea|feature|wish)(?:e?s)?";
/** A describing word between "my" and the filing noun: "stale-price", "P&L", "P/L" (#9256: the
 *  app's own labels say "Unrealized P/L" and "Day P/L"). */
const WORD = "[\\w'&/-]+";
/** A day the member says they filed it on (#9256 widened #9195's yesterday and today). */
const DAY =
  "(?:yesterday|today|tonight|last\\s+(?:night|week|month)|this\\s+(?:morning|week)|(?:mon|tues|wednes|thurs|fri|satur|sun)day)";
/** A filing noun followed by who sent it ("the wish you made"). "wish" counts only after "the",
 *  "that", "my", a count and the like: in "I wish you gave me…" (the Journal composer's own stem)
 *  it is the verb, and the line is a new wish (#9255). Up to two describing words may sit between
 *  ("the last wish", "the dark mode wish", #9303), but never "I", "we" or "you": in "the one thing
 *  I wish you made…" the verb is back.
 *  #9356 widened it: up to four describing words ("the last option chain filter wish"), a quoted
 *  title ('the "dark mode" wish', curly quotes too), more determiners ("another", "several", "six"),
 *  and a preposition where the determiner is dropped ("what happened to last wish I sent?"). A
 *  determiner right after a subject ("we all wish", "they both wish") is the verb's company, not
 *  the noun's, and an adverb between ("the users really wish") keeps the verb too. */
const WISH_DET =
  "(?:the|this|that|these|those|a|an|one|my|our|your|both|each|every|any|all|some|another|several|last|two|three|four|five|six|seven|eight|nine|ten|\\d+)";
/** A preposition that can stand where the determiner was dropped: "any update on another wish". */
const WISH_PREP = "(?:to|on|of|about|with|for|from|regarding)";
/** A describing word, or one word of a quoted title: "dark", '"dark', 'mode"', "“dark". */
const TITLE_WORD = "[\\w'&/\"“”-]+";
/** A subject that makes a "wish" after it the verb, wherever it stands among the describing words:
 *  "the one thing I wish", "the last thing we kind of wish". */
const WISH_SUBJECT = "(?:i|we|you|they|he|she|i'd|we'd|you'd|they'd)";
/** An adverb that makes the "wish" the verb only when it leans on it: "the users really wish".
 *  #9394: further back it describes the wish ("that really important wish I sent", "the still
 *  open wish"), or is a word of its name ("the do not disturb wish", "the always show greeks
 *  wish"); refused anywhere, each of those opened a filing and the next line was filed. */
const WISH_ADVERB = "(?:really|just|still|truly|honestly|always|also|kinda|do|so)";
/** "all" and "both" lean on the verb only after a plural subject ("the kids all wish", "my friends
 *  both wish"), and then only on the singular "wish": a plural subject never "wishes". #9439: after
 *  any other word they lead the noun, so a verb before them ("where are both wishes I sent?") or a
 *  wish named with them ("the close all wish I sent") is still a sent wish; #9406 refused every word
 *  but a preposition there, and each of those opened a filing and the next line was filed. A plural
 *  here is a word ending in one "s" that is not a verb or a pronoun ("is", "has", "this"), or one of
 *  the plurals with no "s". */
const WISH_PLURAL =
  "(?:(?!(?:is|was|has|does|this|his|its|as|us|yes|plus|thus)\\b)[\\w']*[^\\Ws']s|people|men|women|children|folk|team|crew|staff|family)";
const WISH_ALL_VERB = `(?<!\\b${WISH_PLURAL}\\s+(?:all|both)\\s+)`;
const SENT_FILING = `(?:(?:issue|bug|feedback|filing|request|report|idea|feature)s?|(?<=(?<!\\b(?:i|we|you|they)\\s+)\\b(?:${WISH_DET}|${WISH_PREP})\\s+(?:(?!${WISH_SUBJECT}\\s)${TITLE_WORD}\\s+){0,4})(?<!\\b${WISH_ADVERB}\\s+)(?:wishes|${WISH_ALL_VERB}wish))`;
/** The member (or Moneypenny, "you") having sent it: "I've just filed", "we had raised". */
const SENT_IT =
  "(?:'ve|'d|\\s+have|\\s+had)?\\s+(?:just\\s+|already\\s+)?(?:filed|sent|submitted|reported|raised|requested|logged|opened|left|gave";
/** The verb-first shape's object (#9298): "a bug", "two bugs", "feedback", "an idea", "a stale-price
 *  bug", "a feature request", right after the verb. Only a count or "my"/"our" may lead it, never
 *  "the": "I gave the new feature a try" and "I opened the feedback page" name a part of the app,
 *  not a filing. "report" and "request" alone are left out: they are as likely the verb ("I logged
 *  in to report a bug") or a request sent elsewhere ("I submitted a request to alpaca"), and "a
 *  feature request" or "a bug report" still match on their first noun. A noun naming a part of the
 *  app ("a feedback page") is not the filing either.
 *  #9359: the describing word is never itself a determiner ("the", "this", "your" slipped in as
 *  it), bare "Feedback" after "opened" is the screen (Profile → Feedback), and a filing raised with
 *  Alpaca or support was sent elsewhere ("I raised an issue with alpaca support"). */
const NOT_DET = "(?!(?:the|this|that|these|those|your|his|her|their|its)\\s)";
/** A part of the app named after a filing noun ("the feedback journal", "my feedback pages"):
 *  the screen, never the filing. Plural too (#9359). Not "list": "my wish list" is the member's
 *  own wishes (#9255). */
const NOT_PART_OF_APP =
  "(?!\\s+(?:page|tab|form|button|screen|bar|box|section|panel|link|menu|column|journal|history|view)s?\\b)";
/** A status word naming a part of the screen, not a filing's standing (#9307): "the issue's status
 *  badge is unreadable" reports the badge. */
const NOT_STATUS_PART = `(?!\\s+(?:badge|pill|chip|label|icon|dot|tag|indicator|colou?r|text)s?\\b)${NOT_PART_OF_APP}`;
/** A number that counts something, not an issue (#9307): "this bug 3 times", "a bug 10 minutes
 *  ago". */
const NOT_A_COUNT =
  "(?!\\s*(?:x\\b|%|percent\\b|[ap]\\.?m\\b|(?:time|sec(?:ond)?|min(?:ute)?|h(?:ou)?r|day|week|month|year|click|tap|trade|order|share|contract|point|pt|dollar|buck|cent)s?\\b))";
/** A filing raised with an outside desk was sent elsewhere (#9359): "with alpaca support", "with
 *  my broker's support team", "to alpaca", "to my broker", "with alpaca and they said…". #9392:
 *  only the desk itself counts. "with alpaca sync" or "with the broker balance" names what the bug
 *  is about, "to support trailing stops" what a feature is for, and bare "support" is Moneypenny
 *  (her intro calls what she handles "support items"), so each of those is still the member's. */
const OUTSIDE = "(?:alpaca|broker(?:age)?)(?:'s)?";
const OUTSIDE_DET = "(?:(?:my|the|our|their|your)\\s+)?";
const OUTSIDE_DESK =
  "(?:support|help\\s*desk|team|customer\\s+(?:service|support|care)|service\\s+desk)";
const NOT_SENT_ELSEWHERE = `(?!\\s+(?:with\\s+(?:${WORD}\\s+)?${OUTSIDE}\\s+${OUTSIDE_DESK}\\b|with\\s+${OUTSIDE_DET}${OUTSIDE}\\b,?\\s+(?:and\\s+)?(?:they|who)\\b|to\\s+${OUTSIDE_DET}${OUTSIDE}\\b))`;
/** #9391: #9359's bar on "the", "this" and "that" belongs to two verbs, not every sent one. "I gave
 *  the feature a try" and "I opened the feedback" name a part of the app tried; "I filed the bug
 *  yesterday", "I raised the issue" and "I opened the issue" name the member's own filing. So the
 *  determiner leads the filing noun after any sent verb but "gave", and after "opened" only before a
 *  noun that is never a screen's name ("feedback" and "feature" are: Profile → Feedback). "list"
 *  after it is the screen too ("the feedback list"); "my wish list" never reaches this shape. */
const SENT_DET = "(?:the|this|that|these|those)\\s+";
const SENT_NOUN = "(?:issue|bug|feedback|filing|idea|feature|wish)(?:e?s)?\\b";
const SENT_THE = `(?:(?<!\\b(?:gave|opened)\\s+)${SENT_DET}(?:${WORD}\\s+)?${SENT_NOUN}|(?<=\\bopened\\s+)${SENT_DET}(?:${WORD}\\s+)?(?:issue|bug|filing|idea|wish)(?:e?s)?\\b)(?!\\s+lists?\\b)`;
const SENT_OBJECT = `(?:(?:(?:an?|one|two|three|four|five|some|several|a\\s+(?:few|couple(?:\\s+of)?)|another|\\d+|my|our)\\s+(?:${WORD}\\s+)?|(?<!\\bopened\\s+)(?:${NOT_DET}${WORD}\\s+)?)${SENT_NOUN}|${SENT_THE})${NOT_PART_OF_APP}${NOT_SENT_ELSEWHERE}`;
/** The words naming the member's own filing after "my"/"our" or "<day>'s". Two of any word, as
 *  before; or, #9395, up to four that only name it ("my last option chain filter wish", 'my "dark
 *  mode" wish'), the same length and quotes #9356 gave the "wish I sent" shape. A longer run is a
 *  name only while it holds no article, preposition, conjunction or subject: in "my account balance
 *  after the bug fix" the filing noun belongs to the clause, not to "my". */
const NAME_STOP =
  "(?:the|a|an|this|that|and|or|but|so|after|before|since|with|without|to|on|of|in|for|from|at|by|about|into|is|was|are|were|i|we|you|they|it|he|she)";
const OWN_NAME = `(?:(?:${WORD}\\s+){0,2}|(?:(?!${NAME_STOP}\\s)${TITLE_WORD}\\s+){1,4})`;
const OWN_FILING = new RegExp(
  [
    "#\\d+",
    // #9256: any filing noun before a marked number ("bug no. 7", "idea # 3"). #9307: a bare
    // number only after "issue" or long enough to be an issue ("bug 8673"), never a count ("idea
    // 1 would be…", "this bug 3 times").
    `\\b${FILED}\\s+(?:(?:number|num\\.?|no\\.?)\\s*(?:#\\s*)?|#\\s*)\\d+\\b`,
    `\\b(?:issues?\\s+\\d+|${FILED}\\s+\\d{3,})\\b${NOT_A_COUNT}`,
    "/issues/\\d+",
    // #9359: "my feedback page" is the screen, not the member's filing.
    `\\b(?:my|our)\\s+${OWN_NAME}${FILING}\\b${NOT_PART_OF_APP}`,
    `\\b${DAY}'s\\s+${OWN_NAME}${FILED}\\b`,
    // "status of" or "on" right against the filing, or the filing's own status (#9256), never a
    // part of the app ("the status on the feedback page", "the issue's status badge", #9307).
    `\\bstatus\\s+(?:of|on)\\s+(?:the|this|that)\\s+${FILED}\\b${NOT_PART_OF_APP}`,
    `\\b(?:the|this|that|my|our)\\s+(?:${WORD}\\s+){0,2}${FILED}'s\\s+status\\b${NOT_STATUS_PART}`,
    `\\b${SENT_FILING}\\s+(?:that\\s+)?(?:i|we|you)${SENT_IT}|made)\\b`,
    `\\b(?:i|we)${SENT_IT})\\s+${SENT_OBJECT}`,
  ].join("|"),
  "i",
);
/** "the bug" alone could be anyone's, so it counts as a filing only where a phrase asks how that
 *  filing is coming along ("has the bug been fixed?", "any update on the issue?"). Not "status",
 *  "where", "what happened" or "progress": those also ask about the status bar, a market report or
 *  a progress bar. "report" is left out: "any news on the report" is as likely a market one.
 *  #9203: the phrase must point at the filing, not sit anywhere in the line beside it. "the issue
 *  is the news on the landing page never loads", "the feature I'd like is a daily update on…" and
 *  "I thought that issue had been fixed" (a regression reported) each held both and asked nothing.
 *  A filing noun as a label ("check on this bug: the orders page is blank") carries a report.
 *  #9309: #9203's three shapes were too tight, so questions the parent answered as a check opened
 *  the filing question. Words may stand between the filing and "been" ("has the feature request
 *  been built?", "has the issue already been fixed?"), "hasn't" asks too, "any … about" works
 *  like "on" ("any word about the bug?", never "the news about the feature launch is wrong"), a dash or colon after "any update on the issue" is the
 *  member going on ("— it's been a week"; only "check on this bug:" is a label), and the question
 *  after the filing may sit anywhere in its sentence ("the bug where the chart freezes when I
 *  scroll on mobile, is it fixed?"), though never past a full stop: "the feature request page is
 *  blank. is it fixed…?" reports the page. */
const THE_FILING_NOUN =
  "(?:the|this|that)\\s+(?:(?:issue|bug|feedback|filing|idea|feature|request)s?|wish(?:es)?)\\b";
const THE_FILING = `${THE_FILING_NOUN}(?!\\s*[:—–]|\\s+-\\s)`;
const ASKS_ABOUT_THE_FILING = new RegExp(
  [
    `\\b(?:(?:update|news|word)\\s+on|any\\s+(?:update|news|word)\\s+about)\\s+${THE_FILING_NOUN}`,
    `\\bcheck\\s+on\\s+${THE_FILING}`,
    `\\b(?:has|have)(?:n't|\\s+not)?\\s+${THE_FILING}\\s+(?:[\\w'-]+\\s+){0,2}been\\s+(?:built|fixed|picked)\\b`,
    `\\b${THE_FILING}[^?!:;—–.]*?\\b(?:any\\s+word|is\\s+it\\s+(?:built|fixed|done|shipped))\\b`,
  ].join("|"),
  "i",
);
/** "the bug, has it been fixed?": the filing named, then asked after at once, read by
 *  asksAfterTheFiling beside the member's own filing (#9309). */
const THE_FILING_FIRST = new RegExp(`\\b${THE_FILING_NOUN}`, "i");
/** Where one clause of a line ends (#9203): "issue 1: where is the search box? issue 2: …" lists
 *  two reports, and "same as issue 8673 but on the ladder page: the status never updates" names an
 *  old issue to describe a new one. Only a colon or dash followed by a space, so a link's "https:"
 *  and "P/L" stay whole; never a full stop, so "issue no. 8673" does. */
const CLAUSE_END = /[?!;]+|:\s|[—–]|\s-\s/;
/** A clause that is nothing but a status question (#9308): "what's the status", "any update",
 *  "where does it stand". It names no subject of its own, so it asks after the filing in the clause
 *  beside it, either side ("What's the status? I filed a bug yesterday.", "issue 8673: what's the
 *  status?"). The whole clause must be the question, so "where is the search box" and "the status
 *  never updates" (#9203's two-report and same-as lines) stay reports.
 *  #9429: the list holds a subject-less wording for every STATUS_WORDS alternative, the words the
 *  parent of #9265 answered beside a filing: "what's the current status", "any status update",
 *  "progress", "where's it at", "where is it", "where are we on it", "where do we stand", "what
 *  happened", "can you check on it", and her name before or after ("Hi Moneypenny, what's the
 *  status?"). A subject of its own still makes it a report ("where's the fills page", "what
 *  happened to my order", "check on the ladder page"); a bare "update" stays one too, since "issue
 *  8673 - update: the chart is blank again" adds to the filing rather than asking after it. */
const STATUS_NOUN = "(?:(?:current|latest)\\s+)?(?:status|progress)";
const PLAIN_STATUS_CORE = [
  `(?:what|how)(?:'s|\\s+is)\\s+(?:the\\s+)?(?:${STATUS_NOUN}|latest)`,
  `(?:the\\s+)?${STATUS_NOUN}(?:\\s+(?:update|check|request|report))?`,
  `(?:any|an)\\s+(?:status\\s+|progress\\s+)?(?:update|news|word|progress)s?`,
  "(?:update|news|word)\\s+(?:on|of|with|about)\\s+(?:it|that|this|them)",
  "where(?:'s|\\s+(?:does|do|is|are))\\s+(?:it|they|that|this|we|things)(?:\\s+(?:stand(?:ing)?|at))?",
  "what(?:'s|\\s+is)?\\s+happen(?:ed|ing)",
  "(?:(?:can|could|would|will)\\s+you\\s+)?(?:please\\s+)?check\\s+(?:in\\s+)?on\\s+(?:it|that|this|them)",
].join("|");
/** Her name called before or after the question, a comma or so between. */
const CALLS_HER = "moneypenny";
const PLAIN_STATUS_ASK = new RegExp(
  `^(?:${CALLS_HER}[\\s,.!—–-]*)?(?:${PLAIN_STATUS_CORE})(?:\\s+(?:on|of|with|to|about|for)\\s+(?:it|that|this|them))?(?:\\s+(?:yet|now|please))?(?:,?\\s*${CALLS_HER})?[\\s.?!]*$`,
  "i",
);
/** A clause that asks after the filing beside it: the plain question, or one of ASKS_AFTER_IT's
 *  shapes as the whole clause ("has it been fixed", "did it get picked up"). #9430: opening the
 *  clause was not enough. "Has this been reported already?", "Was this done on purpose?" and "Is
 *  this being counted twice?" open on the same shapes, then ask about something else. */
const asksBeside = (clause: string): boolean => {
  const c = clause.trim().replace(LEAD_IN, "");
  return PLAIN_STATUS_ASK.test(c) || ASK_WHOLE.test(c);
};
/** Opening a filing ("i'd like to file…", "i want to submit my feedback…", "file a bug: …", "i
 *  want to add something to issue #N"): never a check, even with a status word in it. The
 *  contraction has no space after "i" ("i'd"). */
const OPENS_FILING =
  /^(?:i(?:\s+(?:want|would like)|\s*'?d like)\s+to\s+(?:file|give|leave|send|report|add|submit|share)\b|(?:(?:can|could|would|will)\s+you\s+)?(?:please\s+)?(?:file|submit|log)\s+(?:a|an|my|our|this)\b)/i;
/** A filing written out in the same line (#9196): "my" names whose it is, not that it was sent.
 *  A filing noun as a label ("my feedback: …", "my feedback is: …", "here's my bug report: …") or
 *  "my <filing> is the …" carries the report itself, so the status word inside it ("the status
 *  bar") is its subject. A wish says itself in more shapes (#9255): "my wish is to…", "my wish
 *  would be…", "my wish list: …" and "my wish for the app: …". */
const FILING_LABEL = new RegExp(
  `^(?:here(?:'s|\\s+is)\\s+)?(?:(?:my|our|a|an)\\s+)?(?:${WORD}\\s+){0,2}${FILING}(?:\\s+(?:is|was))?(?:\\s*[:—–]|\\s+-\\s)`,
  "i",
);
const WRITES_FILING = new RegExp(
  [
    FILING_LABEL.source,
    // "to" and "for" (#9203): "my idea is to show the status of each bot" is the idea itself.
    // A day stands where "my" did (#9307): "this morning's issue is the status bar hiding my total".
    `\\b(?:(?:my|our)\\s+(?:${WORD}\\s+){0,2}${FILING}|${DAY}'s\\s+(?:${WORD}\\s+){0,2}${FILED})\\s+(?:is|was)\\s+(?:that|the|a|an|how|when|with|about|to|for)\\b`,
    `\\b(?:my|our)\\s+(?:${WORD}\\s+){0,2}wish(?:es)?\\s+(?:list\\s*[:—–]|for\\s+[^:?]{1,40}:|(?:is|was|would\\s+be|will\\s+be)\\s+(?:to|that|the|a|an|for|how|when|with|about)\\b)`,
  ].join("|"),
  "i",
);
/** #9399: the shapes of WRITES_FILING that write a new report out, as a label does: "my bug is
 *  that …", "my feedback is the …", "my idea is to …", "my wish list: …", "my wish is to …". The
 *  words after them are the report, so #9304's rule holds: a question counts only where it opens
 *  them ("my wish list: any update on it?") or stands before the filing ("any update on #8673? my
 *  bug is the same chart freeze"). "my <filing> was about …", "is a week old" and "is about …"
 *  name a filing already sent and stay with the read below. */
const WRITES_NEW = new RegExp(
  [
    `\\b(?:my|our)\\s+(?:${WORD}\\s+){0,2}${FILING}\\s+is\\s+(?:that|the|how|when|with|to|for)\\b`,
    `\\b(?:my|our)\\s+(?:${WORD}\\s+){0,2}wish(?:es)?\\s+(?:list\\s*[:—–]|for\\s+[^:?]{1,40}:|(?:is|would\\s+be|will\\s+be)\\s+(?:to|that|the|a|an|for|how|when|with|about)\\b)`,
  ].join("|"),
  "i",
);
/** The same line asking how that filing is coming along (#9252): "my bug report: any update on
 *  it?", "my feature request — has it been built yet?", "my issue was about X, is it fixed?". A
 *  label or "my <filing> was about …" then names the filing being asked after, not a report being
 *  written. Read only after WRITES_FILING matched, so it needs no STATUS_WORDS ("did it get
 *  picked up?" holds none), and a bare "any update?" elsewhere stays #9065's. Each shape points at the filing ("it", "my
 *  issue", a status word as the label's own head), so a report that describes a screen with
 *  "update" or "is it" in it ("the update on the chart is slow", "is it just me?") stays a report. */
/** What happens to a filing, in the app's own words too: "filed as issue #N" (filedLine) and
 *  "Closed, not built" (feedback-recent.tsx). Never "filled": that is an order. */
const DONE_TO_IT =
  "(?:filed|logged|received|fixed|built|done|shipped|resolved|merged|closed|released|deployed|addressed|handled|reviewed|triaged|seen|read|picked|taken|looked|worked)";
/** Where a filing goes on its way to members (#9398): "is it in the app yet?", "is it in the next
 *  release?". Never any place: "is it in UTC?" asks about a screen. */
const FILING_PLACE =
  "(?:progress|the\\s+(?:works|queue|app|(?:(?:next|latest|new)\\s+)?(?:build|release|update|version)))";
/** #9398: shapes ASKS_ANYWHERE leaves out because, read anywhere in a written-out report, they
 *  match its own words. These two count where the question opens what follows the filing
 *  (OPENS_WITH_ASK) or is a whole piece beside it (ASK_WHOLE): "I sent feedback last week, did it
 *  get filed?", "I filed a bug, did you get it?", "My bug is a week old, did you get to it?". */
const DID_GET = "\\bdid\\s+(?:it|they|you|anyone|someone)\\s+get\\s+";
const GOT_DONE =
  "(?:filed|logged|received|fixed|built|done|shipped|resolved|merged|released|deployed|addressed|handled|reviewed|triaged|seen|read|picked|looked|worked)";
const ASKS_WHEN_OPENING = [
  `${DID_GET}${GOT_DONE}\\b`,
  "\\bdid\\s+(?:you|anyone|someone)\\s+get\\s+(?:to\\s+)?(?:it|that|this|them)\\b",
].join("|");
/** #9398: these also say something about a position, an order or a screen ("my position vanished,
 *  did it get closed?", "my idea is a dark mode, is it in the app already?", "the price feed froze,
 *  is it live now?"), so they ask after a filing only straight after the filing named ("issue 8673:
 *  did it get closed?", "I requested a feature, is it in the app yet?"), read by asksAfterTheFiling
 *  alone. */
const ASKS_RIGHT_AFTER = [
  `${DID_GET}(?:closed|taken)\\b`,
  `\\b(?:is|are|was|were)\\s+(?:it|they|this|that)\\s+(?:in\\s+${FILING_PLACE}\\b|live\\s*(?:(?:yet|now)\\s*)?(?:[?.!]|$))`,
].join("|");
const ASKS_ANYWHERE = new RegExp(
  [
    `\\b(?:update|news|word|progress)\\s+(?:on|about|with)\\s+(?:it|that|this|them|(?:my|our|the|this|that)\\s+(?:${WORD}\\s+){0,2}${FILING})\\b`,
    "\\bany\\s+(?:update|news|word|progress)\\s*(?:yet\\s*)?(?:[?.!]|$)",
    "\\b(?:has|have|had)\\s+(?:it|they|this|that)\\s+been\\b",
    // #9304: "live" only as the question's last word ("is it live yet?"), never "is this live
    // data…?", and "in" only as a filing's place ("is it in progress?"), never "is it in UTC?".
    "\\b(?:is|are|was|were)\\s+(?:it|they|this|that)\\s+(?:built|fixed|done|shipped|resolved|being|in\\s+(?:progress|the\\s+(?:works|queue|build|next\\s+(?:build|release|update))))\\b",
    "\\b(?:is|are|was|were)\\s+(?:it|they|this|that)\\s+live\\s*(?:yet\\s*)?(?:[?.!]|$)",
    // "get" only with what happens to a filing: "did it get filled?" asks about an order.
    "\\bdid\\s+(?:it|they|you|anyone|someone)\\s+(?:get\\s+(?:picked|fixed|built|shipped|looked|done|resolved|merged|seen|read)|fix|build|ship|look|pick)\\b",
    "\\bwhere\\s+(?:does|do|is|are)\\s+(?:it|they|that|this)\\s+(?:stand|at)\\b",
    "\\bwhat(?:'s|\\s+is)?\\s+happen(?:ed|ing)\\s+(?:to|with)\\s+(?:it|that|them)\\b",
    "\\b(?:anyone|someone|you)\\s+(?:working|looking)\\s+(?:on|at|into)\\s+(?:it|that|this|them)\\b",
    `\\bstatus\\s+(?:of|on)\\s+(?:it\\b|them\\b|(?:my|our|the|this|that)\\s+(?:${WORD}\\s+){0,2}${FILING}\\b)`,
  ].join("|"),
  "i",
);
/** The phrase that asks after a filing only as the line's own label ("Status request: issue
 *  #8673"). Never read on the words after a label (#9396): there "status update when a bot trades"
 *  is the report itself. */
const STATUS_PHRASE = "(?:status|progress)\\s+(?:request|check|update)";
const ASKS_AFTER_IT = new RegExp(`${ASKS_ANYWHERE.source}|^${STATUS_PHRASE}\\b`, "i");
/** #9304: after a label ("my bug: …") the words are the report itself, so the shapes above, read
 *  anywhere, matched its own words ("my bug: my order vanished, did it get filled?", "my feedback:
 *  the update on this chart is slow"). The label is asked after only when the question opens what
 *  follows it ("my bug: has it been fixed?"), or the label is itself one ("Status request: …"). */
/** #9434: the words a question may open on before one of the shapes above, so "is there any
 *  update on it?", "can I get an update on it?", "do you know what happened to it?" and "is anyone
 *  working on it?" still open what follows the filing. A short list of question openers, never any
 *  word: "issue 8673 was closed but…, is anyone looking at this?" keeps #9310's tail cap. */
const ASK_OPENER =
  "(?:(?:is|are)\\s+there|(?:can|could|may)\\s+(?:i|we)\\s+(?:get|have)|do(?:es)?\\s+(?:you|anyone|someone)\\s+know|(?:is|are)(?=\\s+(?:anyone|someone|you)\\b))\\s+";
const OPENS_WITH_ASK = new RegExp(
  `^(?:${ASK_OPENER})?(?:(?:any|an|what(?:'s|\\s+is)(?:\\s+the)?)\\s+)?(?:${ASKS_AFTER_IT.source}|${ASKS_WHEN_OPENING})`,
  "i",
);
/** OPENS_WITH_ASK, or one of ASKS_RIGHT_AFTER's shapes, read straight after the filing. */
const OPENS_RIGHT_AFTER = new RegExp(`${OPENS_WITH_ASK.source}|^(?:${ASKS_RIGHT_AFTER})`, "i");
/** #9430: one of the shapes above as a whole clause. After it, only what happens to a filing
 *  ("…been fixed", "…get picked up", "…being looked at"), a word pointing back at it, and "yet",
 *  "already" or "now" may follow, so "has this been reported already" or "is this being counted
 *  twice" asks about something else and stays a report. DONE_TO_IT sits above ASKS_ANYWHERE. */
const ASK_WHOLE = new RegExp(
  `(?:${OPENS_WITH_ASK.source})(?:\\s+${DONE_TO_IT})?(?:\\s+(?:up|on|at|into|to|with|about))?(?:\\s+(?:it|that|this|them))?(?:\\s+(?:yet|already|now|please|so\\s+far))*[\\s.?!]*$`,
  "i",
);
/** The same test on the words after a label (#9396). The status phrase counts there only when it
 *  is the whole question and points at the filing, if at anything ("my bug: status update on it?",
 *  "my bug: status check on my bug report"); followed by anything else it opens the report. The
 *  same question openers as OPENS_WITH_ASK may stand first (#9397): "my bug: is there any update?",
 *  "my feature request: is anyone working on it?". */
const OPENS_WITH_ASK_AFTER_LABEL = new RegExp(
  [
    `^(?:${ASK_OPENER})?(?:(?:any|an|what(?:'s|\\s+is)(?:\\s+the)?)\\s+)?(?:${ASKS_ANYWHERE.source})`,
    `^${STATUS_PHRASE}(?:\\s+(?:on|of|about|for)\\s+(?:it|that|this|them|#\\d+|(?:my|our|the|this|that)\\s+(?:${WORD}\\s+){0,2}${FILING}(?:\\s+#?\\d+)?))?(?:\\s+(?:yet|now|please))?[\\s.?!]*$`,
  ].join("|"),
  "i",
);

/** The ✎ mark's tags in front of the line (`prompt-tags.ts` → `taggedLine`): "✎ Market: …". The
 *  first colon followed by a space ends them, so a time in a label ("2:00") does not. A label's own
 *  colon-plus-space is sent as " · " (`taggedLine`), so that first one is always the tags' end
 *  (#9306). */
const TAG_PREFIX = /^✎[^\n]*?:\s+/u;
/** What may stand in front of an opener or a label and still leave it the line's start (#9253):
 *  a greeting ("Hi, my feedback: …") or "this is" ("this is my feedback: …"). A short list, never
 *  any word: "what's the status of my bug report: the chart one?" asks about a filing. */
const LEAD_IN = /^(?:(?:hi|hey|hello|ok|okay|so|also|btw)\b[\s,.!—–-]*|this\s+is\s+)+/i;

/** The line as the filing patterns read it: a phone's curly apostrophe ("here’s", "I’d") folded to
 *  the straight one the patterns spell, and the ✎ tags dropped (#9253). */
const plainLine = (text: string): string =>
  text.trim().replace(/[‘’]/g, "'").replace(TAG_PREFIX, "");

/** The row ask box's own prefix (`landing-ask.ts` → `eventQuestion` / `chatQuestion`:
 *  'About "…" (Dec 2): '). The box sends it in place of a ✎ tag, so it names the row the same way. */
const ROW_PREFIX = /^about\s+".*?"(?:\s+\([^)]*\))?:\s+/i;

/** The member's own words: the ✎ tags (#9390) and the row ask box's prefix (#9438) dropped, nothing
 *  else touched. Every word test reads these, never the row's name: a calendar row named "…the
 *  October new issue" or "…budget balance" sent "what does this mean for bonds?" to the filing
 *  question or the setup path, from the ✎ mark and from the row's own ask box alike. */
const ownWords = (text: string): string =>
  text.trim().replace(TAG_PREFIX, "").replace(ROW_PREFIX, "");

/** A status check, not a filing: never routed into the feedback questions. */
export function isStatusCheck(text: string): boolean {
  const t = plainLine(text);
  const start = t.replace(LEAD_IN, "");
  if (OPENS_FILING.test(start)) return false;
  // The line names its filing itself, so the question after it is all a check needs. After a
  // label, that question has to come first (#9304).
  const label = FILING_LABEL.exec(start);
  if (label) {
    const rest = start.slice(label[0].length).trimStart();
    // Or the plain question is all that follows it ("my bug report: what's the status?", #9308).
    return (
      OPENS_WITH_ASK.test(start) ||
      OPENS_WITH_ASK_AFTER_LABEL.test(rest) ||
      PLAIN_STATUS_ASK.test(rest)
    );
  }
  if (WRITES_FILING.test(start)) {
    // A report written out: only a question before it, or one opening its words, asks (#9399).
    const writes = WRITES_NEW.exec(t);
    if (!writes) return ASKS_AFTER_IT.test(t) || asksBesideWritten(t);
    const before = t.slice(0, writes.index);
    const rest = t.slice(writes.index + writes[0].length).trimStart();
    return (
      ASKS_AFTER_IT.test(before) ||
      asksBesideWritten(t, writes.index) ||
      OPENS_WITH_ASK_AFTER_LABEL.test(rest) ||
      PLAIN_STATUS_ASK.test(rest)
    );
  }
  // The status phrase and the member's filing in one clause (#9203), never anywhere in the line.
  const clauses = t.split(CLAUSE_END);
  if (clauses.some((c) => STATUS_WORDS.test(c) && OWN_FILING.test(c))) return true;
  // A plain question in the clause beside the filing, before or after it (#9308), where that
  // clause is about the filing, not a report naming it on its way (#9430).
  const beside = (i: number) =>
    aboutTheFiling(clauses[i - 1]) ||
    (aboutTheFiling(clauses[i + 1]) && !isLabel(clauses[i + 1], clauses[i + 2]));
  if (clauses.some((c, i) => asksBeside(c) && beside(i))) return true;
  if (asksAfterTheFiling(t)) return true;
  // "the bug" could be anyone's, so its question stays in the first sentence (#9309).
  if (asksAfterTheFiling(t.split(/\.\s/)[0] ?? t, THE_FILING_FIRST)) return true;
  return ASKS_ABOUT_THE_FILING.test(t);
}

/** #9431: "<day>'s bug was about …" (#9307) and "my bug was about …" (#9252) say what a filing was
 *  about, and ASKS_AFTER_IT alone, which only knows it/that/my-pointed questions, ended the read
 *  there. A plain status question as a piece of its own ("yesterday's bug was about the chart
 *  freezing, what's the status?", "What's the status? My bug was …") asks after that filing, and a
 *  clause naming a filing beside a status word ("any update on #8673? yesterday's bug was …") asks
 *  after that one. The written-out clause itself never counts, so "this morning's issue is the
 *  status bar hiding my total" stays a report.
 *  #9524: with a new report written out at `writtenAt` (#9399), only what stands before it may ask,
 *  but a clause is still the line's own. Cut at `writtenAt`, "Thanks, issue 8673 has been fixed. My
 *  new bug is that …" left a clause holding the old filing and "been fixed" without the written
 *  filing that makes it a report, so it read as a check. The clauses read are the line's, those
 *  starting before `writtenAt`. */
function asksBesideWritten(t: string, writtenAt: number = t.length): boolean {
  const before = t.slice(0, writtenAt);
  if (before.split(PIECE_END).some(asksBeside)) return true;
  return t
    .split(CLAUSE_END)
    .slice(0, before.split(CLAUSE_END).length)
    .some((c) => STATUS_WORDS.test(c) && OWN_FILING.test(c) && !WRITES_FILING.test(c.trim()));
}

/** How many words may stand before the filing, or between it and the question after it. */
const NEAR_WORDS = 4;
/** #9403: a longer tail, up to this many words, when it only says what the filing was about ("a
 *  bug with the chart on Monday", "my request about the dark mode toggle for charts") and the plain
 *  question is all that follows it ("any update?"). It opens on a preposition and holds no word
 *  that starts a clause of its own, so a new report naming an old issue on its way ("same as bug
 *  8673 but on the ladder page", "after issue 8673 was fixed the chart froze") keeps #9310's cap. */
const DESCRIBED_WORDS = 8;
const DESCRIBES_IT =
  /^(?:with|about|on|in|from|for|regarding|re|concerning|of|at|to)\b(?!.*\b(?:but|and|so|because|though|although|which|that|was|were|is|are|has|have|had|now|then|still)\b)/i;
/** Where a piece of the line ends for the read below: a clause end, a comma or a full stop. */
const PIECE_END = /[?!;,]+\s*|\.\s+|:\s|[—–]|\s-\s/;
const words = (s: string): number => s.split(/\s+/).filter((w) => /\w/.test(w)).length;
/** #9435: what the four words before the filing are counted past. The row ask box's own prefix
 *  (`landing-ask.ts` → `eventQuestion` / `chatQuestion`: 'About "…" (Dec 2): '), an earlier
 *  sentence ("Thanks for the help yesterday. Issue 8673, …"), a greeting or her name ("Hi
 *  Moneypenny,", "Good morning,"), and a follow-up phrase ("I wanted to follow up on", "just
 *  checking in on"). Each says nothing about the filing, so counted, it pushed a plain status
 *  question past the cap into a new filing. A filing deep in its own sentence ("the fills page
 *  broke after issue 8673") is still a new report on its way, as #9310 meant. `ROW_PREFIX` itself
 *  sits beside `TAG_PREFIX` above: `ownWords` drops it too (#9438). */
const SENTENCE_END = /[.!?]+\s+/;
const GREETING =
  /^(?:(?:hi|hey|hello|ok|okay|so|also|btw|good\s+(?:morning|afternoon|evening|day)|morning|moneypenny)\b[\s,.!—–-]*)+/i;
const FOLLOW_UP =
  /^(?:i(?:'m|\s+am)\s+|i\s+(?:just\s+)?(?:wanted|want|would\s+like|'?d\s+like|was\s+hoping)\s+to\s+)?(?:just\s+)?(?:follow(?:ing)?\s+up|check(?:ing)?(?:\s+(?:in|back))?|circl(?:e|ing)\s+back)\s+(?:on|about|regarding|re|with)\s+/i;
const leadBefore = (s: string): string =>
  (s.replace(ROW_PREFIX, "").split(SENTENCE_END).pop() ?? "")
    .replace(GREETING, "")
    .replace(FOLLOW_UP, "");

/** #9430: a short tail that only says when or by whom ("yesterday", "I filed last week"), never one
 *  that goes on to a subject of its own ("Bot #2 shows the wrong trade", "issue 8673 is still
 *  broken"): no word that starts a clause and no determiner. */
const SHORT_TAIL_STOP =
  /\b(?:but|and|so|because|though|although|which|that|was|were|is|are|has|have|had|now|then|still|the|a|an|my|our|your|this|these|those)\b/i;

/** A clause beside a plain question that is about the member's filing (#9430): the filing named
 *  near its start, and after it a short tail or a description (#9403's shape) at most. Read
 *  anywhere in the clause, a new report naming an old issue on its way ("Not sure if this is
 *  related to issue 8673, but the fills page is blank") was taken for the filing asked after. */
function aboutTheFiling(clause: string | undefined): boolean {
  if (clause === undefined) return false;
  const own = OWN_FILING.exec(clause);
  if (!own || words(clause.slice(0, own.index)) > NEAR_WORDS) return false;
  const tail = clause
    .slice(own.index + own[0].length)
    .replace(/^[\s,.]+/, "")
    .replace(/[\s.,]+$/, "");
  return onlyDescribes(tail);
}

/** A tail that only says when, by whom or what the filing was about: a short tail of its own, or a
 *  description (#9403's shape), which may follow a word or two of when ("I filed a bug yesterday
 *  about the chart"). */
function onlyDescribes(tail: string): boolean {
  if (words(tail) <= NEAR_WORDS && !SHORT_TAIL_STOP.test(tail)) return true;
  if (words(tail) > DESCRIBED_WORDS) return false;
  const ws = tail.split(/\s+/);
  for (let k = 0; k <= 2 && k < ws.length; k++) {
    if (SHORT_TAIL_STOP.test(ws.slice(0, k).join(" "))) return false;
    if (DESCRIBES_IT.test(ws.slice(k).join(" "))) return true;
  }
  return false;
}

/** A filing noun with a clause after it is a label ("My feedback: the new layout hides my P/L."):
 *  the member writing a filing, never one being asked after (#9430). */
const isLabel = (clause: string | undefined, next: string | undefined): boolean =>
  clause !== undefined && next !== undefined && FILING_LABEL.test(`${clause.trim()}: `);

/** A filing named, then asked after in a later clause ("issue 8673: any update on it?", "my idea
 *  from Monday: where does it stand?"). #9310: only where the filing is what the line is about. It
 *  stands near the start ("following up on issue 8673, has it been fixed?"), and the question
 *  opens what follows it, at once or after a short tail of its own ("from Monday"). Read over the
 *  whole rest of the line, a new report that names an old issue on its way ("not sure if this is
 *  related to issue 8673, but the fills page is blank. Has this been reported already?") was
 *  answered "nothing new was filed", and its follow-up got the nudge. */
function asksAfterTheFiling(t: string, filing: RegExp = OWN_FILING): boolean {
  const own = filing.exec(t);
  if (!own || words(leadBefore(t.slice(0, own.index))) > NEAR_WORDS) return false;
  const rest = t.slice(own.index + own[0].length).replace(/^[\s,.:;—–-]+/, "");
  if (OPENS_RIGHT_AFTER.test(rest)) return true;
  if (asksAfterFirstPiece(rest)) return true;
  // "the bug" could be anyone's, so only the member's own filing reads past its first piece.
  return filing === OWN_FILING && asksPastTheTail(rest);
}

function asksAfterFirstPiece(rest: string): boolean {
  const end = PIECE_END.exec(rest);
  if (!end) return false;
  const tail = rest.slice(0, end.index);
  const after = rest.slice(end.index + end[0].length).trimStart();
  // ASKS_RIGHT_AFTER past a tail with a subject of its own ("…, my order vanished, did it get
  // taken?") is that subject's (#9398); past "yesterday" or "last week" it is the filing's.
  if (words(tail) <= NEAR_WORDS)
    return (SHORT_TAIL_STOP.test(tail) ? OPENS_WITH_ASK : OPENS_RIGHT_AFTER).test(after);
  return words(tail) <= DESCRIBED_WORDS && DESCRIBES_IT.test(tail) && PLAIN_STATUS_ASK.test(after);
}

/** #9436: the second word of a two-word filing noun the filing patterns stop short of ("I filed a
 *  bug report", "a feature request"), so the tail does not open on it. */
const NOUN_TAIL = /^(?:reports?|requests?)\b\s*/i;
/** #9440: the filing's own numbers right after its noun ("I submitted those ideas #8673 and
 *  #8674", "the bugs #8673, #8674 and #8675"). They name the filing, so the tail is what follows
 *  them; read as tail words, the "and" between two numbers stopped the description ("on Monday")
 *  and a status check opened a new filing. Only a number may follow the "and", so "#8673 and the
 *  fills page is blank" keeps its "and" and stays a report. */
const FILING_NUMBERS = /^#?\d+\b(?:(?:\s*,\s*(?:(?:and|&)\s+)?|\s+(?:and|&)\s+)#?\d+\b)*[\s,]*/i;
/** #9436: a piece that points back at the filing before saying more of it: "that I filed last
 *  week", "the one about the chart". */
const POINTS_BACK =
  /^(?:(?:that|which)\s+(?:i|we)(?:'ve|\s+have|\s+had)?\s+(?:just\s+|already\s+)?(?:filed|sent|submitted|reported|raised|requested|logged|opened|made)|the\s+one)\b\s*/i;
/** How many words all of the tail's pieces may hold together. */
const TAIL_WORDS = 12;

/** #9436: the first piece alone was read, so a question with no comma before it ("I filed a bug
 *  yesterday any update?"), a "that I filed…" tail, a tail with a comma of its own ("issue 8673, the
 *  one about the chart, any update?") or a two-word filing noun opened a new filing where the parent
 *  of #9383 answered a check. Here the question is a whole status question ending the line
 *  (asksBeside), and every piece before it only describes the filing (onlyDescribes, after a
 *  POINTS_BACK opener), so a new report naming an old issue on its way ("issue 8673 the fills page
 *  is blank, any update?") still has a subject of its own and keeps #9310's cap. */
function asksPastTheTail(rest: string): boolean {
  const r = rest.replace(NOUN_TAIL, "").replace(FILING_NUMBERS, "");
  for (const m of r.matchAll(/(?:^|\s)(?=\S)/g)) {
    const at = m.index + m[0].length;
    if (!asksBeside(r.slice(at))) continue;
    const tail = r.slice(0, at).replace(/[\s,.;:—–-]+$/, "");
    if (words(tail) > TAIL_WORDS) continue;
    const pieces = tail.split(PIECE_END).map((p) => p.trim().replace(POINTS_BACK, ""));
    if (pieces.every(onlyDescribes)) return true;
  }
  return false;
}

export type Routed =
  | { readonly kind: "say"; readonly lines: readonly string[]; readonly flow: Flow }
  /** A general question — Moneypenny answers it live (`/api/companion`), the scripted lines
   *  standing in when the chat isn't switched on or fails. */
  | { readonly kind: "chat"; readonly fallback: readonly string[] }
  /** A note worth filing — ask the one sharp question (the coach's, or the scripted one). */
  | { readonly kind: "ask"; readonly note: string }
  /** The answer to that question — file now. */
  | { readonly kind: "file"; readonly answer: string };

/** Where a note goes, given where the conversation is. Total: every input routes somewhere. */
export function routeNote(note: string, flow: Flow): Routed {
  const text = note.trim();
  if (flow === "fb2") return { kind: "file", answer: text };
  if (flow === "setup") {
    return YES.test(text)
      ? { kind: "say", lines: SETUP_PATH_PLANT, flow: "idle" }
      : { kind: "say", lines: [SETUP_DECLINED], flow: "idle" };
  }
  // Asked where a filing stands: answered as a check, before "issue" or "bug" reads as a new one.
  if (flow !== "fb" && isStatusCheck(text))
    return { kind: "say", lines: [STATUS_CHECK], flow: "idle" };
  // The word tests read the member's words (#9390); the note keeps its tags, so a filing still
  // says what it was asked from. The length test reads the whole line on purpose: a short
  // "this is broken" under a tag names its place, so it gets the one question and keeps the tag.
  const own = ownWords(text);
  if (flow === "fb" || FEEDBACK.test(own)) {
    if (flow !== "fb" && (BARE_FEEDBACK.test(own) || text.length < 25))
      return { kind: "say", lines: [FB_OPEN], flow: "fb" };
    return { kind: "ask", note: text };
  }
  if (SETUP.test(own)) return { kind: "chat", fallback: SETUP_PATH };
  return { kind: "chat", fallback: [NUDGE] };
}

/** The filing's kind, read off the note — the coach and the issue labels both take one. */
export function inferKind(note: string): FeedbackKind {
  const own = ownWords(note);
  if (/bug|broken|error|crash|wrong|doesn'?t work|fails?\b/i.test(own)) return "bug";
  if (/feature|add |new |could you|would be (nice|great)|wish/i.test(own)) return "feature";
  return "idea";
}

/** The scripted filing when the coach isn't wired: title = the member's first line, ≤80 chars
 *  (the tag stays in the details, #9390). */
export function scriptedDraft(note: string, answer: string): { title: string; details: string } {
  const first = (ownWords(note).split("\n")[0] ?? "").trim();
  return {
    title: first.slice(0, 80),
    details: `${note}\n\n---\n\nWhere it bites / a good outcome:\n${answer}`,
  };
}

/** What she says once the issue exists — with the link, so the member can go watch it. */
export function filedLine(number: number, title: string, url?: string): string {
  const where = url ? ` open it here: ${url}` : "";
  return `Moneypenny · filed as issue #${number} — “${title}”.${where} your context went into the filing. watch this thread for the answer.`;
}

/** The desk's own word after a filing, as a system line — filed and waiting to be picked, never a
 *  "shipped" claim, and never "on the build queue": nothing builds a filing until `ready` lands, and
 *  no filing carries it the moment it is filed (#6316). Profile → Feedback then says where it
 *  stands, in the same words Moneypenny answers with. Filing no longer lifts the ladder gate (that's
 *  `MESSAGE_OPS_LINE` now, on her first reply), so every filing gets the same word regardless of
 *  whether it's the member's first. */
export const OPS_LINE =
  "sauron·ops · filed · waiting to be picked. it joins the build queue once it's picked — Profile → Feedback shows where it stands.";

/** The desk's own word the moment a member has said anything to her — the ladder gate's whole
 *  bar (Eric's 2026-09-03 ruling): a message opens trading, no filing required. */
export const MESSAGE_OPS_LINE =
  "sauron·ops · logged: trading milestone M·02 is now unlocked on your account. buy your first stock (rung 101) to get moving.";
