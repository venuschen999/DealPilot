import type { ReactNode } from "react";
import { ExternalIcon, StarIcon } from "@/components/icons";
import { type Better, bestIndexes } from "@/lib/compare/best-values";
import type { CompareColumn } from "@/lib/compare/select";
import {
  formatPrice,
  platformLabel,
  shippingText,
} from "@/lib/format/listing-text";

type Row = {
  label: string;
  show: (c: CompareColumn) => ReactNode;
  // Rows with a numeric value and a direction get BEST tags (DESIGN §4.3).
  compare?: { value: (c: CompareColumn) => number | null; better: Better };
};

const returnsCell = (days: number | null) =>
  days === null ? "Not listed" : days === 0 ? "No returns" : `${days} days`;

// Deal score is not tagged: the mockup shows the top pick by column order
// and tint instead (screens/03-compare.png).
const ROWS: Row[] = [
  {
    label: "Deal score",
    show: ({ listing }) => (
      <span className="font-display text-[26px] font-bold text-primary tabular-nums">
        {listing.dealScore}
      </span>
    ),
  },
  {
    label: "Price",
    show: ({ listing }) => formatPrice(listing.price),
    compare: { value: ({ listing }) => listing.price, better: "lower" },
  },
  { label: "Shipping", show: ({ listing }) => shippingText(listing.shipping) },
  {
    label: "Return window",
    show: ({ listing }) => returnsCell(listing.returnDays),
    compare: { value: ({ listing }) => listing.returnDays, better: "higher" },
  },
  {
    label: "Rating",
    show: ({ listing }) =>
      listing.rating === null ? (
        "No rating"
      ) : (
        <span className="inline-flex items-center gap-1">
          <StarIcon className="size-4" />
          {listing.rating.toFixed(1)}
        </span>
      ),
    compare: { value: ({ listing }) => listing.rating, better: "higher" },
  },
  {
    label: "Reviews",
    show: ({ listing }) =>
      listing.reviewCount === null
        ? "Not listed"
        : listing.reviewCount.toLocaleString("en-US"),
    compare: { value: ({ listing }) => listing.reviewCount, better: "higher" },
  },
  {
    label: "Image match",
    show: ({ listing }) =>
      listing.matchType === "EXACT" ? (
        <span className="rounded-full bg-match-soft px-2.5 py-1 text-xs font-semibold text-match">
          Exact match
        </span>
      ) : (
        <span className="rounded-full bg-neutral-pill px-2.5 py-1 text-xs font-semibold text-ink-3">
          Similar
        </span>
      ),
  },
];

const CELL = "border-t border-row-divider px-5 py-3 align-top";
// The top pick is the first column only when it is ranked (in budget).
const tint = (columns: CompareColumn[], i: number) =>
  i === 0 && columns[0]?.rank !== null ? "bg-primary-tint" : "";

function columnTag({ rank, badge }: CompareColumn): string {
  if (rank === null) return "OVER BUDGET";
  return badge ? `${badge} · #${rank}` : `#${rank}`;
}

type TableProps = {
  columns: CompareColumn[];
  // The Saved heart (#47), passed in so the table stays presentational.
  renderSave?: (column: CompareColumn) => ReactNode;
};

// DESIGN §4.3: the last row holds View on {Platform} + Saved heart.
export function CompareTable({ columns, renderSave }: TableProps) {
  return (
    // relative: the sr-only (absolute) spans inside the table must be clipped
    // by this scroll box, or they widen the whole page at 390 px.
    <div className="relative mt-6 overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full min-w-[640px] border-collapse text-left text-[15px]">
        <caption className="sr-only">{`Side-by-side comparison of ${columns.length} products`}</caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="px-5 py-4 align-bottom text-xs font-semibold tracking-wide text-muted uppercase"
            >
              Attribute
            </th>
            {columns.map((c, i) => (
              <th
                key={c.listing.id}
                scope="col"
                className={`px-5 py-4 align-bottom font-normal ${tint(columns, i)}`}
              >
                <span
                  className={`inline-block rounded-md px-2 py-1 text-xs font-bold ${
                    c.rank === 1
                      ? "bg-deal-soft text-deal"
                      : "bg-neutral-pill text-ink-3"
                  }`}
                >
                  {columnTag(c)}
                </span>
                {/* Not a heading: th content may not contain headings. */}
                <span className="mt-2 block text-[17px] font-semibold break-words text-ink">
                  {c.listing.title}
                </span>
                <p className="text-sm text-muted">
                  {platformLabel(c.listing.platform, c.listing.storeName)}
                </p>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <CompareRow key={row.label} row={row} columns={columns} />
          ))}
          <tr>
            <th scope="row" className={CELL}>
              <span className="sr-only">Listing links and wishlist</span>
            </th>
            {columns.map((c, i) => (
              <td key={c.listing.id} className={`${CELL} ${tint(columns, i)}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <ViewListing column={c} />
                  {renderSave?.(c)}
                </div>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function CompareRow({ row, columns }: { row: Row; columns: CompareColumn[] }) {
  const best = new Set(
    row.compare
      ? bestIndexes(columns.map(row.compare.value), row.compare.better)
      : [],
  );
  return (
    <tr>
      <th scope="row" className={`${CELL} font-semibold`}>
        {row.label}
      </th>
      {columns.map((c, i) => (
        <td
          key={c.listing.id}
          className={`${CELL} tabular-nums ${tint(columns, i)} ${best.has(i) ? "font-bold" : ""}`}
        >
          {row.show(c)}
          {best.has(i) && (
            <>
              {" "}
              <span className="ml-1 text-xs font-bold text-deal">BEST</span>
            </>
          )}
        </td>
      ))}
    </tr>
  );
}

function ViewListing({ column: { listing } }: { column: CompareColumn }) {
  const platform = platformLabel(listing.platform, listing.storeName);
  return (
    <a
      href={listing.url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-2 rounded-control bg-ink px-4 font-semibold text-white hover:bg-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {`View on ${platform}`}
      <span className="sr-only">{`: ${listing.title} (opens in a new tab)`}</span>
      <ExternalIcon />
    </a>
  );
}
