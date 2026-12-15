import type { Metadata } from "next";
import { Suspense } from "react";
import { sourceRows } from "@/lib/admin/sources";
import { requireAdmin } from "@/lib/auth/guards";
import { readSourceConfig, readUsage } from "@/lib/db/admin";
import { listFlagGroups } from "@/lib/db/flag-review";
import { prisma } from "@/lib/db/prisma";
import { usageSince } from "@/lib/usage/days";
import { FlagsSection } from "./FlagsSection";
import { SourcesTable } from "./SourcesTable";
import { CARD, SECTION_NOTE, SECTION_TITLE } from "./styles";
import { UsageSection } from "./UsageSection";

export const metadata: Metadata = { title: "Admin · DealPilot" };

// US-9: platform switches, provider usage and flagged matches.
export default function AdminPage() {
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
        <AdminContent />
      </Suspense>
    </main>
  );
}

async function AdminContent() {
  await requireAdmin("/admin");
  const [config, usage, flags] = await Promise.all([
    readSourceConfig(prisma),
    readUsage(prisma, usageSince(new Date(), 7)),
    listFlagGroups(prisma),
  ]);
  return (
    <>
      <UsageSection usage={usage} />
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
