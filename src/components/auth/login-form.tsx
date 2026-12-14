"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LoaderCircle, LogIn } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth/client";
import { clearClientAssessmentState } from "@/lib/client/assessment-state";

export function LoginForm() {
  const router = useRouter();
  const [visible, setVisible] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");
    setBusy(true);
    try {
      const result = await authClient.signIn.email({ email, password });
      if (result.error) {
        setError(result.error.status === 429 ? "Too many sign-in attempts. Please wait a minute and try again." : "Unable to sign in with those credentials.");
        return;
      }
      clearClientAssessmentState();
      router.replace("/");
      router.refresh();
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-lg shadow-brand-950/5">
      <CardHeader className="space-y-2">
        <span className="mb-1 flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-200"><LogIn className="size-5" aria-hidden="true" /></span>
        <CardTitle className="text-2xl">Welcome back</CardTitle>
        <CardDescription>Sign in to access your CardioAI assessments, results, and account history.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
          <div className="space-y-2"><Label htmlFor="email">Email address</Label><Input id="email" name="email" type="email" autoComplete="email" required maxLength={254} disabled={busy} /></div>
          <div className="space-y-2"><Label htmlFor="password">Password</Label>
            <div className="relative"><Input id="password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required maxLength={128} disabled={busy} className="pr-12" />
              <button type="button" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible((value) => !value)} className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:bg-slate-800"><Eye className={visible ? "hidden" : "size-4"} aria-hidden="true"/><EyeOff className={visible ? "size-4" : "hidden"} aria-hidden="true"/></button>
            </div>
          </div>
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? <><LoaderCircle className="animate-spin" aria-hidden="true"/>Signing in…</> : "Sign In"}</Button>
        </form>
        <div className="mt-5 space-y-3 text-center text-sm">
          <p><Link className="font-medium text-brand-700 hover:underline dark:text-brand-300" href="/forgot-password">Forgot password?</Link></p>
          <p className="text-slate-600 dark:text-slate-300">New to CardioAI? <Link className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href="/register">Create an account</Link></p>
        </div>
      </CardContent>
    </Card>
  );
}
