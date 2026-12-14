# CardioAI ML Backend Deployment Report

Verification date: 2026-12-14

## Deployment status

- Public GitHub repository: <https://github.com/pranuthakur/CardioAI> (`main`). The existing published commit before this report update was `3da2e038d1b81c513c858911fe0cb463d0c689dc`.
- Render ML service: <https://cardioai-ml-service.onrender.com>.
- The hosted service is ready and loads the original trained model. Hosted bearer authentication and the website prediction workflows now pass.

## Render configuration and model artifacts

- `render.yaml` uses the repository root (`.`) as the Docker build context and `./ml_service/Dockerfile` as the Dockerfile. Runtime is Docker; Render builds from the Dockerfile, with no separate build command. The image startup command binds Uvicorn to `0.0.0.0:$PORT`, with `8000` as the local fallback.
- Render health check path: `/health`. Render secret variable: `ML_SERVICE_API_KEY`.
- Next.js server variables: `ML_SERVICE_URL=https://cardioai-ml-service.onrender.com` and server-side `ML_SERVICE_API_KEY`. The key is not exposed to the browser.
- The trained artifacts included in the image are `ml/artifacts/cardioai_model.joblib` (4,746 bytes) and `ml/artifacts/cardioai_model_metadata.json` (6,654 bytes). The Dockerfile copies `ml/artifacts` and the ML source needed by the loader. The trained model was not replaced.
- Render `/health` returned HTTP 200 with `status: ok` and `model_loaded: true`. Local FastAPI `/health` at `http://localhost:8000/health` also returned HTTP 200 with the model loaded.
- A Docker image build was not run because Docker is unavailable in the workspace.

## Hosted authentication and prediction verification

- Unauthenticated synthetic `POST /predict` returned HTTP 401.
- Authenticated synthetic `POST /predict`, using the current key loaded from the ignored local `.env.local`, returned HTTP 200.
- The hosted response was class `0`, probability `0.16686411343126833`, risk category `low`, model `CardioAI` version `1.0.0` (`logistic_regression`). Direct inference from the original trained model returned the same class and probability; the measured probability difference was `0`.
- The backend requires `Authorization: Bearer <ML_SERVICE_API_KEY>` and compares the token exactly. Next.js sends this header using `ML_SERVICE_API_KEY`; the key remains server-side.
- Environment diagnostics found exactly one `ML_SERVICE_API_KEY` entry in `.env.local`, 64 hexadecimal characters with no surrounding whitespace. Next's environment loader selected that value and the configured Render URL. No inherited key override or alternate `.env`, `.env.production`, or `.env.development` file was present.

## Website workflow results

- Playwright assessment workflow: **1 passed**. Covered validation, the unavailable-service fallback, real hosted prediction, results page, unsaved-history consent behavior, and a browser PDF download with a valid `%PDF-` header. Its isolated synthetic account was cleaned up.
- Playwright dashboard/history/comparison workflow: **1 passed**. Saved two real hosted predictions, verified dashboard summary and charts, history search/filter/sort and detail view, cross-origin mutation rejection, comparison, record deletion, and final dashboard totals. The isolated account and its records were cleaned up.
- Previously verified authenticated account/footer/security subset: **5 passed**, including registration/login/logout, protected routes, password recovery, account/session settings and deletion, security posture, and the developer footer credit.

## Test and build results

- FastAPI: **17 passed**. Covers readiness/degraded health, bearer authentication, sanitized errors, and direct pipeline consistency. Two environment warnings were emitted (Starlette/httpx deprecation and pytest cache write permission).
- ML pipeline: **9 passed**. One pytest cache write permission warning was emitted.
- Vitest: **14 files passed, 4 skipped; 82 tests passed, 11 skipped**. PDF generation unit coverage passed.
- TypeScript: `npm.cmd exec tsc -- --noEmit` — **passed**.
- ESLint: `npm.cmd run lint` — **passed**.
- Production build: `npm.cmd run build` — **passed** with Next.js 16.5.1 and Turbopack. Next.js was restarted afterward and `/login` returned HTTP 200 on port 3000.
- Production npm dependency audit: **0 vulnerabilities**.
- Python dependency audit: **29 dependencies audited, 0 vulnerable**.

## Repository and secret handling

- Public repository: <https://github.com/pranuthakur/CardioAI>; `origin` is `https://github.com/pranuthakur/CardioAI.git` on `main`.
- `.env.local` is ignored and untracked. `.env.example` contains placeholders; no environment values or API keys are included in this report.
- The only project file changed for this verification is this deployment report. It is being committed and pushed separately from secrets and generated artifacts.

## Local services

- Next.js production website: <http://localhost:3000> — `/login` returned HTTP 200 and the server is running.
- FastAPI: <http://localhost:8000/health> — HTTP 200 with the original trained model loaded.
- The website uses the hosted Render backend; local FastAPI remains available for local verification.
