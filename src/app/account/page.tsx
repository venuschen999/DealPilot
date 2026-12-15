import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth/guards";
import { deleteAccountAction } from "./actions";
import { DeleteAccount } from "./DeleteAccount";

export const metadata: Metadata = { title: "Account · DealPilot" };

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-[720px] px-6 py-10">
      <h1 className="font-display text-4xl font-bold">Account</h1>
      {/* The session is request-time data (cacheComponents). */}
      <Suspense
        fallback={
          <p role="status" className="mt-2 text-muted">
            Loading…
          </p>
        }
      >
        <AccountDetails />
      </Suspense>
    </main>
  );
}

async function AccountDetails() {
  const user = await requireUser("/account");
  const email = user.email ?? "";
  return (
    <>
      <p className="mt-1 text-muted">{`Signed in as ${email}`}</p>
      <section className="mt-8 rounded-card border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold">Delete account</h2>
        <p className="mt-2 text-muted">
          Removes your account and everything DealPilot stores for you: your
          wishlist, search history, saved weights and wrong-match reports.
        </p>
        <div className="mt-5">
          <DeleteAccount email={email} action={deleteAccountAction} />
        </div>
      </section>
    </>
  );
}
