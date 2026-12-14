import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { AssessmentReportData, ReportFonts } from "./report-data";
import {
  formatAssessmentMeasurements,
  newReportReference,
  predictedClassLabel,
  probabilityPercent,
  riskLabel,
} from "./report-data";
import { REPORT_MODEL } from "./model-metadata";
import { SITE } from "@/config/site";

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 16;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM_LIMIT = PAGE_H - 22;

type RGB = [number, number, number];

const C: Record<string, RGB> = {
  brand: [15, 118, 110],
  brandDark: [13, 90, 84],
  ink: [15, 23, 42],
  body: [51, 65, 85],
  muted: [100, 116, 139],
  line: [226, 232, 240],
  panel: [248, 250, 252],
  white: [255, 255, 255],
  high: [153, 27, 27],
  highBg: [254, 242, 242],
  low: [15, 118, 110],
  lowBg: [240, 253, 250],
  amberBg: [255, 251, 235],
  amberLine: [253, 230, 138],
  amberText: [120, 53, 15],
};

const PDF_SAFE: Record<string, string> = {
  "—": "-",
  "–": "-",
  "·": "|",
  "•": "-",
  "’": "'",
  "‘": "'",
  "“": '"',
  "”": '"',
  "…": "...",
};

/** Replace glyphs that embedded-font subsetting cannot map reliably. */
function cleanPdfText(s: string): string {
  return s.replace(/[—–·•‘’“”…]/g, (c) => PDF_SAFE[c] ?? c);
}

function bytesToBinary(data: Uint8Array): string {
  let out = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < data.length; i += CHUNK) {
    out += String.fromCharCode(...data.subarray(i, i + CHUNK));
  }
  return out;
}

function riskColors(riskCategory: string) {
  return riskCategory === "high" ? { fg: C.high, bg: C.highBg } : { fg: C.low, bg: C.lowBg };
}

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.valueOf())) return iso;
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function fmtMetric(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

interface Ctx {
  doc: jsPDF;
  y: number;
}

function setColor(doc: jsPDF, rgb: readonly number[]) {
  doc.setTextColor(rgb[0], rgb[1], rgb[2]);
}

function ensureSpace(ctx: Ctx, needed: number): number {
  if (ctx.y + needed > BOTTOM_LIMIT) {
    ctx.doc.addPage();
    ctx.y = MARGIN;
  }
  return ctx.y;
}

function drawHeader(doc: jsPDF, ref: string) {
  // Brand band
  doc.setFillColor(...C.brand);
  doc.rect(0, 0, PAGE_W, 34, "F");

  // Heart mark: two circles + triangle, white
  doc.setFillColor(...C.white);
  doc.circle(17.5, 13.4, 3.1, "F");
  doc.circle(22.5, 13.4, 3.1, "F");
  doc.triangle(12.2, 14.6, 27.8, 14.6, 20, 22.4, "F");

  doc.setFont("NotoSans", "bold");
  doc.setFontSize(19);
  setColor(doc, C.white);
  doc.text("CardioAI", 32, 15.5);
  doc.setFont("NotoSans", "normal");
  doc.setFontSize(8.5);
  doc.text(SITE.academicTitle, 32, 22);
  doc.text("Smart Heart Risk Prediction", 32, 27.5);

  doc.setFont("NotoSans", "bold");
  doc.setFontSize(11);
  doc.text("Assessment Report", PAGE_W - MARGIN, 16, { align: "right" });
  doc.setFont("NotoSans", "normal");
  doc.setFontSize(7.5);
  doc.text("Educational machine-learning output — not a medical document", PAGE_W - MARGIN, 22.5, {
    align: "right",
  });
  doc.text(`Ref ${ref}`, PAGE_W - MARGIN, 27.5, { align: "right" });

  // Accent strip
  doc.setFillColor(236, 253, 251);
  doc.rect(0, 34, PAGE_W, 9, "F");
  doc.setFontSize(7.5);
  setColor(doc, C.brandDark);
  doc.text(
    "This report summarizes a statistical model estimate. It is not a diagnosis, screening result, or substitute for professional medical evaluation.",
    MARGIN,
    39.5
  );
}

function drawFooter(doc: jsPDF, ref: string) {
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...C.line);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, 285, PAGE_W - MARGIN, 285);
    doc.setFont("NotoSans", "normal");
    doc.setFontSize(7);
    setColor(doc, C.muted);
    doc.text(
      `${SITE.name} · ${SITE.tagline} · Educational use only · Confidential to the report recipient`,
      MARGIN,
      290
    );
    doc.text(`Page ${i} of ${pages} · ${ref}`, PAGE_W - MARGIN, 290, { align: "right" });
  }
}

