"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon } from "@/components/icons";
import { SignInDialog } from "@/components/SignInDialog";
import { ReportDialog, type ReportContext } from "./ReportDialog";

type Mode = "idle" | "report" | "sign-in" | "done";

type Props = ReportContext & {
  signedIn: boolean;
  googleEnabled: boolean;
  // This card's report was pending when the shopper left to sign in.
  autoOpen?: boolean;
};

// "Not what you searched for?" on a Results card (US-2 AC4, DESIGN §4.2).
export function ReportMatch({
  signedIn,
  googleEnabled,
  autoOpen = false,
  ...report
}: Props) {
  const [mode, setMode] = useState<Mode>(
    autoOpen && signedIn ? "report" : "idle",
  );
  const triggerRef = useRef<HTMLButtonElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const opened = useRef(false);

  useEffect(() => {
    if (autoOpen) dropPendingReport();
  }, [autoOpen]);

  // Focus follows the outcome: back to the trigger after a dialog closes, or
  // to the confirmation that replaces it.
  useEffect(() => {
    if (mode === "report" || mode === "sign-in") opened.current = true;
    else if (mode === "done") statusRef.current?.focus();
    else if (opened.current) triggerRef.current?.focus();
  }, [mode]);

  if (mode === "done") {
    return (
      <p
        ref={statusRef}
        role="status"
        tabIndex={-1}
        className="mt-3 flex min-h-11 items-center gap-1.5 text-sm font-medium text-match outline-none"
      >
        <CheckIcon className="size-4" />
        Thanks, we&apos;ll review this listing
      </p>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setMode(signedIn ? "report" : "sign-in")}
        className="mt-3 inline-flex min-h-11 items-center text-sm text-muted underline underline-offset-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Not what you searched for?
      </button>
      {mode === "report" && (
        <ReportDialog
          report={report}
          onClose={() => setMode("idle")}
          onReported={() => setMode("done")}
          onSignInNeeded={() => setMode("sign-in")}
        />
      )}
      {mode === "sign-in" && (
        <SignInDialog
          title="Sign in to report this listing"
          reason="Reports help us fix wrong matches for everyone."
          callbackUrl={callbackWithPendingReport(report.listing.id)}
          googleEnabled={googleEnabled}
          onClose={() => setMode("idle")}
        />
      )}
    </>
  );
}

// Same Results URL plus report=<id>; /sign-in re-checks it is a local path.
function callbackWithPendingReport(listingId: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set("report", listingId);
  return `${url.pathname}${url.search}`;
}

// The report reopens once; a reload or shared link must not reopen it.
function dropPendingReport() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("report")) return;
  url.searchParams.delete("report");
  window.history.replaceState(
    window.history.state,
    "",
    `${url.pathname}${url.search}${url.hash}`,
  );
}
