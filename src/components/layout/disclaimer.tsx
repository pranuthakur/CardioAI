import { ShieldCheck } from "lucide-react";
import { DISCLAIMER_TEXT } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface DisclaimerProps { className?: string }

export function Disclaimer({ className }: DisclaimerProps) {
  return (
    <p role="note" aria-label="Medical disclaimer" className={cn("text-xs leading-relaxed text-slate-600", className)}>
      <ShieldCheck className="mr-1 inline size-3.5 align-[-2px] text-teal-700" aria-hidden="true" />
      {DISCLAIMER_TEXT}
    </p>
  );
}
