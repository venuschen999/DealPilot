import { formatUsageDate } from "@/lib/usage/days";
import { CARD, SECTION_TITLE } from "./styles";

type Day = { date: string; searches: number };

const BAR_AREA = 150; // px: the tallest bar
const count = (n: number) => n.toLocaleString("en-US");
const minWidth = (days: number) =>
  days > 14 ? "min-w-[720px]" : "min-w-[420px]";
// A month of value and date labels can't fit side by side, so a long range
// labels every fifth day, ending today; the sr-only table keeps every value.
const labelled = (i: number, total: number) =>
  total <= 14 || (total - 1 - i) % 5 === 0;

// DESIGN §4.7: one primary bar per day, value above and date below.
export function SearchesChart({ days }: { days: Day[] }) {
  return (
    <section aria-labelledby="searches-title" className={`${CARD} mt-6 p-6`}>
      <h2 id="searches-title" className={SECTION_TITLE}>
        Searches per day
      </h2>
      {/* Focusable, so keyboard users can scroll a month of bars. */}
      <div
        role="region"
        aria-label="Searches per day chart"
        tabIndex={0}
        className="relative mt-4 overflow-x-auto focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Bars days={days} />
        <DateLabels days={days} />
        <DataTable days={days} />
      </div>
    </section>
  );
}

// Heights are SVG attributes (no inline styles).
function Bars({ days }: { days: Day[] }) {
  const max = Math.max(1, ...days.map((d) => d.searches));
  return (
    <ol
      aria-hidden="true"
      className={`flex items-end gap-1 border-b border-row-divider px-5 sm:gap-2 ${minWidth(days.length)}`}
    >
      {days.map((d, i) => (
        <li key={d.date} className="flex min-w-0 flex-1 flex-col items-center">
          <span className="min-h-5 text-[12px] whitespace-nowrap text-ink-3 tabular-nums sm:text-[13px]">
            {labelled(i, days.length) ? count(d.searches) : ""}
          </span>
          <svg
            width="100%"
            height={Math.round((d.searches / max) * BAR_AREA)}
            className="mt-1 max-w-16"
          >
            <rect width="100%" height="100%" className="fill-primary" />
          </svg>
        </li>
      ))}
    </ol>
  );
}

function DateLabels({ days }: { days: Day[] }) {
  return (
    <ol
      aria-hidden="true"
      className={`mt-2 flex gap-1 px-5 sm:gap-2 ${minWidth(days.length)}`}
    >
      {days.map((d, i) => (
        <li
          key={d.date}
          className="min-w-0 flex-1 text-center text-[12px] whitespace-nowrap text-muted sm:text-[13px]"
        >
          {labelled(i, days.length) ? formatUsageDate(d.date) : ""}
        </li>
      ))}
    </ol>
  );
}

// The same numbers for screen readers.
function DataTable({ days }: { days: Day[] }) {
  return (
    <table className="sr-only">
      <caption>Searches per day</caption>
      <thead>
        <tr>
          <th scope="col">Date</th>
          <th scope="col">Searches</th>
        </tr>
      </thead>
      <tbody>
        {days.map((d) => (
          <tr key={d.date}>
            <td>{formatUsageDate(d.date)}</td>
            <td>{count(d.searches)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
