import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthFormFrame } from "@/components/auth/auth-form-frame";
import { LoginForm } from "@/components/auth/login-form";
import { getCurrentUser } from "@/lib/auth/server";

export const metadata: Metadata = { title: "Sign In" };
export const instant = false;

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  return <AuthFormFrame><LoginForm /></AuthFormFrame>;
}
