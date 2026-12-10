import { describe, expect, it } from "vitest";
import { chunkHash } from "./chunk-hash";

describe("chunkHash", () => {
  it("is stable for the same text and model", () => {
    expect(chunkHash("text", "model-a")).toBe(chunkHash("text", "model-a"));
  });

  it("changes with the embedding model, so stored vectors get rebuilt", () => {
    expect(chunkHash("text", "model-a")).not.toBe(chunkHash("text", "model-b"));
  });
});
