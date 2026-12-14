// Card text. Missing provider data is said plainly, never filled in (PRD:
// "Provider data is incomplete" -> Limited data, no fabricated values).
import type { Platform } from "@/lib/sources/types";

const PLATFORM_LABELS: Record<Exclude<Platform, "OTHER">, string> = {
  AMAZON: "Amazon",
  EBAY: "eBay",
  WALMART: "Walmart",
  BEST_BUY: "Best Buy",
  TARGET: "Target",
};

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function formatPrice(price: number): string {
  return usd.format(price);
}

export function formatReviews(count: number | null): string {
  if (count === null) return "Review count not listed";
  return `${count.toLocaleString("en-US")} ${count === 1 ? "review" : "reviews"}`;
}

export function ratingText(rating: number | null): string {
  return rating === null ? "No rating" : rating.toFixed(1);
}

export function platformLabel(platform: Platform, storeName: string): string {
  if (platform !== "OTHER") return PLATFORM_LABELS[platform];
  return storeName.trim() || "Store";
}

export function shippingText(shipping: string | null): string {
  return shipping ?? "Shipping not listed";
}

export function returnsText(days: number | null): string {
  if (days === null) return "Returns not listed";
  return days === 0 ? "No returns" : `${days}-day returns`;
}
