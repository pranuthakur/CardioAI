import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Disclaimer } from "@/components/layout/disclaimer";
import { requireUser } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "About CardioAI",
  description: "Project objectives, technology stack, ML methodology, dataset and limitations.",
};
export const instant = false;

const OBJECTIVES = [
  "Demonstrate an end-to-end machine-learning application — from structured health inputs to a trained risk model.",
  "Provide a clean, accessible interface suitable for both web and future Android (Capacitor) deployment.",
  "Practice responsible ML engineering: validation, honest empty states, and clear educational disclaimers.",
];

const STACK = [
  "Next.js 16 (App Router)",
  "React 19 + TypeScript (strict)",
  "Tailwind CSS v4",
  "shadcn-style UI components",
  "Lucide icons",
  "Framer Motion",
  "Zod validation",
  "Vercel serverless functions",
];

const METHODOLOGY = [
  {
    step: "1",
    title: "Data preparation",
    body: "The trained model uses the UCI Heart Disease / Cleveland feature convention. The same preprocessing and categorical mappings are applied during training and inference.",
  },
  {
    step: "2",
    title: "Model training",
    body: "CardioAI serves a trained Logistic Regression model. Its training and evaluation artifacts document the dataset, preprocessing, metrics, and limitations.",
  },
  {
    step: "3",
    title: "Serving",
    body: "The FastAPI inference service loads the trained model. Authenticated requests reach it only through the Next.js /api/predict endpoint, which uses a server-side service credential.",
  },
  {
    step: "4",
    title: "Evaluation & limits",
    body: "The model remains an educational demonstration, not a clinical tool. Its statistical output can be wrong and must not be used to make healthcare decisions.",
  },
];

const LIMITATIONS = [
  "Trained on a limited, mostly male, Caucasian cohort — performance may differ across populations.",
  "Associations learned from data are not causal and can encode dataset biases.",
  "Self-reported or inaccurately measured inputs degrade predictions.",
  "The model does not account for medications, symptoms, family history, or imaging.",
  "Output must never replace professional cardiovascular evaluation.",
];

export default async function AboutPage() {
  await requireUser();
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-brand-950 sm:text-3xl">
          About CardioAI
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-600 sm:text-base">
          {`CardioAI — Smart Heart Risk Prediction — is a college academic project: a `}
          <span className="font-medium">Heart Disease Risk Prediction System</span>. It is not
          an official hospital website, commercial healthcare platform, or medical diagnosis
          service.
        </p>
      </div>

      <Disclaimer variant="banner" className="mb-0" />

      <section aria-labelledby="objectives">
        <h2 id="objectives" className="mb-4 text-lg font-semibold text-brand-950">
          Project objectives
        </h2>
        <ul className="space-y-3">
          {OBJECTIVES.map((obj) => (
            <li key={obj} className="flex gap-3 text-sm leading-relaxed text-slate-700">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-teal-500" aria-hidden="true" />
              {obj}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="stack">
        <h2 id="stack" className="mb-4 text-lg font-semibold text-brand-950">
          Technology stack
        </h2>
        <Card>
          <CardContent className="flex flex-wrap gap-2 p-5">
            {STACK.map((tech) => (
              <span
                key={tech}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700"
              >
                {tech}
              </span>
            ))}
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="methodology">
        <h2 id="methodology" className="mb-4 text-lg font-semibold text-brand-950">
          Machine-learning methodology
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {METHODOLOGY.map((m) => (
            <Card key={m.step}>
              <CardHeader className="pb-2">
                <span className="mb-1 flex size-8 items-center justify-center rounded-lg bg-brand-700 text-sm font-bold text-white">
                  {m.step}
                </span>
                <CardTitle className="text-base">{m.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <CardDescription className="text-sm leading-relaxed">{m.body}</CardDescription>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="dataset">
        <h2 id="dataset" className="mb-4 text-lg font-semibold text-brand-950">
          Dataset
        </h2>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">UCI Heart Disease dataset (Cleveland)</CardTitle>
            <CardDescription>
              Training uses the public UCI Heart Disease dataset (Cleveland subset), a
              de-identified clinical dataset with a binary heart-disease label. It is widely
              used for education but carries well-documented demographic limitations.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed text-slate-600">
            The 13 assessment fields match the trained model&apos;s input contract and dataset
            feature mappings.
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="limitations">
        <h2 id="limitations" className="mb-4 text-lg font-semibold text-brand-950">
          Model limitations
        </h2>
        <Card className="border-amber-200">
          <CardContent className="p-5">
            <ul className="space-y-2.5">
              {LIMITATIONS.map((lim) => (
                <li key={lim} className="flex gap-3 text-sm leading-relaxed text-slate-700">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                  {lim}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </section>

      <div className="flex flex-wrap gap-2">
        <Link href="/assessment" className={buttonVariants()}>
          Start an assessment
        </Link>
        <Link href="/privacy" className={buttonVariants({ variant: "outline" })}>
          Privacy &amp; Safety
        </Link>
      </div>
    </div>
  );
}
