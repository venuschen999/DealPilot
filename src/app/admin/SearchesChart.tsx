import { formatUsageDate } from "@/lib/usage/days";
import { CARD, SECTION_TITLE } from "./styles";

type Day = { date: string; searches: number };

const BAR_AREA = 150; // px: the tallest bar
const count = (n: number) => n.toLocaleString("en-US");

// DESIGN §4.7: one primary bar per day, value above and date below. Bar
// heights are SVG attributes (no inline styles); the sr-only table carries
// the same numbers for screen readers.
export function SearchesChart({ days }: { days: Day[] }) {
  const max = Math.max(1, ...days.map((d) => d.searches));
  return (
    <section aria-labelledby="searches-title" className={`${CARD} mt-6 p-6`}>
      <h2 id="searches-title" className={SECTION_TITLE}>
        Searches per day
      </h2>
      <div className="relative mt-4 overflow-x-auto">
        <ol
          aria-hidden="true"
          className={`flex items-end gap-2 border-b border-row-divider ${
            days.length > 14 ? "min-w-[1320px]" : "min-w-[420px]"
          }`}
        >
          {days.map((d) => (
            <li key={d.date} className="flex flex-1 flex-col items-center">
              <span className="text-[13px] text-ink-3 tabular-nums">
                {count(d.searches)}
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
        <ol
          aria-hidden="true"
          className={`mt-2 flex gap-2 ${days.length > 14 ? "min-w-[1320px]" : "min-w-[420px]"}`}
        >
          {days.map((d) => (
            <li
              key={d.date}
              className="flex-1 text-center text-[13px] whitespace-nowrap text-muted"
            >
              {formatUsageDate(d.date)}
            </li>
          ))}
        </ol>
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
      </div>
    </section>
  );
}
