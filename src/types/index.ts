export type Sex = "male" | "female";

/**
 * Structured health input matching the provisional schema used by the
 * assessment form and the /api/predict contract. The final field set will be
 * locked to the trained model's feature schema in Phase 2.
 */
export interface AssessmentInput {
  /** Age in years */
  age: number;
  sex: Sex;
  /** Chest pain type (dataset codes): 1 = typical angina, 2 = atypical angina, 3 = non-anginal, 4 = asymptomatic */
  cp: number;
  /** Resting blood pressure in mm Hg */
  trestbps: number;
  /** Serum cholesterol in mg/dL */
  chol: number;
  /** Fasting blood sugar > 120 mg/dL */
  fbs: boolean;
  /** Resting electrocardiographic results: 0 = normal, 1 = ST-T abnormality, 2 = probable/definite LVH */
  restecg: number;
  /** Maximum heart rate achieved (bpm) */
  thalach: number;
  /** Exercise-induced angina */
  exang: boolean;
  /** ST depression induced by exercise relative to rest */
  oldpeak: number;
  /** Slope of peak exercise ST segment (dataset codes): 1 = upsloping, 2 = flat, 3 = downsloping */
  slope: number;
  /** Number of major vessels (0-3) coloured by fluoroscopy */
  ca: number;
  /** Thallium stress test result: 3 = normal, 6 = fixed defect, 7 = reversible defect */
  thal: number;
}

export type RiskLevel = "low" | "moderate" | "high";

/**
 * Contract for the future model output. Phase 1 renders the structure but
 * never fabricates values — every field stays empty until /api/predict
 * returns a real prediction.
 */
export interface PredictionResult {
  riskLevel: RiskLevel;
  /** Probability of heart disease presence, 0-1 */
  probability: number;
  /** Model confidence in [0, 1], if provided by the model */
  confidence?: number;
  /** Identifier of the model/version that produced the result */
  modelVersion: string;
  /** ISO timestamp of prediction */
  predictedAt: string;
  /** Human-readable explanation or contributing factors, if provided */
  explanation?: string;
  /** Whether the prediction was saved to authenticated account history */
  persisted?: boolean;
  /** Whether the user opted in to saving this prediction */
  saveRequested?: boolean;
  /** id of the stored history record, when persisted */
  recordId?: string;
  /** Phase 3: model's predicted class (0 absence, 1 presence) when provided */
  predictedClass?: number;
}

export interface AssessmentRecord {
  id: string;
  createdAt: string;
  input: AssessmentInput;
  result?: PredictionResult;
}
