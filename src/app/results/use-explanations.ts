"use client";

import { useEffect, useState } from "react";
import {
  type ExplainBody,
  type ExplainResponse,
  requestExplanations,
} from "@/lib/explain/explain-client";

// How long the weights and budget must stay still before asking the model
// (docs/plans/18-explanations.md: "after sliders settle").
export const EXPLAIN_DELAY_MS = 1000;

// Returns the model's explanations for exactly this request, or null while
// waiting, after a failure, or once the request changes. Callers memoize
// `body`, so a new object means new weights, budget or listings, and the old
// answer (for the old weights) is never shown.
export function useExplanations(
  body: ExplainBody | null,
): ExplainResponse | null {
  const [answer, setAnswer] = useState<{
    body: ExplainBody;
    data: ExplainResponse;
  } | null>(null);

  useEffect(() => {
    if (!body) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const data = await requestExplanations(body, {
        signal: controller.signal,
      });
      if (data && !controller.signal.aborted) setAnswer({ body, data });
    }, EXPLAIN_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [body]);

  return answer && answer.body === body ? answer.data : null;
}