function sectionTitle(ctx: Ctx, title: string) {
  ensureSpace(ctx, 16);
  const { doc } = ctx;
  doc.setFillColor(...C.brand);
  doc.rect(MARGIN, ctx.y - 3.4, 1.6, 4.6, "F");
  doc.setFont("NotoSans", "bold");
  doc.setFontSize(11.5);
  setColor(doc, C.ink);
  doc.text(title, MARGIN + 4.5, ctx.y);
  ctx.y += 7;
}

function paragraph(ctx: Ctx, text: string, size = 8.5, color: readonly number[] = C.body, gap = 1.6) {
  const { doc } = ctx;
  doc.setFont("NotoSans", "normal");
  doc.setFontSize(size);
  setColor(doc, color);
  const lines = doc.splitTextToSize(text, CONTENT_W) as string[];
  ensureSpace(ctx, lines.length * (size * 0.3528 + gap) + 2);
  for (const line of lines) {
    doc.text(line, MARGIN, ctx.y);
    ctx.y += size * 0.3528 + gap;
  }
  ctx.y += 1.5;
}

function infoTable(ctx: Ctx, data: AssessmentReportData, ref: string, generatedAt: string) {
  const { doc } = ctx;
  ensureSpace(ctx, 34);
  const modelLabel = data.modelName
    ? `${data.modelName}${data.modelVersion ? ` · v${data.modelVersion}` : ""}`
    : data.modelVersion || "—";
  autoTable(doc, {
    startY: ctx.y,
    margin: { left: MARGIN, right: MARGIN },
    theme: "grid",
    head: [["Prepared for", "Assessment date & time", "Report generated", "Report reference", "Model"]],
    body: [
      [
        data.userName || "CardioAI user",
        fmtDateTime(data.assessmentDate),
        fmtDateTime(generatedAt),
        ref,
        modelLabel,
      ],
    ],
    styles: {
      font: "NotoSans",
      fontSize: 8,
      cellPadding: 2.4,
      textColor: C.body,
      lineColor: C.line,
      lineWidth: 0.2,
      valign: "middle",
    },
    headStyles: {
      fontStyle: "bold",
      fillColor: C.brand,
      textColor: C.white,
      fontSize: 7.5,
    },
    columnStyles: {
      0: { cellWidth: 42 },
      4: { cellWidth: "wrap" },
    },
  });
  ctx.y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? ctx.y) + 6;
}

