import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthFormFrame } from "@/components/auth/auth-form-frame";
import { RegisterForm } from "@/components/auth/register-form";
import { getCurrentUser } from "@/lib/auth/server";

export const metadata: Metadata = { title: "Create Account" };
export const instant = false;

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/");
  return <AuthFormFrame><RegisterForm /></AuthFormFrame>;
}
