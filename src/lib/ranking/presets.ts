// Weight presets (PRD §Ranking, US-4 AC1; DESIGN §4.2, §6). Pure: no I/O.

import type { Weights } from "./score";

export type PresetId =
  "balanced" | "lowest-price" | "best-quality" | "most-popular";

export type WeightPreset = {
  readonly id: PresetId;
  readonly label: string;
  readonly weights: Readonly<Weights>;
};

// DESIGN §4.2 button order. Default (30/45/25) is a starting point, not a
// button, so it stays as DEFAULT_WEIGHTS in score.ts.
export const WEIGHT_PRESETS: readonly WeightPreset[] = [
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
];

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