function predictionSummary(ctx: Ctx, data: AssessmentReportData) {
  const { doc } = ctx;
  sectionTitle(ctx, "Prediction summary");

  const pct = probabilityPercent(data.probability);
  const { fg, bg } = riskColors(data.riskCategory);

  // Big probability + badge row
  ensureSpace(ctx, 30);
  doc.setFont("NotoSans", "bold");
  doc.setFontSize(30);
  setColor(doc, fg);
  doc.text(`${pct}%`, MARGIN, ctx.y + 8);
  doc.setFont("NotoSans", "normal");
  doc.setFontSize(8);
  setColor(doc, C.muted);
  doc.text("model-estimated probability of the presence indicator", MARGIN, ctx.y + 13);

  // Risk badge (right side)
  const label = `${riskLabel(data.riskCategory).toUpperCase()} RISK`;
  doc.setFont("NotoSans", "bold");
  doc.setFontSize(10);
  const labelW = doc.getTextWidth(label) + 8;
  const bx = PAGE_W - MARGIN - labelW;
  doc.setFillColor(...bg);
  doc.setDrawColor(...fg);
  doc.setLineWidth(0.5);
  doc.roundedRect(bx, ctx.y + 1, labelW, 8, 2, 2, "FD");
  setColor(doc, fg);
  doc.text(label, bx + labelW / 2, ctx.y + 6.4, { align: "center" });

  doc.setFont("NotoSans", "normal");
  doc.setFontSize(8.5);
  setColor(doc, C.body);
  doc.text(`Predicted class: ${predictedClassLabel(data.predictedClass)}`, PAGE_W - MARGIN, ctx.y + 15, {
    align: "right",
  });
  ctx.y += 20;

  // Probability bar
  ensureSpace(ctx, 14);
  const barX = MARGIN;
  const barW = CONTENT_W;
  const barH = 6;
  doc.setFillColor(...C.panel);
  doc.roundedRect(barX, ctx.y, barW, barH, 1.5, 1.5, "F");
  const fillW = Math.max(2, (barW * pct) / 100);
  doc.setFillColor(...fg);
  doc.roundedRect(barX, ctx.y, fillW, barH, 1.5, 1.5, "F");
  doc.setFontSize(7);
  setColor(doc, C.muted);
  doc.text("0%", barX, ctx.y + barH + 4);
  doc.text("100%", barX + barW, ctx.y + barH + 4, { align: "right" });
  ctx.y += barH + 8;

  paragraph(
    ctx,
    interpretationText(data.probability, data.riskCategory),
    8.5,
    C.body
  );
  ctx.y += 2;
}

function interpretationText(probability: number, riskCategory: string): string {
  const pct = Math.round(probability * 100);
  const base = `The model estimates a ${pct}% probability of the presence indicator for this assessment (risk category: ${riskLabel(riskCategory).toLowerCase()}). `;
  if (probability >= 0.7)
    return (
      base +
      "This is a comparatively high statistical output for the submitted profile. It is not a diagnosis and does not indicate severity or confirm heart disease."
    );
  if (probability >= 0.4)
    return (
      base +
      "This is an intermediate statistical output. Probabilistic outputs near the decision boundary are the least certain and should be discussed with a clinician."
    );
  return (
    base +
    "This is a comparatively low statistical output for the submitted profile. A low output does not mean the person is medically safe — the model can produce false negatives and was trained on a limited dataset."
  );
}

function measurementsSection(ctx: Ctx, data: AssessmentReportData) {
  sectionTitle(ctx, "Assessment inputs");
  if (data.kind === "saved" || !data.input) {
    const { doc } = ctx;
    ensureSpace(ctx, 20);
    doc.setFillColor(...C.panel);
    doc.setDrawColor(...C.line);
    doc.setLineWidth(0.3);
    const h = 18;
    doc.roundedRect(MARGIN, ctx.y, CONTENT_W, h, 2, 2, "FD");
    doc.setFont("NotoSans", "normal");
    doc.setFontSize(8);
    setColor(doc, C.body);
    const msg =
      "Original input measurements are not retained for saved assessments. CardioAI stores only the model outcome, probability, risk category, model version and timestamp — never raw health measurements. The values submitted for this assessment cannot be reconstructed.";
    const lines = doc.splitTextToSize(msg, CONTENT_W - 8) as string[];
    lines.forEach((line, i) => doc.text(line, MARGIN + 4, ctx.y + 6.5 + i * 4));
    ctx.y += h + 6;
    return;
  }

  paragraph(
    ctx,
    "The 13 model features exactly as validated and submitted for this assessment. Values are shown for this report only and are not written to CardioAI history or any persistent store.",
    8,
    C.muted
  );
  const rows = formatAssessmentMeasurements(data.input).map((m, i) => [
    String(i + 1),
    m.feature,
    m.value,
  ]);
  const { doc } = ctx;
  ensureSpace(ctx, 30);
  autoTable(doc, {
    startY: ctx.y,
    margin: { left: MARGIN, right: MARGIN },
    theme: "striped",
    head: [["#", "Feature", "Submitted value"]],
    body: rows,
    styles: {
      font: "NotoSans",
      fontSize: 8,
      cellPadding: 1.8,
      textColor: C.body,
      lineColor: C.line,
      lineWidth: 0.2,
    },
    headStyles: { fillColor: C.brandDark, textColor: C.white, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [250, 251, 252] },
    columnStyles: { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 62 } },
  });
  ctx.y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? ctx.y) + 6;
}

