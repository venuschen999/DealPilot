// What a "Why this rank" sentence may claim (DESIGN §6, US-6). Pure: no I/O,
// runs in the browser next to the ranking.

import type { FactorScores, Weights } from "../ranking/score";

export type Factor = keyof Weights;

// Also the tie order: equal contributions name price before quality.
export const FACTORS: readonly Factor[] = ["price", "quality", "popularity"];

const TRADE_OFF_BELOW = 0.5;

export type CardFacts = {
  top: Factor[]; // 0–2 factors, largest weighted contribution first
  tradeOff: Factor | null;
};

export function cardFacts(factors: FactorScores, weights: Weights): CardFacts {
  const contribution = (k: Factor) => weights[k] * factors[k];
  // Array.prototype.sort is stable, so FACTORS order settles ties.
  const top = FACTORS.filter((k) => contribution(k) > 0)
    .sort((a, b) => contribution(b) - contribution(a))
    .slice(0, 2);
  // Only factors not named as strengths, so a card never says "highest on
  // price … weaker on price" (US-6: explanations never contradict).
  const weakest = FACTORS.filter((k) => !top.includes(k)).sort(
    (a, b) => factors[a] - factors[b],
  )[0];
  const tradeOff =
    weakest !== undefined && factors[weakest] < TRADE_OFF_BELOW
      ? weakest
      : null;
  return { top, tradeOff };
}
