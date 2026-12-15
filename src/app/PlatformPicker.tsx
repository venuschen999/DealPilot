"use client";

import { useId } from "react";
import { platformLabel } from "@/lib/format/listing-text";
import {
  SELECTABLE_PLATFORMS,
  type SelectablePlatform,
} from "@/lib/search/platforms";
import { FIELD_ERROR, LABEL } from "./search-styles";

// DESIGN §4.1 "Platforms" checkboxes (#43). They filter which listings
// Results shows; the search itself is the same either way.
export function PlatformPicker({
  selected,
  error,
  onToggle,
}: {
  selected: readonly SelectablePlatform[];
  error: string | null;
  onToggle: (platform: SelectablePlatform) => void;
}) {
  const errorId = useId();
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className={LABEL}>Platforms</legend>
      <div className="mt-1 flex flex-wrap gap-x-5">
        {SELECTABLE_PLATFORMS.map((p) => (
          <label
            key={p}
            className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-ink"
          >
            <input
              type="checkbox"
              checked={selected.includes(p)}
              onChange={() => onToggle(p)}
              className="size-5 accent-primary"
            />
            {platformLabel(p, "")}
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} role="alert" className={FIELD_ERROR}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
