"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Database, GitCompareArrows, History, RotateCcw, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Disclaimer } from "@/components/layout/disclaimer";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { useToast } from "@/components/feedback/toast";
import { cn } from "@/lib/utils";
import { clearClientAssessmentState } from "@/lib/client/assessment-state";
import { AssessmentDetail } from "./detail-panel";
import { ComparePanel, type ComparableItem } from "./compare-panel";

type HistoryItem = ComparableItem;

interface HistoryResponse {
  items: HistoryItem[];
  total: number;
  page: number;
  pageSize: number;
}

const MAX_COMPARE = 2;

type RiskFilter = "all" | "low" | "high";
type SortOption = "newest" | "oldest" | "highest" | "lowest";
type RangePreset = "all" | "7" | "30" | "90" | "custom";

interface Filters {
  q: string;
  risk: RiskFilter;
  range: RangePreset;
  from: string;
  to: string;
  sort: SortOption;
}

const DEFAULT_FILTERS: Filters = { q: "", risk: "all", range: "all", from: "", to: "", sort: "newest" };

function toIsoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** "Last N days" covers today plus the previous N-1 calendar days. */
function presetRange(range: Exclude<RangePreset, "all" | "custom">): { from: string; to: string } {
  const to = new Date();
  const from = new Date(to.getTime() - (Number(range) - 1) * 24 * 60 * 60 * 1000);
  return { from: toIsoDay(from), to: toIsoDay(to) };
}

function resolveDates(filters: Filters): { from?: string; to?: string } {
  if (filters.range === "custom") return { from: filters.from || undefined, to: filters.to || undefined };
  if (filters.range === "all") return {};
  return presetRange(filters.range);
}

function hasActiveFilters(filters: Filters): boolean {
  return (
    filters.q.trim() !== "" ||
    filters.risk !== "all" ||
    filters.range !== "all" ||
    filters.sort !== "newest"
  );
}

function riskBadge(item: HistoryItem) {
  if (item.riskCategory === "high") return { variant: "destructive" as const, label: "High" };
  if (item.riskCategory === "low") return { variant: "success" as const, label: "Low" };
  return { variant: "warning" as const, label: item.riskCategory };
}

