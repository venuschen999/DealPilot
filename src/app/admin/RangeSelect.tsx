"use client";

import { useRouter } from "next/navigation";
import { useId } from "react";
import { RANGE_LABELS, RANGES, type Range } from "@/lib/usage/range";

// DESIGN §4.7: the page reads ?range= on the server, so changing it reloads
// the figures for that window.
export function RangeSelect({ value }: { value: Range }) {
  const router = useRouter();
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-[15px] font-semibold text-ink-3">
        Range
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) =>
          router.replace(`/admin?range=${e.target.value}`, { scroll: false })
        }
        className="min-h-11 rounded-control border border-border-strong bg-surface px-3 text-[15px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
