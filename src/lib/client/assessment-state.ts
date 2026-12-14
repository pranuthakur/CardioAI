import { STORAGE_KEYS } from "@/lib/constants";

export const ASSESSMENT_STATE_TTL_MS = 15 * 60 * 1000;

export function readFreshSessionValue(key: string): string | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(key);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as { createdAt?: unknown };
    const createdAt = typeof value.createdAt === "string" ? Date.parse(value.createdAt) : NaN;
    if (!Number.isFinite(createdAt) || Date.now() - createdAt > ASSESSMENT_STATE_TTL_MS || createdAt > Date.now() + 60_000) {
      window.sessionStorage.removeItem(key);
      return null;
    }
    return raw;
  } catch {
    window.sessionStorage.removeItem(key);
    return null;
  }
}

export function clearClientAssessmentState(): void {
  if (typeof window === "undefined") return;
  for (const key of Object.values(STORAGE_KEYS)) {
    window.sessionStorage.removeItem(key);
  }
  window.sessionStorage.removeItem("cardioai:session-owner");
}

export function clearLegacyAssessmentState(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(STORAGE_KEYS.assessmentHistory);

  const raw = window.sessionStorage.getItem(STORAGE_KEYS.lastPrediction);
  if (!raw) return;
  try {
    const stored = JSON.parse(raw) as Record<string, unknown>;
    if ("input" in stored) window.sessionStorage.removeItem(STORAGE_KEYS.lastPrediction);
  } catch {
    window.sessionStorage.removeItem(STORAGE_KEYS.lastPrediction);
  }
}
