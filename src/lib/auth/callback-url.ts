const BASE = "http://dealpilot.invalid";

// "Return to where you were" must never become an open redirect, so only
// same-site relative paths pass; anything doubtful falls back.
export function safeCallbackUrl(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;

  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  if (/^\/[/\\]/.test(value) || /^\/[/\\]/.test(decoded)) return fallback;

  const url = new URL(value, BASE);
  if (url.origin !== BASE || url.pathname.startsWith("/sign-in"))
    return fallback;
  return value;
}

// save=/report= in a callback URL is a pending guest action. Once another tab
// has run it, loading the same URL here would run it again.
export function withoutPendingAction(path: string): string {
  const url = new URL(path, BASE);
  if (!url.searchParams.has("save") && !url.searchParams.has("report"))
    return path;
  url.searchParams.delete("save");
  url.searchParams.delete("report");
  return `${url.pathname}${url.search}${url.hash}`;
}

const CONTINUE_TO: Record<string, string> = {
  "/results": "Continue to results",
  "/compare": "Continue to compare",
};

// The sign-in dialog's button names the page it returns to (#68), so it
// never promises results while going somewhere else.
export function continueLabel(callbackUrl: string): string {
  const { pathname } = new URL(safeCallbackUrl(callbackUrl, "/"), BASE);
  return CONTINUE_TO[pathname] ?? "Continue";
}
