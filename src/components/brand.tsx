import { HeartPulse } from "lucide-react";
import { cn } from "@/lib/utils";
import { SITE } from "@/config/site";

export function Logo({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-teal-600 text-white shadow-sm">
        <HeartPulse className="size-5" aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-tight">
        <span className={cn("text-lg font-bold tracking-tight", inverse ? "text-white" : "text-brand-900 dark:text-brand-100")}>
          {SITE.name}
        </span>
        <span className={cn("hidden text-[11px] font-medium sm:block", inverse ? "text-teal-100/75" : "text-slate-500 dark:text-slate-400")}>
          {SITE.tagline}
        </span>
      </span>
    </span>
  );
}
