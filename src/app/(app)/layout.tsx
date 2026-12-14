import { AppShell } from "@/components/layout/app-shell";
import { ToastProvider } from "@/components/feedback/toast";
import { AuthSessionGuard } from "@/components/auth/auth-session-guard";
import { requireUser } from "@/lib/auth/server";

export const instant = false;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AuthSessionGuard initialUser={user}>
      <ToastProvider>
        <AppShell>{children}</AppShell>
      </ToastProvider>
    </AuthSessionGuard>
  );
}
