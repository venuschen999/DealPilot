"use client";

import Image from "next/image";
import { useId, useRef } from "react";
import { ImageIcon } from "@/components/icons";
import {
  FIELD_ERROR,
  LABEL,
  SECONDARY_BUTTON,
  TEXT_BUTTON,
} from "./search-styles";

export type PickedImage = { file: File; previewUrl: string };

type Props = {
  image: PickedImage | null;
  error: string | null;
  onPick: (file: File) => void;
  onRemove: () => void;
};

// A real file input behind a visible label, so it works by keyboard, by
// tapping on a phone, and by dropping a file onto the box.
export function ImagePicker({ image, error, onPick, onRemove }: Props) {
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const input = useRef<HTMLInputElement>(null);
  const describedBy = error ? `${hintId} ${errorId}` : hintId;

  return (
    <div>
      <label htmlFor={inputId} className={LABEL}>
        Or upload a product image
      </label>
      <div
        className="relative mt-1.5 flex items-center gap-4 rounded-card border border-dashed border-border-strong bg-bg p-4 focus-within:outline-2 focus-within:outline-primary"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const file = e.dataTransfer.files[0];
          if (file) onPick(file);
        }}
      >
        <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-control bg-row-divider text-muted">
          {image ? (
            // A local blob: URL, so there is nothing for the optimizer to fetch.
            <Image
              src={image.previewUrl}
              alt={`Preview of ${image.file.name}`}
              width={96}
              height={96}
              unoptimized
              className="size-full object-cover"
            />
          ) : (
            <ImageIcon />
          )}
        </div>
        <div className="min-w-0 flex-1">
          {image && (
            <p className="truncate font-semibold text-ink">{image.file.name}</p>
          )}
          <p id={hintId} className="text-sm text-muted">
            JPG, PNG or WEBP up to 10 MB
          </p>
          <input
            ref={input}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
            className={
              image
                ? "sr-only"
                : "mt-2 block w-full text-sm text-ink-3 file:mr-3 file:min-h-11 file:rounded-control file:border file:border-border-strong file:bg-surface file:px-4 file:font-semibold file:text-ink"
            }
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onPick(file);
              e.target.value = ""; // picking the same file again still fires
            }}
          />
          {image && (
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                className={SECONDARY_BUTTON}
                onClick={() => input.current?.click()}
              >
                Replace
              </button>
              <button type="button" className={TEXT_BUTTON} onClick={onRemove}>
                Remove
              </button>
            </div>
          )}
        </div>
      </div>
      {error && (
        <p id={errorId} role="alert" className={FIELD_ERROR}>
          {error}
        </p>
      )}
    </div>
  );
}
