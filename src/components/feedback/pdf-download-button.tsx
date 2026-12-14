"use client";

import * as React from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/feedback/toast";
import { downloadAssessmentReport } from "@/lib/pdf/client";
import type { AssessmentReportData } from "@/lib/pdf/report-data";

interface PdfDownloadButtonProps {
  data: AssessmentReportData;
  label?: string;
  variant?: "default" | "outline" | "ghost";
  size?: "sm" | "default" | "lg";
  className?: string;
}

export function PdfDownloadButton({
  data,
  label = "Download PDF Report",
  variant = "outline",
  size = "sm",
  className,
}: PdfDownloadButtonProps) {
  const toast = useToast();
  const [busy, setBusy] = React.useState(false);
  const inFlight = React.useRef(false);

  const handle = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await downloadAssessmentReport(data);
      toast("success", "Report downloaded", "This PDF may contain sensitive health information. It remains on your device until you delete it.");
    } catch {
      toast("error", "Report failed", "The PDF could not be generated. Please try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={() => void handle()}
      disabled={busy}
      aria-label={label}
      className={className}
    >
      {busy ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <Download className="size-4" aria-hidden="true" />
      )}
      {busy ? "Generating…" : label}
    </Button>
  );
}
