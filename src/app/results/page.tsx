import type { Metadata } from "next";
import { Suspense } from "react";
import { isGoogleConfigured } from "@/auth";
import { getSession } from "@/lib/auth/session";
import { parseResultsParams } from "./results-params";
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
  const [params, session] = await Promise.all([searchParams, getSession()]);
  const { query, budget, report } = parseResultsParams(params);
  // A new query remounts the view, so its fetch and local state start fresh.
  // signedIn only picks the report or sign-in dialog; /api/flags re-checks.
  return (
    <ResultsView
      key={`${query ?? ""}|${budget ?? ""}`}
      query={query}
      initialBudget={budget}
      signedIn={Boolean(session?.user?.id)}
      googleEnabled={isGoogleConfigured}
      pendingReport={report}
    />
  );
}
