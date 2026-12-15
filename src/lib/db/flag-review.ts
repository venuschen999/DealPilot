import type {
  FlagReason,
  FlagStatus,
  MatchFlag,
  Prisma,
  PrismaClient,
  Resolution,
} from "@prisma/client";
import { maskEmail } from "@/lib/admin/flag-review";
import type { Override, OverrideAction } from "@/lib/admin/overrides";
import { type Listing, listingSchema } from "@/lib/sources/types";

const MAX_LISTED_FLAGS = 500;

export type FlagGroup = {
  id: string; // newest flag in the group; the review page's id
  listingUrl: string;
  listing: Listing | null;
  query: string;
  reason: FlagReason;
  status: FlagStatus;
  reportCount: number;
  reportedAt: Date;
};

// The reports a decision covers: same listing, same search, and the same
// decision (or still open). A report after a decision opens a new group.
function groupWhere(flag: MatchFlag): Prisma.MatchFlagWhereInput {
  return {
    listingUrl: flag.listingUrl,
    queryHash: flag.queryHash,
    status: flag.status,
    resolvedAt: flag.resolvedAt,
  };
}

const groupKey = (f: MatchFlag) =>
  [f.listingUrl, f.queryHash, f.status, f.resolvedAt?.toISOString()].join("|");

// Snapshots were validated when reported; an older shape shows as missing
// rather than breaking the page.
const parseListing = (json: unknown) => {
  const parsed = listingSchema.safeParse(json);
  return parsed.success ? parsed.data : null;
};

// Open groups first, then newest report first.
export async function listFlagGroups(db: PrismaClient): Promise<FlagGroup[]> {
  const flags = await db.matchFlag.findMany({
    orderBy: { createdAt: "desc" },
    take: MAX_LISTED_FLAGS,
  });
  const groups = new Map<string, FlagGroup>();
  for (const f of flags) {
    const group = groups.get(groupKey(f));
    if (group) {
      group.reportCount += 1;
      continue;
    }
    groups.set(groupKey(f), {
      id: f.id,
      listingUrl: f.listingUrl,
      listing: parseListing(f.listing),
      query: f.query,
      reason: f.reason,
      status: f.status,
      reportCount: 1,
      reportedAt: f.createdAt,
    });
  }
  const open = (g: FlagGroup) => (g.status === "OPEN" ? 0 : 1);
  return [...groups.values()].sort((a, b) => open(a) - open(b));
}

export type FlagReview = {
  id: string;
  status: FlagStatus;
  resolution: Resolution | null;
  adminNote: string | null;
  resolvedAt: Date | null;
  query: string;
  listing: Listing | null;
  attributes: Record<string, unknown>;
  reports: {
    id: string;
    reason: FlagReason;
    note: string | null;
    email: string;
    createdAt: Date;
  }[];
};

export async function getFlagReview(
  db: PrismaClient,
  id: string,
): Promise<FlagReview | null> {
  const flag = await db.matchFlag.findUnique({ where: { id } });
  if (!flag) return null;
  const reports = await db.matchFlag.findMany({
    where: groupWhere(flag),
    orderBy: { createdAt: "asc" },
    include: { user: { select: { email: true } } },
  });
  const attrs = flag.attributes;
  return {
    id: flag.id,
    status: flag.status,
    resolution: flag.resolution,
    adminNote: flag.adminNote,
    resolvedAt: flag.resolvedAt,
    query: flag.query,
    listing: parseListing(flag.listing),
    attributes:
      attrs && typeof attrs === "object" && !Array.isArray(attrs) ? attrs : {},
    reports: reports.map((r) => ({
      id: r.id,
      reason: r.reason,
      note: r.note,
      email: maskEmail(r.user.email),
      createdAt: r.createdAt,
    })),
  };
}

export type Decision = {
  action: Resolution;
  adminNote: string | null;
  admin: string;
};

type Tx = Prisma.TransactionClient;

// Block applies to every search (null hash); the others to this search only.
async function writeOverride(tx: Tx, flag: MatchFlag, d: Decision) {
  if (d.action === "DISMISSED") return;
  const action: OverrideAction = d.action;
  if (action === "BLOCK_EVERYWHERE") {
    // NULLs are distinct in the unique index, so upsert by hand.
    const where = { listingUrl: flag.listingUrl, queryHash: null };
    const existing = await tx.listingOverride.findFirst({ where });
    if (existing) return;
    await tx.listingOverride.create({
      data: { ...where, action, createdBy: d.admin },
    });
    return;
  }
  const key = { listingUrl: flag.listingUrl, queryHash: flag.queryHash };
  await tx.listingOverride.upsert({
    where: { listingUrl_queryHash: key },
    create: { ...key, action, createdBy: d.admin },
    update: { action, createdBy: d.admin },
  });
}

