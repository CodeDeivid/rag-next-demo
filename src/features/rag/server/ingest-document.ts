import { and, count, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { chunks, documents } from "@/db/schema";
import { chunkHash } from "../core/chunk-hash";
import { chunkText } from "../core/chunk-text";
import { embeddingModelId, embedTexts } from "./embedding-provider";
import { GenerationConfigError } from "./generation-provider";
import { purgeExpired } from "./purge-expired";
import { consumeRateLimit } from "./rate-limit";
import { LIMITS } from "./usage-limits";
import type { UploadResult } from "../types";

// Each chunk is one call to the free embeddings API; this keeps one upload within its quota.
export const MAX_CHUNKS_PER_DOCUMENT = 300;

export class DocumentTooLongError extends Error {
  constructor(chunkCount: number) {
    super(
      `The document is too long for this demo (${chunkCount} chunks, max ${MAX_CHUNKS_PER_DOCUMENT}). Split it into smaller files.`,
    );
  }
}

// Matches embedTexts' own batch size, so each call here is exactly one API request.
const EMBED_BATCH_SIZE = 32;

export type IngestProgress =
  { stage: "chunking" } | { stage: "embedding"; done: number; total: number } | { stage: "saving" };

/** `sessionId` null stores a shared, read-only example document. */
export async function ingestDocument(
  name: string,
  text: string,
  sessionId: string | null,
  onProgress?: (progress: IngestProgress) => void,
): Promise<UploadResult> {
  onProgress?.({ stage: "chunking" });
  const pieces = chunkText(text).map((content, chunkIndex) => ({
    content,
    chunkIndex,
    hash: chunkHash(content, embeddingModelId()),
  }));
  if (pieces.length > MAX_CHUNKS_PER_DOCUMENT) throw new DocumentTooLongError(pieces.length);
  // Same paragraph twice in one file: keep the first occurrence.
  const seen = new Set<string>();
  const uniquePieces = pieces.filter((p) => !seen.has(p.hash) && seen.add(p.hash));

  // Expired rows go first: an old copy of this file must not count as "already embedded" below
  // and then be purged from under the upload.
  await purgeExpired();

  // Embedding is the slow part and calls an external API, so it runs before the transaction:
  // holding a connection and a row lock for that long starves the pool (max 5) under a few uploads.
  const known = await db
    .select({ hash: chunks.hash })
    .from(chunks)
    .innerJoin(documents, eq(chunks.documentId, documents.id))
    .where(
      and(
        eq(documents.name, name),
        sessionId === null ? isNull(documents.sessionId) : eq(documents.sessionId, sessionId),
        inArray(
          chunks.hash,
          uniquePieces.map((p) => p.hash),
        ),
      ),
    );
  const knownHashes = new Set(known.map((k) => k.hash));
  const fresh = uniquePieces.filter((p) => !knownHashes.has(p.hash));

  const vectors: (number[] | null)[] = [];
  if (fresh.length) {
    onProgress?.({ stage: "embedding", done: 0, total: fresh.length });
    for (let i = 0; i < fresh.length; i += EMBED_BATCH_SIZE) {
      const batch = fresh.slice(i, i + EMBED_BATCH_SIZE).map((p) => p.content);
      const { limit, windowSeconds } = LIMITS.embeddingBatchesGlobalDaily;
      await consumeRateLimit("global:embed", limit, windowSeconds);
      try {
        vectors.push(...(await embedTexts(batch)));
      } catch (error) {
        // Shared examples never expire, so they must not be stored without embeddings.
        if (sessionId === null || error instanceof GenerationConfigError) throw error;
        // Not the whole error: it carries the visitor's text.
        console.error("[ingest] embeddings unavailable, storing for text search:", String(error));
        vectors.push(...fresh.slice(i).map(() => null));
        break;
      }
      onProgress?.({ stage: "embedding", done: vectors.length, total: fresh.length });
    }
  }
  onProgress?.({ stage: "saving" });

  // The transaction only writes, so a failed embedding above leaves no empty document behind. The upsert
  // locks the document row until commit, so two uploads of the same name write one after the other.
  // shortcut: a chunk deleted by a concurrent upload between the lookup and here stays missing, re-upload fixes it.
  return db.transaction(async (tx) => {
    const [doc] = await tx
      .insert(documents)
      .values({ name, sessionId })
      .onConflictDoUpdate({ target: [documents.sessionId, documents.name], set: { name } }) // no-op so `returning` works
      .returning();

    if (fresh.length) {
      await tx
        .insert(chunks)
        .values(fresh.map((p, i) => ({ ...p, documentId: doc.id, embedding: vectors[i] })))
        .onConflictDoNothing();
    }

    // Unchanged chunks may have moved inside an edited file; keep "Chunk #n" accurate (one statement).
    const moved = uniquePieces.filter((p) => knownHashes.has(p.hash));
    if (moved.length) {
      await tx.execute(sql`
        update chunks set chunk_index = v.idx
        from (values ${sql.join(
          moved.map((p) => sql`(${p.hash}::text, ${p.chunkIndex}::int)`),
          sql`, `,
        )}) as v(hash, idx)
        where chunks.document_id = ${doc.id} and chunks.hash = v.hash`);
    }

    // An edited file re-uploaded under the same name must not keep answering from its old text.
    await tx.delete(chunks).where(
      and(
        eq(chunks.documentId, doc.id),
        notInArray(
          chunks.hash,
          uniquePieces.map((p) => p.hash),
        ),
      ),
    );

    const [{ chunkCount }] = await tx
      .select({ chunkCount: count() })
      .from(chunks)
      .where(eq(chunks.documentId, doc.id));

    return {
      document: {
        id: doc.id,
        name: doc.name,
        chunkCount,
        createdAt: doc.createdAt.toISOString(),
        shared: doc.sessionId === null,
      },
      chunksInserted: fresh.length,
      chunksSkipped: pieces.length - fresh.length,
    };
  });
}
