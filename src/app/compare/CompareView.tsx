"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowLeftIcon } from "@/components/icons";
import { SignInDialog } from "@/components/SignInDialog";
import {
  MAX_COMPARE,
  type ParsedIds,
  parseCompareIds,
  resultsHref,
} from "@/lib/compare/compare-params";
import { selectForCompare } from "@/lib/compare/select";
import { compareSummary } from "@/lib/explain/summary";
import { weightShares } from "@/lib/ranking/presets";
import type { Weights } from "@/lib/ranking/score";
import type { Listing } from "@/lib/sources/types";
import { formatPrice } from "@/lib/format/listing-text";
import { callbackWithPending } from "../results/pending-action";
import { SaveButton } from "../results/SaveButton";
import { SavedBanner } from "../results/SavedBanner";
import { SearchFailed } from "../results/StatusPanels";
import { PAGE } from "../results/styles";
import { useExplanations } from "../results/use-explanations";
import { usePlatformFilter } from "../results/use-platform-filter";
import { useSearch } from "../results/use-search";
import { useWishlist } from "../results/use-wishlist";
import { EMPTY_CONTEXT, type SearchContext } from "@/lib/search/search-context";
import { CompareEmpty } from "./CompareEmpty";
import { CompareSummary } from "./CompareSummary";
import { CompareTable } from "./CompareTable";
import { Notices } from "./Notices";

type RawIds = string | string[] | undefined;
type Props = {
  query: string | null;
  rawIds: RawIds;
  budget?: number;
  weights: Weights;
  // #16: the Search page's other generated queries and edited attributes.
  context?: SearchContext;
  // #47: wishlist hearts per column, as on Results (#20).
  signedIn?: boolean;
  savedItems?: Record<string, string>; // url → wishlist item id
  pendingSave?: string | null;
  googleEnabled?: boolean;
  userEmail?: string | null;
};

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;
const wasWere = (n: number) => (n === 1 ? "was" : "were");

const NO_QUERY =
  "This compare link doesn't say which search it came from. Choose products from your results again.";

// /compare?q=…&ids=…&budget=…&w=…: the URL is the whole state. Listings are
// not stored, so the page re-runs the search (#14 serves it from its 30-minute
// cache) and ranks it with the shared engine (docs/plans/19-compare.md).
export function CompareView(props: Props) {
  const { query, rawIds, budget, context = EMPTY_CONTEXT } = props;
  // Before the search runs every id counts as known; the real check happens
  // once the listings are loaded.
  const parsed = parseCompareIds(rawIds);
  if (query === null || parsed.ids.length < 2) {
    const noQuery = query === null && parsed.ids.length >= 2;
    return (
      <CompareEmpty
        resultsHref={
          query === null
            ? "/results"
            : resultsHref({ query, budget, ids: [], context })
        }
        notes={noQuery ? [NO_QUERY] : notesFor(parsed)}
      />
    );
  }
  return <CompareSearch {...props} query={query} />;
}

function CompareSearch(props: Props & { query: string }) {
  const context = props.context ?? EMPTY_CONTEXT;
  const { state, retry } = useSearch(props.query, {
    extraQueries: context.extraQueries,
  });
  // #43: the same platforms as Results, so ids and ranks match it.
  const listings = usePlatformFilter(
    state.status === "ready" ? state.data.listings : null,
    context.platforms,
  );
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
  return <CompareResults {...props} listings={listings ?? []} />;
}

