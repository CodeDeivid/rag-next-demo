import { and, eq } from "drizzle-orm";
import { connection } from "next/server";
import { db } from "@/db/client";
import { rateLimits } from "@/db/schema";
import { getClientIp } from "@/features/rag/server/client-ip";
import { LIMITS } from "@/features/rag/server/usage-limits";

/** Questions this address asked in the current daily window, for the sidebar counter. */
export async function GET(req: Request) {
  await connection();
  const { limit, windowSeconds } = LIMITS.chatPerIpDaily;
  const windowStart = new Date(
    Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds * 1000,
  );
  const [row] = await db
    .select({ count: rateLimits.count })
    .from(rateLimits)
    .where(
      and(
        eq(rateLimits.key, `chat-ip-day:${getClientIp(req)}`),
        eq(rateLimits.windowStart, windowStart),
      ),
    );
  return Response.json({
    used: Math.min(row?.count ?? 0, limit),
    limit,
    resetsAt: windowStart.getTime() + windowSeconds * 1000,
  });
}
