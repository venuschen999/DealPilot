import { describe, expect, it } from "vitest";
import { searchRequestSchema } from "./schema";

const parse = (body: unknown) => searchRequestSchema.safeParse(body);

describe("searchRequestSchema", () => {
  it("#14 AC1: accepts 1 to 3 queries and trims them", () => {
    const result = parse({ queries: ["  sony wh-1000xm5 ", "headphones"] });
    expect(result.success && result.data.queries).toEqual([
      "sony wh-1000xm5",
      "headphones",
    ]);
  });

  it.each([
    ["no body fields", {}],
    ["queries not an array", { queries: "headphones" }],
    ["no queries", { queries: [] }],
    ["more than 3 queries", { queries: ["a", "b", "c", "d"] }],
    ["a blank query", { queries: ["   "] }],
    ["a query over 200 characters", { queries: ["x".repeat(201)] }],
    ["a non-string query", { queries: [42] }],
  ])("#14 AC1: rejects %s", (_name, body) => {
    expect(parse(body).success).toBe(false);
  });

  it("#14 AC1: accepts a query of exactly 200 characters", () => {
    expect(parse({ queries: ["x".repeat(200)] }).success).toBe(true);
  });

  it("#21 AC2: recordHistory is optional, defaults to false and must be a boolean", () => {
    const off = parse({ queries: ["a"] });
    expect(off.success && off.data.recordHistory).toBe(false);
    const on = parse({ queries: ["a"], recordHistory: true });
    expect(on.success && on.data.recordHistory).toBe(true);
    expect(parse({ queries: ["a"], recordHistory: "yes" }).success).toBe(false);
  });
});
