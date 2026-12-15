import type { Metadata } from "next";
import { Suspense } from "react";
import { sourceRows } from "@/lib/admin/sources";
import { requireAdmin } from "@/lib/auth/guards";
import { readSearchStats, readSourceConfig, readUsage } from "@/lib/db/admin";
import { listFlagGroups } from "@/lib/db/flag-review";
import { prisma } from "@/lib/db/prisma";
import { parseMonthlyBudget } from "@/lib/usage/budget";
import { usageTotals } from "@/lib/usage/days";
import { parseRange, rangeWindow } from "@/lib/usage/range";
import { FlagsSection } from "./FlagsSection";
import { RangeSelect } from "./RangeSelect";
import { SourcesTable } from "./SourcesTable";
import { CARD, SECTION_NOTE, SECTION_TITLE } from "./styles";
import { UsageSection } from "./UsageSection";

export const metadata: Metadata = { title: "Admin · DealPilot" };

// US-9: platform switches, provider usage and flagged matches.
export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-6 py-10">
      <h1 className="font-display text-[34px] font-bold">Admin</h1>
      <p className="mt-1 text-muted">
        Platform sources, API usage and flagged matches
      </p>
      {/* The session and the tables are request-time data (cacheComponents). */}
      <Suspense
        fallback={
          <p role="status" className="mt-6 text-muted">
            Loading…
          </p>
        }
      >
        <AdminContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const updatedAt = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

async function AdminContent({
  searchParams,
}: Pick<PageProps<"/admin">, "searchParams">) {
  await requireAdmin("/admin");
  const range = parseRange((await searchParams).range);
  const now = new Date();
  const window = rangeWindow(now, range);
  const [config, usage, monthUsage, stats, flags] = await Promise.all([
    readSourceConfig(prisma),
    readUsage(prisma, window.since),
    readUsage(prisma, rangeWindow(now, "month").since),
    readSearchStats(prisma, window.previousSince),
    listFlagGroups(prisma),
  ]);
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-muted">
          {`Last updated ${updatedAt.format(now)}`}
        </p>
        <RangeSelect value={range} />
      </div>
      <UsageSection
        usage={usage}
        stats={stats}
        window={window}
        budget={parseMonthlyBudget(process.env.ADMIN_MONTHLY_BUDGET_USD)}
        monthCost={usageTotals(monthUsage).estCostUsd}
      />
      <section aria-labelledby="sources-title" className={`${CARD} mt-6 pt-5`}>
        <div className="px-6">
          <h2 id="sources-title" className={SECTION_TITLE}>
            Platform sources
          </h2>
          <p className={SECTION_NOTE}>
            Turning a platform off removes its listings from every search right
            away, including cached results.
          </p>
        </div>
        <SourcesTable rows={sourceRows(config)} />
      </section>
      <FlagsSection groups={flags} />
    </>
  );
}
