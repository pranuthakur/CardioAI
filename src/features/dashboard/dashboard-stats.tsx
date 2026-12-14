"use client";

import * as React from "react";
import Link from "next/link";
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, CalendarDays, ChartNoAxesCombined, ClipboardCheck, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { filterTrendByDays, formatPercent } from "@/lib/analytics";

type Item = {
  id: string;
  predictedClass: number;
  probability: number;
  riskCategory: string;
  modelName: string;
  modelVersion: string;
  createdAt: string;
};
type Analytics = {
  total: number;
  latest: Item | null;
  averageProbability: number | null;
  distribution: Record<string, number>;
  trend: Item[];
  recent: Item[];
};

const categoryColors: Record<string, string> = {
  low: "#0f766e",
  moderate: "#b45309",
  high: "#b42318",
};
const rangeOptions = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 0, label: "All time" },
];

function formatDate(date: string, options: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat(undefined, options).format(new Date(date));
}

export function DashboardStats() {
  const [data, setData] = React.useState<Analytics | null>(null);
  const [error, setError] = React.useState(false);
  const [range, setRange] = React.useState(30);
  const [now, setNow] = React.useState(0);
  const [request, setRequest] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    fetch("/api/history?analytics=1", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Analytics unavailable");
        return response.json() as Promise<Analytics>;
      })
      .then((result) => {
        if (active) {
          setData(result);
          setNow(Date.now());
        }
      })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [request]);

  if (error) {
    return (
      <Card role="alert" className="border-red-200 dark:border-red-900">
        <CardContent className="flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-red-800 dark:text-red-200">Saved assessment analytics are temporarily unavailable.</p>
          <Button variant="outline" onClick={() => { setError(false); setRequest((value) => value + 1); }}>Try again</Button>
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading dashboard statistics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => <div key={item} className="h-28 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />)}
      </div>
    );
  }

  const trend = filterTrendByDays(data.trend, range, now).map((item) => ({
    date: formatDate(item.createdAt, { month: "short", day: "numeric" }),
    probability: Math.round(item.probability * 100),
    id: item.id,
  }));
  const distribution = Object.entries(data.distribution)
    .map(([name, count]) => ({ name, count, percent: data.total ? Math.round((count / data.total) * 100) : 0 }))
    .filter((item) => item.count > 0);
  const stats = [
    { label: "Saved assessments", value: String(data.total), Icon: ClipboardCheck, note: "Predictions you chose to keep" },
    { label: "Latest estimate", value: data.latest ? formatPercent(data.latest.probability) : "—", Icon: ChartNoAxesCombined, note: "Model estimated probability" },
    { label: "Average estimate", value: data.averageProbability === null ? "—" : formatPercent(data.averageProbability), Icon: TrendingUp, note: "Across saved predictions" },
    { label: "Most recent", value: data.latest ? formatDate(data.latest.createdAt, { month: "short", day: "numeric" }) : "—", Icon: CalendarDays, note: data.latest ? formatDate(data.latest.createdAt, { year: "numeric" }) : "No saved activity" },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      <section aria-label="Saved assessment summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, Icon, note }) => (
          <Card key={label} className="overflow-hidden">
            <CardContent className="flex min-h-28 items-start justify-between gap-3 p-5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{label}</p>
                <p className="mt-2 truncate text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">{value}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{note}</p>
              </div>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-800 dark:bg-brand-50/60 dark:text-teal-100">
                <Icon className="size-5" aria-hidden="true" />
              </span>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.65fr_1fr]">
        <Card className="min-w-0">
          <CardHeader className="gap-3 pb-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1.5">
              <CardTitle>Saved prediction trend</CardTitle>
              <CardDescription>Estimates you opted to save. Differences do not establish a change in actual heart health.</CardDescription>
            </div>
            <div role="group" aria-label="Trend date range" className="flex flex-wrap gap-1.5">
              {rangeOptions.map(({ days, label }) => (
                <Button key={days} size="sm" variant={range === days ? "default" : "outline"} aria-pressed={range === days} onClick={() => setRange(days)}>
                  {label}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            {trend.length ? (
              <>
                <div className="h-60 min-w-0 sm:h-72" role="img" aria-label={`Saved model estimated probabilities over time, ${trend.length} records`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trend} margin={{ top: 8, right: 10, bottom: 2, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-track)" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={18} />
                      <YAxis domain={[0, 100]} unit="%" width={45} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(value) => [`${value}%`, "Estimated probability"]} />
                      <Line type="monotone" dataKey="probability" stroke="#0f766e" strokeWidth={2.5} activeDot={{ r: 5 }} dot={{ r: 3 }} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <p className="sr-only">{trend.map((item) => `${item.date}: ${item.probability} percent`).join("; ")}</p>
              </>
            ) : (
              <div className="flex min-h-52 flex-col items-center justify-center rounded-xl bg-slate-50 px-5 text-center dark:bg-slate-800/60">
                <ChartNoAxesCombined className="size-8 text-slate-400" aria-hidden="true" />
                <p className="mt-3 font-medium">No saved assessments in this period</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Choose another date range or complete an assessment and opt in to saving it.</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="pb-2">
            <CardTitle>Category distribution</CardTitle>
            <CardDescription>Categories from saved model predictions, not clinical outcomes.</CardDescription>
          </CardHeader>
          <CardContent>
            {distribution.length ? (
              <>
                <div className="h-44 min-w-0" role="img" aria-label="Saved assessment category distribution">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={distribution} dataKey="count" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={3} isAnimationActive={false}>
                        {distribution.map((item) => <Cell key={item.name} fill={categoryColors[item.name.toLowerCase()] ?? "#64748b"} />)}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-2 space-y-2 text-sm">
                  {distribution.map((item) => (
                    <li key={item.name} className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2 capitalize">
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: categoryColors[item.name.toLowerCase()] ?? "#64748b" }} aria-hidden="true" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="shrink-0 text-slate-600 dark:text-slate-300">{item.count} ({item.percent}%)</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <div className="flex min-h-52 flex-col items-center justify-center rounded-xl bg-slate-50 px-5 text-center dark:bg-slate-800/60">
                <p className="font-medium">No saved results yet</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Saving is optional for every assessment.</p>
                <Link href="/assessment" className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-800 dark:text-teal-200">Start an assessment <ArrowRight className="size-4" aria-hidden="true" /></Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3"><CardTitle>Latest saved assessment</CardTitle></CardHeader>
          <CardContent>
            {data.latest ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <p className="text-2xl font-semibold tracking-tight">{formatPercent(data.latest.probability)} <span className="text-base font-medium text-slate-600 dark:text-slate-300">estimated probability</span></p>
                  <p className="mt-2 text-sm capitalize text-slate-600 dark:text-slate-300">{data.latest.riskCategory} category <span aria-hidden="true">·</span> {formatDate(data.latest.createdAt, { dateStyle: "medium", timeStyle: "short" })}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{data.latest.modelName} {data.latest.modelVersion}</p>
                </div>
                <Link className="inline-flex min-h-11 shrink-0 items-center gap-2 text-sm font-semibold text-brand-800 hover:underline dark:text-teal-200" href={`/history?record=${data.latest.id}`}>View details <ArrowRight className="size-4" aria-hidden="true" /></Link>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 p-5 dark:bg-slate-800/60">
                <p className="font-medium">Nothing saved yet</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">You can still run an assessment without saving it to history.</p>
                <Link href="/assessment" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-800 dark:text-teal-200">New assessment <ArrowRight className="size-4" aria-hidden="true" /></Link>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3"><CardTitle>Recent activity</CardTitle></CardHeader>
          <CardContent>
            {data.recent.length ? (
              <ul className="divide-y divide-slate-200 dark:divide-slate-700">
                {data.recent.slice(0, 4).map((item) => (
                  <li key={item.id} className="flex min-w-0 items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium capitalize">{item.riskCategory} category · {formatPercent(item.probability)} estimated probability</span>
                      <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{formatDate(item.createdAt, { dateStyle: "medium", timeStyle: "short" })}</span>
                    </span>
                    <Link aria-label={`Details for assessment from ${formatDate(item.createdAt, { dateStyle: "medium", timeStyle: "short" })}`} className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-brand-800 hover:underline dark:text-teal-200" href={`/history?record=${item.id}`}>Details</Link>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-500 dark:text-slate-400">No saved assessments yet. Saving remains optional each time.</p>}
            <Link className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand-800 hover:underline dark:text-teal-200" href="/history">View all history <ArrowRight className="size-4" aria-hidden="true" /></Link>
          </CardContent>
        </Card>
      </div>
      <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Statistics describe saved model estimates only. They do not represent a diagnosis or measured health outcome.</p>
    </div>
  );
}
