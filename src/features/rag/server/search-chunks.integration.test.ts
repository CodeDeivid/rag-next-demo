import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db/client";
import { chunks, documents, EMBEDDING_DIMENSIONS } from "@/db/schema";

// The question points at slot 0.
const unit = (...weights: [slot: number, weight: number][]) => {
  const v = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0);
  for (const [slot, weight] of weights) v[slot] = weight;
  return v;
};
const embedTexts = vi.fn(async () => [unit([0, 1])]);
vi.mock("./embedding-provider", () => ({ embedTexts }));

const { searchChunks } = await import("./search-chunks");

const created: string[] = [];
afterEach(async () => {
  await db.delete(documents).where(inArray(documents.id, created.splice(0)));
});

async function addDocument(sessionId: string, vectors: (number[] | null)[], marker = "chunk") {
  const [doc] = await db
    .insert(documents)
    .values({ sessionId, name: `doc-${crypto.randomUUID()}.md` })
    .returning();
  created.push(doc.id);
  await db.insert(chunks).values(
    vectors.map((embedding, chunkIndex) => ({
      documentId: doc.id,
      chunkIndex,
      content: `${marker} ${chunkIndex}`,
      hash: crypto.randomUUID(),
      embedding,
    })),
  );
  return doc;
}

describe("searchChunks", () => {
  it("still finds the session's chunks when other visitors' chunks are all closer to the question", async () => {
    const mine = crypto.randomUUID();
    // 300 chunks of other visitors, all very close to the question...
    await addDocument(
      crypto.randomUUID(),
      Array.from({ length: 300 }, (_, i) => unit([0, 1], [1 + (i % 100), 0.05])),
    );
    // ...and 3 of mine, further away.
    await addDocument(
      mine,
      [unit([0, 1], [500, 1]), unit([0, 1], [501, 1]), unit([0, 1], [502, 1])],
      "mine",
    );

    // The shared example documents may be in the database too, so look only at my own chunks.
    const found = await searchChunks("anything", mine);
    expect(found.filter((c) => c.content.startsWith("mine"))).toHaveLength(3);
  });

  it("never returns another session's chunks", async () => {
    const mine = crypto.randomUUID();
    const other = await addDocument(crypto.randomUUID(), [unit([0, 1])]);
    await addDocument(mine, [unit([0, 1], [7, 1])], "mine");

    const found = await searchChunks("anything", mine);
    const [theirs] = await db
      .select({ id: chunks.id })
      .from(chunks)
      .where(eq(chunks.documentId, other.id));
    expect(found.map((c) => c.id)).not.toContain(theirs.id);
    expect(found.some((c) => c.content.startsWith("mine"))).toBe(true);
  });

  it("falls back to text search, within the session, when the embeddings API is down", async () => {
    embedTexts.mockRejectedValueOnce(new Error("DEGRADED function cannot be invoked"));
    const mine = crypto.randomUUID();
    const other = await addDocument(crypto.randomUUID(), [unit([0, 1])], "zebra girafa");
    await addDocument(mine, [unit([1, 1])], "zebra girafa");

    const found = await searchChunks("zebras e girafas", mine);
    expect(found[0]).toMatchObject({ content: "zebra girafa 0", score: 1 });
    expect(found.map((c) => c.documentId)).not.toContain(other.id);
  });

  it("finds chunks that were uploaded without embeddings", async () => {
    const mine = crypto.randomUUID();
    await addDocument(mine, [null], "zebra girafa");

    const found = await searchChunks("zebra", mine);
    expect(found[0].content).toBe("zebra girafa 0");
  });
});
