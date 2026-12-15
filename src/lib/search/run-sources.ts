import type { Listing, ProductSource } from "@/lib/sources/types";

// PRD, Data sources: each source times out at 8 s.
export const SOURCE_TIMEOUT_MS = 8_000;

export type FailedSource = { source: string; reason: "timeout" | "error" };

export type SourcesResult = {
  listings: Listing[];
  failedSources: FailedSource[];
};

type CallResult =
  | { ok: true; listings: Listing[] }
  | { ok: false; reason: FailedSource["reason"] };

// Every (source, query) call runs in parallel and settles by the deadline, so
// one failed or slow source never blocks the others (US-2 AC2).
export async function runSources(
  sources: readonly ProductSource[],
  queries: readonly string[],
  timeoutMs = SOURCE_TIMEOUT_MS,
): Promise<SourcesResult> {
  const perSource = await Promise.all(
    sources.map((source) =>
      Promise.all(queries.map((q) => callWithDeadline(source, q, timeoutMs))),
    ),
  );

  return merge(sources, perSource);
}

type Failure = Extract<CallResult, { ok: false }>;
const isFailure = (call: CallResult): call is Failure => !call.ok;

function merge(
  sources: readonly ProductSource[],
  perSource: CallResult[][],
): SourcesResult {
  const failedSources: FailedSource[] = [];
  const byId = new Map<string, Listing>();
  perSource.forEach((calls, i) => {
    // A timeout anywhere wins over an error: the admin timeout rate (#53)
    // must not miss a slow provider because another query failed first.
    const failures = calls.filter(isFailure);
    if (failures.length > 0) {
      const reason = failures.some((f) => f.reason === "timeout")
        ? "timeout"
        : "error";
      failedSources.push({ source: sources[i].id, reason });
    }
    for (const call of calls) {
      if (!call.ok) continue;
      for (const listing of call.listings) {
        if (!byId.has(listing.id)) byId.set(listing.id, listing);
      }
    }
  });
  return { listings: [...byId.values()], failedSources };
}

// Races the call against a timer instead of trusting the adapter to honour
// the abort signal: a hung adapter must still not hold up the response.
async function callWithDeadline(
  source: ProductSource,
  q: string,
  timeoutMs: number,
): Promise<CallResult> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<CallResult>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve({ ok: false, reason: "timeout" });
    }, timeoutMs);
  });
  // The async wrapper turns a synchronous throw from an adapter into a rejection.
  const call = (async () =>
    source.search({ q }, { signal: controller.signal }))().then(
    (listings): CallResult => ({ ok: true, listings }),
    (): CallResult => ({ ok: false, reason: "error" }),
  );
  try {
    return await Promise.race([call, deadline]);
  } finally {
    clearTimeout(timer);
  }
}
