# BookOurSpace — Supabase Access and Edge Function Closure

Date: 2026-12-03 (Asia/Kolkata)
Repository: `/Users/aa/Downloads/bookourspace-react`
Production project: `obkfgxjzlscungkhbyvq`

## Final verdict

**BLOCKED**. The verified zero Edge Functions state is not an application defect by itself: this repository contains no local Supabase Edge Function source and no production client invocation of `supabase.functions.invoke`, `/functions/v1`, or an Edge Function URL. The application’s current backend boundary is the Node/Express server plus PostgreSQL RPCs. However, the production database ledger, RLS/grants, and RPC deployment remain unverified because the supported CLI path is blocked by the `cli_login_postgres` `NOLOGIN` incident.

## Live evidence

Collected 2026-12-03 via authenticated Supabase CLI 2.117.0:

- Project `obkfgxjzlscungkhbyvq`: `ACTIVE_HEALTHY`
- Region: `ap-south-1`
- PostgreSQL: `17.11.0.011`
- `supabase functions list --project-ref obkfgxjzlscungkhbyvq --output json`: `[]`
- `supabase migration list --linked`: failed before ledger read because `cli_login_postgres` is not permitted to log in
- No role, migration, policy, data, function, credential, or provider mutation was performed

The empty Edge Function result is current API evidence, not proof that all expected backend behavior is absent. It does prove there are no visible deployed Edge Functions for this authenticated project session.

## Local Edge Function inventory

`supabase/functions` is absent/empty; no local Edge Function entrypoints were found.

Repository-wide searches found no production calls to:

- `supabase.functions.invoke`
- `/functions/v1/...`
- Supabase Edge Function URLs

The generic `invoke()` matches in tests are local harness helpers, not Supabase Edge Function calls.

## Backend dependency classification

| Capability | Current local boundary | Edge Function dependency | Status |
|---|---|---:|---|
| Browser/native auth session | Supabase Auth client plus Node server verification | None found | BLOCKED hosted verification |
| Listings/catalog | Node server + PostgreSQL repositories/RPCs | None found | BLOCKED hosted schema verification |
| Booking/inventory | Node server routes + PostgreSQL transactional RPCs | None found | BLOCKED hosted RPC/RLS verification |
| Razorpay/payment verification | Node server payment APIs + PostgreSQL settlement functions | None found | BLOCKED provider/hosted verification |
| Refunds/disputes | Node server APIs + PostgreSQL privileged functions | None found | BLOCKED hosted authorization verification |
| Notifications/email/SMS | Node server provider adapters | None found | BLOCKED provider configuration |
| Media validation/storage | Node server validation + Supabase Storage references | None found | BLOCKED hosted Storage policy verification |
| Session revocation | Node server repository + PostgreSQL migration/RPC | None found | BLOCKED migration ledger verification |
| Delivery/tracking | Node server APIs + PostgreSQL functions/realtime | None found | BLOCKED hosted schema/RLS verification |

The database migrations contain many PostgreSQL functions, including booking, payment, refund, authorization, and session-revocation functions. These are database RPCs, not Edge Functions. Their production existence, privileges, `SECURITY DEFINER` safety, and `search_path` require a live database inspection.

## Access gap and exact owner action

`supabase migration list --linked` attempted the supported database path and returned:

```text
FATAL: role "cli_login_postgres" is not permitted to log in (SQLSTATE 28000)
```

Do not recreate, enable, or bypass this role. The owner must obtain one of the following supported paths:

1. Supabase Support’s documented cleanup/inspection procedure for the `cli_login_postgres` incident; or
2. A Supabase-supported authenticated read-only database connection/inspection method that does not use that role, with credentials supplied through the approved secret channel; or
3. Owner-provided redacted SQL/API evidence covering the ledger, schema, RLS policies, grants, functions, Storage policies, and Auth configuration.

After access is available, run only read-only checks first:

- Compare all 87 local migration versions/names to `supabase_migrations.schema_migrations`.
- Inventory deployed tables, constraints, indexes, triggers, RPC signatures, function owners, `prosecdef`, `proconfig/search_path`, and grants.
- Verify anon/authenticated/service-role access boundaries and Storage policies.
- Execute approved synthetic negative authorization checks without production writes or fake bookings.

## Deployment plan if Edge Functions are later confirmed necessary

No deployment is authorized or required by current repository evidence. If product/owner requirements identify a missing Edge Function, create it as a separate approved change with:

1. A named function and explicit caller contract.
2. Server-side Auth JWT verification and role/account-status checks.
3. Strict input validation, idempotency, amount/inventory binding, and fail-closed provider behavior.
4. Secret inventory limited to the function’s needs; no client exposure or logs containing values.
5. Disposable/local tests plus negative authorization tests.
6. Reviewable migration/RLS/grant changes if the function uses new tables or RPCs.
7. Owner-approved deployment, smoke test, rollback plan, and post-deploy evidence.

Do not deploy placeholder functions merely to make the API list non-empty.

## Remaining owner-action checklist

- [ ] Resolve `cli_login_postgres` through Supabase Support or provide supported read-only DB access.
- [ ] Reconcile the live migration ledger and schema against 87 local migrations.
- [ ] Verify hosted RLS, grants, Storage policies, RPC authorization, function search paths, and session revocation.
- [ ] Confirm whether zero Edge Functions is intentional for the Node/PostgreSQL architecture.
- [ ] Provide credential consumer/rotation evidence without exposing values.
- [ ] Provide backup/PITR and disposable restore-rehearsal evidence.
- [ ] Verify OAuth, payment, email/SMS, Maps, WhatsApp, and push providers.
- [ ] Provide Cloud Run origin and Android/iOS signing access.
- [ ] Review the 413-path dirty worktree before release integration.

## Final status

The zero Edge Functions finding is classified **VERIFIED as current inventory**, **NOT a proven defect** for this repository’s architecture, and **BLOCKED for production readiness** until the owner confirms the architecture and provides hosted database evidence. The database access incident remains open. **Final verdict: BLOCKED.**
