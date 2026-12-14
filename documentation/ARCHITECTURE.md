# CardioAI — Architecture (Phase 1)

Heart Disease Risk Prediction System — an educational machine-learning
application built with Next.js 16 (App Router), React 19, TypeScript (strict)
and Tailwind CSS v4.

## Directory layout

```
src/
  app/
    (app)/                  # Route group: pages wrapped by the app shell (sidebar + mobile nav)
      layout.tsx            # AppShell wrapper
      dashboard/page.tsx
      assessment/page.tsx
      results/page.tsx
      history/page.tsx
      about/page.tsx
      privacy/page.tsx
    api/
      health/route.ts       # GET /api/health — liveness probe
      predict/route.ts      # POST /api/predict — validates input, 501 until model ships
    page.tsx                # Landing page ("/")
    layout.tsx              # Root layout: fonts, metadata, viewport
    globals.css             # Tailwind v4 theme (brand navy palette)
    not-found.tsx
  components/
    ui/                     # shadcn-style primitives (button, card, input, label, select, badge)
    layout/                 # AppShell, PageHeader, Disclaimer
    motion/                 # Reveal (Framer Motion scroll animation)
    brand.tsx               # Logo
  features/
    assessment/             # Zod schema + structured health form
    results/                # Results view (empty state → real PredictionResult)
    history/                # History panel (empty state → persistence later)
  hooks/                    # useHydrated
  lib/                      # cn(), nav items, disclaimer text, storage keys
  types/                    # AssessmentInput, PredictionResult, AssessmentRecord
  config/                   # Site constants
public/                     # Static assets
documentation/              # This file + dataset/model notes
```

## Design decisions

- **Route group `(app)`** keeps the landing page (`/`) visually distinct while all
  product screens share one shell: fixed desktop sidebar (≥lg), sticky mobile top bar
  with an animated drawer, active-nav states via `usePathname`.
- **`cacheComponents: true`** is enabled. All pages are static; the only dynamic
  surfaces are client components (`usePathname`, `sessionStorage`/`localStorage`
  reads after mount via `useHydrated`).
- **No fake data.** Dashboard statistics render genuine zeros/empty states.
  Results renders a real `PredictionResult` only if `/api/predict` returns one;
  otherwise it shows an honest empty state plus an inert layout preview.
- **Contract-first API.** `POST /api/predict` already validates the body with the
  same Zod schema the form uses (`src/features/assessment/schema.ts`) and returns
  `422` on invalid input. Phase 2 only needs to swap the `501` response for a real
  inference call.
- **Storage keys** are centralized in `src/lib/constants.ts`; Phase 2 persistence
  can move them server-side without touching UI code.

## Phase 2 additions

```
ml/                     # Python ML pipeline (training side)
  data/raw/             # Original UCI files (processed.cleveland.data + .names)
  src/                  # config, data_loader, preprocessing, train, evaluate, predict
  artifacts/            # cardioai_model.joblib + cardioai_model_metadata.json
  reports/              # figures/, metrics/, model_comparison.md
  tests/                # pytest suite (9 tests)
ml_service/             # FastAPI inference service (serving side)
  app/                  # config, schemas (Pydantic), predictor, main
  tests/                # pytest + TestClient suite (7 tests)
  Dockerfile            # container image (build context = repo root)
```

Request flow:

```
Browser form ──> POST /api/predict (Next.js, Zod validation)
              ──> POST {ML_SERVICE_URL}/predict (FastAPI, Pydantic validation)
              ──> ml/src/predict.py ──> cardioai_model.joblib (LR pipeline)
```

- `ML_SERVICE_URL` is server-side only; the browser never sees it.
- The service maps semantic inputs (`sex`, booleans) to dataset-native codes;
  `ca: null` flows through as NaN → median imputation, exactly as in training.
- The Next route re-validates the upstream payload and returns a
  `PredictionResult` — it never invents values.

## Backend readiness

- API routes use the Web `Request`/`Response` API — fully
  compatible with Vercel serverless functions.
- No filesystem storage, no custom servers, no `localhost` hardcoding.
- The Python service is **separately deployable** (Docker or any Python host);
  it is intentionally NOT bundled into Vercel functions — sklearn/joblib and
  the artifact exceed serverless limits. See `documentation/DEPLOYMENT.md`.
- Future persistence should use a managed database (e.g., Vercel Postgres /
  Neon) via API routes — never the filesystem.

## Android readiness (future Capacitor)

- Mobile-first responsive layout, touch-sized controls (h-10/h-12), drawer nav,
  no hover-dependent interactions, no desktop-only APIs.
