import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeftIcon, CompareIcon } from "@/components/icons";
import { PAGE, PANEL, PRIMARY_BUTTON } from "../results/styles";
import { Notices } from "./Notices";

const STEPS = [
  <>
    Tap{" "}
    <span className="rounded-md border border-border-strong bg-surface px-2 py-0.5">
      + Compare
    </span>{" "}
    on a product
  </>,
  <>Select 2 to 4 products</>,
  <>
    Tap <strong>Compare side by side</strong>
  </>,
];

// DESIGN §4.4 (screens/03b-compare-empty.png). "Top picks from your last
// search" needs search history (#21), so it is not rendered yet.
export function CompareEmpty({
  resultsHref,
  notes = [],
  banner,
}: {
  resultsHref: string;
  notes?: string[];
  // A pending save can still finish here (#47 review), so its banner shows.
  banner?: ReactNode;
}) {
  return (
    <main className={`${PAGE} max-w-[1200px] py-10`}>
      <Link
        href={resultsHref}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:text-primary-hover"
      >
        <ArrowLeftIcon />
        Back to results
      </Link>
      <h1 className="font-display text-[34px] font-bold">Compare products</h1>
      {banner}
      <Notices notes={notes} />
      <section
        aria-labelledby="compare-empty-heading"
        className={`${PANEL} mt-6 flex flex-col items-center px-6 py-12 text-center`}
      >
        <span className="flex size-20 items-center justify-center rounded-card bg-primary-soft text-primary">
          <CompareIcon />
        </span>
        <h2
          id="compare-empty-heading"
          className="mt-6 font-display text-2xl font-bold"
        >
          No products selected yet
        </h2>
        <p className="mt-3 max-w-[520px] text-muted">
          Pick at least 2 products from your results to see their price, quality
          and popularity side by side.
        </p>
        <ol
          aria-label="How to compare"
          className="mt-6 flex flex-wrap justify-center gap-3"
        >
          {STEPS.map((step, i) => (
            <li
              key={i}
              className="flex min-h-11 items-center gap-3 rounded-control bg-bg px-4 py-2 text-ink-3"
            >
              <span
                aria-hidden="true"
                className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-white"
              >
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={resultsHref} className={PRIMARY_BUTTON}>
            Choose from results
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-control border border-border-strong bg-surface px-5 font-semibold text-ink hover:border-ink-3"
          >
            Start a new search
          </Link>
        </div>
      </section>
    </main>
  );
}
