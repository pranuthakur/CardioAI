import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormFrame } from "@/components/auth/auth-form-frame";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
export const metadata: Metadata = { title: "Reset Password" };
export const instant = false;
export default function ResetPasswordPage() { return <Suspense fallback={<main className="flex min-h-screen items-center justify-center">Loading reset form…</main>}><AuthFormFrame><ResetPasswordForm /></AuthFormFrame></Suspense>; }
