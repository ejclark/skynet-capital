// Type surface for scripts/moneypenny/ask-parse.mjs (see index.d.mts for why scripts/ ships
// hand-written declarations instead of `allowJs`).
export interface AskOption {
  key: string;
  text: string;
  predicted: boolean;
}
/** One numbered question of a `Needs from you` callout and what it says about itself. */
export interface AskItem {
  question: string;
  options: AskOption[];
  /** The option letter predicted, when the prediction names one. */
  predicted: string | null;
  confidence: string | null;
  /** The prediction as written, letter or prose. */
  forecast: string | null;
  onSilence: string | null;
  unblocks: string | null;
  /** The class the ask states for itself (`- Class:` sub-line), lower-cased, else null. */
  cls: string | null;
  /** What stays broken while he says nothing, with a date (`- Cost of waiting:` sub-line, #9714). */
  cost: string | null;
}
export function calloutLines(body?: string | null): string[] | null;
export function decisionLine(body?: string | null): string | null;
export function parseAsk(body?: string | null): AskItem[];
export function missingParts(items?: AskItem[]): string[];
export function hasDate(text?: string | null): boolean;
export function costOf(items?: readonly AskItem[]): string | null;
export function costFromText(text?: string | null): string | null;
