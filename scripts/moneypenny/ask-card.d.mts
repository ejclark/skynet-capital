// Type surface for scripts/moneypenny/ask-card.mjs (see index.d.mts for why scripts/ ships
// hand-written declarations instead of `allowJs`).
import type { AskItem } from "./ask-parse.mjs";

export const ASSIGN_MARKER: string;
export const UNASSIGN_MARKER: string;
export const CARD_OPEN: string;
export const CARD_ITEMS: number;
export const NO_DEFAULT_SILENCE: string;

/** The machine twin of a card, read back out of the ask comment. */
export interface CardTwin {
  items: {
    keys: string[];
    predicted: string | null;
    confidence: string | null;
    forecast: string | null;
    question: string;
    cls?: string;
  }[];
}

export function askRank(input?: {
  labels?: (string | { name?: string })[];
  title?: string;
  decision?: string;
}): 1 | 2 | 3 | 4;
export function assignmentComment(card?: {
  decision?: string;
  items?: AskItem[];
  more?: number;
  heldPr?: boolean;
}): string;
export function cardOf(askBody?: string): CardTwin | null;
export function cardTwin(item: AskItem): CardTwin["items"][number];
