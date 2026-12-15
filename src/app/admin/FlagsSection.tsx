import Link from "next/link";
import type { FlagGroup } from "@/lib/db/flag-review";
import { formatShortDate, REASON_LABELS } from "@/lib/admin/labels";
import { platformLabel } from "@/lib/format/listing-text";
import {
  BODY_ROW,
  CARD,
  HEAD_ROW,
  SECTION_NOTE,
  SECTION_TITLE,
  TABLE_BOX,
} from "./styles";

const COLUMNS = "grid-cols-[2fr_1.5fr_0.7fr_0.7fr_auto] min-w-[760px]";
const LINK_BASE =
  "inline-flex min-h-11 items-center rounded-control px-4 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const SECONDARY = `${LINK_BASE} border border-border-strong bg-surface text-ink hover:bg-bg`;
const PRIMARY = `${LINK_BASE} bg-primary text-white hover:bg-primary-hover`;
export const OPEN_PILL =
  "w-fit rounded-md bg-deal-soft px-2 py-1 text-[13px] font-semibold text-deal";
export const RESOLVED_PILL =
  "w-fit rounded-md bg-neutral-pill px-2 py-1 text-[13px] font-semibold text-ink-3";

export function FlagsSection({ groups }: { groups: FlagGroup[] }) {
  const open = groups.filter((g) => g.status === "OPEN").length;
  return (
    <section aria-labelledby="flags-title" className={`${CARD} mt-6 pt-5`}>
      <div className="flex items-end justify-between gap-4 px-6">
        <div>
          <h2 id="flags-title" className={SECTION_TITLE}>
            Flagged matches
          </h2>
          <p className={SECTION_NOTE}>
            Listings shoppers reported as the wrong product.
          </p>
        </div>
        <p className="text-[15px] font-semibold text-deal">{`${open} open`}</p>
      </div>
      {groups.length === 0 ? (
        <p className="px-6 py-5 text-[15px] text-muted">
          No flagged matches yet.
        </p>
      ) : (
        <div role="table" aria-label="Flagged matches" className={TABLE_BOX}>
          <div role="row" className={`${HEAD_ROW} ${COLUMNS}`}>
            <span role="columnheader">Listing</span>
            <span role="columnheader">Reason</span>
            <span role="columnheader">Reported</span>
            <span role="columnheader">Status</span>
            <span role="columnheader" className="text-right">
              Actions
            </span>
          </div>
          {groups.map((g) => (
            <FlagRow key={g.id} group={g} />
          ))}
        </div>
      )}
    </section>
  );
}

function FlagRow({ group: g }: { group: FlagGroup }) {
  const reports = g.reportCount > 1 ? ` · ${g.reportCount} reports` : "";
  const resolved = g.status === "RESOLVED";
  return (
    <div role="row" className={`${BODY_ROW} ${COLUMNS}`}>
      <span role="cell">
        <span className="block font-semibold text-ink">
          {g.listing?.title ?? "Listing details unavailable"}
        </span>
        <span className="block text-[14px] text-muted">
          {`${g.listing ? `${platformLabel(g.listing.platform, g.listing.storeName)} · ` : ""}searched “${g.query}”`}
        </span>
      </span>
      <span role="cell">{`${REASON_LABELS[g.reason]}${reports}`}</span>
      <span role="cell">{formatShortDate(g.reportedAt)}</span>
      <span role="cell">
        <span className={resolved ? RESOLVED_PILL : OPEN_PILL}>
          {resolved ? "Resolved" : "Open"}
        </span>
      </span>
      <span role="cell" className="flex justify-end gap-2">
        {g.listing && (
          <a
            href={g.listing.url}
            target="_blank"
            rel="noopener noreferrer"
            className={SECONDARY}
          >
            View listing<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
        <Link
          href={`/admin/flags/${g.id}`}
          className={resolved ? SECONDARY : PRIMARY}
        >
          {resolved ? "View decision" : "Review"}
        </Link>
      </span>
    </div>
  );
}
