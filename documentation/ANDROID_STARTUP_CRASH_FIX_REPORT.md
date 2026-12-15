# CardioAI Android Startup Crash Fix Report

**Date:** 2026-12-15
**Application:** CardioAI (`com.cardioai.app`)
**Fixed release:** 1.0.1 (version code 2)

## Root cause

The published 1.0.0 APK was installed and launched on an Android 15 (API 35) emulator with Chrome available. Logcat showed:

```text
FATAL EXCEPTION: main
java.lang.RuntimeException: Unable to start activity
  ComponentInfo{com.cardioai.app/com.cardioai.app.MainActivity}:
  java.lang.NullPointerException: CustomTabsSession is required for launching a TWA
Caused by: java.lang.NullPointerException: CustomTabsSession is required for launching a TWA
  at com.cardioai.app.MainActivity.onCreate(...:23)
```

`MainActivity` passed `null` to `TrustedWebActivityIntentBuilder.build()`. AndroidX requires a non-null `CustomTabsSession`; the API documentation marks the session parameter non-null. This exception occurred before Android could hand the launch to Chrome. It reproduced from the release APK, so the failure was not caused by R8 or a release-only code path.

## Changes made

- Replaced the `null` session with a real session created after binding to the selected browser's `CustomTabsService`.
- Added the Custom Tabs service intent to the manifest `<queries>` block so Android 11+ package visibility can find Chrome and other Custom Tabs providers.
- Kept the fixed HTTPS production URL as the only launch origin. The TWA still relies on Digital Asset Links verification.
- Added a five-second service-connection timeout and a browser-controlled Custom Tab fallback if a provider/session cannot be established. The fallback keeps normal browser controls visible.
- Changed the launcher from `BridgeActivity` to a plain Android `Activity`; the hosted Next.js site opens in Chrome, so initializing an unused embedded Capacitor WebView was unnecessary.
- Added a short user-facing message for the rare case where no browser can handle the production HTTPS URL.
- Left release R8/minification enabled and unchanged. No new Android permission was added.
- Set `versionName` to `1.0.1` and `versionCode` to `2` after the corrected debug and release launch paths passed runtime checks.

The non-null session requirement and Custom Tabs binding APIs are documented by [AndroidX `TrustedWebActivityIntentBuilder`](https://developer.android.com/reference/androidx/browser/trusted/TrustedWebActivityIntentBuilder) and [AndroidX `CustomTabsClient`](https://developer.android.com/reference/androidx/browser/customtabs/CustomTabsClient).

## Android runtime verification

No USB-connected physical phone was available. Testing used the installed Android 15 / API 35 x86_64 emulator. Chrome (`com.android.chrome`) was installed and its Custom Tabs service was available.

| Build | Result |
|---|---|
| Original signed 1.0.0 APK | Reproduced the fatal `NullPointerException` at startup; captured the stack above. |
| Corrected debug APK, version 1.0.0/code 1 | Installed and launched. No `AndroidRuntime` fatal was emitted; Chrome's Custom Tab activity became foreground. |
| Corrected signed, minified release APK, version 1.0.0/code 1 | Installed and launched with R8 enabled. No `AndroidRuntime` fatal was emitted; Chrome's Custom Tab activity became foreground. |
| Final signed release APK, version 1.0.1/code 2 | Installed as an update over 1.0.0. Package Manager reported version code 2, version name 1.0.1, min SDK 29, target SDK 37. No `AndroidRuntime` fatal was emitted; Chrome's Custom Tab activity became foreground. |

The emulator ran headless under software CPU emulation. Its Chrome log reported `Digital Asset Links connection failed`, and its screenshot output was black, so the emulator did not provide a reliable visual check of page rendering or toolbar-free TWA presentation. This is recorded as a runtime-environment limitation; it is not reported as a successful on-device DAL validation.

The public [Digital Asset Links endpoint](https://cardio-ai-omega.vercel.app/.well-known/assetlinks.json) was independently fetched from the host: HTTP 200, no redirect, `application/json`. Its JSON contains `delegate_permission/common.handle_all_urls`, package `com.cardioai.app`, and both the debug and existing release certificate fingerprints. The release fingerprint is `83:08:8A:DA:97:6D:82:C5:A5:10:B4:EF:0D:82:64:72:49:D0:34:77:5C:99:3A:B4:1B:D2:49:AC:6C:C0:89:17`, matching the signed 1.0.1 APK.

## APK artifact

- **Path:** `release/CardioAI-v1.0.1.apk`
- **Size:** 1,406,798 bytes
- **SHA-256:** `058AC7168FE8CE4FD72DAFC0D90DE8553DAC001DD6A54297C23092791B4F13EE`
- **Signature:** verified with APK Signature Scheme v2; existing 3072-bit RSA release certificate retained.
- **Package/version:** `com.cardioai.app`, 1.0.1 (2)
- **Minimum Android:** API 29 (Android 10)

Signing passwords and keystore contents are not included in this report or repository changes.

## Scope and limitations

Only Android launcher code/configuration and this report were changed. The website, trained model, database, backend credentials, and Digital Asset Links deployment were not modified. A physical-phone confirmation of the Chrome DAL fetch and visual fullscreen presentation remains outstanding because no phone was available and the headless emulator could not complete DAL validation.
