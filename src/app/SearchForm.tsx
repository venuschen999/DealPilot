"use client";

import { useId } from "react";
import type { TypedFields } from "@/lib/search-form/extract-client";
import type { InitialSearch } from "@/lib/search-form/initial";
import type { SearchErrors } from "@/lib/search-form/validate";
import { AttributesPanel } from "./AttributesPanel";
import { ImagePicker } from "./ImagePicker";
import { PlatformPicker } from "./PlatformPicker";
import { prepareUpload } from "./prepare-upload";
import { FIELD_ERROR, INPUT, LABEL } from "./search-styles";
import { PRIMARY_BUTTON } from "./results/styles";
import { useSearchFlow } from "./use-search-flow";

type Props = {
  // Injected in tests: jsdom has no canvas to shrink photos with.
  prepareImage?: (file: File) => Promise<Blob>;
  // #50: Refine search reopens the form with the current search.
  initial?: InitialSearch;
};

// DESIGN.md §4.1 search card. State and the two-press flow live in
// useSearchFlow; this component only renders.
export function SearchForm({ prepareImage = prepareUpload, initial }: Props) {
  const ids = useIds();
  const flow = useSearchFlow(prepareImage, initial);
  const { fields, errors, phase, setField } = flow;
  return (
    <form
      noValidate
      onSubmit={flow.onSubmit}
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
              flow.clearProductError();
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
          image={flow.image}
          error={flow.imageError}
          onPick={flow.pickImage}
          onRemove={flow.removeImage}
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
            onToggleEdit={flow.toggleEdit}
            onDraftChange={flow.setDraft}
          />
        </div>
      )}
      <div className="mt-6 flex flex-wrap items-end justify-end gap-4">
        <div className="mr-auto">
          <PlatformPicker
            selected={flow.platforms}
            error={flow.platformError}
            onToggle={flow.togglePlatform}
          />
        </div>
        <p role="status" className="text-sm text-muted">
          {flow.busy ? "Reading your item…" : ""}
        </p>
        <button
          type="submit"
          className={`${PRIMARY_BUTTON} gap-2`}
          disabled={flow.busy}
        >
          Find deals <span aria-hidden="true">→</span>
        </button>
      </div>
      {flow.message && (
        <p role="alert" className={`${FIELD_ERROR} text-right`}>
          {flow.message}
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
