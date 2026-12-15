import { GOOGLE_SHOPPING_SOURCE_ID } from "@/lib/sources/google-shopping/normalize";

// Estimated provider cost per call, for the admin usage view (#23). SerpApi's
// Developer plan is $75 for 5,000 searches. Update this when the plan changes.
const COST_PER_CALL_USD: Record<string, number> = {
  [GOOGLE_SHOPPING_SOURCE_ID]: 0.015,
};

// Unknown sources (test fakes, a new adapter not priced yet) count as free
// rather than a made-up number.
export function estimateCostUsd(source: string, calls: number): number {
  return (COST_PER_CALL_USD[source] ?? 0) * calls;
}

const SOURCE_LABELS: Record<string, string> = {
  [GOOGLE_SHOPPING_SOURCE_ID]: "Google Shopping (SerpApi)",
};

export function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}
