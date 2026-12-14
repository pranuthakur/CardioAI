import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/**
 * Lazily-created Drizzle client over Neon's serverless HTTP driver.
 *
 * - `neon()` does not open a connection at construction; queries are
 *   stateless HTTP requests, which is ideal for Vercel serverless.
 * - The client is created on first use, never at module import time, so
 *   builds and unrelated routes never touch DATABASE_URL.
 * - Returns null when DATABASE_URL is unset so callers can degrade
 *   gracefully instead of crashing.
 */

let cached: NeonHttpDatabase<typeof schema> | null | undefined;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function getDb(): NeonHttpDatabase<typeof schema> | null {
  if (cached !== undefined) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) {
    cached = null;
    return cached;
  }
  const sql = neon(url);
  cached = drizzle(sql, { schema });
  return cached;
}

/** Test hook: reset the cached client (e.g., when env changes in tests). */
export function resetDbCache(): void {
  cached = undefined;
}
