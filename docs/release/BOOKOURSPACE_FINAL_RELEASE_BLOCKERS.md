# BookOurSpace Final Release Blockers

Phase 35 · 2026-11-29 · status vocabulary: OPEN / MITIGATED / RESOLVED

## Critical / High — must close before production

| ID | Severity | Blocker | Evidence | Owner | Status |
| --- | --- | --- | --- | --- | --- |
| RB-01 | Critical | LOGIN incident — possible unauthorised write during an earlier CLI session | Standing instruction; status must remain `POSSIBLE WRITE — UNRESOLVED` | Owner / DBA | OPEN |
| RB-02 | High | Hosted PostgreSQL RLS, grants, function privileges and deployed secrets unverified | No hosted access authorised this phase | Owner / DBA | OPEN |
| RB-03 | High | Privacy policy and terms not published; in-app screens show “being prepared for publication” | `src/components/ProfileScreen.tsx` legal screen | Legal / Product | OPEN |
| RB-04 | High | Google Play requires an external account-deletion web page; only the in-app path exists | `ProfileScreen` delete flow; Play User Data policy | Product / Legal | OPEN |
| RB-05 | High | Account closure not verified against the hosted RPC, auth-user deletion, retention and audit effects | `tests/account-closure-api.test.mjs` passes locally only | Backend | OPEN |
| RB-06 | High | Billing idempotency and refund/settlement semantics unapproved | Prior phase proposals; no approval recorded | Product / Finance | OPEN |
| RB-07 | High | Migration manifest drift (local migration files vs manifest) | Closed 2026-12-05: `node supabase/tests/migration_manifest.mjs` → `PASS manifest verified: baseline + 93 migrations, unique versions, sha256 match`; the same check plus `validate_pending_production_migrations.sh` runs in CI | Backend | RESOLVED |

## Medium

| ID | Blocker | Status |
| --- | --- | --- |
| RB-08 | Physical Android/iOS device testing and Samsung Internet not performed (emulation only) | OPEN |
| RB-09 | Visual review of the nine control classes whose hit areas were enlarged | OPEN |
| RB-10 | Two smoke tests required one retry in a full matrix run; 6/6 passed on repeat with retries disabled | MITIGATED (monitor) |
| RB-11 | Bundle chunks above 500 kB | OPEN (performance, not functional) |
| RB-12 | Hosted email/phone verification delivery, multi-device session revocation in production | OPEN |
| RB-13 | App Store privacy URL, purpose strings, Data safety form and target API level evidence | OPEN |

## Resolved this phase

| ID | Defect | Resolution |
| --- | --- | --- |
| RF-01 | iOS Safari focus auto-zoom on 11–14px form controls | 16px floor at narrow and coarse-pointer media queries |
| RF-02 | Twelve rendered controls below the 24×24 pointer minimum | Hit areas raised, flex shrink removed on the privacy dismiss |
| RF-03 | No regression coverage for device-class contracts | `e2e/device-compatibility.spec.ts` added and passing on three engines |

## Not blockers (recorded for transparency)

- `src/components/SettingsScreen.tsx` is not imported anywhere; its logout button only shows an alert. It is unreachable dead code, not a user-facing fake action. The reachable sign-out path calls the real `logoutGoogleSession`.
