# BookOurSpace Phase 6 — Service-Role Security GO / NO-GO

| Area | Status |
|---|---|
| Source-side server-only boundary | VERIFIED locally |
| Browser bundle/service-role exclusion | VERIFIED locally / deployed state unknown |
| Original JWT exposure event | BLOCKED — not established by available evidence |
| Complete consumer inventory | BLOCKED — hosted/external consumers unavailable |
| Replacement credential readiness | OWNER APPROVAL REQUIRED |
| Coordinated rotation | NOT AUTHORIZED |
| Old credential invalidation | NOT AUTHORIZED |
| Hosted closure | BLOCKED |

## Safe immediately

- Preserve evidence and keep all secret values out of reports/logs/build inputs.
- Maintain server-only variable boundaries and local negative tests.
- Request owner-authorized read-only inspection of deployed secret names/versions, IAM and active revisions.

## Requires approval

Creating a replacement, updating secret stores/consumers, deploying configuration, rotating CI/CD/native/Edge Function consumers and invalidating the old credential each require separate named approval.

## Must remain prohibited

Credential retrieval/display, hosted secret changes, rotation, deployment, database writes/migrations, role operations, passwordless CLI database commands and any weakening of RLS/authorization. Keep `cli_login_postgres` NOLOGIN.

**Final verdict: BLOCKED.** The repository is conditionally ready for a future owner-approved rotation, but exposure provenance, hosted consumers, replacement readiness and invalidation evidence are incomplete.

