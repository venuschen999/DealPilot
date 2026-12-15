import { requireAdminForApi } from "@/lib/auth/guards";
import { listFlagGroups } from "@/lib/db/flag-review";
import { prisma } from "@/lib/db/prisma";

// GET /api/admin/flags (US-9 AC3): flagged matches, one row per listing and
// search, open first.
export async function GET() {
  const admin = await requireAdminForApi();
  if (!admin.ok) return admin.response;
  return Response.json({ flags: await listFlagGroups(prisma) });
}
