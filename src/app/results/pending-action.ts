// report=<id> / save=<id> in the Results URL: the action a guest started
// before signing in (US-8). Browser-only helpers.

export type PendingAction = "report" | "save";

// The current Results URL with the pending action and the budget on screen (a
// slider change is local state, not in the URL), so the card is in budget on
// return. /sign-in re-checks that this is a local path.
export function callbackWithPending(
  action: PendingAction,
  listingId: string,
  budget: number | undefined,
): string {
  const url = new URL(window.location.href);
  if (budget === undefined) url.searchParams.delete("budget");
  else url.searchParams.set("budget", String(budget));
  url.searchParams.set(action, listingId);
  return `${url.pathname}${url.search}`;
}

// The action runs once; a reload or shared link must not repeat it.
export function dropPending(action: PendingAction) {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(action)) return;
  url.searchParams.delete(action);
  window.history.replaceState(
    window.history.state,
    "",
    `${url.pathname}${url.search}${url.hash}`,
  );
}
