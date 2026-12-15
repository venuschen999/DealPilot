// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSignedInPoll } from "./use-signed-in-poll";

const fetchMock = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const tick = async (ms = 3000) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe("useSignedInPoll (#46)", () => {
  it("US-8 AC4: checks the session every 3 s and reports the first signed-in answer once", async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json(null))
      .mockResolvedValueOnce(
        Response.json({ user: { email: "you@example.com" } }),
      );
    const onSignedIn = vi.fn();
    renderHook(() => useSignedInPoll(true, onSignedIn));
    await tick();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/session", {
      cache: "no-store",
    });
    expect(onSignedIn).not.toHaveBeenCalled();
    await tick();
    expect(onSignedIn).toHaveBeenCalledOnce();
    await tick(9000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("US-8 AC4: keeps polling through network errors and odd answers", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(new Response("<html>", { status: 500 }))
      .mockResolvedValueOnce(Response.json({}))
      .mockResolvedValueOnce(Response.json({ user: {} }));
    const onSignedIn = vi.fn();
    renderHook(() => useSignedInPoll(true, onSignedIn));
    await tick(9000);
    expect(onSignedIn).not.toHaveBeenCalled();
    await tick();
    expect(onSignedIn).toHaveBeenCalledOnce();
  });

  it("US-8 AC4: does nothing while inactive and stops when unmounted", async () => {
    fetchMock.mockResolvedValue(Response.json(null));
    const { rerender, unmount } = renderHook(
      ({ active }) => useSignedInPoll(active, vi.fn()),
      { initialProps: { active: false } },
    );
    await tick(9000);
    expect(fetchMock).not.toHaveBeenCalled();
    rerender({ active: true });
    await tick();
    expect(fetchMock).toHaveBeenCalledOnce();
    unmount();
    await tick(9000);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
