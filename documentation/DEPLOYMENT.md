# Deployment architecture

CardioAI is two deployable units:

```
┌─────────────────────────────┐         ┌──────────────────────────┐
│  Next.js app (Vercel)       │  HTTPS  │  Python ML service       │
│  - UI + /api/predict proxy  │ ──────► │  (Docker / any host)     │
│  - ML_SERVICE_URL env var   │         │  - FastAPI + joblib      │
└─────────────────────────────┘         └──────────────────────────┘
```

## Why separate?

scikit-learn + joblib + pandas + the model artifact cannot run inside a
Vercel Next.js serverless function (bundle size, native deps, cold-start
memory). The Python service therefore runs as its own container/process and
the Next.js route is a thin validated proxy.

## Option A — Docker anywhere (Render, Railway, Fly, a VPS, local)

```bash
# Build from the REPO ROOT (image needs ml/):
docker build -f ml_service/Dockerfile -t cardioai-ml .
docker run -p 8000:8000 cardioai-ml
```

Deploy that image to any container host, then set on Vercel:

```
ML_SERVICE_URL=https://<your-service-host>
```

## Option B — Vercel Python serverless (advanced, not required)

Vercel supports Python functions, but sklearn native wheels and the
joblib artifact make this fragile. If attempted: package `ml/src` +
`ml/artifacts` into a `api/` function, load the model per cold start,
and set generous `maxDuration`. The Docker path above is recommended
instead.

## Environment variables

| Where | Variable | Purpose |
| --- | --- | --- |
| Vercel (Next.js) | `ML_SERVICE_URL` | Base URL of the Python service |
| Vercel | `NEXT_PUBLIC_APP_URL` | Canonical app URL for metadata |
| Service | `CARDIOAI_MODEL_PATH` | Artifact path (default inside image) |
| Service | `CARDIOAI_MODEL_METADATA_PATH` | Metadata path |

Secrets rule: only `NEXT_PUBLIC_*` vars reach the browser. `ML_SERVICE_URL`
is read exclusively inside the route handler — never import it into
client components.

## Neon database setup (Phase 3)

1. Create a free project at https://neon.tech and copy the **pooled**
   connection string.
2. Set on Vercel: `DATABASE_URL=postgresql://…?sslmode=require`
3. Apply migrations: `npx drizzle-kit migrate` (or `db:push` for dev).
4. `src/db/index.ts` creates the client lazily — builds and routes that
   never touch the DB don't need the variable, and missing config degrades
   to honest `503` responses rather than crashes.

The Neon HTTP driver is stateless per query — no connection pooling
concerns on serverless.

## Persistence (Phase 3 — implemented)

History lives in Neon Postgres (`assessment_history`), scoped to
anonymous sessions. See `documentation/DATABASE.md`.

## Health checks

- Next.js: `GET /api/health`
- Python: `GET /health` (includes `model_loaded`)
