import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";

// The locale routing is not under test here, and next-intl cannot resolve `next/server` outside Next.
vi.mock("next-intl/middleware", () => ({ default: () => () => NextResponse.next() }));

const { proxy } = await import("./proxy");

const post = (origin: string | null) =>
  proxy(
    new NextRequest("http://localhost:3000/api/feedback", {
      method: "POST",
      headers: { host: "localhost:3000", ...(origin === null ? {} : { origin }) },
    }),
  );

describe("proxy origin check", () => {
  it("refuses a POST whose Origin is not a URL instead of throwing", async () => {
    const response = post("null");
    expect(response.status).toBe(403);
    expect((await response.json()).code).toBe("forbidden_origin");
  });

  it("refuses a POST from another host", () => {
    expect(post("https://evil.example").status).toBe(403);
  });

  it("lets a POST from the same host through", () => {
    expect(post("http://localhost:3000").status).toBe(200);
  });

  it("lets a POST without Origin through (same-origin fetches and tools)", () => {
    expect(post(null).status).toBe(200);
  });
});
