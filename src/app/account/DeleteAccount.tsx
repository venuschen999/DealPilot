"use client";

import { useId, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { useFormStatus } from "react-dom";
import { SECONDARY_BUTTON } from "../search-styles";

const DANGER_BUTTON =
  "inline-flex min-h-11 items-center rounded-control bg-deal px-5 font-semibold text-white hover:bg-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60";

const REMOVED = [
  "your wishlist",
  "your search history",
  "your saved weights",
  "your wrong-match reports",
  "your sign-in sessions",
];

// PRD Privacy (#27 AC3): nothing is deleted until the shopper confirms in the
// dialog, which spells out what goes.
export function DeleteAccount({
  email,
  action,
  leave = () => window.location.replace("/account-deleted"),
}: {
  email: string;
  action: () => void | Promise<void>;
  // replace(), so Back can't return to the deleted account's page.
  leave?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const titleId = useId();
  const submit = async () => {
    setFailed(false);
    try {
      await action();
    } catch {
      return setFailed(true);
    }
    leave();
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={DANGER_BUTTON}
      >
        Delete account
      </button>
      {open && (
        <ModalDialog
          labelledBy={titleId}
          onClose={() => setOpen(false)}
          className="max-w-[440px]"
        >
          <h2 id={titleId} className="font-display text-xl font-bold">
            Delete your account?
          </h2>
          <p className="mt-2 text-muted">
            {`This deletes the account for ${email} and everything stored with it:`}
          </p>
          <ul className="mt-2 list-disc pl-5 text-ink-2">
            {REMOVED.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="mt-3 font-semibold text-ink">
            This can&apos;t be undone.
          </p>
          <form
            action={submit}
            className="mt-6 flex flex-wrap justify-end gap-3"
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              className={SECONDARY_BUTTON}
            >
              Cancel
            </button>
            <ConfirmButton />
          </form>
          {failed && (
            <p role="alert" className="mt-3 text-sm font-medium text-deal">
              Couldn&apos;t delete your account. Try again.
            </p>
          )}
        </ModalDialog>
      )}
    </>
  );
}

// Disabled while the action runs, so a double click can't submit twice.
function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={DANGER_BUTTON}>
      {pending ? "Deleting…" : "Delete account"}
    </button>
  );
}
