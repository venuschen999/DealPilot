import { type FailedSource, sourceLabel } from "@/lib/search/response";

// #17 AC4 / US-2 AC2: one failed source is a notice, not a failed search.
export function SourceFailureNotice({ sources }: { sources: FailedSource[] }) {
  if (sources.length === 0) return null;
  return (
    <div
      role="status"
      aria-labelledby="sources-heading"
      className="mt-4 rounded-card border border-border bg-deal-soft p-4"
    >
      <h3 id="sources-heading" className="font-semibold">
        Some sources didn&apos;t respond
      </h3>
      <ul className="mt-1 text-sm text-ink-2">
        {sources.map((f) => (
          <li key={f.source}>
            {`${sourceLabel(f.source)} ${f.reason === "timeout" ? "timed out" : "failed"}. Showing listings from the other sources.`}
          </li>
        ))}
      </ul>
    </div>
  );
}
