import { and, desc, eq, notInArray, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { conversations } from "@/db/schema";
import type { ConversationSummary, RagUIMessage } from "../types";
import { MAX_CONVERSATIONS } from "./usage-limits";

export async function listConversations(sessionId: string): Promise<ConversationSummary[]> {
  const rows = await db
    .select({
      id: conversations.id,
      title: conversations.title,
      updatedAt: conversations.updatedAt,
    })
    .from(conversations)
    .where(eq(conversations.sessionId, sessionId))
    .orderBy(desc(conversations.updatedAt))
    .limit(MAX_CONVERSATIONS);
  return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
}

export async function getConversation(id: string, sessionId: string) {
  const [row] = await db
    .select({ messages: conversations.messages })
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.sessionId, sessionId)));
  return row ? (row.messages as RagUIMessage[]) : null;
}

/** Insert or update one of the session's conversations, then drop the oldest past the cap.
 *  The id belongs to the session: another session's id is refused (returns false), never overwritten. */
export async function saveConversation(
  id: string,
  sessionId: string,
  title: string,
  messages: RagUIMessage[],
): Promise<boolean> {
  const rows = await db
    .insert(conversations)
    .values({ id, sessionId, title, messages })
    .onConflictDoUpdate({
      target: conversations.id,
      set: { title, messages, updatedAt: sql`now()` },
      setWhere: eq(conversations.sessionId, sessionId),
    })
    .returning({ id: conversations.id });
  if (rows.length === 0) return false;
  const keep = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.sessionId, sessionId))
    .orderBy(desc(conversations.updatedAt))
    .limit(MAX_CONVERSATIONS);
  await db.delete(conversations).where(
    and(
      eq(conversations.sessionId, sessionId),
      notInArray(
        conversations.id,
        keep.map((k) => k.id),
      ),
    ),
  );
  return true;
}

export async function deleteConversation(id: string, sessionId: string) {
  const rows = await db
    .delete(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.sessionId, sessionId)))
    .returning({ id: conversations.id });
  return rows.length > 0;
}
