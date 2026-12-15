import { describe, expect, it } from "vitest";
import { budgetNote, parseMonthlyBudget } from "./budget";

describe("parseMonthlyBudget (#53)", () => {
  it.each([
    ["250", 250],
    [" 99.5 ", 99.5],
    ["0", null],
    ["-5", null],
    ["abc", null],
    ["", null],
    [undefined, null],
  ])("ADMIN_MONTHLY_BUDGET_USD=%s reads as %s", (raw, expected) => {
    expect(parseMonthlyBudget(raw)).toBe(expected);
  });
});

describe("budgetNote (#53)", () => {
  it("US-9: shows the budget and how much of it this month has used", () => {
    expect(budgetNote(250, 44.8)).toBe(
      "Budget $250.00 / month · 18% used this month",
    );
  });

  it("says when no budget is set", () => {
    expect(budgetNote(null, 12)).toBe("No monthly budget set");
  });
});
