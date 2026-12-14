import { z } from "zod";
import type { AssessmentInput } from "@/types";

/**
 * Input schema matching the verified UCI Cleveland feature set used to train
 * the CardioAI model (`ml/src/config.py` is the source of truth). Categorical
 * codes are dataset-native: cp ∈ 1–4, slope ∈ 1–3, thal ∈ {3,6,7}.
 */
export const assessmentInputSchema = z.object({
  age: z.number().int().min(18, "Age must be at least 18").max(100, "Age must be 100 or less"),
  sex: z.enum(["male", "female"], { message: "Please select a sex" }),
  cp: z.number().int().min(1).max(4, "Invalid chest pain type"),
  trestbps: z
    .number()
    .min(80, "Resting BP seems too low")
    .max(250, "Resting BP seems too high"),
  chol: z
    .number()
    .min(100, "Cholesterol seems too low")
    .max(600, "Cholesterol seems too high"),
  fbs: z.boolean(),
  restecg: z.number().int().min(0).max(2, "Invalid ECG result"),
  thalach: z
    .number()
    .int()
    .min(60, "Max heart rate seems too low")
    .max(220, "Max heart rate seems too high"),
  exang: z.boolean(),
  oldpeak: z.number().min(0).max(10, "ST depression out of range"),
  slope: z.number().int().min(1).max(3, "Invalid ST slope"),
  ca: z.number().int().min(0).max(3, "Invalid vessel count"),
  thal: z.number().int().min(3).max(7, "Invalid thallium result"),
}) satisfies z.ZodType<AssessmentInput>;

export type AssessmentFormValues = z.input<typeof assessmentInputSchema>;

/** Field-level metadata shared by the form UI and future API documentation. */
export const FIELD_META: Record<
  keyof AssessmentInput,
  { label: string; unit?: string; helper?: string }
> = {
  age: { label: "Age", unit: "years", helper: "Patient age in completed years." },
  sex: { label: "Sex", helper: "Biological sex as recorded in the dataset." },
  cp: {
    label: "Chest pain type",
    helper: "1 = typical angina · 2 = atypical angina · 3 = non-anginal pain · 4 = asymptomatic",
  },
  trestbps: { label: "Resting blood pressure", unit: "mm Hg" },
  chol: { label: "Serum cholesterol", unit: "mg/dL" },
  fbs: { label: "Fasting blood sugar", helper: "> 120 mg/dL" },
  restecg: {
    label: "Resting ECG",
    helper: "0 = normal · 1 = ST-T wave abnormality · 2 = probable/definite LV hypertrophy",
  },
  thalach: { label: "Maximum heart rate achieved", unit: "bpm" },
  exang: { label: "Exercise-induced angina", helper: "Chest pain during exercise" },
  oldpeak: { label: "ST depression", unit: "mm", helper: "Exercise-induced ST depression relative to rest" },
  slope: {
    label: "ST segment slope",
    helper: "1 = upsloping · 2 = flat · 3 = downsloping",
  },
  ca: { label: "Major vessels", unit: "count", helper: "Vessels (0–3) coloured by fluoroscopy" },
  thal: {
    label: "Thallium stress test",
    helper: "3 = normal · 6 = fixed defect · 7 = reversible defect",
  },
};
