"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";
import { clearClientAssessmentState } from "@/lib/client/assessment-state";
import { getInitials } from "@/lib/auth/initials";

export function AuthNav({ stacked = false }: { stacked?: boolean }) {
  const router = useRouter();
  const { data, isPending } = authClient.useSession();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const user = data?.user ? { name: data.user.name, email: data.user.email } : null;

  async function signOut() {
    setBusy(true);
    setError("");
    const result = await authClient.signOut();
    setBusy(false);
    if (result.error) {
      setError("Unable to sign out. Please try again.");
      return;
    }
    clearClientAssessmentState();
    router.replace("/login");
    router.refresh();
  }

  if (isPending) return <div aria-hidden="true" className={`mx-3 my-2 h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800 ${stacked ? "w-auto" : "w-24"}`} />;

  if (!user) return (
    <div className={stacked ? "mx-3 my-2 flex flex-col gap-2" : "flex items-center gap-1.5"}>
      <Link href="/login" className="inline-flex min-h-9 items-center justify-center rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:text-slate-200 dark:hover:bg-slate-800">Sign In</Link>
      <Link href="/register" className="inline-flex min-h-9 items-center justify-center rounded-lg bg-brand-700 px-3 text-sm font-medium text-white hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2">Create Account</Link>
    </div>
  );

  const initials = getInitials(user.name);
  return (
    <div className={stacked ? "mx-3 my-2" : "relative"}>
      <details className="group relative">
        <summary className={`flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-left text-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-slate-700 dark:hover:bg-slate-800 ${stacked ? "w-full" : "max-w-56"}`}>
          <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-900 dark:bg-slate-700 dark:text-brand-100">{initials || "U"}</span>
          <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-slate-100">{user.name}</span>
          <ChevronDown className="size-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className={`absolute z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900 ${stacked ? "left-0" : "right-0"}`}>
          <p className="truncate px-2 py-1 text-xs text-slate-500" title={user.email}>{user.email}</p>
          <Link href="/dashboard" className="block rounded-md px-2 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">Dashboard</Link>
          <Link href="/account" className="block rounded-md px-2 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">Account</Link>
          <Button variant="ghost" className="w-full justify-start" disabled={busy} onClick={signOut}><LogOut aria-hidden="true"/>Sign Out</Button>
          {error && <p role="alert" className="px-2 py-1 text-xs text-red-700 dark:text-red-300">{error}</p>}
        </div>
      </details>
    </div>
  );
}
