"use client";

import { useState } from "react";
import type { Weights } from "@/lib/ranking/score";

export type SaveOutcome = "saved" | "signed-out" | "failed";

// Browser side of PATCH /api/me/weights (#21). The server takes the user from
// the session; the body is only the weights.
export async function saveDefaultWeights(
  weights: Weights,
  fetchImpl: typeof fetch = fetch,
): Promise<SaveOutcome> {
  try {
    const res = await fetchImpl("/api/me/weights", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(weights),
    });
    if (res.status === 401) return "signed-out";
    return res.ok ? "saved" : "failed";
  } catch {
    return "failed";
  }
}

const MESSAGES: Record<SaveOutcome, string> = {
  saved: "Saved as your default.",
  "signed-out": "Sign in again to save your weights.",
  failed: "Couldn't save your weights. Try again.",
};

// The message belongs to the weights it was for: once a slider or preset
// changes them it no longer applies, so it disappears with no effect needed.
export function useSaveWeights(weights: Weights) {
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{
    outcome: SaveOutcome;
    for: Weights;
  } | null>(null);

  const save = async () => {
    setSaving(true);
    const outcome = await saveDefaultWeights(weights);
    setResult({ outcome, for: weights });
    setSaving(false);
  };

  const message =
    result && result.for === weights ? MESSAGES[result.outcome] : "";
  return { save, saving, message };
}
