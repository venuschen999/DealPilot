// Weight presets (PRD §Ranking, US-4 AC1; DESIGN §4.2, §6). Pure: no I/O.

import type { Weights } from "./score";

// DESIGN §4.2 button order. Default (30/45/25) is a starting point, not a
// button, so it stays as DEFAULT_WEIGHTS in score.ts.
export const WEIGHT_PRESETS = [
  {
    id: "balanced",
    label: "Balanced",
    weights: { price: 35, quality: 35, popularity: 30 },
  },
  {
    id: "lowest-price",
    label: "Lowest price",
    weights: { price: 70, quality: 20, popularity: 10 },
  },
  {
    id: "best-quality",
    label: "Best quality",
    weights: { price: 15, quality: 65, popularity: 20 },
  },
  {
    id: "most-popular",
    label: "Most popular",
    weights: { price: 15, quality: 25, popularity: 60 },
  },
] as const satisfies readonly {
  id: string;
  label: string;
  weights: Weights;
}[];

// Derived from the list so the id type can't drift from the presets.
export type PresetId = (typeof WEIGHT_PRESETS)[number]["id"];
export type WeightPreset = (typeof WEIGHT_PRESETS)[number];

// DESIGN §6: a preset shows as pressed only when every weight matches exactly.
export function activePresetId(weights: Weights): PresetId | null {
  const match = WEIGHT_PRESETS.find(
    ({ weights: w }) =>
      w.price === weights.price &&
      w.quality === weights.quality &&
      w.popularity === weights.popularity,
  );
  return match?.id ?? null;
}

// Slider helpers from #17 (DESIGN §4.2): 0–100 in steps of 5.
export function clampWeight(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const stepped = Math.round(value / 5) * 5;
  return Math.max(0, Math.min(100, stepped));
}

export function weightShares(weights: Weights): Weights {
  const total = weights.price + weights.quality + weights.popularity;
  const share = (w: number) =>
    total === 0 ? 0 : Math.round((100 * w) / total);
  return {
    price: share(weights.price),
    quality: share(weights.quality),
    popularity: share(weights.popularity),
  };
}
