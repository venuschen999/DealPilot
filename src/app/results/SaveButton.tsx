"use client";

import { HeartIcon } from "@/components/icons";

const ICON_ONLY = "size-11 justify-center";
// Compare's table (DESIGN §4.3, "Saved ♥"): a word next to the heart, since
// the column has room and nothing else on the page says it is saved.
const LABELLED = "min-h-11 gap-2 px-4 font-semibold";

// DESIGN §3: 44×44 heart, filled when saved. aria-pressed carries the state,
// so the name stays the same when it flips (CLAUDE.md: aria-pressed on toggles).
export function SaveButton({
  title,
  saved,
  failed,
  onToggle,
  labelled = false,
}: {
  title: string;
  saved: boolean;
  failed: boolean;
  onToggle: () => void;
  labelled?: boolean;
}) {
  return (
    <>
      <button
        type="button"
        aria-pressed={saved}
        aria-label={`Save ${title} to wishlist`}
        onClick={onToggle}
        className={`inline-flex items-center ${labelled ? LABELLED : ICON_ONLY} rounded-control border border-border-strong bg-surface text-heart hover:bg-deal-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`}
      >
        {labelled && (
          <span className="text-ink">{saved ? "Saved" : "Save"}</span>
        )}
        <HeartIcon className="size-5" filled={saved} />
      </button>
      {failed && (
        <p role="alert" className="w-full text-sm text-deal">
          Couldn&apos;t update your wishlist. Try again.
        </p>
      )}
    </>
  );
}
