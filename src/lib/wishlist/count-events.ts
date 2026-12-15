// The header's wishlist count hears about saves and removals through a window
// event instead of router.refresh(): refreshing Results re-renders the page
// with new props, which re-ran the search (#20 review).
const EVENT = "dealpilot:wishlist-change";

export function announceWishlistChange(delta: 1 | -1): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: delta }));
}

export function onWishlistChange(listener: (delta: number) => void) {
  const handle = (e: Event) => {
    const delta = e instanceof CustomEvent ? e.detail : null;
    if (typeof delta === "number") listener(delta);
  };
  window.addEventListener(EVENT, handle);
  return () => window.removeEventListener(EVENT, handle);
}
