"use client";

import { useId, useState } from "react";
import { ExternalIcon } from "@/components/icons";
import { ListingImage } from "@/components/ListingImage";
import { formatPrice, platformLabel } from "@/lib/format/listing-text";
import { removeFromWishlist } from "@/lib/wishlist/client";
import {
  currentPrice,
  priceChange,
  savedLine,
  type WishlistRow,
} from "@/lib/wishlist/rows";
import { SECONDARY_BUTTON } from "../search-styles";
import { DARK_LINK, MATCH_PILL, PILL } from "./styles";

const CHANGE_CLASS = {
  down: "font-semibold text-deal",
  up: "font-semibold text-ink-2",
  none: "text-muted",
} as const;

// One saved listing (DESIGN §4.5). Removing tells the parent only after the
// server agreed, so a failed DELETE never hides an item that is still saved.
export function WishlistItem({
  row,
  onRemoved,
}: {
  row: WishlistRow;
  onRemoved: (id: string) => void;
}) {
  const titleId = useId();
  const [state, setState] = useState<"idle" | "removing" | "failed">("idle");
  const change = priceChange(row);
  const exact = row.matchType === "EXACT";

  const remove = async () => {
    setState("removing");
    if (await removeFromWishlist(row.id)) onRemoved(row.id);
    else setState("failed");
  };

  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-wrap items-center gap-x-5 gap-y-4 rounded-card border border-border bg-surface p-5"
    >
      <ListingImage src={row.imageUrl} alt={row.title} size={80} />
      <div className="min-w-[200px] flex-1">
        <ul className="flex flex-wrap gap-2 text-xs font-semibold">
          <li className={PILL}>{platformLabel(row.platform, row.storeName)}</li>
          <li className={exact ? MATCH_PILL : PILL}>
            {exact ? "Exact match" : "Similar"}
          </li>
        </ul>
        <h2 id={titleId} className="mt-2 text-[17px] font-semibold break-words">
          {row.title}
        </h2>
        <p className="mt-1 text-sm text-muted">{savedLine(row)}</p>
      </div>
      <div className="w-[170px] text-sm">
        <p className="font-display text-2xl font-bold text-ink tabular-nums">
          {formatPrice(currentPrice(row))}
        </p>
        <p className="text-muted">{`${formatPrice(row.priceAtSave)} when saved`}</p>
        <p className={CHANGE_CLASS[change.kind]}>{change.text}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={row.url}
          target="_blank"
          rel="noopener noreferrer"
          className={DARK_LINK}
        >
          Open listing
          <span className="sr-only">{`: ${row.title} (opens in a new tab)`}</span>
          <ExternalIcon />
        </a>
        <button
          type="button"
          onClick={remove}
          disabled={state === "removing"}
          aria-label={`Remove ${row.title}`}
          className={`${SECONDARY_BUTTON} disabled:opacity-60`}
        >
          Remove
        </button>
      </div>
      {state === "failed" && (
        <p role="alert" className="w-full text-sm font-medium text-deal">
          Couldn&apos;t remove it. Try again.
        </p>
      )}
    </article>
  );
}
