import { afterEach, describe, expect, it, vi } from "vitest";
import { SourceResponseError } from "@/lib/sources/errors";
import type { Listing, ProductSource } from "@/lib/sources/types";
import { makeListing } from "./listing-fixture";
import { SOURCE_TIMEOUT_MS, runSources } from "./run-sources";

function source(
  id: string,
  search: ProductSource["search"] = async () => [],
): ProductSource {
  return { id, search: vi.fn(search) };
}

const returning = (listings: Listing[]) => source("ok", async () => listings);

afterEach(() => {
  vi.useRealTimers();
});

describe("runSources", () => {
  it("US-2 AC2: times each source out after 8 s", () => {
    expect(SOURCE_TIMEOUT_MS).toBe(8_000);
  });

  it("US-2 AC2: runs every query against every source", async () => {
    const a = source("a");
    const b = source("b");
    await runSources([a, b], ["q1", "q2"]);
    for (const s of [a, b]) {
      expect(s.search).toHaveBeenCalledTimes(2);
      expect(s.search).toHaveBeenCalledWith({ q: "q1" }, expect.anything());
      expect(s.search).toHaveBeenCalledWith({ q: "q2" }, expect.anything());
    }
  });

  it("US-2 AC2: a failing source is named and does not block the others", async () => {
    const good = returning([makeListing({ id: "x" })]);
    const bad = source("bad", async () => {
      throw new SourceResponseError("bad", "HTTP 500", 500);
    });
    const result = await runSources([bad, good], ["q"]);
    expect(result.listings.map((l) => l.id)).toEqual(["x"]);
    expect(result.failedSources).toEqual([{ source: "bad", reason: "error" }]);
  });

  it("US-2 AC2: a source that throws synchronously is named and does not block the others", async () => {
    const good = returning([makeListing({ id: "x" })]);
    const broken: ProductSource = {
      id: "broken",
      search: () => {
        throw new Error("thrown before any promise exists");
      },
    };
    const result = await runSources([broken, good], ["q"]);
    expect(result.listings.map((l) => l.id)).toEqual(["x"]);
    expect(result.failedSources).toEqual([
      { source: "broken", reason: "error" },
    ]);
  });

  it("US-2 AC2: a source slower than 8 s is named as timed out and does not block the others", async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const hanging = source("slow", (_q, opts) => {
      signal = opts?.signal;
      return new Promise<Listing[]>(() => {}); // ignores the signal on purpose
    });
    const good = returning([makeListing({ id: "x" })]);

    const pending = runSources([hanging, good], ["q"]);
    await vi.advanceTimersByTimeAsync(SOURCE_TIMEOUT_MS);
    const result = await pending;

    expect(result.listings.map((l) => l.id)).toEqual(["x"]);
    expect(result.failedSources).toEqual([
      { source: "slow", reason: "timeout" },
    ]);
    expect(signal?.aborted).toBe(true);
  });

  it("US-2 AC2: a source that answers just inside 8 s is not a failure", async () => {
    vi.useFakeTimers();
    const late = source(
      "late",
      () =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve([makeListing({ id: "late" })]),
            SOURCE_TIMEOUT_MS - 1,
          ),
        ),
    );
    const pending = runSources([late], ["q"]);
    await vi.advanceTimersByTimeAsync(SOURCE_TIMEOUT_MS);
    const result = await pending;
    expect(result.failedSources).toEqual([]);
    expect(result.listings.map((l) => l.id)).toEqual(["late"]);
  });

  it("#53 review: a timeout on any query names the source as timed out, even after an error", async () => {
    vi.useFakeTimers();
    const mixed = source("mixed", ({ q }) =>
      q === "fails"
        ? Promise.reject(new Error("boom"))
        : new Promise<Listing[]>(() => {}),
    );
    const pending = runSources([mixed], ["fails", "hangs"]);
    await vi.advanceTimersByTimeAsync(SOURCE_TIMEOUT_MS);
    expect((await pending).failedSources).toEqual([
      { source: "mixed", reason: "timeout" },
    ]);
  });

  it("US-2 AC2: names a source once even when several of its queries fail, and keeps its successful queries", async () => {
    const flaky = source("flaky", async ({ q }) => {
      if (q === "ok") return [makeListing({ id: "from-ok" })];
      throw new Error("boom");
    });
    const result = await runSources([flaky], ["bad1", "ok", "bad2"]);
    expect(result.failedSources).toEqual([
      { source: "flaky", reason: "error" },
    ]);
    expect(result.listings.map((l) => l.id)).toEqual(["from-ok"]);
  });

  it("US-2: keeps each listing once when several queries return it, in source then query order", async () => {
    const a = source("a", async ({ q }) =>
      q === "q1"
        ? [makeListing({ id: "1" }), makeListing({ id: "2" })]
        : [makeListing({ id: "2" }), makeListing({ id: "3" })],
    );
    const b = source("b", async () => [makeListing({ id: "4" })]);
    const result = await runSources([a, b], ["q1", "q2"]);
    expect(result.listings.map((l) => l.id)).toEqual(["1", "2", "3", "4"]);
  });
});
