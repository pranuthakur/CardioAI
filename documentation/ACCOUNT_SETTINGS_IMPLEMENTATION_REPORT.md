# CardioAI Account Settings Implementation Report

**Status: implemented and functionally verified against the existing Neon database using synthetic accounts.** No schema changes or migrations were required.

## Features

- Protected `/account` page loads the authenticated user's actual name, registered email, and creation date from Better Auth and Neon.
- Profile name updates use Better Auth's `update-user` operation, enforce a trimmed 2–100 character display name, persist in Neon, and refresh the initials avatar and navigation state. Email remains read-only.
- Password changes call Better Auth's `change-password`, require the current password, apply the registration password policy, rotate the current session, and revoke previous sessions.
- Appearance controls use the existing shared Light/Dark/System theme provider and persistence; no parallel theme store was added.
- Privacy section explains that history is saved only when explicitly selected on an assessment and that raw health measurements are not stored. It links to the privacy policy and history page.
- Active session list shows dates and current-session status without exposing tokens or claiming unreliable device details. Users can revoke one session, other sessions, or all sessions.
- Danger Zone requires current-password verification and explicit `DELETE` confirmation. Better Auth removes the account and sessions; the existing foreign-key cascade removes only history rows owned by that account. Unassigned legacy records remain untouched.
- The authenticated account API is private/no-store, validates requests, checks same-origin mutations, scopes session revocation to the authenticated user's own Better Auth session list, and does not return internal user IDs, password hashes, or session tokens.
- Authenticated navigation shows initials, account/dashboard links, and sign-out on desktop and mobile layouts.

## Architecture and files

- `src/app/(app)/account/page.tsx` — server-protected account page, actual user metadata retrieval.
- `src/components/account/account-settings.tsx` — account sections and interactions.
- `src/app/api/account/route.ts` — private account snapshot and validated/CSRF-checked account operations.
- `src/components/auth/auth-nav.tsx`, `src/lib/auth/initials.ts` — initials avatar and authenticated navigation.
- `src/lib/auth/auth.ts` — Better Auth name/password constraints and supported account deletion configuration.
- `src/components/feedback/confirm-dialog.tsx` — destructive action confirmation and in-flight disabling.
- `tests/api/account.test.ts`, `tests/unit/initials.test.ts`, `tests/integration/account-settings-live.test.ts` — route, initials, and opt-in Neon integration coverage.

There were no database changes. The existing `assessment_history.user_id` foreign key already has `ON DELETE CASCADE`; Better Auth's existing user/session/account tables and Neon-backed auth rate limiter were reused. No account-wide history-saving preference was added: consent remains explicit for each assessment, preventing a settings toggle from silently enabling storage.

## Verification results

| Check | Result |
| --- | --- |
| TypeScript | Passed (`npx.cmd tsc --noEmit`) |
| ESLint | Passed for `src` and `tests` (`npx.cmd eslint src tests`) |
| Vitest | 47 passed; 2 opt-in live tests skipped in the default full-suite run |
| Python ML/FastAPI tests | 19 passed; pytest was directed to a workspace-local temporary directory because the default system temp directory denied access |
| Production build | Passed on Next.js 16.5.1 |
| Live Neon account settings test | Passed with two random synthetic accounts |
| Live password recovery regression | Passed with controlled in-memory test email transport |
| Local website HTTP check | `/` returned 307 to `/login` for an unauthenticated request |
| FastAPI health | HTTP 200; model loaded |
| Interactive browser visual check | Unavailable: the computer-use helper failed to start in this environment. No claim of visual viewport verification is made. |

The live account test also fetched `/account` over HTTP with a synthetic authenticated session and verified the server-rendered profile/settings content. It verified profile name persistence and validation, incorrect-current-password rejection, password change, old-password rejection, new-password authentication, individual session revocation, sign-out of other devices, sign-out everywhere, invalidation of both pre-existing sessions after password change, cross-account history isolation, account deletion, owned history cascade, deletion-session invalidation, and preservation of unassigned legacy history. Test account, history, and rate-limit cleanup was limited to the exact random synthetic IDs/IPs created by the test. The integration test uses distinct reserved synthetic source IPs so its repeated sign-ins do not trigger the application's per-IP abuse limit; it still checks the application's real sign-in and recovery limiting paths in the appropriate flows.

The live Phase 8 recovery regression verified reset request enumeration protection, valid/invalid/expired/reused tokens, password change, old-password rejection, new-password sign-in, previous-session revocation, Neon-backed rate limiting, mandatory login, cross-account history isolation, and a real prediction through the running Next.js/FastAPI workflow. The earlier recipient-confirmed Resend delivery remains documented in `PASSWORD_RECOVERY_REPORT.md`; no extra email was sent for Phase 9.

One default Python invocation hit a Windows permission error creating pytest's global temp directory. Re-running with `--basetemp=.pytest-tmp` succeeded (19 passed). The helper was not granted elevated privileges and no security policy was changed.

## Limitations

- No interactive browser/viewport session could be started, so mobile/tablet/desktop appearance and keyboard interactions were not visually inspected in this run. Automated theme tests and server-side route checks passed.
- Last activity uses Better Auth's session `updatedAt`; no device name is shown because reliable device identity is not available.
- No separate persistent history preference exists by design; each assessment retains its explicit save consent.

## Local preview

- Website: http://localhost:3000/
- Login: http://localhost:3000/login
- Account settings: http://localhost:3000/account
- FastAPI health: http://localhost:8000/health
