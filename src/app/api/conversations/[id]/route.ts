import { z } from "zod";
import { getClientIp } from "@/features/rag/server/client-ip";
import {
  deleteConversation,
  getConversation,
  saveConversation,
} from "@/features/rag/server/conversations";
import { readBodyWithin } from "@/features/rag/server/read-body-within";
import { consumeRateLimits, RateLimitedError } from "@/features/rag/server/rate-limit";
import { LIMITS } from "@/features/rag/server/usage-limits";
import { getSessionId } from "@/features/session/server/get-session-id";

const MAX_BODY_BYTES = 400_000;
const idSchema = z.uuid({ error: "Invalid conversation id" });
const bodySchema = z.object({
  title: z.string().trim().min(1).max(120),
  // Stored as sent, but only ever read back by the same session, so a size and count cap is enough.
  messages: z
    .array(z.looseObject({ id: z.string().max(100), role: z.enum(["user", "assistant"]) }))
    .min(1)
    .max(50),
});

const notFound = () =>
  Response.json({ error: "Conversation not found", code: "not_found" }, { status: 404 });

async function parseId(ctx: RouteContext<"/api/conversations/[id]">) {
  const parsed = idSchema.safeParse((await ctx.params).id);
  return parsed.success ? parsed.data : null;
}

export async function GET(_req: Request, ctx: RouteContext<"/api/conversations/[id]">) {
  const id = await parseId(ctx);
  if (!id) return Response.json({ error: "Invalid id", code: "invalid_id" }, { status: 400 });
  const sessionId = await getSessionId().catch(() => null);
  if (!sessionId)
    return Response.json({ error: "No session", code: "no_session" }, { status: 401 });
  const messages = await getConversation(id, sessionId);
  return messages ? Response.json({ messages }) : notFound();
}

export async function PUT(req: Request, ctx: RouteContext<"/api/conversations/[id]">) {
  const id = await parseId(ctx);
  if (!id) return Response.json({ error: "Invalid id", code: "invalid_id" }, { status: 400 });
  const sessionId = await getSessionId().catch(() => null);
  if (!sessionId)
    return Response.json({ error: "No session", code: "no_session" }, { status: 401 });
  try {
    await consumeRateLimits([
      [`conv:${sessionId}`, LIMITS.conversationSavePerSession],
      [`conv-ip:${getClientIp(req)}`, LIMITS.chatPerIp],
    ]);
  } catch (error) {
    if (error instanceof RateLimitedError)
      return Response.json({ error: "Too many requests", code: "rate_limited" }, { status: 429 });
    throw error;
  }
  const raw = await readBodyWithin(req, MAX_BODY_BYTES);
  if (!raw) return Response.json({ error: "Too large", code: "invalid_input" }, { status: 413 });
  let json: unknown = null;
  try {
    json = JSON.parse(new TextDecoder().decode(raw));
  } catch {}
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success)
    return Response.json(
      { error: parsed.error.issues[0].message, code: "invalid_input" },
      { status: 400 },
    );
  const ok = await saveConversation(
    id,
    sessionId,
    parsed.data.title,
    parsed.data.messages as never,
  );
  return ok ? new Response(null, { status: 204 }) : notFound();
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/conversations/[id]">) {
  const id = await parseId(ctx);
  if (!id) return Response.json({ error: "Invalid id", code: "invalid_id" }, { status: 400 });
  const sessionId = await getSessionId().catch(() => null);
  if (!sessionId)
    return Response.json({ error: "No session", code: "no_session" }, { status: 401 });
  return (await deleteConversation(id, sessionId))
    ? new Response(null, { status: 204 })
    : notFound();
}
