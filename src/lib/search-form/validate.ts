import { MAX_IMAGE_BYTES } from "@/lib/ai/image";

// Mirrors POST /api/extract (#15) so shoppers see problems before uploading;
// the server re-checks everything, including the image's actual bytes.
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_BUDGET = 100_000;
const DECIMAL = /^\d*\.?\d+$|^\d+\.$/;

export type SearchErrors = { product?: string; budget?: string };

export function validateSearch(input: {
  product: string;
  hasImage: boolean;
  budget: string;
}): SearchErrors {
  const errors: SearchErrors = {};
  if (input.product.trim() === "" && !input.hasImage) {
    errors.product = "Enter a product name or upload a photo.";
  }
  const budget = input.budget.trim();
  if (budget !== "" && !isBudget(budget)) {
    errors.budget = "Enter a budget in dollars, like 200.";
  }
  return errors;
}

function isBudget(text: string): boolean {
  if (!DECIMAL.test(text)) return false;
  const n = Number(text);
  return n > 0 && n <= MAX_BUDGET;
}

export function checkImageFile(file: {
  type: string;
  size: number;
}): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return "Use a JPG, PNG or WEBP image.";
  }
  if (file.size === 0) return "That image is empty. Choose another file.";
  if (file.size > MAX_IMAGE_BYTES) return "Images must be 10 MB or smaller.";
  return null;
}
