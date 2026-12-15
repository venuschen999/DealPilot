import Link from "next/link";
import { Suspense } from "react";
import { signOutAction } from "@/app/actions/auth";
import { getSession } from "@/lib/auth/session";
import { initialsFor } from "@/lib/auth/initials";
import { prisma } from "@/lib/db/prisma";
import { countItems } from "@/lib/db/wishlist";
import { LogoMark, ShieldIcon } from "./icons";
import { NavLinks } from "./NavLinks";
import { WishlistNavLink } from "./WishlistNavLink";

export function Header() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-6 py-3">
        <Link href="/" className="flex min-h-11 items-center gap-2.5">
          <LogoMark />
          <span className="font-display text-xl font-bold text-ink">
            DealPilot
          </span>
        </Link>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
          <NavLinks />
          {/* Reading the session is request-time data, so it streams in
              (cacheComponents); the placeholder keeps the layout steady. */}
          <Suspense
            fallback={
              <span className="inline-block h-11 w-24" aria-hidden="true" />
            }
          >
            <AccountNav />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}

async function AccountNav() {
  const session = await getSession();
  const user = session?.user;

  if (!user) {
    return (
      <Link
        href="/sign-in"
        className="ml-2 inline-flex min-h-11 items-center rounded-control bg-primary px-4 text-[15px] font-semibold text-white hover:bg-primary-hover"
      >
        Sign in
      </Link>
    );
  }

  return (
    <>
      <WishlistNavLink count={await wishlistCount(user.id)} />
      {user.role === "ADMIN" && (
        <Link
          href="/admin"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium text-ink-3 hover:text-ink"
        >
          <ShieldIcon />
          Admin
        </Link>
      )}
      <Link
        href="/account"
        title={user.email ?? undefined}
        className="ml-1 inline-flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span className="sr-only">{`Account: signed in as ${user.email ?? ""}`}</span>
        <span
          aria-hidden="true"
          className="inline-flex size-9 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary"
        >
          {initialsFor(user.name, user.email)}
        </span>
      </Link>
      <form action={signOutAction}>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-control px-3 text-[15px] font-medium text-ink-3 hover:text-ink"
        >
          Sign out
        </button>
      </form>
    </>
  );
}

// The header is on every page, so a database hiccup drops the number instead
// of breaking the page.
async function wishlistCount(userId: string): Promise<number | null> {
  try {
    return await countItems(prisma, userId);
  } catch (err) {
    console.warn(
      "wishlist count failed",
      err instanceof Error ? err.message : err,
    );
    return null;
  }
}