function modelSection(ctx: Ctx) {
  const { doc } = ctx;
  // Keep the section heading with its opening explanation when little space
  // remains after the assessment inputs table.
  ensureSpace(ctx, 38);
  sectionTitle(ctx, "Machine-learning model");
  const m = REPORT_MODEL.testMetrics;
  paragraph(
    ctx,
    `${REPORT_MODEL.displayName} uses a ${REPORT_MODEL.algorithm} classifier (model version ${REPORT_MODEL.version}) trained on the ${REPORT_MODEL.dataset.name} — the ${REPORT_MODEL.dataset.subset} subset (${REPORT_MODEL.dataset.nInstances} records, ${REPORT_MODEL.dataset.nFeatures} features, license ${REPORT_MODEL.dataset.license}). The target distinguishes absence (<50% coronary narrowing) from presence (>50% narrowing) in angiographic findings.`,
    8.5
  );

  ensureSpace(ctx, 34);
  const rows = [
    ["Algorithm", REPORT_MODEL.algorithm],
    ["Model version", REPORT_MODEL.version],
    ["Training data", `${REPORT_MODEL.dataset.subset} — ${REPORT_MODEL.dataset.nInstances} records, ${REPORT_MODEL.dataset.nFeatures} features`],
    ["Held-out test accuracy", fmtMetric(m.accuracy)],
    ["Held-out test precision", fmtMetric(m.precision)],
    ["Held-out test recall", fmtMetric(m.recall)],
    ["Held-out test F1 score", fmtMetric(m.f1)],
    ["Held-out test ROC-AUC", fmtMetric(m.rocAuc)],
  ];
  autoTable(doc, {
    startY: ctx.y,
    margin: { left: MARGIN, right: MARGIN },
    theme: "plain",
    body: rows,
    styles: {
      font: "NotoSans",
      fontSize: 8,
      cellPadding: 1.6,
      textColor: C.body,
      lineColor: C.line,
      lineWidth: 0.15,
    },
    columnStyles: {
      0: { fontStyle: "bold", textColor: C.ink, cellWidth: 52 },
      1: { cellWidth: "wrap" },
    },
  });
  ctx.y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? ctx.y) + 4;

  paragraph(
    ctx,
    "These figures are population-level results on a held-out split of the training dataset (5-fold cross-validation ROC-AUC " +
      fmtMetric(REPORT_MODEL.cvMetrics.rocAucMean) +
      ", accuracy " +
      fmtMetric(REPORT_MODEL.cvMetrics.accuracyMean) +
      "). They describe how the model performed on that historical dataset — they are not a measure of this individual's risk, do not represent clinically validated performance, and must not be read as the probability that this user has heart disease.",
    8,
    C.muted
  );
  paragraph(
    ctx,
    `Dataset limitation: ${REPORT_MODEL.dataset.demographicLimitations} The model was developed on a limited historical dataset and is not clinically validated.`,
    8,
    C.muted
  );
}

