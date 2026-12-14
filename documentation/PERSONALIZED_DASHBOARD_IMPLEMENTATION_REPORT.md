# Personalized Dashboard & History — Phase 10 Implementation Report

Date: 2026-12-12
Scope: personalized dashboard, account-scoped analytics, advanced history UI,
assessment details, assessment comparison, history management, security/privacy
hardening, and full regression verification.

## 1. Implemented features

### Personalized dashboard (`/dashboard`)
- Server-rendered greeting using the authenticated account name and current date.
- Stat cards: total saved assessments, latest estimate, average model-estimated
  probability, most recent assessment date.
- Saved prediction trend line chart (Recharts) with 7 / 30 / 90 day / all-time
  range controls.
- Risk category distribution donut chart with counts and percentages.
- Latest saved assessment card linking to its detail view.
- Recent activity list (5 newest records, newest first) linking to details.
- Module navigation cards, live-pipeline status card, loading skeleton and
  error states, empty-dataset handling.

### Account-scoped analytics (`GET /api/history?analytics=1`)
- Returns `{ total, latest, averageProbability, distribution, trend, recent }`
  computed only from rows owned by the authenticated user.
- Chronological normalization with deterministic ID tie-breaking; input arrays
  are never mutated.
- All responses are `private, no-store`.

### Advanced history UI (`/history`)
- Debounced search across model name and model version metadata.
- Risk category filter (all / low / high).
- Date range presets (all time, last 7/30/90 days) plus custom from/to date
  inputs.
- Sorting: newest, oldest, highest probability, lowest probability.
- Server-side pagination (page size 10, bounded), matching record count.
- Reset filters control, loading skeletons, error state with retry, empty
  history state, and "no matching records" state.
- Responsive grid layout; dark-mode aware styling throughout.

### Assessment details (`/history?record=<id>`)
- Dedicated detail view showing model-estimated probability, predicted class,
  risk category, assessment date/time, model name, model version, an
  educational interpretation, and the medical disclaimer.
- Ownership enforced server-side (`user_id` predicate); foreign or missing ids
  return 404. Raw health measurements are never stored or displayed.

### Assessment comparison
- Select up to two records via per-row checkboxes or "Compare" links.
- Side-by-side earlier/later cards with dates, probabilities, risk categories,
  predicted classes, and model versions.
- Probability difference reported in percentage points.
- Warning banner when model versions differ.
- Explicit note that prediction changes do not establish improvement or
  deterioration in actual heart health.
- Clear-selection reset control.

### History management
- Individual delete and clear-all with confirmation dialogs, success/error
  toasts, list refresh, and compare-selection cleanup.
- Dashboard statistics refresh on next load (analytics fetched per mount).
- Explicit per-assessment save consent preserved end-to-end; unsaved
  assessments never reach history or statistics.

## 2. Architecture

- `src/lib/db/queries.ts` — Drizzle queries against Neon Postgres
  (`assessment_history`), all scoped by `user_id`; `summarizeAssessmentHistory`
  produces dashboard analytics; `searchAssessments` performs filtered,
  paginated, sorted server-side queries.
- `src/lib/analytics.ts` — pure client-safe helpers (`filterTrendByDays`,
  `probabilityDelta`, `formatPercent`) shared by dashboard and history UI.
- `src/app/api/history/route.ts` — GET (paginated list, filtered search,
  analytics) and DELETE (clear all) with auth + CSRF checks.
- `src/app/api/history/[id]/route.ts` — GET detail / DELETE single record with
  UUID validation and ownership scoping.
- `src/features/dashboard/dashboard-stats.tsx` — client dashboard analytics.
- `src/features/history/{history-panel,detail-panel,compare-panel}.tsx` —
  history UI.
- `src/app/(app)/history/page.tsx` — server page passing the `record` search
  param through to the panel.

## 3. Analytics calculations

- `total` = count of owned rows.
- `averageProbability` = arithmetic mean of `probability` (null when empty).
- `distribution` = counts keyed by `risk_category`.
- `latest` = row with max `(created_at, id)`; `trend` = all rows ascending;
  `recent` = newest 5 descending.
- UI percentages = `count / total * 100`; probability delta =
  `(later - earlier) * 100` rounded to 0.1 percentage points.

## 4. Database queries

- List: `WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT/OFFSET`.
- Filtered search adds `ILIKE` on `model_name`/`model_version` (wildcards
  escaped), equality on `risk_category`, `>=`/`<=` bounds on `created_at`,
  and four deterministic sort orders; a parallel `count(*)` returns the
  matching total.
- Detail/delete: `WHERE id = $1 AND user_id = $2`.
- Clear-all: `DELETE ... WHERE user_id = $1` returning deleted ids.
- Insert deduplicates identical results within a 2-minute window per user.

## 5. Privacy safeguards

- History stores only `predicted_class`, `probability`, `risk_category`,
  `model_name`, `model_version`, `created_at`, and `user_id`. No raw health
  measurements are persisted or returned.
- Legacy rows with `user_id IS NULL` are never returned to any account.
- All history/analytics responses are `Cache-Control: private, no-store`.
- Assessment saving remains an explicit opt-in per prediction.

