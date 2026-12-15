"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
import {
  SELECTABLE_PLATFORMS,
  type SelectablePlatform,
} from "@/lib/search/platforms";
import type { InitialSearch } from "@/lib/search-form/initial";
import type { PickedImage } from "./ImagePicker";

export type Phase =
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
export function useSearchFlow(
  prepareImage: (file: File) => Promise<Blob>,
  initial?: InitialSearch,
) {
  const router = useRouter();
  const [fields, setFields] = useState<TypedFields>(
    initial?.fields ?? EMPTY_FIELDS,
  );
  const [image, setImage] = useState<PickedImage | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [errors, setErrors] = useState<SearchErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  // #43: which platforms Results shows. Not part of what the model reads, so
  // changing them never marks the extracted attributes out of date.
  const [platforms, setPlatforms] = useState<readonly SelectablePlatform[]>(
    initial?.platforms ?? SELECTABLE_PLATFORMS,
  );
  const [platformError, setPlatformError] = useState<string | null>(null);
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

  const togglePlatform = (platform: SelectablePlatform) => {
    setPlatformError(null);
    setPlatforms((current) =>
      SELECTABLE_PLATFORMS.filter((p) =>
        p === platform ? !current.includes(p) : current.includes(p),
      ),
    );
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
    router.push(
      resultsHrefFor({
        ...edited,
        budget,
        platforms,
        typedText: fields.product,
      }),
    );
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const found = validateSearch({ ...fields, hasImage: image !== null });
    setErrors(found);
    const noPlatform = platforms.length === 0;
    setPlatformError(noPlatform ? "Choose at least one platform." : null);
    if (found.product || found.budget || imageError || noPlatform) return;
    if (phase.kind === "ready" && !phase.stale) goToResults(phase);
    else void extract();
  }

  const clearProductError = () =>
    setErrors((x) => ({ ...x, product: undefined }));
  const toggleEdit = () =>
    setPhase((p) => (p.kind === "ready" ? { ...p, editing: !p.editing } : p));
  const setDraft = (draft: Draft) =>
    setPhase((p) => (p.kind === "ready" ? { ...p, draft } : p));

  return {
    fields,
    image,
    imageError,
    errors,
    message,
    phase,
    busy: phase.kind === "extracting",
    platforms,
    platformError,
    togglePlatform,
    setField,
    clearProductError,
    pickImage,
    removeImage,
    toggleEdit,
    setDraft,
    onSubmit,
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
