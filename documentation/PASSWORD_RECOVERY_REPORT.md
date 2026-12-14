# CardioAI Password Recovery Report

**Status: password recovery verified against the existing Neon database using a controlled test email transport. Real Resend delivery was confirmed by the recipient during Phase 8. Durable authenticated-session persistence after reset and sign-in has since been reverified against Neon.**

## Implemented

- Better Auth 1.7.30 native `request-password-reset` and `reset-password` endpoints.
- 30-minute reset-token expiry; Better Auth stores reset tokens in `auth_verification`, consumes them on reset, and rejects invalid, expired, or replayed tokens.
- `revokeSessionsOnPasswordReset: true`; the password update uses Better Auth's supported reset flow.
- Server-side password-strength validation reuses the registration policy.
- Database-backed reset-request limit: 3 requests per 15 minutes, in addition to existing sign-in/registration limits.
- `/forgot-password` and `/reset-password` pages with generic account confirmation, validation, loading/error states, show/hide password controls, and the existing themed auth frame.
- Functional Forgot Password link on `/login`.
- Resend REST API transport, server-only credentials, trusted-origin/path validation, 8-second timeout, and HTML/plain-text email templates. Reset URLs are not logged by application code.
- Test-only in-memory transport setter guarded by `NODE_ENV === "test"`.
- `.env.example` placeholders for `RESEND_API_KEY` and `EMAIL_FROM`.
- Opt-in live lifecycle test: `tests/integration/password-recovery-live.test.ts`.

## Verification

| Check | Result |
| --- | --- |
| TypeScript | Passed after correcting Neon test result types |
| ESLint | Passed |
| Vitest | 42 passed; the opt-in Neon integration test is skipped in ordinary runs |
| Python ML/FastAPI tests | 19 passed; upstream Starlette/httpx deprecation warning |
| Production build | Passed; `/forgot-password` and `/reset-password` routes generated |
| Email template tests | 2 passed, covering escaping, expiry copy, link, and plain-text alternative |
| Live Neon password reset lifecycle | Passed with the opt-in integration test and in-memory test email transport |
| Live Resend delivery | Verified: Better Auth returned HTTP 200, the recipient confirmed inbox arrival, and the reset link completed successfully |
| Live post-reset sign-in | User reported successful sign-in during Phase 8; a subsequent live regression created a new authenticated session and confirmed Better Auth could resolve it from Neon after password reset. |
| Local services | Next.js was restarted on port 3000 with `.env.local`; FastAPI health is `ok` with the model loaded on port 8000 |

### Live Neon test results

The live test verified generic identical responses for known and unknown email addresses; reset request/token generation using the controlled transport; invalid, weak-password, expired, and replayed-token rejection; successful password change; old-password rejection; new-password sign-in; revocation of two existing sessions; database-backed request throttling (three allowed, fourth 429); preservation of account-owned assessment history; account history isolation through the live API; mandatory login behavior; and a real prediction through the authenticated Next.js endpoint to FastAPI. The test used two synthetic accounts and two synthetic history rows, then removed only those exact accounts, rows, and rate-limit buckets.

The test runner issue was that Next's `loadEnvConfig` intentionally excludes `.env.local` when `NODE_ENV=test`. The live test now explicitly reads the existing ignored `.env.local` through `@next/env`'s `processEnv` without printing values. It successfully reused the existing Neon settings. A post-cleanup audit found zero synthetic recovery accounts and confirmed the assessment table remains at **1 total row / 1 unlinked row**; the existing unlinked assessment was not modified.

## Run the live recovery test

1. The live test reuses the existing ignored `.env.local`; no credential copying is required.
2. Run ` $env:RUN_LIVE_PASSWORD_RECOVERY='1'; npx.cmd vitest run tests/integration/password-recovery-live.test.ts --configLoader native` from PowerShell.
3. The test captures reset messages in memory, creates two synthetic accounts and history rows, and deletes only those accounts, rows, and synthetic rate-limit buckets.

The reset URL is held in the test process memory and is not printed. Do not run the opt-in test against a production database.

## Configure real Resend delivery

1. Create a Resend account and an API key with email-sending permission.
2. In the original CardioAI directory, run `powershell.exe -NoProfile -STA -File .\scripts\configure-resend-local.ps1`. The helper opens a Windows Forms dialog with a masked API key field, Show/Hide control, and email field. Both fields support Ctrl+V and a right-click Paste menu. It checks that `.env.local` is ignored and untracked, preserves all unrelated existing environment entries, and stores the recipient only in the Git-ignored `.resend-test-recipient` file. Credentials and recipient are not printed.
3. The helper sets the requested `EMAIL_FROM="CardioAI <onboarding@resend.dev>"`. If Resend requires domain verification for the account or sender, verify the sender in Resend and use the matching address in `.env.local`.
4. Restart Next.js after saving. Submit `/forgot-password` for the test address, verify arrival in that inbox, open the link, set a new password, and verify sign-in with the new password plus invalidation of previous sessions. The application must not log reset URLs or claim delivery based only on a successful HTTP submission.
5. Real delivery must not be reported as verified until the message is observed in the recipient inbox and the reset workflow is completed.

### Resend GUI save troubleshooting

The initial GUI save error was caused by passing a null backup path to `.NET File.Replace`; Windows/.NET Framework rejects that call with “The path is not of a legal form.” The real `.env.local` was not read-only and could be opened exclusively, so no file lock or permissions fault was found. The save handler now captures its control/path variables with `GetNewClosure()`, uses a same-directory backup for atomic replacement, and displays only sanitized exception type/message diagnostics. It leaves unrelated environment variables intact. The save function was tested using dummy credentials and a disposable temporary Git repository; database/auth sentinel values remained unchanged, generated temporary files were removed, and environment/recipient files were ignored. Windows PowerShell 5.1 passed the syntax and save-path checks. PowerShell 7 was not installed for runtime verification.

## Remaining verification and limitations

- The recipient confirmed receipt and successful link-based reset for a synthetic CardioAI account. A later controlled Neon regression verified successful new-password authentication and resolution of the new session after reset, while both prior sessions were rejected.
- The Resend email-list read request returned 401. This does not invalidate send access: Resend documents sending-access keys as limited to sending email; the application send endpoint accepted the reset request. See [Resend API key permissions](https://resend.com/changelog/new-api-key-permissions).
- The initial audit immediately after the recipient's manual sign-in returned zero active sessions, so persistence was initially marked unresolved. The later programmatic regression resolved this gap: a fresh sign-in after reset returned a session that Better Auth successfully retrieved from Neon, and the former sessions remained invalid. The synthetic regression account and its exact test rows were cleaned up; the existing unassigned legacy assessment remains untouched.
- No password recovery routes bypass mandatory authentication for the main application. `/forgot-password` and `/reset-password` are public entry points; application pages and data APIs remain protected.