## 6. Authorization controls

- Every API route calls `getCurrentUser()` first; unauthenticated requests get
  401 before any query runs.
- All queries include the session user's id; detail/delete of foreign records
  returns 404 (no existence leak).
- Mutations require same-origin `Origin`/`Sec-Fetch-Site` (CSRF).
- Query params validated: bounded page (1–10000), q ≤ 80 chars, enum risk/sort,
  strict `YYYY-MM-DD` calendar dates (rejects rollovers like 2026-02-30),
  `from <= to`.
- Pagination bounded (limit clamped 1–100; page size fixed at 10 for search).

## 7. Files created and modified

Created:
- `src/lib/analytics.ts`
- `src/features/history/detail-panel.tsx`
- `src/features/history/compare-panel.tsx`
- `tests/unit/analytics-helpers.test.ts`
- `tests/integration/history-dashboard-live.test.ts`
- `documentation/PERSONALIZED_DASHBOARD_IMPLEMENTATION_REPORT.md` (this file)

Modified:
- `src/lib/db/queries.ts` — search extended to model version; `or` predicate.
- `src/app/api/history/route.ts` — strict calendar-date validation.
- `src/features/history/history-panel.tsx` — full filter/search/sort/pagination,
  detail routing, comparison selection.
- `src/features/dashboard/dashboard-stats.tsx` — shared analytics helpers.
- `src/app/(app)/history/page.tsx` — `record` search param.
- `src/app/globals.css` — global reduced-motion guard.
- `tests/api/history.test.ts` — analytics + filtered-query coverage.
- `eslint.config.mjs`, `.gitignore` — exclude pytest temp dirs.

## 8. Bugs discovered and fixed

- Dashboard "latest" could depend on input order → fixed by chronological
  normalization with ID tie-breaker (previous session).
- `new Date("2026-02-30...")` silently rolled over to March → strict
  `YYYY-MM-DD` validation added; covered by new tests.
- ESLint crashed scanning an inaccessible `.pytest-tmp-phase8` directory →
  temp-dir ignore patterns added.
- Live integration tests initially hit Vitest's 5 s default timeout against
  the dev server → explicit per-test/hook timeouts added.

## 9. Automated test results (actual runs)

- `npx tsc --noEmit` — clean, exit 0.
- `npm run lint` — clean, 0 errors/warnings.
- `npm test` (Vitest) — 67 passed, 9 live tests skipped by default
  (11 unit/API files + 3 gated integration files).
- `ml` pipeline tests — 9 passed.
- `ml_service` FastAPI tests — 10 passed.
- Python total — 19 passed.
- Live Neon integration (run separately with env flags):
  - `history-dashboard-live` — 7 passed.
  - `account-settings-live` — 1 passed.
  - `password-recovery-live` — 1 passed (controlled/mock email; no real sends).
- Live total — 9 passed. Combined automated total — 95 checks green.

## 10. Live Neon verification results

Verified against the running dev server + Neon with two synthetic accounts
(all synthetic rows/users/rate-limit keys removed afterward; the legacy
unlinked record and all pre-existing data preserved):

- Empty dashboard (total 0, null latest/average, empty distribution/trend/recent).
- 12 deterministic fixtures: exact total, mean probability, low/high
  distribution, latest selection, chronological trend, newest-first recent.
- Date-range filtering (7/30/90-day windows exercised via unit tests; absolute
  from/to ranges verified live), search by model version, risk filter,
  newest/oldest/highest/lowest sorts, 10-per-page pagination with totals.
- Invalid params (bad risk/sort/date/page) → 400; unauthenticated → 401.
- Detail endpoint ownership: owner 200, other account 404, anonymous 401,
  non-UUID 400; response contains no measurement fields.
- Real ML prediction via `/api/predict`: `saveToHistory:false` persisted
  nothing; `saveToHistory:true` persisted exactly one owned record.
- Individual delete → 404 afterwards and analytics total decremented;
  clear-all → exact deleted count and empty analytics; other account's records
  unaffected; cross-account delete → 404.
- Cross-account analytics/list isolation confirmed throughout.

## 11. Production build

`npm run build` (Next.js 16.5.1, Turbopack) — compiled successfully,
TypeScript finished, 19 routes generated, exit 0.

## 12. Server health

- Next.js dev server: http://localhost:3000 — `/` → 307 `/login`;
  `/dashboard`, `/history`, `/assessment`, `/account` → 307 `/login`
  (mandatory auth verified); `/api/health` → 200 ok.
- FastAPI: http://localhost:8000/health → `{"status":"ok","model_loaded":true}`.
- Neon connectivity verified through all live tests.

## 13. Remaining limitations

- Interactive browser verification (visual light/dark/system themes, keyboard
  traversal, chart readability at all breakpoints) was not performed; styling
  follows existing design tokens and dark-mode class mappings, but pixel-level
  visual checks remain unverified.
- Dashboard date-range filtering is applied client-side to the fetched
  all-time trend; history date filters are fully server-side.
- Comparison requires both records on the current filtered page; cross-page
  comparison is not supported.
- Search covers model name/version metadata only (the stored fields).
