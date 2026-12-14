import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Account deleted · DealPilot" };

// Where deleteAccountAction lands (#27 AC3). Static: the shopper is signed
// out by now, so it says nothing about who they were.
export default function AccountDeletedPage() {
  return (
    <main className="flex flex-1 justify-center px-6 py-14">
      <section className="w-full max-w-[440px] self-start rounded-card border border-border bg-surface p-8 text-center">
        <h1 className="font-display text-[26px] font-bold">
          Your account was deleted
        </h1>
        <p className="mt-2 text-base text-muted">
          Your wishlist, search history, saved weights and reports are gone. You
          can keep searching as a guest.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-12 items-center rounded-control bg-primary px-6 text-[15px] font-semibold text-white hover:bg-primary-hover"
        >
          Start a new search
        </Link>
      </section>
    </main>
  );
}
