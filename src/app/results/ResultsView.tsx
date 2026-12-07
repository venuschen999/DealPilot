"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useMemo, useState } from "react";
import { ExternalIcon, ImageIcon, StarIcon } from "@/components/icons";
import {
  clampWeight,
  PRESETS,
  presetFor,
  weightShares,
} from "@/lib/ranking/presets";
import {
  rankListings,
  type RankedListing,
  type ScoredListing,
} from "@/lib/ranking/rank";
import { DEFAULT_WEIGHTS, type Weights } from "@/lib/ranking/score";
import { searchListings, type SearchError } from "@/lib/search/client";
import { type SearchResponse, sourceLabel } from "@/lib/search/response";
import {
  formatPrice,
  formatReviews,
  platformLabel,
  ratingText,
  returnsText,
  shippingText,
} from "./format";
import { parseBudget } from "./results-params";

type FetchState =
  | { status: "loading" }
  | { status: "error"; error: SearchError }
  | { status: "ready"; data: SearchResponse };

type Props = { query: string | null; initialBudget?: number };

export function ResultsView({ query, initialBudget }: Props) {
  if (!query) {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-6 py-10">
        <h1 className="font-display text-[34px] font-bold">Results</h1>
        <p className="mt-2 text-muted">
          Search for a product to see ranked deals here.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-11 items-center rounded-control bg-primary px-5 font-semibold text-white hover:bg-primary-hover"
        >
          Start a search
        </Link>
      </main>
    );
  }
  return <SearchResults query={query} initialBudget={initialBudget} />;
}

