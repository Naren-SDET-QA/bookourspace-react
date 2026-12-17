# BookOurSpace All-Device Compatibility Report

Phase 35 · React web only. Flutter and native iOS/Android are out of scope.

## Method

Automated browser emulation through Playwright against the local Express/Vite app with the throwaway PostgreSQL harness. Three engines were executed: Chromium 1255 (Chrome/Edge engine), Firefox 1572, WebKit 2388 (Safari engine).

Commands:

```sh
npx playwright test e2e/app.smoke.spec.ts                      # all three projects
npx playwright test e2e/device-compatibility.spec.ts            # all three projects
```

Both suites start an isolated server (`npm run dev:local`) on a dedicated port. No physical device was used, and no claim of physical-device testing is made.

## Viewport matrix (tested on all three engines)

| Width × height | Class | Overflow | 24px targets | 16px form text |
| --- | --- | --- | --- | --- |
| 320×568 | small Android phone | pass | pass | pass |
| 360×800 | Android phone | pass | pass | pass |
| 375×812 | iPhone SE/13 mini class | pass | pass | pass |
| 390×844 | iPhone 12–15 class | pass | pass | pass |
| 430×932 | iPhone Pro Max class | pass | pass | pass |
| 768×1024 | iPad portrait | pass | pass | n/a (desktop typography) |
| 1024×768 | iPad landscape | pass | n/a | n/a |
| 1280×800 | laptop | pass | n/a | n/a |
| 1366×768 | laptop | pass | n/a | n/a |
| 1440×900 | desktop | pass | pass | n/a |
| 1920×1080 | wide desktop | pass | n/a | n/a |

Additional coverage from the shell suite: 820×1180, 844×390 landscape, 200% text scaling on all six modules, dark/light themes at 390 and 1440, fixed bottom navigation at 320/768/1440, pinch-zoom not disabled, and a visible keyboard focus ring.

## Engine-to-device mapping (approximate)

| Target | Engine used | Status |
| --- | --- | --- |
| Chrome on Android | Chromium | pass |
| Chrome on iOS | WebKit | pass |
| Safari on iPhone | WebKit | pass |
| Safari on iPad | WebKit | pass |
| Firefox desktop | Firefox | pass |
| Edge desktop | Chromium | pass |
| Samsung Internet | not installed | **not tested** |

## Defects fixed in this pass

- Form controls below 16px caused iOS focus zoom (header search 12–14px, selects 11–12px). Fixed with a 16px floor at `max-width: 767px` and `pointer: coarse`.
- Icon and compact controls under 24×24: category zoom buttons (16×16), zoom reset (33×14), privacy dismiss (12×24 after flex shrink), location bars (16–20px tall), verified-only pill (46×14), bento search overlay controls, and footer action links (16px tall).

## Horizontal scroll containers (not defects)

Category and subcategory rails intentionally exceed the viewport and scroll horizontally. The device suite asserts that every control wider than the viewport sits inside a horizontally scrollable ancestor, so nothing is clipped or unreachable. That assertion passes at 320, 390 and 768 on all three engines.

## Limits

- Emulation only; no hardware testing, no real iOS virtual keyboard, no Safari dynamic-toolbar resize, no Samsung Internet.
- Safe-area insets are honoured in CSS (`env(safe-area-inset-*)`) but notch behaviour was not observable in emulation.
- No Lighthouse/Core Web Vitals measurement was run.
- The bundle still emits chunks above 500 kB; that is a performance warning, not a compatibility failure.

## Current implementation update — 2026-12-14

- Extended `e2e/device-compatibility.spec.ts` with a 3840×2160 wide-desktop viewport. The requested matrix now includes 320, 360, 390, 430, 768, 1024, 1366, 1920 and 3840 widths (plus existing intermediate coverage).
- Replaced the previous self-unregistering service worker with a versioned static-only PWA worker in `public/sw.js`. It caches the app shell and same-origin static assets, never caches `/api/` traffic or cross-origin/private responses, and provides an offline navigation fallback.
- Removed the HTML/bootstrap and application code that unregistered all service workers. Registration now occurs only on HTTPS or localhost/loopback in `src/utils/marketplaceCache.ts`.
- Added `tests/pwa-contract.test.mjs` covering the cache boundary, offline shell contract and secure-context registration.
- Current local verification: `node --test tests/pwa-contract.test.mjs tests/p0-blocker-closure.test.mjs` → **5 passed, 0 failed**; `npm run lint` → **PASS**; `npm run build` → **PASS**.
- Current environment has no installed Playwright Firefox, WebKit or Chromium binaries; no new cross-engine or physical-device pass is claimed. Samsung Internet and physical iOS/Android remain external checks.
