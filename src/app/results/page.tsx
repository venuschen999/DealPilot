import type { Metadata } from "next";
import { Suspense } from "react";
import { isGoogleConfigured } from "@/auth";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { loadDefaultWeights } from "@/lib/db/user-weights";
import { savedUrls } from "@/lib/db/wishlist";
import { parseResultsParams, resolveInitialWeights } from "./results-params";
import { ResultsView } from "./ResultsView";

export const metadata: Metadata = { title: "Results · DealPilot" };

// searchParams is request-time data: read it inside Suspense so the shell
// still prerenders (cacheComponents; Next 16 docs, "Maximizing the static shell").
export default function ResultsPage({ searchParams }: PageProps<"/results">) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto w-full max-w-[1240px] px-6 py-10">
          <p role="status" className="text-muted">
            Loading results…
          </p>
        </main>
      }
    >
      <ResultsFromParams searchParams={searchParams} />
    </Suspense>
  );
}

async function ResultsFromParams({
  searchParams,
}: Pick<PageProps<"/results">, "searchParams">) {
  const { query, budget, weights, report, save, context } = parseResultsParams(
    await searchParams,
  );
  const session = await getSession();
  const userId = session?.user?.id ?? null;
  const saved = userId ? await savedWeights(userId) : null;
  const savedItems = userId ? await savedListings(userId) : {};
  // A new query remounts the view, so its fetch and local state start fresh.
  // signedIn only picks the report or sign-in dialog; /api/flags re-checks.
  return (
    <ResultsView
      key={`${query ?? ""}|${budget ?? ""}|${context.extraQueries.join("|")}|${context.platforms?.join(",") ?? ""}`}
      query={query}
      initialBudget={budget}
      initialWeights={resolveInitialWeights({ url: weights, saved })}
      canSaveWeights={userId !== null}
      signedIn={userId !== null}
      googleEnabled={isGoogleConfigured}
      pendingReport={report}
      savedItems={savedItems}
      pendingSave={save}
      userEmail={session?.user?.email ?? null}
      context={context}
    />
  );
}

// Hearts start filled for saved listings; if the database is unreachable they
// start empty and saving still reports its own errors.
async function savedListings(userId: string): Promise<Record<string, string>> {
  try {
    return await savedUrls(prisma, userId);
  } catch (e) {
    console.warn("wishlist lookup failed", e instanceof Error ? e.message : e);
    return {};
  }
}

// Saved weights only change the starting point: if the database is
// unreachable, Results still works with the default weights.
async function savedWeights(userId: string) {
  try {
    return await loadDefaultWeights(prisma, userId);
  } catch (e) {
    console.warn(
      "loading saved weights failed",
      e instanceof Error ? e.message : e,
    );
    return null;
  }
}
