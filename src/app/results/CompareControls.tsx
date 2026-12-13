"use client";

import Link from "next/link";
import { type Ref } from "react";
import { CheckIcon, CloseIcon } from "@/components/icons";

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

// DESIGN §3 "Compare toggle": + Compare ↔ ✓ Comparing. The accessible name
// is the visible label plus a screen-reader-only title, so it always contains
// what sighted and voice-control users see (WCAG 2.5.3); aria-pressed
// carries the state.
export function CompareToggle(props: {
  title: string;
  selected: boolean;
  disabled: boolean;
  hintId?: string;
  onToggle: () => void;
}) {
  const { title, selected, disabled, hintId, onToggle } = props;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-describedby={disabled ? hintId : undefined}
      disabled={disabled}
      onClick={onToggle}
      className={`inline-flex min-h-11 items-center gap-1.5 rounded-control border px-4 text-[15px] font-semibold ${FOCUS} disabled:cursor-not-allowed disabled:opacity-60 ${
        selected
          ? "border-primary bg-primary-soft text-primary"
          : "border-border-strong bg-surface text-ink"
      }`}
    >
      {selected ? (
        <>
          <CheckIcon className="size-4" />
          Comparing <span className="sr-only">{title}</span>
        </>
      ) : (
        <>
          <span aria-hidden="true">+</span> Compare{" "}
          <span className="sr-only">{title}</span>
        </>
      )}
    </button>
  );
}

// DESIGN §4.2: below 2 selections both compare buttons are disabled and say
// why; a disabled control is a real <button disabled>, an enabled one a link.
export function CompareButton(props: {
  count: number;
  href: string;
  label: string;
  disabledLabel: string;
  tone: "light" | "dark";
}) {
  const { count, href, label, disabledLabel, tone } = props;
  const base = `inline-flex min-h-11 items-center rounded-control px-5 font-semibold ${FOCUS}`;
  const colors =
    tone === "dark"
      ? "bg-primary text-white hover:bg-primary-hover"
      : "border border-border-strong bg-surface text-ink hover:border-ink-3";
  if (count < 2) {
    return (
      <button
        type="button"
        disabled
        className={`${base} cursor-not-allowed border border-border-strong ${
          tone === "dark" ? "bg-ink-3 text-white" : "bg-surface text-muted"
        }`}
      >
        {disabledLabel}
      </button>
    );
  }
  return (
    <Link href={href} className={`${base} ${colors}`}>
      {label}
    </Link>
  );
}

export function CompareTray(props: {
  items: { id: string; title: string }[];
  href: string;
  headingRef: Ref<HTMLHeadingElement>;
  onRemove: (id: string) => void;
  onClear: () => void;
}) {
  const { items, href, headingRef, onRemove, onClear } = props;
  return (
    <section
      aria-label="Compare tray"
      className="sticky bottom-0 z-10 bg-tray text-white print:hidden"
    >
      <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-semibold focus-visible:outline-2 focus-visible:outline-white"
        >
          {`${items.length} selected for comparison`}
        </h2>
        {/* Own row on phones so 260 px chips never widen the page (390 px check). */}
        <ul className="flex w-full min-w-0 flex-wrap gap-2 sm:w-auto sm:flex-1">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex max-w-[260px] min-w-0 items-center gap-1 rounded-full bg-white/10 pl-3 text-sm"
            >
              <span className="truncate">{item.title}</span>
              <button
                type="button"
                aria-label={`Remove ${item.title} from comparison`}
                onClick={() => onRemove(item.id)}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
              >
                <CloseIcon />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex min-h-11 items-center rounded-control px-3 font-semibold underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-white"
        >
          Clear
        </button>
        <CompareButton
          count={items.length}
          href={href}
          label="Compare side by side"
          disabledLabel="Select at least 2 to compare"
          tone="dark"
        />
      </div>
    </section>
  );
}