function SkeletonRows() {
  return (
    <div role="status" className="space-y-3" aria-busy="true" aria-label="Loading history">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="flex items-center justify-between rounded-lg border border-slate-100 p-4 dark:border-slate-800">
          <div className="space-y-2">
            <div className="h-4 w-40 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
            <div className="h-3 w-28 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
          </div>
          <div className="h-6 w-16 animate-pulse rounded-full bg-slate-100 dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}

export function HistoryPanel({ recordId }: { recordId?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [filters, setFilters] = React.useState<Filters>(DEFAULT_FILTERS);
  const [debouncedQ, setDebouncedQ] = React.useState("");
  const [data, setData] = React.useState<HistoryResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [page, setPage] = React.useState(1);
  const [compareIds, setCompareIds] = React.useState<string[]>([]);
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState<HistoryItem | null>(null);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [clearing, setClearing] = React.useState(false);

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQ(filters.q.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [filters.q]);

  const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setDebouncedQ("");
    setPage(1);
  };

  const load = React.useCallback(async () => {
    await Promise.resolve();
    setLoading(true);
    setError(null);
    const dates = resolveDates({ ...filters, q: debouncedQ });
    const params = new URLSearchParams({ page: String(page) });
    if (debouncedQ) params.set("q", debouncedQ);
    if (filters.risk !== "all") params.set("risk", filters.risk);
    if (dates.from) params.set("from", dates.from);
    if (dates.to) params.set("to", dates.to);
    if (filters.sort !== "newest") params.set("sort", filters.sort);
    try {
      const res = await fetch(`/api/history?${params.toString()}`, { cache: "no-store" });
      if (res.status === 401) {
        clearClientAssessmentState();
        router.replace("/login");
        return;
      }
      const body = await res.json();
      if (!res.ok) {
        setError(body?.message ?? "History could not be loaded. Please try again.");
        setData(null);
        return;
      }
      setData(body as HistoryResponse);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [filters, debouncedQ, page, router]);

  React.useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const filtered = hasActiveFilters({ ...filters, q: debouncedQ });

  const toggleCompare = (item: HistoryItem) => {
    setCompareIds((prev) => {
      if (prev.includes(item.id)) return prev.filter((id) => id !== item.id);
      if (prev.length >= MAX_COMPARE) {
        toast("info", "Comparison limit", "Select at most two assessments to compare.");
        return prev;
      }
      return [...prev, item.id];
    });
  };

  const compareItems = React.useMemo(() => {
    if (compareIds.length !== MAX_COMPARE || !data) return null;
    const [a, b] = compareIds.map((id) => data.items.find((x) => x.id === id));
    return a && b ? [a, b] as const : null;
  }, [compareIds, data]);

  const deleteOne = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/history/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      if (res.status === 401) {
        clearClientAssessmentState();
        router.replace("/login");
        return;
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast("error", "Delete failed", body?.message ?? "Could not delete this record.");
        return;
      }
      toast("success", "Assessment deleted");
      setConfirmDelete(null);
      setCompareIds((prev) => prev.filter((x) => x !== id));
      void load();
    } catch {
      toast("error", "Delete failed", "Network error — please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  const clearAll = async () => {
    setClearing(true);
    try {
      const res = await fetch("/api/history", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      if (res.status === 401) {
        clearClientAssessmentState();
        router.replace("/login");
        return;
      }
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast("error", "Clear failed", body?.message ?? "Could not clear history.");
        return;
      }
      toast("success", "History cleared", `${body.deleted ?? 0} record(s) removed.`);
      setCompareIds([]);
      setPage(1);
      void load();
    } catch {
      toast("error", "Clear failed", "Network error — please try again.");
    } finally {
      setClearing(false);
      setConfirmClear(false);
    }
  };

  if (recordId) {
    return (
      <div className="space-y-6">
        <AssessmentDetail id={recordId} />
        <Card>
          <CardContent className="p-5">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Looking for another record? Return to the full history to search, filter, compare or delete
              assessments.
            </p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => router.push("/history")}>
              View all history
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {compareItems && (
        <ComparePanel
          first={compareItems[0]}
          second={compareItems[1]}
          onReset={() => setCompareIds([])}
        />
      )}

      <Card>
        <CardHeader className="flex-col items-start justify-between gap-4 space-y-0 sm:flex-row">
          <div>
            <CardTitle>Assessment history</CardTitle>
            <CardDescription>
              Predictions you chose to save to your account. Raw health measurements are not stored in history.
            </CardDescription>
          </div>
          {data && data.total > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmClear(true)}
              disabled={clearing}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Clear all
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                type="search"
                value={filters.q}
                onChange={(e) => updateFilter("q", e.target.value)}
                placeholder="Search model name or version"
                aria-label="Search history"
                className="pl-9"
              />
            </div>
            <Select
              value={filters.risk}
              onChange={(e) => updateFilter("risk", e.target.value as RiskFilter)}
              aria-label="Filter by risk category"
            >
              <option value="all">All risk categories</option>
              <option value="low">Low risk</option>
              <option value="high">High risk</option>
            </Select>
            <Select
              value={filters.sort}
              onChange={(e) => updateFilter("sort", e.target.value as SortOption)}
              aria-label="Sort history"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="highest">Highest probability</option>
              <option value="lowest">Lowest probability</option>
            </Select>
            <Select
              value={filters.range}
              onChange={(e) => updateFilter("range", e.target.value as RangePreset)}
              aria-label="Filter by date range"
            >
              <option value="all">All time</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="custom">Custom range…</option>
            </Select>
          </div>

          {filters.range === "custom" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="history-from" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  From date
                </label>
                <Input
                  id="history-from"
                  type="date"
                  value={filters.from}
                  max={filters.to || undefined}
                  onChange={(e) => updateFilter("from", e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="history-to" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  To date
                </label>
                <Input
                  id="history-to"
                  type="date"
                  value={filters.to}
                  min={filters.from || undefined}
                  onChange={(e) => updateFilter("to", e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-500 dark:text-slate-400" aria-live="polite">
              {loading
                ? "Loading…"
                : data
                  ? `${data.total} matching record${data.total === 1 ? "" : "s"}`
                  : ""}
            </p>
            {filtered && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="size-4" aria-hidden="true" />
                Reset filters
              </Button>
            )}
          </div>

          {loading ? (
            <SkeletonRows />
          ) : error ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-red-200 bg-red-50/50 p-10 text-center dark:border-red-900 dark:bg-red-950/30">
              <Database className="size-8 text-red-400" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-medium text-slate-800 dark:text-slate-100">History unavailable</p>
                <p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">{error}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                Retry
              </Button>
            </div>
          ) : !data || data.items.length === 0 ? (
            filtered ? (
              <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-10 text-center dark:border-slate-700 dark:bg-slate-900/50">
                <span className="flex size-12 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                  <Search className="size-6" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <p className="font-medium text-slate-800 dark:text-slate-100">No matching records</p>
                  <p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">
                    No saved assessments match the current filters. Try widening the date range or resetting filters.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  Reset filters
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/60 p-10 text-center dark:border-slate-700 dark:bg-slate-900/50">
                <span className="flex size-12 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                  <History className="size-6" aria-hidden="true" />
                </span>
                <div className="space-y-1">
                  <p className="font-medium text-slate-800 dark:text-slate-100">No assessments yet</p>
                  <p className="max-w-sm text-sm text-slate-500 dark:text-slate-400">
                    Predictions are not saved automatically. Complete an assessment and select the optional save choice to add its result here.
                  </p>
                </div>
                <Button size="sm" onClick={() => router.push("/assessment")}>
                  Start an assessment
                </Button>
              </div>
            )
          ) : (
            <>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.items.map((item) => {
                  const badge = riskBadge(item);
                  const comparing = compareIds.includes(item.id);
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={comparing}
                          aria-label={comparing ? "Remove from comparison" : "Add to comparison"}
                          onClick={() => toggleCompare(item)}
                          className={cn(
                            "flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
                            comparing
                              ? "border-brand-600 bg-brand-600 text-white"
                              : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900"
                          )}
                        >
                          {comparing && (
                            <svg viewBox="0 0 12 12" className="size-3" fill="none" aria-hidden="true">
                              <path d="M2 6.5 4.8 9 10 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={badge.variant}>{badge.label} risk</Badge>
                            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {Math.round(item.probability * 100)}% probability
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {new Date(item.createdAt).toLocaleString(undefined, {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                            {" · "}
                            {item.modelName}@{item.modelVersion}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-3">
                            <button
                              type="button"
                              onClick={() => router.push(`/history?record=${item.id}`)}
                              className="inline-flex min-h-11 items-center text-xs font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-300"
                            >
                              View details
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleCompare(item)}
                              className={cn(
                                "inline-flex min-h-11 items-center gap-1 text-xs font-medium underline-offset-2 hover:underline",
                                comparing ? "text-brand-700 dark:text-brand-300" : "text-slate-600 dark:text-slate-300"
                              )}
                            >
                              <GitCompareArrows className="size-3.5" aria-hidden="true" />
                              {comparing ? "Selected for comparison" : "Compare"}
                            </button>
                          </div>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmDelete(item)}
                        disabled={deletingId === item.id}
                        aria-label="Delete this assessment"
                        className="self-start text-slate-500 hover:text-red-600 sm:self-center dark:text-slate-400"
                      >
                        <Trash2 className={cn("size-4", deletingId === item.id && "animate-pulse")} aria-hidden="true" />
                        Delete
                      </Button>
                    </li>
                  );
                })}
              </ul>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  Page {page} of {totalPages} · {data.total} matching record{data.total === 1 ? "" : "s"}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages || loading}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Data &amp; privacy note</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
          <p>
            This history is scoped to your signed-in account and is available across authenticated sessions. Only the model outcome, probability, risk category, model version, and timestamp are stored; raw health measurements are not stored. Existing records created before account-based history remain unlinked.
          </p>
          <Disclaimer variant="compact" />
        </CardContent>
      </Card>

      <ConfirmDialog
        open={confirmClear}
        title="Clear all history?"
        description={`This permanently deletes all ${data?.total ?? 0} saved assessment(s) for your account. This cannot be undone.`}
        confirmLabel={clearing ? "Clearing…" : "Delete all"}
        destructive
        onConfirm={() => void clearAll()}
        onCancel={() => setConfirmClear(false)}
      />

      <ConfirmDialog
        open={confirmDelete !== null}
        title="Delete this assessment?"
        description={
          confirmDelete
            ? `This permanently deletes the ${confirmDelete.riskCategory} risk assessment from ${new Date(
                confirmDelete.createdAt
              ).toLocaleString()}. This cannot be undone.`
            : undefined
        }
        confirmLabel={deletingId ? "Deleting…" : "Delete"}
        destructive
        onConfirm={() => confirmDelete && void deleteOne(confirmDelete.id)}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
