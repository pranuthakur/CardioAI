"use client";

import type { AssessmentReportData, ReportFonts } from "./report-data";
import { reportFilename } from "./report-data";
import { generateAssessmentReportPdf } from "./generate";

let fontsPromise: Promise<ReportFonts> | null = null;

/** Fetch and cache the embedded report fonts (OFL-licensed Noto Sans). */
export function getReportFonts(): Promise<ReportFonts> {
  if (!fontsPromise) {
    fontsPromise = (async () => {
      const [regular, bold] = await Promise.all([
        fetch("/fonts/NotoSans-Regular.ttf", { cache: "force-cache" }).then((r) => {
          if (!r.ok) throw new Error("report font unavailable");
          return r.arrayBuffer();
        }),
        fetch("/fonts/NotoSans-Bold.ttf", { cache: "force-cache" }).then((r) => {
          if (!r.ok) throw new Error("report font unavailable");
          return r.arrayBuffer();
        }),
      ]);
      return { regular: new Uint8Array(regular), bold: new Uint8Array(bold) };
    })();
    fontsPromise.catch(() => {
      fontsPromise = null;
    });
  }
  return fontsPromise;
}

/**
 * Generate and download the PDF entirely in the browser — assessment data
 * never leaves the device and nothing is stored server-side.
 */
export async function downloadAssessmentReport(data: AssessmentReportData): Promise<void> {
  const fonts = await getReportFonts();
  const doc = generateAssessmentReportPdf(data, fonts);
  doc.save(reportFilename(data.assessmentDate));
}
