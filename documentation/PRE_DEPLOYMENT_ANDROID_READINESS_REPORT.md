# CardioAI Pre-deployment and Android Readiness Report

Audit updated: 2026-12-14

## Registration 500: root cause and resolution

The prior HTTP 500 was caused by the local Next.js process being started inside a restricted sandbox without outbound network access to Neon. Evidence: a direct Neon `SELECT 1` from the restricted process failed with `fetch failed`; the same read-only query succeeded when network access was permitted. Public auth schema inspection then confirmed the configured `auth_user`, `auth_account`, `auth_session`, `auth_verification`, and `auth_rate_limit` columns and indexes match the repository migrations. `BETTER_AUTH_URL` resolves to port 3000, matching the test server and request Origin; no port or trusted-origin mismatch was found.

After restarting the local production server with Neon connectivity, isolated registration returned HTTP 200. Its uniquely named synthetic account was deleted. No auth code, rate limit, trusted-origin policy, database schema, or security control was changed or weakened. The service must have outbound Neon access in the environment where it runs.

During the first full E2E run, prediction workflows also returned 502 because the previously running FastAPI process used a temporary local test bearer key rather than the configured server-side key. FastAPI was restarted with the key loaded from the ignored local environment file without displaying it; health returned `ok` with the model loaded, and the full E2E rerun passed. No credential values are included here.

## Files modified for this issue

- `documentation/PRE_DEPLOYMENT_ANDROID_READINESS_REPORT.md` — this updated report only.
- No application source, model artifact, database record, or security configuration was changed. Existing working-tree edits were preserved.

## Full regression results

| Check | Result |
| --- | --- |
| TypeScript (`npm.cmd exec tsc -- --noEmit`) | Passed |
| ESLint (`npm.cmd run lint`) | Passed |
| Vitest, normal mode | 82 passed, 11 opt-in live tests skipped |
| Vitest, all live Neon suites enabled | 18 files passed; 93 tests passed, 0 skipped |
| Playwright E2E (`npm.cmd run test:e2e`) | 8 passed, 0 failed |
| FastAPI tests | 15 passed |
| ML pipeline tests | 9 passed |
| npm audit | 0 vulnerabilities across 668 dependency entries |
| Python pip-audit: `ml_service/requirements.txt` | No known vulnerabilities found |
| Python pip-audit: `ml/requirements.txt` | No known vulnerabilities found |
| Production build (`npm.cmd run build`) | Passed |

Across the fully enabled run this accounts for the 125 passing tests in the prior baseline: 93 Vitest, 8 Playwright, 15 FastAPI, and 9 ML pipeline tests. The all-live Vitest run exercised the history/dashboard, password recovery (using the controlled in-test email transport), account settings, and PDF integration suites against Neon with synthetic fixtures and cleanup. Playwright exercised registration, login, logout, protected pages, password recovery entry behavior, assessment validation/prediction, consent, PDF download, dashboard, history, comparison, account settings/deletion, security, themes, footer credit, and responsive UI. All Playwright flows cleaned up their synthetic accounts and associated test records.

The E2E accessibility scan reported zero WCAG 2.1 A/AA findings on login, results, dashboard, assessment, history, assessment details, account, privacy, and comparison. Browser-specific axe checks are part of the Edge E2E run.

## Cross-platform compatibility matrix

| Target | Result | Actual coverage / blocker |
| --- | --- | --- |
| Microsoft Edge / Chromium | Passed, partial scope | Full 8-test E2E suite; authenticated/public workflows. Separate viewport matrix covered public login, registration, password recovery, and privacy pages. |
| Google Chrome | Not separately run | Edge uses Chromium; Chrome executable/profile was not tested independently. |
| Firefox | Blocked | Playwright Firefox downloaded, but launch failed with `spawn UNKNOWN` on this Windows host, including an elevated retry. |
| Safari / WebKit | Blocked | Playwright WebKit downloaded; launch validation reports missing `libxml2.dll`. |
| Samsung Internet | Not tested | No Android device or Samsung browser runtime available. |
| Android System WebView | Not tested on device | Browser viewport/touch emulation is not an Android device or OEM WebView test. |
| iPhone/iPad Safari / WKWebView | Not tested | No iOS simulator/device and WebKit cannot launch on this host. |
| Windows | Partial | Current Windows environment only. |
| macOS / Linux | Not tested | No host or CI runners for these operating systems available in this session. |