function CompareResults({
  query,
  rawIds,
  budget,
  weights,
  listings,
  context = EMPTY_CONTEXT,
  ...account
}: Props & { query: string; listings: Listing[] }) {
  const selection = useMemo(() => {
    const known = new Set(listings.map((l) => l.id));
    return parseCompareIds(rawIds, (id) => known.has(id));
  }, [listings, rawIds]);
  const columns = useMemo(
    () => selectForCompare(listings, selection.ids, { weights, budget }),
    [listings, selection.ids, weights, budget],
  );
  const summary = useSummary(listings, selection.ids, columns, weights, budget);
  const scored = useMemo(() => columns.map((c) => c.listing), [columns]);
  const wishlist = useWishlist({
    signedIn: account.signedIn ?? false,
    initial: account.savedItems ?? {},
    scored,
    pendingSave: account.pendingSave ?? null,
  });

  const banner = wishlist.banner && (
    <SavedBanner
      banner={wishlist.banner}
      email={account.userEmail ?? null}
      onDismiss={wishlist.dismissBanner}
    />
  );

  if (columns.length < 2 || !summary) {
    const [first, ...rest] = notesFor(selection);
    const again = "Search again to pick new ones.";
    return (
      <CompareEmpty
        resultsHref={resultsHref({ query, budget, ids: [], context })}
        banner={banner}
        notes={
          selection.missing > 0
            ? [`${first} ${again}`, ...rest]
            : notesFor(selection)
        }
      />
    );
  }

  return (
    <main className={`${PAGE} max-w-[1200px] py-10`}>
      <Link
        href={resultsHref({
          query,
          budget,
          ids: selection.ids,
          weights,
          context,
        })}
        className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:text-primary-hover"
      >
        <ArrowLeftIcon />
        Back to results
      </Link>
      <h1 className="font-display text-[34px] font-bold">
        {`Compare ${columns.length} products`}
      </h1>
      <p className="mt-1 text-muted">{weightsLine(weights, budget)}</p>
      {banner}
      <Notices notes={notesFor(selection)} />
      <CompareSummary summary={summary} />
      <CompareTable
        columns={columns}
        renderSave={({ listing }) => (
          <SaveButton
            title={listing.title}
            saved={wishlist.isSaved(listing)}
            failed={wishlist.failedId === listing.id}
            onToggle={() => wishlist.toggle(listing)}
            labelled
          />
        )}
      />
      <p className="mt-4 text-sm text-muted">
        Prices refresh each time results are loaded.
      </p>
      {wishlist.signInFor && (
        <SignInDialog
          title={`Sign in to save ${wishlist.signInFor.title} to your wishlist`}
          reason="Your wishlist keeps products and their store links in one place."
          callbackUrl={callbackWithPending(
            "save",
            wishlist.signInFor.id,
            budget,
          )}
          googleEnabled={account.googleEnabled ?? false}
          onClose={wishlist.closeSignIn}
        />
      )}
    </main>
  );
}

// Template bullets at once, then the model's (checked on the server) once the
// page has been still for a moment (#18). Summary only: no card sentences.
function useSummary(
  listings: Listing[],
  ids: string[],
  columns: ReturnType<typeof selectForCompare>,
  weights: Weights,
  budget: number | undefined,
) {
  const body = useMemo(
    () =>
      columns.length < 2
        ? null
        : { listings, weights, budget, explainIds: [], compareIds: ids },
    [listings, ids, columns.length, weights, budget],
  );
  const answer = useExplanations(body);
  const template = useMemo(
    () => (columns.length < 2 ? null : compareSummary(columns)),
    [columns],
  );
  return answer?.summary ?? template;
}

function weightsLine(weights: Weights, budget: number | undefined): string {
  const s = weightShares(weights);
  const line = `Scored with your weights: Price ${s.price}% · Quality ${s.quality}% · Popularity ${s.popularity}%`;
  return budget === undefined
    ? line
    : `${line} · Budget ${formatPrice(budget)}`;
}

// Stale first: it is the note the all-stale empty state extends.
function notesFor(selection: ParsedIds): string[] {
  const { missing, duplicates, invalid, overLimit } = selection;
  return [
    missing > 0 &&
      `${plural(missing, "selected listing is", "selected listings are")} no longer in these results.`,
    duplicates > 0 &&
      `${plural(duplicates, "duplicate", "duplicates")} ${wasWere(duplicates)} ignored.`,
    invalid > 0 &&
      `${plural(invalid, "invalid id", "invalid ids")} ${wasWere(invalid)} ignored.`,
    overLimit > 0 &&
      `Only ${MAX_COMPARE} products can be compared; ${overLimit} more ${wasWere(overLimit)} ignored.`,
  ].filter((n): n is string => typeof n === "string");
}
