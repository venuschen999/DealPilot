import { Suspense } from "react";
import { initialSearch } from "@/lib/search-form/initial";
import { SearchForm } from "./SearchForm";

const STEPS = [
  {
    title: "Understand the item",
    body: "Multimodal analysis turns a photo or sentence into structured attributes and search queries.",
  },
  {
    title: "Gather listings",
    body: "Product search APIs return price, rating, review count and shipping from every platform.",
  },
  {
    title: "Score by your priorities",
    body: "A weighted score across price, quality and popularity, with a plain-language reason for each pick.",
  },
];

// Server Component: only the form is interactive (CLAUDE.md: Server
// Components fetch; Client Components interact). DESIGN.md §4.1.
export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6 sm:py-14">
      <p className="text-sm font-semibold tracking-wide text-primary uppercase">
        Compare 5 shopping platforms at once
      </p>
      <h1 className="mt-3 max-w-3xl font-display text-[36px] leading-[1.08] font-bold sm:text-[52px]">
        Find the best deal, not just the cheapest one.
      </h1>
      <p className="mt-4 max-w-2xl text-base text-muted sm:text-lg">
        Upload a photo or describe the item. DealPilot extracts the product
        attributes, searches each platform, and ranks results by the priorities
        you set.
      </p>

      <div className="mt-10">
        {/* searchParams is request-time data: the empty form is the static
            shell, swapped for the pre-filled one (#50) when the URL has a search. */}
        <Suspense fallback={<SearchForm />}>
          <SearchFromParams searchParams={searchParams} />
        </Suspense>
      </div>

      <section aria-labelledby="how-heading" className="mt-14">
        <h2 id="how-heading" className="font-display text-2xl font-bold">
          How ranking works
        </h2>
        <ol className="mt-5 grid gap-4 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className="rounded-card border border-border bg-surface p-5"
            >
              <p className="font-display text-sm font-bold text-primary">
                0{i + 1}
              </p>
              <h3 className="mt-2 text-lg font-semibold">{step.title}</h3>
              <p className="mt-2 text-sm text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

async function SearchFromParams({
  searchParams,
}: Pick<PageProps<"/">, "searchParams">) {
  return <SearchForm initial={initialSearch(await searchParams)} />;
}
