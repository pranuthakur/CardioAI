# CardioAI Authentication Implementation Report

> Historical Phase 7 implementation snapshot. The current login-first behavior and account-owned history are documented in [MANDATORY_AUTHENTICATION_REPORT.md](MANDATORY_AUTHENTICATION_REPORT.md). Guest access has since been disabled; pre-existing anonymous assessment rows remain unlinked.

## Status and architecture

Phase 7 implements email/password registration, login, logout, a protected account profile, and an authorization-checked profile API. It uses **Better Auth 1.7.30** with **`@better-auth/drizzle-adapter` 1.7.30**, the existing Next.js App Router, Drizzle ORM, and Neon PostgreSQL. Better Auth handles password hashing, database-backed sessions, cookies, auth handlers, and the client session hook. The Drizzle adapter is configured with `transaction: false` for the existing Neon HTTP driver.

Better Auth's default password hash is scrypt, a memory-hard hash using Node.js crypto. Auth sessions are opaque database records with a 14-day lifetime and daily refresh. Cookie session caching is disabled so server checks use the database. Login creates a fresh session token. Cookies are HttpOnly, SameSite=Lax, and Secure in production. State-changing auth requests also pass the app's same-origin guard. Sign-up and sign-in are rate limited to five requests per IP per 60-second window using the Neon-backed rate-limit table.

## Dependencies and database changes

Added Better Auth and its Drizzle adapter. The optional SvelteKit peer dependency caused npm to resolve Vite 8, which conflicts with the project's Vite 7 test tooling. The installed Next.js 16, React 19, Drizzle ORM, and Drizzle Kit versions are compatible; installation used `--legacy-peer-deps` to skip the unrelated optional peer resolution. No force install or security-policy changes were used.

The additive Drizzle migrations are `0001_authentication.sql` and `0002_verification-not-null.sql`. They created:

- `auth_user`: necessary profile fields and timestamps, with a unique database index on `lower(email)`.
- `auth_session`: opaque token, expiry, request metadata, and a cascading user foreign key.
- `auth_account`: credential account and the scrypt hash; hashes are not exposed by profile/session APIs.
- `auth_verification`: Better Auth verification-token storage.
- `auth_rate_limit`: shared request counters and time windows.

The existing `assessment_history` table and its records were preserved. The Neon migration ledger has three entries: the existing migration and the two auth migrations. No database reset or assessment schema replacement was performed.

## Routes and behavior

- `/register`: full name, normalized email, password, confirmation, password guidance, visibility toggle, and required privacy-policy acknowledgement.
- `/login`: email/password, visibility toggle, generic invalid-credentials message, registration link, and Continue as Guest.
- `/account`: server-protected account profile; signed-out visitors are redirected to login with a validated local return path.
- `/api/auth/[...all]`: Better Auth endpoints with an additional same-origin guard for state-changing methods.
- `/api/account`: server-side session verification; returns 401 without an authenticated session.

Landing, desktop, and mobile navigation show Sign In/Create Account for guests and a name/initials account menu, Dashboard, Account, and Sign Out for signed-in users. Auth pages use the existing CardioAI theme tokens and support Light, Dark, and System modes. The implementation does not introduce a Forgot Password link.

Guests retain the existing anonymous `cardioai_sid` session and can browse, submit assessments, receive real predictions, and view their session-scoped history without an account. Auth sessions are independent. Guest assessments are not transferred to user accounts, and no account relationship was added to `assessment_history`.

## Security and privacy

Email addresses are lowercased before sign-up and sign-in, and a case-insensitive database unique index prevents duplicate accounts. The server validates name length, email format, password policy, and privacy acknowledgement. Passwords must be 12-128 characters and meet a strength policy that also allows long four-word passphrases. Passwords are never stored as plaintext or written to logs. Auth secrets remain in ignored local environment files and are not included in this report.

`BETTER_AUTH_SECRET` is required and must be a private random value of at least 32 characters. `BETTER_AUTH_URL` sets the canonical app origin. `DATABASE_URL` is the existing Neon connection string. `NEXT_PUBLIC_APP_URL` remains the existing public URL fallback. `.env.example` contains placeholders only.

## Verification results

- Live registration against Neon succeeded for a reserved synthetic `@example.test` account. The exact account was deleted after tests, with dependent auth rows removed by cascade. A direct database check confirmed the credential is hashed, not plaintext.
- Duplicate registration using uppercase email was rejected. Invalid email, weak password, missing privacy acknowledgement, and incorrect password were rejected. Login using uppercase email succeeded and normalized to the stored address.
- Session persistence across requests, session rotation on a subsequent login, logout invalidation, HttpOnly and SameSite=Lax cookie flags, and production Secure-cookie configuration were verified. After logout, the session endpoint returned null and `/api/account` returned 401.
- Sign-up rate limiting returned 429 after the configured limit. Cross-origin sign-out returned 403.
- Signed-out `GET /account` returned 307 to `/login?next=%2Faccount`. The protected account API returned 401. Auth pages returned 200.
- Guest isolation and prediction regression were exercised with the real FastAPI model and Neon persistence: a synthetic assessment produced a real prediction, persisted to guest history, remained available across sign-in/sign-out, and was not visible from a second guest session. One prediction from a completed run was deleted. One additional row from an interrupted smoke test remains: automatic approval review rejected its deletion because the attempted time/model predicate did not prove the exact row belonged to the test. No further deletion was attempted.
- TypeScript check passed with `npx.cmd tsc --noEmit`. ESLint passed on `src`, `tests`, and `vitest.config.ts`.
- Vitest passed: 40 tests in 7 files, including auth policy/redirect tests and existing CSRF, session, API, schema, and theme suites.
- Python ML and FastAPI tests passed: 16 tests. Authentication did not modify the trained model, feature mapping, or prediction logic.
- The final Next.js 16.5.1 production build passed and listed the protected account/API routes as dynamic routes. The Next and FastAPI services were started locally; FastAPI health reported `status=ok` and `model_loaded=true`. With outbound network enabled for the dev server, the Better Auth session endpoint returned 200 against Neon.
- `npm audit --omit=dev` reported zero production vulnerabilities. The full development dependency tree has 7 advisories (5 moderate, 2 critical) in Vitest/tinypool and Drizzle Kit/esbuild tooling. The suggested automatic fix is a breaking downgrade and was not applied.
- Interactive browser viewport testing was unavailable because the managed browser host returned `browser access host is unavailable`. The 375-1920px visual layout, contrast, and browser keyboard checks are therefore not claimed as verified.

## Remaining limitations

Password recovery, OAuth, account-based assessment history, and linking guest history are out of scope. The account page currently displays basic profile details only. One test prediction row remains in Neon because its exact identity could not be proven to the automatic approval reviewer; safe cleanup requires identifying and deleting a confirmed exact row ID. Browser-based responsive and visual accessibility verification remains outstanding.
