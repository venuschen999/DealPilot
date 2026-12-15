import Link from "next/link";
import type { AttributeRow, ReviewComparison } from "@/lib/admin/flag-review";
import { formatShortDate, REASON_LABELS } from "@/lib/admin/labels";
import type { FlagReview } from "@/lib/db/flag-review";
import { formatPrice, platformLabel } from "@/lib/format/listing-text";
import type { Listing } from "@/lib/sources/types";
import { OPEN_PILL, RESOLVED_PILL } from "../../FlagsSection";
import {
  BODY_ROW,
  CARD,
  HEAD_ROW,
  SECTION_TITLE,
  TABLE_BOX,
} from "../../styles";
import { DecisionPanel } from "./DecisionPanel";

type Props = { review: FlagReview; comparison: ReviewComparison };

const KICKER = "text-[13px] font-semibold tracking-wide text-muted uppercase";

export function FlagReviewView({ review, comparison }: Props) {
  return (
    <>
      <ReviewHeader review={review} />
      <Reports reports={review.reports} />
      <ComparisonSection review={review} comparison={comparison} />
      <section aria-labelledby="decision-title" className={`${CARD} mt-6 p-6`}>
        <h2 id="decision-title" className={`${SECTION_TITLE} mb-4`}>
          Decision
        </h2>
        <DecisionPanel
          id={review.id}
          status={review.status}
          resolution={review.resolution}
          adminNote={review.adminNote}
        />
      </section>
    </>
  );
}

function ReviewHeader({ review }: { review: FlagReview }) {
  const resolved = review.status === "RESOLVED";
  const first = review.reports[0]?.createdAt;
  const count = review.reports.length;
  return (
    <>
      <Link
        href="/admin"
        className="inline-flex min-h-11 items-center text-[15px] text-primary hover:underline"
      >
        ← Back to flagged matches
      </Link>
      <h1 className="flex flex-wrap items-center gap-3 font-display text-[34px] font-bold">
        Review flagged match
        <span className={resolved ? RESOLVED_PILL : OPEN_PILL}>
          {resolved ? "Resolved" : "Open"}
        </span>
      </h1>
      <p className="mt-1 text-muted">
        {`${count} ${count === 1 ? "report" : "reports"}${first ? ` · first reported ${formatShortDate(first)}` : ""}`}
      </p>
    </>
  );
}

function ComparisonSection({ review, comparison }: Props) {
  return (
    <section aria-labelledby="compare-title" className={`${CARD} mt-6 p-6`}>
      <h2 id="compare-title" className={SECTION_TITLE}>
        Search vs. returned listing
      </h2>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-control border border-border p-4">
          <p className={KICKER}>What the shopper searched</p>
          <p className="mt-2 text-[17px] font-semibold text-ink">{`“${review.query}”`}</p>
        </div>
        <ListingCard listing={review.listing} />
      </div>
      <AttributeTable rows={comparison.rows} />
      <p className="mt-4 text-[15px] text-ink-3">{comparison.summary}</p>
    </section>
  );
}

function Reports({ reports }: { reports: FlagReview["reports"] }) {
  return (
    <section aria-labelledby="reports-title" className={`${CARD} mt-6 p-6`}>
      <h2 id="reports-title" className={SECTION_TITLE}>
        Shopper reports
      </h2>
      <ul aria-label="Shopper reports" className="mt-4 flex flex-col gap-3">
        {reports.map((r) => (
          <li
            key={r.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control bg-bg px-4 py-3 text-[15px]"
          >
            <span className={OPEN_PILL}>{REASON_LABELS[r.reason]}</span>
            <span className={`flex-1 ${r.note ? "text-ink" : "text-muted"}`}>
              {r.note ? `“${r.note}”` : "No details added"}
            </span>
            <span className="text-[14px] text-muted">{`${r.email} · ${formatShortDate(r.createdAt)}`}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ListingCard({ listing }: { listing: Listing | null }) {
  if (!listing) {
    return (
      <div className="rounded-control border border-border p-4">
        <p className={KICKER}>What DealPilot returned</p>
        <p className="mt-2 text-muted">Listing details unavailable</p>
      </div>
    );
  }
  const platform = platformLabel(listing.platform, listing.storeName);
  const label = listing.matchType === "EXACT" ? "Exact match" : "Similar";
  return (
    <div className="rounded-control border border-border p-4">
      <p className={KICKER}>What DealPilot returned</p>
      <p className="mt-2 text-[17px] font-semibold text-ink">{listing.title}</p>
      <p className="mt-1 text-[14px] text-muted">{`${platform} · ${formatPrice(listing.price)} · labeled ${label}`}</p>
      <a
        href={listing.url}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-1 inline-flex min-h-11 items-center text-[15px] text-primary hover:underline"
      >
        {`Open listing on ${platform}`}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </div>
  );
}

const COLUMNS = "grid-cols-[1fr_1.5fr_1.5fr_1fr] min-w-[560px]";

function AttributeTable({ rows }: { rows: AttributeRow[] }) {
  if (rows.length === 0) return null;
  return (
    <div
      role="table"
      aria-label="Attribute comparison"
      className={`${TABLE_BOX} rounded-control border border-border`}
    >
      <div role="row" className={`${HEAD_ROW} ${COLUMNS}`}>
        <span role="columnheader">Attribute</span>
        <span role="columnheader">Extracted from search</span>
        <span role="columnheader">From listing</span>
        <span role="columnheader">Result</span>
      </div>
      {rows.map((r, i) => {
        const miss = r.result === "MISMATCH";
        return (
          <div
            key={`${r.label}-${i}`}
            role="row"
            className={`${BODY_ROW} ${COLUMNS} ${miss ? "bg-deal-soft" : ""}`}
          >
            <span role="cell" className="font-semibold text-ink">
              {r.label}
            </span>
            <span role="cell">{r.searched}</span>
            <span role="cell">{r.fromListing}</span>
            <span
              role="cell"
              className={`text-[14px] font-semibold ${miss ? "text-deal" : "text-match"}`}
            >
              {miss ? "✕ Mismatch" : "✓ Match"}
            </span>
          </div>
        );
      })}
    </div>
  );
}
