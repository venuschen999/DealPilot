"use client";

import Image from "next/image";
import { type ReactNode, useId, useState } from "react";
import { ExternalIcon, ImageIcon, StarIcon } from "@/components/icons";
import type { RankedListing, ScoredListing } from "@/lib/ranking/rank";
import {
  formatPrice,
  formatReviews,
  platformLabel,
  ratingText,
  returnsText,
  shippingText,
} from "@/lib/format/listing-text";

// Presentational only: rank, badge, score and factors come from rankListings.
// The compare toggle (#19) arrives through `actions`; wishlist (#20) joins
// that row in its own issue. `report` is the #22 wrong-match action, under the
// listing details (DESIGN §4.2). `why` is the #18 "Why this rank" sentence,
// shown above the report link.
export function ListingCard({
  listing: l,
  actions,
  report,
  why,
}: {
  listing: RankedListing;
  actions?: ReactNode;
  report?: ReactNode;
  why?: string;
}) {
  const titleId = useId();
  const platform = platformLabel(l.platform, l.storeName);
  return (
    <article
      aria-labelledby={titleId}
      className={`flex flex-wrap gap-5 rounded-card border bg-surface p-5 ${
        l.rank === 1 ? "border-primary" : "border-border"
      }`}
    >
      <div className="flex flex-col items-center gap-3">
        <p className="font-display font-bold text-ink-3">{`#${l.rank}`}</p>
        <ListingImage src={l.imageUrl} alt={l.title} />
      </div>

      <div className="min-w-[220px] flex-1">
        <Pills listing={l} platform={platform} />
        <h3 id={titleId} className="mt-2 text-[17px] font-semibold break-words">
          {l.title}
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="font-display text-2xl font-bold tabular-nums">
            {formatPrice(l.price)}
          </p>
          <p className="flex items-center gap-1 text-sm text-ink-3">
            <StarIcon className="size-4 text-ink-3" />
            <span className="sr-only">Rating:</span>
            <span>{ratingText(l.rating)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatReviews(l.reviewCount)}</span>
          </p>
        </div>
        <p className="mt-1 text-sm text-muted">{`${shippingText(l.shipping)} · ${returnsText(l.returnDays)}`}</p>
        {l.limitedData && (
          <p className="mt-1 text-sm text-muted">
            A missing rating or review count scores 0 in the ranking.
          </p>
        )}
        {why && <WhyThisRank text={why} />}
        {report}
      </div>

      <div className="w-full sm:w-[260px]">
        <div className="flex items-baseline justify-between">
          <p className="font-semibold">Deal score</p>
          <p className="font-display text-[30px] font-bold text-primary tabular-nums">
            {l.dealScore}
          </p>
        </div>
        <FactorBars listing={l} />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {actions}
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-control bg-ink px-4 text-[15px] font-semibold text-white hover:bg-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {`View on ${platform}`}
            <span className="sr-only">{`: ${l.title} (opens in a new tab)`}</span>
            <ExternalIcon />
          </a>
        </div>
      </div>
    </article>
  );
}

// No aria-live on purpose: ten cards rewording at once after the weights
// settle would flood a screen reader; the text is read with the card instead.
function WhyThisRank({ text }: { text: string }) {
  return (
    <div className="mt-3 rounded-control border border-primary-tint-border bg-primary-tint px-3 py-2.5 text-sm">
      <p className="font-semibold text-primary">Why this rank</p>
      <p className="mt-0.5 text-ink-2">{text}</p>
    </div>
  );
}

function ListingImage({ src, alt }: { src: string | null; alt: string }) {
  // Provider image hosts are arbitrary, so a broken image falls back to the
  // DESIGN §3 placeholder instead of a broken-image icon.
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex size-24 items-center justify-center overflow-hidden rounded-control bg-row-divider text-ink-3">
      {src && !failed ? (
        <Image
          src={src}
          alt={alt}
          width={96}
          height={96}
          unoptimized
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="size-24 object-contain"
        />
      ) : (
        <ImageIcon />
      )}
    </div>
  );
}

function Pills({
  listing: l,
  platform,
}: {
  listing: RankedListing;
  platform: string;
}) {
  const exact = l.matchType === "EXACT";
  return (
    <ul className="flex flex-wrap gap-2 text-xs font-semibold">
      {l.badge && (
        <li className="rounded-md bg-deal-soft px-2 py-1 font-bold text-deal">
          {l.badge}
        </li>
      )}
      <li
        className={`rounded-full px-2.5 py-1 ${
          exact ? "bg-match-soft text-match" : "bg-neutral-pill text-ink-3"
        }`}
      >
        {exact ? "Exact match" : "Similar"}
      </li>
      <li className="rounded-full bg-neutral-pill px-2.5 py-1 text-ink-3">
        {platform}
      </li>
      {l.limitedData && (
        <li className="rounded-full border border-border-strong px-2.5 py-1 text-ink-3">
          Limited data
        </li>
      )}
    </ul>
  );
}

const FACTORS = ["price", "quality", "popularity"] as const;

function FactorBars({ listing }: { listing: ScoredListing }) {
  return (
    <dl className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-sm text-ink-3">
      {FACTORS.map((k) => {
        const pct = Math.round(listing.factors[k] * 100);
        return (
          <div key={k} className="contents">
            <dt className="capitalize">{k}</dt>
            <dd>
              <meter
                min={0}
                max={100}
                value={pct}
                aria-label={`${k} score ${pct} of 100`}
                className="block h-1.5 w-full [&::-moz-meter-bar]:rounded-full [&::-moz-meter-bar]:bg-primary [&::-webkit-meter-bar]:rounded-full [&::-webkit-meter-bar]:border-0 [&::-webkit-meter-bar]:bg-row-divider [&::-webkit-meter-bar]:bg-none [&::-webkit-meter-optimum-value]:rounded-full [&::-webkit-meter-optimum-value]:bg-primary [&::-webkit-meter-optimum-value]:bg-none"
              />
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
