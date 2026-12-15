import Anthropic from "@anthropic-ai/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import { anthropicClient } from "./client";

afterEach(() => vi.unstubAllEnvs());

describe("anthropicClient", () => {
  it("CLAUDE.md A02: returns null without ANTHROPIC_API_KEY, so routes fall back", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(anthropicClient()).toBeNull();
  });

  it("builds a client from the server environment", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key-not-real");
    expect(anthropicClient()).toBeInstanceOf(Anthropic);
  });
});
