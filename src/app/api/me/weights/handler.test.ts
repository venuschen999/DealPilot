import { describe, expect, it, vi } from "vitest";
import type { Weights } from "@/lib/ranking/score";
import { handleSaveWeights, type SaveWeightsDeps } from "./handler";

const W = { price: 70, quality: 20, popularity: 10 };

function patch(body: unknown) {
  return new Request("http://localhost/api/me/weights", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

function deps(userId: string | null = "user-1") {
  const saveWeights = vi.fn(async (_userId: string, _w: Weights) => {});
  const d: SaveWeightsDeps = { getUserId: async () => userId, saveWeights };
  return { d, saveWeights };
}

describe("PATCH /api/me/weights (#21)", () => {
  it("#21 AC3: returns 401 { error } without a session and saves nothing", async () => {
    const { d, saveWeights } = deps(null);
    const res = await handleSaveWeights(patch(W), d);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: "Sign in to save your weights",
    });
    expect(saveWeights).not.toHaveBeenCalled();
  });

  it("#21 AC1: saves the weights for the session user and returns them", async () => {
    const { d, saveWeights } = deps("user-1");
    const res = await handleSaveWeights(patch(W), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ weights: W });
    expect(saveWeights).toHaveBeenCalledExactlyOnceWith("user-1", W);
  });

  it("#21 AC3: ignores a user id in the body; only the session decides whose weights change", async () => {
    const { d, saveWeights } = deps("user-1");
    const res = await handleSaveWeights(patch({ ...W, userId: "user-2" }), d);
    // Extra keys are rejected outright, so a forged id can't slip through.
    expect(res.status).toBe(400);
    expect(saveWeights).not.toHaveBeenCalled();
  });

  it("#21 AC1: returns 400 { error } for invalid weights or a non-JSON body", async () => {
    for (const body of [
      { price: 120, quality: 20, popularity: 10 },
      { price: 70, quality: 20 },
      "not json",
    ]) {
      const { d, saveWeights } = deps();
      const res = await handleSaveWeights(patch(body), d);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: expect.stringMatching(/./),
      });
      expect(saveWeights).not.toHaveBeenCalled();
    }
  });

  it("#21 AC1: returns 500 { error } when the database write fails", async () => {
    const d: SaveWeightsDeps = {
      getUserId: async () => "user-1",
      saveWeights: async () => {
        throw new Error("db down");
      },
    };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const res = await handleSaveWeights(patch(W), d);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: "Could not save your weights. Try again.",
    });
    warn.mockRestore();
  });
});
