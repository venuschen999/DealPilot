// report=<listing id> in the Results URL: the report a guest started before
// signing in (US-8). Browser-only helpers.

// The current Results URL with report=<id> and the budget on screen (a slider
// change is local state, not in the URL), so the card is in budget on return.
// /sign-in re-checks that this is a local path.
export function callbackWithPendingReport(
  listingId: string,
  budget: number | undefined,
): string {
  const url = new URL(window.location.href);
  if (budget === undefined) url.searchParams.delete("budget");
  else url.searchParams.set("budget", String(budget));
  url.searchParams.set("report", listingId);
  return `${url.pathname}${url.search}`;
}

// The report reopens once; a reload or shared link must not reopen it.
export function dropPendingReport() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("report")) return;
  url.searchParams.delete("report");
  window.history.replaceState(
    window.history.state,
    "",
    `${url.pathname}${url.search}${url.hash}`,
  );
}
