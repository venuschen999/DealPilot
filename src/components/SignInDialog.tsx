"use client";

import { useActionState, useId, useState } from "react";
import {
  googleSignIn,
  type LinkState,
  sendSignInLink,
} from "@/app/sign-in/actions";
import { useSignedInPoll } from "@/lib/auth/use-signed-in-poll";
import { CheckIcon, MailIcon } from "./icons";
import { ModalDialog } from "./ModalDialog";
import { SubmitButton } from "./SubmitButton";

type Props = {
  title: string;
  reason: string;
  callbackUrl: string;
  googleEnabled: boolean;
  onClose: () => void;
  // Full-page load, so the header and the pending action (in callbackUrl)
  // render with the new session. Injectable for tests.
  leave?: (url: string) => void;
};

const goTo = (url: string) => window.location.assign(url);

// Guest sign-in in place (DESIGN §4.2, screen 02d). The email link keeps the
// shopper on the page: the dialog shows "Check your email" and, once the link
// is opened in any tab, returns to callbackUrl to finish the action (#46).
export function SignInDialog({ leave = goTo, ...props }: Props) {
  const titleId = useId();
  const [attempt, setAttempt] = useState(0);
  const [signedIn, setSignedIn] = useState(false);

  function finish() {
    setSignedIn(true);
    leave(props.callbackUrl);
  }

  return (
    <ModalDialog
      labelledBy={titleId}
      onClose={props.onClose}
      className="max-w-[420px]"
    >
      {signedIn ? (
        <SignedIn titleId={titleId} />
      ) : (
        <EmailStep
          key={attempt}
          titleId={titleId}
          {...props}
          onDifferentEmail={() => setAttempt((n) => n + 1)}
          onSignedIn={finish}
        />
      )}
    </ModalDialog>
  );
}

type StepProps = Omit<Props, "leave"> & {
  titleId: string;
  onDifferentEmail: () => void;
  onSignedIn: () => void;
};

const IDLE: LinkState = { status: "idle" };

function EmailStep(props: StepProps) {
  const [state, action] = useActionState(sendSignInLink, IDLE);
  const sent = state.status === "sent";
  useSignedInPoll(sent, props.onSignedIn);
  return (
    <>
      <DialogHeader
        titleId={props.titleId}
        title={sent ? "Check your email" : props.title}
        onClose={props.onClose}
      />
      {state.status === "sent" ? (
        <CheckEmail
          email={state.email}
          onDifferentEmail={props.onDifferentEmail}
        />
      ) : (
        <SignInOptions
          {...props}
          action={action}
          error={state.status === "error" ? state.message : null}
        />
      )}
      <button
        type="button"
        onClick={props.onClose}
        className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-control text-[15px] font-medium text-ink-3 hover:bg-bg"
      >
        Not now
      </button>
    </>
  );
}

type HeaderProps = { titleId: string; title: string; onClose: () => void };

function DialogHeader({ titleId, title, onClose }: HeaderProps) {
  return (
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
  );
}

type OptionsProps = StepProps & {
  action: (data: FormData) => void;
  error: string | null;
};

function SignInOptions({
  reason,
  callbackUrl,
  googleEnabled,
  action,
  error,
}: OptionsProps) {
  return (
    <>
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
      <EmailForm
        action={action}
        callbackUrl={callbackUrl}
        error={error}
        className={googleEnabled ? "" : "mt-5"}
      />
    </>
  );
}

type FormProps = {
  action: (data: FormData) => void;
  callbackUrl: string;
  error: string | null;
  className: string;
};

function EmailForm({ action, callbackUrl, error, className }: FormProps) {
  const emailId = useId();
  const errorId = useId();
  return (
    <form action={action} className={className} noValidate>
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
        aria-describedby={error ? errorId : undefined}
        aria-invalid={error ? true : undefined}
        className="mt-2 block min-h-12 w-full rounded-control border border-border-strong px-4 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary-soft"
      />
      {error && (
        <p id={errorId} role="alert" className="mt-2 text-sm text-deal">
          {error}
        </p>
      )}
      <div className="mt-4">
        <SubmitButton pendingLabel="Sending link…">
          Email me a sign-in link
        </SubmitButton>
      </div>
    </form>
  );
}

type CheckProps = { email: string; onDifferentEmail: () => void };

function CheckEmail({ email, onDifferentEmail }: CheckProps) {
  return (
    <div className="mt-3 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary-soft text-primary">
        <MailIcon />
      </span>
      <p role="status" className="mt-4 text-[15px] text-muted">
        We sent a sign-in link to <strong className="text-ink">{email}</strong>.
        Open it in any tab and we&apos;ll finish here. It works once and expires
        in 24 hours.
      </p>
      <button
        type="button"
        onClick={onDifferentEmail}
        className="mt-4 inline-flex min-h-11 items-center font-medium text-primary hover:text-primary-hover"
      >
        Use a different email
      </button>
    </div>
  );
}

function SignedIn({ titleId }: { titleId: string }) {
  return (
    <div role="status" className="text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-match-soft text-match">
        <CheckIcon />
      </span>
      <h2 id={titleId} className="mt-4 font-display text-[22px] font-bold">
        You&apos;re signed in
      </h2>
      <p className="mt-2 text-[15px] text-muted">Taking you back to finish…</p>
    </div>
  );
}
