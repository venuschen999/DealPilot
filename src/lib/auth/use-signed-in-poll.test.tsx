// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POLL_LIMIT_MS, useSignedInPoll } from "./use-signed-in-poll";

const fetchMock = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup(); // earlier hooks would still answer window events
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const tick = async (ms = 3000) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
const signedOut = () => Response.json(null);
const signedIn = () => Response.json({ user: { email: "you@example.com" } });

describe("useSignedInPoll (#46, #57)", () => {
  it("US-8 AC4: checks at once, then every 3 s, and reports the session email once", async () => {
    fetchMock
      .mockResolvedValueOnce(signedOut())
      .mockResolvedValueOnce(signedOut())
      .mockResolvedValueOnce(signedIn());
    const onSignedIn = vi.fn();
    renderHook(() => useSignedInPoll(true, onSignedIn));
    await tick(0);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/session",
      expect.objectContaining({ cache: "no-store" }),
    );
    await tick();
    expect(onSignedIn).not.toHaveBeenCalled();
    await tick();
    expect(onSignedIn).toHaveBeenCalledExactlyOnceWith("you@example.com");
    await tick(9000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("US-8 AC4: keeps polling through network errors and odd answers", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(new Response("<html>", { status: 500 }))
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ user: {} }))
      .mockResolvedValueOnce(signedIn());
    const onSignedIn = vi.fn();
    renderHook(() => useSignedInPoll(true, onSignedIn));
    await tick(9000);
    expect(onSignedIn).not.toHaveBeenCalled();
    await tick();
    expect(onSignedIn).toHaveBeenCalledWith("you@example.com");
  });

  it("#57: a slow answer is never overlapped by the next check", async () => {
    let answer: (r: Response) => void = () => {};
    fetchMock.mockImplementationOnce(
      () => new Promise<Response>((resolve) => (answer = resolve)),
    );
    fetchMock.mockResolvedValue(signedOut());
    renderHook(() => useSignedInPoll(true, vi.fn()));
    await tick(10_000);
    expect(fetchMock).toHaveBeenCalledOnce();
    await act(async () => answer(signedOut()));
    await tick();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("#57: unmounting during a fetch aborts it and never calls back", async () => {
    let answer: (r: Response) => void = () => {};
    let signal: AbortSignal | undefined;
    fetchMock.mockImplementationOnce((_url: string, init: RequestInit) => {
      signal = init.signal ?? undefined;
      return new Promise<Response>((resolve) => (answer = resolve));
    });
    const onSignedIn = vi.fn();
    const { unmount } = renderHook(() => useSignedInPoll(true, onSignedIn));
    await tick(0);
    unmount();
    expect(signal?.aborted).toBe(true);
    await act(async () => answer(signedIn()));
    await tick(9000);
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("#57: focus and a tab becoming visible check at once", async () => {
    fetchMock.mockResolvedValue(signedOut());
    renderHook(() => useSignedInPoll(true, vi.fn()));
    await tick(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => window.dispatchEvent(new Event("focus")));
    await tick(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await act(async () =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await tick(0);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("#57: stops after 24 hours, when any link has expired", async () => {
    fetchMock.mockResolvedValue(signedOut());
    renderHook(() => useSignedInPoll(true, vi.fn()));
    expect(POLL_LIMIT_MS).toBe(24 * 60 * 60 * 1000);
    await tick(POLL_LIMIT_MS);
    const calls = fetchMock.mock.calls.length;
    await tick(60_000);
    await act(async () => window.dispatchEvent(new Event("focus")));
    await tick(0);
    expect(fetchMock).toHaveBeenCalledTimes(calls);
  });

  it("US-8 AC4: does nothing while inactive and stops when unmounted", async () => {
    fetchMock.mockResolvedValue(signedOut());
    const { rerender, unmount } = renderHook(
      ({ active }) => useSignedInPoll(active, vi.fn()),
      { initialProps: { active: false } },
    );
    await tick(9000);
    expect(fetchMock).not.toHaveBeenCalled();
    rerender({ active: true });
    await tick(0);
    expect(fetchMock).toHaveBeenCalledOnce();
    unmount();
    await tick(9000);
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
