"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FlagReason } from "@/app/api/flags/schema";
import { NOTE_MAX_LENGTH } from "@/app/api/flags/schema";
import { ModalDialog } from "@/components/ModalDialog";
import type { FlagAttributes } from "@/app/api/flags/schema";
import { reportListing, type ReportError } from "@/lib/flags/client";
import type { Listing } from "@/lib/sources/types";
import { platformLabel } from "@/lib/format/listing-text";

const REASONS: { value: FlagReason; label: string }[] = [
  { value: "DIFFERENT_PRODUCT", label: "Different product" },
  { value: "WRONG_COLOR_OR_SIZE", label: "Wrong color or size" },
  { value: "WRONG_PRICE", label: "Wrong price" },
  { value: "OTHER", label: "Other" },
];

const ERRORS: Record<Exclude<ReportError, "unauthenticated">, string> = {
  unavailable: "We couldn't send your report. Please try again.",
  // A 400/413 is a client bug the shopper cannot fix by editing.
  invalid: "We couldn't send your report. Please try again.",
};

export type ReportContext = {
  listing: Listing;
  // The shopper's own search text, shown to admins (#24).
  query: string;
  // Exactly what this page sent to POST /api/search; the search id comes from it.
  queries?: string[];
  attributes: FlagAttributes;
};

// DESIGN §4.2 "Report wrong match" (screen 02b). The parent shows the
// confirmation, and only after onReported, i.e. after a 2xx from /api/flags.
export function ReportDialog({
  report,
  onClose,
  onReported,
  onSignInNeeded,
}: {
  report: ReportContext;
  onClose: () => void;
  onReported: () => void;
  onSignInNeeded: () => void;
}) {
  const ids = { title: useId(), note: useId() };
  const [reason, setReason] = useState<FlagReason | null>(null);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { listing } = report;
  // Cancel/Escape stay usable while submitting; a late response must not
  // reopen anything the shopper dismissed.
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason || submitting) return;
    setSubmitting(true);
    setError(null);
    const result = await reportListing({ ...report, reason, note });
    if (closed.current) return;
    setSubmitting(false);
    if (result.ok) onReported();
    else if (result.error === "unauthenticated") onSignInNeeded();
    else setError(ERRORS[result.error]);
  }

  return (
    <ModalDialog
      labelledBy={ids.title}
      onClose={onClose}
      className="max-w-[480px]"
    >
      <form onSubmit={submit}>
        <h2 id={ids.title} className="font-display text-[22px] font-bold">
          Report a wrong match
        </h2>
        <p className="mt-1 text-[15px] break-words text-ink-3">
          {`${listing.title} · ${platformLabel(listing.platform, listing.storeName)}`}
        </p>
        <fieldset className="mt-5">
          <legend className="text-[15px] font-semibold">
            What&apos;s wrong with this result?
          </legend>
          <div className="mt-2 flex flex-col gap-2">
            {REASONS.map((r) => (
              <label
                key={r.value}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border px-4 py-2.5 text-[15px] has-checked:border-primary has-checked:bg-primary-tint has-focus-visible:outline-2 has-focus-visible:outline-primary"
              >
                <input
                  type="radio"
                  name="reason"
                  value={r.value}
                  checked={reason === r.value}
                  onChange={() => setReason(r.value)}
                  className="size-4 accent-primary"
                />
                {r.label}
              </label>
            ))}
          </div>
        </fieldset>
        <label htmlFor={ids.note} className="mt-5 block text-sm font-semibold">
          Details <span className="font-normal text-muted">— optional</span>
        </label>
        <textarea
          id={ids.note}
          name="note"
          rows={3}
          maxLength={NOTE_MAX_LENGTH}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. This is an on-ear model, not over-ear"
          className="mt-2 block w-full rounded-control border border-border-strong px-4 py-3 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary-soft"
        />
        <p className="mt-3 text-[13px] text-muted">
          The DealPilot team reviews every report. The listing stays in your
          results until then.
        </p>
        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-deal-soft px-4 py-3 text-sm text-deal"
          >
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center rounded-control border border-border-strong bg-surface px-5 text-[15px] font-semibold hover:bg-bg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!reason || submitting}
            className="inline-flex min-h-11 items-center rounded-control bg-primary px-5 text-[15px] font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {submitting ? "Submitting…" : "Submit report"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
