# Phase 8 — Android and iOS Readiness

## Evidence

The existing React + Capacitor application was exercised in a mobile browser
viewport (390 × 844) against the local server:

```bash
E2E_BASE_URL=http://127.0.0.1:3011 npx playwright test e2e/ai-mobile.spec.ts \
  --project=chromium --workers=1
# 1 passed
```

Covered:

- AI discovery panel is visible and responsive at 390 px; horizontal overflow
  `≤ 1 px`.
- Panel opens, accepts a query, submits.
- With live RAG disabled, the UI shows a safe alert; no crash or secret text.
- The panel sends the stored bearer token (`getStoredAuthoritativeSessionToken`)
  instead of relying on cookies only.
- Telugu header switch shows `AI తో వెతకండి`.

## Not verified

- No physical Android/iOS device or emulator was available in this environment.
- No `npx cap sync`, native build, store-signing or WebView-specific test was run.
- No background/resume, offline network transition, push, or deep-link test on a
  device.
- Source-link rendering with a **live** result was not exercised on mobile; the
  live RAG database/table is not in the development database.
- Recommendation source links are rendered as source refs in the web panel; a
  device-level tap test is outstanding.

## Blocker

Physical Android and iOS validation remains a release gate. No mobile claim is
made from the viewport test alone.
