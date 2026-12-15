"use client";

import { useEffect, useRef } from "react";

export const SESSION_POLL_MS = 3000;

async function hasSession(): Promise<boolean> {
  try {
    const res = await fetch("/api/auth/session", { cache: "no-store" });
    const body: unknown = await res.json();
    return typeof body === "object" && body !== null && "user" in body;
  } catch {
    return false; // offline or not JSON: try again next tick
  }
}

// While `active`, asks Auth.js for the session until the magic link opened
// in another tab has signed this browser in (#46, US-8 AC4).
export function useSignedInPoll(active: boolean, onSignedIn: () => void) {
  const callback = useRef(onSignedIn);
  useEffect(() => {
    callback.current = onSignedIn;
  });

  useEffect(() => {
    if (!active) return;
    let done = false;
    const timer = setInterval(async () => {
      if (done || !(await hasSession()) || done) return;
      done = true;
      clearInterval(timer);
      callback.current();
    }, SESSION_POLL_MS);
    return () => {
      done = true;
      clearInterval(timer);
    };
  }, [active]);
}
