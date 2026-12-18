import type { UIMessage } from "ai";

/** A chunk returned by vector search. score = 1 - cosine distance (higher is closer). */
export type RetrievedChunk = {
  id: string;
  /** Absent in conversations saved before the document viewer existed. */
  documentId?: string;
  documentName: string;
  chunkIndex: number;
  content: string;
  score: number;
};

export type DocumentSummary = {
  id: string;
  name: string;
  chunkCount: number;
  createdAt: string; // ISO
  /** Shared example: visible to everyone, cannot be deleted. */
  shared: boolean;
};

export type UploadResult = {
  document: DocumentSummary;
  chunksInserted: number;
  chunksSkipped: number;
};

/** Custom data parts: `data-sources` before the answer text, `data-verification` after it. */
export type RagTrace = {
  /** Time to embed the question and search, in ms. */
  searchMs: number;
  /** Time until the answer finished streaming. */
  answerMs: number;
  /** Time of the second agent that checks the answer; null when it did not run. */
  verifyMs: number | null;
  /** Every candidate the search returned; `used` = passed the minimum score and went to the model. */
  scores: { score: number; used: boolean }[];
  /** Chat model id, shown in the inspector. */
  model: string;
  minScore: number;
};

/** Custom data parts: `data-sources` before the answer text, `data-trace` and `data-verification` after it. */
export type RagUIMessage = UIMessage<
  never,
  {
    sources: { chunks: RetrievedChunk[] };
    verification: { supported: boolean };
    trace: RagTrace;
  }
>;

export type ConversationSummary = { id: string; title: string; updatedAt: string };

/** Error text the chat route sends when the free tier says 429. The UI matches on it. */
export const RATE_LIMIT_ERROR = "rate_limited";
/** Sent when the model produced nothing within the time budget, so the UI can say so. */
export const TIMEOUT_ERROR = "The model did not answer in time.";

export const NOT_FOUND_ANSWER = "não encontrei nos documentos";
