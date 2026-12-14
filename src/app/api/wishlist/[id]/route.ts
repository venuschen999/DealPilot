import { requireUserForApi } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { removeItem } from "@/lib/db/wishlist";

// cuid ids are 25 characters; anything much longer can't be one of ours.
const MAX_ID_LENGTH = 64;

const notFound = () => Response.json({ error: "Not found" }, { status: 404 });

// DELETE /api/wishlist/:id (US-7 AC3). Another shopper's id gets the same 404
// as a missing one, so the answer never reveals that the item exists.
export async function DELETE(
  request: Request,
  ctx: RouteContext<"/api/wishlist/[id]">,
) {
  const user = await requireUserForApi();
  if (!user) {
    return Response.json(
      { error: "Sign in to change your wishlist" },
      { status: 401 },
    );
  }
  const { id } = await ctx.params;
  if (id.length === 0 || id.length > MAX_ID_LENGTH) return notFound();
  const removed = await removeItem(prisma, user.id, id);
  return removed ? new Response(null, { status: 204 }) : notFound();
}
