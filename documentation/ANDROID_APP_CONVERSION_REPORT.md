# Phase 17 — CardioAI Android app conversion

**Status:** Native Android project and Trusted Web Activity (TWA) launcher implemented. Android debug compilation and web checks pass. The debug certificate's Digital Asset Links (DAL) association is deployed and verified on the public Vercel origin. An emulator was available but did not become available to ADB, so device runtime behavior remains unverified.

## Architecture

CardioAI is a dynamic Next.js application that depends on server authentication, API routes, Neon data and the hosted inference service. Static export or duplicating those backend functions would break the existing product.

The Android launcher now opens the production HTTPS origin using AndroidX Browser's `TrustedWebActivityIntentBuilder`. A verified TWA uses Chrome as a full-screen, standalone web app. That preserves the hosted app's existing authentication, account isolation, dashboard, 13-input assessment, predictions, history, settings, themes and server-rendered routes. Website session cookies remain in Chrome's browser profile. Links outside the verified origin are handled by Chrome's browser navigation behavior.

TWA requires Chrome and a valid association served from `https://cardio-ai-omega.vercel.app/.well-known/assetlinks.json`. The deployed file contains the package name and this workstation's debug signing certificate. Its public response returned HTTP 200 directly, required no authentication, contained valid JSON, and matched the built debug APK signer. The repository does not have the release signing certificate (and this phase does not create one), so a future release build signed with a different certificate must add its SHA-256 fingerprint to the same file before release installs can launch without browser controls. A release certificate mismatch can fall back to Custom Tab UI.

The TWA uses Chrome's web runtime rather than a remote Capacitor WebView. The existing PDF generator uses jsPDF in the website; Chrome handles the resulting PDF download and the system's downloaded-file sharing. This build does not add a native Capacitor filesystem bridge to the remote site. Android runtime PDF behavior was not device-tested.

## Versions and compatibility

| Component | Version/configuration |
| --- | --- |
| Node.js / npm | 24.18.0 / 11.16.0 |
| Java in shell | Temurin 21.0.13 LTS |
| Gradle daemon runtime | Android Studio JBR 25.0.4 |
| Capacitor core / Android | 9.2.0 |
| Capacitor CLI | 9.1.1 |
| Capacitor Browser / Splash Screen / Status Bar | 9.0.2 each (kept in the project; Browser no longer launches the production site) |
| Android Gradle Plugin | 9.4.1 |
| Gradle wrapper | 9.6.0 (minimum required by AGP 9.4.1) |
| Android SDK | min API 29; compile/target API 37 |
| AndroidX Browser | 1.10.0 |
| App ID | `com.cardioai.app` |

Gradle 9.8.2 was configured previously but was not a compatible resolution: the installed AGP requires at least 9.6.0. The wrapper now targets 9.6.0. An approved network-enabled build fetched the required distribution/dependencies and `assembleDebug` completed successfully.

## Implementation

- Added AndroidX Browser and a TWA launch from `MainActivity`; the site is no longer opened by the shell's Chrome Custom Tab button.
- Added `public/.well-known/assetlinks.json` for the package ID and this workstation's existing Android debug certificate. No signing credential was created or changed.
- Updated the Gradle wrapper to 9.6.0 and set AndroidX Browser to 1.10.0, matching the Android Browser plugin's minimum callback API.
- Kept Capacitor 9 Android project setup, API 29 minimum, API 37 compile/target, current brand assets, adaptive launcher icon, splash screen and Internet-only permission.
- Kept the existing Next.js app dynamic and hosted. No ML model, backend, Neon/Render credential or password recovery setting was changed.
- Fixed the development-only `tar` advisory by overriding the vulnerable 7.x range with `tar: ^8.0.2`; npm resolved 8.1.8 and updated both manifests/lockfile.

## Security and privacy

- Native app configuration contains the public HTTPS origin and public app/certificate association only; it contains no backend secrets or credentials.
- TWA full-screen trust is granted only after Chrome validates the origin-to-package/certificate association. The current DAL entry covers only the existing debug certificate. Release needs the actual release or Play signing fingerprint.
- The app requests only `INTERNET`. The TWA does not add an independent account store or backend path; existing server authorization continues to isolate account data.
- PDFs are generated client-side by the existing website and downloaded via Chrome. Downloaded reports can contain health data and remain under Android's download/file controls.
- `npm audit --omit=dev` and full `npm install` audit report zero vulnerabilities after the `tar` update. The overridden `tar` dependency is development-only through Capacitor CLI.

## Verification results

| Check | Result |
| --- | --- |
| Capacitor configuration | Passed: `npx cap config` recognizes CardioAI, app ID and local shell directory. |
| Android project sync | Passed: `npm run android:sync` copied the shell and synchronized Android plugins. Capacitor also logged a nonfatal permission error creating its user-level AppData config folder; sync itself returned success. |
| Android debug compilation | Passed: `gradlew :app:assembleDebug`; APK at `android/app/build/outputs/apk/debug/app-debug.apk`. |
| TypeScript | Passed: `npm exec tsc -- --noEmit`. |
| ESLint | Passed: `npm run lint`. |
| Unit tests | Passed: 14 files and 82 tests; 4 files and 11 tests skipped. Existing Vite config-loader warning remains. |
| Next.js production build | Passed after granting build access to the existing Google Fonts imports. Routes remain dynamic where required. |
| Dependency audit | Passed: npm install audited 564 packages with 0 vulnerabilities; `npm audit --omit=dev` also reports 0. Capacitor CLI resolves `tar@8.1.8`. |
| Emulator/device | Not run: `Medium_Phone_API_37.0` was started but did not register with `adb devices` or finish booting during the check. No physical device was attached. |
| GitHub and Vercel deployment | Passed: Android implementation and DAL were pushed to `main`; GitHub's Vercel status check reported success. |
| Public DAL endpoint | Passed: direct unauthenticated HTTPS request returned HTTP 200 with `application/json`; no redirect was returned. Response parsed as JSON and contained package `com.cardioai.app` and `delegate_permission/common.handle_all_urls`. |
| DAL/debug certificate match | Passed: the response fingerprint matches the debug keystore SHA-256 and the debug APK signer digest. |
| Android runtime TWA verification | Not run: emulator did not register with ADB. Public DAL content is verified, but Android's runtime verified-mode presentation was not observed on device. |
| Production website authenticated flow | Not run on Android: runtime testing was blocked by the unavailable ADB device. Website code and backend configuration were not changed. |
| Local website | Running at `http://localhost:3000` (HTTP check returned 200). |

## Known limitations and next actions

1. Before any release distribution, add the release-signing certificate SHA-256 to the DAL file and verify the installed release app opens full-screen. No release key was created in this phase.
2. Boot a working emulator or connect a device to verify launch, shared login persistence, back navigation, offline/retry behavior and PDF downloads/sharing. The current build has compile verification only.
3. TWA requires an installed supported browser and network access to the hosted site.
4. Capacitor Browser/Splash Screen/Status Bar dependencies remain synchronized with the local shell; the production website runs in Chrome's TWA and cannot invoke Capacitor plugins directly.

## Phase 18 APK instructions

Phase 18 has not started. For a later debug APK rebuild, synchronize and compile:

```powershell
npm.cmd run android:sync
Set-Location android
.\gradlew.bat assembleDebug
```

The debug APK is at `android/app/build/outputs/apk/debug/app-debug.apk`. Production signing credentials, release APK/AAB signing, store upload and publication are outside Phase 17.
