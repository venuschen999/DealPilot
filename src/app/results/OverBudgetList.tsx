import type { ScoredListing } from "@/lib/ranking/rank";
import { formatPrice, platformLabel } from "@/lib/format/listing-text";

// US-4 AC2: over-budget listings leave the ranking but stay visible.
export function OverBudgetList({
  budget,
  listings,
}: {
  budget: number;
  listings: readonly ScoredListing[];
}) {
  if (listings.length === 0) return null;
  return (
    <section
      aria-labelledby="over-budget-heading"
      className="mt-6 rounded-card border border-dashed border-border-strong p-5"
    >
      <h3 id="over-budget-heading" className="font-semibold">
        {`Over your ${formatPrice(budget)} budget`}
      </h3>
      <ul className="mt-1 text-sm text-muted">
        {listings.map((l) => (
          <li key={l.id}>
            <a
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center underline hover:text-primary-hover"
            >
              {`${l.title} · ${platformLabel(l.platform, l.storeName)} · ${formatPrice(l.price)}`}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
