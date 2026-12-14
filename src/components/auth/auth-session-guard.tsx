"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth/client";
import { clearClientAssessmentState, clearLegacyAssessmentState } from "@/lib/client/assessment-state";

interface InitialUser {
  id: string;
  name: string;
  email: string;
}

export function AuthSessionGuard({
  initialUser,
  children,
}: {
  initialUser: InitialUser;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { data, isPending } = authClient.useSession();
  const authenticated = Boolean(data?.user) || (isPending && Boolean(initialUser));
  const userId = data?.user?.id;

  React.useEffect(() => {
    if (userId) {
      const owner = window.sessionStorage.getItem("cardioai:session-owner");
      if (owner && owner !== userId) clearClientAssessmentState();
      window.sessionStorage.setItem("cardioai:session-owner", userId);
      clearLegacyAssessmentState();
    }
  }, [userId]);

  React.useEffect(() => {
    if (!isPending && !data?.user) {
      clearClientAssessmentState();
      router.replace("/login");
    }
  }, [data?.user, isPending, router]);

  if (!authenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
        <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
          Checking your CardioAI session...
        </p>
      </main>
    );
  }

  return children;
}
