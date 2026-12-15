import { requireAdminForApi } from "@/lib/auth/guards";
import { readUsage } from "@/lib/db/admin";
import { prisma } from "@/lib/db/prisma";
import { usageSince, usageTotals } from "@/lib/usage/days";
import { usageQuerySchema } from "./schema";

// GET /api/admin/usage (US-9 AC2): provider calls and estimated cost per
// source per day, newest first.
export async function GET(request: Request) {
  const admin = await requireAdminForApi();
  if (!admin.ok) return admin.response;

  const params = new URL(request.url).searchParams;
  const query = usageQuerySchema.safeParse({
    days: params.get("days") ?? undefined,
  });
  if (!query.success) {
    return Response.json({ error: "days must be 7 or 30" }, { status: 400 });
  }
  const usage = await readUsage(
    prisma,
    usageSince(new Date(), query.data.days),
  );
  return Response.json({ usage, totals: usageTotals(usage) });
}
