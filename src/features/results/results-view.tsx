"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ClipboardList,
  Database,
  Info,
  RotateCcw,
} from "lucide-react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { STORAGE_KEYS } from "@/lib/constants";
import { readFreshSessionValue } from "@/lib/client/assessment-state";
import { authClient } from "@/lib/auth/client";
import { PdfDownloadButton } from "@/components/feedback/pdf-download-button";
import type { AssessmentInput, PredictionResult } from "@/types";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Disclaimer } from "@/components/layout/disclaimer";

interface StoredPrediction {
  result: PredictionResult;
  createdAt: string;
}

interface StoredInput {
  input: AssessmentInput;
  createdAt: string;
}

const RISK_STYLES: Record<
  PredictionResult["riskLevel"],
  { badge: "success" | "warning" | "destructive"; label: string; color: string }
> = {
  low: { badge: "success", label: "Low", color: "#0d9488" },
  moderate: { badge: "warning", label: "Moderate", color: "#d97706" },
  high: { badge: "destructive", label: "High", color: "#dc2626" },
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function ProbabilityGauge({ percent, color }: { percent: number; color: string }) {
  const data = [
    { name: "estimated", value: percent },
    { name: "remainder", value: 100 - percent },
  ];
  return (
    <div className="relative mx-auto h-44 w-44" role="img" aria-label={`Estimated probability ${percent} percent`}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            innerRadius={62}
            outerRadius={80}
            startAngle={90}
            endAngle={-270}
            strokeWidth={0}
          >
            <Cell fill={color} />
            <Cell fill="var(--chart-track)" />
          </Pie>
          <Tooltip
            contentStyle={{ borderRadius: 8, border: "1px solid var(--border-subtle)", backgroundColor: "var(--surface-card)", color: "var(--text-primary)", fontSize: 12 }}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold text-brand-950">{percent}%</span>
        <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
          probability
        </span>
      </div>
    </div>
  );
}

function interpretation(probability: number): string {
  if (probability >= 0.7)
    return "The model assigns a comparatively high estimated likelihood of angiographic heart disease for the entered profile. This is a statistical output only — it is not a diagnosis and does not indicate severity.";
  if (probability >= 0.4)
    return "The model assigns an intermediate estimated likelihood. Probabilistic outputs near the decision boundary are the least certain — interpret them as a prompt for discussion with a clinician, nothing more.";
  return "The model assigns a comparatively low estimated likelihood for the entered profile. A low output does not mean the person is medically safe — the model can miss cases (false negatives) and was trained on a limited dataset.";
}

function ResultCard({
  stored,
  input,
  userName,
}: {
  stored: StoredPrediction;
  input?: AssessmentInput;
  userName?: string;
}) {
  const { result } = stored;
  const style = RISK_STYLES[result.riskLevel] ?? RISK_STYLES.moderate;
  const percent = Math.round(result.probability * 100);
  const [modelName, ...versionParts] = result.modelVersion.split("@");
  const predictedClass = result.predictedClass ?? (result.probability >= 0.5 ? 1 : 0);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Prediction result</CardTitle>
            <CardDescription>Generated {formatDate(result.predictedAt)}</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PdfDownloadButton
              data={{
                kind: "current",
                userName: userName ?? "CardioAI user",
                assessmentDate: result.predictedAt || stored.createdAt,
                modelName: modelName || "CardioAI",
                modelVersion: versionParts.join("@") || result.modelVersion,
                predictedClass,
                probability: result.probability,
                riskCategory: result.riskLevel,
                input,
              }}
            />
            {result.persisted === true && (
              <Badge variant="secondary">
                <Database className="mr-1 size-3" aria-hidden="true" />
                Saved to account history
              </Badge>
            )}
            {result.persisted === false && result.saveRequested === true && (
              <Badge variant="warning">History could not be saved</Badge>
            )}
            {result.saveRequested === false && (
              <Badge variant="outline">Not saved</Badge>
            )}
            <Badge variant={style.badge} className="text-sm">
              {style.label} risk
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-[auto_1fr]">
          <ProbabilityGauge percent={percent} color={style.color} />
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-slate-600">{interpretation(result.probability)}</p>
            <dl className="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Predicted class</dt>
                <dd className="font-medium text-slate-900">
                  {result.predictedClass ?? (result.probability >= 0.5 ? 1 : 0)} —{" "}
                  {result.probability >= 0.5 ? "presence indicator" : "absence indicator"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Model version</dt>
                <dd className="font-medium text-slate-900">{result.modelVersion}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Assessment submitted</dt>
                <dd className="font-medium text-slate-900">{formatDate(stored.createdAt)}</dd>
              </div>
              {result.confidence !== undefined && (
                <div>
                  <dt className="text-slate-500">Confidence</dt>
                  <dd className="font-medium text-slate-900">
                    {Math.round(result.confidence * 100)}%
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>

        <div className="rounded-lg border border-brand-100 bg-brand-50/60 p-4">
          <h4 className="mb-1 text-sm font-semibold text-brand-900">
            Model output ≠ medical diagnosis
          </h4>
          <p className="text-sm leading-relaxed text-brand-900/80">
            This percentage is the model&apos;s statistical estimate for the entered profile —
            not a validated measure of your personal heart-disease risk. It does not account
            for symptoms, medications, family history or clinical examination. Do not make
            healthcare decisions based on it.
          </p>
        </div>

        {result.explanation && (
          <div>
            <h4 className="mb-1 text-sm font-semibold text-slate-800">Model explanation</h4>
            <p className="text-sm leading-relaxed text-slate-600">{result.explanation}</p>
          </div>
        )}

        <Disclaimer variant="compact" />
      </CardContent>
    </Card>
  );
}

const subscribe = () => () => {};
const getServerSnapshot = () => null;
const getSnapshot = () => readFreshSessionValue(STORAGE_KEYS.lastPrediction);
const getInputSnapshot = () => readFreshSessionValue(STORAGE_KEYS.lastAssessmentInput);

function parseStored(raw: string | null): StoredPrediction | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredPrediction;
  } catch {
    return null;
  }
}

function parseInput(raw: string | null): AssessmentInput | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as StoredInput;
    return parsed?.input;
  } catch {
    return undefined;
  }
}

