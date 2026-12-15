import { reviewComparison } from "@/lib/admin/flag-review";
import { requireAdminForApi } from "@/lib/auth/guards";
import {
  getFlagReview,
  reopenFlagGroup,
  resolveFlagGroup,
} from "@/lib/db/flag-review";
import { prisma } from "@/lib/db/prisma";
import { decisionSchema, flagIdSchema } from "./schema";

type Ctx = RouteContext<"/api/admin/flags/[id]">;

const error = (status: number, message: string) =>
  Response.json({ error: message }, { status });

// GET /api/admin/flags/:id (US-9 AC3): one flag with its group's reports and
// the search-vs-listing comparison.
export async function GET(_request: Request, ctx: Ctx) {
  const admin = await requireAdminForApi();
  if (!admin.ok) return admin.response;
  const id = flagIdSchema.safeParse((await ctx.params).id);
  const flag = id.success ? await getFlagReview(prisma, id.data) : null;
  if (!flag) return error(404, "Not found");
  return Response.json({ flag, comparison: reviewComparison(flag) });
}

// PATCH /api/admin/flags/:id (US-9 AC3): resolve the flag's group (writing a
// ListingOverride unless dismissed) or reopen it.
export async function PATCH(request: Request, ctx: Ctx) {
  const admin = await requireAdminForApi();
  if (!admin.ok) return admin.response;
  const id = flagIdSchema.safeParse((await ctx.params).id);
  if (!id.success) return error(404, "Not found");
  const body = decisionSchema.safeParse(
    await request.json().catch(() => undefined),
  );
  if (!body.success) return error(400, "Choose a decision");

  const { action, adminNote } = body.data;
  if (action === "REOPEN") {
    const result = await reopenFlagGroup(prisma, id.data);
    if (result === "not-found") return error(404, "Not found");
    if (result === "not-resolved")
      return error(409, "This flag is already open");
    return Response.json({ id: id.data, status: "OPEN", resolution: null });
  }
  const result = await resolveFlagGroup(prisma, id.data, {
    action,
    adminNote,
    admin: admin.user.email ?? admin.user.id,
  });
  if (result === "not-found") return error(404, "Not found");
  if (result === "conflict") {
    return error(
      409,
      "Another decision already applies to this listing in this search. Reopen that flag first.",
    );
  }
  if (result === "already-resolved") {
    return error(409, "This flag is already resolved; reopen it first");
  }
  return Response.json({ id: id.data, status: "RESOLVED", resolution: action });
}
