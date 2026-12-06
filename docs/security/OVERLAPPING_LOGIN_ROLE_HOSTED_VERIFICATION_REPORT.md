# Overlapping Login Role — Hosted Verification Report

Date: 2026-11-29  
Verification start: 2026-11-29T15:03Z (UTC)  
Project: BookOurSpace React  
Target: `obkfgxjzlscungkhbyvq`, `ap-south-1`  
Authorization: owner approved Gates A, B, C, and D for read-only verification

## Executive summary

**Final verdict: NO-GO for PostgreSQL LOGIN-role implementation.**

The hosted project identity and remote migration list were observed through the existing Supabase CLI session. However, the migration-list command emitted `Initialising login role...` before connecting. Because this indicates a provider-managed temporary login-role operation, the command was not unambiguously read-only under the approved restrictions. Further hosted inspection was stopped immediately. No role cleanup was attempted because cleanup would also be a role modification.

The central compatibility gaps remain open: hosted role/grant/RLS metadata, custom-role pooler behavior, Cloud Run deployed state, backup/PITR evidence, CI/CD metadata, current CLI-role state, and complete external-consumer inventory. The evidence is insufficient to approve implementation.

## Approval confirmation

The owner approved all four gates in the task prompt:

- Gate A — hosted read-only inspection: APPROVED
- Gate B — production metadata/configuration inspection: APPROVED
- Gate C — backup/recovery evidence inspection: APPROVED
- Gate D — external-consumer verification: APPROVED

Approval authorized evidence collection only. It did not authorize role creation, migration, deployment, restart, backup, restore, or configuration change.

## Operation log and evidence provenance

| UTC time | Operation | Result | Classification |
|---|---|---|---|
| 2026-11-29T15:03Z | Local CLI/version and repository configuration inspection | Supabase CLI v2.117.0; gcloud installed; target references inspected without secret values | VERIFIED locally |
| 2026-11-29T15:03Z | `supabase projects list --output json` | Returned one project: name `React`, ref `obkfgxjzlscungkhbyvq`, region `ap-south-1`, status `ACTIVE_HEALTHY`, linked `true`; no secret values printed | VERIFIED, hosted API metadata |
| 2026-11-29T15:03Z | `gcloud auth list --format='table(account,status)'` | An active local gcloud session exists; account identity was redacted | PARTIALLY VERIFIED |
| 2026-11-29T15:03Z | `supabase migration list --linked --output json` | Returned remote migration identifiers through `20261127170000`; stderr said `Initialising login role...` and `Connecting to remote database...` | FAILED safety classification; possible provider-side role modification |
| After the migration command | Further hosted commands | Not run | STOPPED |

The migration output is evidence of migration state only; because the CLI's initialization behavior was not safely read-only, it cannot be used as evidence that no hosted role was created or modified.

## Eight-area evidence matrix

| Area | Result | Actual evidence | Remaining blocker |
|---|---|---|---|
| PostgreSQL roles/grants/memberships | BLOCKED | No role catalog query was executed. The CLI reported temporary login-role initialization. | Need owner/provider confirmation of the temporary role operation and a demonstrably read-only metadata path. |
| RLS/JWT execution | BLOCKED | No hosted policy query or data-path test was executed. | Need catalog-only policy inspection and approved synthetic read-only behavior test; no customer data. |
| Connection pooler | BLOCKED | Local configuration documents current project-qualified pooler assumptions; no hosted connection test was run. | Custom-role username, pooling mode, `SET LOCAL ROLE`, prepared statements, and identity behavior remain unverified. |
| Cloud Run | BLOCKED | Repository manifest references Cloud Run and Secret Manager only; no gcloud service/revision command was run. | Need non-secret service/revision metadata and secret-reference inspection under Gate B. |
| Backup/PITR/restore | BLOCKED | Repository scripts require encrypted backups and local restore verification; no hosted backup metadata was inspected. | Need owner-approved metadata-only backup/PITR/retention/restore evidence. |
| CI/CD | PARTIALLY VERIFIED | Local `.github/workflows/ci.yml` was inspected; it runs tests, safety checks, lint, build, and scanning. | Organization/environment secrets, other workflows, deployment history, and migration identities remain unverified. |
| Supabase CLI/migration state | PARTIALLY VERIFIED / SAFETY FAILED | Linked migration list showed matching local/remote identifiers through `20261127170000`; CLI emitted temporary-login-role initialization. | Need reconcile possible role change before any further CLI use. Current CLI role state and full migration provenance remain unverified. |
| External consumers | PARTIALLY VERIFIED | Local React and sibling Capacitor/Flutter candidate paths were previously identified; no external account inspection occurred. | Canonical Flutter source, Edge Functions, schedules, integrations, and database consumers remain unverified. |

