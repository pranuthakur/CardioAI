import Link from "next/link";
import type { Metadata } from "next";
import {
  Activity,
  ArrowRight,
  BrainCircuit,
  ClipboardList,
  HeartPulse,
  ShieldCheck,
} from "lucide-react";
import { Logo } from "@/components/brand";
import { Reveal } from "@/components/motion/reveal";
import { Disclaimer } from "@/components/layout/disclaimer";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SITE } from "@/config/site";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { AuthNav } from "@/components/auth/auth-nav";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: { absolute: `${SITE.name} — ${SITE.tagline}` },
  description: SITE.description,
};
export const instant = false;

const PURPOSES = [
  {
    icon: BrainCircuit,
    title: "Real ML pipeline",
    description:
      "A genuine machine-learning project — dataset, training, evaluation and a model serving API — not a mockup.",
  },
  {
    icon: ClipboardList,
    title: "Structured assessment",
    description:
      "A guided health-input form with validation, units and helper text that maps directly onto model features.",
  },
  {
    icon: ShieldCheck,
    title: "Responsible by design",
    description:
      "Prominent disclaimers, honest empty states and no fabricated predictions — CardioAI never pretends to diagnose.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Enter measurements",
    description: "Complete the structured assessment with clinical values such as blood pressure, cholesterol and ECG results.",
  },
  {
    step: "02",
    title: "Model evaluates risk",
    description: "Your inputs are validated and sent to the prediction API, which returns a calibrated risk estimate.",
  },
  {
    step: "03",
    title: "Review & learn",
    description: "Inspect the result, its explanation and model metadata — then discuss concerns with a healthcare professional.",
  },
];

export default async function HomePage() {
  await requireUser();
  return (
    <div className="min-h-screen bg-white">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      {/* Top navigation */}
      <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav aria-label="Primary" className="flex items-center gap-2">
            <div className="hidden items-center gap-2 lg:flex">
              <Link href="/dashboard" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-800 dark:text-slate-200 dark:hover:bg-slate-800">Dashboard</Link>
              <Link href="/about" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-brand-800 dark:text-slate-200 dark:hover:bg-slate-800">About</Link>
              <ThemeSwitcher />
              <AuthNav />
              <Link href="/assessment" className={buttonVariants({ size: "sm" })}><ClipboardList className="size-4" aria-hidden="true" />Start Assessment</Link>
            </div>
            <details className="relative lg:hidden">
              <summary className="flex h-10 cursor-pointer list-none items-center rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-slate-700 dark:text-slate-100">Menu</summary>
              <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <Link href="/dashboard" className="block rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">Dashboard</Link>
                <Link href="/about" className="block rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">About</Link>
                <AuthNav stacked />
                <ThemeSwitcher />
                <Link href="/assessment" className={buttonVariants({ size: "sm", className: "mt-1 w-full" })}><ClipboardList className="size-4" aria-hidden="true" />Start Assessment</Link>
              </div>
            </details>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand-100/60 via-white to-white"
            aria-hidden="true"
          />
          <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2 lg:items-center">
            <Reveal>
              <Badge variant="secondary" className="mb-5">
                <HeartPulse className="mr-1 size-3.5" aria-hidden="true" />
                Academic ML project · {SITE.phase}
              </Badge>
              <h1 className="text-4xl font-extrabold tracking-tight text-brand-950 sm:text-5xl lg:text-6xl">
                Smart Heart{" "}
                <span className="bg-gradient-to-r from-brand-700 to-teal-600 bg-clip-text text-transparent">
                  Risk Prediction
                </span>
              </h1>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600">
                {SITE.name} is an educational heart disease risk prediction system. Enter
                structured health measurements, let a machine-learning model evaluate risk, and
                understand how responsible AI-assisted health tools are built.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/assessment" className={buttonVariants({ size: "lg" })}>
                  <ClipboardList className="size-4" aria-hidden="true" />
                  Start Assessment
                </Link>
                <Link href="/dashboard" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  View Dashboard
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
              <p className="mt-4 text-xs text-slate-400">
                Account access · Optional saved history · Educational use only
              </p>
            </Reveal>

            {/* Decorative preview card */}
            <Reveal delay={0.15}>
              <Card className="border-slate-200 shadow-xl shadow-brand-950/5">
                <CardHeader className="border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">Assessment preview</CardTitle>
                    <Badge variant="secondary">Trained model</Badge>
                  </div>
                  <CardDescription>
                    A real prediction is produced by CardioAI&apos;s trained Logistic Regression model.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 pt-5">
                  {[
                    { label: "Resting blood pressure", value: "130 mm Hg" },
                    { label: "Serum cholesterol", value: "240 mg/dL" },
                    { label: "Maximum heart rate", value: "150 bpm" },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between text-sm">
                      <span className="text-slate-500">{row.label}</span>
                      <span className="font-medium text-slate-800">{row.value}</span>
                    </div>
                  ))}
                  <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-sm text-slate-500">
                    <Activity className="mx-auto mb-2 size-5 text-slate-400" aria-hidden="true" />
                    Run an assessment to review a real model output.
                  </div>
                </CardContent>
              </Card>
            </Reveal>
          </div>
        </section>

        {/* Purpose */}
        <section className="border-y border-slate-100 bg-slate-50/60 py-16 sm:py-20">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <Reveal>
              <div className="mx-auto max-w-2xl text-center">
                <h2 className="text-2xl font-bold tracking-tight text-brand-950 sm:text-3xl">
                  What CardioAI is — and isn&apos;t
                </h2>
                <p className="mt-3 text-slate-600">
                  A college project that demonstrates how machine learning can estimate heart
                  disease risk from routine clinical measurements — built openly, documented
                  honestly, and deployed for learning.
                </p>
              </div>
            </Reveal>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {PURPOSES.map((p, i) => {
                const Icon = p.icon;
                return (
                  <Reveal key={p.title} delay={i * 0.08}>
                    <Card className="h-full transition-shadow hover:shadow-md">
                      <CardHeader>
                        <span className="mb-2 flex size-10 items-center justify-center rounded-lg bg-brand-700 text-white">
                          <Icon className="size-5" aria-hidden="true" />
                        </span>
                        <CardTitle className="text-base">{p.title}</CardTitle>
                        <CardDescription className="leading-relaxed">{p.description}</CardDescription>
                      </CardHeader>
                    </Card>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <Reveal>
              <div className="mx-auto max-w-2xl text-center">
                <h2 className="text-2xl font-bold tracking-tight text-brand-950 sm:text-3xl">
                  How it works
                </h2>
              </div>
            </Reveal>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <Reveal key={s.step} delay={i * 0.08}>
                  <div className="relative h-full rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                    <span className="text-3xl font-extrabold text-brand-200">{s.step}</span>
                    <h3 className="mt-2 font-semibold text-brand-950">{s.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{s.description}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Disclaimer */}
        <section className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20">
          <Reveal>
            <Disclaimer variant="card" className="border-amber-300 bg-amber-50" />
          </Reveal>
        </section>
      </main>
    </div>
  );
}
