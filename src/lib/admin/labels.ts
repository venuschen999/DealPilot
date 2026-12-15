// Admin copy for flag reasons and decisions (DESIGN §4.7, §4.9).
import type { FlagReason, Resolution } from "@prisma/client";

export const REASON_LABELS: Record<FlagReason, string> = {
  DIFFERENT_PRODUCT: "Different product",
  WRONG_COLOR_OR_SIZE: "Wrong color or size",
  WRONG_PRICE: "Wrong price",
  OTHER: "Other",
};

export const DECISIONS: {
  value: Resolution;
  label: string;
  description: string;
}[] = [
  {
    value: "RELABEL_SIMILAR",
    label: "Change label to “Similar” for this search",
    description:
      "Keeps the listing in results but stops calling it an exact match.",
  },
  {
    value: "REMOVE_FROM_SEARCH",
    label: "Remove from results for this search",
    description: "Hides the listing whenever this search is run.",
  },
  {
    value: "BLOCK_EVERYWHERE",
    label: "Block this listing from all searches",
    description: "Use for spam, counterfeit or broken listings.",
  },
  {
    value: "DISMISSED",
    label: "Dismiss: the match is correct",
    description: "No change to results; the report is closed.",
  },
];

export function decisionLabel(value: Resolution): string {
  return DECISIONS.find((d) => d.value === value)?.label ?? value;
}

const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatShortDate(date: Date): string {
  return shortDate.format(date);
}
