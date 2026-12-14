"use client";

import { useId } from "react";
import { emailSignIn, googleSignIn } from "@/app/sign-in/actions";
import { ModalDialog } from "./ModalDialog";
import { SubmitButton } from "./SubmitButton";

// Guest sign-in in place (DESIGN §4.2, screen 02d). Built for #22's report
// action; #20 reuses it for the wishlist heart and adds the in-dialog "Check
// your email" state. The email form still lands on /sign-in's check-email page.
// callbackUrl brings the shopper back with the pending action encoded in it.
export function SignInDialog({
  title,
  reason,
  callbackUrl,
  googleEnabled,
  onClose,
}: {
  title: string;
  reason: string;
  callbackUrl: string;
  googleEnabled: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const emailId = useId();
  return (
    <ModalDialog
      labelledBy={titleId}
      onClose={onClose}
      className="max-w-[420px]"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} className="font-display text-[22px] font-bold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-m-2 inline-flex size-11 shrink-0 items-center justify-center rounded-control text-xl text-ink-3 hover:bg-bg"
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <p className="mt-2 text-[15px] text-muted">
        {reason} New here? Signing in creates your account.
      </p>

      {googleEnabled && (
        <>
          <form action={googleSignIn} className="mt-5">
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
            <SubmitButton variant="secondary" pendingLabel="Opening Google…">
              Continue with Google
            </SubmitButton>
          </form>
          <div className="my-4 flex items-center gap-3 text-sm text-muted">
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      <form
        action={emailSignIn}
        className={googleEnabled ? "" : "mt-5"}
        noValidate
      >
        <input type="hidden" name="callbackUrl" value={callbackUrl} />
        <label
          htmlFor={emailId}
          className="block text-sm font-semibold text-ink-3"
        >
          Email
        </label>
        <input
          id={emailId}
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          className="mt-2 block min-h-12 w-full rounded-control border border-border-strong px-4 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary-soft"
        />
        <div className="mt-4">
          <SubmitButton pendingLabel="Sending link…">
            Email me a sign-in link
          </SubmitButton>
        </div>
      </form>
      <button
        type="button"
        onClick={onClose}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-control text-[15px] font-medium text-ink-3 hover:bg-bg"
      >
        Not now
      </button>
    </ModalDialog>
  );
}