export function ResultsView() {
  // useSyncExternalStore is hydration-safe: SSR/hydration render the empty
  // state, then the client snapshot swaps in any stored prediction.
  const raw = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const rawInput = React.useSyncExternalStore(subscribe, getInputSnapshot, getServerSnapshot);
  const stored = React.useMemo(() => parseStored(raw), [raw]);
  const input = React.useMemo(() => parseInput(rawInput), [rawInput]);
  const { data: session } = authClient.useSession();
  const userName = session?.user?.name;

  if (!stored) {
    return (
      <div className="space-y-6">
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-4 p-10 text-center sm:p-14">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
              <Activity className="size-7" aria-hidden="true" />
            </span>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-brand-950">No prediction yet</h2>
              <p className="max-w-md text-sm leading-relaxed text-slate-600">
                Complete a risk assessment to see a real model output. You can optionally choose to save the result to your account history.
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link href="/assessment" className={buttonVariants({ size: "lg" })}>
                <ClipboardList className="size-4" aria-hidden="true" />
                Start an assessment
              </Link>
              <Link href="/history" className={buttonVariants({ variant: "outline", size: "lg" })}>
                <Database className="size-4" aria-hidden="true" />
                View history
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card aria-hidden="true" className="opacity-60">
          <CardHeader>
            <CardTitle className="text-base">Result layout preview</CardTitle>
            <CardDescription>
              What a prediction looks like — probability gauge, risk band and model metadata.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Risk level</span>
              <Badge variant="secondary">—</Badge>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-100" />
            <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              {["Probability", "Model version", "Predicted class"].map((label) => (
                <div key={label} className="rounded-lg bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="mt-1 font-medium text-slate-400">—</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Disclaimer variant="compact" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ResultCard stored={stored} input={input} userName={userName} />
      <div className="flex flex-wrap gap-2">
        <Link href="/assessment" className={buttonVariants()}>
          <RotateCcw className="size-4" aria-hidden="true" />
          New assessment
        </Link>
        <Link href="/history" className={buttonVariants({ variant: "outline" })}>
          <ClipboardList className="size-4" aria-hidden="true" />
          View history
        </Link>
        <Link href="/about" className={buttonVariants({ variant: "ghost" })}>
          <Info className="size-4" aria-hidden="true" />
          Methodology
        </Link>
      </div>
    </div>
  );
}
