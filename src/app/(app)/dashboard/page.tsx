import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  ClipboardList,
  History,
  Info,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { DashboardStats } from "@/features/dashboard/dashboard-stats";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "CardioAI application overview and module navigation.",
};
export const instant = false;

const MODULES = [
  {
    href: "/assessment",
    icon: ClipboardList,
    title: "Risk Assessment",
    description: "Enter structured health inputs for a heart disease risk evaluation.",
    cta: "Start assessment",
  },
  {
    href: "/results",
    icon: Activity,
    title: "Prediction Results",
    description: "Model probability, risk category and version for your latest assessment.",
    cta: "View results",
  },
  {
    href: "/history",
    icon: History,
    title: "Assessment History",
    description: "Review, page through and delete your saved predictions.",
    cta: "Open history",
  },
  {
    href: "/about",
    icon: Info,
    title: "About CardioAI",
    description: "Project objectives, methodology, dataset and limitations.",
    cta: "Learn more",
  },
  {
    href: "/privacy",
    icon: ShieldCheck,
    title: "Privacy & Safety",
    description: "How your data is handled and responsible-use guidance.",
    cta: "Read policy",
  },
] as const;

export default async function DashboardPage() {
  const user = await requireUser();
  const today = new Date().toLocaleDateString(undefined,{weekday:"long",year:"numeric",month:"long",day:"numeric"});
  return (
    <div className="space-y-8">
      <PageHeader
        title={`Welcome back, ${user.name}`}
        description={`Your saved assessment overview · ${today}`}
      >
        <Link href="/assessment" className={buttonVariants()}>
          <ClipboardList className="size-4" aria-hidden="true" />
          New assessment
        </Link>
      </PageHeader>

      <DashboardStats />

      <section aria-labelledby="modules-heading">
        <h2 id="modules-heading" className="mb-4 text-lg font-semibold text-brand-950">
          Modules
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Card key={mod.href} className="flex flex-col transition-shadow hover:shadow-md">
                <CardHeader className="pb-3">
                  <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <CardTitle className="text-base">{mod.title}</CardTitle>
                  <CardDescription>{mod.description}</CardDescription>
                </CardHeader>
                <CardContent className="mt-auto pt-0">
                  <Link
                    href={mod.href}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-900 hover:underline"
                  >
                    {mod.cta}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      <Card className="border-teal-200 bg-teal-50/50">
        <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Stethoscope className="mt-0.5 size-5 shrink-0 text-teal-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-teal-950">Live prediction pipeline</p>
              <p className="text-sm text-teal-900/80">
                CardioAI is running end-to-end: assessments are validated, scored by the
                trained Logistic Regression model. Predictions are saved to your account only when you opt in.
              </p>
            </div>
          </div>
          <Badge variant="success" className="shrink-0 self-start sm:self-center">
            Model deployed
          </Badge>
        </CardContent>
      </Card>
    </div>
  );
}
