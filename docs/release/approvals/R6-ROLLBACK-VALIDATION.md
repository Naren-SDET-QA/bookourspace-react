# R-6 Rollback Procedure Validation (2026-12-14)

**Status:** procedure validated locally against the six-file package; **no hosted rollback executed**. Evidence: `docs/release/evidence/r6/R6-DISPOSABLE-REHEARSAL.json` (apply → reverse rollback) and `docs/release/evidence/r6/R6-PUSH-WRAPPER-VALIDATION.json` (push atomicity).

## Object → rollback coverage

| Applied file | Objects created | Rollback action |
|---|---|---|
| `20261216000000_ai_listing_embeddings` | table `ai_listing_embeddings`; function `search_ai_listing_embeddings`; extension `vector` | drop function; drop table; leave extension installed (new on hosted; optional owner-approved drop only if no dependents) |
| `20261216000100_ai_memory_escalation_ingestion` | tables `ai_conversations`, `ai_conversation_messages`, `ai_support_escalations`, `ai_knowledge_ingestion_jobs` | drop in reverse/FK-safe order: ingestion jobs, escalations, conversation messages, conversations |
| `20261216000200_ai_knowledge_documents` | tables `ai_knowledge_documents`, `ai_knowledge_document_chunks`; function `search_ai_knowledge_chunks` | drop function; drop chunks; drop documents |
| `20261216000300_login_branding_config` | table `login_branding_config`; Storage policy `Public reads login branding artwork`; bucket `bos-login-branding` | drop storage policy; drop table; delete bucket **only if empty/owner approves** (uploaded artwork otherwise retained/orphaned) |
| `20261216000400_push_device_tokens` | table `push_device_tokens`; function `touch_push_device_token`; policy `push_device_tokens_select_own` | drop function; drop table (policy/index cascade with table) |
| `20261216000600_scalability_indexes` | 5 listing indexes; `pg_trgm` (already installed hosted in `public`) | drop 5 indexes; keep `pg_trgm` (pre-existing) |

**New validation finding — migration ledger cleanup:** once the approved execution records any of the six versions in `supabase_migrations.schema_migrations`, a rollback must also remove only those versions (owner-approved SQL, after confirming they were inserted for this window):

```sql
delete from supabase_migrations.schema_migrations
 where version in ('20261216000000','20261216000100','20261216000200','20261216000300','20261216000400','20261216000600');
```

If rollback is via provider restore, the restored ledger already reflects the recovery point; do not mix restore and manual ledger deletion. The disposable rehearsal did not exercise ledger deletion (harness has no migration ledger rows); this SQL is prepared for owner/DBA execution and must be checked against the actual ledger after rollback.

## Validation evidence

- **Disposable PG 17.11 rehearsal (31/31 PASS):** six files applied in order; reverse-order rollback executed; all 9 tables, 3 functions, 5 indexes, login Storage policy and bucket removed; baseline `listings`/`profiles` preserved; `vector`/`pg_trgm` remain installed. No hosted state touched.
- **Push wrapper validation (7/7 PASS):** wrapped failure rolls back all objects; explicit transaction and `psql --single-transaction` succeed; unwrapped `psql -f` failure leaves partially applied objects — confirms wrapper is mandatory.
- **Static coverage:** rollback SQL names every created object; no destructive DDL on existing tables; no LOGIN role. Package §7 carries the exact reverse-order SQL.

## Hosted caveats and order

1. Take/confirm a fresh backup or recovery point before any rollback; rollback causes data loss for AI memory/docs/jobs/escalations, push tokens, login branding config, and uploaded branding objects if the bucket is removed. No bookings/payments/listings rows are altered (indexes only on listings).
2. Roll back only files actually applied, in reverse order (6 → 1), within one transaction where supported. If only file 5 was applied, its rollback is function + table; do not drop unrelated objects.
3. Bucket deletion is conditional (empty/owner approval). Leaving the bucket/policy in place is acceptable if artwork retention is preferred; table drop still removes config.
4. Leave `vector` installed by default; dropping it is optional only after confirming no other dependents. Do not drop `pg_trgm` (pre-existing hosted).
5. If reverse SQL fails or is incomplete, stop and use the R-2/R-5 provider physical restore into a disposable target; PITR is disabled (RPO 24h) and physical restore duration is unproven.
6. Record rollback execution, ledger cleanup and post-rollback checks; notify users if AI memory/push/branding data was lost.
