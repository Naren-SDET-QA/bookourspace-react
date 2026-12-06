# Supabase CLI Login-Role Initialization — Safety Incident Report

Date: 2026-11-29  
Scope: local-only forensic investigation  
Project ref referenced by the prior run: `obkfgxjzlscungkhbyvq`

## 1. Incident summary

**Incident classification: POSSIBLE WRITE — UNRESOLVED.**

The prior linked migration-list run emitted `Initialising login role...` and returned remote migration metadata. Local source/binary inspection now shows that the installed Supabase CLI v2.117.0 prints that message immediately before calling its hosted `v1.createLoginRole` API with `read_only:false` when no database password is supplied. Therefore the prior command was not safely read-only and may have created a provider-managed temporary PostgreSQL login role.

The local evidence proves an attempted hosted login-role API operation by the CLI code path. It does not prove whether the provider accepted, created, modified, or later removed the role. No cleanup, rollback, hosted role inspection, database connection, credential access, or additional hosted command was performed during this investigation.

## 2. Timeline

| Time | Event | Evidence |
|---|---|---|
| 2026-11-29 around 15:03 UTC | Prior verification invoked `supabase migration list --linked --output json` using the PATH-selected CLI | Prior report and captured stderr |
| Same operation | CLI emitted `Initialising login role...`, then `Connecting to remote database...` | Prior command stderr |
| Same operation | CLI returned a local/remote migration comparison through `20261127170000` | Prior report |
| 2026-11-29 after the incident | Further hosted inspection was stopped; no cleanup was attempted | Prior gate-results report |
| 2026-11-29 investigation | Only local binary, package, history metadata, repository, and cached-artifact checks were performed | This report's command scope |

The exact provider response, temporary role name, creation timestamp, expiry, and deletion status are unavailable locally.

## 3. CLI version and executable provenance

### PATH-selected executable

- Command: `/Users/aa/.local/bin/supabase`
- Type: Node launcher script
- Target package: `/Users/aa/.local/lib/node_modules/supabase`
- Package version: `2.117.0`
- Platform package: `@supabase/cli-darwin-arm64`
- Embedded executable: `/Users/aa/.local/lib/node_modules/supabase/node_modules/@supabase/cli-darwin-arm64/bin/supabase`
- Installation timestamp observed from local metadata: 2026-09-11 22:31 (local filesystem metadata)

### Shadowed Homebrew installation

- `/opt/homebrew/bin/supabase` resolves to Homebrew Supabase CLI `3.4.0`.
- PATH order selected the older `/Users/aa/.local/bin/supabase` and therefore v2.117.0 for the prior command.
- This investigation did not execute either CLI against a project.

No credential values, access tokens, passwords, connection strings, or secret payloads were read or printed.

## 4. Exact message origin

The installed v2.117.0 package is a launcher; the relevant implementation is in its embedded native executable. Local `strings` inspection found the following code-equivalent sequence in the binary:

```text
Initialising login role...
...
createLoginRole({ref: projectRef, read_only: false})
```

The same local binary contains these related messages and operation identifiers:

- `v1-create-login-role`
- `failed to create a temporary login role, likely because the project database is missing supabase_privileged_role`
- `no database password supplied ... an empty one still mints a login role`
- `failed to connect as temp role`
- `failed to initialise login role`
- `DbConfig.initLoginRole`

The local binary also contains the connection-resolution flow: for a linked target, it resolves a database password; if none is available, it resolves a pooler connection and invokes the temporary login-role path. The migration-list command therefore can perform hosted role initialization before it reads migration history.

The exact source fragment reconstructed from local binary strings shows the functional order:

1. Emit `Initialising login role...` to stderr.
2. Call the hosted API operation `v1.createLoginRole` with the project ref and `read_only:false`.
3. Use the returned temporary role/password to build a connection.
4. Retry connection attempts as the temporary role if required.
5. Continue the database operation, such as migration listing.

This is sufficient to reject the prior command as read-only. It is not evidence that the API call succeeded.

## 5. Technical explanation

Supabase CLI v2.117.0 avoids requiring the database password for some linked database operations by obtaining a provider-managed temporary login role. The command's lack of an explicit database password is material: the binary contains the documented branch that an empty password “still mints a login role.” The role is distinct from the application replacement role and distinct from the historical `postgres` credential, but it is still a hosted PostgreSQL login-role operation.

The message is therefore not local initialization, local authentication only, or a harmless progress message. It is the CLI's pre-call announcement for a hosted provider API operation. The `read_only:false` argument means the API request is not labeled as a read-only role operation by the client.

## 6. Possible side effects

