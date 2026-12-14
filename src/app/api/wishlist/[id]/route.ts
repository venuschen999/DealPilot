import { requireUserForApi } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { removeItem } from "@/lib/db/wishlist";
import { itemIdSchema } from "../schema";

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
  const id = itemIdSchema.safeParse((await ctx.params).id);
  if (!id.success) return notFound();
  const removed = await removeItem(prisma, user.id, id.data);
  return removed ? new Response(null, { status: 204 }) : notFound();
}
