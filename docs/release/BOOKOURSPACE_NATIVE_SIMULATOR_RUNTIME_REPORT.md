# BookOurSpace — Android & iOS Simulator Runtime Verification

**Date:** 2026-12-14 (Asia/Kolkata)  
**Repository:** `/Users/aa/Downloads/bookourspace-react`  
**Branch:** `feat/universal-gps-tracking`  
**Scope:** actual Android emulator and iOS Simulator installation, launch, runtime journeys, deep links, permissions, keyboard, orientation, network recovery, role navigation and fixes. No production credentials, deployment, store upload, real transaction or Git push were used.

## Verdict

**PARTIAL PASS — NO-GO for physical/store readiness.**  
Android emulator runtime verification passed across launch, guest entry, session restore, logout, role dashboards, GPS prompt/copy, keyboard, orientation, network loss/recovery, file picker and deep-link handling. iOS Simulator launch, external URL handling, custom-scheme callback and lifecycle passed, but UI interaction, login, booking, camera, keyboard and network scenarios could not be automated on iOS. Real Google OAuth, live Razorpay checkout, push notifications, universal/App Links and physical-device behaviour remain unverified.

## Simulators and builds

| Platform | Target | Build / install |
|---|---|---|
| Android | AVD `BOS_SIGNOFF_API36`, Android 16 (API 36), `sdk_gphone64_arm64`, 1080×2400 @420dpi | `bash ./gradlew :app:assembleDebug` → **BUILD SUCCESSFUL**; `adb install -r` → **Success**; package `com.bookourspace.app` |
| iOS | `BOS QA iPhone 17 Pro` (iOS 26.5), 1206×2622 | `xcodebuild -scheme App -sdk iphonesimulator CODE_SIGNING_ALLOWED=NO` → **BUILD SUCCEEDED**; `simctl install` → **Success**; bundle `com.bookourspace.app` |
| Capacitor | `npx cap doctor` | Android + iOS projects healthy; 9 Capacitor packages |

The production web build intentionally strips API/Supabase config, so a **local-only test artifact** was built with `VITE_NATIVE_API_ORIGIN=http://10.0.2.2:50195` / `http://127.0.0.1:50195`, `VITE_BOS_LOCAL_DEV_AUTH=1`, and a disposable local PostgreSQL backend. No production Supabase or payment credentials were placed in the test bundle. For local HTTP on Android only, a **debug-only** manifest enables cleartext and a conditional test-only Capacitor mixed-content flag was used; release defaults remain secure.

## Test results

### Android emulator — PASS/BLOCKED matrix

| Check | Result | Evidence |
|---|---|---|
| Install + cold launch | **PASS** | Capacitor loaded local assets, `platform=android`, rendered marketplace home |
| Entry screen (Google/mobile/guest) | **PASS** | Fresh install showed all three entry paths; mobile OTP screen opened |
| Guest session + module navigation | **PASS** | PG, Classes, Services, Function Hall, Stay, Movies open; no page overflow |
| Session restoration after force-stop | **PASS** | Token/local storage persisted; `/api/auth/me` 200 after relaunch |
| Logout | **PASS** | Profile → Sign Out → confirm cleared token/entry choice |
| Role dashboards | **PASS** | Customer, Provider, Admin, Super Admin sessions via local API; Provider Hub and Admin Console (20 sections) rendered |
| Guest authorization boundary | **PASS** | Guest could not open `#admin` / `#provider`; Admin console not exposed |
| Back navigation | **PASS** | Hardware back walked route history; home exits |
| GPS permission prompt | **PASS** | Native Android permission dialog shown for location |
| GPS denial copy | **FIXED + PASS** | Native message now: “Allow location for BookOurSpace in device settings…”, no Chrome/site wording |
| File picker (gallery/documents) | **PASS (picker)** | Profile edit → Android DocumentsUI picker opened; upload itself blocked by local “Storage setup required” |
| Keyboard + safe area | **PASS** | Search field focus: `mInputShown=true`, viewport resized 840→528; screenshot no clipping |
| Orientation | **PASS** | Rotated 412×840 → 864×360; no horizontal overflow; restored portrait |
| Network loss/recovery | **PASS** | Airplane mode: `navigator.onLine=false`, API TypeError; after disable: API 200 |
| OAuth callback deep link | **FIXED + PASS** | Custom-scheme `/auth/callback?code=invalid` delivered; `bos-google-oauth-error` fired (no silent drop) |
| External URL handling | **PASS** | `https://bookourspace.com` left app for Chrome; custom scheme stayed in app |
| Header layout at phone width | **FIXED + PASS** | Logo/actions overlap removed (logo right 188px, actions start 192px at 412px); iOS screenshot confirms |
| Search / venue / booking / checkout | **PARTIAL/BLOCKED** | Modules open; local seed returned zero venue/stay matches for tested dates; no checkout or real charge executed |
| Real Google OAuth / registration | **BLOCKED** | No production Supabase client in isolated native build; real OAuth requires approved production config |
| Razorpay checkout | **BLOCKED** | Not reachable without authenticated booking/API; no real transaction |
| Push notifications | **FAIL/NOT IMPLEMENTED** | No `@capacitor/push-notifications` plugin, FCM/APNs config or notification listener |
| Camera capture (actual) | **BLOCKED** | Permission declared; file picker opens; camera capture/upload not exercised |