function SearchResults({
  query,
  initialBudget,
}: {
  query: string;
  initialBudget?: number;
}) {
  const [state, setState] = useState<FetchState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS);
  const [budgetText, setBudgetText] = useState(
    initialBudget === undefined ? "" : String(initialBudget),
  );
  const budget = parseBudget(budgetText);

  useEffect(() => {
    const controller = new AbortController();
    searchListings(query, { signal: controller.signal }).then(
      (result) =>
        setState(
          result.ok
            ? { status: "ready", data: result.data }
            : { status: "error", error: result.error },
        ),
      () => {}, // aborted: a newer search owns the state
    );
    return () => controller.abort();
  }, [query, attempt]);

  const ranking = useMemo(
    () =>
      state.status === "ready"
        ? rankListings(state.data.listings, { weights, budget })
        : null,
    [state, weights, budget],
  );

  const retry = () => {
    setState({ status: "loading" });
    setAttempt((a) => a + 1);
  };

  if (state.status === "loading") {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-6 py-10">
        <p role="status" className="text-muted">
          {`Searching for “${query}”…`}
        </p>
      </main>
    );
  }

  if (state.status === "error") {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-6 py-10">
        <div
          role="alert"
          className="rounded-card border border-border bg-surface p-6"
        >
          <h1 className="font-display text-2xl font-bold">
            {state.error === "rate-limited"
              ? "Too many searches"
              : "Search is unavailable right now"}
          </h1>
          <p className="mt-2 text-muted">
            {state.error === "rate-limited"
              ? "You can run 20 searches every 10 minutes. Try again in a few minutes."
              : "We couldn't load listings. Check your connection and try again."}
          </p>
        </div>
        <button
          type="button"
          onClick={retry}
          className="mt-4 inline-flex min-h-11 items-center rounded-control bg-primary px-5 font-semibold text-white hover:bg-primary-hover"
        >
          Try again
        </button>
      </main>
    );
  }

  const { listings, failedSources } = state.data;

  if (listings.length === 0) {
    return (
      <main className="mx-auto w-full max-w-[1240px] px-6 py-10">
        {failedSources.length > 0 ? (
          <div
            role="alert"
            className="rounded-card border border-border bg-surface p-6"
          >
            <h1 className="font-display text-2xl font-bold">
              No source responded
            </h1>
            <p className="mt-2 text-muted">
              {`These sources failed: ${failedSources.map((f) => sourceLabel(f.source)).join(", ")}. Try again in a moment.`}
            </p>
          </div>
        ) : (
          <div className="rounded-card border border-border bg-surface p-6">
            <h1 className="font-display text-2xl font-bold">
              {`No listings found for “${query}”`}
            </h1>
            <p className="mt-2 text-muted">
              Try fewer words or a different product name.
            </p>
          </div>
        )}
        <Link
          href="/"
          className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary underline hover:text-primary-hover"
        >
          Start a new search
        </Link>
      </main>
    );
  }

  const ranked = ranking?.ranked ?? [];
  const overBudget = ranking?.overBudget ?? [];
  const exact = listings.filter((l) => l.matchType === "EXACT").length;
  const platforms = new Set(listings.map((l) => l.platform)).size;
  const shares = weightShares(weights);
  const pressed = presetFor(weights);
  const allZero = weights.price + weights.quality + weights.popularity === 0;
  const prices = listings.map((l) => l.price);
  const budgetMin = Math.floor(Math.min(...prices) / 10) * 10;
  const budgetMax = Math.ceil(Math.max(...prices) / 10) * 10;
  const budgetInvalid = budgetText.trim() !== "" && budget === undefined;

  return (
    <main className="flex-1">
      <div className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex size-13 shrink-0 items-center justify-center rounded-control bg-row-divider text-ink-3">
              <ImageIcon className="size-6" />
            </span>
            <div className="min-w-0">
              <h1 className="font-semibold break-words">{query}</h1>
              <p className="text-sm text-muted">
                {`${platforms} ${platforms === 1 ? "platform" : "platforms"} · ${listings.length} listings found · ${exact} exact ${exact === 1 ? "match" : "matches"}`}
              </p>
            </div>
          </div>
          <Link
            href={`/?q=${encodeURIComponent(query)}`}
            className="inline-flex min-h-11 items-center rounded-control border border-border-strong bg-surface px-4 text-[15px] font-medium hover:border-ink-3"
          >
            Refine search
          </Link>
        </div>
      </div>

      <div className="mx-auto flex max-w-[1240px] flex-wrap items-start gap-6 px-6 py-8">
        <aside
          aria-labelledby="priorities-heading"
          className="w-full rounded-card border border-border bg-surface p-5 md:w-[300px]"
        >
          <h2
            id="priorities-heading"
            className="font-display text-lg font-bold"
          >
            Your priorities
          </h2>
          <p className="mt-1 text-sm text-muted">
            Rankings update as the weights change.
          </p>

          <div role="group" aria-labelledby="presets-label" className="mt-5">
            <p
              id="presets-label"
              className="text-xs font-semibold tracking-wider text-ink-3 uppercase"
            >
              Presets
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={pressed === p.id}
                  onClick={() => setWeights(p.weights)}
                  className={`min-h-11 rounded-full border px-4 text-sm font-medium ${pressed === p.id ? "border-primary bg-primary text-white" : "border-border-strong bg-surface text-ink hover:border-ink-3"}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {(
            [
              ["price", "Price", "Lower price scores higher"],
              [
                "quality",
                "Quality",
                "Average rating (4.0★ and below scores 0)",
              ],
              [
                "popularity",
                "Popularity",
                "Number of reviews (10,000+ scores full marks)",
              ],
            ] as const
          ).map(([key, label, hint]) => (
            <WeightSlider
              key={key}
              label={label}
              hint={hint}
              value={weights[key]}
              share={shares[key]}
              onChange={(v) =>
                setWeights((w) => ({ ...w, [key]: clampWeight(v) }))
              }
            />
          ))}
          {allZero && (
            <p className="mt-3 text-sm text-muted">
              All weights are 0: listings are ordered by price, then reviews.
            </p>
          )}

          <div className="mt-5 border-t border-border pt-5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="budget-range" className="font-semibold">
                Max budget
              </label>
              <div className="flex items-center gap-1">
                <span aria-hidden="true" className="text-muted">
                  $
                </span>
                <label htmlFor="budget-input" className="sr-only">
                  Max budget in dollars
                </label>
                <input
                  id="budget-input"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  placeholder="No limit"
                  value={budgetText}
                  aria-invalid={budgetInvalid}
                  aria-describedby={budgetInvalid ? "budget-error" : undefined}
                  onChange={(e) => setBudgetText(e.target.value)}
                  className="min-h-11 w-28 rounded-control border border-border-strong px-3 text-right tabular-nums"
                />
              </div>
            </div>
            <input
              id="budget-range"
              type="range"
              min={budgetMin}
              max={budgetMax}
              step={10}
              value={budget ?? budgetMax}
              onChange={(e) => setBudgetText(e.target.value)}
              className="mt-3 h-11 w-full accent-primary"
            />
            <div className="flex justify-between text-sm text-muted">
              <span>{formatPrice(budgetMin)}</span>
              <span>{formatPrice(budgetMax)}</span>
            </div>
            {budgetInvalid && (
              <p id="budget-error" className="mt-2 text-sm text-deal">
                Enter an amount of $0 or more.
              </p>
            )}
          </div>
        </aside>

        <section aria-labelledby="deals-heading" className="min-w-0 flex-1">
          <h2 id="deals-heading" className="font-display text-[28px] font-bold">
            Best deals for you
          </h2>
          <p className="text-sm text-muted">
            {budget === undefined
              ? `${ranked.length} listings · no budget set`
              : `${ranked.length} within budget · ${overBudget.length} over budget`}
          </p>

          {failedSources.length > 0 && (
            <div
              role="status"
              aria-labelledby="sources-heading"
              className="mt-4 rounded-card border border-border bg-deal-soft p-4"
            >
              <h3 id="sources-heading" className="font-semibold">
                Some sources didn&apos;t respond
              </h3>
              <ul className="mt-1 text-sm text-ink-2">
                {failedSources.map((f) => (
                  <li key={f.source}>
                    {`${sourceLabel(f.source)} ${f.reason === "timeout" ? "timed out" : "failed"}. Showing listings from the other sources.`}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <ol aria-label="Ranked listings" className="mt-4 flex flex-col gap-4">
            {ranked.map((l) => (
              <li key={l.id}>
                <ListingCard listing={l} />
              </li>
            ))}
          </ol>

          {budget !== undefined && overBudget.length > 0 && (
            <OverBudget budget={budget} listings={overBudget} />
          )}
        </section>
      </div>
    </main>
  );
}

function WeightSlider({
  label,
  hint,
  value,
  share,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  share: number;
  onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div className="mt-5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <span className="text-sm text-muted tabular-nums">{`${share}% of score`}</span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        aria-valuetext={`${value}, ${share}% of score`}
        aria-describedby={`${id}-hint`}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 h-11 w-full accent-primary"
      />
      <p id={`${id}-hint`} className="text-sm text-muted">
        {hint}
      </p>
    </div>
  );
}

function ListingCard({ listing: l }: { listing: RankedListing }) {
  const titleId = useId();
  const [imageFailed, setImageFailed] = useState(false);
  const platform = platformLabel(l.platform, l.storeName);
  return (
    <article
      aria-labelledby={titleId}
      className={`flex flex-wrap gap-5 rounded-card border bg-surface p-5 ${l.rank === 1 ? "border-primary" : "border-border"}`}
    >
      <div className="flex flex-col items-center gap-3">
        <p className="font-display font-bold text-ink-3">{`#${l.rank}`}</p>
        <div className="flex size-24 items-center justify-center overflow-hidden rounded-control bg-row-divider text-ink-3">
          {l.imageUrl && !imageFailed ? (
            <Image
              src={l.imageUrl}
              alt={l.title}
              width={96}
              height={96}
              unoptimized
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="size-24 object-contain"
            />
          ) : (
            <ImageIcon />
          )}
        </div>
      </div>

      <div className="min-w-[220px] flex-1">
        <ul className="flex flex-wrap gap-2 text-xs font-semibold">
          {l.badge && (
            <li className="rounded-md bg-deal-soft px-2 py-1 font-bold text-deal">
              {l.badge}
            </li>
          )}
          <li
            className={`rounded-full px-2.5 py-1 ${l.matchType === "EXACT" ? "bg-match-soft text-match" : "bg-neutral-pill text-ink-3"}`}
          >
            {l.matchType === "EXACT" ? "Exact match" : "Similar"}
          </li>
          <li className="rounded-full bg-neutral-pill px-2.5 py-1 text-ink-3">
            {platform}
          </li>
          {l.limitedData && (
            <li className="rounded-full border border-border-strong px-2.5 py-1 text-ink-3">
              Limited data
            </li>
          )}
        </ul>
        <h3 id={titleId} className="mt-2 text-[17px] font-semibold break-words">
          {l.title}
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="font-display text-2xl font-bold tabular-nums">
            {formatPrice(l.price)}
          </p>
          <p className="flex items-center gap-1 text-sm text-ink-3">
            <StarIcon className="size-4 text-ink-3" />
            <span className="sr-only">Rating:</span>
            <span>{ratingText(l.rating)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatReviews(l.reviewCount)}</span>
          </p>
        </div>
        <p className="mt-1 text-sm text-muted">{`${shippingText(l.shipping)} · ${returnsText(l.returnDays)}`}</p>
        {l.limitedData && (
          <p className="mt-1 text-sm text-muted">
            A missing rating or review count scores 0 in the ranking.
          </p>
        )}
      </div>

      <div className="w-full sm:w-[260px]">
        <div className="flex items-baseline justify-between">
          <p className="font-semibold">Deal score</p>
          <p className="font-display text-[30px] font-bold text-primary tabular-nums">
            {l.dealScore}
          </p>
        </div>
        <FactorBars listing={l} />
        <a
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-control bg-ink px-4 text-[15px] font-semibold text-white hover:bg-ink-2"
        >
          {`View on ${platform}`}
          <span className="sr-only">{`: ${l.title} (opens in a new tab)`}</span>
          <ExternalIcon />
        </a>
      </div>
    </article>
  );
}

