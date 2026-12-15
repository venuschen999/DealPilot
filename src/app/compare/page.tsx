import type { Metadata } from "next";
import { Suspense } from "react";
import { isGoogleConfigured } from "@/auth";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { savedUrls } from "@/lib/db/wishlist";
import { parseWeightsParam } from "@/lib/compare/compare-params";
import { parseResultsParams } from "../results/results-params";
import { CompareView } from "./CompareView";

export const metadata: Metadata = { title: "Compare · DealPilot" };

// searchParams is request-time data: read it inside Suspense so the shell
// still prerenders (cacheComponents), as /results does.
export default function ComparePage({ searchParams }: PageProps<"/compare">) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-[1200px] px-6 py-10">
          <p role="status" className="text-muted">
            Loading comparison…
          </p>
        </main>
      }
    >
      <CompareFromParams searchParams={searchParams} />
    </Suspense>
  );
}

async function CompareFromParams({
  searchParams,
}: Pick<PageProps<"/compare">, "searchParams">) {
  const params = await searchParams;
  const { query, budget, save, context } = parseResultsParams(params);
  const session = await getSession();
  const userId = session?.user?.id ?? null;
  // A different query remounts the view so its fetch starts fresh.
  return (
    <CompareView
      key={`${query ?? ""}|${context.extraQueries.join("|")}|${context.platforms?.join(",") ?? ""}`}
      query={query}
      rawIds={params.ids}
      budget={budget}
      weights={parseWeightsParam(params.w)}
      context={context}
      signedIn={userId !== null}
      savedItems={userId ? await savedListings(userId) : {}}
      pendingSave={save}
      googleEnabled={isGoogleConfigured}
      userEmail={session?.user?.email ?? null}
    />
  );
}

// Hearts start empty if the database is unreachable; saving still reports
// its own errors (as on Results).
async function savedListings(userId: string): Promise<Record<string, string>> {
  try {
    return await savedUrls(prisma, userId);
  } catch (e) {
    console.warn("wishlist lookup failed", e instanceof Error ? e.message : e);
    return {};
  }
}
