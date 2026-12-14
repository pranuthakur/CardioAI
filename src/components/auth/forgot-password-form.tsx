"use client";
import * as React from "react";
import Link from "next/link";
import { LoaderCircle, MailCheck } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ForgotPasswordForm({ emailEnabled }: { emailEnabled: boolean }) {
  const [busy, setBusy] = React.useState(false);
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const email = String(new FormData(event.currentTarget).get("email") || "").trim().toLowerCase();
    try {
      const result = await authClient.requestPasswordReset({ email, redirectTo: `${window.location.origin}/reset-password` });
      if (result.error) setError("We could not process that request. Please try again later.");
      else setSent(true);
    } catch {
      setError("We could not process that request. Please try again later.");
    } finally {
      setBusy(false);
    }
  }

  return <Card>
    <CardHeader>
      <MailCheck className="size-6 text-brand-700 dark:text-brand-300" />
      <CardTitle>Reset your password</CardTitle>
      <CardDescription>Enter the email address associated with your CardioAI account.</CardDescription>
    </CardHeader>
    <CardContent>
      {!emailEnabled ? (
        <p role="status" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          Password recovery email is currently unavailable. No reset email was sent. Please try again later or contact the site administrator.
        </p>
      ) : sent ? (
        <p role="status" className="rounded-lg bg-teal-50 p-4 text-sm text-teal-900 dark:bg-teal-950 dark:text-teal-100">
          If an account matches that address, a reset email request was accepted for processing. Delivery is not guaranteed until the message reaches your inbox.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
          <div className="space-y-2">
            <Label htmlFor="email">Email address</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required maxLength={254} disabled={busy} />
          </div>
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
          <Button className="w-full" disabled={busy}>
            {busy ? <><LoaderCircle className="animate-spin" />Sending...</> : "Send Reset Link"}
          </Button>
        </form>
      )}
      <p className="mt-5 text-center text-sm"><Link className="underline" href="/login">Back to Login</Link></p>
    </CardContent>
  </Card>;
}
