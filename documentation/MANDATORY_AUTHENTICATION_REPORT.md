# CardioAI Mandatory Authentication Implementation Report

**Status:** Implemented and verified on 2026-12-12

## Summary

CardioAI now requires a valid Better Auth session before serving the application homepage, dashboard, assessment, results, history, about, or account pages. The public entry points are sign-in, registration, privacy information, the Better Auth API, and minimal health checks. Guest Mode and unauthenticated prediction/history access have been removed.

Existing accounts and assessment records were preserved. New history records are linked to the authenticated user only when the user selects the opt-in on the assessment form. The 13 raw assessment values are sent to the inference service for prediction but are not stored in Neon or returned in saved history.

## Architecture

- **Authentication:** Existing Better Auth 1.7.30 integration with the Drizzle adapter and Neon PostgreSQL. Better Auth manages password hashing, session cookies, session records, and email/password endpoints. Its installed password implementation uses scrypt.
- **Server authorization:** `getCurrentUser()` resolves the Better Auth session from request cookies. `requireUser()` redirects unauthenticated page requests to `/login`. Protected pages and API routes also enforce their own server-side checks; the client session guard is an additional session-expiry response, not the authorization boundary.
- **Sessions:** Sessions are persisted in `auth_session`, expire after 14 days, and refresh daily. Cookie caching is disabled. Better Auth's session cookies are HttpOnly and SameSite=Lax; secure cookies are enabled in production. Sign-in creates an independent session token, and sign-out invalidates the server-side session.
- **Rate limiting:** Better Auth uses the database-backed `auth_rate_limit` store. Sign-in and registration are limited to five attempts per minute.
- **ML service:** Next.js accepts authenticated prediction requests and forwards inputs to FastAPI with a server-only bearer key. FastAPI `/predict` rejects missing or incorrect keys using constant-time comparison. `/health` remains a minimal public health endpoint.
- **No new authentication dependencies** were required for this phase. Existing Better Auth, Drizzle, Neon, Next.js, and FastAPI packages were reused.

## Routes and authorization

| Route | Access |
| --- | --- |
| `/login`, `/register`, `/privacy` | Public |
| `/`, `/dashboard`, `/assessment`, `/results`, `/history`, `/about`, `/account` | Authenticated session required |
| `/api/auth/*`, `/api/health` | Public as needed for sign-in/session handling and health checks |
| `/api/predict`, `/api/history`, `/api/history/[id]`, `/api/account` | Authenticated session required |

Authenticated users visiting `/login` or `/register` are redirected to `/`. Logout clears client-side assessment state and redirects to `/login`. Login and registration always redirect to `/`; untrusted redirect targets are not accepted. Protected pages, auth entry pages, and APIs are marked private/no-store to avoid shared caching of session-dependent content.

The root page and every protected page verify the session server-side before rendering application content. `instant = false` is set on the protected page segments and auth pages because session verification is allowed to block navigation. The Next.js 16.5.1 production build completed with these route settings.

### Bug found and fixed

An initial signed-out route check found that an async redirect in the shared app layout could still include static child-page text in the HTTP Server Component payload, despite returning 307. Each protected page now performs its own server session check before constructing its page content, while the shared layout check remains in place. Rechecking the response bodies for every protected route returned 307 `/login` with no protected-page content markers and private/no-store headers.

## Database changes and history ownership

Migration `src/db/migrations/0003_mandatory_auth_ownership.sql` is additive. It:

1. Makes the legacy `session_id_hash` column nullable.
2. Adds nullable `assessment_history.user_id` referencing `auth_user.id` with cascade deletion for records owned by a deleted account.
3. Adds an index on `(user_id, created_at)`.

It does not delete, copy, or link existing assessment records. Neon verification after migration and test cleanup reported **1 total assessment row, 1 unlinked row**. The pre-existing unidentified row was not selected, changed, or deleted.

History reads, individual deletes, and clear-history operations include the authenticated user ID in their database predicates. Foreign-account record IDs return 404. Saved rows contain the model class, probability, risk category, model name/version, and timestamp, but no raw measurements. Saving is off by default and requires explicit user consent.

## Guest Mode removal and user experience

- Removed “Continue as Guest” and guest navigation options.
- Removed guest and anonymous-mode instructions from active UI and README content. The schema comment calls old records “unassigned” to distinguish them from the removed feature.
- Assessment submission and prediction are unavailable without a server-verified account session.
- Signed-out requests to the homepage redirect to `/login` before the application page content is returned.
- The registration flow creates an authenticated session under the existing policy, which has email verification disabled and auto sign-in enabled.
- Theme selection and CardioAI branding remain integrated on the auth and application screens.

