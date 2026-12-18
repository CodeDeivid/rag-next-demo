import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  type InferUIMessageChunk,
  streamText,
  toUIMessageStream,
} from "ai";
import { z } from "zod";
import { buildSystemPrompt } from "@/features/rag/core/build-prompt";
import { getChatModel, toChatErrorMessage } from "@/features/rag/server/generation-provider";
import { getClientIp } from "@/features/rag/server/client-ip";
import { consumeRateLimits, RateLimitedError } from "@/features/rag/server/rate-limit";
import { CHAT_PROVIDER_CALLS, LIMITS } from "@/features/rag/server/usage-limits";
import { readBodyWithin } from "@/features/rag/server/read-body-within";
import { MIN_SCORE, searchChunks } from "@/features/rag/server/search-chunks";
import { verifyAnswer } from "@/features/rag/server/verify-answer";
import { getSessionId } from "@/features/session/server/get-session-id";
import {
  NOT_FOUND_ANSWER,
  RATE_LIMIT_ERROR,
  TIMEOUT_ERROR,
  type RagUIMessage,
} from "@/features/rag/types";

// Free-tier Vercel cuts functions at 10s by default; a streamed answer can take longer.
export const maxDuration = 60;

// Caps keep one request from burning the free quota or overflowing the model context.
const MAX_MESSAGES = 50;
const MAX_TEXT_LENGTH = 4000;
const HISTORY_SENT_TO_MODEL = 10;
const MAX_TOTAL_CHARS = 20_000; // across everything sent to the model, not per part
const MAX_BODY_BYTES = 200_000;
// Reasoning models spend part of this budget thinking, and an empty answer is worse than a long one.
const MAX_OUTPUT_TOKENS = 3000;
// The free models sometimes hang. Give up before the platform kills the function (maxDuration)
// so the user gets a clear message instead of a silently cut stream.
const MODEL_TIMEOUT_MS = 42_000;

const bodySchema = z.object({
  messages: z
    .array(
      z.looseObject({
        id: z.string(),
        role: z.enum(["user", "assistant"]),
        parts: z
          .array(
            z.looseObject({ type: z.string(), text: z.string().max(MAX_TEXT_LENGTH).optional() }),
          )
          .max(20),
      }),
    )
    .min(1, "messages must not be empty")
    .max(MAX_MESSAGES, "conversation is too long, start a new one")
    .refine((m) => m.at(-1)?.role === "user", "the last message must be from the user"),
});

function parseJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  const sessionId = await getSessionId().catch(() => null);
  if (!sessionId)
    return Response.json({ error: "No session", code: "no_session" }, { status: 401 });
  // Per session and per IP (dropping the cookie must not reset the budget), plus a daily budget for everyone.
  const ip = getClientIp(req);
  try {
    await consumeRateLimits([
      [`chat:${sessionId}`, LIMITS.chatPerSession],
      [`chat-ip:${ip}`, LIMITS.chatPerIp],
      [`chat-ip-day:${ip}`, LIMITS.chatPerIpDaily],
      ["global:chat", LIMITS.chatGlobalDaily, CHAT_PROVIDER_CALLS],
    ]);
  } catch (error) {
    // Same text the stream uses for a provider 429, so the UI shows one friendly message.
    if (error instanceof RateLimitedError) return new Response(RATE_LIMIT_ERROR, { status: 429 });
    throw error;
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return Response.json({ error: "Request too large", code: "invalid_input" }, { status: 413 });
  }

  // Content-Length is optional, so the limit is enforced again while reading.
  const raw = await readBodyWithin(req, MAX_BODY_BYTES);
  if (!raw)
    return Response.json({ error: "Request too large", code: "invalid_input" }, { status: 413 });
  const parsed = bodySchema.safeParse(parseJson(raw));
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0].message, code: "invalid_input" },
      { status: 400 },
    );
  }
  // Rebuild as text-only: a client-sent file/url part would make the server fetch that URL (SSRF).
  const messages: RagUIMessage[] = parsed.data.messages.map((m) => ({
    id: m.id,
    role: m.role,
    parts: m.parts.flatMap((p) =>
      p.type === "text" && typeof p.text === "string"
        ? [{ type: "text" as const, text: p.text }]
        : [],
    ),
  }));
  const sent = messages.slice(-HISTORY_SENT_TO_MODEL);
  const totalChars = sent.reduce(
    (sum, m) => sum + m.parts.reduce((n, p) => n + (p.type === "text" ? p.text.length : 0), 0),
    0,
  );
  if (totalChars > MAX_TOTAL_CHARS) {
    return Response.json(
      { error: "Conversation is too long, start a new one", code: "invalid_input" },
      { status: 400 },
    );
  }
  const question = messages
    .at(-1)!
    .parts.flatMap((p) => (p.type === "text" ? [p.text] : []))
    .join("\n")
    .trim();
  if (!question)
    return Response.json(
      { error: "the last message has no text", code: "empty_question" },
      { status: 400 },
    );

  const stream = createUIMessageStream<RagUIMessage>({
    execute: async ({ writer }) => {
      writer.write({ type: "start" });
      const t0 = performance.now();
      const candidates = await searchChunks(question, sessionId);
      const searchMs = Math.round(performance.now() - t0);
      // Weak matches only add noise (and tokens): they are shown as "below the minimum", not cited.
      const chunks = candidates.filter((c) => c.score >= MIN_SCORE);
      // Sources go first so the UI can show them even if generation fails.
      writer.write({ type: "data-sources", data: { chunks } });
      const t1 = performance.now();

      const timeout = AbortSignal.timeout(MODEL_TIMEOUT_MS);
      const result = streamText({
        model: getChatModel(),
        instructions: buildSystemPrompt(chunks),
        messages: await convertToModelMessages(sent),
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        abortSignal: AbortSignal.any([req.signal, timeout]),
        maxRetries: 1, // free tier 429s rarely clear in seconds; fail fast instead of making the user wait
      });
      // Forwarded by hand (not merged) so the verdict lands after the text and before `finish`.
      let answer = "";
      let failed = false;
      let timedOut = false;
      for await (const part of toUIMessageStream({
        stream: result.stream,
        sendStart: false,
        sendFinish: false,
        onError: toChatErrorMessage,
        onEnd: ({ outcome }) => writer.setOutcome(outcome),
      })) {
        if (part.type === "text-delta") answer += part.delta;
        if (part.type === "error" || part.type === "abort") failed = true;
        if (failed && timeout.aborted && !req.signal.aborted) {
          if (!timedOut) writer.write({ type: "error", errorText: TIMEOUT_ERROR });
          timedOut = true;
          continue;
        }
        writer.write(part as InferUIMessageChunk<RagUIMessage>); // the model never emits data parts
      }
      const answerMs = Math.round(performance.now() - t1);
      let verifyMs: number | null = null;
      if (!failed && chunks.length && answer && !answer.includes(NOT_FOUND_ANSWER)) {
        const t2 = performance.now();
        const supported = await verifyAnswer(chunks, answer, req.signal);
        verifyMs = Math.round(performance.now() - t2);
        if (supported !== null) writer.write({ type: "data-verification", data: { supported } });
        else verifyMs = null;
      }
      if (!failed) {
        writer.write({
          type: "data-trace",
          data: {
            searchMs,
            answerMs,
            verifyMs,
            minScore: MIN_SCORE,
            model: process.env.OPENROUTER_MODEL ?? "",
            scores: candidates.map((c) => ({ score: c.score, used: c.score >= MIN_SCORE })),
          },
        });
      }
      writer.write({ type: "finish" });
    },
    onError: toChatErrorMessage,
  });

  return createUIMessageStreamResponse({ stream });
}
