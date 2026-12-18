import { connection } from "next/server";
import { listConversations } from "@/features/rag/server/conversations";
import { getSessionId } from "@/features/session/server/get-session-id";

export async function GET() {
  await connection();
  const sessionId = await getSessionId().catch(() => null);
  if (!sessionId)
    return Response.json({ error: "No session", code: "no_session" }, { status: 401 });
  return Response.json({ conversations: await listConversations(sessionId) });
}
