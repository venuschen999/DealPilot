"use client";

import { useId } from "react";
import {
  activePresetId,
  WEIGHT_PRESETS,
  weightShares,
} from "@/lib/ranking/presets";
import type { Weights } from "@/lib/ranking/score";
import { formatPrice } from "@/lib/format/listing-text";
import { PANEL } from "./styles";

const SLIDERS = [
  { key: "price", label: "Price", hint: "Lower price scores higher" },
  {
    key: "quality",
    label: "Quality",
    hint: "Average rating (4.0★ and below scores 0)",
  },
  {
    key: "popularity",
    label: "Popularity",
    hint: "Number of reviews (10,000+ scores full marks)",
  },
] as const;

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

type SaveProps = { save: () => void; saving: boolean; message: string };

type Props = {
  weights: Weights;
  onWeight: (key: keyof Weights, value: number) => void;
  onPreset: (weights: Weights) => void;
  budget: BudgetProps;
  // Signed-in shoppers only (#21); guests get no save control.
  save?: SaveProps;
};

export function PrioritiesPanel({
  weights,
  onWeight,
  onPreset,
  budget,
  save,
}: Props) {
  const shares = weightShares(weights);
  const pressed = activePresetId(weights);
  const allZero = weights.price + weights.quality + weights.popularity === 0;
  return (
    <aside
      aria-labelledby="priorities-heading"
      className={`${PANEL} w-full p-5 md:w-[300px]`}
    >
      <h2 id="priorities-heading" className="font-display text-lg font-bold">
        Your priorities
      </h2>
      <p className="mt-1 text-sm text-muted">
        Rankings update as the weights change.
      </p>

      <div role="group" aria-labelledby="presets-label" className="mt-5">
        <p
          id="presets-label"
          className="text-xs font-semibold tracking-wider text-ink-3 uppercase"
        >
          Presets
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {WEIGHT_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={pressed === p.id}
              onClick={() => onPreset(p.weights)}
              className={`min-h-11 rounded-full border px-4 text-sm font-medium ${FOCUS} ${
                pressed === p.id
                  ? "border-primary bg-primary text-white"
                  : "border-border-strong bg-surface text-ink hover:border-ink-3"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {SLIDERS.map((s) => (
        <WeightSlider
          key={s.key}
          label={s.label}
          hint={s.hint}
          value={weights[s.key]}
          share={shares[s.key]}
          onChange={(v) => onWeight(s.key, v)}
        />
      ))}
      {allZero && (
        <p className="mt-3 text-sm text-muted">
          All weights are 0: listings are ordered by price, then reviews.
        </p>
      )}
      {save && <SaveDefault {...save} />}

      <BudgetControl {...budget} />
    </aside>
  );
}

function WeightSlider({
  label,
  hint,
  value,
  share,
  onChange,
}: {
  label: string;
  hint: string;
  value: number;
  share: number;
  onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div className="mt-5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <span className="text-sm text-muted tabular-nums">{`${share}% of score`}</span>
      </div>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        aria-valuetext={`${value}, ${share}% of score`}
        aria-describedby={`${id}-hint`}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`mt-2 h-11 w-full accent-primary ${FOCUS}`}
      />
      <p id={`${id}-hint`} className="text-sm text-muted">
        {hint}
      </p>
    </div>
  );
}

// US-4 AC3: one explicit save; slider moves never call the network (AC1).
function SaveDefault({ save, saving, message }: SaveProps) {
  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={save}
        disabled={saving}
        className={`min-h-11 w-full rounded-control border border-border-strong bg-surface px-4 text-sm font-semibold text-ink hover:border-ink-3 disabled:opacity-60 ${FOCUS}`}
      >
        Save as my default
      </button>
      <p role="status" className="mt-2 min-h-5 text-sm text-muted">
        {message}
      </p>
    </div>
  );
}

type BudgetProps = {
  text: string;
  value: number | undefined;
  invalid: boolean;
  min: number;
  max: number;
  onChange: (text: string) => void;
};

function BudgetControl({
  text,
  value,
  invalid,
  min,
  max,
  onChange,
}: BudgetProps) {
  return (
    <div className="mt-5 border-t border-border pt-5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="budget-range" className="font-semibold">
          Max budget
        </label>
        <div className="flex items-center gap-1">
          <span aria-hidden="true" className="text-muted">
            $
          </span>
          <label htmlFor="budget-input" className="sr-only">
            Max budget in dollars
          </label>
          <input
            id="budget-input"
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            placeholder="No limit"
            value={text}
            aria-invalid={invalid}
            aria-describedby={invalid ? "budget-error" : undefined}
            onChange={(e) => onChange(e.target.value)}
            className={`min-h-11 w-28 rounded-control border border-border-strong px-3 text-right tabular-nums ${FOCUS}`}
          />
        </div>
      </div>
      {/* With no budget the thumb rests at the top, which includes every listing. */}
      <input
        id="budget-range"
        type="range"
        min={min}
        max={max}
        step={10}
        value={value ?? max}
        aria-valuetext={value === undefined ? "No limit" : formatPrice(value)}
        onChange={(e) => onChange(e.target.value)}
        className={`mt-3 h-11 w-full accent-primary ${FOCUS}`}
      />
      <div className="flex justify-between text-sm text-muted">
        <span>{formatPrice(min)}</span>
        <span>{formatPrice(max)}</span>
      </div>
      {invalid && (
        <p id="budget-error" className="mt-2 text-sm text-deal">
          Enter a dollar amount of 0 or more, like 150.
        </p>
      )}
    </div>
  );
}
