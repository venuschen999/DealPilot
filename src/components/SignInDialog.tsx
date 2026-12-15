"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import {
  googleSignIn,
  type LinkState,
  sendSignInLink,
} from "@/app/sign-in/actions";
import {
  continueLabel,
  safeCallbackUrl,
  withoutPendingAction,
} from "@/lib/auth/callback-url";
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
  // Full-page load, so the header renders with the new session. Injectable
  // for tests.
  leave?: (url: string) => void;
};

const goTo = (url: string) => window.location.assign(url);

// Guest sign-in in place (DESIGN §4.2, screen 02d). The email link keeps the
// shopper on the page: the dialog shows "Check your email" and, once the link
// is opened in any tab, "You're signed in" (§4.8, screen 00b). The link's tab
// runs the pending action, so this tab's Continue drops it (#46).
export function SignInDialog({ leave = goTo, ...props }: Props) {
  const titleId = useId();
  const [attempt, setAttempt] = useState(0);
  const [email, setEmail] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  // Did a link sent from this dialog sign the browser in? Then the link's tab
  // ran the pending action and Continue drops it (#46). Otherwise (signed in
  // in another tab before this dialog sent anything) Continue keeps it, so
  // the listing just tapped is still saved or reported (#57).
  const [viaLink, setViaLink] = useState(false);
  const target = safeCallbackUrl(props.callbackUrl, "/");
  const back = viaLink ? withoutPendingAction(target) : target;
  // Watches from the moment the dialog opens, not only after "Check your
  // email": a dialog reopened after the link was used in another tab goes
  // straight to "You're signed in" instead of offering a second email (#57).
  useSignedInPoll(!signedIn, (sessionEmail) => {
    setViaLink(email !== null);
    setEmail(sessionEmail);
    setSignedIn(true);
  });

  return (
    <ModalDialog
      labelledBy={titleId}
      onClose={props.onClose}
      className="max-w-[420px]"
    >
      {signedIn && email ? (
        <SignedIn
          titleId={titleId}
          email={email}
          viaLink={viaLink}
          buttonLabel={viaLink ? continueLabel(props.callbackUrl) : "Continue"}
          onContinue={() => leave(back)}
        />
      ) : (
        <EmailStep
          key={attempt}
          titleId={titleId}
          {...props}
          focusEmail={attempt > 0}
          onSent={setEmail}
          onDifferentEmail={() => {
            setEmail(null);
            setAttempt((n) => n + 1);
          }}
        />
      )}
      {/* One region that stays mounted: screen readers skip live regions
          inserted with their text already in them. */}
      <p role="status" className="sr-only">
        {announcement(email, signedIn)}
      </p>
    </ModalDialog>
  );
}

function announcement(email: string | null, signedIn: boolean): string {
  if (!email) return "";
  return signedIn
    ? `You're signed in as ${email}.`
    : `We sent a sign-in link to ${email}.`;
}

type StepProps = Omit<Props, "leave"> & {
  titleId: string;
  focusEmail: boolean;
  onSent: (email: string) => void;
  onDifferentEmail: () => void;
};

const IDLE: LinkState = { status: "idle" };

function EmailStep(props: StepProps) {
  const [state, action] = useActionState(sendSignInLink, IDLE);
  const sent = state.status === "sent";
  const sentTo = state.status === "sent" ? state.email : null;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { onSent } = props;
  useEffect(() => {
    if (sentTo === null) return;
    onSent(sentTo);
    // The focused submit button just unmounted; keep focus in the dialog.
    headingRef.current?.focus();
  }, [sentTo, onSent]);
  return (
    <>
      <DialogHeader
        headingRef={headingRef}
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

type HeaderProps = {
  headingRef: React.Ref<HTMLHeadingElement>;
  titleId: string;
  title: string;
  onClose: () => void;
};

function DialogHeader({ headingRef, titleId, title, onClose }: HeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <h2
        ref={headingRef}
        id={titleId}
        tabIndex={-1}
        className="font-display text-[22px] font-bold outline-none"
      >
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
  focusEmail,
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
        focus={focusEmail}
        className={googleEnabled ? "" : "mt-5"}
      />
    </>
  );
}

type FormProps = {
  action: (data: FormData) => void;
  callbackUrl: string;
  error: string | null;
  focus: boolean;
  className: string;
};

function EmailForm({
  action,
  callbackUrl,
  error,
  focus,
  className,
}: FormProps) {
  const emailId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // "Use a different email" unmounted the button that had focus.
    if (focus) inputRef.current?.focus();
  }, [focus]);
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
        ref={inputRef}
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
      <p className="mt-4 text-[15px] text-muted">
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

type SignedInProps = {
  titleId: string;
  email: string;
  viaLink: boolean;
  buttonLabel: string;
  onContinue: () => void;
};

function SignedIn({
  titleId,
  email,
  viaLink,
  buttonLabel,
  onContinue,
}: SignedInProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);
  return (
    <div className="text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-match-soft text-match">
        <CheckIcon />
      </span>
      <h2
        ref={headingRef}
        id={titleId}
        tabIndex={-1}
        className="mt-4 font-display text-[22px] font-bold outline-none"
      >
        You&apos;re signed in
      </h2>
      <p className="mt-2 text-[15px] text-muted">
        Signed in as <strong className="text-ink">{email}</strong>.
        {viaLink && " We finished what you started in the tab the link opened."}
      </p>
      <button
        type="button"
        onClick={onContinue}
        className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-control bg-primary px-5 text-base font-semibold text-white hover:bg-primary-hover"
      >
        {buttonLabel}
      </button>
      {/* Without a link tab, this tab still has the action to finish. */}
      {viaLink && (
        <p className="mt-3 text-sm text-muted">You can also close this tab.</p>
      )}
    </div>
  );
}
