"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowLeftIcon } from "@/components/icons";
import { type ParsedIds, resultsHref } from "@/lib/compare/compare-params";
import { selectForCompare } from "@/lib/compare/select";
import { weightShares } from "@/lib/ranking/presets";
import type { Weights } from "@/lib/ranking/score";
import type { Listing } from "@/lib/sources/types";
import { formatPrice } from "../results/format";
import { SearchFailed } from "../results/StatusPanels";
import { PAGE, PANEL } from "../results/styles";
import { useSearch } from "../results/use-search";
import { CompareEmpty } from "./CompareEmpty";
import { CompareTable } from "./CompareTable";

type Props = {
  query: string | null;
  selection: ParsedIds;
  budget?: number;
  weights: Weights;
};

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;
const wasWere = (n: number) => (n === 1 ? "was" : "were");

const staleText = (n: number) =>
  `${plural(n, "selected listing is", "selected listings are")} no longer in these results.`;

// /compare?q=…&ids=…&budget=…&w=…: the URL is the whole state. Listings are
// not stored, so the page re-runs the search (#14 serves it from its 30-minute
// cache) and ranks it with the shared engine (docs/plans/19-compare.md).
export function CompareView({ query, selection, budget, weights }: Props) {
  if (query === null || selection.ids.length < 2) {
    return (
      <CompareEmpty
        resultsHref={
          query === null ? "/results" : resultsHref({ query, budget, ids: [] })
        }
        notice={
          query === null && selection.ids.length >= 2
            ? "This compare link doesn't say which search it came from. Choose products from your results again."
            : undefined
        }
      />
    );
  }
  return (
    <CompareSearch
      query={query}
      selection={selection}
      budget={budget}
      weights={weights}
    />
  );
}

function CompareSearch(props: Props & { query: string }) {
  const { state, retry } = useSearch(props.query);
  if (state.status === "loading") {
    return (
      <main className={`${PAGE} py-10`}>
        <p role="status" className="text-muted">
          Loading the products to compare…
        </p>
      </main>
    );
  }
  if (state.status === "error") {
    return <SearchFailed error={state.error} onRetry={retry} />;
  }
  return <CompareResults {...props} listings={state.data.listings} />;
}

function CompareResults({
  query,
  selection,
  budget,
  weights,
  listings,
}: Props & { query: string; listings: Listing[] }) {
  const { columns, missing } = useMemo(
    () => selectForCompare(listings, selection.ids, { weights, budget }),
    [listings, selection.ids, weights, budget],
  );
  const back = resultsHref({ query, budget, ids: selection.ids });

  if (columns.length < 2) {
    return (
      <CompareEmpty
        resultsHref={resultsHref({ query, budget, ids: [] })}
        notice={`${staleText(missing)} Search again to pick new ones.`}
      />
    );
  }

  return (
    <main className={`${PAGE} max-w-[1200px] py-10`}>
      <Link
        href={back}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:text-primary-hover"
      >
        <ArrowLeftIcon />
        Back to results
      </Link>
      <h1 className="font-display text-[34px] font-bold">
        {`Compare ${columns.length} products`}
      </h1>
      <p className="mt-1 text-muted">{weightsLine(weights, budget)}</p>
      <Notices notes={notesFor(selection, missing)} />
      {/* The 3-bullet recommendation summary is #18 (explanations). */}
      <CompareTable columns={columns} />
      <p className="mt-4 text-sm text-muted">
        Prices refresh each time results are loaded.
      </p>
    </main>
  );
}

function weightsLine(weights: Weights, budget: number | undefined): string {
  const s = weightShares(weights);
  const line = `Scored with your weights: Price ${s.price}% · Quality ${s.quality}% · Popularity ${s.popularity}%`;
  return budget === undefined
    ? line
    : `${line} · Budget ${formatPrice(budget)}`;
}

function notesFor(selection: ParsedIds, missing: number): string[] {
  const { duplicates, invalid, overLimit } = selection;
  return [
    missing > 0 && staleText(missing),
    duplicates > 0 &&
      `${plural(duplicates, "duplicate", "duplicates")} ${wasWere(duplicates)} ignored.`,
    invalid > 0 &&
      `${plural(invalid, "invalid id", "invalid ids")} ${wasWere(invalid)} ignored.`,
    overLimit > 0 &&
      `Only the first 4 ids in the link are used; ${overLimit} more ${wasWere(overLimit)} ignored.`,
  ].filter((n): n is string => typeof n === "string");
}

function Notices({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <div role="status" className={`${PANEL} mt-4 px-5 py-3 text-ink-2`}>
      <ul className="list-disc pl-5">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}
