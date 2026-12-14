import { describe, expect, it } from "vitest";
import { summarizeAssessmentHistory } from "@/lib/db/queries";
import type { AssessmentHistoryRow } from "@/db/schema";

function row(id: string, probability: number, riskCategory: string, createdAt: string): AssessmentHistoryRow {
  return { id, sessionIdHash: null, userId: "synthetic-user", predictedClass: probability >= 0.5 ? 1 : 0, probability, riskCategory, modelName: "CardioAI LR", modelVersion: "test-1", createdAt: new Date(createdAt) };
}

describe("dashboard assessment summary", () => {
  it("summarizes empty history", () => {
    expect(summarizeAssessmentHistory([])).toEqual({ total: 0, latest: null, averageProbability: null, distribution: {}, trend: [], recent: [] });
  });

  it("summarizes one assessment", () => {
    const result = summarizeAssessmentHistory([row("a", 0.25, "low", "2026-01-01T12:00:00Z")]);
    expect(result.total).toBe(1);
    expect(result.averageProbability).toBe(0.25);
    expect(result.latest?.id).toBe("a");
    expect(result.distribution).toEqual({ low: 1 });
    expect(result.trend.map(x => x.id)).toEqual(["a"]);
  });

  it("calculates count, mean, category distribution, latest and chronological trend for multiple records", () => {
    const result = summarizeAssessmentHistory([
      row("c", 0.9, "high", "2026-01-03T12:00:00Z"),
      row("a", 0.2, "low", "2026-01-01T12:00:00Z"),
      row("b", 0.4, "low", "2026-01-02T12:00:00Z"),
    ]);
    expect(result.total).toBe(3);
    expect(result.averageProbability).toBe(0.5);
    expect(result.latest?.id).toBe("c");
    expect(result.distribution).toEqual({ low: 2, high: 1 });
    expect(result.trend.map(x => x.id)).toEqual(["a", "b", "c"]);
  });

  it("orders identical timestamps deterministically without mutating inputs", () => {
    const input = [row("z", .4, "low", "2026-01-01T12:00:00Z"), row("a", .6, "high", "2026-01-01T12:00:00Z")];
    const before = [...input];
    const result = summarizeAssessmentHistory(input);
    expect(result.trend.map(x=>x.id)).toEqual(["a","z"]);
    expect(result.latest?.id).toBe("z");
    expect(input).toEqual(before);
  });

  it("returns exact category counts for percentage distribution", () => {
    const result = summarizeAssessmentHistory([row("1",.1,"low","2026-01-01"),row("2",.6,"high","2026-01-02"),row("3",.7,"high","2026-01-03"),row("4",.2,"low","2026-01-04")]);
    const percentages=Object.fromEntries(Object.entries(result.distribution).map(([key,value])=>[key,value/result.total*100]));
    expect(percentages).toEqual({low:50,high:50});
  });
});
