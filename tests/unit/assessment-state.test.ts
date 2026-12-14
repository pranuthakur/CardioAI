import { afterEach, describe, expect, it, vi } from "vitest";
import { ASSESSMENT_STATE_TTL_MS, readFreshSessionValue } from "@/lib/client/assessment-state";
import { STORAGE_KEYS } from "@/lib/constants";

describe("temporary assessment state retention", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("keeps fresh state within its documented retention window", () => {
    vi.useFakeTimers();
    const store = new Map<string, string>([[STORAGE_KEYS.lastPrediction, JSON.stringify({ createdAt: new Date().toISOString() })]]);
    vi.stubGlobal("window", { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, removeItem: (k: string) => store.delete(k) } });
    expect(readFreshSessionValue(STORAGE_KEYS.lastPrediction)).not.toBeNull();
    vi.advanceTimersByTime(ASSESSMENT_STATE_TTL_MS + 1);
    expect(readFreshSessionValue(STORAGE_KEYS.lastPrediction)).toBeNull();
    expect(store.has(STORAGE_KEYS.lastPrediction)).toBe(false);
  });
});
