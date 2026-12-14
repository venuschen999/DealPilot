import { requireUserForApi } from "@/lib/auth/guards";
import { readLimitedJson } from "@/lib/http/limited-json";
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

  const body = await readLimitedJson(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return body.reason === "too-large"
      ? error("Report is too large", 413)
      : error("Invalid JSON body", 400);
  }

  const parsed = flagRequestSchema.safeParse(body.json);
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
