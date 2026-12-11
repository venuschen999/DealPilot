// Weight presets and slider helpers (PRD Ranking; DESIGN §4.2, §6). Pure: no I/O.

import type { Weights } from "./score";

// The four PRD presets only: the 30/45/25 defaults are not a preset, so no chip
// is pressed until the shopper picks one (DESIGN §6 screenshot).
export const PRESETS = [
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
] as const satisfies readonly { id: string; label: string; weights: Weights }[];

export type PresetId = (typeof PRESETS)[number]["id"];

export function presetFor(weights: Weights): PresetId | null {
  const match = PRESETS.find(
    (p) =>
      p.weights.price === weights.price &&
      p.weights.quality === weights.quality &&
      p.weights.popularity === weights.popularity,
  );
  return match ? match.id : null;
}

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
