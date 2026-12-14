import { requireUserForApi } from "@/lib/auth/guards";
import { createMatchFlag } from "@/lib/db/match-flags";
import { searchHash } from "@/lib/search/query-hash";
import { flagRequestSchema } from "./schema";

// A listing snapshot plus a note is a few KB; anything far larger is not a
// report and is refused before JSON parsing.
const MAX_BODY_BYTES = 16 * 1024;

const error = (message: string, status: number) =>
  Response.json({ error: message }, { status });

// POST /api/flags (US-2 AC4): a signed-in shopper reports a wrong match.
export async function POST(request: Request) {
  const user = await requireUserForApi();
  if (!user) return error("Sign in to report a listing", 401);

  // Content-Length first so an oversized body is never read into memory; the
  // byte count below is the backstop for a missing or wrong header.
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) {
    return error("Report is too large", 413);
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return error("Report is too large", 413);
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return error("Invalid JSON body", 400);
  }

  const parsed = flagRequestSchema.safeParse(json);
  if (!parsed.success) return error("Invalid report", 400);

  const { listing, query, queries, attributes, reason, note } = parsed.data;
  const flag = await createMatchFlag({
    userId: user.id,
    listing,
    query,
    // The search's own queries when sent (#16); else the single-query flow,
    // where Results searched for exactly [query]. Keeps existing ids stable.
    queryHash: searchHash(queries ?? [query]),
    attributes,
    reason,
    note,
  });
  return Response.json(
    { id: flag.id, status: flag.status },
    { status: flag.created ? 201 : 200 },
  );
}
