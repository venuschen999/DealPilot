"use client";

import type { FlagStatus, Resolution } from "@prisma/client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { DECISIONS, decisionLabel } from "@/lib/admin/labels";

const NOTE_MAX = 500; // ADMIN_NOTE_MAX_LENGTH in the PATCH route
const BUTTON =
  "inline-flex min-h-11 items-center rounded-control px-5 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const SECONDARY = `${BUTTON} border border-border-strong bg-surface text-ink hover:bg-bg`;
const PRIMARY = `${BUTTON} bg-primary text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50`;

type Props = {
  id: string;
  status: FlagStatus;
  resolution: Resolution | null;
  adminNote: string | null;
};
type Decided = { resolution: Resolution; adminNote: string | null };

async function sendDecision(id: string, body: object): Promise<number> {
  const res = await fetch(`/api/admin/flags/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.status;
}

const saveFailure = (status: number | null) =>
  status === 409
    ? "Someone already decided this flag. Reload to see the decision."
    : "Couldn't save the decision. Try again.";

const reopenFailure = (status: number | null) =>
  status === 409
    ? "Someone already changed this flag. Reload to see it."
    : "Couldn't reopen the flag. Try again.";

// The page's pill and summary are server-rendered: refresh after a change.
// Focus follows the change (the focused button unmounts), but not on load.
export function DecisionPanel(props: Props) {
  const router = useRouter();
  const [decided, setDecided] = useState<Decided | null>(
    props.status === "RESOLVED" && props.resolution
      ? { resolution: props.resolution, adminNote: props.adminNote }
      : null,
  );
  const [changed, setChanged] = useState(false);

  function update(next: Decided | null) {
    setDecided(next);
    setChanged(true);
    router.refresh();
  }

  return decided ? (
    <DecisionBanner
      id={props.id}
      decided={decided}
      focus={changed}
      onReopened={() => update(null)}
    />
  ) : (
    <DecisionForm id={props.id} focus={changed} onSaved={update} />
  );
}

// Moves focus to the element once, after a change (never on first load).
function useFocusOnMount<T extends HTMLElement>(focus: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  return ref;
}

type BannerProps = {
  id: string;
  decided: Decided;
  focus: boolean;
  onReopened: () => void;
};

function DecisionBanner({ id, decided, focus, onReopened }: BannerProps) {
  const ref = useFocusOnMount<HTMLDivElement>(focus);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reopen() {
    if (pending) return;
    setPending(true);
    setError(null);
    const status = await sendDecision(id, { action: "REOPEN" }).catch(
      () => null,
    );
    setPending(false);
    if (status === 200) onReopened();
    else setError(reopenFailure(status));
  }

  return (
    <div>
      <div
        ref={ref}
        role="status"
        tabIndex={-1}
        className="flex flex-wrap items-start justify-between gap-4 rounded-control border border-match bg-match-soft p-4 text-match focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <DecisionSummary decided={decided} />
        <button
          type="button"
          onClick={reopen}
          aria-disabled={pending || undefined}
          className={`${SECONDARY} aria-disabled:cursor-wait aria-disabled:opacity-60`}
        >
          Reopen
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-[15px] text-deal">
          {error}
        </p>
      )}
    </div>
  );
}

function DecisionSummary({ decided }: { decided: Decided }) {
  return (
    <div>
      <p className="font-semibold">{`Decision saved: ${decisionLabel(decided.resolution)}.`}</p>
      <p className="mt-1">It applies immediately, including cached results.</p>
      {decided.adminNote && (
        <p className="mt-1 text-ink-3">{`Admin note: ${decided.adminNote}`}</p>
      )}
    </div>
  );
}

type FormProps = { id: string; focus: boolean; onSaved: (d: Decided) => void };

function DecisionForm({ id, focus, onSaved }: FormProps) {
  const [choice, setChoice] = useState<Resolution | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!choice || saving) return;
    setSaving(true);
    setError(null);
    const status = await sendDecision(id, {
      action: choice,
      adminNote: note,
    }).catch(() => null);
    setSaving(false);
    if (status === 200)
      onSaved({ resolution: choice, adminNote: note.trim() || null });
    else setError(saveFailure(status));
  }

  return (
    <form onSubmit={submit}>
      <DecisionChoices choice={choice} focus={focus} onChoose={setChoice} />
      <NoteField note={note} onChange={setNote} />
      {error && (
        <p role="alert" className="mt-3 text-[15px] text-deal">
          {error}
        </p>
      )}
      <div className="mt-4 flex justify-end gap-3">
        <Link href="/admin" className={SECONDARY}>
          Cancel
        </Link>
        <button type="submit" disabled={!choice || saving} className={PRIMARY}>
          Save decision
        </button>
      </div>
    </form>
  );
}

function NoteField({
  note,
  onChange,
}: {
  note: string;
  onChange: (n: string) => void;
}) {
  return (
    <>
      <label
        htmlFor="admin-note"
        className="mt-5 block text-[15px] font-semibold text-ink-3"
      >
        Admin note{" "}
        <span className="font-normal text-muted">
          — optional, internal only
        </span>
      </label>
      <textarea
        id="admin-note"
        value={note}
        maxLength={NOTE_MAX}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        className="mt-2 w-full rounded-control border border-border-strong bg-surface p-3 text-[15px]"
      />
    </>
  );
}

type ChoicesProps = {
  choice: Resolution | null;
  focus: boolean;
  onChoose: (r: Resolution) => void;
};

function DecisionChoices({ choice, focus, onChoose }: ChoicesProps) {
  const first = useFocusOnMount<HTMLInputElement>(focus);
  return (
    <div
      role="radiogroup"
      aria-labelledby="decision-legend"
      className="flex flex-col gap-3"
    >
      <p id="decision-legend" className="text-[15px] font-semibold text-ink-3">
        How should this listing be handled?
      </p>
      {DECISIONS.map((d, i) => (
        <label
          key={d.value}
          className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-control border p-4 ${choice === d.value ? "border-primary bg-primary-tint" : "border-border bg-surface"}`}
        >
          <input
            ref={i === 0 ? first : undefined}
            type="radio"
            name="decision"
            value={d.value}
            checked={choice === d.value}
            onChange={() => onChoose(d.value)}
            className="mt-1 h-4 w-4 accent-primary"
          />
          <span>
            <span className="block font-semibold text-ink">{d.label}</span>
            <span className="block text-[14px] text-muted">
              {d.description}
            </span>
          </span>
        </label>
      ))}
    </div>
  );
}
