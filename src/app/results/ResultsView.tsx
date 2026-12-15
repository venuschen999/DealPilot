"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { compareHref } from "@/lib/compare/compare-params";
import { cardFacts } from "@/lib/explain/facts";
import { cardTemplate } from "@/lib/explain/templates";
import { clampWeight } from "@/lib/ranking/presets";
import { rankListings, type RankedListing } from "@/lib/ranking/rank";
import { DEFAULT_WEIGHTS, type Weights } from "@/lib/ranking/score";
import { searchQueriesFor } from "@/lib/search/client";
import type { SearchResponse } from "@/lib/search/response";
import {
  EMPTY_CONTEXT,
  refineSearchHref,
  type SearchContext,
} from "@/lib/search/search-context";
import type { Listing } from "@/lib/sources/types";
import { CompareButton, CompareToggle, CompareTray } from "./CompareControls";
import { ListingCard } from "./ListingCard";
import { OverBudgetList } from "./OverBudgetList";
import { PrioritiesPanel } from "./PrioritiesPanel";
import { QuerySummary } from "./QuerySummary";
import { ReportMatch } from "./ReportMatch";
import { useMissingPendingReport } from "./pending-report";
import { PendingNotFound } from "./PendingNotFound";
import { parseBudget } from "./results-params";
import { SourceFailureNotice } from "./SourceFailureNotice";
import {
  NoListings,
  NoListingsOnPlatforms,
  NoQuery,
  SearchFailed,
  Searching,
} from "./StatusPanels";
import { PAGE } from "./styles";
import { useSaveWeights } from "./save-weights";
import { useCompareSelection } from "./use-compare-selection";
import { useExplanations } from "./use-explanations";
import { type SaveBanner, useWishlist } from "./use-wishlist";
import { SaveButton } from "./SaveButton";
import { SavedBanner } from "./SavedBanner";
import { callbackWithPending } from "./pending-action";
import { SignInDialog } from "@/components/SignInDialog";
import { usePlatformFilter } from "./use-platform-filter";
import { useSearch } from "./use-search";

type Props = {
  query: string | null;
  initialBudget?: number;
  // URL w=, else the shopper's saved defaults, else 30/45/25 (#21; page.tsx).
  initialWeights?: Weights;
  // Signed in: show "Save as my default" (#21).
  canSaveWeights?: boolean;
  // Who is looking, for the #22 report action. Read on the server (page.tsx);
  // /api/flags re-checks the session, so this only picks which dialog to show.
  signedIn?: boolean;
  googleEnabled?: boolean;
  // Listing id whose report was pending when the shopper left to sign in.
  pendingReport?: string | null;
  // #20: this user's saved listing URLs (url → item id), the save that was
  // pending through sign-in, and the email for the confirmation banner.
  savedItems?: Record<string, string>;
  pendingSave?: string | null;
  userEmail?: string | null;
  // #16: the Search page's other generated queries and edited attributes.
  context?: SearchContext;
};

type Start = Omit<Props, "query">;

const NO_SAVED_ITEMS: Record<string, string> = {};

export function ResultsView({ query, ...start }: Props) {
  if (!query) return <NoQuery />;
  return <SearchResults query={query} {...start} />;
}

function SearchResults({ query, ...start }: Start & { query: string }) {
  const context = start.context ?? EMPTY_CONTEXT;
  const { state, retry } = useSearch(query, {
    recordHistory: true,
    extraQueries: context.extraQueries,
  });
  const listings = usePlatformFilter(
    state.status === "ready" ? state.data.listings : null,
    context.platforms,
  );
  if (state.status === "loading") return <Searching query={query} />;
  if (state.status === "error") {
    return <SearchFailed error={state.error} onRetry={retry} />;
  }
  const notice = (
    <PendingNotFound
      pendingSave={start.pendingSave ?? null}
      pendingReport={start.pendingReport ?? null}
      signedIn={start.signedIn ?? false}
    />
  );
  if (state.data.listings.length === 0) {
    // Every source failing says nothing about the listing: keep save= and
    // report= so a reload can still finish them (#51 review).
    const outage = state.data.failedSources.length > 0;
    return (
      <NoListings
        query={query}
        failedSources={state.data.failedSources}
        notice={outage ? null : notice}
      />
    );
  }
  if (!listings?.length && context.platforms) {
    return (
      <NoListingsOnPlatforms
        query={query}
        platforms={context.platforms}
        failedSources={state.data.failedSources}
        notice={notice}
        refineHref={refineSearchHref({
          query,
          budget: start.initialBudget,
          context,
        })}
      />
    );
  }
  return (
    <RankedResults
      query={query}
      data={{ ...state.data, listings: listings ?? [] }}
      {...start}
    />
  );
}

