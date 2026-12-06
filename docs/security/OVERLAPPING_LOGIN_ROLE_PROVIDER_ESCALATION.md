# Supabase Provider-Side Login-Role Incident Escalation

Prepared: 2026-11-29  
Prepared for: BookOurSpace React owner  
Project ref: `obkfgxjzlscungkhbyvq`  
CLI version: Supabase v2.117.0  
Incident status: **POSSIBLE WRITE — UNRESOLVED**

## 1. Purpose and handling instructions

This is an owner-submittable support escalation package. It asks Supabase to establish whether a provider-managed temporary PostgreSQL login role was created or modified by a CLI operation. It does not request passwords, tokens, connection strings, API keys, customer data, or secret payloads.

Submit through an owner-approved Supabase support channel. Do not run another linked CLI command, database query, cleanup, rollback, role operation, migration, deployment, backup, or restore to obtain the requested evidence.

## 2. Incident summary

During an owner-approved hosted verification attempt, the PATH-selected Supabase CLI v2.117.0 ran:

```text
supabase migration list --linked --output json
```

The command emitted:

```text
Initialising login role...
Connecting to remote database...
```

It then returned a local/remote migration comparison through migration `20261127170000`. Local inspection of the installed CLI binary shows that this message is emitted immediately before a hosted `v1.createLoginRole` API call with `read_only:false` when no database password is supplied. The local evidence therefore establishes a possible hosted role-creation request, but not whether Supabase accepted it, created a role, or cleaned it up.

The prior verification was stopped immediately after this safety issue was recognized. No cleanup or rollback was attempted.

## 3. Exact local evidence

### CLI and executable

- PATH-selected launcher: `/Users/aa/.local/bin/supabase`
- Launcher target: `/Users/aa/.local/lib/node_modules/supabase/dist/supabase.js`
- Embedded native package: `@supabase/cli-darwin-arm64`
- Embedded executable: `/Users/aa/.local/lib/node_modules/supabase/node_modules/@supabase/cli-darwin-arm64/bin/supabase`
- Version: `2.117.0`
- A separate Homebrew CLI `3.4.0` exists at `/opt/homebrew/bin/supabase`, but it was shadowed by the PATH-selected v2.117.0 during the incident.

### API operation evidence

Local strings/source inspection of the v2.117.0 embedded executable shows:

- the exact progress message `Initialising login role...`;
- operation identifier `v1-create-login-role`;
- a `createLoginRole` call with `{ref: projectRef, read_only: false}`;
- error text referring to failure to create a temporary login role;
- error text stating that an empty/no database password still mints a login role;
- connection retry logic as the temporary role.

This proves the CLI code path attempted to use the provider login-role API when no database password was supplied. It does not prove provider-side success.

### Timestamp and timezone

The prior evidence records the incident at approximately **2026-11-29 15:03 UTC**. No exact request timestamp, request ID, or provider response body was captured. The local report records this as an approximate time, not an exact provider event time.

### Response and error evidence available

- Available stderr: `Initialising login role...` followed by `Connecting to remote database...`.
- Available result: migration-list output through remote migration `20261127170000`.
- Available exit evidence: the migration-list command returned output successfully in the prior verification run.
- No captured API response body, HTTP status, request ID, temporary role name, TTL, grant list, or cleanup event.
- No database connection diagnostics were captured beyond the CLI's non-secret progress messages.

## 4. Timeline

| Approximate UTC time | Event |
|---|---|
| 2026-11-29 15:03 | Existing authenticated CLI session invoked `supabase projects list --output json` and confirmed the owner-specified project metadata. |
| 2026-11-29 15:03 | `supabase migration list --linked --output json` was invoked for the linked project. |
| 2026-11-29 15:03 | CLI emitted `Initialising login role...` and `Connecting to remote database...`. |
| 2026-11-29 15:03 | CLI returned migration comparison output through `20261127170000`. |
| Immediately afterward | Further hosted verification stopped. No cleanup, deletion, rollback, migration, or role inspection was attempted. |
| 2026-11-29 later | Local-only binary forensics confirmed the `v1.createLoginRole` / `read_only:false` path. |