function FactorBars({ listing }: { listing: ScoredListing }) {
  return (
    <dl className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-sm text-ink-3">
      {(["price", "quality", "popularity"] as const).map((k) => {
        const pct = Math.round(listing.factors[k] * 100);
        return (
          <div key={k} className="contents">
            <dt className="capitalize">{k}</dt>
            <dd>
              <meter
                min={0}
                max={100}
                value={pct}
                aria-label={`${k} score ${pct} of 100`}
                className="block h-1.5 w-full [&::-moz-meter-bar]:rounded-full [&::-moz-meter-bar]:bg-primary [&::-webkit-meter-bar]:rounded-full [&::-webkit-meter-bar]:border-0 [&::-webkit-meter-bar]:bg-row-divider [&::-webkit-meter-optimum-value]:rounded-full [&::-webkit-meter-optimum-value]:bg-primary"
              />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function OverBudget({
  budget,
  listings,
}: {
  budget: number;
  listings: ScoredListing[];
}) {
  return (
    <section
      aria-labelledby="over-budget-heading"
      className="mt-6 rounded-card border border-dashed border-border-strong p-5"
    >
      <h3
        id="over-budget-heading"
        className="font-semibold"
      >{`Over your ${formatPrice(budget)} budget`}</h3>
      <ul className="mt-1 text-sm text-muted">
        {listings.map((l) => (
          <li key={l.id}>
            <a
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-primary-hover"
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
