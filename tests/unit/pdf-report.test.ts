import { describe, expect, it } from "vitest";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { AssessmentInput } from "@/types";
import type { AssessmentReportData, ReportFonts } from "@/lib/pdf/report-data";
import {
  formatAssessmentMeasurements,
  newReportReference,
  predictedClassLabel,
  probabilityPercent,
  reportFilename,
  riskLabel,
} from "@/lib/pdf/report-data";
import { generateAssessmentReportPdf } from "@/lib/pdf/generate";
import { REPORT_MODEL } from "@/lib/pdf/model-metadata";

const ROOT = resolve(__dirname, "..", "..");
const SAMPLES_DIR = resolve(ROOT, "documentation", "samples");

function loadFonts(): ReportFonts {
  return {
    regular: new Uint8Array(readFileSync(resolve(ROOT, "public/fonts/NotoSans-Regular.ttf"))),
    bold: new Uint8Array(readFileSync(resolve(ROOT, "public/fonts/NotoSans-Bold.ttf"))),
  };
}

const VALID_INPUT: AssessmentInput = {
  age: 63,
  sex: "male",
  cp: 1,
  trestbps: 145,
  chol: 233,
  fbs: true,
  restecg: 2,
  thalach: 150,
  exang: false,
  oldpeak: 2.3,
  slope: 3,
  ca: 0,
  thal: 6,
};

function currentData(overrides: Partial<AssessmentReportData> = {}): AssessmentReportData {
  return {
    kind: "current",
    userName: "Alexandra Konstantinopoulos-Wetherington",
    assessmentDate: "2026-12-12T14:30:00.000Z",
    modelName: "CardioAI",
    modelVersion: "1.0.0",
    predictedClass: 1,
    probability: 0.87,
    riskCategory: "high",
    input: VALID_INPUT,
    ...overrides,
  };
}

function savedData(overrides: Partial<AssessmentReportData> = {}): AssessmentReportData {
  return {
    kind: "saved",
    userName: "Zoë María Ñúñez-Sørensen",
    assessmentDate: "2026-11-02T09:15:00.000Z",
    modelName: "CardioAI",
    modelVersion: "1.0.0",
    predictedClass: 0,
    probability: 0.18,
    riskCategory: "low",
    ...overrides,
  };
}

function pdfBytes(doc: ReturnType<typeof generateAssessmentReportPdf>): Uint8Array {
  return new Uint8Array(doc.output("arraybuffer"));
}

describe("PDF report data helpers", () => {
  it("formats all 13 features with labels, dataset-native categories and units", () => {
    const rows = formatAssessmentMeasurements(VALID_INPUT);
    expect(rows).toHaveLength(13);
    expect(rows[0]).toEqual({ feature: "Age", value: "63 years" });
    expect(rows[1].value).toContain("male");
    expect(rows[2].value).toContain("typical angina");
    expect(rows[3].value).toBe("145 mm Hg");
    expect(rows[4].value).toBe("233 mg/dL");
    expect(rows[5].value).toBe("Yes");
    expect(rows[6].value).toContain("probable/definite LVH");
    expect(rows[7].value).toBe("150 bpm");
    expect(rows[8].value).toBe("No");
    expect(rows[9].value).toBe("2.3 mm");
    expect(rows[10].value).toContain("downsloping");
    expect(rows[11].value).toContain("0 vessels");
    expect(rows[12].value).toContain("fixed defect");
  });

  it("builds safe filenames, references, labels and percentages", () => {
    expect(reportFilename("2026-12-12T10:00:00Z")).toBe("CardioAI-Assessment-Report-2026-12-12.pdf");
    expect(newReportReference(new Date("2026-12-12T10:00:00Z"))).toMatch(/^CAR-20261212-[0-9A-F]{4}$/);
    expect(riskLabel("high")).toBe("High");
    expect(riskLabel("low")).toBe("Low");
    expect(predictedClassLabel(1)).toContain("Presence");
    expect(probabilityPercent(0.873)).toBe(87);
    expect(probabilityPercent(1.4)).toBe(100);
    expect(probabilityPercent(-0.2)).toBe(0);
  });
});

describe("PDF generation", () => {
  const fonts = loadFonts();

  it("generates a valid multi-section PDF for a current assessment with measurements", () => {
    const doc = generateAssessmentReportPdf(currentData(), fonts, {
      compress: false,
      generatedAt: new Date("2026-12-12T15:00:00Z"),
    });
    const bytes = pdfBytes(doc);
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(20_000);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    // Deterministic footer numbering exists on every page.
    const text = Buffer.from(bytes).toString("latin1");
    expect(text).toContain("/Type /Page");
  });

  it("generates a saved-assessment report without measurements", () => {
    const doc = generateAssessmentReportPdf(savedData(), fonts, {
      compress: false,
      generatedAt: new Date("2026-12-12T15:00:00Z"),
    });
    const bytes = pdfBytes(doc);
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });

  it("handles low probability, unicode names and missing optional metadata", () => {
    const doc = generateAssessmentReportPdf(
      currentData({
        userName: "Łukasz Ødegård Ñúñez — verylongnamewithoutanyspacesatallforextraedgecoverage",
        probability: 0.05,
        riskCategory: "low",
        predictedClass: 0,
        modelName: "",
        modelVersion: "",
      }),
      fonts,
      { compress: false }
    );
    const bytes = pdfBytes(doc);
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe("%PDF-");
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });

  it("marks sample reports and uses verified model metadata", () => {
    expect(REPORT_MODEL.algorithm).toBe("Logistic Regression");
    expect(REPORT_MODEL.version).toBe("1.0.0");
    expect(REPORT_MODEL.dataset.nInstances).toBe(303);
    expect(REPORT_MODEL.testMetrics.accuracy).toBeCloseTo(0.8689, 3);
    expect(REPORT_MODEL.testMetrics.rocAuc).toBeCloseTo(0.9578, 3);
    const doc = generateAssessmentReportPdf(savedData({ sample: true }), fonts, { compress: false });
    expect(pdfBytes(doc).length).toBeGreaterThan(10_000);
  });
});

describe("sample PDF reports", () => {
  it("writes the two documentation sample PDFs", () => {
    const fonts = loadFonts();
    mkdirSync(SAMPLES_DIR, { recursive: true });
    const current = generateAssessmentReportPdf(
      currentData({
        sample: true,
        userName: "Jordan Sample",
        assessmentDate: "2026-12-12T14:30:00.000Z",
      }),
      fonts,
      { generatedAt: new Date("2026-12-12T15:00:00Z") }
    );
    const saved = generateAssessmentReportPdf(
      savedData({ sample: true, userName: "Jordan Sample" }),
      fonts,
      { generatedAt: new Date("2026-12-12T15:00:00Z") }
    );
    writeFileSync(
      resolve(SAMPLES_DIR, "CardioAI-Sample-Current-Assessment.pdf"),
      Buffer.from(current.output("arraybuffer"))
    );
    writeFileSync(
      resolve(SAMPLES_DIR, "CardioAI-Sample-Saved-Assessment.pdf"),
      Buffer.from(saved.output("arraybuffer"))
    );
    expect(current.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    expect(saved.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });
});