// Weights and budget are local state; every change re-ranks in memory with the
// shared pure ranking engine (CLAUDE.md: ranking runs in the browser).
function RankedResults({
  query,
  data: { listings, failedSources },
  initialBudget,
  initialWeights = DEFAULT_WEIGHTS,
  canSaveWeights = false,
  signedIn = false,
  googleEnabled = false,
  pendingReport = null,
  context = EMPTY_CONTEXT,
  savedItems = NO_SAVED_ITEMS,
  pendingSave = null,
  userEmail = null,
}: Start & { query: string; data: SearchResponse }) {
  const [weights, setWeights] = useState<Weights>(initialWeights);
  const saveWeights = useSaveWeights(weights);
  const [budgetText, setBudgetText] = useState(
    initialBudget === undefined ? "" : String(initialBudget),
  );
  const budget = parseBudget(budgetText);
  const { ranked, overBudget } = useMemo(
    () => rankListings(listings, { weights, budget }),
    [listings, weights, budget],
  );
  const prices = listings.map((l) => l.price);
  const whyFor = useWhyThisRank(listings, ranked, weights, budget);
  const scored = useMemo(
    () => [...ranked, ...overBudget],
    [ranked, overBudget],
  );
  const wishlist = useWishlist({
    signedIn,
    initial: savedItems,
    scored,
    pendingSave,
  });
  const report = useMissingPendingReport({ pendingReport, signedIn, scored });
  // The save banner wins if both were pending; one sign-in carries only one.
  const banner: SaveBanner =
    wishlist.banner ??
    (report.missing ? { kind: "missing", action: "reported" } : null);
  const dismissBanner = wishlist.banner
    ? wishlist.dismissBanner
    : report.dismiss;
  // The search's own attributes for wrong-match reports: the Search page's
  // edited attributes (#16) plus the URL budget (the slider is a ranking
  // preference, not part of the search). The same queries useSearch sent to
  // /api/search, so the report's search id matches it (#22 contract).
  const searchQueries = useMemo(
    () => searchQueriesFor(query, context.extraQueries),
    [query, context.extraQueries],
  );
  const attributes = useMemo(
    () => ({
      ...context.attributes,
      ...(initialBudget === undefined ? {} : { budget: initialBudget }),
    }),
    [context.attributes, initialBudget],
  );
  const trayHeadingRef = useRef<HTMLHeadingElement>(null);
  const dealsHeadingRef = useRef<HTMLHeadingElement>(null);
  const compare = useCompare(
    { query, listings, weights, budget, context },
    () => (trayHeadingRef.current ?? dealsHeadingRef.current)?.focus(),
  );

  return (
    <main className="flex-1">
      <QuerySummary
        query={query}
        listings={listings}
        refineHref={refineSearchHref({ query, budget: initialBudget, context })}
      />
      <div className={`${PAGE} flex flex-wrap items-start gap-6 py-8`}>
        <PrioritiesPanel
          weights={weights}
          onPreset={setWeights}
          onWeight={(key, value) =>
            setWeights((w) => ({ ...w, [key]: clampWeight(value) }))
          }
          save={canSaveWeights ? saveWeights : undefined}
          budget={{
            text: budgetText,
            value: budget,
            invalid: budgetText.trim() !== "" && budget === undefined,
            min: Math.floor(Math.min(...prices) / 10) * 10,
            max: Math.ceil(Math.max(...prices) / 10) * 10,
            onChange: setBudgetText,
          }}
        />
        <section aria-labelledby="deals-heading" className="min-w-0 flex-1">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="deals-heading"
                ref={dealsHeadingRef}
                tabIndex={-1}
                className="font-display text-[28px] font-bold"
              >
                Best deals for you
              </h2>
              <p aria-live="polite" className="text-sm text-muted">
                {budget === undefined
                  ? `${ranked.length} listings · no budget set`
                  : `${ranked.length} within budget · ${overBudget.length} over budget`}
              </p>
            </div>
            <CompareButton
              count={compare.items.length}
              href={compare.href}
              label={`Compare selected (${compare.items.length})`}
              disabledLabel="Select at least 2"
              tone="light"
            />
          </div>
          <SourceFailureNotice sources={failedSources} />
          {banner && (
            <SavedBanner
              banner={banner}
              email={userEmail}
              onDismiss={dismissBanner}
            />
          )}
          <ol aria-label="Ranked listings" className="mt-4 flex flex-col gap-4">
            {/* Off-screen cards skip layout and paint on each re-rank (PRD: ≤ 100 ms
                after a slider change); "auto" remembers each card's real height. */}
            {ranked.map((l) => (
              <li
                key={l.id}
                className="[contain-intrinsic-size:auto_220px] [content-visibility:auto] max-sm:[contain-intrinsic-size:auto_460px] print:[content-visibility:visible]"
              >
                <ListingCard
                  listing={l}
                  why={whyFor(l)}
                  actions={
                    <>
                      <CompareToggle
                        title={l.title}
                        selected={compare.isSelected(l.id)}
                        disabled={compare.full && !compare.isSelected(l.id)}
                        hintId={compare.hintId}
                        onToggle={() => compare.toggle(l.id)}
                      />
                      <SaveButton
                        title={l.title}
                        saved={wishlist.isSaved(l)}
                        failed={wishlist.failedId === l.id}
                        onToggle={() => wishlist.toggle(l)}
                      />
                    </>
                  }
                  report={
                    <ReportMatch
                      listing={l}
                      query={context.typedText ?? query}
                      queries={searchQueries}
                      attributes={attributes}
                      signedIn={signedIn}
                      googleEnabled={googleEnabled}
                      autoOpen={pendingReport === l.id}
                      budget={budget}
                    />
                  }
                />
              </li>
            ))}
          </ol>
          {budget !== undefined && (
            <OverBudgetList budget={budget} listings={overBudget} />
          )}
          <p id={compare.hintId} hidden={!compare.full} className="sr-only">
            You can compare up to 4 products.
          </p>
        </section>
      </div>
      {wishlist.signInFor && (
        <SignInDialog
          title={`Sign in to save ${wishlist.signInFor.title} to your wishlist`}
          reason="Your wishlist keeps products and their store links in one place."
          callbackUrl={callbackWithPending(
            "save",
            wishlist.signInFor.id,
            budget,
          )}
          googleEnabled={googleEnabled}
          onClose={wishlist.closeSignIn}
        />
      )}
      {compare.items.length > 0 && (
        <CompareTray
          items={compare.items}
          href={compare.href}
          headingRef={trayHeadingRef}
          onRemove={compare.remove}
          onClear={compare.clear}
        />
      )}
    </main>
  );
}

