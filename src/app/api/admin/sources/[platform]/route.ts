import { requireAdminForApi } from "@/lib/auth/guards";
import { setSourceEnabled } from "@/lib/db/admin";
import { prisma } from "@/lib/db/prisma";
import { platformSchema, sourceUpdateSchema } from "./schema";

// PATCH /api/admin/sources/:platform (US-9 AC2): turn a platform on or off
// for every shopper's searches.
export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/admin/sources/[platform]">,
) {
  const admin = await requireAdminForApi();
  if (!admin.ok) return admin.response;

  const platform = platformSchema.safeParse((await ctx.params).platform);
  if (!platform.success) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const body = sourceUpdateSchema.safeParse(
    await request.json().catch(() => undefined),
  );
  if (!body.success) {
    return Response.json(
      { error: "Send { enabled: true | false }" },
      { status: 400 },
    );
  }
  const { enabled } = body.data;
  await setSourceEnabled(
    prisma,
    platform.data,
    enabled,
    admin.user.email ?? admin.user.id,
  );
  return Response.json({ platform: platform.data, enabled });
}