type ResolveResult = "resolved" | "already-resolved" | "not-found" | "conflict";

// Search-scoped decisions share one override row per (listing, search). A
// later report's group must not silently replace another group's action.
async function conflictingDecision(
  tx: Tx,
  flag: MatchFlag,
  action: Resolution,
) {
  if (action !== "RELABEL_SIMILAR" && action !== "REMOVE_FROM_SEARCH")
    return false;
  const other = await tx.matchFlag.findFirst({
    where: {
      listingUrl: flag.listingUrl,
      queryHash: flag.queryHash,
      status: "RESOLVED",
      resolution: {
        in: ["RELABEL_SIMILAR", "REMOVE_FROM_SEARCH"],
        not: action,
      },
    },
    select: { id: true },
  });
  return other !== null;
}

export async function resolveFlagGroup(
  db: PrismaClient,
  id: string,
  decision: Decision,
): Promise<ResolveResult> {
  return db.$transaction(async (tx) => {
    const flag = await tx.matchFlag.findUnique({ where: { id } });
    if (!flag) return "not-found";
    if (flag.status === "RESOLVED") return "already-resolved";
    if (await conflictingDecision(tx, flag, decision.action)) return "conflict";
    // The status filter re-checks under the row lock: a concurrent decision
    // that committed first leaves nothing to update here.
    const { count } = await tx.matchFlag.updateMany({
      where: groupWhere(flag),
      data: {
        status: "RESOLVED",
        resolution: decision.action,
        adminNote: decision.adminNote,
        resolvedBy: decision.admin,
        resolvedAt: new Date(),
      },
    });
    if (count === 0) return "already-resolved";
    await writeOverride(tx, flag, decision);
    return "resolved";
  });
}

// The override a resolution relies on: global for a block, else this search.
function overrideScope(flag: MatchFlag, resolution: Resolution) {
  const global = resolution === "BLOCK_EVERYWHERE";
  return {
    listingUrl: flag.listingUrl,
    ...(global ? {} : { queryHash: flag.queryHash }),
    resolution,
  };
}

// Removed only when no other resolved group still relies on it.
async function releaseOverride(
  tx: Tx,
  flag: MatchFlag,
  resolution: Resolution,
) {
  if (resolution === "DISMISSED") return;
  const stillNeeded = await tx.matchFlag.findFirst({
    where: { ...overrideScope(flag, resolution), status: "RESOLVED" },
    select: { id: true },
  });
  if (stillNeeded) return;
  await tx.listingOverride.deleteMany({
    where: {
      listingUrl: flag.listingUrl,
      queryHash: resolution === "BLOCK_EVERYWHERE" ? null : flag.queryHash,
      action: resolution,
    },
  });
}

export async function reopenFlagGroup(
  db: PrismaClient,
  id: string,
): Promise<"reopened" | "not-resolved" | "not-found"> {
  return db.$transaction(async (tx) => {
    const flag = await tx.matchFlag.findUnique({ where: { id } });
    if (!flag) return "not-found";
    if (flag.status !== "RESOLVED") return "not-resolved";
    const { count } = await tx.matchFlag.updateMany({
      where: groupWhere(flag),
      data: {
        status: "OPEN",
        resolution: null,
        adminNote: null,
        resolvedBy: null,
        resolvedAt: null,
      },
    });
    if (count === 0) return "not-resolved";
    if (flag.resolution) await releaseOverride(tx, flag, flag.resolution);
    return "reopened";
  });
}

export async function readOverrides(
  db: PrismaClient,
  listingUrls: readonly string[],
): Promise<Override[]> {
  if (listingUrls.length === 0) return [];
  const rows = await db.listingOverride.findMany({
    where: { listingUrl: { in: [...listingUrls] } },
    select: { listingUrl: true, queryHash: true, action: true },
  });
  return rows.flatMap((r) =>
    r.action === "DISMISSED" ? [] : [{ ...r, action: r.action }],
  );
}
