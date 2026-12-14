import { AlertTriangle, ShieldCheck } from "lucide-react";
import { DISCLAIMER_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface DisclaimerProps {
  variant?: "banner" | "card" | "compact";
  className?: string;
}

export function Disclaimer({ variant = "banner", className }: DisclaimerProps) {
  if (variant === "compact") {
    return (
      <p className={cn("text-xs leading-relaxed text-slate-500", className)}>
        <ShieldCheck className="mr-1 inline size-3.5 align-[-2px] text-teal-600" aria-hidden="true" />
        {DISCLAIMER_TEXT}
      </p>
    );
  }

  return (
    <aside
      role="note"
      aria-label="Medical disclaimer"
      className={cn(
        "rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900",
        variant === "banner" && "mb-8",
        className
      )}
    >
      <div className="flex gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold">Educational use only</p>
          <p className="mt-1 hidden text-sm leading-relaxed sm:block">{DISCLAIMER_TEXT}</p>
          <p className="mt-1 text-sm leading-relaxed sm:hidden">
            This educational estimate may be inaccurate. It is not a diagnosis or a substitute for professional medical advice.
          </p>
        </div>
      </div>
    </aside>
  );
}
