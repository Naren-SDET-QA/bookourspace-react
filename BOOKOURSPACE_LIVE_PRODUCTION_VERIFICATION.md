# BookOurSpace — Live Production Verification

Date: 2026-12-03 (Asia/Kolkata)
Repository: `/Users/aa/Downloads/bookourspace-react`
Production ref under verification: `obkfgxjzlscungkhbyvq`

## Final verdict

**BLOCKED**. Live project identity is now verified, and the CLI incident has current evidence, but production migration/schema security, backup/recovery, credential rotation, provider configuration, and release signing remain unproven or owner-controlled. No production mutation was performed.

## Evidence timestamp and method

Evidence was collected on 2026-12-03 using Supabase CLI 2.117.0 and gcloud read-only commands from the local Mac. Secret values were not printed. The CLI update notice to v3.5.0 was observed but no CLI upgrade was performed during this verification.

## Blocker status

### 1. Hosted Supabase identity — VERIFIED

Evidence: `supabase projects list` returned the linked project:

- ref/id: `obkfgxjzlscungkhbyvq`
- name: `React`
- region: `ap-south-1`
- status: `ACTIVE_HEALTHY`
- PostgreSQL: 17.11.0.011 / engine 17
- linked: true

The identity matches the stated production reference. This does not by itself prove schema, RLS, provider, or backup readiness.

Safe next action: retain this project identity as the production target and use a supported read-only database/API path for the remaining inspections.

### 2. Migration ledger and hosted schema — BLOCKED

Evidence: local inventory is exactly 87 SQL migration files; `supabase/migration_manifest.mjs` passes with 87 unique entries and matching SHA-256. The local reconciliation self-test passes.

Live attempt: `supabase migration list --linked` attempted a database connection and failed before reading the ledger:

```text
failed to connect ... user=cli_login_postgres ...
FATAL: role "cli_login_postgres" is not permitted to log in (SQLSTATE 28000)
```

No live ledger/schema parity, RLS, privileges, or constraints can be claimed from this result.

Required access/approval: a supported Supabase read-only database inspection path that does not use the blocked CLI login role, or Supabase Support’s approved remediation for the role incident. Then compare the live ledger and schema against all 87 local migrations.

### 3. CLI login-role incident — BLOCKED / CURRENT EVIDENCE CAPTURED

The current error proves that `cli_login_postgres` exists but is not permitted to log in. It does not prove memberships, grants, `SET ROLE` reachability, or whether any historical privileged path remains. No command recreated or altered the role.

Required owner action: obtain Supabase Support confirmation and a supported read-only role/grant inspection or cleanup procedure. Do not use the historical CLI dump/dry-run path or recreate the temporary login role.

### 4. RLS, grants, privileged RPCs, Storage, Edge Functions — BLOCKED

No live database connection was available for RLS/table/function privilege inspection. `supabase functions list --project-ref obkfgxjzlscungkhbyvq --output json` returned `[]`, indicating no deployed Edge Functions visible through the authenticated API session. This may be intentional, but it must be reconciled against the application’s expected server/Edge architecture.

Required owner action: confirm whether zero Edge Functions is intended; provide read-only SQL/API evidence for RLS policies, table/function grants, `SECURITY DEFINER` authorization/search paths, Storage policies, and privileged RPC callers. Any changes require separate exact approval.

### 5. Credentials — BLOCKED / NO ROTATION CLAIMED

Local environment and bundle scans remain clean. The authenticated session exposed a gcloud account (`monapatisravya28@gmail.com`) and visible GCP projects, but no active gcloud project was configured and no Cloud Run/Secret Manager consumer inventory was obtained. Secret values were not accessed.

Required owner action: provide redacted Secret Manager, Cloud Run, CI, Supabase, provider, Edge/native consumer inventory; identify affected versions; approve and execute rotation; verify old credentials are rejected. No rotation was performed or inferred.

### 6. Backup, PITR, recovery point, restore rehearsal — BLOCKED

No provider-console backup/PITR/retention/recovery-point evidence was available through the inspected access. No restore was initiated.

Required owner action: provide current backup schedule, retention, PITR status, encryption/access evidence, latest recoverable point, RPO/RTO, and an approved disposable-target restore rehearsal. Production restore remains prohibited without explicit approval.

### 7. Providers — BLOCKED

No live Google OAuth, email/SMS, Razorpay/webhook, Maps, WhatsApp, or push configuration was verified. Existing local tests are not production evidence. No provider settings were changed.

Required owner action: provide provider-console access/evidence or approved sandbox/live verification accounts, then verify redirects, webhook reachability/signatures, delivery, quotas/restrictions, and secret consumers without exposing values.

### 8. Android/iOS signing — BLOCKED / LOCAL CONFIG REVIEWED

Local native configuration uses bundle id `com.bookourspace.app` and automatic iOS signing. The production build guard stopped immediately because `VITE_NATIVE_API_ORIGIN` is unset and must come from an approved Cloud Run `status.url`. No signing secret or certificate was accessed.

Required owner action: provide approved API origin, Android release keystore/Play ownership, Apple Developer team/provisioning, and permission for signed release/device smoke tests. Do not create or revoke signing credentials in this task.

### 9. Dirty worktree — REQUIRES OWNER ACTION

The worktree remains intentionally dirty with approximately 413 modified/untracked paths, including server, auth, migration, deployment, tests, and UI changes. No reset, clean, stash, overwrite, commit, or push was performed.

Required owner action: review and integrate the concurrent changes, especially security-sensitive files, before release.

## Safe actions completed

- Verified the authenticated production Supabase project identity and region.
- Attempted supported migration-ledger read; captured the current `cli_login_postgres` failure without mutation.
- Confirmed no visible deployed Edge Functions through the authenticated API session.
- Confirmed local 87-file migration inventory and manifest checksum.
- Confirmed local environment and bundle security gates remain passing from the current baseline.
- Confirmed gcloud authentication exists but no active project is selected; no cloud resource was modified.
- Preserved all dirty worktree changes.

## Exact next owner actions

1. Resolve or provide a supported read-only path around the `cli_login_postgres` incident.
2. Run hosted migration-ledger/schema/RLS/grant/Storage/RPC inspection against the verified project.
3. Provide redacted credential-consumer and rotation evidence.
4. Provide backup/PITR/recovery and disposable restore evidence.
5. Verify OAuth/payment/notification/integration providers.
6. Provide Cloud Run origin and Android/iOS signing access for release verification.
7. Review the dirty worktree before any release integration.

Production readiness cannot be marked PASS until these current evidence and owner-controlled gates are closed. **Final verdict: BLOCKED.**
