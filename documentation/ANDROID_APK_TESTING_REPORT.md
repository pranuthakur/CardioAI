# Phase 18 — CardioAI release APK and Android testing

**Status:** Signed release APK built and verified. Release Digital Asset Links are deployed and match both the debug and release certificates. Static/web verification passed. Device runtime testing could not be performed because no physical device was connected and the available emulator definitions did not become ADB-ready.

## Release configuration

| Setting | Verified value |
| --- | --- |
| App name | CardioAI |
| Package ID | `com.cardioai.app` |
| Version name / code | `1.0.0` / `1` |
| Minimum / target Android API | 29 (Android 10) / 37 |
| Android Gradle Plugin / Gradle | 9.4.1 / 9.6.0 |
| Keystore | `android/release-signing/cardioai-release.p12` (local, ignored) |
| Local signing properties | `android/keystore.properties` (local, ignored; contains passwords) |
| Release signing SHA-256 | `83:08:8A:DA:97:6D:82:C5:A5:10:B4:EF:0D:82:64:72:49:D0:34:77:5C:99:3A:B4:1B:D2:49:AC:6C:C0:89:17` |

The 3072-bit RSA PKCS#12 release keystore was generated locally with a cryptographically random password. The password is not included here or in terminal output. The keystore and password properties are excluded by both Android and root Git ignore rules, and their local ACLs restrict access to the two build identities used in this environment. Neither file was committed.

### Keystore backup

Back up `cardioai-release.p12` to at least two encrypted, access-controlled locations outside this repository (for example, an encrypted offline backup and an organization-approved encrypted vault). Store the matching password in a password manager separate from the keystore backups. Do not put either file in Git, email, chat, or an unencrypted shared folder. Verify a restored copy with `keytool -list` before relying on the backup. Losing this key prevents updates signed as the same app identity; do not generate a replacement for an update.

## APK artifact

- **Path:** `C:\Users\Jatin Thakur\Downloads\CardioAI\release\CardioAI-v1.0.0.apk`
- **Size:** 1,789,426 bytes (about 1.71 MiB)
- **SHA-256:** `B0BE29F08D6929C6CD4C23134281A4D232AD3767D7271A3E69C38821875C2C23`
- **Signature:** `apksigner verify` passed; one signer, APK Signature Scheme v2. The signer certificate digest matches the generated release keystore and the public DAL entry.
- **Manifest:** `aapt dump badging` reports package `com.cardioai.app`, CardioAI label, version code 1, version name 1.0.0, `sdkVersion='29'`, and target SDK 37.

## Digital Asset Links deployment

Commit `55ab313dad8074c75b8ba8f639287190d2f4b12b` pushed the release fingerprint while preserving the debug fingerprint. GitHub's Vercel status check reported **success** for the deployment.

The public URL `https://cardio-ai-omega.vercel.app/.well-known/assetlinks.json` was requested directly without authentication or redirect following. It returned HTTP 200 with `application/json; charset=utf-8`; the response parsed as JSON and included `com.cardioai.app` and `delegate_permission/common.handle_all_urls`. Both the actual debug keystore and release keystore fingerprints matched the deployed response.

## Verification results

| Check | Result |
| --- | --- |
| Release Android build | Passed: `gradlew :app:assembleRelease`; signed release APK produced. |
| APK signature and manifest metadata | Passed: signer, package, app label, version, min SDK and target SDK inspected. |
| DAL local JSON and certificates | Passed: valid JSON; debug and release certificate SHA-256 values match their keystores and APK signer. |
| Vercel deployment | Passed: GitHub Vercel status `success` for the release DAL commit. |
| Public DAL response | Passed: unauthenticated HTTP 200; no redirect; JSON MIME type; package, relation and both fingerprints verified. |
| APK credential scan | Passed: scanned packaged APK entries for database URLs, private-key headers and configured backend credential markers; zero matches. The APK contains the public CardioAI origin, not server credentials. |
| TypeScript | Passed: `npm exec tsc -- --noEmit`. |
| ESLint | Passed: `npm run lint`. |
| Unit tests | Passed: 14 files and 82 tests; 4 files and 11 tests skipped. Vite emitted its existing native config-loader warning. |
| Next.js production build | Passed: dynamic website routes compiled; existing Google Fonts were fetched during the network-enabled build. |
| Dependency audits | Passed: full `npm audit --audit-level=high` and production-only `npm audit --omit=dev --audit-level=high` each reported 0 vulnerabilities. |
| Existing local website | Passed: `http://localhost:3000` returned HTTP 200 after the build; local dev server is running. |
| Android runtime | Not run: `adb devices -l` showed no connected device. The configured `Pixel_4` and API 37 emulator attempts did not reach an ADB-ready state. No installation or UI behavior is claimed as tested. |

## Runtime test status and manual instructions

The following device checks remain **not run**: installation and launch; launcher icon and splash; toolbar-free TWA presentation; registration/login and persistent sessions; dashboard; all 13 assessment fields and real prediction; history search/filter/comparison; PDF generation/download/open/share; account settings; light/dark appearance; Android back behavior; keyboard/form scrolling; offline/recovery; and portrait/landscape layouts. These require a booted Android 10+ device or emulator. The release APK's signing and DAL are verified, but that does not substitute for Android runtime testing.

On a connected Android 10+ device with Chrome installed, install and launch the APK:

```powershell
adb install -r "C:\Users\Jatin Thakur\Downloads\CardioAI\release\CardioAI-v1.0.0.apk"
adb shell monkey -p com.cardioai.app 1
```

Then use a test account and verify each item above. Confirm the app opens the production site without browser controls after Chrome validates the deployed DAL association. Complete an assessment using test data, confirm the returned prediction and saved history, test PDF download/open/share, and repeat navigation after force-stop/relaunch. Test airplane mode and recovery, keyboard visibility, back navigation and both orientations. Do not use real patient data for acceptance testing. Record device model, Android version, Chrome version and actual outcomes in a follow-up.

## Scope and limitations

- The website remains a dynamic Next.js app served from Vercel; no backend route, database credential, inference service, trained model or recovery-email configuration was changed.
- The TWA uses Chrome's web runtime, so website PDF downloads and sharing use Android/Chrome web download behavior. Native device interaction was not available for verification.
- A release certificate is now associated with the public domain. The debug association remains present for local debug builds.
- No paid services, custom domain, Play Store publication or Phase 19 work was started.
