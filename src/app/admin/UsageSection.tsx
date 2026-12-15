import { formatPrice } from "@/lib/format/listing-text";
import { sourceLabel } from "@/lib/usage/cost";
import { type UsageDay, formatUsageDate, usageTotals } from "@/lib/usage/days";
import {
  BODY_ROW,
  CARD,
  HEAD_ROW,
  SECTION_NOTE,
  SECTION_TITLE,
  TABLE_BOX,
} from "./styles";

const COLUMNS = "grid-cols-[1fr_2fr_1fr_1fr]";
const count = (n: number) => n.toLocaleString("en-US");

export function UsageSection({ usage }: { usage: UsageDay[] }) {
  const totals = usageTotals(usage);
  return (
    <>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Metric
          label="Provider API calls"
          value={count(totals.calls)}
          note="Last 7 days, all sources"
        />
        <Metric
          label="Estimated cost"
          value={formatPrice(totals.estCostUsd)}
          note="Last 7 days, at plan rates"
        />
      </div>
      <section aria-labelledby="usage-title" className={`${CARD} mt-6 pt-5`}>
        <div className="px-6">
          <h2 id="usage-title" className={SECTION_TITLE}>
            Usage per day
          </h2>
          <p className={SECTION_NOTE}>
            Provider calls and estimated cost per source. One provider serves
            every platform, so calls are counted per provider, not per platform.
          </p>
        </div>
        {usage.length === 0 ? (
          <p className="px-6 py-5 text-[15px] text-muted">
            No provider calls in the last 7 days.
          </p>
        ) : (
          <UsageTable usage={usage} />
        )}
      </section>
    </>
  );
}

function UsageTable({ usage }: { usage: UsageDay[] }) {
  return (
    <div
      role="table"
      aria-label="Usage per day"
      className={`${TABLE_BOX} pb-1`}
    >
      <div role="row" className={`${HEAD_ROW} ${COLUMNS}`}>
        <span role="columnheader">Date</span>
        <span role="columnheader">Source</span>
        <span role="columnheader" className="text-right">
          API calls
        </span>
        <span role="columnheader" className="text-right">
          Est. cost
        </span>
      </div>
      {usage.map((u) => (
        <div
          key={`${u.date}-${u.source}`}
          role="row"
          className={`${BODY_ROW} ${COLUMNS}`}
        >
          <span role="cell">{formatUsageDate(u.date)}</span>
          <span role="cell">{sourceLabel(u.source)}</span>
          <span role="cell" className="text-right tabular-nums">
            {count(u.calls)}
          </span>
          <span role="cell" className="text-right tabular-nums">
            {formatPrice(u.estCostUsd)}
          </span>
        </div>
      ))}
    </div>
  );
}

type MetricProps = { label: string; value: string; note: string };

function Metric({ label, value, note }: MetricProps) {
  return (
    <div role="group" aria-label={label} className={`${CARD} p-5`}>
      <p className="text-[15px] text-ink-3">{label}</p>
      <p className="mt-1 font-display text-[34px] font-bold text-ink">
        {value}
      </p>
      <p className="mt-1 text-[14px] text-muted">{note}</p>
    </div>
  );
}
