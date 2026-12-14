/**
 * Verified model metadata for PDF reports.
 *
 * Values are copied verbatim from the trained-model artifacts — do not edit
 * metrics by hand:
 * - ml/artifacts/cardioai_model_metadata.json
 * - ml/reports/metrics/test_metrics.json
 */

export const REPORT_MODEL = {
  /** Display name used by the prediction service and history records. */
  displayName: "CardioAI",
  algorithm: "Logistic Regression",
  algorithmId: "logistic_regression",
  version: "1.0.0",
  dataset: {
    name: "Heart Disease (UCI ML Repository, id 45)",
    subset: "processed.cleveland.data",
    license: "CC BY 4.0",
    nInstances: 303,
    nFeatures: 13,
    classDistribution: { absence: 164, presence: 139 },
    demographicLimitations:
      "Mostly male, largely Caucasian patients aged 29-77; results do not generalize to all populations.",
  },
  /** Held-out test metrics for the deployed logistic regression model. */
  testMetrics: {
    accuracy: 0.8688524590163934,
    precision: 0.8125,
    recall: 0.9285714285714286,
    f1: 0.8666666666666667,
    rocAuc: 0.9577922077922079,
  },
  cvMetrics: {
    accuracyMean: 0.8470238095238095,
    rocAucMean: 0.9064947130164521,
  },
  disclaimer:
    "Educational demonstration only. Not a medical diagnosis, screening service, or substitute for professional advice.",
} as const;

/** Dataset-native categorical code documentation (from model metadata). */
export const FEATURE_CODE_LABELS: Record<string, Record<string, string>> = {
  sex: { "0": "female", "1": "male" },
  cp: {
    "1": "typical angina",
    "2": "atypical angina",
    "3": "non-anginal pain",
    "4": "asymptomatic",
  },
  fbs: { "0": "false", "1": "true (>120 mg/dl)" },
  restecg: {
    "0": "normal",
    "1": "ST-T wave abnormality",
    "2": "probable/definite LVH",
  },
  exang: { "0": "no", "1": "yes" },
  slope: { "1": "upsloping", "2": "flat", "3": "downsloping" },
  thal: { "3": "normal", "6": "fixed defect", "7": "reversible defect" },
};
