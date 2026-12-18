/** Abuse limits in one place. { limit, windowSeconds } feed consumeRateLimit. */
const MINUTE = 60;
const DAY = 24 * 60 * 60;

export const LIMITS = {
  chatPerSession: { limit: 15, windowSeconds: MINUTE },
  chatPerIp: { limit: 40, windowSeconds: MINUTE },
  // One address must not be able to spend the shared daily budget alone.
  chatPerIpDaily: { limit: 30, windowSeconds: DAY },
  conversationSavePerSession: { limit: 60, windowSeconds: MINUTE },
  uploadPerSession: { limit: 10, windowSeconds: 10 * MINUTE },
  uploadPerIp: { limit: 20, windowSeconds: 10 * MINUTE },
  feedbackPerSession: { limit: 30, windowSeconds: MINUTE },
  feedbackPerIp: { limit: 60, windowSeconds: MINUTE },
  feedbackPerSessionDaily: { limit: 100, windowSeconds: DAY },
  // Everyone shares one free OpenRouter quota: when the demo's daily budget is spent, it says so
  // instead of failing at random. Counted in provider calls: a chat costs CHAT_PROVIDER_CALLS.
  chatGlobalDaily: { limit: 600, windowSeconds: DAY },
  embeddingBatchesGlobalDaily: { limit: 600, windowSeconds: DAY },
} as const;

/** Question embedding, answer and verifier: what one chat sends to the free API. */
export const CHAT_PROVIDER_CALLS = 3;

export const UPLOAD_TTL_HOURS = 24;
export const FEEDBACK_TTL_DAYS = 7;
export const CONVERSATION_TTL_DAYS = 7;
/** Per session: the oldest conversation goes when a new one would pass this. */
export const MAX_CONVERSATIONS = 30;
