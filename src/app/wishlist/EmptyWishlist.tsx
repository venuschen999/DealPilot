import Link from "next/link";
import { HeartIcon } from "@/components/icons";
import type { Weights } from "@/lib/ranking/score";
import { PRIMARY_BUTTON } from "../results/styles";
import { SECONDARY_BUTTON } from "../search-styles";
import { TopPicks } from "./TopPicks";

// DESIGN §4.6. Browse results goes back to the last search when there is one.
export function EmptyWishlist({
  lastQuery,
  weights,
}: {
  lastQuery: string | null;
  weights: Weights;
}) {
  const browse = lastQuery
    ? `/results?${new URLSearchParams({ q: lastQuery })}`
    : "/results";
  return (
    <>
      <section className="mt-6 flex flex-col items-center rounded-card border border-border bg-surface px-6 py-14 text-center">
        <div className="flex size-22 items-center justify-center rounded-card bg-deal-soft text-heart">
          <HeartIcon className="size-8" />
        </div>
        <h2 className="mt-5 text-2xl font-semibold">Your wishlist is empty</h2>
        <p className="mt-3 max-w-[540px] text-muted">
          Save products while you browse to keep them in one place, with links
          back to the original store listing.
        </p>
        <p className="mt-5 inline-flex items-center gap-2.5 rounded-control bg-neutral-pill px-3.5 py-2 text-ink-2">
          <span>Tap</span>
          <span className="inline-flex size-9 items-center justify-center rounded-control border border-border-strong bg-surface text-heart">
            <HeartIcon className="size-4" />
            <span className="sr-only">♡</span>
          </span>
          <span>on any product to save it</span>
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link href={browse} className={PRIMARY_BUTTON}>
            Browse results
          </Link>
          <Link href="/" className={`${SECONDARY_BUTTON} px-5 text-base`}>
            Start a new search
          </Link>
        </div>
      </section>
      {lastQuery && <TopPicks query={lastQuery} weights={weights} />}
    </>
  );
}
