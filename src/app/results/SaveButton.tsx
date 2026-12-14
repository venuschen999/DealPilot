"use client";

import { HeartIcon } from "@/components/icons";

// DESIGN §3: 44×44 heart, filled when saved. aria-pressed carries the state,
// so the name stays the same when it flips (CLAUDE.md: aria-pressed on toggles).
export function SaveButton({
  title,
  saved,
  failed,
  onToggle,
}: {
  title: string;
  saved: boolean;
  failed: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <button
        type="button"
        aria-pressed={saved}
        aria-label={`Save ${title} to wishlist`}
        onClick={onToggle}
        className="inline-flex size-11 items-center justify-center rounded-control border border-border-strong bg-surface text-heart hover:bg-deal-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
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
