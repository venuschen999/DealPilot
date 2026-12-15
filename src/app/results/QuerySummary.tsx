import Link from "next/link";
import { ImageIcon } from "@/components/icons";
import type { Listing } from "@/lib/sources/types";

const plural = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

export function QuerySummary({
  query,
  listings,
  refineHref,
}: {
  query: string;
  listings: readonly Listing[];
  refineHref: string; // #50: the Search page with this search filled in
}) {
  const platforms = new Set(listings.map((l) => l.platform)).size;
  const exact = listings.filter((l) => l.matchType === "EXACT").length;
  return (
    <div className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex size-13 shrink-0 items-center justify-center rounded-control bg-row-divider text-ink-3">
            <ImageIcon className="size-6" />
          </span>
          <div className="min-w-0">
            <h1 className="font-semibold break-words">{query}</h1>
            <p className="text-sm text-muted">
              {`${plural(platforms, "platform", "platforms")} · ${plural(listings.length, "listing", "listings")} found · ${plural(exact, "exact match", "exact matches")}`}
            </p>
          </div>
        </div>
        <Link
          href={refineHref}
          className="inline-flex min-h-11 items-center rounded-control border border-border-strong bg-surface px-4 text-[15px] font-medium hover:border-ink-3"
        >
          Refine search
        </Link>
      </div>
    </div>
  );
}
