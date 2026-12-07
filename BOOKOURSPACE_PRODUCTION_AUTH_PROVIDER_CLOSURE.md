# BookOurSpace — Production Auth & Provider Closure

## Owner evidence and release scope checkpoint

**BLOCKED — DEVELOPMENT / TARGET UNCONFIRMED.** SMS and push each require an **OWNER DECISION REQUIRED** designation. Phase 15 records missing provider evidence and marks both NO-GO. The reviewed release and deployment documents do not establish that either channel is mandatory for the intended release. Record a separate include/defer decision for each channel.

The worktree contains a local SMS fail-closed assertion in `tests/platform-api-contract.test.mjs:213`. This checkpoint inspected its presence. Configured SMS delivery remains unverified. Other outstanding local coverage includes two-instance OAuth session revocation and the skipped database-backed Maps catalog case, both requiring a separately authorized disposable SQL run. If push is in scope, native permission, token registration and device delivery need validation. Existing local test counts below are preserved.

### Minimum owner evidence

- **Identity:** Provide the production GCP project, Cloud Run service and region with Viewer access, or redacted serving-revision metadata showing the runtime Supabase reference. Resume discovery after new access or evidence arrives.
- **OAuth:** Supply the redacted Google toggle, Site URL, matching redirect allowlists and live callback/session evidence for the confirmed target.
- **Razorpay:** Supply redacted live mode/KYC status, webhook URL and delivery status, and confirmation of signing-secret configuration.
- **Messaging:** Supply email provider/configuration status and a redacted delivery receipt. Decide whether SMS is in scope. If included, supply SMS provider/configuration status and a redacted delivery receipt.
- **Maps:** Supply key restriction metadata, billing and quota status, and Terms readiness evidence.
- **Push:** Decide whether push is in scope. If included, supply redacted Firebase/APNs enrollment, native registration and device delivery evidence.

### Checkpoint commands

- `rg -in 'SMS|push notification|APNs' deploy docs/release/BOOKOURSPACE*READINESS* BOOKOURSPACE_PHASE15_PROVIDER_READINESS.md` exited 0. Phase 15 supplied both readiness entries.
- `rg -n -i 'sms' tests/platform-api-contract.test.mjs` exited 0. It located the unconfigured SMS refusal test.

This checkpoint ran no tests, SQL or provider calls.

## Latest Tier 2 follow-up

**BLOCKED — DEVELOPMENT / TARGET UNCONFIRMED.** The named attachment was unavailable at the prior checkpoint, and the repository inventory did not contain it. This pass used the Tier 2 section of `BOOKOURSPACE_PRODUCTION_OWNER_EVIDENCE_REQUEST.md`. The live deployment identity remains unresolved. Tests used local fixtures and provider mocks. This pass ran no database SQL and collected no new live owner evidence.

| Item | Local evidence and status | Live evidence and minimum owner action |
|---|---|---|
| T2-1 Google OAuth | PASS for local callback and session contracts, 18 passed. Android and iOS callback registration matched the app configuration. Durable two-instance revocation was outside this no-SQL run. | OWNER ACTION REQUIRED. For the confirmed production project, provide the redacted Google provider toggle, Site URL, Supabase and Google redirect allowlists, and approved live session validation evidence. |
| T2-2 Razorpay | PASS, 22 passed. Local tests covered raw-body signatures, invalid signatures, event deduplication and missing configuration. | OWNER ACTION REQUIRED. Provide redacted live mode/KYC status, webhook endpoint and delivery status, and signing-secret presence confirmation. |
| T2-3 Email/SMS | PASS for email, 7 passed. The unconfigured provider fails closed, and Resend is mocked. SMS behavior was outside the focused email suite. | OWNER ACTION REQUIRED. Identify required channels and providers and supply configuration presence and redacted delivery receipts for each. |
| T2-4 Maps | PASS for local gating and mocked Places behavior, 3 passed. The PostgreSQL catalog case was skipped. The server-only key and Terms/Privacy flag gate requests. | OWNER ACTION REQUIRED. Provide redacted key restriction settings, billing, quota and Terms acceptance for the confirmed target. |
| T2-5 Push | BLOCKED pending release scope. Phase 15 provider readiness lists push as NO-GO. Native release docs reviewed do not establish that push is mandatory for this release. Prior local checks found neither native Firebase file nor the Capacitor push plugin. | OWNER ACTION REQUIRED. Confirm whether push is required. If required, provide Firebase/APNs enrollment, approved native configuration and a redacted device delivery receipt. |

### Latest commands

Each test command ran from the repository in Bash with `set -o pipefail`. The commands below omit the trailing `| tail -8` used for output display. All four exited 0 with zero failures.

```sh
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test ./node_modules/.bin/tsx --test --test-concurrency=1 tests/google-oauth-auth-contract.test.mjs tests/native-oauth-callback.test.mjs tests/native-platform-oauth.test.mjs
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test ./node_modules/.bin/tsx --test --test-concurrency=1 tests/stay-razorpay-signature.test.mjs tests/razorpay-sandbox-webhook.e2e.test.mjs
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test ./node_modules/.bin/tsx --test --test-concurrency=1 tests/transactional-email.test.mjs
env -i PATH="$PATH" HOME="$HOME" NODE_ENV=test ./node_modules/.bin/tsx --test --test-concurrency=1 tests/location-search-api.test.mjs
```

`rg -in 'push|firebase|apns' BOOKOURSPACE_PHASE15_PROVIDER_READINESS.md deploy/native/README.md` exited 0 and found the Phase 15 push entry. `git diff --check` exited 0 before the report edit. No provider configuration or dependencies changed.

## Prior checkpoint

## Verified locally

| Item | Evidence | Status |
|---|---|---|
| Google-only auth (password/email OTP disabled) | `signInWithEmailPassword`/`signUpWithEmailPassword`/`signInWithMagicLinkOtp` throw disabled | PASS (code review) |
| PKCE flow + session persistence | `supabaseClient.ts` createClient auth config | PASS (code review) |
| Native vs browser session detection | `detectSessionInUrl: !Capacitor.isNativePlatform()` | PASS (code review) |
| Protected route verification | `/api/auth/protected/*`, `/api/auth/me` | PASS (code review) |
| TypeScript + unit tests | 0 errors; 596 pass | PASS |

## Provider status (all require owner verification)

| Provider | Local evidence | Production verification | Status |
|---|---|---|---|
| Google OAuth | Callback/session tests and config references | Console client/redirect verification unavailable | BLOCKED |
| Razorpay/payment | Server-side validation + local tests | Live/sandbox account, webhook reachability, signature | BLOCKED |
| Email/SMS | No approved production provider config | Provider selection + config | BLOCKED |
| Maps/location (Google Places) | Local geolocation paths | Quota/key/domain/terms readiness | BLOCKED |
| Push notifications | Native project conditionally supports Google services | Enrollment/config verification | BLOCKED |

## Configuration checklist (owner actions)

- Supabase Auth: Google provider enabled, redirect URLs include `http://localhost:5173/auth/callback` and `<production origin>/auth/callback`, site URL set.
- Google Cloud Console: authorized redirect URI `https://obkfgxjzlscungkhbyvq.supabase.co/auth/v1/callback`; client ID/secret stored in Supabase dashboard only.
- OAuth deep links consistent for Android/iOS Capacitor.
- Session refresh and logout tested on two instances (local harness available: `run_session_revocation_two_instance.sh`).
- Password reset flow (if enabled) and email delivery verified.

## Verdict

**BLOCKED** — local auth code controls pass; live provider configuration and verification unavailable. No provider config changed.