## Verification results

### Live Neon and application checks

- Applied the additive ownership migration to the existing Neon database.
- Ran the full live workflow with two synthetic accounts: registration, session creation, homepage access, protected-page access, real FastAPI predictions, opt-out history, opt-in history, account isolation, cross-account denial, second-session history access, CSRF rejection, logout invalidation, and history deletion.
- Both synthetic accounts were deleted by exact ID and normalized email after the test. Their saved rows were deleted through the tested account-scoped API. No pre-existing account or assessment record was touched.
- Verified database-backed sign-in throttling against a synthetic address: the first five attempts were permitted to reach credential validation and the sixth received HTTP 429. The exact temporary rate-limit row created by that check was removed.
- Direct FastAPI `/predict` returned 401 without the service key and 200 with the configured server key. `/health` reported the model loaded.
- Anonymous HTTP checks returned 307 `/login` for `/`, `/dashboard`, `/assessment`, `/results`, `/history`, `/about`, and `/account`. `/login`, `/register`, and `/privacy` returned 200.
- Anonymous prediction, history collection, history item, and account API requests returned structured 401 responses with no-store headers. The root redirect and session-dependent pages also returned no-store headers.
- Authenticated routes returned 200 with private/no-store headers during the live test. The root response redirected before homepage-specific content markers were present.
- Neon still reports **1 total assessment row / 1 unlinked** after all synthetic-data cleanup.

### Automated checks

| Check | Result |
| --- | --- |
| TypeScript (`npx.cmd tsc --noEmit`) | Passed |
| ESLint (`npm.cmd run lint -- src tests vitest.config.ts`) | Passed |
| Vitest | 40 tests passed across 7 files |
| ML and FastAPI Python suite | 19 passed; one upstream Starlette/httpx deprecation warning |
| Production build (`npm.cmd run build`) | Passed on Next.js 16.5.1 |
| Live mandatory-auth flow | Passed |
| Live FastAPI service-key check | Passed |
| Live database-backed rate limit | Passed |

The Python suite was run with a temporary directory inside the workspace because the machine's default pytest temp path was not writable. No OS security settings were changed.

### Browser and responsive verification

Interactive browser automation could not start: both available UI automation helpers failed to launch with `The system cannot find the path specified (os error 3)`. Therefore no visual browser or viewport testing is claimed, including the requested 375–1920 px viewport matrix. The route, response, cache, and authorization behavior above was checked over HTTP. Existing responsive Tailwind layouts and theme code remain in place, but a visual pass is still outstanding.

## Files changed

- `src/app/page.tsx`, protected route pages, `src/app/(app)/layout.tsx`, login/register routes, `src/app/privacy/page.tsx`, and `next.config.ts` for server-side access checks, public-route placement, and no-store responses.
- `src/app/api/predict/route.ts`, history and account API routes, `src/lib/auth/server.ts`, `src/lib/http/responses.ts`, and `src/lib/db/queries.ts` for session authorization and account-scoped data access.
- `src/db/schema.ts`, migration `0003_mandatory_auth_ownership.sql`, and its Drizzle journal/snapshot for additive ownership support.
- `ml_service/app/main.py` and `ml_service/tests/test_api.py` for server-to-server prediction authorization.
- `src/features/assessment/assessment-form.tsx`, result/history/dashboard UI, auth forms/navigation, `README.md`, `.env.example`, and account/privacy copy for login-first and consent-aware behavior.
- API and schema tests under `tests/api` and `tests/unit`.

## Environment variables

Set the following in the server environment. Values are intentionally omitted from this report:

- `DATABASE_URL`
- `BETTER_AUTH_SECRET` (at least 32 characters)
- `BETTER_AUTH_URL`
- `NEXT_PUBLIC_APP_URL`
- `ML_SERVICE_URL`
- `ML_SERVICE_API_KEY` (the same private key must be available to Next.js and FastAPI)

`.env.example` contains placeholders only. Keep real values in the ignored local environment file or the hosting provider's secret store; never expose `ML_SERVICE_API_KEY` or `BETTER_AUTH_SECRET` with a `NEXT_PUBLIC_` prefix.

## Remaining limitations

- Interactive visual and viewport validation remains outstanding because the local automation helper could not start.
- Email verification and password recovery remain outside this phase; registration auto-signs in under the existing Better Auth policy.
- Legacy unlinked assessment records remain preserved and are intentionally inaccessible from account history. No automatic claim or transfer exists.
- The account model supports private saved history, but broader personalized dashboard features remain later roadmap work.
