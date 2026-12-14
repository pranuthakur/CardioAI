/**
 * Pure analytics helpers shared by the dashboard and history UI.
 * Kept free of server-only imports so client components can use them.
 */

export interface AnalyticsPoint {
  createdAt: string;
  probability: number;
}

export const DAY_MS = 24 * 60 * 60 * 1000;
export const ANALYTICS_RANGES = [7, 30, 90, 0] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];

/**
 * Filter trend points to the last `days` days relative to `now`.
 * `days <= 0` means all time. The boundary is inclusive: a point exactly
 * `days * DAY_MS` before `now` is kept.
 */
export function filterTrendByDays<T extends AnalyticsPoint>(
  points: T[],
  days: number,
  now: number
): T[] {
  if (!days || days <= 0) return points;
  const cutoff = now - days * DAY_MS;
  return points.filter((point) => Date.parse(point.createdAt) >= cutoff);
}

/** Percentage-point difference between two probabilities (b - a), rounded to 1 decimal. */
export function probabilityDelta(a: number, b: number): number {
  return Math.round((b - a) * 1000) / 10;
}

export function formatPercent(probability: number): string {
  return `${Math.round(probability * 100)}%`;
}
