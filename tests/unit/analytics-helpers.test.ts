import { describe, expect, it } from "vitest";
import { DAY_MS, filterTrendByDays, formatPercent, probabilityDelta } from "@/lib/analytics";
import { summarizeAssessmentHistory } from "@/lib/db/queries";
import type { AssessmentHistoryRow } from "@/db/schema";

const NOW = Date.parse("2026-12-12T12:00:00.000Z");

function point(id: string, daysAgo: number, probability = 0.5) {
  return { id, createdAt: new Date(NOW - daysAgo * DAY_MS).toISOString(), probability };
}

function row(id: string, probability: number, riskCategory: string, createdAt: string): AssessmentHistoryRow {
  return {
    id,
    sessionIdHash: null,
    userId: "synthetic-user",
    predictedClass: probability >= 0.5 ? 1 : 0,
    probability,
    riskCategory,
    modelName: "CardioAI LR",
    modelVersion: "test-1",
    createdAt: new Date(createdAt),
  };
}

describe("filterTrendByDays", () => {
  const trend = [point("a", 100), point("b", 45), point("c", 8), point("d", 1), point("e", 0)];

  it("keeps all records for the all-time range (0 or negative)", () => {
    expect(filterTrendByDays(trend, 0, NOW)).toHaveLength(5);
    expect(filterTrendByDays(trend, -1, NOW)).toHaveLength(5);
  });

  it("filters to the last 7 days", () => {
    expect(filterTrendByDays(trend, 7, NOW).map((x) => x.id)).toEqual(["d", "e"]);
  });

  it("filters to the last 30 days", () => {
    expect(filterTrendByDays(trend, 30, NOW).map((x) => x.id)).toEqual(["c", "d", "e"]);
  });

  it("filters to the last 90 days", () => {
    expect(filterTrendByDays(trend, 90, NOW).map((x) => x.id)).toEqual(["b", "c", "d", "e"]);
  });

  it("includes a record exactly on the boundary and excludes one millisecond outside", () => {
    const boundary = { id: "edge", createdAt: new Date(NOW - 7 * DAY_MS).toISOString(), probability: 0.5 };
    const outside = { id: "out", createdAt: new Date(NOW - 7 * DAY_MS - 1).toISOString(), probability: 0.5 };
    expect(filterTrendByDays([boundary, outside], 7, NOW).map((x) => x.id)).toEqual(["edge"]);
  });

  it("returns an empty list when nothing falls inside the window", () => {
    expect(filterTrendByDays([point("old", 400)], 30, NOW)).toEqual([]);
  });
});

describe("probabilityDelta and formatPercent", () => {
  it("computes signed percentage-point differences", () => {
    expect(probabilityDelta(0.2, 0.55)).toBe(35);
    expect(probabilityDelta(0.8, 0.3)).toBe(-50);
    expect(probabilityDelta(0.5, 0.5)).toBe(0);
    expect(probabilityDelta(0.1234, 0.2)).toBe(7.7);
  });

  it("formats probabilities as whole percentages", () => {
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(0.5)).toBe("50%");
    expect(formatPercent(0.999)).toBe("100%");
  });
});

describe("assessment statistics accuracy", () => {
  it("computes mean probability and distribution percentages for multiple records", () => {
    const result = summarizeAssessmentHistory([
      row("1", 0.1, "low", "2026-01-01T00:00:00Z"),
      row("2", 0.6, "high", "2026-01-02T00:00:00Z"),
      row("3", 0.9, "high", "2026-01-03T00:00:00Z"),
      row("4", 0.2, "low", "2026-01-04T00:00:00Z"),
    ]);
    expect(result.total).toBe(4);
    expect(result.averageProbability).toBeCloseTo(0.45, 10);
    const pct = Object.fromEntries(
      Object.entries(result.distribution).map(([k, v]) => [k, (v / result.total) * 100])
    );
    expect(pct).toEqual({ low: 50, high: 50 });
    expect(result.recent.map((x) => x.id)).toEqual(["4", "3", "2", "1"]);
  });

  it("keeps single-record statistics exact", () => {
    const result = summarizeAssessmentHistory([row("only", 0.73, "high", "2026-06-01T08:30:00Z")]);
    expect(result.total).toBe(1);
    expect(result.averageProbability).toBe(0.73);
    expect(result.distribution).toEqual({ high: 1 });
    expect(result.latest?.id).toBe("only");
    expect(result.trend).toHaveLength(1);
    expect(result.recent).toHaveLength(1);
  });
});
