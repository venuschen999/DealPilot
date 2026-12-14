import { requireUserForApi } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { listItems, saveItem } from "@/lib/db/wishlist";
import { saveRequestSchema } from "./schema";

// A listing snapshot is a few KB; anything far larger is not a save request
// and is refused before JSON parsing (same limit as /api/flags).
const MAX_BODY_BYTES = 16 * 1024;

const error = (message: string, status: number) =>
  Response.json({ error: message }, { status });

// GET /api/wishlist (US-7 AC3): the session user's items only.
export async function GET() {
  const user = await requireUserForApi();
  if (!user) return error("Sign in to see your wishlist", 401);
  return Response.json({ items: await listItems(prisma, user.id) });
}

// POST /api/wishlist (US-7 AC1): save a listing for the session user.
export async function POST(request: Request) {
  const user = await requireUserForApi();
  if (!user) return error("Sign in to save a listing", 401);

  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) {
    return error("Request is too large", 413);
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return error("Request is too large", 413);
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return error("Invalid JSON body", 400);
  }
  const parsed = saveRequestSchema.safeParse(json);
  if (!parsed.success) return error("Invalid listing", 400);

  const { id, created } = await saveItem(prisma, user.id, {
    ...parsed.data,
    now: new Date(),
  });
  return Response.json({ id }, { status: created ? 201 : 200 });
}
