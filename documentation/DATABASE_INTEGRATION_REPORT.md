# CardioAI — Neon Database Integration Report

**Date:** 2026-12-12 · **Provider:** Neon PostgreSQL (serverless) · **ORM:** Drizzle ORM + `@neondatabase/serverless` (HTTP driver)

## 1. Environment configuration

| Variable | Status |
|---|---|
| `DATABASE_URL` (pooled, `-pooler` host) | **Configured** in `.env.local` — used by the app at runtime |
| `DATABASE_URL_UNPOOLED` (direct host) | **Configured** in `.env.local` — used by `drizzle-kit migrate` |
| `ML_SERVICE_URL` | Preserved (`http://localhost:8000`) |

- `.env.local` is covered by `.gitignore` (`.env*` rule) — credentials are **not** committed.
- Credentials were never printed to terminal output, logs, or API responses.
- `drizzle.config.ts` updated to prefer `DATABASE_URL_UNPOOLED` for migrations (Neon requirement).

## 2. Connection & migration

- **Connection:** `select 1` via pooled URL — **PASS**.
- **Migration:** `npx drizzle-kit migrate` — **applied successfully** (single migration `0000_curved_baron_zemo.sql`).

### Tables created

`assessment_history`
| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `session_id_hash` | text NOT NULL | SHA-256 of session token |
| `predicted_class` | integer NOT NULL | 0 absence / 1 presence |
| `probability` | double precision NOT NULL | model probability |
| `risk_category` | text NOT NULL | low / high |
| `model_name` / `model_version` | text NOT NULL | provenance |
| `created_at` | timestamptz NOT NULL | default now() |

**Indexes:** `assessment_history_pkey`, `assessment_history_session_idx` (session hash), `assessment_history_created_idx` (created_at) — all verified present via `pg_indexes`.

## 3. Live database testing (real Neon DB, not mocks)

| Test | Result | Evidence |
|---|---|---|
| Prediction persistence | **PASS** | `POST /api/predict` → `persisted:true`, `recordId` returned |
| Row contents audit | **PASS** | Direct `select *` shows only metadata: id, session hash, class, probability, category, model name/version, timestamp. **No raw health inputs, no PII, no tokens** |
| History retrieval | **PASS** | `GET /api/history` → items + total, newest-first |
| Record detail | **PASS** | `GET /api/history/[id]` → 200 with item for owner |
| Pagination | **PASS** | `?limit=1&offset=0/1` returns correct slices, `total` preserved; invalid `limit` safely defaults |
| Individual delete | **PASS** | `DELETE /api/history/[id]` → `{"success":true}`, row removed |
| Delete all | **PASS** | `DELETE /api/history` → `{"success":true,"deleted":N}` |
| Session isolation | **PASS** | Session B sees `total:0`; B's GET/DELETE on A's record → **404** (no existence leak) |
| Invalid UUID | **PASS** | → 400 `invalid_id` before DB access |
| CSRF on mutations | **PASS** | Requests without Origin/Sec-Fetch-Site → 403 |
| Idempotent persistence | **PASS (by design)** | Identical prediction within 2 min returns existing record instead of duplicating (double-submit protection) |
| DB failure handling | PASS (unit) | `db_not_configured` path verified earlier when env unset; query errors mapped to 503 |
| Test-data cleanup | **PASS** | All test records deleted; table verified at 0 rows |

## 4. Browser end-to-end verification

Home → Assessment (13 fields) → **real ML prediction (81% high risk)** → Results page now shows **"Saved to history"** (previously "Not saved to history") → History page lists the record → Dashboard shows real stats (1 assessment, latest date, Logistic Reg. v1.0.0) → **Delete flow verified**: button → confirmation dialog → record removed → empty state.

## 5. Bugs discovered & fixed

| # | Bug | Fix |
|---|---|---|
| 1 | Individual history delete had **no confirmation** (spec requires confirmation before deletion; only "Clear all" had one) | Added `ConfirmDialog` for single-record delete in `history-panel.tsx` — verified live in browser |
| 2 | `drizzle.config.ts` used pooled URL for migrations | Now prefers `DATABASE_URL_UNPOOLED` |

## 6. Security verification

- Session cookie `cardioai_sid`: HttpOnly, SameSite=Lax, Secure-in-production, 1-year expiry — verified in response headers.
- Only SHA-256 session hash stored; raw token never persisted or exposed to JS.
- All history queries scoped by `session_id_hash` — cross-session access returns 404.
- CSRF guard rejects cookieless cross-origin mutations (403).
- DB credentials server-side only; absent from `NEXT_PUBLIC_*` vars and all responses.
- Rate limiting: **not implemented** (known limitation).

## 7. Automated verification

| Check | Result |
|---|---|
| `npx tsc --noEmit` | PASS — 0 errors |
| `npm run lint` | PASS — clean |
| `npx vitest run` | PASS — 33/33 |
| `ml` pytest | PASS — 9/9 |
| `ml_service` pytest | PASS — 7/7 |
| `npm run build` | PASS — 13 routes |
| Live DB integration | PASS — all items in §3 |

## 8. Remaining limitations

- Anonymous sessions only — no accounts/cross-device sync; clearing cookies loses history.
- No rate limiting on `/api/predict`.
- Dedup window (2 min, identical probability) means rapid identical resubmissions share one record — intentional.
- Model itself unchanged: educational, not clinically validated.

## 9. Production build status

**PASS** — `next build` succeeds with all routes; API routes dynamic, pages static. Deployment still requires setting `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `ML_SERVICE_URL`, and `SESSION_SECRET` in the host environment.
