import { useId } from "react";
import {
  type CompareSummary as Summary,
  SUMMARY_LABELS,
  type SummaryBullet,
} from "@/lib/explain/summary";

const TOPICS = ["bestOverall", "bestPrice", "bestQuality"] as const;

// DESIGN §4.3: exactly three bullets, each led by a bold label.
export function CompareSummary({
  summary,
}: {
  summary: Record<keyof Summary, SummaryBullet>;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="mt-6 rounded-card border border-primary-tint-border bg-primary-tint p-5"
    >
      <h2 id={headingId} className="font-semibold text-primary">
        Recommendation summary
      </h2>
      <ul
        aria-labelledby={headingId}
        className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[15px] text-ink-2"
      >
        {TOPICS.map((topic) => {
          const b = summary[topic];
          const lead = b.name
            ? `${SUMMARY_LABELS[topic]}: ${b.name}.`
            : `${SUMMARY_LABELS[topic]}:`;
          return (
            <li key={topic}>
              <strong className="font-semibold text-ink">{lead}</strong>{" "}
              {b.reason}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
