# BookOurSpace — Production Blocker Master Register

Scope: React + TypeScript + Capacitor only. Flutter/BookMySpace excluded. No GoDaddy, Google Drive or app-store submission work.

Canonical repository: `/Users/aa/Downloads/bookourspace-react`
Branch: `feat/universal-gps-tracking` @ `c2740d4` (dirty worktree preserved; no reset/clean/stash/commit performed).

## Locally verified (this run)

| Gate | Evidence | Status |
|---|---|---|
| TypeScript (`npm run lint` = `tsc --noEmit`) | 0 errors | PASS |
| Unit/integration test suite (`npm test`) | 596 pass, 1 skipped, 0 fail | PASS (skipped test not counted as pass) |
| Production bundle secret scan (`scripts/check-client-bundle-secrets.mjs`) | 220 browser artifacts, no privileged credential pattern | PASS |
| Env plaintext credential scan (`supabase/tests/check_env_secrets.sh`) | `.env`, `.env.local` clean | PASS |
| Git hygiene (`.gitignore`) | `.env`, `.env.*` ignored except `.env.example`; secrets/keys/logs ignored | PASS |
| Client Supabase resolver (`src/lib/supabaseConfig.ts`) | No implicit target; refuses service-role/secret/DB URL in browser; requires explicit allowlist | PASS (code review) |
| Capacitor config (`capacitor.config.ts`) | appId `com.bookourspace.app`, webDir `dist`, PKCE-friendly; no secret in config | PASS (code review) |

## Blocked (external / hosted / owner approval required)

| # | Blocker | Owner action required | Status |
|---|---|---|---|
| B1 | Production Supabase project identity not conclusively verified in this session (no hosted read performed) | Provide authenticated read-only evidence: project ref, region, DB version, auth, storage, edge functions | BLOCKED |
| B2 | Hosted RLS coverage, table/function privileges, SECURITY DEFINER auth/search paths | Supabase owner approval + maintenance window + backup evidence before any SQL | BLOCKED |
| B3 | Pending/unapplied migrations vs production ledger | Run `compare_migration_history.sh` against production in read-only mode; approve apply plan | BLOCKED |
| B4 | Credential rotation (Supabase service role / DB password / Razorpay / etc.) | Provider-controlled rotation; update consumers via secret store; verify old creds rejected | BLOCKED |
| B5 | Google OAuth production config (redirects, consent screen) | Google Cloud + Supabase Auth owner verification | BLOCKED |
| B6 | Razorpay payment/webhook production config | Razorpay account owner + webhook reachability + signature evidence | BLOCKED |
| B7 | Email/SMS provider | Owner selects and configures provider; code defaults to fail-closed `none` | BLOCKED |
| B8 | Maps (Google Places) | API key restriction, billing, quota, Terms readiness (`BOS_GOOGLE_MAPS_TERMS_READY`) | BLOCKED |
| B9 | Push notifications | Firebase/APNs enrollment and native config verification | BLOCKED |
| B10 | Backup/PITR and restore rehearsal | Supabase owner evidence; restore drill on disposable target only | BLOCKED |
| B11 | Android release signing (keystore, Play ownership) | Android release owner | BLOCKED |
| B12 | iOS release signing (Apple team/provisioning) | iOS release owner | BLOCKED |
| B13 | GoDaddy/hosting (out of current objective; explicitly excluded) | N/A unless user decides to release there | NOT APPLICABLE |
| B14 | Google Drive upload (out of current objective) | N/A | NOT APPLICABLE |
| B15 | App-store submission (out of current objective) | N/A | NOT APPLICABLE |

## Not applicable

- Flutter/BookMySpace work: explicitly excluded by mission.
- Destructive production tests/resets/fake bookings: prohibited; none performed.

## Locally actionable items already closed in this repo

- Payment verification default kept `false` (`PAYMENT_VERIFICATION_AVAILABLE = false`) so UI never claims verified payment without backend.
- Transactions cannot be client-written (`insertRlsTransaction` returns false) and client transactions are not surfaced as proof.
- Demo listings dropped in production; local opt-in via `BOS_STAY_INCLUDE_DEMO`.
- Strict production mode scaffold present (`BOS_STRICT_PRODUCTION_MODE`).

## Items requiring explicit owner approval before any change

- Any hosted SQL, role, policy, Auth, credential, migration, payment, backup or provider change.
- Any production restore or destructive recovery operation.

## Verdict

**NO-GO** for production release. Local engineering gates pass; all hosted/security/provider/recovery/signing blockers remain BLOCKED pending owner evidence. No restricted operation was performed in this session.
