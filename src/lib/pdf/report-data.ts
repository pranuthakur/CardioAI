import type { AssessmentInput } from "@/types";
import { FEATURE_CODE_LABELS } from "./model-metadata";

/** Data needed to render one assessment report. */
export interface AssessmentReportData {
  /** "current" = live assessment result (may include measurements);
   *  "saved" = record loaded from account history (never includes measurements). */
  kind: "current" | "saved";
  /** Authenticated user's display name. */
  userName: string;
  /** ISO timestamp the assessment was produced. */
  assessmentDate: string;
  /** Model provenance as stored/returned by the prediction pipeline. */
  modelName: string;
  modelVersion: string;
  predictedClass: number;
  /** P(presence), 0-1. */
  probability: number;
  riskCategory: string;
  /** Raw 13-feature input — only for `kind: "current"` when available. */
  input?: AssessmentInput;
  /** Mark demonstration/sample reports. */
  sample?: boolean;
}

export interface ReportFonts {
  regular: Uint8Array;
  bold: Uint8Array;
}

export interface MeasurementRow {
  feature: string;
  value: string;
}

const UNIT: Partial<Record<keyof AssessmentInput, string>> = {
  age: "years",
  trestbps: "mm Hg",
  chol: "mg/dL",
  thalach: "bpm",
  oldpeak: "mm",
  ca: "vessels (0–3)",
};

function codeLabel(field: keyof AssessmentInput, code: number | string): string {
  const table = FEATURE_CODE_LABELS[field];
  if (!table) return String(code);
  const label = table[String(code)];
  return label ? `${code} — ${label}` : String(code);
}

/**
 * Format the 13 model features with readable labels, dataset-native category
 * descriptions and units. Only called for current-session assessments where
 * the validated input is still in memory — never persisted.
 */
export function formatAssessmentMeasurements(input: AssessmentInput): MeasurementRow[] {
  return [
    { feature: "Age", value: `${input.age} ${UNIT.age}` },
    { feature: "Sex", value: codeLabel("sex", input.sex === "male" ? 1 : 0) },
    { feature: "Chest pain type", value: codeLabel("cp", input.cp) },
    { feature: "Resting blood pressure", value: `${input.trestbps} ${UNIT.trestbps}` },
    { feature: "Serum cholesterol", value: `${input.chol} ${UNIT.chol}` },
    { feature: "Fasting blood sugar (>120 mg/dL)", value: input.fbs ? "Yes" : "No" },
    { feature: "Resting ECG", value: codeLabel("restecg", input.restecg) },
    { feature: "Maximum heart rate achieved", value: `${input.thalach} ${UNIT.thalach}` },
    { feature: "Exercise-induced angina", value: input.exang ? "Yes" : "No" },
    { feature: "ST depression", value: `${input.oldpeak} ${UNIT.oldpeak}` },
    { feature: "ST segment slope", value: codeLabel("slope", input.slope) },
    { feature: "Number of major vessels", value: `${input.ca} ${UNIT.ca}` },
    { feature: "Thallium stress test", value: codeLabel("thal", input.thal) },
  ];
}

/** e.g. CAR-20261212-7F3A — generated per report, never persisted. */
export function newReportReference(now = new Date()): string {
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(2)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
  return `CAR-${stamp}-${rand}`;
}

/** CardioAI-Assessment-Report-2026-12-12.pdf — no sensitive data in the name. */
export function reportFilename(assessmentDate: string): string {
  const day = assessmentDate.slice(0, 10);
  return `CardioAI-Assessment-Report-${day}.pdf`;
}

export function riskLabel(riskCategory: string): string {
  return riskCategory === "high" ? "High" : riskCategory === "low" ? "Low" : riskCategory;
}

export function predictedClassLabel(predictedClass: number): string {
  return predictedClass === 1 ? "Presence indicator (class 1)" : "Absence indicator (class 0)";
}

export function probabilityPercent(probability: number): number {
  return Math.round(Math.min(1, Math.max(0, probability)) * 100);
}
