import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { rateLimit } from "@/db/schema";

/** Neon-backed atomic fixed-window limit suitable for serverless instances. */
export async function consumeUserLimit(key: string, limit: number, windowMs: number): Promise<boolean> {
  const database = getDb();
  if (!database) throw new Error("Rate limiting requires the configured database.");
  const now = Date.now();
  const windowStart = now - windowMs;
  const [row] = await database.insert(rateLimit).values({ id: randomUUID(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${rateLimit.lastRequest} < ${windowStart} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: now,
      },
    }).returning({ count: rateLimit.count });
  return Boolean(row && row.count <= limit);
}
