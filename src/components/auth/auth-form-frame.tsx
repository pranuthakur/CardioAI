import Link from "next/link";
import { ArrowRight, Check, HeartPulse, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand";
import { ThemeSwitcher } from "@/components/theme-switcher";

export function AuthFormFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 dark:bg-slate-950 sm:px-6 sm:py-10">
      <a className="skip-link" href="#auth-content">Skip to account form</a>
      <div className="mx-auto grid min-h-[min(820px,calc(100svh-3rem))] w-full max-w-6xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-950 via-brand-900 to-brand-800 p-10 text-white lg:flex xl:p-14">
          <div className="pointer-events-none absolute -right-24 -top-20 size-80 rounded-full border border-white/10" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-10 -top-6 size-52 rounded-full border border-white/10" aria-hidden="true" />
          <Link href="/" className="relative z-10 w-fit"><Logo inverse /></Link>

          <div className="relative z-10 max-w-md py-12">
            <div className="mb-6 flex size-14 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-teal-200">
              <HeartPulse className="size-7" aria-hidden="true" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-200">Smart Heart Risk Prediction</p>
            <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">Understand the model behind your estimate.</h1>
            <p className="mt-5 max-w-sm text-base leading-7 text-teal-50/80">A learning project that demonstrates how structured data can be used in a heart disease prediction workflow.</p>
            <ul className="mt-8 space-y-4 text-sm text-white/90">
              <li className="flex items-center gap-3"><Check className="size-4 text-teal-200" aria-hidden="true" />Validated 13-feature assessment</li>
              <li className="flex items-center gap-3"><Check className="size-4 text-teal-200" aria-hidden="true" />History saving stays optional</li>
              <li className="flex items-center gap-3"><ShieldCheck className="size-4 text-teal-200" aria-hidden="true" />Private account and session controls</li>
            </ul>
          </div>

          <p className="relative z-10 max-w-sm text-xs leading-5 text-teal-100/70">For education only. A model estimate is not a diagnosis or a substitute for professional medical advice.</p>
        </section>

        <section id="auth-content" tabIndex={-1} aria-label="Account access" className="flex min-w-0 flex-col justify-center px-0 py-2 sm:px-4 lg:px-10 xl:px-16">
          <div className="mb-7 flex items-center justify-between gap-4 lg:justify-end">
            <Link href="/" className="lg:hidden"><Logo /></Link>
            <ThemeSwitcher className="m-0" compactLabels />
          </div>
          <div className="mx-auto w-full max-w-md">
            {children}
            <p className="mt-6 text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              CardioAI is an educational tool, not a medical service. Read our{" "}
              <Link className="font-medium text-brand-800 underline underline-offset-2 dark:text-teal-200" href="/privacy">privacy and safety information <ArrowRight className="inline size-3" aria-hidden="true" /></Link>.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
