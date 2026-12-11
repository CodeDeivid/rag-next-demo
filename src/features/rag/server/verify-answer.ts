import { generateText } from "ai";
import { buildVerifierPrompt, parseVerdict } from "../core/verify-answer";
import type { RetrievedChunk } from "../types";
import { getChatModel } from "./generation-provider";

const TIMEOUT_MS = 20_000;

/** Null when the check could not run: the answer is never held back because of it. */
export async function verifyAnswer(chunks: RetrievedChunk[], answer: string, signal: AbortSignal) {
  try {
    const { text } = await generateText({
      model: getChatModel(),
      ...buildVerifierPrompt(chunks, answer),
      temperature: 0,
      abortSignal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
      maxRetries: 0,
    });
    return parseVerdict(text);
  } catch (error) {
    console.error("[verify]", error);
    return null;
  }
}
