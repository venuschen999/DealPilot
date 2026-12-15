import { formatPrice } from "@/lib/format/listing-text";
import { budgetNote } from "@/lib/usage/budget";
import { sourceLabel } from "@/lib/usage/cost";
import { type UsageDay, formatUsageDate, usageTotals } from "@/lib/usage/days";
import type { RangeWindow } from "@/lib/usage/range";
import {
  type SearchStatDay,
  searchMetrics,
  searchesPerDay,
  timeoutRate,
} from "@/lib/usage/search-metrics";
import { SearchesChart } from "./SearchesChart";
import {
  BODY_ROW,
  CARD,
  HEAD_ROW,
  SECTION_NOTE,
  SECTION_TITLE,
  TABLE_BOX,
} from "./styles";

type Props = {
  usage: UsageDay[]; // provider usage inside the range
  stats: SearchStatDay[]; // searches from the previous period's start on
  window: RangeWindow;
  budget: number | null; // ADMIN_MONTHLY_BUDGET_USD
  monthCost: number; // estimated cost so far this month
};

const COLUMNS = "grid-cols-[1fr_2fr_1fr_1fr_1fr]";
const count = (n: number) => n.toLocaleString("en-US");

// "in the last 7 days" / "this month"
const during = (w: RangeWindow) =>
  w.label === "This month" ? "this month" : `in the ${w.label.toLowerCase()}`;

// DESIGN §4.7: four metric cards, searches per day, then usage per source.
export function UsageSection(props: Props) {
  return (
    <>
      <MetricCards {...props} />
      <SearchesChart days={searchesPerDay(props.stats, props.window)} />
      <section aria-labelledby="usage-title" className={`${CARD} mt-6 pt-5`}>
        <div className="px-6">
          <h2 id="usage-title" className={SECTION_TITLE}>
            Usage per day
          </h2>
          <p className={SECTION_NOTE}>
            Provider calls, estimated cost and timeout rate per source. One
            provider serves every platform, so these are per provider, not per
            platform.
          </p>
        </div>
        {props.usage.length === 0 ? (
          <p className="px-6 py-5 text-[15px] text-muted">
            {`No provider calls ${during(props.window)}.`}
          </p>
        ) : (
          <UsageTable usage={props.usage} stats={props.stats} />
        )}
      </section>
    </>
  );
}

function MetricCards({ usage, stats, window, budget, monthCost }: Props) {
  const totals = usageTotals(usage);
  const m = searchMetrics(stats, window);
  const previous = `previous ${window.days} days`;
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Metric
        label="Searches"
        value={count(m.searches)}
        note={
          m.changePct === null
            ? `No searches in the ${previous}`
            : `${m.changePct >= 0 ? "+" : ""}${m.changePct}% vs ${previous}`
        }
      />
      <Metric
        label="Provider API calls"
        value={count(totals.calls)}
        note="Across enabled sources"
      />
      <Metric
        label="Estimated cost"
        value={formatPrice(totals.estCostUsd)}
        note={budgetNote(budget, monthCost)}
      />
      <Metric
        label="Cache hit rate"
        value={m.cacheHitRate === null ? "–" : `${m.cacheHitRate}%`}
        note={
          m.cacheHitRate === null
            ? "No searches yet"
            : "Served without a provider call"
        }
        accent
      />
    </div>
  );
}

function UsageTable({
  usage,
  stats,
}: {
  usage: UsageDay[];
  stats: SearchStatDay[];
}) {
  const uncached = new Map(
    stats.map((s) => [s.date, s.searches - s.cacheHits]),
  );
  return (
    <div
      role="table"
      aria-label="Usage per day"
      className={`${TABLE_BOX} pb-1`}
    >
      <div role="row" className={`${HEAD_ROW} ${COLUMNS} min-w-[560px]`}>
        <span role="columnheader">Date</span>
        <span role="columnheader">Source</span>
        <span role="columnheader" className="text-right">
          API calls
        </span>
        <span role="columnheader" className="text-right">
          Timeouts
        </span>
        <span role="columnheader" className="text-right">
          Est. cost
        </span>
      </div>
      {usage.map((u) => {
        const rate = timeoutRate(u.timeouts, uncached.get(u.date) ?? 0);
        return (
          <div
            key={`${u.date}-${u.source}`}
            role="row"
            className={`${BODY_ROW} ${COLUMNS} min-w-[560px]`}
          >
            <span role="cell">{formatUsageDate(u.date)}</span>
            <span role="cell">{sourceLabel(u.source)}</span>
            <span role="cell" className="text-right tabular-nums">
              {count(u.calls)}
            </span>
            <span role="cell" className="text-right tabular-nums">
              {rate === null ? "–" : `${rate}%`}
            </span>
            <span role="cell" className="text-right tabular-nums">
              {formatPrice(u.estCostUsd)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

type MetricProps = {
  label: string;
  value: string;
  note: string;
  accent?: boolean;
};

function Metric({ label, value, note, accent = false }: MetricProps) {
  return (
    <div role="group" aria-label={label} className={`${CARD} p-5`}>
      <p className="text-[15px] text-ink-3">{label}</p>
      <p
        className={`mt-1 font-display text-[34px] font-bold tabular-nums ${
          accent ? "text-primary" : "text-ink"
        }`}
      >
        {value}
      </p>
      <p className="mt-1 text-[14px] text-muted">{note}</p>
    </div>
  );
}
