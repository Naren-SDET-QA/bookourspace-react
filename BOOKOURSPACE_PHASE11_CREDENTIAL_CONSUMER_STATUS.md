# BookOurSpace Phase 11 Credential Consumer Status

## Local consumer inventory

| Consumer | Environment | Reference | Active binding |
|---|---|---|---|
| React server account/media operations | server runtime | `SUPABASE_SECRET_KEY` or legacy `SUPABASE_SERVICE_ROLE_KEY` | Local reference verified; hosted binding unknown |
| Cloud Run template | production template | Secret Manager `supabase-secret-key` → `SUPABASE_SECRET_KEY` | Template verified; deployed revision unavailable |
| CI workflow | CI | no secret value consumer observed in workflow; scans use `GITHUB_TOKEN` | Hosted bindings unknown |
| Supabase Edge Functions | hosted project | none returned by current function inventory | No deployed functions observed |
| Native templates | local/native | public Supabase variables only | No service-role reference found locally |
| Flutter/external services | outside canonical React worktree | unknown | BLOCKED |

## Exposure status

No credential value was retrieved or printed. The React source and 220 browser artifacts passed privileged-secret scans. This excludes neither hosted exposure nor unknown external consumers.

## Rotation blockers

Affected credential version, Cloud Run revision, Secret Manager version metadata, CI hosted bindings, external/mobile consumers, historical use, and invalidation status are unavailable. No rotation, revocation, replacement or invalidation was performed.

`cli_login_postgres` remains `NOLOGIN`.
