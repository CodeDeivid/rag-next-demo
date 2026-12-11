import { describe, expect, it } from "vitest";
import { checkCase } from "./eval-checks";

const result = { answer: "Up to four days [1].", sources: ["remote.md"], error: null };

describe("checkCase", () => {
  it("passes when every expectation holds", () => {
    expect(checkCase({ source: "remote.md", includes: "four|4", cites: true }, result)).toEqual([]);
  });

  it("names each broken expectation", () => {
    const expectations = { source: "a.md", includes: "ten", excludes: "four", notFound: true };
    expect(checkCase(expectations, result)).toHaveLength(4);
  });

  it("accepts the fixed not-found reply with punctuation", () => {
    const missing = { ...result, answer: "Não encontrei nos documentos." };
    expect(checkCase({ notFound: true }, missing)).toEqual([]);
  });

  it("fails on a stream error", () => {
    expect(checkCase({}, { ...result, error: "boom" })).toEqual(["error: boom"]);
  });
});
