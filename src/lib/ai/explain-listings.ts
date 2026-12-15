import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { selectForCompare, type CompareColumn } from "@/lib/compare/select";
import { checkBulletText, checkCardText } from "@/lib/explain/check";
import { cardFacts, type CardFacts } from "@/lib/explain/facts";
import {
  compareSummary,
  type CompareSummary,
  type SummaryBullet,
} from "@/lib/explain/summary";
import { cardTemplate } from "@/lib/explain/templates";
import { platformLabel } from "@/lib/format/listing-text";
import { weightShares } from "@/lib/ranking/presets";
import { rankListings, type RankedListing } from "@/lib/ranking/rank";
import type { Weights } from "@/lib/ranking/score";
import type { Listing } from "@/lib/sources/types";
import {
  EXPLAIN_SYSTEM,
  explainUserText,
  type ExplainPrompt,
} from "./explain-prompt";

export const EXPLAIN_MODEL = "claude-opus-5-5";
const ATTEMPTS = 2; // PRD: one retry, then the fallback

export type ExplainRequest = {
  listings: Listing[];
  weights: Weights;
  budget?: number;
  explainIds: string[];
  compareIds?: string[];
};
type Source = "model" | "template";
export type ExplainedCard = { id: string; text: string; source: Source };
export type ExplainedBullet = SummaryBullet & { source: Source };
export type ExplainedSummary = Record<keyof CompareSummary, ExplainedBullet>;
export type ExplainResult = {
  cards: ExplainedCard[];
  summary: ExplainedSummary | null;
  source: "model" | "fallback";
};

// No length limits here: the output format may not support them, and the
// check rejects overlong text card by card instead.
const modelOutputSchema = z.object({
  cards: z.array(z.object({ id: z.string(), text: z.string() })),
  summary: z
    .object({
      bestOverall: z.string(),
      bestPrice: z.string(),
      bestQuality: z.string(),
    })
    .nullable(),
});
type ModelOutput = z.infer<typeof modelOutputSchema>;

type Plan = {
  weights: Weights;
  cards: { listing: RankedListing; facts: CardFacts; template: string }[];
  columns: CompareColumn[];
  summary: CompareSummary | null;
};

// Server-only. Scores always come from rankListings here, never from the
// client or the model (CLAUDE.md: the model never computes scores).
export async function explainListings(
  request: ExplainRequest,
  client: Anthropic | null,
): Promise<ExplainResult> {
  const plan = planExplanations(request);
  const output =
    client && (plan.cards.length > 0 || plan.summary)
      ? await callWithRetry(promptFor(plan, request.listings), client)
      : null;
  return merge(plan, output);
}

function planExplanations(request: ExplainRequest): Plan {
  const { listings, weights, budget, explainIds, compareIds = [] } = request;
  const wanted = new Set(explainIds);
  const cards = rankListings(listings, { weights, budget })
    .ranked.filter((l) => wanted.has(l.id))
    .map((listing) => {
      const facts = cardFacts(listing.factors, weights);
      return { listing, facts, template: cardTemplate(listing, facts) };
    });
  const columns = selectForCompare(listings, compareIds, { weights, budget });
  const summary = columns.length >= 2 ? compareSummary(columns) : null;
  return { weights, cards, columns, summary };
}

function promptFor(plan: Plan, listings: Listing[]): ExplainPrompt {
  const ids = new Set([
    ...plan.cards.map((c) => c.listing.id),
    ...plan.columns.map((c) => c.listing.id),
  ]);
  const summary = plan.summary;
  return {
    weightShares: weightShares(plan.weights),
    cards: plan.cards.map(({ listing, facts, template }) => ({
      id: listing.id,
      rank: listing.rank,
      dealScore: listing.dealScore,
      topFactors: facts.top,
      tradeOff: facts.tradeOff,
      template,
    })),
    summary: summary && summaryPrompt(summary),
    listings: listings
      .filter((l) => ids.has(l.id))
      .map((l) => ({
        id: l.id,
        title: l.title,
        store: platformLabel(l.platform, l.storeName),
        price: l.price,
        rating: l.rating,
        reviewCount: l.reviewCount,
        shipping: l.shipping,
        returnDays: l.returnDays,
        matchType: l.matchType,
      })),
  };
}

function summaryPrompt(summary: CompareSummary): ExplainPrompt["summary"] {
  const entry = (b: SummaryBullet) => ({
    id: b.listingId ?? "",
    template: b.reason,
  });
  return {
    bestOverall: entry(summary.bestOverall),
    bestPrice: entry(summary.bestPrice),
    bestQuality: entry(summary.bestQuality),
  };
}

function merge(plan: Plan, output: ModelOutput | null): ExplainResult {
  const modelText = new Map(output?.cards.map((c) => [c.id, c.text]));
  const cards = plan.cards.map(
    ({ listing, facts, template }): ExplainedCard => {
      const text = modelText.get(listing.id);
      return text !== undefined &&
        checkCardText(text, listing, facts, plan.weights)
        ? { id: listing.id, text, source: "model" }
        : { id: listing.id, text: template, source: "template" };
    },
  );
  const summary =
    plan.summary && mergeSummary(plan.summary, plan.columns, output?.summary);
  return { cards, summary, source: output ? "model" : "fallback" };
}

function mergeSummary(
  summary: CompareSummary,
  columns: CompareColumn[],
  model: ModelOutput["summary"] | undefined,
): ExplainedSummary {
  const pick = (topic: keyof CompareSummary): ExplainedBullet => {
    const bullet = summary[topic];
    const reason = model?.[topic];
    const column = columns.find((c) => c.listing.id === bullet.listingId);
    const passes =
      reason !== undefined &&
      column !== undefined &&
      checkBulletText(reason, { ...column.listing, rank: column.rank }, topic);
    return passes
      ? { ...bullet, reason, source: "model" }
      : { ...bullet, source: "template" };
  };
  return {
    bestOverall: pick("bestOverall"),
    bestPrice: pick("bestPrice"),
    bestQuality: pick("bestQuality"),
  };
}

async function callWithRetry(
  prompt: ExplainPrompt,
  client: Anthropic,
): Promise<ModelOutput | null> {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    try {
      const output = await callModel(prompt, client);
      if (output) return output;
      console.warn(`explain: unusable model output (attempt ${attempt})`);
    } catch (error) {
      // The SDK already retried transport and 5xx errors.
      if (error instanceof Anthropic.APIError) {
        console.warn(`explain: API error ${error.status ?? ""}`.trim());
        return null;
      }
      console.warn(`explain: unparseable model output (attempt ${attempt})`);
    }
  }
  return null;
}

async function callModel(
  prompt: ExplainPrompt,
  client: Anthropic,
): Promise<ModelOutput | null> {
  const response = await client.beta.messages.parse({
    model: EXPLAIN_MODEL,
    max_tokens: 4000,
    thinking: { type: "adaptive" },
    output_config: {
      effort: "low",
      format: betaZodOutputFormat(modelOutputSchema),
    },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: EXPLAIN_SYSTEM,
    messages: [{ role: "user", content: explainUserText(prompt) }],
  });
  if (response.stop_reason !== "end_turn") return null;
  const parsed = modelOutputSchema.safeParse(response.parsed_output);
  return parsed.success ? parsed.data : null;
}
