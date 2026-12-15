import { describe, expect, it, vi } from "vitest";
import { requestExtraction } from "./extract-client";

const EXTRACTION = {
  attributes: {
    category: "Over-ear headphones",
    color: "Black",
    budget: 200,
    features: ["Active noise cancelling"],
  },
  queries: ["over-ear wireless ANC headphones black"],
  source: "model",
};

function reply(status: number, body: unknown, headers: HeadersInit = {}) {
  return vi.fn<typeof fetch>(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json", ...headers },
      }),
  );
}

const FIELDS = {
  product: "Over-ear headphones",
  features: "",
  budget: "200",
  brand: "",
  size: "",
  color: "Black",
};

describe("requestExtraction", () => {
  it("US-1 AC3: posts the typed fields and photo as multipart form data", async () => {
    const fetchImpl = reply(200, EXTRACTION);
    const image = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], {
      type: "image/jpeg",
    });
    await requestExtraction({ fields: FIELDS, image }, { fetchImpl });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("/api/extract");
    expect(init?.method).toBe("POST");
    const body = init?.body as FormData;
    expect(body.get("product")).toBe("Over-ear headphones");
    expect(body.get("color")).toBe("Black");
    expect(body.get("budget")).toBe("200");
    expect(body.has("brand")).toBe(false); // blank means "any"
    expect(body.get("image")).toBeInstanceOf(Blob);
  });

  it("US-1 AC3: returns the validated extraction", async () => {
    const result = await requestExtraction(
      { fields: FIELDS },
      { fetchImpl: reply(200, EXTRACTION) },
    );
    expect(result).toEqual({ ok: true, data: EXTRACTION });
  });

  it("#16 AC3: a malformed 200 response counts as unavailable", async () => {
    const result = await requestExtraction(
      { fields: FIELDS },
      { fetchImpl: reply(200, { ...EXTRACTION, queries: [] }) },
    );
    expect(result).toEqual({ ok: false, error: "unavailable" });
  });

  it("#16 AC2: a 400 passes the server's message through for an inline error", async () => {
    const result = await requestExtraction(
      { fields: FIELDS },
      { fetchImpl: reply(400, { error: "Images must be JPG, PNG or WEBP" }) },
    );
    expect(result).toEqual({
      ok: false,
      error: "invalid",
      message: "Images must be JPG, PNG or WEBP",
    });
  });

  it("#16 AC3: a 422 asks for a product name", async () => {
    const result = await requestExtraction(
      { fields: FIELDS },
      { fetchImpl: reply(422, { error: "x" }) },
    );
    expect(result).toEqual({ ok: false, error: "needs-product" });
  });

  it("#16 AC3: a 429 reports the wait from Retry-After", async () => {
    const result = await requestExtraction(
      { fields: FIELDS },
      { fetchImpl: reply(429, { error: "x" }, { "retry-after": "120" }) },
    );
    expect(result).toEqual({
      ok: false,
      error: "rate-limited",
      retryAfterSeconds: 120,
    });
  });

  it("#16 AC3: a network failure or server error is unavailable", async () => {
    const down = vi.fn<typeof fetch>(async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(
      await requestExtraction({ fields: FIELDS }, { fetchImpl: down }),
    ).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(
      await requestExtraction(
        { fields: FIELDS },
        { fetchImpl: reply(500, {}) },
      ),
    ).toEqual({ ok: false, error: "unavailable" });
  });
});
