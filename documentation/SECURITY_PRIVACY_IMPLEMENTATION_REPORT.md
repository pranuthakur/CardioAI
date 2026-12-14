# CardioAI Security & Privacy Implementation Report

**Phase:** 12 — Security & Privacy Improvements  
**Audit date:** 2026-12-13  
**Scope:** Existing Next.js/Better Auth/Neon application, browser storage and PDF workflow, and FastAPI inference service. This is an implementation review, not a certification or regulatory assessment.

## Method

Reviewed authentication configuration and route handlers, account/history/prediction queries, Zod and Pydantic schemas, FastAPI behavior, client storage, PDF generation, response caching, security headers, environment files, tracked Git content/history, frontend JavaScript bundles, and declared JavaScript/Python dependencies. Focused unit/API tests and opt-in live suites used synthetic accounts and records. Live tests removed their fixtures; a final cleanup removed only orphaned `api:predict:` limiter rows from those deleted synthetic accounts. No account or assessment-history records were reset or removed outside those synthetic fixtures. The unassigned legacy history rows were preserved.

## Findings and remediation

| Severity | Confirmed finding | Remediation / status |
|---|---|---|
| Critical | Installed jsPDF 3.x was covered by npm advisories for local file inclusion/path traversal, PDF injection, and denial of service. | Updated to jsPDF 4.2.1; current npm audit reports zero advisories. Existing current/saved PDF paths were tested. |
| Critical | The installed Vitest/tinypool versions were covered by prototype-pollution-to-RCE advisories. | Updated Vitest to 5.1.2 and its dev-only Node types to v22; complete tests pass. |
| Medium | FastAPI returned exception text and model-load errors, which could disclose private filesystem paths or implementation details. | Prediction and model-unavailable responses now use generic messages. Test cases verify exception details and paths are absent. |
| Medium | Better Auth database errors could log SQL bind parameters, including a presented session token, when Neon requests failed. | Better Auth emits only a generic error signal; session lookup failures fail closed without propagating the exception. Account API session lookups return a sanitized 503. The affected live test account was synthetic and removed; its token is invalid. |
| Medium | Prediction requests lacked a distributed limit, and auth mutations/prediction JSON had no application-level body bound. | Added an atomic Neon-backed per-user limit of 10 predictions per 15 minutes, returning 429. Auth, account, and prediction JSON is streamed and limited to 16 KiB; oversized requests receive 413. Limiter state is removed on account deletion. |
| Medium | Client-supplied `X-Forwarded-For` was forwarded into an internal auth request and could be used to rotate rate-limit identities. | Removed arbitrary forwarding. Vercel deployments use its edge-provided `x-vercel-forwarded-for`; other production hosts must configure a trusted `BETTER_AUTH_IP_ADDRESS_HEADER`. Without one, Better Auth fails closed to a shared per-path bucket. Vercel documents that it overwrites `X-Forwarded-For` and exposes the platform-derived header [here](https://vercel.com/docs/headers/request-headers). |
| Low | Security headers did not cover the full route surface, and transient assessment state had no expiration. | Added global CSP, frame/content/referrer/permissions/COOP headers; production adds HSTS. Session storage is checked against a 15-minute TTL and cleared on new assessment, logout, account switch, and deletion. |

No confirmed SQL injection, cross-account history access, raw measurement persistence, automatic history saving, PDF upload, or public-report-link vulnerability was found in the reviewed implementation. Database statements use Drizzle/parameterized Neon queries, and history operations are scoped to the authenticated user. The prediction schema remains the existing validated 13-feature schema and the trained Logistic Regression model and threshold were not changed.

## Implemented controls

### Authentication, sessions, and APIs

- Mandatory server authentication remains in the protected application layout; protected API routes return 401 without a session.
- Better Auth remains the sole auth system. Passwords retain the existing 12–128 character policy and strength checks. Session and authentication rate limits remain database-backed; prediction traffic now also has a distributed account limit.
- Production uses secure cookies; session cookies are HttpOnly and use Better Auth’s SameSite defaults. Sessions remain server-side, expire after 14 days, refresh daily, and cookie caching is disabled. Existing logout, individual/all-session revocation, password-reset revocation, and account deletion flows remain in place.
- Mutations require same-origin signals. Auth, account, and prediction requests are size-bounded. History filters validate dates, sort/risk values, page numbers, and search length. Sensitive JSON responses remain `private, no-store`.
- History detail/delete operations are owner-scoped. Account responses exclude session tokens and internal account IDs. Account deletion still requires the current password and removes owned history; the unlinked legacy record is untouched.
- The public app health endpoint returns only service status/name/time. FastAPI exposes health and prediction only; interactive docs/OpenAPI are disabled. Prediction requires a constant-time checked server-side bearer key. The Next browser bundle does not receive that key.

### Headers and browser policy

The global CSP is: `default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:`. `unsafe-inline` is retained for Next hydration and the pre-hydration theme initializer; scripts do not allow `unsafe-eval`. Styles permit inline values used by the current UI/chart components. Blob workers and image/data sources cover browser PDF/report behavior. Fonts are emitted locally by Next. Production also sets HSTS for two years with subdomains. Headers were checked on the production server response.

### Health data and reports

- Raw measurements are sent to the authenticated inference service and are not stored in Neon history. Saved history remains opt-in and stores prediction metadata only.
- The current results workflow still needs the measurements to render the result/PDF. They remain in `sessionStorage` for at most 15 minutes and are removed on new assessment, logout, account switch, and account deletion. Stale or malformed values are removed when read. No unrelated appearance preference is cleared.
- PDFs are generated in the browser. They are not uploaded, stored by CardioAI, or used to create history automatically. Current reports can include entered measurements; saved reports do not reconstruct absent measurements. Saved history access remains owner-scoped. The download confirmation warns that a local PDF may contain sensitive health information and remains on-device until deleted.
- The privacy page now describes account/password-hash/session/reset records, optional prediction metadata, temporary browser state, FastAPI processing, Resend password recovery, browser-side PDF behavior, and the educational/medical limitation. It makes no HIPAA/GDPR or similar compliance claim.

### Dependency and secret audits

- JavaScript: production and full `npm audit` both report **0 vulnerabilities** after jsPDF 4.2.1, Vitest 5.1.2, and a narrow patched esbuild override for Drizzle Kit’s old nested loader. The upgrade was verified with tests, TypeScript, lint, and build.
- Declared Python requirements: `pip-audit -r ml_service/requirements.txt` and `pip-audit -r ml/requirements.txt` report **no known vulnerabilities**. The ML pipeline now explicitly requires Pillow 13.0.0 or newer.
- The shared/global Python interpreter audit separately reported 49 advisory records across installed `ecdsa 0.19.2`, `Pillow 12.3.0`, `pip 26.1.1`, and `python-jose 3.5.0`. `ecdsa`/`python-jose` are not declared or imported by this project; pip is environment tooling. The global interpreter was not modified. Use a clean environment installed from the project requirements; if using that shared interpreter, upgrade Pillow to 13.0.0+ and pip to 26.2.0+ and review/remove unrelated `ecdsa`/`python-jose` packages.
- `.env.local` is ignored and not tracked. Example env values are placeholders. The tracked-tree and available Git-history scan found no configured secret literals; one commit was present in history. Frontend JavaScript bundle scan found no configured secret literal. A Better Auth environment-variable *name* exists in a client-side dependency shim, but the secret value is not in the bundle.

## Verification results

| Check | Result |
|---|---|
| `npx.cmd tsc --noEmit` | Pass, no diagnostics |
| `npm.cmd run lint` | Pass |
| `npm.cmd test` | **82 passed**, 11 skipped (live suites are opt-in and run separately) |
| FastAPI tests | **15 passed** |
| ML pipeline tests | **9 passed** |
| Live Neon account settings | **1 passed** |
| Live Neon history/dashboard | **8 passed**, including cross-account checks and Neon-backed prediction 429 |
| Live password recovery | **1 passed**; test email transport was captured in-process, no real reset emails sent |
| Live PDF reports | **1 passed** |
| Combined opt-in live Neon suites | **4 files passed, 11/11 tests passed** against the local Next/FastAPI services; synthetic fixtures were cleaned up |
| npm production/full audits | 0 vulnerabilities / 0 vulnerabilities |
| Python requirements audits | No known vulnerabilities in either declared requirements file |
| Production build | **Pass**; optimized build and TypeScript, 19 routes generated |
| PDF visual review | Both two-page synthetic sample reports and all four refreshed page previews were rendered and reviewed; no clipping, and the current-report model heading stays with its opening explanation |

The final production server smoke check verified a synthetic signup/profile/real-prediction/delete cycle through HTTP routes: the session cookie had `HttpOnly`, `Secure`, and `SameSite=Lax`; profile and real ML prediction returned 200; the unsaved prediction left history at zero; account deletion returned 200; and the same session then returned 401. Unauthenticated prediction returned 401. FastAPI health reported the model loaded, and an authenticated production prediction reached FastAPI with HTTP 200. The production JavaScript bundle scan covered 35 files and found no configured secret literals.

The history suite had one transient Neon `fetch failed` during an earlier run; a bounded `SELECT 1` succeeded and the full suite then passed 8/8. The password-recovery suite’s earlier global history-count assertion was made concurrency-safe by checking only its two synthetic account rows and unchanged unlinked-history count.

The ML pipeline suite initially hit a Windows `tmp_path` permission error in the shared system temp folder. It passed on rerun with `TEMP` and `TMP` pointed at the repository's writable `tmp/phase12-pytest-ml` directory and pytest's cache provider disabled; all 9 tests passed. FastAPI tests passed 15/15 (with upstream pytest/Starlette deprecation warnings).

The final local preview runs the optimized production build at `http://localhost:3001`; the live Neon suites ran earlier against the network-enabled Next development server. Port 3000 already had a separate listener and was left untouched. Public `/login` and `/privacy` returned 200. In production PPR mode, `/` and protected UI routes returned a 200 streaming shell containing Next's redirect digest to `/login`; the response did not contain protected account or dashboard content. Unauthenticated `/api/history`, `/api/account`, and `/api/predict` returned 401 with private no-store caching. FastAPI is running at `http://localhost:8000`; `/health` returned `status=ok` with the model loaded, and direct unauthenticated FastAPI prediction returned 401. Global security headers, including CSP, HSTS, frame restrictions, and COOP, were present. The complete Neon suites verified authenticated account access, history ownership, prediction throttling, unsaved/saved prediction behavior, and PDF ownership.

## Deployment prerequisites and remaining limits

- Set a unique 32+ character `BETTER_AUTH_SECRET`, production `BETTER_AUTH_URL`, and matching trusted origins. Vercel should provide its platform IP header; other production hosts must set `BETTER_AUTH_IP_ADDRESS_HEADER` only to a header supplied/overwritten by a trusted proxy. Do not trust arbitrary client forwarding headers.
- Use HTTPS for the app and ML service, secure production cookies, a verified Resend sending domain, separate production/staging secrets, and a pooled Neon connection string with TLS. Keep `ML_SERVICE_API_KEY` server-side and identical only between the Next backend and FastAPI deployment.
- Rate-limit identity on non-Vercel production depends on the configured trusted header. Leaving it unset intentionally falls back to a shared per-path bucket, which is safe against client spoofing but can cause broader throttling.
- The FastAPI request-size middleware rejects declared bodies over 16 KiB. Deploy behind a proxy/server that also enforces an overall body limit for chunked requests.
- The CSP’s inline script/style allowances are documented compatibility exceptions. Review them if theme initialization or rendering changes. HSTS is emitted by the app only in production; deployment must serve HTTPS.
- The shared Python interpreter advisories noted above are outside declared project requirements. No security certification or regulatory compliance was assessed or claimed.

No deployment or Android conversion was performed.
