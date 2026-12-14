# PDF Assessment Reports — Phase 11 Implementation Report

Date: 2026-12-12
Scope: downloadable PDF assessment reports for current and saved assessments.

## 1. PDF library selection

**Selected: jsPDF 3.0.4 + jspdf-autotable 5.0.9**

Rationale:
- Generates valid PDFs fully client-side — no headless browser, no external
  conversion service, no assessment data transmitted to third parties.
- Mature, MIT-licensed, framework-agnostic; also runs under Node for tests.
- `jspdf-autotable` provides reliable tables with automatic page breaking.
- Compatible with the planned Capacitor Android app (runs in the WebView).
- Alternatives considered: `pdf-lib` (lower-level, no table/layout helpers —
  much more code for equivalent design) and `pdfmake`/`@react-pdf/renderer`
  (heavier dependency trees for the same result).

## 2. Architecture

Generation is **client-side only**:

- `src/lib/pdf/generate.ts` — pure `generateAssessmentReportPdf(data, fonts)`
  builder. Draws the full A4 report with jsPDF + autotable. Deterministic
  given `generatedAt`; fonts are injected so the same code runs in the browser
  and in Node tests.
- `src/lib/pdf/report-data.ts` — `AssessmentReportData` contract,
  13-feature measurement formatting (dataset-native category labels and
  units), report reference (`CAR-YYYYMMDD-XXXX`, generated per report, never
  persisted) and safe filename builder.
- `src/lib/pdf/model-metadata.ts` — verified model/dataset/evaluation metadata
  copied verbatim from `ml/artifacts/cardioai_model_metadata.json` and
  `ml/reports/metrics/test_metrics.json`.
- `src/lib/pdf/client.ts` — browser font loader (`/fonts/*.ttf`, cached) and
  `downloadAssessmentReport()` which builds and saves the PDF.
- `src/components/feedback/pdf-download-button.tsx` — shared button with
  loading/success/error states, duplicate-request guard, accessible label.

No server route was added: report data already flows through the existing
authenticated, ownership-checked APIs, so no new attack surface or storage was
introduced.

## 3. Report design

A4 portrait, print-friendly light palette regardless of site theme:

- Teal brand band with vector heart mark, "CardioAI", academic title
  "Heart Disease Risk Prediction System", tagline "Smart Heart Risk Prediction",
  "Assessment Report" label, per-report reference, and an educational-use strip.
- Report details table: prepared-for name, assessment date/time, report
  generation time, report reference, model name/version. No email, account id,
  or credentials.
- Prediction summary: large percentage, risk badge with text label (not
  color-only), predicted class, probability bar, educational interpretation.
- Assessment inputs: 13-row table with units and dataset-native category
  descriptions — current assessments only.
- Machine-learning model section: algorithm, version, dataset provenance,
  held-out test metrics (accuracy 86.9%, precision 81.3%, recall 92.9%,
  F1 86.7%, ROC-AUC 95.8%) plus CV figures, with explicit "population-level
  dataset metrics ≠ individual reliability / not clinically validated" notes.
- Prominent disclaimer box covering educational-use, no-diagnosis,
  no-future-risk-establishment, professional-care, and dataset limitations.
- Footer on every page: confidentiality line, "Page X of Y", report reference.
- Pagination guards prevent clipped/overlapping content; multi-page reports
  verified (samples are 2 pages).

## 4. Current assessment reports

- "Download PDF Report" button added to the results card header.
- Uses the real `/api/predict` output stored in session state.
- The validated 13-feature input is now kept in a separate sessionStorage key
  (`cardioai:last-assessment-input`) so measurements appear in the PDF **only**
  while the current assessment state exists. It is never sent to the server
  for storage, cleared with all client state on logout/account deletion, and
  untouched by the legacy-state purge (which only inspects
  `last-prediction`).
- Works for saved and unsaved results; downloading never triggers saving.

## 5. Saved assessment reports

- "Download PDF Report" button added to the assessment detail view
  (`/history?record=<id>`), visible only after the record loads.
- Built from the ownership-checked `GET /api/history/{id}` payload.
- The measurements section is replaced by an explicit notice that original
  inputs are not retained — nothing is reconstructed or invented.
- Cross-account access remains impossible (API returns 404; verified live).

## 6. Fonts and Unicode

- Embedded fonts: Noto Sans Regular + Bold TTF (SIL Open Font License),
  vendored at `public/fonts/` and embedded into every PDF (~1.1 MB total,
  fetched once and cached by the browser).
