"use client";

import { useEffect, useRef } from "react";

export const SESSION_POLL_MS = 3000;
// A magic link expires after 24 hours; nothing can sign this tab in later.
export const POLL_LIMIT_MS = 24 * 60 * 60 * 1000;

function emailOf(body: unknown): string | null {
  if (typeof body !== "object" || body === null || !("user" in body))
    return null;
  const { user } = body;
  if (typeof user !== "object" || user === null || !("email" in user))
    return null;
  return typeof user.email === "string" && user.email !== ""
    ? user.email
    : null;
}

async function sessionEmail(signal: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch("/api/auth/session", { cache: "no-store", signal });
    return emailOf(await res.json());
  } catch {
    return null; // offline, aborted or not JSON: try again next time
  }
}

// One check at a time (a setTimeout chain, so slow answers never overlap),
// plus an immediate check when the tab regains focus or becomes visible:
// browsers throttle timers in hidden tabs (#57).
function startPoll(onSignedIn: (email: string) => void): () => void {
  const controller = new AbortController();
  const deadline = Date.now() + POLL_LIMIT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight = false;

  const check = async () => {
    clearTimeout(timer);
    if (inFlight || controller.signal.aborted) return;
    if (Date.now() >= deadline) return stop();
    inFlight = true;
    const email = await sessionEmail(controller.signal);
    inFlight = false;
    if (controller.signal.aborted) return; // unmounted mid-fetch
    if (email) {
      stop();
      return onSignedIn(email);
    }
    timer = setTimeout(check, SESSION_POLL_MS);
  };
  const onFocus = () => void check();
  const onVisible = () => {
    if (document.visibilityState === "visible") void check();
  };
  function stop() {
    controller.abort();
    clearTimeout(timer);
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onVisible);
  }

  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onVisible);
  void check();
  return stop;
}

// While `active`, asks Auth.js for the session until this browser is signed
// in, e.g. by a magic link opened in another tab (#46, US-8 AC4), and reports
// the signed-in email once.
export function useSignedInPoll(
  active: boolean,
  onSignedIn: (email: string) => void,
) {
  const callback = useRef(onSignedIn);
  useEffect(() => {
    callback.current = onSignedIn;
  });

  useEffect(() => {
    if (!active) return;
    return startPoll((email) => callback.current(email));
  }, [active]);
}
