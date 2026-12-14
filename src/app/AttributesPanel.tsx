"use client";

import { useId } from "react";
import {
  DRAFT_FIELDS,
  type Draft,
  chips,
  fromDraft,
} from "@/lib/search-form/attributes";
import type { Extraction } from "@/lib/search-form/extract-client";
import { INPUT, LABEL, TEXT_BUTTON } from "./search-styles";

type Props = {
  extraction: Extraction;
  draft: Draft;
  editing: boolean;
  stale: boolean;
  budget?: number;
  onToggleEdit: () => void;
  onDraftChange: (draft: Draft) => void;
};

// DESIGN.md §4.1: chips from the AI plus the generated query, editable before
// results load (US-1 AC3). Edits live in the draft until Find deals.
export function AttributesPanel(props: Props) {
  const headingId = useId();
  const { extraction, draft, editing, stale } = props;
  return (
    <section
      aria-labelledby={headingId}
      aria-live="polite"
      className="rounded-card border border-primary-tint-border bg-primary-tint p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="text-sm font-semibold text-primary">
          Attributes extracted from image + description
        </h2>
        <button
          type="button"
          className={TEXT_BUTTON}
          onClick={props.onToggleEdit}
        >
          {editing ? "Done editing" : "Edit attributes"}
        </button>
      </div>
      {stale && (
        <p className="mt-1 text-sm font-medium text-deal">
          Out of date: you changed the search. Press Find deals to read it
          again.
        </p>
      )}
      {extraction.source === "fallback" && (
        <p className="mt-1 text-sm text-muted">
          Couldn&apos;t analyze automatically — check these before searching.
        </p>
      )}
      {editing ? (
        <DraftEditor draft={draft} onChange={props.onDraftChange} />
      ) : (
        <ChipList draft={draft} extraction={extraction} budget={props.budget} />
      )}
    </section>
  );
}

function ChipList({
  draft,
  extraction,
  budget,
}: {
  draft: Draft;
  extraction: Extraction;
  budget?: number;
}) {
  const edited = fromDraft(draft);
  const attributes = edited.ok ? edited.attributes : extraction.attributes;
  const queries = edited.ok ? edited.queries : extraction.queries;
  const list = chips({ ...attributes, budget });
  return (
    <>
      {list.length > 0 && (
        <ul
          className="mt-3 flex flex-wrap gap-2"
          aria-label="Extracted attributes"
        >
          {list.map((chip, i) => (
            <li
              key={`${chip.label}-${i}`}
              className="rounded-full border border-primary-tint-border bg-surface px-3 py-1.5 text-sm text-ink-3"
            >
              {chip.label}: <span className="text-ink">{chip.value}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 text-sm text-ink-3">
        Generated {queries.length === 1 ? "query" : "queries"}:{" "}
        {queries.map((q) => (
          <code
            key={q}
            className="mr-1.5 inline-block rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[13px] break-all text-ink"
          >
            {q}
          </code>
        ))}
      </div>
    </>
  );
}

function DraftEditor({
  draft,
  onChange,
}: {
  draft: Draft;
  onChange: (draft: Draft) => void;
}) {
  const id = useId();
  const setQuery = (i: number, value: string) =>
    onChange({
      ...draft,
      queries: draft.queries.map((q, j) => (j === i ? value : q)),
    });
  return (
    <div className="mt-3 grid gap-4 md:grid-cols-2">
      {DRAFT_FIELDS.map(({ key, label }) => (
        <div key={key}>
          <label htmlFor={`${id}-${key}`} className={LABEL}>
            {label}
          </label>
          <input
            id={`${id}-${key}`}
            className={INPUT}
            value={draft[key]}
            maxLength={200}
            onChange={(e) => onChange({ ...draft, [key]: e.target.value })}
          />
        </div>
      ))}
      <div className="md:col-span-2">
        <label htmlFor={`${id}-features`} className={LABEL}>
          Features (one per line)
        </label>
        <textarea
          id={`${id}-features`}
          className={`${INPUT} min-h-24 py-2.5`}
          value={draft.features}
          onChange={(e) => onChange({ ...draft, features: e.target.value })}
        />
      </div>
      <p id={`${id}-queries-hint`} className="text-sm text-muted md:col-span-2">
        DealPilot searches every platform with each query. The first one is
        required; the other two are optional.
      </p>
      {[0, 1, 2].map((i) => (
        <div key={i} className="md:col-span-2">
          <label htmlFor={`${id}-q${i}`} className={LABEL}>
            Search query {i + 1}
          </label>
          <input
            id={`${id}-q${i}`}
            className={`${INPUT} font-mono text-sm`}
            value={draft.queries[i] ?? ""}
            maxLength={200}
            aria-describedby={`${id}-queries-hint`}
            onChange={(e) => setQuery(i, e.target.value)}
          />
        </div>
      ))}
    </div>
  );
}
