// Browser-side call to POST /api/flags (US-2 AC4). The reporter is read from
// the session cookie on the server; nothing here identifies the user.
import type { FlagRequestInput } from "@/app/api/flags/schema";

export type ReportError = "unauthenticated" | "invalid" | "unavailable";
export type ReportResult = { ok: true } | { ok: false; error: ReportError };

type Options = { fetchImpl?: typeof fetch };

export async function reportListing(
  report: FlagRequestInput,
  { fetchImpl = fetch }: Options = {},
): Promise<ReportResult> {
  try {
    const res = await fetchImpl("/api/flags", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(report),
    });
    if (res.ok) return { ok: true };
    if (res.status === 401) return { ok: false, error: "unauthenticated" };
    if (res.status === 400 || res.status === 413) {
      return { ok: false, error: "invalid" };
    }
    return { ok: false, error: "unavailable" };
  } catch {
    return { ok: false, error: "unavailable" };
  }
}
