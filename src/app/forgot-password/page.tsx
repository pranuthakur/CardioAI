import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthFormFrame } from "@/components/auth/auth-form-frame";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { getCurrentUser } from "@/lib/auth/server";
import { isPasswordRecoveryEmailEnabled } from "@/lib/email/password-reset";
export const metadata: Metadata = { title: "Forgot Password" };
export const instant = false;
export default async function ForgotPasswordPage() {
  if (await getCurrentUser()) redirect("/");
  return <AuthFormFrame><ForgotPasswordForm emailEnabled={isPasswordRecoveryEmailEnabled()} /></AuthFormFrame>;
}
