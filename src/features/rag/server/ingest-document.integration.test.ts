import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db/client";
import { chunks, documents } from "@/db/schema";
import { chunkText } from "../core/chunk-text";
import { fakeVector } from "./test-embeddings";

const embedTexts = vi.fn(async (texts: string[]) => {
  await new Promise((resolve) => setTimeout(resolve, 100)); // a slow API, like the real one
  return texts.map(fakeVector);
});
vi.mock("./embedding-provider", () => ({ embedTexts, embeddingModelId: () => "test" }));

const { ingestDocument } = await import("./ingest-document");

const sessions: string[] = [];
const newSession = () => {
  const id = crypto.randomUUID();
  sessions.push(id);
  return id;
};
const paragraphs = (...words: string[]) =>
  words.map((w) => `${w} `.repeat(150).trim()).join("\n\n");

afterEach(async () => {
  embedTexts.mockClear();
  for (const id of sessions.splice(0))
    await db.delete(documents).where(eq(documents.sessionId, id));
});

describe("ingestDocument", () => {
  it("embeds only the chunks that changed when a file is uploaded again", async () => {
    const session = newSession();
    const first = await ingestDocument("policy.md", paragraphs("alpha", "beta"), session);
    expect(first.chunksInserted).toBe(first.document.chunkCount);
    const embeddedBefore = embedTexts.mock.calls.flat(2).length;

    const again = await ingestDocument("policy.md", paragraphs("alpha", "beta"), session);
    expect(again.chunksInserted).toBe(0);
    expect(embedTexts.mock.calls.flat(2)).toHaveLength(embeddedBefore);

    // "beta" is replaced by "gamma": the old text must be gone, not kept next to the new one.
    const text = paragraphs("alpha", "gamma");
    const edited = await ingestDocument("policy.md", text, session);
    expect(edited.document.id).toBe(first.document.id);
    expect(edited.chunksInserted).toBeGreaterThan(0);
    expect(edited.document.chunkCount).toBe(new Set(chunkText(text)).size);
  });

  it("does not hold database connections while it waits for the embedding API", async () => {
    // More uploads than the pool has connections (5). Each one used to hold a connection through
    // the transaction and wait for a second one for its rate limit: all of them hung.
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, i) =>
        ingestDocument(`file-${i}.md`, paragraphs(`word${i}`), newSession()),
      ),
    );
    expect(results.every((r) => r.chunksInserted > 0)).toBe(true);
  });

  it("still stores a visitor's document when the embeddings API is down, but not an example", async () => {
    const down = new Error("DEGRADED function cannot be invoked");
    embedTexts.mockRejectedValueOnce(down);
    const { document } = await ingestDocument("down.md", paragraphs("alpha"), newSession());
    const stored = await db.select().from(chunks).where(eq(chunks.documentId, document.id));
    expect(stored.length).toBeGreaterThan(0);
    expect(stored.every((c) => c.embedding === null)).toBe(true);

    embedTexts.mockRejectedValueOnce(down);
    await expect(ingestDocument("example-down.md", paragraphs("alpha"), null)).rejects.toThrow(
      down,
    );
  });
});
