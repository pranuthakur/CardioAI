import Link from "next/link";
import { Logo } from "@/components/brand";
import { SITE } from "@/config/site";
import { Disclaimer } from "@/components/layout/disclaimer";

const TECH = [
  "Next.js 16",
  "React 19",
  "TypeScript",
  "Tailwind CSS",
  "Zod",
  "Framer Motion",
  "Vercel",
];

export function SiteFooter({ className = "" }: { className?: string }) {
  return (
    <footer className={`w-full border-t border-slate-100 bg-brand-950 pt-10 pb-10 text-slate-300 ${className}`}>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <Logo className="[&_span]:text-white" />
          <p className="mt-2 text-xs text-slate-400">
            {SITE.academicTitle} · Built for education
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            Designed &amp; Developed by{" "}
            <span className="font-semibold text-brand-300">Arjun Manoj Nawale</span>
          </p>
          <Disclaimer className="mt-2 max-w-sm text-slate-300 [&_svg]:text-teal-300" />
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-3 gap-y-2 text-sm">
          <Link href="/dashboard" className="hover:text-white">Dashboard</Link>
          <Link href="/assessment" className="hover:text-white">Assessment</Link>
          <Link href="/about" className="hover:text-white">About</Link>
          <Link href="/privacy" className="hover:text-white">Privacy &amp; Safety</Link>
        </nav>
        <div className="flex flex-wrap gap-2">
          {TECH.map((technology) => (
            <span key={technology} className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] text-slate-400">
              {technology}
            </span>
          ))}
        </div>
      </div>
    </footer>
  );
}
