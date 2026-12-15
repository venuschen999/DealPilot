// Side-by-side review of a flagged match (#24, DESIGN §4.9). Listings carry
// only brand as a structured attribute, so the rest are looked for in the
// title. A template sentence summarizes; no model call. Pure.
import type { Listing } from "@/lib/sources/types";

export type AttributeResult = "MATCH" | "MISMATCH";
export type AttributeRow = {
  label: string;
  searched: string;
  fromListing: string;
  result: AttributeResult;
};

const TEXT_ATTRIBUTES = [
  ["category", "Category"],
  ["brand", "Brand"],
  ["color", "Color"],
  ["size", "Size"],
  ["connectivity", "Connectivity"],
  ["useCase", "Use case"],
] as const;

const IN_TITLE = "In listing title";
const NOT_IN_TITLE = "Not in listing title";

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Whole words only, so size "M" doesn't match "Premium" nor "Red" "Infrared".
function inTitle(title: string, term: string): boolean {
  const pattern = new RegExp(
    `(^|[^a-z0-9])${escapeRegExp(normalize(term))}($|[^a-z0-9])`,
  );
  return pattern.test(normalize(title));
}

function titleRow(
  label: string,
  searched: string,
  title: string,
): AttributeRow {
  const found = inTitle(title, searched);
  return {
    label,
    searched,
    fromListing: found ? IN_TITLE : NOT_IN_TITLE,
    result: found ? "MATCH" : "MISMATCH",
  };
}

function brandRow(searched: string, listing: Listing): AttributeRow {
  if (!listing.brand) return titleRow("Brand", searched, listing.title);
  const same = normalize(listing.brand) === normalize(searched);
  return {
    label: "Brand",
    searched,
    fromListing: listing.brand,
    result: same ? "MATCH" : "MISMATCH",
  };
}

// Attributes are stored JSON from the report; anything unexpected is skipped.
export function compareAttributes(
  attributes: Record<string, unknown>,
  listing: Listing,
): AttributeRow[] {
  const text = (key: string) => {
    const v = attributes[key];
    return typeof v === "string" && v.trim() ? v : null;
  };
  const rows: AttributeRow[] = [];
  for (const [key, label] of TEXT_ATTRIBUTES) {
    const searched = text(key);
    if (!searched) continue;
    rows.push(
      key === "brand"
        ? brandRow(searched, listing)
        : titleRow(label, searched, listing.title),
    );
  }
  const features = Array.isArray(attributes.features)
    ? attributes.features
    : [];
  for (const f of features) {
    if (typeof f === "string" && f.trim()) {
      rows.push(titleRow("Feature", f, listing.title));
    }
  }
  return rows;
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function mismatchSummary(rows: readonly AttributeRow[]): string {
  if (rows.length === 0) {
    return "The search had no attributes to compare; judge from the title.";
  }
  const missing = [
    ...new Set(rows.filter((r) => r.result === "MISMATCH").map((r) => r.label)),
  ];
  if (missing.length === 0)
    return "Every searched attribute appears in the listing.";
  const verb = missing.length === 1 ? "doesn't" : "don't";
  return `${joinNames(missing)} from the search ${verb} appear in the listing.`;
}

// Reporter emails are personal data: the admin sees enough to tell reports
// apart, not the address.
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at < 1 || at === email.length - 1) return "•••";
  return `${email[0]}•••${email.slice(at)}`;
}

export type ReviewComparison = { rows: AttributeRow[]; summary: string };

// Shared by the review page and GET /api/admin/flags/:id.
export function reviewComparison(review: {
  attributes: Record<string, unknown>;
  listing: Listing | null;
}): ReviewComparison {
  if (!review.listing) {
    return {
      rows: [],
      summary: "The listing snapshot can't be shown, so nothing was compared.",
    };
  }
  const rows = compareAttributes(review.attributes, review.listing);
  return { rows, summary: mismatchSummary(rows) };
}
