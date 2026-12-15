// The monthly budget under Estimated cost (#53, DESIGN §4.7). Pure.
import { formatPrice } from "@/lib/format/listing-text";

// ADMIN_MONTHLY_BUDGET_USD: a positive dollar amount, or no budget.
export function parseMonthlyBudget(raw: string | undefined): number | null {
  const text = raw?.trim() ?? "";
  if (!/^\d*\.?\d+$/.test(text)) return null;
  const n = Number(text);
  return n > 0 ? n : null;
}

export function budgetNote(budget: number | null, monthCost: number): string {
  if (budget === null) return "No monthly budget set";
  const used = Math.round((monthCost / budget) * 100);
  return `Budget ${formatPrice(budget)} / month · ${used}% used this month`;
}
