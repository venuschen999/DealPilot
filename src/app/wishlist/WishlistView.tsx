"use client";

import { useId, useState } from "react";
import type { Weights } from "@/lib/ranking/score";
import {
  SORTS,
  type Sort,
  sortItems,
  type WishlistRow,
} from "@/lib/wishlist/rows";
import { announceWishlistChange } from "@/lib/wishlist/count-events";
import { INPUT } from "../search-styles";
import { EmptyWishlist } from "./EmptyWishlist";
import { WishlistItem } from "./WishlistItem";

const SORT_LABELS: Record<Sort, string> = {
  recent: "Recently saved",
  price: "Price: low to high",
  score: "Deal score",
};

const countText = (n: number) =>
  `${n} saved ${n === 1 ? "product" : "products"}`;

// /wishlist (US-7, DESIGN §4.5–§4.6). Removed ids are kept apart from the
// server's items, so the router.refresh() after a top-pick save (TopPicks)
// brings new rows in without undoing a removal.
export function WishlistView({
  items,
  initialSort,
  lastQuery,
  weights,
}: {
  items: readonly WishlistRow[];
  initialSort: Sort;
  lastQuery: string | null;
  weights: Weights;
}) {
  const [sort, setSort] = useState(initialSort);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const visible = sortItems(
    items.filter((i) => !removed.has(i.id)),
    sort,
  );

  const changeSort = (next: Sort) => {
    setSort(next);
    // Native history keeps the sort shareable without a server round trip.
    const search = next === "recent" ? "" : `?sort=${next}`;
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${search}`,
    );
  };
  const onRemoved = (id: string) => {
    setRemoved((prev) => new Set(prev).add(id));
    announceWishlistChange(-1);
  };

  return (
    <main className="mx-auto w-full max-w-[1240px] px-6 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold">Wishlist</h1>
          <p className="mt-1 text-muted">
            {visible.length === 0
              ? countText(0)
              : `${countText(visible.length)} · prices update when you search`}
          </p>
        </div>
        {visible.length > 0 && (
          <SortSelect value={sort} onChange={changeSort} />
        )}
      </div>
      {visible.length === 0 ? (
        <EmptyWishlist lastQuery={lastQuery} weights={weights} />
      ) : (
        <ul aria-label="Saved products" className="mt-6 flex flex-col gap-3">
          {visible.map((row) => (
            <li key={row.id}>
              <WishlistItem row={row} onRemoved={onRemoved} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function SortSelect({
  value,
  onChange,
}: {
  value: Sort;
  onChange: (sort: Sort) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm font-semibold text-ink-3">
        Sort by
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => {
          const next = SORTS.find((s) => s === e.target.value);
          if (next) onChange(next);
        }}
        className={`${INPUT} mt-0 w-auto`}
      >
        {SORTS.map((s) => (
          <option key={s} value={s}>
            {SORT_LABELS[s]}
          </option>
        ))}
      </select>
    </div>
  );
}
