# Draft — Supabase Support Escalation: `cli_login_postgres` Security Incident

**Status:** Draft only — do not submit without owner review  
**Priority requested:** P0 / Security investigation  
**Project:** `obkfgxjzlscungkhbyvq`  
**Region:** `ap-south-1`  
**PostgreSQL:** `17.11`

## Suggested subject

P0 security investigation: confirm lifecycle and safe remediation for `cli_login_postgres`

## Draft support request

Hello Supabase Support,

We are investigating an unresolved security incident involving the PostgreSQL role `cli_login_postgres` in project `obkfgxjzlscungkhbyvq` (`ap-south-1`, PostgreSQL 17.11).

Please treat this as a provider-side audit and lifecycle investigation. We are requesting information and a supported remediation procedure only. We are not asking Support to change the project, modify the role, rotate credentials, apply migrations, or deploy infrastructure at this time.

### Current known role state

Our read-only verification recorded the following non-secret facts:

- `cli_login_postgres` exists.
- `rolcanlogin` / LOGIN is enabled.
- The role is a member of `postgres`.
- Membership has `set_option = true`, so the role is permitted to use `SET ROLE postgres` under PostgreSQL role-membership rules.
- No active session was visible at the verification time.
- No database, schema, table/view, function, or other object ownership was found in the supplied checks.
- No direct table or routine grants were returned.
- The role's password validity had expired, but LOGIN remained enabled.
- No remediation has been performed.

### Probable origin

The probable origin is Supabase CLI v2.117.0's passwordless linked-database flow. Local inspection of the installed CLI shows the sequence:

1. Print `Initialising login role...`.
2. Call the provider operation `v1.createLoginRole` with `read_only:false`.
3. Use a temporary login role for the database connection.

The prior linked migration-list invocation occurred approximately 2026-11-29 15:03 UTC and emitted that message. We understand that Supabase documents this as a temporary CLI login-role mechanism, but we need provider confirmation that this request created the specific role named above.

### Provider log investigation already performed

Using an authenticated read-only provider logs channel, we queried the incident window 2026-11-29 14:30–15:30 UTC and additional windows on 2026-11-29, 2026-11-30, and 2026-12-01.

The exposed logs did not contain matching events for:

- `cli_login_postgres` creation;
- authentication or login by this role;
- membership changes;
- `SET ROLE postgres`;
- `DROP ROLE` or attempted deletion.

The absence of matching entries is not being treated as proof that the events did not occur. We may not have access to the provider audit/request records or the required retention window.

### Local dependency investigation

We searched the canonical React repository, application source, migration scripts, CI/CD workflows, deployment configuration, backup scripts, and tests. No local application or CI/CD dependency on `cli_login_postgres` was found. References are limited to security investigation and remediation documentation.

We cannot independently exclude provider-managed workflows, Supabase Support tooling, external operators, Cloud Run/Secret Manager consumers, or other systems outside the repository.

## Questions for Supabase Support

Please answer using non-secret metadata only. Do not send passwords, tokens, connection strings, or credential material in the response.

1. **Origin:** Was `cli_login_postgres` created by Supabase CLI's `v1.createLoginRole` flow for this project? If yes, please provide the request ID, request status, creation timestamp, role identifier, `read_only` value, TTL/expiry, and cleanup status.
2. **Provider dependency:** Does any Supabase-managed service or provider workflow currently depend on this role? Is the role expected to be recreated automatically by a future CLI operation?
3. **Historical use:** If retained, do provider audit records show authentication, database connections, `SET ROLE postgres`, DDL, DML, GRANT, REVOKE, or other activity by this role? Please provide timestamps, operation categories, status, and request/session identifiers only; redact all secrets and customer data.
4. **Membership/lifecycle:** Do provider audit records show when membership in `postgres` was created or changed, and whether `set_option` was granted by a provider-managed actor?
5. **Deletion attempt:** Is there any record of a prior `DROP ROLE cli_login_postgres` request? If so, did it succeed, fail, roll back, or partially change state? Please provide the request status, timestamp, dependency/error category, and resulting role state.
6. **Safe remediation:** What is Supabase's officially supported, provider-safe procedure to disable or remove this role when it is no longer required? Please clarify whether Support should perform the cleanup, whether a customer-issued `REVOKE`, `ALTER ROLE ... NOLOGIN`, or `DROP ROLE` is supported, and whether the CLI will recreate the role.
7. **Operational impact:** What application, database, pooler, migration, backup, or dashboard functions could be interrupted by disabling or removing the role?
8. **Verification:** What read-only checks and observation window does Supabase recommend after an approved remediation?

## Requested handling

- Please keep this case in investigation/advisory mode.
- Do not change the role, membership, credentials, database settings, migrations, or infrastructure without a separate explicit written approval from the project owner.
- If provider audit data is unavailable due to retention or permissions, please state that limitation explicitly and identify the correct read-only audit channel or Support escalation path.

## Safety constraints

We will not:

- connect using `cli_login_postgres`;
- submit or reuse any suspect password;
- run `DROP ROLE`, `ALTER ROLE`, `REVOKE`, `GRANT`, credential rotation, or migrations;
- change hosted resources or deploy infrastructure as part of this investigation.

Please confirm receipt and provide the non-secret audit/lifecycle findings and supported remediation guidance.

Thank you.

## Owner review checklist before submission

- [ ] Confirm the project ref and region are correct.
- [ ] Confirm no credentials, tokens, passwords, or connection strings are attached.
- [ ] Confirm the approximate incident time is acceptable to disclose.
- [ ] Confirm Support is being asked for investigation only, not remediation.
- [ ] Record the Support case ID and response in a restricted incident record.

**Draft disposition:** Do not submit automatically. Await owner review.
