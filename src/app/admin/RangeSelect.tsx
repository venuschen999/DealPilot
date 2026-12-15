"use client";

import { useRouter } from "next/navigation";
import { useId, useOptimistic, useTransition } from "react";
import {
  RANGE_LABELS,
  RANGES,
  type Range,
  parseRange,
} from "@/lib/usage/range";

// DESIGN §4.7: the page reads ?range= on the server, so changing it reloads
// the figures for that window. The choice shows at once (optimistic) and the
// select is marked busy until the new figures arrive.
export function RangeSelect({ value }: { value: Range }) {
  const router = useRouter();
  const id = useId();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(value);
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-[15px] font-semibold text-ink-3">
        Range
      </label>
      <select
        id={id}
        value={shown}
        aria-busy={pending}
        onChange={(e) => {
          const next = parseRange(e.target.value);
          // replace runs before the first await, so the navigation joins
          // this transition and `pending` lasts until the new figures render.
          startTransition(async () => {
            setShown(next);
            await router.replace(`/admin?range=${next}`, { scroll: false });
          });
        }}
        className="min-h-11 rounded-control border border-border-strong bg-surface px-3 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary aria-busy:opacity-70"
      >
        {RANGES.map((r) => (
          <option key={r} value={r}>
            {RANGE_LABELS[r]}
          </option>
        ))}
      </select>
    </div>
  );
}