- jsPDF output is sanitized to a safe glyph set for punctuation; accented and
  extended Latin characters (verified: `Zoë María Ñúñez-Sørensen Łukasz`)
  extract correctly via PyMuPDF, confirming glyph mapping.

## 7. File naming

`CardioAI-Assessment-Report-YYYY-MM-DD.pdf` — dynamic date, filesystem-safe,
no email/measurements/categories. Served with the `.pdf` extension via the
browser download mechanism.

## 8. Security & privacy verification

- No new endpoints; all report data comes from existing authenticated,
  ownership-scoped APIs.
- Generation is entirely local — nothing is uploaded, logged, or cached
  server-side; no public report URLs or sharing links exist.
- Session-held measurements never reach Neon, analytics, or localStorage.
- Unsaved assessments cannot be persisted by downloading (verified live:
  history count unchanged after PDF generation).
- Persisted history rows contain no measurement columns (verified live).
- No credentials, emails, account ids, or tokens appear in reports.

## 9. Files created and modified

Created:
- `src/lib/pdf/generate.ts`
- `src/lib/pdf/report-data.ts`
- `src/lib/pdf/model-metadata.ts`
- `src/lib/pdf/client.ts`
- `src/components/feedback/pdf-download-button.tsx`
- `public/fonts/NotoSans-Regular.ttf`, `public/fonts/NotoSans-Bold.ttf`
- `tests/unit/pdf-report.test.ts`
- `tests/integration/pdf-report-live.test.ts`
- `documentation/samples/CardioAI-Sample-Current-Assessment.pdf`
- `documentation/samples/CardioAI-Sample-Saved-Assessment.pdf`
- `documentation/samples/*-p1.png`, `*-p2.png` (rendered page previews)
- `documentation/PDF_REPORT_IMPLEMENTATION_REPORT.md`

Modified:
- `src/features/results/results-view.tsx` — download button + session input.
- `src/features/history/detail-panel.tsx` — download button.
- `src/features/assessment/assessment-form.tsx` — store validated input in
  session state for reports.
- `src/lib/constants.ts` — `lastAssessmentInput` storage key.
- `package.json` / `package-lock.json` — jspdf + jspdf-autotable.

## 10. Automated test results (actual runs)

- `npx tsc --noEmit` — clean.
- `npm run lint` — clean, 0 problems.
- `npm test` — **74 passed**, 10 live tests skipped by default
  (12 unit/API files + 4 gated integration files).
- New PDF unit tests — 7 passed (helpers, current/saved/low-prob/unicode/
  missing-metadata generation, sample writing).
- Python `ml` — 9 passed; `ml_service` — 10 passed (19 total).
- Live Neon `pdf-report-live` — 1 passed (real predict → save → detail →
  PDF generation → ownership checks → no measurement columns → unsaved
  privacy).

## 11. PDF content verification

- Structure: `%PDF-` header, multi-page output, page-numbered footers.
- Content: verified by text extraction (pypdf + PyMuPDF) — header, report
  metadata, 87%/18% probabilities, HIGH/LOW risk badges, all 13 feature rows
  with correct labels/units/category descriptions, model metrics, disclaimer.
- Unicode: accented names extract correctly (PyMuPDF).
- Visual: page renders exported to PNG previews in `documentation/samples/`
  for human inspection; automated layout assertions cover structure but
  pixel-level design review remains a manual step.

## 12. Sample reports

- `C:\Users\Jatin Thakur\Downloads\CardioAI\documentation\samples\CardioAI-Sample-Current-Assessment.pdf`
- `C:\Users\Jatin Thakur\Downloads\CardioAI\documentation\samples\CardioAI-Sample-Saved-Assessment.pdf`
- Rendered previews: `documentation/samples/*-p1.png`, `*-p2.png`

Both use fictional "Jordan Sample" data and carry a DEMONSTRATION SAMPLE banner.

## 13. Production build & servers

- `npm run build` — success (Next.js 16.5.1, 19 routes).
- Next.js dev server healthy; `/results`, `/history` redirect to `/login`
  when unauthenticated; `/fonts/*.ttf` served (200, full font bytes).
- FastAPI `:8000/health` — `model_loaded: true`.

## 14. Remaining limitations

- PDF generation happens in the browser; very old browsers without typed-array
  fetch support may fail (covered by error toast).
- Reports reflect session-held input only for current assessments; saved
  reports intentionally omit measurements.
- Automated checks verify structure/content, not print aesthetics — visual
  review of the sample PNGs is recommended.
