import { describe, expect, it } from "vitest";
import { readLimitedJson } from "./limited-json";

const req = (body: string, headers: HeadersInit = {}) =>
  new Request("http://localhost/x", { method: "POST", body, headers });

describe("readLimitedJson", () => {
  it("parses a body within the limit", async () => {
    expect(await readLimitedJson(req('{"a":1}'), 100)).toEqual({
      ok: true,
      json: { a: 1 },
    });
  });

  it("CLAUDE.md A03: refuses by Content-Length before reading, and by length after", async () => {
    expect(
      await readLimitedJson(req("{}", { "content-length": "1000" }), 100),
    ).toEqual({ ok: false, reason: "too-large" });
    expect(await readLimitedJson(req(`"${"é".repeat(60)}"`), 100)).toEqual({
      ok: false,
      reason: "too-large",
    });
  });

  it("reports a body that isn't JSON", async () => {
    expect(await readLimitedJson(req("{oops"), 100)).toEqual({
      ok: false,
      reason: "invalid-json",
    });
  });
});
