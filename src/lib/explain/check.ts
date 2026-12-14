// Post-check on model-written explanations (PRD risk "Explanations state wrong
// numbers": numeric post-check plus template fallback; US-6 AC3). Pure. A
// false here means the caller shows the template instead.

import { weightShares } from "../ranking/presets";
import type { Weights } from "../ranking/score";
import type { CompareSummary } from "./summary";
import type { CardFacts, Factor } from "./facts";
import type { ExplainListing } from "./templates";

export type CheckListing = ExplainListing & {
  dealScore: number;
  rank: number | null;
};

export const MAX_EXPLANATION_LENGTH = 300;

// A scale is only free inside a scale phrase ("4.2 out of 5", "62/100");
// a bare 5 or 100 must be one of the listing's own values.
const SCALE_PHRASE = /\s*(?:out of|\/)\s*(?:5|100)\b/gi;
// Numbers written as words can't be checked, so they aren't allowed.
const NUMBER_WORDS = /\b(?:dozen|hundred|thousand|million|billion)s?\b/i;

const MENTIONS: Record<Factor | keyof CompareSummary, RegExp> = {
  price: /price|cheap|afford|cost/i,
  quality: /quality|rating|rated|star/i,
  popularity: /popular|review/i,
  bestPrice: /price|cheap|afford|cost/i,
  bestQuality: /quality|rating|rated|star/i,
  bestOverall: /score|overall/i,
};

const WEAKNESS = /weak|trade-?off|downside|falls short|lags/i;

// "1,249.00" is one number; a comma followed by a space separates two.
export function numbersIn(text: string): number[] {
  const found = text.match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g) ?? [];
  return found.map((n) => Number(n.replace(/,/g, "")));
}

const near = (a: number, n: number) => Math.abs(a - n) < 0.005;

// Weight shares count only when written as a percentage ("45%").
function numbersAllowed(
  text: string,
  allowed: number[],
  shares: number[] = [],
): boolean {
  if (NUMBER_WORDS.test(text)) return false;
  const rest = text
    .replace(SCALE_PHRASE, "")
    .replace(/(\d+(?:\.\d+)?)%/g, (match, n: string) =>
      shares.some((s) => near(s, Number(n))) ? "" : match,
    );
  return numbersIn(rest).every((n) => allowed.some((a) => near(a, n)));
}

function listingNumbers(listing: CheckListing): number[] {
  const { price, rating, reviewCount, dealScore, rank } = listing;
  return [
    price,
    dealScore,
    ...(rating === null ? [] : [rating, Number(rating.toFixed(1))]),
    ...(reviewCount === null ? [] : [reviewCount]),
    ...(rank === null ? [] : [rank]),
  ];
}

function lengthOk(text: string): boolean {
  const t = text.trim();
  return t.length > 0 && t.length <= MAX_EXPLANATION_LENGTH;
}

// Clauses split at sentence punctuation or ", " (not inside "12,400" or "4.7").
function callsWeak(text: string, factor: Factor): boolean {
  return text
    .split(/[.;:!?](?:\s|$)|,\s/)
    .some((clause) => WEAKNESS.test(clause) && MENTIONS[factor].test(clause));
}

export function checkCardText(
  text: string,
  listing: CheckListing,
  facts: CardFacts,
  weights: Weights,
): boolean {
  const shares = Object.values(weightShares(weights));
  if (!lengthOk(text)) return false;
  if (!numbersAllowed(text, listingNumbers(listing), shares)) return false;
  if (!facts.top.every((k) => MENTIONS[k].test(text))) return false;
  if (facts.top.some((k) => callsWeak(text, k))) return false;
  // The trade-off must be named as a weakness, not merely mentioned.
  if (facts.tradeOff && !callsWeak(text, facts.tradeOff)) return false;
  return !(/exact match/i.test(text) && listing.matchType !== "EXACT");
}

export function checkBulletText(
  text: string,
  listing: CheckListing,
  topic: keyof CompareSummary,
): boolean {
  // An over-budget Best overall (every column over budget) must keep saying so.
  const keepsBudget =
    topic !== "bestOverall" ||
    listing.rank !== null ||
    /over (?:your )?budget/i.test(text);
  return (
    lengthOk(text) &&
    numbersAllowed(text, listingNumbers(listing)) &&
    MENTIONS[topic].test(text) &&
    keepsBudget
  );
}
