import { and, asc, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { chunks, documents } from "@/db/schema";
import { getSessionId } from "@/features/session/server/get-session-id";

const idSchema = z.uuid({ error: "Invalid document id" });

/** The text of one document, chunk by chunk, for the document viewer. Own or shared documents only. */
export async function GET(_req: Request, ctx: RouteContext<"/api/documents/[id]/chunks">) {
  const parsed = idSchema.safeParse((await ctx.params).id);
  if (!parsed.success)
    return Response.json({ error: "Invalid id", code: "invalid_id" }, { status: 400 });
  const sessionId = await getSessionId().catch(() => null);
  if (!sessionId)
    return Response.json({ error: "No session", code: "no_session" }, { status: 401 });
  const rows = await db
    .select({
      name: documents.name,
      id: chunks.id,
      chunkIndex: chunks.chunkIndex,
      content: chunks.content,
    })
    .from(chunks)
    .innerJoin(documents, eq(chunks.documentId, documents.id))
    .where(
      and(
        eq(documents.id, parsed.data),
        or(eq(documents.sessionId, sessionId), isNull(documents.sessionId)),
      ),
    )
    .orderBy(asc(chunks.chunkIndex));
  // Same 404 for missing and for another session's document.
  if (rows.length === 0)
    return Response.json({ error: "Document not found", code: "not_found" }, { status: 404 });
  return Response.json({
    name: rows[0].name,
    chunks: rows.map(({ id, chunkIndex, content }) => ({ id, chunkIndex, content })),
  });
}
