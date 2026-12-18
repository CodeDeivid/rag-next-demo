import { and, isNotNull, lt, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { conversations, documents, feedback } from "@/db/schema";
import { CONVERSATION_TTL_DAYS, FEEDBACK_TTL_DAYS, UPLOAD_TTL_HOURS } from "./usage-limits";

const THROTTLE_MS = 60 * 1000;
let lastPurge = 0;

/** Removes expired uploads (chunks go by cascade) and old feedback. Shared examples are never touched. */
export async function purgeExpired() {
  await db
    .delete(documents)
    .where(
      and(
        isNotNull(documents.sessionId),
        lt(documents.createdAt, sql`now() - make_interval(hours => ${UPLOAD_TTL_HOURS})`),
      ),
    );
  await db
    .delete(feedback)
    .where(lt(feedback.createdAt, sql`now() - make_interval(days => ${FEEDBACK_TTL_DAYS})`));
  await db
    .delete(conversations)
    .where(
      lt(conversations.updatedAt, sql`now() - make_interval(days => ${CONVERSATION_TTL_DAYS})`),
    );
}

/** For read paths: at most once a minute per instance, so every list refresh does not run two deletes.
 *  Uploads call purgeExpired directly because they need it to be current. */
export async function purgeExpiredThrottled() {
  if (Date.now() - lastPurge < THROTTLE_MS) return;
  lastPurge = Date.now();
  await purgeExpired();
}
