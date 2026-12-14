# CardioAI - Smart Heart Risk Prediction

**Heart Disease Risk Prediction System** is an educational application backed by a trained Logistic Regression model. CardioAI is not a medical diagnosis service. Do not use model output to make healthcare decisions.

CardioAI requires a valid account session to access the homepage, assessment, predictions, dashboard, results, history, and project pages. Only `/login`, `/register`, `/privacy`, required authentication endpoints, health checks, and static assets are public.

## Technology

- Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4
- Better Auth with Drizzle ORM and Neon PostgreSQL
- FastAPI inference service with the trained scikit-learn model
- Recharts, Framer Motion, and Lucide React

## Local setup

Copy `.env.example` to `.env.local` and set the private values described there. Use the same `ML_SERVICE_API_KEY` in the Next.js environment and the FastAPI process. Never expose these values through a `NEXT_PUBLIC_` variable or commit them.

Install and run Next.js on Windows:

```powershell
npm.cmd install
npm.cmd run dev
```

Run the inference service from `ml_service/` after setting `ML_SERVICE_API_KEY` in the process environment:

```powershell
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The public FastAPI `/health` route reports service readiness. `/predict` requires the server-to-server bearer key and should only be called through Next.js `/api/predict`.

## Routes

| Path | Access | Purpose |
| --- | --- | --- |
| `/login` | Public | Sign in |
| `/register` | Public | Create an account |
| `/privacy` | Public | Account and assessment data information |
| `/` | Account required | CardioAI homepage |
| `/dashboard` | Account required | Account-scoped statistics and app navigation |
| `/assessment` | Account required | Validated 13-field assessment; saving its result is optional |
| `/results` | Account required | Latest prediction result |
| `/history` | Account required | Saved predictions for the signed-in account |
| `/about`, `/account` | Account required | Project information and profile |
| `/api/predict` | Account required | Authenticated model request; optional result persistence |
| `/api/history` | Account required | Read or delete the signed-in user's saved predictions |
| `/api/history/[id]` | Account required | Read or delete an owned prediction |
| `/api/auth/[...all]` | Public auth endpoints | Better Auth sign-in, sign-up, session, and sign-out handlers |
| `/api/health` | Public | Minimal Next.js health check |

Selecting the optional save control stores only the prediction class, probability, risk category, model name/version, and timestamp. Raw assessment measurements are sent to the inference service for processing but are not stored in the CardioAI database or browser session storage. Existing records created before account-based history remain preserved and unlinked.

## Database

Drizzle migrations are additive. Apply them with `npx.cmd drizzle-kit migrate` after configuring `DATABASE_URL`. Do not reset the Neon database; assessment records are preserved.

## Quality checks

```powershell
npx.cmd tsc --noEmit
npm.cmd run lint -- src tests vitest.config.ts
npm.cmd test -- --configLoader native
python -m pytest --basetemp=./.pytest-tmp ml/tests ml_service/tests
npm.cmd run build
```

See `documentation/MANDATORY_AUTHENTICATION_REPORT.md` for route protection, account ownership, service authentication, and verification details.
