"use client";

import Link from "next/link";
import { ArrowLeftRight, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatPercent, probabilityDelta } from "@/lib/analytics";

export interface ComparableItem {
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

export function ComparePanel({
  first,
  second,
  onReset,
}: {
  first: ComparableItem;
  second: ComparableItem;
  onReset: () => void;
}) {
  const [older, newer] =
    Date.parse(first.createdAt) <= Date.parse(second.createdAt)
      ? [first, second]
      : [second, first];
  const delta = probabilityDelta(older.probability, newer.probability);
  const sameVersion = older.modelVersion === newer.modelVersion;

  return (
    <Card>
      <CardHeader className="flex-col items-start justify-between gap-4 space-y-0 sm:flex-row">
        <div>
          <CardTitle>Compare assessments</CardTitle>
          <CardDescription>
            Two saved model estimates shown side by side. Differences reflect model outputs for possibly
            different submitted inputs — they do not establish improvement or deterioration in actual heart health.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={onReset}>
          Clear comparison
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {!sameVersion && (
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              These assessments were produced by different model versions ({older.modelVersion} vs{" "}
              {newer.modelVersion}). Prediction changes may reflect model updates rather than changes in your
              health, so comparisons across versions should be interpreted with caution.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[older, newer].map((item, i) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                  {i === 0 ? "Earlier" : "Later"} assessment
                </p>
                <Link href={`/history?record=${item.id}`} className="inline-flex min-h-11 items-center text-xs underline text-brand-700 dark:text-brand-300">
                  Details
                </Link>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <Badge variant={riskBadge(item.riskCategory).variant}>
                  {riskBadge(item.riskCategory).label} risk
                </Badge>
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-50">
                  {formatPercent(item.probability)}
                </span>
              </div>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Date</dt>
                  <dd className="text-right text-slate-900 dark:text-slate-100">
                    {new Date(item.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Predicted class</dt>
                  <dd className="text-slate-900 dark:text-slate-100">
                    {item.predictedClass === 1 ? "Presence" : "Absence"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">Model</dt>
                  <dd className="text-right text-slate-900 dark:text-slate-100">
                    {item.modelName}@{item.modelVersion}
                  </dd>
                </div>
              </dl>
            </div>
          ))}
        </div>

        <div className="rounded-lg bg-brand-50 p-4 text-sm text-brand-950 dark:bg-brand-950/40 dark:text-brand-100">
          <p className="flex items-center gap-2 font-semibold">
            <ArrowLeftRight className="size-4" aria-hidden="true" />
            Probability difference
          </p>
          <p className="mt-1">
            The later assessment is{" "}
            <strong>
              {delta === 0 ? "unchanged" : `${Math.abs(delta).toFixed(1)} percentage points ${delta > 0 ? "higher" : "lower"}`}
            </strong>{" "}
            than the earlier one ({formatPercent(older.probability)} → {formatPercent(newer.probability)}).
          </p>
          <p className="mt-2 text-xs leading-relaxed opacity-80">
            A change in model-estimated probability does not by itself indicate improvement or deterioration in
            actual heart health. Consult a qualified healthcare professional for medical decisions.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
