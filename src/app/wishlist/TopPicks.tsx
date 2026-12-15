"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { ListingImage } from "@/components/ListingImage";
import {
  formatPrice,
  platformLabel,
  ratingText,
} from "@/lib/format/listing-text";
import { type RankedListing, rankListings } from "@/lib/ranking/rank";
import type { Weights } from "@/lib/ranking/score";
import { searchListings } from "@/lib/search/client";
import { listingSchema } from "@/lib/sources/types";
import { saveToWishlist } from "@/lib/wishlist/client";
import { SaveButton } from "../results/SaveButton";

const PICKS = 3;

// DESIGN §4.6: the last search's best three by the shopper's weights. It is a
// re-run, not a new search, so it never records history; a failure just
// leaves the section without picks.
export function TopPicks({
  query,
  weights,
}: {
  query: string;
  weights: Weights;
}) {
  const headingId = useId();
  const [picks, setPicks] = useState<RankedListing[] | null>(null);

  // Keyed by the weight values: a server re-render passes an equal but new
  // object, which must not search again (#20 review).
  const { price, quality, popularity } = weights;
  useEffect(() => {
    const controller = new AbortController();
    const w = { price, quality, popularity };
    searchListings(query, { signal: controller.signal }).then(
      (result) =>
        setPicks(
          result.ok
            ? rankListings(result.data.listings, { weights: w }).ranked.slice(
                0,
                PICKS,
              )
            : [],
        ),
      () => {}, // aborted on unmount
    );
    return () => controller.abort();
  }, [query, price, quality, popularity]);

  if (picks !== null && picks.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 id={headingId} className="text-lg font-semibold">
        Top picks from your last search
      </h2>
      <p className="text-sm text-muted">{`${query} · tap the heart to save`}</p>
      {picks === null ? (
        <p role="status" className="mt-3 text-sm text-muted">
          Loading top picks…
        </p>
      ) : (
        <ul
          aria-labelledby={headingId}
          className="mt-3 grid gap-4 md:grid-cols-3"
        >
          {picks.map((l) => (
            <li key={l.id}>
              <TopPick listing={l} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TopPick({ listing: l }: { listing: RankedListing }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saved" | "failed">("idle");

  const save = async () => {
    if (state === "saved") return; // removing happens in the list above
    setState("saved");
    const result = await saveToWishlist(listingSchema.parse(l), l.dealScore);
    if (result.ok)
      router.refresh(); // the row and the header count
    else setState("failed");
  };

  return (
    <div className="flex flex-wrap items-center gap-4 rounded-card border border-border bg-surface p-4">
      <ListingImage src={l.imageUrl} alt={l.title} size={64} />
      <div className="min-w-0 flex-1">
        <h3 className="truncate font-semibold">{l.title}</h3>
        <p className="text-sm text-muted">
          {`${platformLabel(l.platform, l.storeName)} · ${formatPrice(l.price)} · ★ ${ratingText(l.rating)}`}
        </p>
      </div>
      <SaveButton
        title={l.title}
        saved={state === "saved"}
        failed={state === "failed"}
        onToggle={save}
      />
    </div>
  );
}
