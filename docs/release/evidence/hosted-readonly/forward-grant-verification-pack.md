# Forward grant migration — owner-runnable hosted verification pack

Date: 2026-12-05
Target: `obkfgxjzlscungkhbyvq` (shared production+development, per owner decision 2026-12-05)
Subject (two independently applicable forward migrations):
- `supabase/migrations/20261205123000_stay_confirmation_grants_forward.sql` — grant, SHA-256 `1af57701a50145ac11293253eed470da8e5cc02e8b2fca7365cfe84748cc931d`
- `supabase/migrations/20261205124500_stay_confirm_booking_revoke_authenticated.sql` — revoke, SHA-256 `acd576d852d0e8cb564656139573c6236a11db8ae61e6ab876b4785a4a9e51d1`

Local manifest check: `shasum -c supabase/migrations.sha256` → 93/93 OK (verified 2026-12-05)

## Rules of this pack

- **Read-only.** Every block below is `SELECT`. Nothing is created, altered, granted, or revoked by this pack. Applying the forward migration itself is a separate, explicitly approved step.
- **No secrets.** Run the blocks in Supabase Dashboard → SQL Editor while logged in as the project owner. There is nothing to paste: no password, no service key, no connection string.
- **No session mutation.** Unlike ad-hoc probing with `SET ROLE` (which can fail on role membership and leaves session state behind), every check here uses `has_function_privilege(...)` — pure reads that work regardless of role membership.

## Block A — current grant state (run any time: before or after apply)

```sql
select p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       p.proacl as acl,
       pg_get_userbyid(p.proowner) as owner
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('stay_confirm_booking', 'stay_confirm_booking_for_actor')
 order by p.proname;
```

## Block B — has the forward migration been applied here?

```sql
select * from supabase_migrations.schema_migrations
 where version in ('20261101000002', '20261103201000', '20261205123000', '20261205124500')
 order by version;
```

(`select *` is deliberate: it makes no assumptions about the ledger's column names. A present `20261205123000` row means the grant file has been applied on this project; a present `20261205124500` row means the revoke file has been. Either may be absent independently, since the two files are applied separately.)

## Block C — privilege answers, no session changes

```sql
select has_function_privilege('authenticated', 'public.stay_confirm_booking(uuid, text)', 'EXECUTE')
  as authenticated_can_call_2arg;            -- must be f
select has_function_privilege('authenticated', 'public.stay_confirm_booking_for_actor(uuid, text, uuid)', 'EXECUTE')
  as authenticated_can_call_for_actor;      -- must be t (after apply)
select has_function_privilege('service_role', 'public.stay_confirm_booking(uuid, text)', 'EXECUTE')
  as service_role_keeps_2arg;               -- must be t
```

## Expected results

### After the forward migration is applied (target state)

| function_name | acl |
|---|---|
| `stay_confirm_booking` | `{postgres=X/postgres,service_role=X/postgres}` — `authenticated` **absent** |
| `stay_confirm_booking_for_actor` | `{postgres=X/postgres,service_role=X/postgres,authenticated=X/postgres}` — `authenticated` **present** |

Block C: `f`, `t`, `t` (in order).

This exact state was proven on a fresh disposable PostgreSQL 17.11 cluster with all 93 migrations applied in version order (2026-12-05): the 2-arg call as `authenticated` raises `permission denied`, while `_for_actor` executes (returning business-logic errors, never a permission error).

### Before the forward migration is applied

Both functions show `{postgres=X/postgres,service_role=X/postgres}` and Block C reads `f`, `f`, `t`. That is the correct pre-apply state — proceed with the approved apply, then re-run this pack.

### If Block A shows `authenticated` on the 2-arg `stay_confirm_booking`

That means the brief erroneous edited-history version reached this project. Do **not** hand-edit history. Apply `20261205124500_stay_confirm_booking_revoke_authenticated.sql` — its explicit `REVOKE … FROM authenticated` converges that state back to service_role-only, and it needs no other file applied — then re-run Blocks A and C.

## Interpreting deviations

- Extra entries in `proacl` (different owner or additional grantees): judge by membership, not string equality — `authenticated` must be absent from the 2-arg ACL and present on `_for_actor`; `service_role` must be present on both.
- `owner` other than `postgres`: note it in the run record; grants remain valid regardless of owner.
- Any `ERROR` from Blocks A–C: stop, record the exact message — the pack itself never writes, so an error is a read-path problem (e.g. ledger schema drift), not damage.

## Run record (owner fills in)

- Run timestamp (UTC):
- Ran by:
- Migration `20261205123000` (grant) present in ledger before this run (y/n):
- Migration `20261205124500` (revoke) present in ledger before this run (y/n):
- Block A output (paste):
- Block C output (f/t triple):
- Verdict (matches target state / deviation + detail):
