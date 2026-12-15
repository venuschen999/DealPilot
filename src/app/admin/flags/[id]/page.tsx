import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { compareAttributes, mismatchSummary } from "@/lib/admin/flag-review";
import { requireAdmin } from "@/lib/auth/guards";
import { getFlagReview } from "@/lib/db/flag-review";
import { prisma } from "@/lib/db/prisma";
import { flagIdSchema } from "@/app/api/admin/flags/[id]/schema";
import { FlagReviewView } from "./FlagReviewView";

export const metadata: Metadata = { title: "Review flagged match · DealPilot" };

// US-9 AC3 (DESIGN §4.9): review one flagged match and decide.
export default function FlagReviewPage({
  params,
}: PageProps<"/admin/flags/[id]">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-6 py-10">
      {/* The session, params and flag are request-time data (cacheComponents). */}
      <Suspense
        fallback={
          <p role="status" className="text-muted">
            Loading…
          </p>
        }
      >
        <FlagReviewContent params={params} />
      </Suspense>
    </main>
  );
}

async function FlagReviewContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireAdmin(`/admin/flags/${encodeURIComponent(id)}`);
  const parsed = flagIdSchema.safeParse(id);
  const review = parsed.success
    ? await getFlagReview(prisma, parsed.data)
    : null;
  if (!review) notFound();
  const rows = review.listing
    ? compareAttributes(review.attributes, review.listing)
    : [];
  return (
    <FlagReviewView
      review={review}
      comparison={{ rows, summary: mismatchSummary(rows) }}
    />
  );
}
