import { beforeEach, describe, expect, it, vi } from "vitest";

// The mocked insert behaves like the real upsert: it returns the running count for each key.
const counts = new Map<string, number>();
vi.mock("@/db/client", () => ({
  db: {
    insert: () => ({
      values: ({ key }: { key: string }) => ({
        onConflictDoUpdate: () => ({
          returning: async () => {
            counts.set(key, (counts.get(key) ?? 0) + 1);
            return [{ count: counts.get(key) }];
          },
        }),
      }),
    }),
    delete: () => ({ where: async () => undefined }),
  },
}));

const { consumeRateLimit, consumeRateLimits, RateLimitedError } = await import("./rate-limit");

beforeEach(() => counts.clear());

describe("consumeRateLimit", () => {
  it("allows exactly `limit` calls and rejects the next one", async () => {
    await consumeRateLimit("k", 2, 60);
    await consumeRateLimit("k", 2, 60);
    await expect(consumeRateLimit("k", 2, 60)).rejects.toBeInstanceOf(RateLimitedError);
  });
});

describe("consumeRateLimits", () => {
  it("stops at the first limit that is exceeded and does not touch the later ones", async () => {
    await consumeRateLimit("a", 1, 60);
    await expect(
      consumeRateLimits([
        ["a", { limit: 1, windowSeconds: 60 }],
        ["b", { limit: 1, windowSeconds: 60 }],
      ]),
    ).rejects.toBeInstanceOf(RateLimitedError);
    expect(counts.has("b")).toBe(false);
  });

  it("counts every key when all of them pass", async () => {
    await consumeRateLimits([
      ["a", { limit: 5, windowSeconds: 60 }],
      ["b", { limit: 5, windowSeconds: 60 }],
    ]);
    expect([counts.get("a"), counts.get("b")]).toEqual([1, 1]);
  });
});
