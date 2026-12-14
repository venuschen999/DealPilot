// report=<listing id>: the report a guest started before signing in (#22).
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
