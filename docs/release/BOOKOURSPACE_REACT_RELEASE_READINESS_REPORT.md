# BookOurSpace React Release Readiness Report

Phase 35 · 2026-11-29 · branch `feat/universal-gps-tracking` · baseline `6c3fb05`

## Verdict

**Production: NO-GO.** The React web application is locally verified for the audited device classes and auth/authorization contracts, but production release remains blocked by unverified hosted database authorization state, missing published legal copy, a missing external account-deletion web page, approval-gated payments, and the standing LOGIN incident status `POSSIBLE WRITE — UNRESOLVED`.

This report does **not** claim App Store or Google Play approval, and does not claim zero rejection risk.

## What was verified this pass

| Area | Result |
| --- | --- |
| TypeScript (`npm run lint`) | exit 0 |
| Production build (`npm run build`) | exit 0; bundle-size warnings for chunks >500 kB |
| Unit/API suite (`npm test`) | 527 tests, 509 pass, 0 fail, 18 skipped, exit 0 |
| Focused auth/authorization suite | 50 pass, 0 fail, exit 0 |
| Browser shell matrix, Chromium | 26 pass (2 single retries, non-reproducible) |
| Browser shell matrix, Firefox | 26 pass |
| Browser shell matrix, WebKit | 26 pass |
| Device matrix (overflow, 24px targets, 16px form text, scroll containment), Chromium / WebKit / Firefox | 4 + 4 + 4 pass |
| Secret scan (`VITE_*SECRET/SERVICE/PASSWORD/HMAC`, tracked `.env`) | clean; only `.env.example` tracked |
| `git diff --check` | exit 0 |

## Defects found and fixed

1. **iOS Safari auto-zoom.** Header search (12–14px), language select (11px), sort select (12px) and venue filter selects (11px) triggered Safari’s focus zoom on phones. A 16px floor now applies at `max-width: 767px` and on `pointer: coarse` devices.
2. **Sub-24px pointer targets.** Category zoom out/in were 16×16, zoom reset 33×14, the privacy-banner dismiss was flex-shrunk to 12×24, location controls were 16–20px tall, the verified-only pill was 46×14, bento search overlay controls were 18–20px, and the footer action row was 16px tall. All now meet the WCAG 2.2 SC 2.5.8 24×24 minimum.
3. **Regression coverage.** `e2e/device-compatibility.spec.ts` locks the 320–1920 overflow matrix, the 24×24 target rule, the 16px form-text rule and scroll containment.

## Remaining release gates

1. Hosted PostgreSQL RLS, grants, function privileges and deployed secrets verified independently.
2. Published privacy policy and terms (current in-app screens state the copy “is being prepared for publication”).
3. Account-closure verification end-to-end against the trusted backend, plus the external web deletion resource Google Play requires.
4. Billing idempotency, refunds and settlement semantics approved by product/finance before any implementation.
5. Cross-browser evidence on physical Android/iOS hardware and Samsung Internet.
6. Visual review of the controls whose hit areas were enlarged.
7. LOGIN incident resolved; status remains `POSSIBLE WRITE — UNRESOLVED`.

## Safety constraints honoured

No hosted Supabase access, no linked CLI commands, no production migrations, no RLS/policy changes, no credential rotation, no deployments, no real payments or refunds, no destructive git commands, no Flutter work. Existing dirty and untracked files were preserved.
