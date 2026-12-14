import { and, count, desc, eq, gte, ilike, asc, lte, or } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { assessmentHistory, type AssessmentHistoryRow } from "@/db/schema";

export class DbUnavailableError extends Error {
  constructor() {
    super("Database is not configured (DATABASE_URL missing).");
    this.name = "DbUnavailableError";
  }
}

function requireDb() {
  if (!isDatabaseConfigured()) throw new DbUnavailableError();
  const db = getDb();
  if (!db) throw new DbUnavailableError();
  return db;
}

export interface HistoryItem {
  id: string;
  predictedClass: number;
  probability: number;
  riskCategory: string;
  modelName: string;
  modelVersion: string;
  createdAt: string;
}

export function summarizeAssessmentHistory(rows: AssessmentHistoryRow[]) {
  // Normalize ordering here too: callers/tests cannot accidentally make the
  // latest result depend on input order. ID is a stable tie-breaker.
  const chronological = [...rows].sort((a, b) =>
    a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id)
  );
  const total = chronological.length;
  const latest = chronological.at(-1) ?? null;
  const distribution = chronological.reduce<Record<string, number>>((result, row) => {
    result[row.riskCategory] = (result[row.riskCategory] ?? 0) + 1;
    return result;
  }, {});
  return {
    total,
    latest: latest ? toItem(latest) : null,
    averageProbability: total ? chronological.reduce((sum, row) => sum + row.probability, 0) / total : null,
    distribution,
    trend: chronological.map(toItem),
    recent: chronological.slice(-5).reverse().map(toItem),
  };
}

function toItem(row: AssessmentHistoryRow): HistoryItem {
  return {
    id: row.id,
    predictedClass: row.predictedClass,
    probability: row.probability,
    riskCategory: row.riskCategory,
    modelName: row.modelName,
    modelVersion: row.modelVersion,
    createdAt: row.createdAt.toISOString(),
  };
}

export interface InsertAssessmentInput {
  userId: string;
  predictedClass: number;
  probability: number;
  riskCategory: string;
  modelName: string;
  modelVersion: string;
}

/** Store only a model result, scoped to the authenticated account. */
export async function insertAssessment(
  input: InsertAssessmentInput
): Promise<{ item: HistoryItem; duplicate: boolean }> {
  const db = requireDb();
  const since = new Date(Date.now() - 2 * 60 * 1000);
  const [existing] = await db
    .select()
    .from(assessmentHistory)
    .where(
      and(
        eq(assessmentHistory.userId, input.userId),
        eq(assessmentHistory.probability, input.probability),
        eq(assessmentHistory.modelVersion, input.modelVersion),
        gte(assessmentHistory.createdAt, since)
      )
    )
    .orderBy(desc(assessmentHistory.createdAt))
    .limit(1);

  if (existing) return { item: toItem(existing), duplicate: true };

  const [row] = await db.insert(assessmentHistory).values(input).returning();
  return { item: toItem(row), duplicate: false };
}

export async function listAssessments(
  userId: string,
  opts: { limit?: number; offset?: number } = {}
): Promise<{ items: HistoryItem[]; total: number }> {
  const db = requireDb();
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 100);
  const offset = Math.max(opts.offset ?? 0, 0);
  const accountFilter = eq(assessmentHistory.userId, userId);

  const [rows, totalRows] = await Promise.all([
    db
      .select()
      .from(assessmentHistory)
      .where(accountFilter)
      .orderBy(desc(assessmentHistory.createdAt))
      .limit(limit)
      .offset(offset),
    db.select({ value: count() }).from(assessmentHistory).where(accountFilter),
  ]);

  return { items: rows.map(toItem), total: totalRows[0]?.value ?? 0 };
}

export async function getAssessment(userId: string, id: string): Promise<HistoryItem | null> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(assessmentHistory)
    .where(and(eq(assessmentHistory.id, id), eq(assessmentHistory.userId, userId)))
    .limit(1);
  return row ? toItem(row) : null;
}

export async function deleteAssessment(userId: string, id: string): Promise<boolean> {
  const db = requireDb();
  const deleted = await db
    .delete(assessmentHistory)
    .where(and(eq(assessmentHistory.id, id), eq(assessmentHistory.userId, userId)))
    .returning({ id: assessmentHistory.id });
  return deleted.length > 0;
}

export async function deleteAllAssessments(userId: string): Promise<number> {
  const db = requireDb();
  const deleted = await db
    .delete(assessmentHistory)
    .where(eq(assessmentHistory.userId, userId))
    .returning({ id: assessmentHistory.id });
  return deleted.length;
}

export async function getAssessmentAnalytics(userId: string) {
  const db = requireDb();
  const rows = await db.select().from(assessmentHistory).where(eq(assessmentHistory.userId, userId)).orderBy(asc(assessmentHistory.createdAt), asc(assessmentHistory.id));
  return summarizeAssessmentHistory(rows);
}

export async function searchAssessments(userId: string, options: { page: number; pageSize: number; q: string; risk: string; from?: Date; to?: Date; sort: string }) {
  const db = requireDb();
  const conditions = [eq(assessmentHistory.userId, userId)];
  if (options.q) {
    const term = `%${options.q.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(or(ilike(assessmentHistory.modelName, term), ilike(assessmentHistory.modelVersion, term))!);
  }
  if (options.risk !== "all") conditions.push(eq(assessmentHistory.riskCategory, options.risk));
  if (options.from) conditions.push(gte(assessmentHistory.createdAt, options.from));
  if (options.to) conditions.push(lte(assessmentHistory.createdAt, options.to));
  const filter = and(...conditions);
  const order = options.sort === "oldest" ? [asc(assessmentHistory.createdAt), asc(assessmentHistory.id)] : options.sort === "highest" ? [desc(assessmentHistory.probability), desc(assessmentHistory.createdAt), desc(assessmentHistory.id)] : options.sort === "lowest" ? [asc(assessmentHistory.probability), desc(assessmentHistory.createdAt), asc(assessmentHistory.id)] : [desc(assessmentHistory.createdAt), desc(assessmentHistory.id)];
  const [rows, totalRows] = await Promise.all([db.select().from(assessmentHistory).where(filter).orderBy(...order).limit(options.pageSize).offset((options.page - 1) * options.pageSize), db.select({ value: count() }).from(assessmentHistory).where(filter)]);
  return { items: rows.map(toItem), total: totalRows[0]?.value ?? 0, page: options.page, pageSize: options.pageSize };
}