// Cards explaining at once from templates (DESIGN §6), then in the model's
// words for the top 10 once the weights settle (#18). The template is rebuilt
// on every re-rank, so a slider move never shows text for old weights.
const EXPLAINED_CARDS = 10;

function useWhyThisRank(
  listings: readonly Listing[],
  ranked: readonly RankedListing[],
  weights: Weights,
  budget: number | undefined,
): (listing: RankedListing) => string {
  const body = useMemo(
    () =>
      ranked.length === 0
        ? null
        : {
            listings,
            weights,
            budget,
            explainIds: ranked.slice(0, EXPLAINED_CARDS).map((l) => l.id),
          },
    [listings, ranked, weights, budget],
  );
  const answer = useExplanations(body);
  const modelText = useMemo(
    () => new Map(answer?.cards.map((c) => [c.id, c.text])),
    [answer],
  );
  return (l) =>
    modelText.get(l.id) ?? cardTemplate(l, cardFacts(l.factors, weights));
}

// Compare selection (#19) on top of the URL-backed hook: titles for the tray,
// the /compare link, and where focus goes after a removal.
function useCompare(
  search: {
    query: string;
    listings: readonly Listing[];
    weights: Weights;
    budget: number | undefined;
    context: SearchContext;
  },
  focusAfterRemove: () => void,
) {
  const { query, listings, weights, budget, context } = search;
  const ids = useMemo(() => listings.map((l) => l.id), [listings]);
  const selection = useCompareSelection(ids);
  const hintId = useId();
  const pendingFocus = useRef(false);
  const count = selection.selected.length;

  // The URL write re-renders asynchronously; once the removed chip is gone,
  // keep focus in the same region instead of dropping it on <body>.
  useEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    focusAfterRemove();
  }, [count, focusAfterRemove]);

  const byId = new Map(listings.map((l) => [l.id, l]));
  return {
    hintId,
    full: selection.full,
    isSelected: (id: string) => selection.selected.includes(id),
    toggle: selection.toggle,
    // Clear removes the tray (and the focused Clear button) too.
    clear: () => {
      pendingFocus.current = true;
      selection.clear();
    },
    remove: (id: string) => {
      pendingFocus.current = true;
      selection.remove(id);
    },
    items: selection.selected.flatMap((id) => {
      const l = byId.get(id);
      return l ? [{ id, title: l.title }] : [];
    }),
    href: compareHref({
      query,
      ids: selection.selected,
      budget,
      weights,
      context,
    }),
  };
}
