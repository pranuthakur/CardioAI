# CardioAI ML Backend Deployment Report

Date: 2026-12-14

## Deployment configuration

- `ml_service/Dockerfile` uses the repository root as its Docker build context, copies the ML source, trained model, metadata, and FastAPI app, then starts Uvicorn on `0.0.0.0:$PORT` (`8000` when `PORT` is unset).
- `render.yaml` defines a Docker web service using `./ml_service/Dockerfile`, context `.`, free plan, and `/health` health check. Render supplies `PORT`; configure `ML_SERVICE_API_KEY` as a secret environment variable in the Render dashboard.
- Both model files are present: `ml/artifacts/cardioai_model.joblib` (4,746 bytes) and `ml/artifacts/cardioai_model_metadata.json` (6,654 bytes). The Dockerfile copies both via `COPY ml/artifacts ./ml/artifacts`. No `.dockerignore` exists to exclude them.
- Docker itself is unavailable in this workspace, so an image build could not be run.

## Verification results

- FastAPI: `python -m pytest ml_service/tests -q` — 15 passed.
- ML pipeline: `python -m pytest ml/tests -q --basetemp=.pytest-tmp-phase15` — 9 passed. The default pytest temp location was inaccessible; a workspace-local temp directory resolved this.
- TypeScript: `npm.cmd exec tsc -- --noEmit` — passed.
- ESLint: `npm.cmd run lint` — passed.
- Vitest: `npm.cmd test` — 14 files passed, 4 skipped; 82 tests passed, 11 skipped.
- Production build: `npm.cmd run build` — passed.
- Live FastAPI: `GET /health` returned `ok`, model loaded true; unauthenticated `POST /predict` returned 401; authenticated prediction returned success, class 0, probability 0.16686411343126833.
- Direct model equivalence is covered by the passing API consistency test, which compares class and probability with the pipeline prediction (tolerance `<1e-9`).
- Security check: `.env.local` and `*.log` are ignored by `.gitignore`; Git reported no tracked `.env` files or matching log files. The model/artifacts and service Dockerfile are currently untracked, so they must be deliberately included in the deployment commit. No files were staged.
- No GitHub repository or Render deployment was created. No hosted URL exists. Dependency vulnerability audit and container build were not performed.

## GitHub preparation and push

The current repository has pre-existing modifications and many untracked files. Review `git status --short` and stage only the intended application and deployment files. Do not use `git add -A`.

1. Create an empty GitHub repository (no README/license initialization) and copy its HTTPS or SSH remote URL.
2. Confirm no sensitive files are tracked: `git ls-files -- .env .env.local '.env.*' '*.log'` should print nothing. Confirm ignores with `git check-ignore -v .env.local .fastapi.stdout.log`.
3. Stage the deployment implementation and its required application sources selectively, including `render.yaml`, `ml_service/Dockerfile`, `ml_service/requirements.txt`, `ml_service/app/`, `ml_service/tests/`, `ml/artifacts/`, and `ml/src/`. Include the reviewed website and required project config files needed by the deployment commit; do not stage secrets, local logs, temporary data, or unrelated pre-existing changes.
4. Inspect `git diff --cached` and `git status` before committing. Then commit and push:

```powershell
git remote add origin <GITHUB_REPOSITORY_URL>
git branch -M main
git commit -m "Prepare CardioAI ML backend deployment"
git push -u origin main
```

If `origin` already exists, inspect it with `git remote -v` and use `git remote set-url origin <GITHUB_REPOSITORY_URL>` only if it is the intended repository.

## Render configuration

Create a Render Blueprint service from the pushed repository, or use **New + → Blueprint** and select the repository containing `render.yaml`.

- Root directory: repository root (`.`)
- Runtime: Docker
- Dockerfile path: `./ml_service/Dockerfile`
- Docker build context: `.`
- Build command: none (Render builds the Dockerfile)
- Start command: from Dockerfile; Uvicorn binds `0.0.0.0:$PORT`, fallback `8000`
- Health check path: `/health`
- Environment variable: `ML_SERVICE_API_KEY` — set a long random secret in Render; never commit it
- Plan: Free, as specified in `render.yaml`; do not select a paid instance without approval

After Render reports the deploy healthy, record its HTTPS service URL and verify `GET <URL>/health`, unauthenticated prediction rejection (401), and authenticated prediction success. The Render secret must also be securely configured in the Next.js deployment environment as `ML_SERVICE_API_KEY`, with the backend URL set using the variable consumed by the existing Next.js prediction route (review that route before setting it). No external deployment was attempted in this session.

## Local services

- Next.js production site: http://localhost:3000 (HTTP 200 verified)
- FastAPI: http://localhost:8000 (health, auth rejection, and authenticated prediction verified)

Both processes were started in hidden background windows. Their continued availability depends on this Windows session remaining active.