### Viewport and device-profile results

In Edge Chromium, public `/login`, `/register`, `/forgot-password`, and `/privacy` pages were checked at 320×740, 390×844, 768×1024, 1024×768, and 2560×1440 CSS pixels (20 checks). All returned HTTP 200, had no horizontal overflow, and recorded no page errors. Separate public-page checks also covered 360px, 1366px, 1920px, and landscape 844×390. A temporary authenticated account with two synthetic predictions was used for 108 checks over nine routes (`/`, dashboard, assessment, results, history, record detail, account, about, privacy) and 12 profiles: 320×740, 360×800, 390×844, foldable-like 673×841, 768×1024, 1024×768, 1366×768, 1440×1000, 1920×1080, 2560×1440, 844×390, and 1024×768. All returned HTTP 200 without horizontal overflow; account and history data were deleted afterward. That context had touch emulation enabled. The full E2E suite additionally exercised comparisons and interactive workflows.

These profiles approximate phone, tablet, laptop, and large desktop dimensions. They do not validate real foldables, display cutouts, physical pixel density, OEM font scaling, Android gesture/three-button navigation, or native keyboard resizing. Browser mobile emulation must not be presented as Android/iOS device compatibility.

## Confirmed bugs and fixes

- Registration 500: local process lacked outbound Neon access. Resolved for this session by running Next.js with the permitted Neon network path; isolated signup now succeeds. No code/schema/security change was appropriate because the app and DB schema agreed.
- Prediction 502 during first full E2E attempt: FastAPI was started with a temporary key that did not match the app's configured key. Resolved by restarting FastAPI with the configured key loaded privately. Full suite passes.
- No website layout, authentication, or model defect was confirmed. No assertions or tests were disabled or weakened.

## Browser and device gaps

- Firefox is installed but cannot spawn on this host. WebKit is installed but missing `libxml2.dll`; both require a compatible browser-test runner or host dependencies.
- Only Edge was available for end-to-end execution. Chrome/Safari/Samsung browser version interoperability remains unverified.
- Existing desktop/mobile flows, CSS safe-area bottom utility, and reduced-motion handling were exercised or inspected, but actual notch insets, system text scaling, mobile keyboard resize, touch navigation, offline/slow-network recovery, and native share behavior were not validated on physical devices.

## Website deployment readiness

Local website verification is green: production build, TypeScript, lint, normal and live-enabled Vitest, full Edge E2E, FastAPI, and ML tests passed. npm and Python dependency audits found no known vulnerabilities in the audited inputs. Registration's 500 is resolved for a properly network-enabled local server; production must allow the server to reach Neon and configure matching `ML_SERVICE_URL`/`ML_SERVICE_API_KEY` values without exposing them to clients. No deployment was attempted. Cross-browser coverage limitations remain as listed above.

## Future Android and iOS conversion readiness

No native conversion was started. Current Capacitor 8 documentation states minimum Android API 24 (Android 7), WebView Chrome 60+, and iOS 15; the requested Android 10 target is API 29 and therefore above the framework minimum. Capacitor 8 development requires Node 22+ and Android Studio 2025.2.1. Recheck these at conversion time because Capacitor and plugins evolve. Sources: [Capacitor 8 Android support](https://capacitorjs.com/docs/v8/android), [Capacitor support policy](https://capacitorjs.com/docs/v8/main/reference/support-policy), [Capacitor environment setup](https://capacitorjs.com/docs/v8/getting-started/environment-setup).

Before native release, test Android API 29 and current Android on physical Pixel/AOSP and Samsung devices, recording System WebView versions. Cover tablet, foldable, cutouts, both navigation modes, landscape, large system font, keyboard resizing, offline/slow network, and file sharing. Test iPhone/iPad simulators and devices with WKWebView, safe areas, keyboard, orientation, downloads/share, and back navigation. Verify plugins, secure session storage, app links, permissions, signing, privacy disclosures, and store requirements.

## Local services

- Website: http://localhost:3000 (HTTP 200 verified after final build)
- FastAPI: http://localhost:8000/health (`ok`, model loaded true)

Both services were running at final verification. Availability depends on the Windows session and the Next.js process retaining outbound Neon connectivity.
