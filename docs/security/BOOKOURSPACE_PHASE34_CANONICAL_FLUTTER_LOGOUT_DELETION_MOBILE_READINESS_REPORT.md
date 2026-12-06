# BookOurSpace Phase 34 Canonical Flutter, Logout, Deletion, and Mobile Readiness Report

## Status

Phase 34 was read-only. No Flutter, React, test, configuration, SQL, migration, RLS, deployment, credential, or infrastructure changes were made. No hosted service or database was accessed.

Production remains **NO-GO**. Flutter authorization remains **BLOCKED**. The LOGIN incident remains **POSSIBLE WRITE — UNRESOLVED**.

## 1. Canonical Flutter repository

A canonical Flutter repository could not be established from local Git evidence.

Inspected candidates included:

- `/Users/aa/Downloads/bookmyspace_andriod (1)`
- `/Users/aa/Downloads/bookmyspace (5)`
- `/Users/aa/Downloads/bookmyspace (1)`

They contain Flutter source and `pubspec.yaml`, but no `.git` directory, remote, branch, or commit identity. Archives such as `BookMyspace_Andriod-main.zip`, `BookMyspace_Andriod2-main.zip`, and `bookourspace_flutter_reference.zip` provide lineage clues only, not canonical ownership.

The React repository is Git-verifiable:

- Path: `/Users/aa/Downloads/bookourspace-react`
- Remote: `https://github.com/Naren-SDET-QA/bookourspace-react.git`
- Branch: `feat/universal-gps-tracking`

No Flutter source changes are authorized or integrated until the owner supplies a Git-verifiable canonical checkout/remote and confirms the shared backend/schema contract.

## 2. Logout verification

React logout path:

1. `logoutAuthoritativeSession()` POSTs to `/api/auth/logout`.
2. The server records the token signature as revoked in production memory or the local authoritative store in non-production.
3. Client authoritative session state is cleared.
4. Supabase Auth sign-out is attempted.
5. Network/sign-out failures are swallowed after local state clearing.

Existing local evidence covers:

- Expired session rejection.
- Logout revocation.
- Protected access rejection after logout.
- Session replacement/sign-out race protection.
- No hosted verification of deployed revocation persistence or cross-device behavior.

Command:

```sh
node --test tests/auth-session-race.test.mjs tests/google-oauth-auth-contract.test.mjs
```

Result within the combined command: **19 passed, 0 failed** for these two files. The combined command also included account closure, which failed during TypeScript import resolution as described below.

## 3. Account deletion/closure verification

React account closure is implemented as account closure, not an unconditional client-side delete:

- `src/components/ProfileScreen.tsx` requests `POST /api/account/close` with the current Supabase access token and signs out only after success.
- `src/server/accountClosureApi.ts` requires configured server credentials.
- It verifies the Supabase identity, requires a recent `auth_time` window, binds the RPC owner argument to the verified user ID, and calls `close_account_server` with a server-only key.
- Super-admin closure responses are separately rejected for review.
- The actual privileged RPC and hosted database behavior were not executed or verified.

The existing test file `tests/account-closure-api.test.mjs` could not run under the direct Node command because `accountClosureApi.ts` imports `./supabaseGoogleIdentity` without a resolvable extension in this invocation:

```
Error [ERR_MODULE_NOT_FOUND]: Cannot find module .../src/server/supabaseGoogleIdentity
```

This is a local TypeScript/ESM test-runner resolution failure, not evidence that the closure authorization itself passed or failed. No production configuration was changed to work around it.

Account-closure gaps:

- No disposable local RPC/database execution was performed.
- Recent Google authentication and server-side owner binding are covered by the test source, but the privileged RPC’s deletion/closure effects remain unverified.
- Hosted Edge Function/RPC, auth-user deletion, retention, booking/refund handling, and audit behavior remain unverified.
- A successful closure test must prove the current account is affected, another account is not, and required records follow the approved retention policy.

## 4. iOS and Android first-submission readiness

Local Capacitor metadata is present:

- App ID/bundle identifier: `com.bookourspace.app`
- Web directory: `dist`
- Android: versionCode `1`, versionName `1.0`, target/compile SDK `36`.
- iOS: marketing version `1.0`, build `1`, bundle identifier `com.bookourspace.app`.
- iOS debug configuration contains `CAPACITOR_DEBUG = true`.

Readiness blockers:

- No signed release artifact was built or inspected.
- Apple/Google developer account ownership, certificates, provisioning, signing keys, package registration, privacy disclosures, store metadata, screenshots, age/content ratings, support URLs, and review credentials were not verified.
- Production backend URL, Supabase project, auth redirect/deep-link configuration, runtime secrets, and hosted migration parity remain unverified.
- Android release configuration has minification disabled; this may be acceptable for an initial build but requires an explicit release/security decision.
- Conditional Google-services application depends on a local `google-services.json`; its release presence and provenance were not verified.
- No simulator/device, TestFlight, Play internal-test, or store submission was run.
- No deployment or infrastructure action is authorized by this phase.

## 5. Commands and results

Read-only inspection commands included:

```sh
git status --short --branch
git remote -v
find /Users/aa/Downloads /Users/aa/Documents -maxdepth 3 ...
rg -n "signOut|logout|delete.*account|..." ...
rg -n "versionCode|MARKETING_VERSION|PRODUCT_BUNDLE_IDENTIFIER" ...
```

Validation command:

```sh
node --test tests/account-closure-api.test.mjs tests/auth-session-race.test.mjs tests/google-oauth-auth-contract.test.mjs
```

Result: **19 passed, 1 failed**. The single failure was the account-closure module-resolution error above; no test reached hosted services.

No Supabase CLI, linked command, SQL, migration, database service, Docker, hosted API, credential, deployment, or role operation was used.

## 6. Required next approvals

1. Provide and verify the canonical Flutter Git repository, remote, branch, and commit.
2. Approve a shared React/Flutter role and booking contract; keep Flutter authorization blocked until then.
3. Approve a safe local account-closure harness or disposable PostgreSQL/RPC environment.
4. Resolve the TypeScript/ESM import-resolution test harness issue without changing production configuration.
5. Provide independently verified iOS/Android release ownership, signing, store, privacy, backend, and deep-link evidence before any submission work.
6. Keep production status **NO-GO** until logout, closure, hosted authorization, and mobile release verification are independently complete.

## Change summary

Only this documentation report was created:

`docs/security/BOOKOURSPACE_PHASE34_CANONICAL_FLUTTER_LOGOUT_DELETION_MOBILE_READINESS_REPORT.md`

No source changes were integrated.
