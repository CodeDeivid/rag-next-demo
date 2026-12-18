import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { rateLimits } from "@/db/schema";

export class RateLimitedError extends Error {}

const CLEANUP_EVERY_MS = 10 * 60 * 1000;
let lastCleanup = 0;

/** Old windows are useless; dropping them here keeps the table tiny without a cron job.
 *  shortcut: once per instance every 10 minutes, so a cold instance may repeat it, which is harmless. */
async function dropOldWindows() {
  if (Date.now() - lastCleanup < CLEANUP_EVERY_MS) return;
  lastCleanup = Date.now();
  await db
    .delete(rateLimits)
    .where(sql`${rateLimits.windowStart} < now() - interval '2 days'`)
    .catch((error) => console.error("[rate-limit cleanup]", error));
}

/** Fixed window counter in Postgres; throws once `key` used more than `limit` units in `windowSeconds`.
 *  `cost` is how many units this call uses (a request that makes several provider calls costs several). */
export async function consumeRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
  cost = 1,
) {
  const windowStart = new Date(
    Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds * 1000,
  );
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, count: cost })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + ${cost}` },
    })
    .returning({ count: rateLimits.count });
  await dropOldWindows();
  if (row.count > limit) throw new RateLimitedError("Too many requests, try again in a minute.");
}

type Rule = { readonly limit: number; readonly windowSeconds: number };

/** Applies several limits in order; the first one exceeded throws `RateLimitedError`. */
export async function consumeRateLimits(entries: readonly (readonly [string, Rule, number?])[]) {
  for (const [key, { limit, windowSeconds }, cost] of entries) {
    await consumeRateLimit(key, limit, windowSeconds, cost);
  }
}
