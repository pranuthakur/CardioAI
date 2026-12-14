"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";
import { assessmentInputSchema } from "@/features/assessment/schema";
import type { AssessmentInput, PredictionResult } from "@/types";
import { STORAGE_KEYS } from "@/lib/constants";
import { clearClientAssessmentState } from "@/lib/client/assessment-state";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";

type FormState = Record<keyof AssessmentInput, string>;

const INITIAL_STATE: FormState = {
  age: "",
  sex: "",
  cp: "",
  trestbps: "",
  chol: "",
  fbs: "no",
  restecg: "",
  thalach: "",
  exang: "no",
  oldpeak: "",
  slope: "",
  ca: "",
  thal: "",
};

const NUMBER_FIELDS = [
  "age",
  "cp",
  "trestbps",
  "chol",
  "restecg",
  "thalach",
  "oldpeak",
  "slope",
  "ca",
  "thal",
] as const;

function FieldShell({
  id,
  label,
  unit,
  helper,
  error,
  required,
  children,
}: {
  id: string;
  label: string;
  unit?: string;
  helper?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  const describedBy = [helper && !error ? `${id}-help` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(" ");
  const control = React.isValidElement(children)
    ? React.cloneElement(children as React.ReactElement<Record<string, unknown>>, {
        "aria-describedby": describedBy || undefined,
        "aria-invalid": error ? true : undefined,
      })
    : children;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>
          {label}
          {required && <span className="ml-0.5 text-red-500">*</span>}
        </Label>
        {unit && <span className="text-xs text-slate-500 dark:text-slate-300">{unit}</span>}
      </div>
      {control}
      {helper && !error && <p id={`${id}-help`} className="text-xs leading-5 text-slate-600 dark:text-slate-400">{helper}</p>}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-red-700 dark:text-red-300" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function AssessmentForm() {
  const router = useRouter();
  const [values, setValues] = React.useState<FormState>(INITIAL_STATE);
  const [errors, setErrors] = React.useState<Partial<Record<keyof AssessmentInput, string>>>({});
  const [status, setStatus] = React.useState<"idle" | "submitting" | "model-unavailable" | "error">(
    "idle"
  );
  const [formError, setFormError] = React.useState<string | null>(null);
  const [saveToHistory, setSaveToHistory] = React.useState(false);
  const [step, setStep] = React.useState(0);

  React.useEffect(() => {
    clearClientAssessmentState();
  }, []);

  const setValue = (key: keyof AssessmentInput) => (value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setStatus("idle");
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const numeric = Object.fromEntries(
      NUMBER_FIELDS.map((key) => [key, values[key] === "" ? NaN : Number(values[key])])
    ) as Record<(typeof NUMBER_FIELDS)[number], number>;

    const candidate = {
      age: numeric.age,
      sex: values.sex,
      cp: numeric.cp,
      trestbps: numeric.trestbps,
      chol: numeric.chol,
      fbs: values.fbs === "yes",
      restecg: numeric.restecg,
      thalach: numeric.thalach,
      exang: values.exang === "yes",
      oldpeak: numeric.oldpeak,
      slope: numeric.slope,
      ca: numeric.ca,
      thal: numeric.thal,
    };

    if (step < 2) {
      const stepSchema = step === 0
        ? assessmentInputSchema.pick({ age: true, sex: true })
        : assessmentInputSchema.pick({ trestbps: true, chol: true, thalach: true, oldpeak: true });
      const stepResult = stepSchema.safeParse(candidate);
      if (!stepResult.success) {
        const next: Partial<Record<keyof AssessmentInput, string>> = {};
        for (const issue of stepResult.error.issues) {
          const key = issue.path[0] as keyof AssessmentInput | undefined;
          if (key && !next[key]) next[key] = issue.message;
        }
        setErrors(next);
        setFormError("Please correct the highlighted fields before continuing.");
        return;
      }
      setErrors({});
      setFormError(null);
      setStep((current) => current + 1);
      return;
    }

    const parsed = assessmentInputSchema.safeParse(candidate);
    if (!parsed.success) {
      const next: Partial<Record<keyof AssessmentInput, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof AssessmentInput | undefined;
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      setFormError("Please correct the highlighted fields and try again.");
      return;
    }

    setStatus("submitting");
    try {
      const res = await fetch("/api/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: parsed.data, saveToHistory }),
      });

      if (res.status === 401) {
        router.replace("/login");
        return;
      }

      if (res.status === 501 || res.status === 503) {
        setStatus("model-unavailable");
        return;
      }

      if (!res.ok) {
        setStatus("error");
        setFormError("The prediction service returned an unexpected error. Please try again.");
        return;
      }

      const result = (await res.json()) as PredictionResult;
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(
          STORAGE_KEYS.lastPrediction,
          JSON.stringify({ result, createdAt: new Date().toISOString() })
        );
        // Keep the validated input in session state only so the PDF report can
        // include measurements when available. It is never sent to the server
        // for storage and is cleared with the rest of the client state.
        window.sessionStorage.setItem(
          STORAGE_KEYS.lastAssessmentInput,
          JSON.stringify({ input: parsed.data, createdAt: new Date().toISOString() })
        );
      }
      router.push("/results");
    } catch {
      setStatus("error");
      setFormError("Could not reach the prediction service. Please check your connection.");
    }
  };

  const busy = status === "submitting";
  const steps = [
    { label: "About you", compactLabel: "About" },
    { label: "Measurements", compactLabel: "Vitals" },
    { label: "Test results", compactLabel: "Tests" },
  ];

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <nav aria-label="Assessment progress" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <ol className="grid grid-cols-3 gap-2">
          {steps.map(({ label, compactLabel }, index) => {
            const complete = index < step;
            const current = index === step;
            return (
              <li key={label} aria-current={current ? "step" : undefined} className="min-w-0">
                <div className={`mb-2 h-1.5 rounded-full ${complete || current ? "bg-brand-600" : "bg-slate-200 dark:bg-slate-700"}`} />
                <p className={`truncate text-xs font-medium sm:text-sm ${current ? "text-brand-900 dark:text-teal-100" : "text-slate-500 dark:text-slate-400"}`}>
                  <span className="mr-1.5">{String(index + 1).padStart(2, "0")}</span>
                  <span className="sm:hidden">{compactLabel}</span>
                  <span className="hidden sm:inline">{label}</span>
                </p>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400" aria-live="polite">Step {step + 1} of {steps.length}</p>
      </nav>
      {status === "model-unavailable" && (
        <div
          role="status"
          className="rounded-lg border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900"
        >
          <p className="font-semibold">Your inputs are valid.</p>
          <p className="mt-1">
            The prediction service is temporarily unavailable. No result was generated. Your entries remain in this form; you can retry shortly.
          </p>
        </div>
      )}
      {formError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {formError}
        </div>
      )}

      {step === 0 && <Card>
        <CardHeader>
          <CardTitle>Personal information</CardTitle>
          <CardDescription>Basic demographic inputs used by the model.</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <FieldShell
            id="age"
            label="Age"
            unit="years"
            helper="Patient age in completed years."
            error={errors.age}
            required
          >
            <Input
              id="age"
              type="number"
              inputMode="numeric"
              min={18}
              max={100}
              placeholder="e.g. 55"
              value={values.age}
              onChange={(e) => setValue("age")(e.target.value)}
              aria-invalid={Boolean(errors.age)}
              required
            />
          </FieldShell>

          <FieldShell id="sex" label="Sex" helper="Biological sex as recorded in the dataset." error={errors.sex} required>
            <Select
              id="sex"
              value={values.sex}
              onChange={(e) => setValue("sex")(e.target.value)}
              aria-invalid={Boolean(errors.sex)}
              required
            >
              <option value="" disabled>
                Select…
              </option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </Select>
          </FieldShell>
        </CardContent>
      </Card>}

      {step === 1 && <Card>
        <CardHeader>
          <CardTitle>Clinical measurements</CardTitle>
          <CardDescription>
            Vital signs and test results. Values must reflect a real clinical measurement.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <FieldShell id="trestbps" label="Resting blood pressure" unit="mm Hg" error={errors.trestbps} required>
            <Input
              id="trestbps"
              type="number"
              inputMode="decimal"
              min={80}
              max={250}
              step="1"
              placeholder="e.g. 130"
              value={values.trestbps}
              onChange={(e) => setValue("trestbps")(e.target.value)}
              aria-invalid={Boolean(errors.trestbps)}
              required
            />
          </FieldShell>

          <FieldShell id="chol" label="Serum cholesterol" unit="mg/dL" error={errors.chol} required>
            <Input
              id="chol"
              type="number"
              inputMode="decimal"
              min={100}
              max={600}
              step="1"
              placeholder="e.g. 240"
              value={values.chol}
              onChange={(e) => setValue("chol")(e.target.value)}
              aria-invalid={Boolean(errors.chol)}
              required
            />
          </FieldShell>

          <FieldShell id="thalach" label="Maximum heart rate achieved" unit="bpm" error={errors.thalach} required>
            <Input
              id="thalach"
              type="number"
              inputMode="numeric"
              min={60}
              max={220}
              step="1"
              placeholder="e.g. 150"
              value={values.thalach}
              onChange={(e) => setValue("thalach")(e.target.value)}
              aria-invalid={Boolean(errors.thalach)}
              required
            />
          </FieldShell>

          <FieldShell
            id="oldpeak"
            label="ST depression"
            unit="mm"
            helper="Exercise-induced ST depression relative to rest."
            error={errors.oldpeak}
            required
          >
            <Input
              id="oldpeak"
              type="number"
              inputMode="decimal"
              min={0}
              max={10}
              step="0.1"
              placeholder="e.g. 1.5"
              value={values.oldpeak}
              onChange={(e) => setValue("oldpeak")(e.target.value)}
              aria-invalid={Boolean(errors.oldpeak)}
              required
            />
          </FieldShell>
        </CardContent>
      </Card>}

      {step === 2 && <Card>
        <CardHeader>
          <CardTitle>Cardiac history &amp; test results</CardTitle>
          <CardDescription>
            Categorical clinical indicators used as model features.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <FieldShell
            id="cp"
            label="Chest pain type"
            helper="1 = typical angina · 2 = atypical angina · 3 = non-anginal pain · 4 = asymptomatic"
            error={errors.cp}
            required
          >
            <Select
              id="cp"
              value={values.cp}
              onChange={(e) => setValue("cp")(e.target.value)}
              aria-invalid={Boolean(errors.cp)}
              required
            >
              <option value="" disabled>
                Select…
              </option>
              <option value="1">1 — Typical angina</option>
              <option value="2">2 — Atypical angina</option>
              <option value="3">3 — Non-anginal pain</option>
              <option value="4">4 — Asymptomatic</option>
            </Select>
          </FieldShell>

          <FieldShell
            id="restecg"
            label="Resting ECG"
            helper="0 = normal · 1 = ST-T abnormality · 2 = probable/definite LVH"
            error={errors.restecg}
            required
          >
            <Select
              id="restecg"
              value={values.restecg}
              onChange={(e) => setValue("restecg")(e.target.value)}
              aria-invalid={Boolean(errors.restecg)}
              required
            >
              <option value="" disabled>
                Select…
              </option>
              <option value="0">0 — Normal</option>
              <option value="1">1 — ST-T wave abnormality</option>
              <option value="2">2 — Probable/definite LVH</option>
            </Select>
          </FieldShell>

          <FieldShell
            id="slope"
            label="ST segment slope"
            helper="Slope of the peak exercise ST segment."
            error={errors.slope}
            required
          >
            <Select
              id="slope"
              value={values.slope}
              onChange={(e) => setValue("slope")(e.target.value)}
              aria-invalid={Boolean(errors.slope)}
              required
            >
              <option value="" disabled>
                Select…
              </option>
              <option value="1">1 — Upsloping</option>
              <option value="2">2 — Flat</option>
              <option value="3">3 — Downsloping</option>
            </Select>
          </FieldShell>

          <FieldShell
            id="fbs"
            label="Fasting blood sugar"
            helper="Fasting blood sugar greater than 120 mg/dL."
            error={errors.fbs}
          >
            <Select
              id="fbs"
              value={values.fbs}
              onChange={(e) => setValue("fbs")(e.target.value)}
            >
              <option value="no">No (≤ 120 mg/dL)</option>
              <option value="yes">Yes (&gt; 120 mg/dL)</option>
            </Select>
          </FieldShell>

          <FieldShell
            id="exang"
            label="Exercise-induced angina"
            helper="Chest pain triggered by physical exertion."
            error={errors.exang}
          >
            <Select
              id="exang"
              value={values.exang}
              onChange={(e) => setValue("exang")(e.target.value)}
            >
              <option value="no">No</option>
              <option value="yes">Yes</option>
            </Select>
          </FieldShell>

          <FieldShell
            id="ca"
            label="Major vessels"
            unit="count"
            helper="Number of major vessels (0–3) coloured by fluoroscopy."
            error={errors.ca}
            required
          >
            <Select
              id="ca"
              value={values.ca}
              onChange={(e) => setValue("ca")(e.target.value)}
              aria-invalid={Boolean(errors.ca)}
              required
            >
              <option value="" disabled>
                Select…
              </option>
              <option value="0">0</option>
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
            </Select>
          </FieldShell>

          <FieldShell
            id="thal"
            label="Thallium stress test"
            helper="3 = normal · 6 = fixed defect · 7 = reversible defect"
            error={errors.thal}
            required
          >
            <Select
              id="thal"
              value={values.thal}
              onChange={(e) => setValue("thal")(e.target.value)}
              aria-invalid={Boolean(errors.thal)}
              required
            >
              <option value="" disabled>
                Select…
              </option>
              <option value="3">3 — Normal</option>
              <option value="6">6 — Fixed defect</option>
              <option value="7">7 — Reversible defect</option>
            </Select>
          </FieldShell>
        </CardContent>
      </Card>}

      {step === 2 && <Card>
        <CardContent className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-800">Ready to submit?</p>
            <p className="text-xs text-slate-500">
              Your measurements are sent securely for prediction and are not stored in CardioAI history.
            </p>
            <label className="flex cursor-pointer items-start gap-2 pt-2 text-sm text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={saveToHistory}
                onChange={(event) => setSaveToHistory(event.currentTarget.checked)}
                disabled={busy}
                className="mt-0.5 size-4 accent-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              />
              <span>
                Save this prediction to my account history <span className="text-slate-500">(optional)</span>
                <span className="mt-1 block text-xs text-slate-500">
                  If selected, only the prediction, probability, risk category, model version, and timestamp are saved. Raw measurements are not saved.
                </span>
              </span>
            </label>
          </div>
          <Button type="submit" size="lg" disabled={busy} className="shrink-0">
            {busy ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                Submitting…
              </>
            ) : (
              <>
                <Send className="size-4" aria-hidden="true" />
                Run Assessment
              </>
            )}
          </Button>
        </CardContent>
      </Card>}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
        <Button type="button" variant="outline" disabled={busy || step === 0} onClick={() => { setFormError(null); setErrors({}); setStep((current) => Math.max(0, current - 1)); }}>
          Previous step
        </Button>
        {step < 2 ? (
          <Button type="submit" disabled={busy} className="sm:min-w-36">
            Continue <span aria-hidden="true">→</span>
          </Button>
        ) : null}
      </div>
    </form>
  );
}
