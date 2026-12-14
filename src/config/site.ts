export const SITE = {
  name: "CardioAI",
  tagline: "Smart Heart Risk Prediction",
  description:
    "An educational machine-learning application that demonstrates heart disease risk prediction from structured health inputs.",
  academicTitle: "Heart Disease Risk Prediction System",
  version: "0.1.0",
  phase: "Phase 1 — Foundation & UI",
} as const;

export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "";
