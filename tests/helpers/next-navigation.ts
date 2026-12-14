// Test stand-in for next/navigation's useSearchParams. In the app, Next 16
// integrates window.history.replaceState/pushState with useSearchParams
// (node_modules/next/dist/docs/01-app/01-getting-started/04-linking-and-navigating.md,
// "Native History API"); jsdom has no App Router, so this reproduces that
// sync: history writes notify subscribers, which re-read window.location.
import { useMemo, useSyncExternalStore } from "react";
import { vi } from "vitest";

const EVENT = "test:locationchange";
let installed = false;

export function installHistorySync(): void {
  if (installed) return;
  installed = true;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method].bind(window.history);
    window.history[method] = (...args: Parameters<History["pushState"]>) => {
      original(...args);
      window.dispatchEvent(new Event(EVENT));
    };
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("popstate", onChange);
  };
}

export function useSearchParams(): URLSearchParams {
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
  return useMemo(() => new URLSearchParams(search), [search]);
}

// useRouter stand-in: tests read `routerRefresh` to see that a page asked the
// server for fresh data (e.g. the header's wishlist count, #20).
export const routerRefresh = vi.fn();
const router = { refresh: routerRefresh, push: vi.fn(), replace: vi.fn() };
export function useRouter() {
  return router;
}
