"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LoaderCircle, UserRoundPlus } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth/client";
import { isPasswordStrong, passwordsMatch } from "@/lib/auth/password-policy";
import { clearClientAssessmentState } from "@/lib/client/assessment-state";

export function RegisterForm() {
  const router = useRouter();
  const [visible, setVisible] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [password, setPassword] = React.useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const passwordValue = String(form.get("password") ?? "");
    const confirmation = String(form.get("confirmation") ?? "");
    const privacyPolicyAccepted = form.get("privacyPolicyAccepted") === "on";
    if (name.length < 2 || name.length > 100) return setError("Enter your full name (2 to 100 characters).");
    if (!isPasswordStrong(passwordValue)) return setError("Choose a stronger password using 12 or more characters and at least three character types, or a long four-word passphrase.");
    if (!passwordsMatch(passwordValue, confirmation)) return setError("The passwords do not match.");
    if (!privacyPolicyAccepted) return setError("Please acknowledge the privacy policy to continue.");
    setBusy(true);
    try {
      // This additional flag is checked by a server-side Better Auth hook too.
      const request = { name, email, password: passwordValue, privacyPolicyAccepted };
      const result = await authClient.signUp.email(request);
      if (result.error) {
        setError(result.error.status === 429 ? "Too many account attempts. Please wait a minute and try again." : "Unable to create the account. If you already have one, sign in instead.");
        return;
      }
      clearClientAssessmentState();
      router.replace("/");
      router.refresh();
    } catch {
      setError("Unable to create the account right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-lg shadow-brand-950/5">
      <CardHeader className="space-y-2">
        <span className="mb-1 flex size-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-200"><UserRoundPlus className="size-5" aria-hidden="true" /></span>
        <CardTitle className="text-2xl">Create your account</CardTitle>
        <CardDescription>Create your CardioAI account to access assessments and save predictions when you choose.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
          <div className="space-y-2"><Label htmlFor="name">Full name</Label><Input id="name" name="name" autoComplete="name" required minLength={2} maxLength={100} disabled={busy}/></div>
          <div className="space-y-2"><Label htmlFor="email">Email address</Label><Input id="email" name="email" type="email" autoComplete="email" required maxLength={254} disabled={busy}/></div>
          <div className="space-y-2"><Label htmlFor="password">Password</Label>
            <div className="relative"><Input id="password" name="password" type={visible ? "text" : "password"} autoComplete="new-password" required minLength={12} maxLength={128} disabled={busy} value={password} onChange={(event) => setPassword(event.currentTarget.value)} className="pr-12"/>
              <button type="button" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible((value) => !value)} className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:bg-slate-800"><Eye className={visible ? "hidden" : "size-4"} aria-hidden="true"/><EyeOff className={visible ? "size-4" : "hidden"} aria-hidden="true"/></button>
            </div>
            <p className="text-xs leading-relaxed text-slate-500">Use at least 12 characters with three character types, or a passphrase of four or more words. Up to 128 characters.</p>
            {password.length > 0 && <p aria-live="polite" className={`text-xs font-medium ${isPasswordStrong(password) ? "text-teal-700 dark:text-teal-300" : "text-amber-800 dark:text-amber-300"}`}>{isPasswordStrong(password) ? "Password strength: good" : "Password strength: add length or variety"}</p>}
          </div>
          <div className="space-y-2"><Label htmlFor="confirmation">Confirm password</Label><Input id="confirmation" name="confirmation" type={visible ? "text" : "password"} autoComplete="new-password" required minLength={12} maxLength={128} disabled={busy}/></div>
          <label className="flex items-start gap-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300"><input name="privacyPolicyAccepted" type="checkbox" required disabled={busy} className="mt-1 size-4 accent-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"/><span>I have read and acknowledge the <Link href="/privacy" target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline underline-offset-2 dark:text-brand-300">Privacy &amp; Safety information</Link>.</span></label>
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? <><LoaderCircle className="animate-spin" aria-hidden="true"/>Creating account…</> : "Create Account"}</Button>
        </form>
        <p className="mt-5 text-center text-sm text-slate-600 dark:text-slate-300">Already registered? <Link className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href="/login">Sign In</Link></p>
      </CardContent>
    </Card>
  );
}
