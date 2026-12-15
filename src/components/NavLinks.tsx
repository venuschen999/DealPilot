"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const LINKS = [
  { href: "/", label: "Search" },
  { href: "/results", label: "Results" },
  { href: "/compare", label: "Compare" },
];

// usePathname suspends while Next prerenders a route with a dynamic param
// (/admin/flags/[id]), so the links render without the active pill until
// the path is known (cacheComponents; next/dist/docs use-pathname.md).
export function NavLinks() {
  return (
    <Suspense fallback={<Links pathname={null} />}>
      <ActiveLinks />
    </Suspense>
  );
}

function ActiveLinks() {
  return <Links pathname={usePathname()} />;
}

function Links({ pathname }: { pathname: string | null }) {
  return (
    <>
      {LINKS.map(({ href, label }) => {
        const active =
          pathname !== null &&
          (href === "/" ? pathname === "/" : pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-medium ${
              active
                ? "bg-primary-soft text-primary"
                : "text-ink-3 hover:text-ink"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </>
  );
}
