import { cosineDistance, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { chunks, documents } from "@/db/schema";
import type { RetrievedChunk } from "../types";
import { embedTexts } from "./embedding-provider";

/** Chunks below this cosine similarity are not sent to the model. */
export const MIN_SCORE = 0.2;

/** Top-k chunks among the session's documents and the shared examples. */
export async function searchChunks(
  query: string,
  sessionId: string,
  k = 5,
): Promise<RetrievedChunk[]> {
  const [vector] = await embedTexts([query]);
  const distance = cosineDistance(chunks.embedding, vector);
  // When the planner uses the HNSW index, it returns the ~40 nearest chunks of everyone and only then
  // applies the session filter, so a visitor whose chunks are not among them gets nothing. The iterative
  // scan keeps reading the index until `k` rows pass the filter; strict_order keeps the ranking exact.
  // Not reproduced locally: with few rows the planner does not pick the index for this join at all.
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local hnsw.iterative_scan = strict_order`);
    return tx
      .select({
        id: chunks.id,
        documentId: documents.id,
        documentName: documents.name,
        chunkIndex: chunks.chunkIndex,
        content: chunks.content,
        score: sql<number>`1 - (${distance})`.mapWith(Number),
      })
      .from(chunks)
      .innerJoin(documents, eq(chunks.documentId, documents.id))
      .where(or(eq(documents.sessionId, sessionId), isNull(documents.sessionId)))
      .orderBy(distance)
      .limit(k);
  });
}
