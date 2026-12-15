// report=<listing id>: the report a guest started before signing in (#22).
import { useEffect, useState } from "react";
import { callbackWithPending, dropPending } from "./pending-action";

export function callbackWithPendingReport(
  listingId: string,
  budget: number | undefined,
): string {
  return callbackWithPending("report", listingId, budget);
}

export function dropPendingReport() {
  dropPending("report");
}

type PendingReport = {
  pendingReport: string | null;
  signedIn: boolean;
  scored: readonly { id: string }[]; // every card on screen, any budget
};

// Once the results are here, the pending report has had its one chance to
// reopen its card (which may be over budget); never reopen it on reload.
// If that card is gone, a signed-in shopper is told it wasn't reported,
// as the save path and the empty panels do (#51, #61).
export function useMissingPendingReport({
  pendingReport,
  signedIn,
  scored,
}: PendingReport) {
  // Judged once, on the results this view first renders with: re-ranking
  // and the budget only move cards between lists, never off the screen.
  const [missing, setMissing] = useState(
    () =>
      pendingReport !== null &&
      signedIn &&
      !scored.some((l) => l.id === pendingReport),
  );
  useEffect(() => {
    if (pendingReport) dropPendingReport();
  }, [pendingReport]);
  return { missing, dismiss: () => setMissing(false) };
}
