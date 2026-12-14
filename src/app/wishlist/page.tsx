import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { listRecentSearches } from "@/lib/db/search-history";
import { loadDefaultWeights } from "@/lib/db/user-weights";
import { listItems } from "@/lib/db/wishlist";
import { DEFAULT_WEIGHTS } from "@/lib/ranking/score";
import { parseSort } from "@/lib/wishlist/rows";
import { WishlistView } from "./WishlistView";

export const metadata: Metadata = { title: "Wishlist · DealPilot" };

// The session and searchParams are request-time data, so they are read inside
// Suspense and the shell still prerenders (cacheComponents).
export default function WishlistPage({ searchParams }: PageProps<"/wishlist">) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-[1240px] px-6 py-10">
          <h1 className="font-display text-4xl font-bold">Wishlist</h1>
          <p role="status" className="mt-1 text-muted">
            Loading…
          </p>
        </main>
      }
    >
      <WishlistContent searchParams={searchParams} />
    </Suspense>
  );
}

// US-7 AC3: the user id comes only from the session, and every query below
// is scoped to it.
async function WishlistContent({
  searchParams,
}: Pick<PageProps<"/wishlist">, "searchParams">) {
  const user = await requireUser("/wishlist");
  const [params, items, lastQuery, weights] = await Promise.all([
    searchParams,
    listItems(prisma, user.id),
    softly("last search", async () => {
      const [last] = await listRecentSearches(prisma, user.id);
      return last?.query ?? null;
    }),
    softly("default weights", () => loadDefaultWeights(prisma, user.id)),
  ]);
  return (
    <WishlistView
      items={items}
      initialSort={parseSort(params.sort)}
      lastQuery={lastQuery}
      weights={weights ?? DEFAULT_WEIGHTS}
    />
  );
}

// The top picks and their weights are extras: if either lookup fails, the
// saved list still renders (the picks are left out or use 30/45/25).
async function softly<T>(
  what: string,
  load: () => Promise<T | null>,
): Promise<T | null> {
  try {
    return await load();
  } catch (err) {
    console.warn(
      `wishlist ${what} lookup failed`,
      err instanceof Error ? err.message : err,
    );
    return null;
  }
}
