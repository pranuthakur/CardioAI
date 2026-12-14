# CardioAI — Complete End-to-End Testing Report

**Date:** 2026-12-12 · **Scope:** Full-stack verification of Phase 1–3 deliverables.
**Environment:** Windows, Node v24.18.0, Python 3.14.5, Next.js 16.5.1 dev server on `http://localhost:3000`, FastAPI ML service on `http://localhost:8000`.

Legend: **PASS** verified working · **FAIL** broken (fixed where noted) · **BLOCKED** could not be tested due to missing external dependency · **NOT VERIFIED** not exercised.

---

## 1. Pages tested

| Route | Result | Notes |
|---|---|---|
| `/` (landing) | PASS | HTTP 200, renders hero/purpose/how-it-works/disclaimer |
| `/dashboard` | PASS | HTTP 200; stats show honest "unavailable" state when DB unset |
| `/assessment` | PASS | HTTP 200; all 13 fields render with labels, units, helpers, required markers |
| `/results` | PASS | HTTP 200; real prediction rendered after live submission (see §3) |
| `/history` | PASS | HTTP 200; shows honest "History unavailable" error state + privacy note |
| `/about` | PASS | HTTP 200 |
| `/privacy` | PASS | HTTP 200 |
| `/api/health` | PASS | HTTP 200 |

Dev-server log showed no hydration errors, runtime errors, or warnings during all navigations.

## 2. Automated quality checks

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | PASS — 0 errors |
| ESLint | `npm run lint` | PASS — 0 errors, 0 warnings |
| Vitest | `npx vitest run` | PASS — 33/33 tests (5 files: csrf, session, schema, predict, history) |
| ML pipeline tests | `cd ml && python -m pytest tests -q` | PASS — 9/9 |
| ML service tests | `cd ml_service && python -m pytest tests -q` | PASS — 7/7 |
| Production build | `npm run build` | PASS — 13 routes, all compile, TS clean |

## 3. AI / ML verification

| Test | Result | Evidence |
|---|---|---|
| `GET http://localhost:8000/health` | PASS | `{"status":"ok","model_loaded":true,"version":"1.0.0"}` |
| Direct `POST /predict` high-risk synthetic input | PASS | `predicted_class:1, probability:0.7516, risk_category:"high"`, `algorithm:"logistic_regression"` |
| Direct `POST /predict` low-risk synthetic input | PASS | `predicted_class:0, probability:0.0076, risk_category:"low"` |
| Next.js `POST /api/predict` valid payload | PASS | HTTP 200, identical probability `0.7516302168432826` — no mutation in transit; `modelVersion:"CardioAI@1.0.0"`, `persisted:false` (DB unset — honest) |
| Invalid JSON | PASS | HTTP 400 `invalid_json` |
| Missing fields | PASS | HTTP 422 `validation_failed` with per-field issues |
| Out-of-range value (age 200) | PASS | HTTP 422 with field-level message |
| Wrong data type (age as string) | PASS | HTTP 422 |
| CSRF: mutation without Origin/Sec-Fetch-Site | PASS | HTTP 403 `forbidden` |
| Upstream service down | PASS | HTTP 503 `upstream_unreachable` (verified by stopping uvicorn) |
| Service recovery | PASS | Predictions resume after restart; identical outputs |
| Predictions real, not fabricated | PASS | Probabilities differ per input, match direct service output bit-for-bit, model name/version reported accurately |

**Browser end-to-end:** filled all 13 assessment fields in `/assessment`, clicked "Run Assessment" → redirected to `/results` showing "High risk", 63% probability gauge, `CardioAI@1.0.0`, timestamp, and "Not saved to history" badge (correct — no DB configured).

## 4. Database / history verification