function disclaimerSection(ctx: Ctx, data: AssessmentReportData) {
  const { doc } = ctx;
  sectionTitle(ctx, "Important disclaimer");
  ensureSpace(ctx, 34);
  const boxH = 46;
  if (ctx.y + boxH > BOTTOM_LIMIT) {
    doc.addPage();
    ctx.y = MARGIN;
  }
  doc.setFillColor(...C.amberBg);
  doc.setDrawColor(...C.amberLine);
  doc.setLineWidth(0.4);
  doc.roundedRect(MARGIN, ctx.y, CONTENT_W, boxH, 2, 2, "FD");

  doc.setFont("NotoSans", "bold");
  doc.setFontSize(9);
  setColor(doc, C.amberText);
  doc.text("Please read before using this report", MARGIN + 5, ctx.y + 8);

  doc.setFont("NotoSans", "normal");
  doc.setFontSize(8);
  setColor(doc, C.body);
  const body =
    `${SITE.name} is an educational machine-learning project. The prediction in this report is a statistical model output, not a medical diagnosis, screening result, or certificate of health. It does not establish actual future cardiovascular risk, does not confirm or rule out heart disease, and may be inaccurate for any individual. Model outputs do not replace professional medical evaluation. The model has dataset and generalization limitations and is not clinically validated. Do not use this report to start, stop, or change medication or treatment. If you have symptoms or health concerns, consult a qualified healthcare professional. ` +
    REPORT_MODEL.disclaimer;
  const lines = doc.splitTextToSize(body, CONTENT_W - 10) as string[];
  let ty = ctx.y + 14;
  for (const line of lines.slice(0, 9)) {
    doc.text(line, MARGIN + 5, ty);
    ty += 4.1;
  }
  ctx.y += boxH + 6;
  void data;
}

/**
 * Build the assessment report PDF. Pure with respect to fonts — callers pass
 * font bytes so the same code runs in the browser and in Node tests.
 */
export function generateAssessmentReportPdf(
  data: AssessmentReportData,
  fonts: ReportFonts,
  opts: { compress?: boolean; generatedAt?: Date } = {}
): jsPDF {
  const generatedAt = (opts.generatedAt ?? new Date()).toISOString();
  const ref = newReportReference(new Date(generatedAt));

  const doc = new jsPDF({ unit: "mm", format: "a4", compress: opts.compress ?? true });
  doc.addFileToVFS("NotoSans-Regular.ttf", bytesToBinary(fonts.regular));
  doc.addFileToVFS("NotoSans-Bold.ttf", bytesToBinary(fonts.bold));
  doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
  doc.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
  doc.setFont("NotoSans", "normal");

  // Sanitize every string handed to the PDF engine (including autotable cells,
  // which route through doc.text) so embedded-font subsetting never emits
  // unmappable glyphs.
  const origText = doc.text.bind(doc) as (...args: unknown[]) => void;
  doc.text = ((text: unknown, ...rest: unknown[]) =>
    origText(
      Array.isArray(text) ? text.map((t) => cleanPdfText(String(t))) : cleanPdfText(String(text)),
      ...rest
    )) as typeof doc.text;
  const origSplit = doc.splitTextToSize.bind(doc) as (...args: unknown[]) => string[];
  doc.splitTextToSize = ((text: unknown, width: number, ...rest: unknown[]) =>
    origSplit(cleanPdfText(String(text)), width, ...rest)) as typeof doc.splitTextToSize;

  drawHeader(doc, ref);

  const ctx: Ctx = { doc, y: 50 };
  if (data.sample) {
    ensureSpace(ctx, 12);
    doc.setFont("NotoSans", "bold");
    doc.setFontSize(8);
    setColor(doc, C.amberText);
    doc.text("DEMONSTRATION SAMPLE — fictional data, generated for documentation purposes only.", MARGIN, ctx.y);
    ctx.y += 8;
  }

  infoTable(ctx, data, ref, generatedAt);
  predictionSummary(ctx, data);
  measurementsSection(ctx, data);
  modelSection(ctx);
  disclaimerSection(ctx, data);

  drawFooter(doc, ref);
  return doc;
}

export { fmtDateTime as formatReportDateTime };