If the provider accepted the request, possible effects include:

- creation of a temporary LOGIN role;
- assignment of a temporary password and privileges sufficient for the CLI operation;
- a provider-managed expiry/TTL;
- an audit-log event for role creation or database access;
- transient pooler/direct connection activity as that role;
- persistence until automatic expiry or provider cleanup.

The local binary also contains an error path for missing `supabase_privileged_role`, which indicates the provider may reject the operation in some project states. A failure response would not prove that no request was attempted. A successful migration list would suggest that a usable temporary connection was obtained, but without provider audit data it does not prove the exact lifecycle or cleanup state.

No network retry, network-ban removal, cleanup, or role deletion was attempted during this investigation. The binary contains optional network-ban handling after repeated connection failures; that is another reason not to treat the command as inherently read-only.

## 7. Confirmed versus unconfirmed evidence

### Confirmed locally

- PATH-selected Supabase CLI version was 2.117.0.
- The PATH-selected CLI uses an embedded native Supabase executable.
- The embedded executable contains the exact `Initialising login role...` message.
- The same code path calls `v1.createLoginRole` with `read_only:false` when no password is supplied.
- The prior linked migration-list command emitted the message and returned remote migration metadata.
- The prior command was not safe to classify as read-only.

### Not confirmed

- Whether the provider API accepted the create-login-role request.
- Temporary role name, attributes, memberships, grants, or password status.
- Whether a role was created, modified, or automatically removed.
- Whether the returned migration-list connection used the newly created role or a fallback.
- Provider audit-log event, request ID, TTL, expiry, or cleanup record.
- Current hosted role state.

### Not investigated by design

- No hosted API calls or database connections were made during this incident investigation.
- No credentials, tokens, Keychain values, Secret Manager payloads, or connection strings were accessed.
- No cleanup or rollback was attempted.

## 8. Provider-side evidence required

The following must be obtained from Supabase support or an owner-authorized provider audit channel, without exposing credentials:

1. Request/audit records for `v1.createLoginRole` for project `obkfgxjzlscungkhbyvq` around the prior command timestamp.
2. Whether the request succeeded, failed, or was retried; include provider request ID and status only.
3. Temporary role name or non-secret identifier, creation time, TTL/expiry, role attributes, and grant scope.
4. Whether the role still exists and whether automatic cleanup completed.
5. Whether the migration-list operation used that role and whether any other provider operation occurred, including network-ban operations.
6. Confirmation of the exact CLI version and API behavior for v2.117.0, and whether newer CLI versions change this flow.

Do not run a further linked Supabase CLI command to obtain this evidence. The installed source already shows that apparently informational database commands can initialize a role.

## 9. Recommended containment

- Treat the project as having a possible provider-managed temporary login role until provider evidence closes the question.
- Do not run `supabase migration list --linked`, `supabase db`, `supabase db dump`, `supabase db diff`, `supabase db pull`, or similar linked database commands from the affected passwordless CLI context.
- Do not attempt role cleanup or deletion without provider-confirmed identity, scope, and owner approval.
- Preserve the prior command timestamp, CLI path/version, stderr phrase, and migration output as incident evidence.
- Keep overlapping-role creation, grants, migrations, backup/restore, deployment, and credential invalidation on hold.
- If future approved CLI use is necessary, use a provider-confirmed mode that supplies an already authorized database password through an approved secure channel, or obtain explicit confirmation that the command performs no role API call. Never place a password in shell history or reports.

## 10. Recovery and escalation recommendations

This is not a self-remediation event. The owner should open a Supabase support investigation with the project ref, approximate UTC timestamp, CLI version, command name, and the exact non-secret stderr phrase. Request audit confirmation before any cleanup.

If provider evidence confirms a temporary role was created:

1. Obtain the provider's exact role identifier, expiry, grants, and current status.
2. Confirm whether it is provider-managed and whether deletion is automatic or requires support.
3. Obtain owner approval for any cleanup operation.
4. Record cleanup evidence without printing credentials.
5. Reassess whether the historical database credential or any consumer was affected; do not infer this from the temporary role alone.

If provider evidence confirms the request failed before role creation, retain the failed-request evidence and still update the operational rule: passwordless linked database commands are not read-only for this CLI version.

## 11. Final incident status

**POSSIBLE WRITE — UNRESOLVED.**

The local binary proves that the prior message precedes a hosted `createLoginRole` request with `read_only:false`. The available local evidence cannot establish provider acceptance, role persistence, or cleanup. Provider-side audit evidence and owner review are required. No hosted operations occurred during this local-only investigation, and no files other than this report were modified by the task.

