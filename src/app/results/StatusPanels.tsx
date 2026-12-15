import type { ReactNode } from "react";
import Link from "next/link";
import type { SearchError } from "@/lib/search/client";
import { platformLabel } from "@/lib/format/listing-text";
import type { SelectablePlatform } from "@/lib/search/platforms";
import { type FailedSource, sourceLabel } from "@/lib/search/response";
import { SourceFailureNotice } from "./SourceFailureNotice";
import { PAGE, PANEL, PRIMARY_BUTTON } from "./styles";

export function NoQuery() {
  return (
    <main className={`${PAGE} py-10`}>
      <h1 className="font-display text-[34px] font-bold">Results</h1>
      <p className="mt-2 text-muted">
        Search for a product to see ranked deals here.
      </p>
      <Link href="/" className={`mt-6 ${PRIMARY_BUTTON}`}>
        Start a search
      </Link>
    </main>
  );
}

export function Searching({ query }: { query: string }) {
  return (
    <main className={`${PAGE} py-10`}>
      <p role="status" className="text-muted">
        {`Searching for “${query}”…`}
      </p>
    </main>
  );
}

const ERROR_COPY: Record<SearchError, { title: string; body: string }> = {
  "rate-limited": {
    title: "Too many searches",
    body: "You can run 20 searches every 10 minutes. Try again in a few minutes.",
  },
  unavailable: {
    title: "Search is unavailable right now",
    body: "We couldn't load listings. Check your connection and try again.",
  },
};

export function SearchFailed({
  error,
  onRetry,
}: {
  error: SearchError;
  onRetry: () => void;
}) {
  const copy = ERROR_COPY[error];
  return (
    <main className={`${PAGE} py-10`}>
      <div role="alert" className={`${PANEL} p-6`}>
        <h1 className="font-display text-2xl font-bold">{copy.title}</h1>
        <p className="mt-2 text-muted">{copy.body}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className={`mt-4 ${PRIMARY_BUTTON}`}
      >
        Try again
      </button>
    </main>
  );
}

// Nothing to rank: either every source failed, or the search found nothing.
export function NoListings({
  query,
  failedSources,
  notice,
}: {
  query: string;
  failedSources: FailedSource[];
  notice?: ReactNode; // #51: a pending action that can't finish
}) {
  const names = failedSources.map((f) => sourceLabel(f.source)).join(", ");
  return (
    <main className={`${PAGE} py-10`}>
      {notice}
      {failedSources.length > 0 ? (
        <div role="alert" className={`${PANEL} p-6`}>
          <h1 className="font-display text-2xl font-bold">
            No source responded
          </h1>
          <p className="mt-2 text-muted">
            {`These sources failed: ${names}. Try again in a moment.`}
          </p>
        </div>
      ) : (
        <div className={`${PANEL} p-6`}>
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

// "eBay", "eBay or Best Buy", "Amazon, eBay or Target".
function orList(names: string[]): string {
  return names.length <= 1
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
}

// #43: the search found listings, just none on the platforms chosen on Search.
export function NoListingsOnPlatforms({
  query,
  platforms,
  failedSources,
  refineHref,
  notice,
}: {
  query: string;
  platforms: readonly SelectablePlatform[];
  failedSources: FailedSource[];
  refineHref: string;
  notice?: ReactNode; // #51: a pending action that can't finish
}) {
  const names = orList(platforms.map((p) => platformLabel(p, "")));
  return (
    <main className={`${PAGE} py-10`}>
      {notice}
      <div className={`${PANEL} p-6`}>
        <h1 className="font-display text-2xl font-bold">
          {`No listings from ${names} for “${query}”`}
        </h1>
        <p className="mt-2 text-muted">
          Other platforms had results. Refine your search to include them.
        </p>
      </div>
      {/* US-2 AC2: a failed source is named even when nothing is shown. */}
      <SourceFailureNotice sources={failedSources} />
      <Link
        href={refineHref}
        className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary underline hover:text-primary-hover"
      >
        Refine search
      </Link>
    </main>
  );
}