## 5. Questions for Supabase support

Please answer each question for project ref `obkfgxjzlscungkhbyvq`, using the approximate UTC window above and the CLI version/command supplied below. Please return identifiers and metadata only; do not return passwords, tokens, connection strings, or secret values.

1. Was a `v1.createLoginRole` request received for this project during the incident window?
2. Was the request accepted, rejected, timed out, or retried?
3. Was a PostgreSQL `LOGIN` role created or altered as a result?
4. If so, what is the role's non-secret identity/name?
5. What privileges, memberships, and role attributes were assigned?
6. Was the role temporary and provider-managed?
7. What creation time, TTL, and expiration time were recorded?
8. Was automatic cleanup triggered or completed?
9. Does the role still exist at the time of review?
10. Were any grants, memberships, ownerships, default privileges, network bans, or other database objects changed?
11. Can Supabase provide authoritative audit evidence, request IDs, status codes, and cleanup records for this operation?
12. What provider-approved, non-destructive procedure should the owner use to resolve or close the incident?

Please also confirm whether the migration-list operation used the temporary role, whether it performed any other provider-managed operation, and whether the CLI behavior differs in later versions.

## 6. Technical context for support

The CLI path had no supplied database password. The local v2.117.0 binary contains a linked-database fallback that obtains a pooler configuration, prints the initialization message, calls `v1.createLoginRole` with `read_only:false`, and then attempts connection as the returned temporary role. The operation was initiated by the informational-looking migration-list command, before migration history was read.

The project is an owner-confirmed single hosted Supabase project shared by Development and Production. This makes confirmation of any provider-side role operation important even if the role was temporary and automatically expired.

## 7. Requested provider evidence package

Please provide, without secret values:

- API request receipt and request ID;
- operation status and error/result code;
- temporary role identifier, if any;
- role creation/alteration timestamp and expiry/TTL;
- non-secret role attributes and privilege/membership summary;
- whether any object ownership, grants, default privileges, network restrictions, or other objects changed;
- cleanup/deletion timestamp and status;
- authoritative audit-log reference or support case evidence;
- provider-approved next steps and confirmation of whether owner action is required.

If no request was received, please state that explicitly. If a request was received but rejected before database mutation, please identify the rejection stage. If the provider cannot distinguish these states, please state the limitation.

## 8. Recommended containment pending response

- Maintain the incident status **POSSIBLE WRITE — UNRESOLVED**.
- Do not run passwordless linked Supabase database commands with CLI v2.117.0.
- Do not run another CLI version against the project to “check” the result; that could create another provider-managed role.
- Do not inspect, delete, alter, or revoke any suspected role without provider-confirmed identity and owner approval.
- Keep overlapping application-role creation, grants, migrations, backup/restore, deployment, and credential invalidation on hold.
- Preserve the CLI path, version, command, approximate UTC time, stderr messages, migration output, and local binary-forensics report.

## 9. Conditions for closure

The incident may be closed only when Supabase or an authoritative provider audit source confirms:

1. whether the `v1.createLoginRole` request was received;
2. whether it succeeded, failed, or was rejected;
3. whether a role was created or modified;
4. the role identity and non-secret privilege/membership scope, if applicable;
5. expiration and cleanup status, if temporary;
6. whether any grants, ownerships, network bans, or other objects changed;
7. that no unresolved provider-managed role remains, or that an owner-approved disposition exists;
8. the provider-approved evidence reference is retained with this incident record.

Until all eight conditions are satisfied, retain **POSSIBLE WRITE — UNRESOLVED** and maintain NO-GO for overlapping LOGIN-role implementation and credential invalidation.

## 10. Safety statement

This escalation was prepared locally. No Supabase CLI command, hosted API call, database connection, credential retrieval, role operation, cleanup, rollback, migration, deployment, backup, restore, or configuration change was performed while preparing this document. No secret values are included.