## Hosted evidence observed

### Project identity

The authorized Supabase CLI session returned:

- Name: `React`
- Reference: `obkfgxjzlscungkhbyvq`
- Region: `ap-south-1`
- Status: `ACTIVE_HEALTHY`
- Linked: `true`
- Database engine/version metadata: PostgreSQL 17 / 17.11.0.011

No API keys, tokens, passwords, connection strings, or secret payloads were printed.

### Migration state

The remote migration list matched the local migration identifiers shown by the CLI through `20261127170000`, including the latest displayed entries `20261127155114` and `20261127170000`. This is a CLI-reported comparison, not an independent SQL query. The command's `Initialising login role...` message makes the operation unsuitable as proof of read-only behavior.

## Gate results

### Gate A — Hosted read-only inspection: BLOCKED / SAFETY FAILED

Project identity and migration-list metadata were obtained. Role/grant/membership, ownership, RLS, and database privilege evidence was not obtained. The CLI operation may have initialized a temporary login role, so Gate A cannot be considered cleanly read-only. No further Gate A operations were attempted.

### Gate B — Production metadata/configuration: BLOCKED

Local configuration references were inspected. No Cloud Run, Secret Manager, or hosted production configuration command was executed after the safety stop. Secret payloads were never requested.

### Gate C — Backup/recovery: BLOCKED

No backup, restore, PITR, retention, or hosted recovery inspection was executed. No backup or restore was initiated.

### Gate D — External consumers: PARTIALLY VERIFIED

Local repository and sibling-repository evidence was available from the earlier audit. No external cloud account, Flutter canonical source confirmation, Edge Function deployment, scheduled job, or third-party integration was accessed.

## Security and compatibility findings

1. Supabase CLI commands that appear informational may initialize a temporary login role. They must not be treated as read-only without provider-specific confirmation.
2. The temporary role's name, privileges, TTL, and cleanup state are unknown. Owner/provider review is required before any cleanup or further CLI access.
3. The observed project identity matches the owner-confirmed shared Development/Production project; this increases the severity of any untracked provider-side role operation.
4. No evidence supports creating an overlapping application LOGIN role yet.
5. No evidence supports invalidating the historical credential yet.

## Required owner/provider follow-up

- Confirm whether the CLI's `Initialising login role...` operation created or altered a hosted role, its exact name, purpose, privileges, TTL, and current state.
- Confirm whether the operation is considered authorized under the owner's read-only approval and whether provider-side audit logs are available.
- Approve a provider-supported catalog-only inspection method that cannot initialize a login role or request a password.
- Keep role creation, grant changes, migrations, backup/restore, deployment, and credential invalidation prohibited until the incident is reconciled.

## Implementation prerequisites

Implementation remains blocked until a clean evidence process establishes:

- current role attributes, memberships, ownership, grants, default privileges, and RLS behavior;
- custom-role pooler compatibility;
- Cloud Run revision and non-secret secret-reference mapping;
- backup/PITR/restore evidence with separate administrative identity;
- CI/CD and CLI identity separation;
- complete React, Flutter, Edge Function, scheduled, and external consumer inventory;
- objective evidence that no required consumer depends on the old role before any invalidation.

## Final safety statement

No SQL query, migration, deployment, restart, backup, restore, grant, RLS change, or application configuration change was performed. The only hosted API/database-related operations executed were project metadata listing and the linked migration-list command described above. Because the CLI reported temporary login-role initialization, **zero hosted modifications cannot be confirmed**. No cleanup was attempted. The safest current decision is **NO-GO**.