### iOS Simulator — matrix

| Check | Result | Evidence |
|---|---|---|
| Install + cold launch | **PASS** | App launched via `simctl`; marketplace rendered; screenshot captured |
| Header overlap fix | **PASS** | Rebuilt app screenshot shows logo, VERIFIED, language, Google and menu without overlap |
| Custom-scheme deep link | **PASS** | `com.bookourspace.app://auth/callback?code=invalid` delivered; app process remained foreground |
| External URL handling | **PASS** | `https://bookourspace.com` opened Safari with “Open in BookOurSpace?” prompt |
| Lifecycle terminate/relaunch | **PASS** | `simctl terminate` + `launch` restored home |
| Runtime logs | **PASS with warning** | No crash/fatal; two non-fatal WebKit/ImageIO `'WEBP' reader initImage` errors logged |
| Login/registration/logout/session | **NOT AUTOMATED** | No in-simulator WebView driver attached; UI actions require manual/simulator automation |
| Search/booking/checkout/Razorpay | **NOT AUTOMATED/BLOCKED** | Same limitation plus production/API configuration |
| Camera/gallery, keyboard, orientation, network, back | **NOT AUTOMATED** | No iOS input/network automation in this environment |
| Push notifications | **FAIL/NOT IMPLEMENTED** | Same missing plugin/config as Android |

## Defects found and fixed

1. **Header actions overlapped the BOS logo on phone widths** (both platforms): changed the header actions row to `min-w-0 flex-1 overflow-x-auto` so actions consume remaining width/scroll instead of overlapping. Regression test added in `e2e/device-compatibility.spec.ts`; Android DOM + iOS screenshot verified.
2. **`/api/health` had no CORS headers for native clients** (route was registered before native CORS middleware). Moved native CORS registration ahead of liveness/readiness. Android WebView fetch now returns **200**; source regression test added in `tests/web-app-cors.test.mjs`.
3. **Native GPS denial copy referenced Chrome/site permissions.** `gpsUserMessage` now platform-aware; Android simulator displays “Allow location for BookOurSpace in device settings…”. Regression test added in `tests/browser-geolocation.test.mjs`.
4. **Native app listeners did not attach when Supabase was unavailable** (`appUrlOpen` logged “No listeners found”), so back navigation and OAuth callback handling were silently dead if auth config was missing. Listeners now attach for every native platform; missing Supabase produces the explicit OAuth error path. Verified by Android invalid-callback test and `tests/native-app-integration.test.mjs`.
5. Added debug-only native QA switches: `android/app/src/debug/AndroidManifest.xml` (cleartext for loopback HTTP) and conditional `android.allowMixedContent` driven by `BOS_NATIVE_ALLOW_MIXED_CONTENT=1`; both default off in release.

## Evidence

- Android: `.local/screenshots/native/android-*.png` (launch, entry, mobile OTP, keyboard, landscape, offline/recovered, provider, admin, super-admin, customer stays, search, GPS prompt/copy, profile, file picker, logout, header-fixed, OAuth callback).
- iOS: `.local/screenshots/native/ios-*.png` (launch, entry, header-fixed, deep-link callback, external URL, relaunch).
- Commands/logs: `/tmp/bos-emulator.log`, `/tmp/bos-android-build2.log`, `/tmp/bos-ios-runtime-build.log`, `/tmp/bos-native-*.log`.
- Web regression after fixes: **26/26 passed** (device matrix incl. new header-overlap test, Admin/Provider responsive, login, PWA, accessibility); new native unit tests **16/16 passed**; lint/build **PASS**.
- Full Chromium suite earlier in the working tree: **213 passed, 38 skipped, 0 failed**; this run's changes were re-verified with the targeted suites above.

## Pass / fail counts

- **Android emulator:** 17 checks passed; 1 partial (search/venue/booking data/checkout not reached); 4 blocked by environment or missing production config (real Google OAuth, Razorpay, camera capture, iOS-equivalent automation); 1 not implemented (push notifications).
- **iOS Simulator:** 6 checks passed (install/launch, header layout, custom-scheme callback, external URL, lifecycle relaunch, non-crashing logs with WebP warning); 3 journey groups not automated; push not implemented.
- **Regression after fixes:** 26 web E2E tests passed; 16 native unit tests passed; lint/build passed. Full Chromium baseline earlier in this working tree: 213 passed, 38 skipped, 0 failed.
- **Local commit:** recorded in `feat/universal-gps-tracking` as the commit containing this report and the native fixes.

## Remaining physical-device-only / blocked checks

- Real Google OAuth round-trip, mobile OTP delivery and production session revocation on device.
- Real Razorpay test-mode checkout, return URL and webhook outcome (no real charge).
- Push notification registration and delivery (plugin/config absent).
- Universal/App Links (AASA/assetlinks) and verified-link behaviour.
- Camera capture, gallery upload to production Storage, receipt download/share.
- iOS UI journeys (login/roles/search/booking/keyboard/orientation/network) and iOS back-swipe.
- Physical iOS/Android devices, keyboard safe-area, notch/dynamic-island, low-end performance and Samsung Internet/Safari/Firefox/Edge.

**Verdict: PARTIAL PASS (simulators) / NO-GO for production and physical-device readiness.** No production credentials, deploy, store submission, real transaction or push was performed.
