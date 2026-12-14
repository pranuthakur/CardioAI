"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Database } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Disclaimer } from "@/components/layout/disclaimer";
import { PdfDownloadButton } from "@/components/feedback/pdf-download-button";
import { authClient } from "@/lib/auth/client";
import { clearClientAssessmentState } from "@/lib/client/assessment-state";
import { formatPercent } from "@/lib/analytics";

interface HistoryItem {
  id: string;
  predictedClass: number;
  probability: number;
  riskCategory: string;
  modelName: string;
  modelVersion: string;
  createdAt: string;
}

function riskBadge(riskCategory: string) {
  if (riskCategory === "high") return { variant: "destructive" as const, label: "High" };
  if (riskCategory === "low") return { variant: "success" as const, label: "Low" };
  return { variant: "warning" as const, label: riskCategory };
}

function interpretation(riskCategory: string): string {
  if (riskCategory === "high") {
    return "The model placed this assessment in its higher estimated-risk category. This is a statistical estimate from submitted inputs, not a diagnosis, and it does not measure your actual heart health.";
  }
  if (riskCategory === "low") {
    return "The model placed this assessment in its lower estimated-risk category. This is a statistical estimate from submitted inputs, not a diagnosis, and absence of a high estimate does not rule out heart disease.";
  }
  return "The model returned an intermediate estimate. This is a statistical estimate from submitted inputs, not a diagnosis.";
}

export function AssessmentDetail({ id }: { id: string }) {
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const userName = session?.user?.name;
  const [item, setItem] = React.useState<HistoryItem | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [notFound, setNotFound] = React.useState(false);

  const load = React.useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const res = await fetch(`/api/history/${id}`, { cache: "no-store" });
      if (res.status === 401) {
        clearClientAssessmentState();
        router.replace("/login");
        return;
      }
      if (res.status === 404) {
        setNotFound(true);
        setItem(null);
        return;
      }
      const body = await res.json();
      if (!res.ok) {
        setError(body?.message ?? "This assessment could not be loaded.");
        setItem(null);
        return;
      }
      setItem(body.item as HistoryItem);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setItem(null);
    } finally {
      setLoading(false);
    }
  }, [id, router]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const back = () => router.push("/history");

  return (
    <Card>
      <CardHeader className="flex-col items-start justify-between gap-4 space-y-0 sm:flex-row">
        <div>
          <CardTitle>Assessment details</CardTitle>
          <CardDescription>
            Saved model output for one assessment. Raw health measurements are not stored or shown.
          </CardDescription>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {item && !loading && !error && !notFound && (
            <PdfDownloadButton
              data={{
                kind: "saved",
                userName: userName ?? "CardioAI user",
                assessmentDate: item.createdAt,
                modelName: item.modelName,
                modelVersion: item.modelVersion,
                predictedClass: item.predictedClass,
                probability: item.probability,
                riskCategory: item.riskCategory,
              }}
            />
          )}
          <Button variant="outline" size="sm" onClick={back}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to history
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div role="status" className="space-y-3" aria-busy="true" aria-label="Loading assessment details">
            <div className="h-6 w-48 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
            <div className="h-4 w-full max-w-72 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
            <div className="h-24 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-red-200 bg-red-50/50 p-10 text-center dark:border-red-900 dark:bg-red-950/30">
            <Database className="size-8 text-red-400" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-medium text-slate-800 dark:text-slate-100">Details unavailable</p>
              <p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">{error}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        ) : notFound || !item ? (
          <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-10 text-center dark:border-slate-700 dark:bg-slate-900/50">
            <p className="font-medium text-slate-800 dark:text-slate-100">Assessment not found</p>
            <p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">
              This record does not exist or does not belong to your account.
            </p>
            <Button variant="outline" size="sm" onClick={back}>
              Back to history
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant={riskBadge(item.riskCategory).variant}>
                {riskBadge(item.riskCategory).label} risk
              </Badge>
              <span className="text-3xl font-bold text-slate-900 dark:text-slate-50">
                {formatPercent(item.probability)}
              </span>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                model-estimated probability of predicted class {item.predictedClass === 1 ? "presence" : "absence"}
              </span>
            </div>

            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Assessment date &amp; time</dt>
                <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">
                  {new Date(item.createdAt).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Predicted class</dt>
                <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">
                  {item.predictedClass === 1 ? "Presence (class 1)" : "Absence (class 0)"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Model</dt>
                <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">{item.modelName}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Model version</dt>
                <dd className="mt-1 text-sm text-slate-900 dark:text-slate-100">{item.modelVersion}</dd>
              </div>
            </dl>

            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-900/50">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">What this means</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {interpretation(item.riskCategory)}
              </p>
            </div>

            <Disclaimer variant="compact" />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
