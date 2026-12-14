"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  type Draft,
  fromDraft,
  resultsHrefFor,
  toDraft,
} from "@/lib/search-form/attributes";
import {
  type ExtractResult,
  type Extraction,
  type TypedFields,
  requestExtraction,
} from "@/lib/search-form/extract-client";
import {
  type SearchErrors,
  checkImageFile,
  validateSearch,
} from "@/lib/search-form/validate";
import { AttributesPanel } from "./AttributesPanel";
import { ImagePicker, type PickedImage } from "./ImagePicker";
import { prepareUpload } from "./prepare-upload";
import { FIELD_ERROR, INPUT, LABEL } from "./search-styles";
import { PRIMARY_BUTTON } from "./results/styles";

type Props = {
  // Injected in tests: jsdom has no canvas to shrink photos with.
  prepareImage?: (file: File) => Promise<Blob>;
};

type Phase =
  | { kind: "idle" }
  | { kind: "extracting" }
  | {
      kind: "ready";
      extraction: Extraction;
      draft: Draft;
      editing: boolean;
      stale: boolean;
    };

const EMPTY_FIELDS: TypedFields = {
  product: "",
  features: "",
  budget: "",
  brand: "",
  size: "",
  color: "",
};

// Two presses of one button (docs/plans/16-search-page.md): the first reads
// the item and shows editable attributes; the second opens Results with them.
export function SearchForm({ prepareImage = prepareUpload }: Props) {
  const router = useRouter();
  const ids = useIds();
  const [fields, setFields] = useState<TypedFields>(EMPTY_FIELDS);
  const [image, setImage] = useState<PickedImage | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [errors, setErrors] = useState<SearchErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  usePreviewCleanup(image);

  const markStale = () =>
    setPhase((p) => (p.kind === "ready" ? { ...p, stale: true } : p));

  const setField = (name: keyof TypedFields, value: string) => {
    setFields((f) => ({ ...f, [name]: value }));
    markStale();
  };

  const pickImage = (file: File) => {
    const problem = checkImageFile(file);
    setImageError(problem);
    if (problem) return;
    setImage({ file, previewUrl: URL.createObjectURL(file) });
    setErrors((e) => ({ ...e, product: undefined }));
    markStale();
  };

  const removeImage = () => {
    setImage(null);
    setImageError(null);
    markStale();
  };

  async function extract() {
    setPhase({ kind: "extracting" });
    let upload: Blob | undefined;
    try {
      upload = image ? await prepareImage(image.file) : undefined;
    } catch (e) {
      setImageError(e instanceof Error ? e.message : "Try another photo.");
      setPhase({ kind: "idle" });
      return;
    }
    const result = await requestExtraction({ fields, image: upload });
    if (result.ok) {
      setPhase({
        kind: "ready",
        extraction: result.data,
        draft: toDraft(result.data),
        editing: false,
        stale: false,
      });
      return;
    }
    setPhase({ kind: "idle" });
    showFailure(result, image !== null);
  }

  function showFailure(
    result: Exclude<ExtractResult, { ok: true }>,
    hadImage: boolean,
  ) {
    if (
      result.error === "invalid" &&
      hadImage &&
      /image/i.test(result.message)
    ) {
      setImageError(result.message);
    } else {
      setMessage(failureMessage(result));
    }
  }

  function goToResults(ready: Extract<Phase, { kind: "ready" }>) {
    const edited = fromDraft(ready.draft);
    if (!edited.ok) {
      setMessage(edited.error);
      return;
    }
    const budget =
      fields.budget.trim() === "" ? undefined : Number(fields.budget);
    router.push(resultsHrefFor({ ...edited, budget }));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const found = validateSearch({ ...fields, hasImage: image !== null });
    setErrors(found);
    if (found.product || found.budget || imageError) return;
    if (phase.kind === "ready" && !phase.stale) goToResults(phase);
    else void extract();
  }

  const busy = phase.kind === "extracting";
  return (
    <form
      noValidate
      onSubmit={onSubmit}
      aria-labelledby={ids.heading}
      className="rounded-card border border-border bg-surface p-4 sm:p-7"
    >
      <h2 id={ids.heading} className="text-lg font-semibold text-ink">
        What are you shopping for?
      </h2>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <div className="space-y-5">
          <TextField
            id={ids.product}
            label="Product"
            value={fields.product}
            error={errors.product}
            placeholder="e.g. Over-ear wireless headphones"
            onChange={(v) => {
              setField("product", v);
              setErrors((x) => ({ ...x, product: undefined }));
            }}
          />
          <div>
            <label htmlFor={ids.features} className={LABEL}>
              Features you&apos;re looking for{" "}
              <span className="font-normal text-muted">— optional</span>
            </label>
            <textarea
              id={ids.features}
              className={`${INPUT} min-h-24 py-2.5`}
              value={fields.features}
              maxLength={1000}
              placeholder="e.g. Strong noise cancelling for flights, long battery life"
              onChange={(e) => setField("features", e.target.value)}
            />
          </div>
          <OptionalDetails
            ids={ids}
            fields={fields}
            errors={errors}
            setField={setField}
          />
        </div>
        <ImagePicker
          image={image}
          error={imageError}
          onPick={pickImage}
          onRemove={removeImage}
        />
      </div>
      {phase.kind === "ready" && (
        <div className="mt-6">
          <AttributesPanel
            extraction={phase.extraction}
            draft={phase.draft}
            editing={phase.editing}
            stale={phase.stale}
            budget={phase.extraction.attributes.budget}
            onToggleEdit={() => setPhase({ ...phase, editing: !phase.editing })}
            onDraftChange={(draft) => setPhase({ ...phase, draft })}
          />
        </div>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-end gap-4">
        <p role="status" className="mr-auto text-sm text-muted">
          {busy ? "Reading your item…" : ""}
        </p>
        <button type="submit" className={PRIMARY_BUTTON} disabled={busy}>
          Find deals <span aria-hidden="true">→</span>
        </button>
      </div>
      {message && (
        <p role="alert" className={`${FIELD_ERROR} text-right`}>
          {message}
        </p>
      )}
    </form>
  );
}

function OptionalDetails({
  ids,
  fields,
  errors,
  setField,
}: {
  ids: ReturnType<typeof useIds>;
  fields: TypedFields;
  errors: SearchErrors;
  setField: (name: keyof TypedFields, value: string) => void;
}) {
  return (
    <fieldset>
      <legend className={LABEL}>
        Optional details{" "}
        <span className="font-normal text-muted">— leave blank for any</span>
      </legend>
      <div className="mt-2 grid gap-4 sm:grid-cols-3">
        <TextField
          id={ids.budget}
          label="Max budget"
          value={fields.budget}
          error={errors.budget}
          inputMode="decimal"
          prefix="$"
          onChange={(v) => setField("budget", v)}
        />
        <TextField
          id={ids.brand}
          label="Brand"
          value={fields.brand}
          placeholder="Any brand"
          onChange={(v) => setField("brand", v)}
        />
        <TextField
          id={ids.size}
          label="Size"
          value={fields.size}
          placeholder="Any size"
          onChange={(v) => setField("size", v)}
        />
      </div>
      <div className="mt-4">
        <TextField
          id={ids.color}
          label="Color"
          value={fields.color}
          placeholder="Any color"
          onChange={(v) => setField("color", v)}
        />
      </div>
    </fieldset>
  );
}

function TextField(props: {
  id: string;
  label: string;
  value: string;
  error?: string;
  placeholder?: string;
  inputMode?: "decimal";
  prefix?: string;
  onChange: (value: string) => void;
}) {
  const errorId = `${props.id}-error`;
  return (
    <div>
      <label htmlFor={props.id} className={LABEL}>
        {props.label}
      </label>
      <div className="relative">
        {props.prefix && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 mt-0.75 -translate-y-1/2 text-ink-3"
          >
            {props.prefix}
          </span>
        )}
        <input
          id={props.id}
          className={`${INPUT} ${props.prefix ? "pl-7" : ""}`}
          value={props.value}
          maxLength={props.inputMode ? 12 : 200}
          inputMode={props.inputMode}
          placeholder={props.placeholder}
          aria-invalid={props.error ? true : undefined}
          aria-describedby={props.error ? errorId : undefined}
          onChange={(e) => props.onChange(e.target.value)}
        />
      </div>
      {props.error && (
        <p id={errorId} className={FIELD_ERROR}>
          {props.error}
        </p>
      )}
    </div>
  );
}

function useIds() {
  const base = useId();
  const id = (name: string) => `${base}-${name}`;
  return {
    heading: id("heading"),
    product: id("product"),
    features: id("features"),
    budget: id("budget"),
    brand: id("brand"),
    size: id("size"),
    color: id("color"),
  };
}

// Object URLs hold the photo in memory until revoked; drop each one as soon
// as it is replaced or removed, and on leaving the page.
function usePreviewCleanup(image: PickedImage | null) {
  const current = useRef<string | null>(null);
  useEffect(() => {
    const previous = current.current;
    current.current = image?.previewUrl ?? null;
    if (previous && previous !== current.current) URL.revokeObjectURL(previous);
  }, [image]);
  useEffect(
    () => () => {
      if (current.current) URL.revokeObjectURL(current.current);
    },
    [],
  );
}

function failureMessage(result: Exclude<ExtractResult, { ok: true }>): string {
  switch (result.error) {
    case "invalid":
      return result.message;
    case "needs-product":
      return "We couldn't read that photo. Type a product name to search.";
    case "rate-limited":
      return `Too many searches. Try again in ${waitText(result.retryAfterSeconds)}.`;
    case "unavailable":
      return "We couldn't reach DealPilot. Check your connection and try again.";
  }
}

function waitText(seconds?: number): string {
  if (!seconds) return "a few minutes";
  if (seconds < 60) return `${seconds} seconds`;
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}
