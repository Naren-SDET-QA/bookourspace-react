# Overlapping Login Role — Approval Gate Results

Date: 2026-11-29  
Project: `obkfgxjzlscungkhbyvq` / `ap-south-1`  
Owner authorization: Gates A, B, C, and D approved for read-only evidence collection

## Summary

| Gate | Result | Reason |
|---|---|---|
| A — Hosted read-only inspection | **BLOCKED / SAFETY FAILED** | Project metadata and migration list were obtained, but the CLI emitted `Initialising login role...`; role/grant/RLS inspection was stopped. |
| B — Production metadata/configuration | **BLOCKED** | No Cloud Run, Secret Manager, or hosted configuration inspection was performed after the safety stop. |
| C — Backup/recovery | **BLOCKED** | No hosted backup/PITR/restore inspection was performed; no backup or restore was initiated. |
| D — External consumers | **PARTIALLY VERIFIED** | Local React/sibling-repository evidence exists; external accounts, canonical Flutter source, Edge Functions, schedules, and integrations were not inspected. |

## Gate A details

### Performed

- `supabase projects list --output json` at approximately 2026-11-29T15:03Z: returned the owner-confirmed project, region, healthy status, and linked state.
- `supabase migration list --linked --output json` at approximately 2026-11-29T15:03Z: returned a local/remote migration comparison through `20261127170000`.

### Safety issue

The CLI stderr reported:

`Initialising login role...`

This was not treated as read-only. No role catalog query, grant query, membership query, ownership query, or RLS query followed. No role cleanup was attempted because cleanup would modify hosted state.

### Required resolution

Owner/provider confirmation of the temporary role operation, followed by a provider-supported metadata path that is demonstrably read-only and does not initialize credentials or roles.

## Gate B details

Local deployment manifests and CI workflow were inspected before hosted operations. No Cloud Run service/revision describe, Secret Manager payload access, deployment, restart, or configuration change occurred. Result: **BLOCKED**.

## Gate C details

Repository backup/restore procedures were reviewed. No hosted backup metadata, PITR status, retention setting, restore point, backup archive, or restore operation was accessed or initiated. Result: **BLOCKED**.

## Gate D details

Local source evidence was reviewed for React and previously identified sibling Capacitor/Flutter candidate repositories. No external cloud account, third-party integration, Edge Function deployment, scheduled job, or canonical Flutter repository confirmation was accessed. Result: **PARTIALLY VERIFIED**.

## Decision

Separate PostgreSQL LOGIN roles are **NOT APPROVED FOR IMPLEMENTATION**. The temporary-login-role signal is a critical safety finding, and all production dependencies remain unverified. Preserve the old credential and current configuration while the owner/provider reconciles the CLI operation. No further hosted inspection should occur through this CLI session until a safe, truly read-only method is confirmed.

## Change statement

No intentional production SQL writes, migrations, deployments, restarts, backups, restores, grant changes, RLS changes, or application changes were performed. However, because the CLI reported login-role initialization, zero hosted modifications cannot be certified from this run.