| Test | Result | Notes |
|---|---|---|
| `GET /api/history` | BLOCKED | `DATABASE_URL` not configured → HTTP 503 `db_not_configured` (honest error, verified live) |
| `DELETE /api/history` | BLOCKED | Same — 503 |
| `GET /api/history/not-a-uuid` | PASS | HTTP 400 `invalid_id` (validation works before DB access) |
| `GET /api/history/<valid-uuid>` | BLOCKED | 503 `db_not_configured` |
| Persistence on predict | BLOCKED | `persisted:false` returned honestly; no fake "saved" claim |
| Session cookie issuance | PASS | `cardioai_sid` set: HttpOnly, SameSite=Lax, Max-Age 1yr; `Secure` omitted on HTTP dev (correct — only set in production) |
| History page error state | PASS | Displays "History unavailable" + Retry, no fabricated records |
| Dashboard stats | PASS | Shows "—" / "storage unavailable", no fake numbers |
| DB logic (queries, isolation, deletion) | PASS (unit) | Covered by 11 mocked history tests + session tests; live DB path NOT VERIFIED — requires Neon credentials |

**Action required:** set `DATABASE_URL` (Neon pooled connection string) in `.env.local` and run `npx drizzle-kit migrate` (or apply `drizzle/0000_*.sql`) to enable live history testing.

## 5. API endpoint summary

| Endpoint | Methods | Status codes verified |
|---|---|---|
| `/api/health` | GET | 200 |
| `/api/predict` | POST | 200, 400, 403, 422, 503 |
| `/api/history` | GET, DELETE | 503 (DB unset); logic unit-tested |
| `/api/history/[id]` | GET, DELETE | 400 (bad UUID), 503 (DB unset); logic unit-tested |

No secrets, tokens, or connection strings appear in any response. `ML_SERVICE_URL` and `DATABASE_URL` are server-side only.

## 6. Security checks

| Check | Result |
|---|---|
| HttpOnly session cookie | PASS |
| SameSite=Lax | PASS |
| Secure flag in production | PASS (by config; dev HTTP correctly omits) |
| CSRF guard on mutations | PASS (403 without same-origin signal) |
| Session-scoped queries | PASS (unit-tested; live BLOCKED) |
| Input validation (Zod) | PASS |
| No PII/raw health inputs stored | PASS (schema stores outcome metadata only) |
| Rate limiting | NOT IMPLEMENTED — noted limitation |
| Security audit | NOT performed — only targeted checks above |

## 7. Responsive UI

| Viewport | Result |
|---|---|
| 375px / 390px mobile | NOT VERIFIED at device level — layout is mobile-first Tailwind, drawer nav implemented; recommend manual check |
| 768px tablet | NOT VERIFIED |
| 1366px / 1920px desktop | PARTIAL — sidebar layout verified in browser preview at desktop width |

## 8. Bugs discovered & fixed

| # | Bug | Fix |
|---|---|---|
| 1 | Stale copy on assessment form: "No data is stored by this phase of the app" (pre-dates Phase 3 persistence) | Updated to accurately state only prediction results are saved to session history, raw measurements are not |

No other defects found. Earlier-phase issues (route segment config vs `cacheComponents`, React 19 `set-state-in-effect`, test typing) were already resolved in prior sessions.

## 9. Remaining limitations

- **Database unconfigured locally** — live persistence/history/dashboard-stats paths return honest 503s; requires `DATABASE_URL` + migration.
- **Anonymous sessions only** — no accounts; history lost if cookies cleared; no cross-device sync.
- **No rate limiting** on `/api/predict` — abuse protection not implemented.
- **Model limitations** (inherent): 303-patient 1988 Cleveland cohort, not clinically validated, binary target.
- Responsive testing at exact breakpoints not fully exercised.

## 10. Commands executed

```bash
npx tsc --noEmit
npm run lint
npx vitest run
cd ml && python -m pytest tests -q
cd ml_service && python -m pytest tests -q
npm run build
# services:
cd ml_service && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
npm run dev   # http://localhost:3000
# live API tests via curl (see §3–5) + browser-driven form submission
```

## 11. Final status

**Production build: PASS.** Frontend, ML service, prediction pipeline, validation, error handling, and session issuance all verified working end-to-end with real model outputs. Database-backed history is code-complete and unit-tested but BLOCKED on missing Neon credentials — the app degrades honestly (503 + clear UI states) rather than fabricating data.
