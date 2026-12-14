import Link from "next/link";
import type { Metadata } from "next";
import { Database, Eye, Lock, Server, Trash2, UserRound } from "lucide-react";
import { Logo } from "@/components/brand";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Disclaimer } from "@/components/layout/disclaimer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Privacy & Safety",
  description: "How CardioAI handles account and assessment data.",
};

const SECTIONS = [
  {
    icon: UserRound,
    title: "Account details",
    body: "Registration stores your name, normalized email address, a secure password hash, and account timestamps. CardioAI does not ask for extra personal or medical profile information.",
  },
  {
    icon: Server,
    title: "Assessment processing",
    body: "The 13 assessment values are sent to CardioAI's authenticated prediction service to calculate a result. Raw measurements are not written to the CardioAI database or saved history. For the results screen and current report, the browser temporarily keeps them in sessionStorage for up to 15 minutes; they are cleared when a new assessment starts, you sign out, or the signed-in account changes.",
  },
  {
    icon: Database,
    title: "Optional saved history",
    body: "Saving is off unless you select the opt-in on the assessment form. If selected, CardioAI stores only the model outcome, probability, risk category, model version, and timestamp under your account. You can delete saved records from History.",
  },
  {
    icon: Lock,
    title: "Account security",
    body: "Sessions use HttpOnly cookies and server-side database records. Neon hosts account credentials (password hashes), sessions, short-lived verification/reset records, and optional saved prediction metadata. Account history APIs check the signed-in account on every request. Inference service credentials stay on the server and are not sent to the browser.",
  },
  {
    icon: Trash2,
    title: "Existing records and deletion",
    body: "Assessment records created before account-based history remain preserved but are not linked to or visible from any account. You can delete records saved to your account one at a time or clear your account history.",
  },
  {
    icon: Server,
    title: "PDF reports and email",
    body: "Reports are generated in your browser and are not uploaded or saved to CardioAI automatically. A downloaded PDF can contain health measurements and remains on your device until you delete it. Password recovery emails are processed by Resend and contain a time-limited reset link. Raw assessment values are sent to the configured FastAPI inference service to calculate predictions. The hosting provider processes requests; its identity depends on where CardioAI is deployed.",
  },
  {
    icon: Eye,
    title: "What we do not do",
    body: "CardioAI does not sell data, share it with advertisers, or use it to train models. The prediction is an educational estimate, not a diagnosis or treatment recommendation.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-3 sm:px-6">
          <Logo />
          <nav aria-label="Account" className="flex shrink-0 items-center gap-1">
            <ThemeSwitcher className="m-0" compactLabels />
            <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl px-2 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 sm:px-3">Sign In</Link>
          </nav>
        </div>
      </header>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-5xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-brand-950 dark:text-slate-100">Privacy &amp; Safety</h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
            CardioAI requires an account to use the application. This page explains what account and assessment data is processed and when a prediction is saved.
          </p>
        </div>
        <Disclaimer variant="banner" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {SECTIONS.map(({ icon: Icon, title, body }) => (
            <Card key={title}>
              <CardHeader className="pb-2">
                <span className="mb-1 flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-200">
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
                <CardTitle className="text-base">{title}</CardTitle>
              </CardHeader>
              <CardContent><CardDescription className="text-sm leading-relaxed">{body}</CardDescription></CardContent>
            </Card>
          ))}
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          <Link href="/register" className="font-medium text-brand-700 underline dark:text-brand-300">Create an account</Link>
          {" "}or return to <Link href="/login" className="font-medium text-brand-700 underline dark:text-brand-300">Sign In</Link>.
        </p>
      </main>
    </div>
  );
}
