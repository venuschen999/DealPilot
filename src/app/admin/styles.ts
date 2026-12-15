// Class lists shared by the Admin components (DESIGN §2–§3, §4.7).
export const CARD = "rounded-card border border-border bg-surface";
export const SECTION_TITLE = "text-[19px] font-semibold text-ink";
export const SECTION_NOTE = "mt-1 text-[15px] text-muted";
// Grid rows inside an overflow-x box, so tables scroll on narrow screens.
// relative: sr-only (absolute) text inside must not escape the scroll box
export const TABLE_BOX = "relative mt-4 overflow-x-auto";
export const HEAD_ROW =
  "grid items-center gap-3 bg-bg px-4 py-3 text-[13px] sm:px-6 font-semibold tracking-wide text-muted uppercase";
export const BODY_ROW =
  "grid items-center gap-3 border-t border-row-divider px-4 py-3 sm:px-6 text-[15px]";
export const ENABLED_PILL =
  "w-fit rounded-md bg-match-soft px-2 py-1 text-[13px] font-semibold text-match";
export const DISABLED_PILL =
  "w-fit rounded-md bg-neutral-pill px-2 py-1 text-[13px] font-semibold text-ink-3";
