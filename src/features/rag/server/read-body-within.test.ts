import { describe, expect, it } from "vitest";
import { readBodyWithin } from "./read-body-within";

// A stream has no Content-Length, like a chunked upload.
const streamed = (...chunks: string[]) =>
  new Request("http://localhost/api", {
    method: "POST",
    duplex: "half",
    body: new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(new TextEncoder().encode(chunk));
        controller.close();
      },
    }),
  } as RequestInit);

describe("readBodyWithin", () => {
  it("joins the chunks of a body that has no Content-Length", async () => {
    const req = streamed("hel", "lo ", "world");
    expect(req.headers.get("content-length")).toBeNull();
    expect(new TextDecoder().decode((await readBodyWithin(req, 100))!)).toBe("hello world");
  });

  it("accepts a body of exactly the limit", async () => {
    expect(await readBodyWithin(streamed("12345"), 5)).toHaveLength(5);
  });

  it("returns null once the bytes pass the limit, even across chunks", async () => {
    expect(await readBodyWithin(streamed("123", "456"), 5)).toBeNull();
  });

  it("returns an empty body when there is none", async () => {
    expect(await readBodyWithin(new Request("http://localhost/api"), 5)).toHaveLength(0);
  });
});
