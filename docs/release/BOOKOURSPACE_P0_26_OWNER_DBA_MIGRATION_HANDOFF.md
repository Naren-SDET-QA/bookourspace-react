# BookOurSpace P0.26 — Owner / DBA migration handoff

Status: **PREPARED — NOT APPROVED**  
Target: `obkfgxjzlscungkhbyvq` (`React`, `ap-south-1`, PostgreSQL 17.11)  
Recovery point nominated for R-3: `2026-12-17T02:38:54.683Z`, `COMPLETED`, physical backup

## Blank approval fields

| Field | Owner / DBA entry |
|---|---|
| Owner decision | ______________________________ |
| Approval reference / change ticket | ______________________________ |
| DBA name and role | ______________________________ |
| Independent verifier | ______________________________ |
| Cleanup owner | ______________________________ |
| Execution window with timezone | ______________________________ |
| Disposable PostgreSQL 17 target | ______________________________ |
| R-3 approval reference | ______________________________ |
| Rollback decision owner | ______________________________ |
| Approval timestamp | ______________________________ |

Approval must explicitly name the target, package scope, every SHA-256, recovery point, window and abort criteria. Blank fields are not approval.

## R-3 restore handoff

The restore must run only against the approved disposable target, never the hosted project or a shared development database. The selected physical backup is nominated but not restore-verified. The owner must approve R-3 fields 1–9 and confirmations 10–14 in `docs/release/approvals/R-3-RESTORE-REHEARSAL-APPROVAL-RECORD.md` before execution.

Sequence:

1. Confirm project ref, recovery-point metadata and target isolation.
2. Record backup inventory output and execution-window start.
3. Restore into the disposable PostgreSQL 17 target.
4. Verify PostgreSQL version, schemas, tables, sequences, constraints, indexes, extensions, migration ledger, RPC definitions, function owners/search paths, RLS policies, grants and representative booking/service/payment integrity queries.
5. Have the independent verifier review outputs.
6. Remove the disposable target and temporary artifacts; record cleanup proof.

## Exact hosted execution sequence

Apply one file at a time in this order. Stop immediately on any failure; do not continue or repair an applied migration by editing its bytes.

1. `20261129100000_application_session_revocations.sql` — `67ca8fd20495ed37a7fa6c5b2014676320de8e1d362dee70256eb7ed611ab6dd`
2. `20261130120000_advertisement_campaigns.sql` — `7107ba715453fa16c525ef95596a1fa925adb9d74eca91453066310e8d16c42f`
3. `20261201000000_pin_catalog_function_search_paths.sql` — `3f5aabd51431248c4011f19b707002bd4405b5c91df7f7b270e61f424158dcf4`
4. `20261203050000_gate_public_stay_quote_and_calendar.sql` — `38d6f80bce84ddbc9097249bbf551491e3f17c778d640032f2953da0580e7d02`
5. `20261203120000_pin_business_helper_search_paths.sql` — `f51187c3c98f5f6d2e5053fca01dddb24ebc33bb50a0032138c92d348c4732c1`
6. `20261204120000_ad_public_projection_security_invoker.sql` — `f02ff84024e07e074ff54761a7f05fa69d360433937e113e8414a16a551b9e19`
7. `20261205123000_stay_confirmation_grants_forward.sql` — `1af57701a50145ac11293253eed470da8e5cc02e8b2fca7365cfe84748cc931d`
8. `20261205124500_stay_confirm_booking_revoke_authenticated.sql` — `acd576d852d0e8cb564656139573c6236a11db8ae61e6ab876b4785a4a9e51d1`
9. `20261205140000_authenticated_rpc_search_path_conformance.sql` — `21b57f6f0960d624908438514ca87e41799195d6ccf7f455d0dff7cb8337563a`
10. `20261206120000_guard_booking_money_columns.sql` — `1ff90edf3d372a97b9fd6d08bdd719a375aab375bb0b51cd66367240858c5994`
11. `20261206130000_pg_partial_refund_settlement.sql` — `0346b860c9b6f72729dc6a11dc6442875a58ce407ae507a22af77d064f1476a7`
12. `20261206140000_bound_refund_and_claim_amounts.sql` — `79b6355e32187a6b69def84dbdf4778a7b7e5688e7459d2f5cf5eb850803c3db`
13. `20261213090000_bind_stay_property_listing_ownership.sql` — `cd9654abc4216a9040c9b423dc19f584c14510f3c16bc2468f6507cff77a72f0`
14. `20261214120000_service_booking_transition_rpc.sql` — `be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1`
15. `20261214130000_legacy_payment_ledger_rpc.sql` — `029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb`

The Services creation migration is excluded: `20261216100000_service_booking_creation_rpc.sql`, SHA-256 `056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4`. It requires a separate approval.

## Preflight SQL

Run read-only checks against the positively identified target immediately before the window:

```sql
select current_database(), current_user, version();
select version, name from supabase_migrations.schema_migrations order by version desc limit 20;
select count(*) as public_tables from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p');
select count(*) as rls_tables from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and c.relrowsecurity;
select count(*) as policies from pg_policies where schemaname in ('public','private','storage');
select count(*) as public_indexes from pg_indexes where schemaname='public';
select count(*) as service_bookings from public.service_bookings;
```

Confirm the ledger is the recorded 98-row baseline and none of the 15 versions is already applied before opening the window.

## Post-migration SQL

```sql
select version, name from supabase_migrations.schema_migrations order by version;
select has_function_privilege('anon','public.service_booking_transition_for_actor(uuid,text,text,date,text)','EXECUTE') as anon_transition_exec;
select has_function_privilege('authenticated','public.service_booking_transition_for_actor(uuid,text,text,date,text)','EXECUTE') as authenticated_transition_exec;
select count(*) from pg_policies where schemaname in ('public','private','storage');
select count(*) from pg_indexes where schemaname='public';
select proname, proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and prosecdef order by proname;
select count(*) from public.service_bookings;
```

Record results, verifier signature and the exact migration ledger after each committed file.

## Rollback and recovery assessment

- Files 1–6, 13 and 15 contain explicit transaction wrappers and are intended to fail atomically; a failed transaction leaves that file unapplied. No automatic down migration is authorized.
- Files 7–12 and 14 are forward, single-statement or function-definition changes without a complete reversible down migration. Treat them as recovery-required: stop, preserve logs, do not manually reverse grants/functions, and use the approved restore/recovery plan or a separately reviewed forward fix.
- The package contains no detected `DROP TABLE`, `TRUNCATE`, or destructive data deletion statement. This does not make a rollback safe; ACL/function/policy changes require post-apply verification and recovery criteria.
- If any post-apply invariant fails, stop the window and invoke the named rollback decision owner. Do not combine ad-hoc reverse SQL with a physical restore.

Status: **PREPARED — hosted execution remains blocked until R-3 and per-file approvals are complete.**
