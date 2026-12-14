import { describe, expect, it, vi } from "vitest";
import { handleGetHistory, type HistoryDeps } from "./handler";

const T = new Date(Date.UTC(2026, 11, 13, 12, 0, 0));
const ROWS = [
  { id: "b", query: "usb c hub", attributes: {}, createdAt: T },
  {
    id: "a",
    query: "wireless headphones",
    attributes: {},
    createdAt: new Date(T.getTime() - 1000),
  },
];

const get = () => new Request("http://localhost/api/history");

describe("GET /api/history (#21)", () => {
  it("#21 AC3: returns 401 { error } without a session and reads nothing", async () => {
    const listSearches = vi.fn(async () => ROWS);
    const res = await handleGetHistory(get(), {
      getUserId: async () => null,
      listSearches,
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "Sign in to see your search history",
    });
    expect(listSearches).not.toHaveBeenCalled();
  });

  it("#21 AC2: returns the session user's searches newest first", async () => {
    const listSearches = vi.fn<HistoryDeps["listSearches"]>(async () => ROWS);
    const deps: HistoryDeps = { getUserId: async () => "user-1", listSearches };
    const res = await handleGetHistory(get(), deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      searches: [
        {
          id: "b",
          query: "usb c hub",
          attributes: {},
          createdAt: T.toISOString(),
        },
        {
          id: "a",
          query: "wireless headphones",
          attributes: {},
          createdAt: new Date(T.getTime() - 1000).toISOString(),
        },
      ],
    });
    expect(listSearches).toHaveBeenCalledExactlyOnceWith("user-1");
  });

  it("#21 AC3: a ?userId= in the URL is ignored; the session decides", async () => {
    const listSearches = vi.fn<HistoryDeps["listSearches"]>(async () => []);
    await handleGetHistory(
      new Request("http://localhost/api/history?userId=user-2"),
      { getUserId: async () => "user-1", listSearches },
    );
    expect(listSearches).toHaveBeenCalledExactlyOnceWith("user-1");
  });

  it("#21 AC2: returns 500 { error } when the database read fails", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleGetHistory(get(), {
      getUserId: async () => "user-1",
      listSearches: async () => {
        throw new Error("db down");
      },
    });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: "Could not load your search history",
    });
    warn.mockRestore();
  });
});
