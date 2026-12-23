import { and, cosineDistance, desc, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { chunks, documents } from "@/db/schema";
import type { RetrievedChunk } from "../types";
import { embedTexts } from "./embedding-provider";
import { GenerationConfigError } from "./generation-provider";

/** Chunks below this score are not sent to the model. */
export const MIN_SCORE = 0.2;

/** After this, the question falls back to text search instead of making the visitor wait. */
const EMBED_TIMEOUT_MS = 5_000;

const chunkColumns = {
  id: chunks.id,
  documentId: documents.id,
  documentName: documents.name,
  chunkIndex: chunks.chunkIndex,
  content: chunks.content,
};

const visibleTo = (sessionId: string) =>
  or(eq(documents.sessionId, sessionId), isNull(documents.sessionId));

/** Fallback without embeddings. The score is the share of the question's words found in the chunk. */
// shortcut: no GIN index, scans the visible chunks; add one if documents stop expiring in 24 h.
async function searchByText(
  query: string,
  sessionId: string,
  k: number,
): Promise<RetrievedChunk[]> {
  const words = sql`tsvector_to_array(to_tsvector('portuguese', ${query}))`;
  const text = sql`tsvector_to_array(to_tsvector('portuguese', ${documents.name} || ' ' || ${chunks.content}))`;
  const score = sql<number>`coalesce(
    cardinality(array(select unnest(${words}) intersect select unnest(${text})))::float
      / nullif(cardinality(${words}), 0), 0)`.mapWith(Number);
  return db
    .select({ ...chunkColumns, score })
    .from(chunks)
    .innerJoin(documents, eq(chunks.documentId, documents.id))
    .where(visibleTo(sessionId))
    .orderBy(desc(score), chunks.chunkIndex)
    .limit(k);
}

/** Top-k chunks among the session's documents and the shared examples. */
export async function searchChunks(
  query: string,
  sessionId: string,
  k = 5,
): Promise<RetrievedChunk[]> {
  // Uploaded while the embeddings API was down: vector search would never return these chunks.
  const [missing] = await db
    .select({ id: chunks.id })
    .from(chunks)
    .innerJoin(documents, eq(chunks.documentId, documents.id))
    .where(and(eq(documents.sessionId, sessionId), isNull(chunks.embedding)))
    .limit(1);
  if (missing) return searchByText(query, sessionId, k);

  let vector: number[];
  try {
    [vector] = await embedTexts([query], EMBED_TIMEOUT_MS);
  } catch (error) {
    if (error instanceof GenerationConfigError) throw error;
    // Not the whole error: it carries the visitor's text.
    console.error("[search] embeddings unavailable, using text search:", String(error));
    return searchByText(query, sessionId, k);
  }
  const distance = cosineDistance(chunks.embedding, vector);
  // When the planner uses the HNSW index, it returns the ~40 nearest chunks of everyone and only then
  // applies the session filter, so a visitor whose chunks are not among them gets nothing. The iterative
  // scan keeps reading the index until `k` rows pass the filter; strict_order keeps the ranking exact.
  // Not reproduced locally: with few rows the planner does not pick the index for this join at all.
  return db.transaction(async (tx) => {
    await tx.execute(sql`set local hnsw.iterative_scan = strict_order`);
    return tx
      .select({ ...chunkColumns, score: sql<number>`1 - (${distance})`.mapWith(Number) })
      .from(chunks)
      .innerJoin(documents, eq(chunks.documentId, documents.id))
      .where(visibleTo(sessionId))
      .orderBy(distance)
      .limit(k);
  });
}
