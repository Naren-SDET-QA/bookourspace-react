# Phase 3 — AI Migration Approval Package (PREPARED, NOT AUTHORIZED)

**Status:** PREPARED — **NOT approved, NOT executed.**
**Target:** `obkfgxjzlscungkhbyvq` (the project ref hard-coded in the R-6 approval gate). The owner must explicitly confirm that this is the intended production target before any step below is executed.
**Generated:** 2026-12-14 (Asia/Kolkata)

> This package prepares the evidence for an approval decision. It does not apply anything to Supabase and does not create an approval record. Hosted state is unchanged.

## 1. Files in scope

| File | SHA-256 |
|---|---|
| `docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql` | `0133c8efe9556fb8aaaee797425e1bb88ebad605203d93e8d65881385c9f9d3d` |
| `docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql` | `179e1cfae161f4a63491aa9bd0b93db0dadaaf91714be01a4c9fa863f209b40e` |
| `docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql` | `2575c89f06e650d6b47785db94d9c357d6a97e5360385933c3ef055a9844ab69` |

The migration order is embeddings → memory/escalation/ingestion → knowledge documents. All are additive; none alters an existing table.

## 2. Why the approval gate currently refuses (verified)

```bash
node scripts/validate-migration-approval.mjs --migration docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql
```

Output:

```text
FAIL  Requested migration is pending
      docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql
      is not in the current pending set (13 files); it may be applied already or not reviewed
RESULT: REFUSED — 1 blocker(s). No migration is authorized.
```

The AI migrations live under `docs/ai/pending-migrations/` and are outside the deployed package and the gate's 13-file pending set. That is intentional for review, but it means promotion requires the owner-controlled steps in §3. There is also no `docs/release/approvals/R-6-migration-approvals.json`, so no per-file authorization exists.

## 3. Promotion mechanics (owner-controlled, in this order)

1. **Confirm target.** Explicitly confirm `obkfgxjzlscungkhbyvq` (and the approved window) as the production target.
2. **Promote files.** Move/copy the three files into `supabase/migrations/` with the same timestamps, then regenerate `supabase/MIGRATION_MANIFEST.json` and `supabase/migrations.sha256` using the repository's existing tooling. This changes the deployed package count and the pending set; treat it as a separate reviewed change.
3. **Preflight with an approved target.** Run `node scripts/migration-apply-preflight.mjs --target <approved loopback/staging URL>` and capture PASS. The script refuses hosted targets by design; production execution must follow the owner's approved database session, not this script.
4. **Recovery verification.** Record `recovery_verification: VERIFIED` per R-6 (current repo evidence: daily-RPO decision R-5, no PITR; migration is additive so the pre-apply backup/restore path remains authoritative).
5. **Create the approval record.** The database owner writes `docs/release/approvals/R-6-migration-approvals.json` with one approval per file: version, file, exact SHA-256, `decision: APPROVED`, non-placeholder change reference, two-part approver identity, ISO timestamps, approved window, single-file scope, certifying preflight `PASS`, and recovery `VERIFIED`. Add the matching `APPROVED … version … change_ref … sha256` entry to the owner approval register.
6. **Run the gate per file immediately before applying.**
   ```bash
   node scripts/validate-migration-approval.mjs --migration supabase/migrations/<file>.sql
   ```
   Any missing/duplicate/tampered/expired approval exits 2 with no authorization.
7. **Apply** in order in the approved session, then run the post-apply checks in §5.

## 4. Rollback plan (verified on disposable PostgreSQL 17.11)

The review harness wraps both enterprise migrations in an outer transaction, rolls them back, and confirms zero tables survive (`docs/ai/PHASE2_MIGRATION_REVIEW_RESULTS.json` → `transactional-rollback`). Down-migration (reverse dependency order):

```sql
drop table if exists public.ai_knowledge_document_chunks;
drop table if exists public.ai_knowledge_documents;
drop table if exists public.ai_knowledge_ingestion_jobs;
drop table if exists public.ai_support_escalations;
drop table if exists public.ai_conversation_messages;
drop table if exists public.ai_conversations;
```

Data loss on rollback is limited to AI memory, approvals, job history and extracted knowledge chunks. No booking, inventory, pricing, payment or authentication table is touched.

## 5. Post-apply verification checklist (recommended, before enabling traffic)

1. RLS roles: `authenticated` sees only own memory/escalations/documents; `anon` has no grants; service_role can write.
2. Repositories: memory create/resume/reset/delete, cross-user rejection, escalation pending→approved/expired, ingestion claim/idempotency/retry.
3. Maintenance: run `BOS_AI_MAINTENANCE_CONFIRM=1 npm run ai:maintenance` once against the approved target and inspect the JSON summary.
4. Document path: upload one test document under `knowledge/<user-id>/` in the private bucket, enqueue, run the worker, confirm `ai_knowledge_documents`/chunks and owner-scoped chunk retrieval.
5. Rollback rehearsal: restore the pre-apply backup into a disposable database and replay the down-migration.

## 6. Current disposition

| Item | State |
|---|---|
| Migration files reviewed | yes (PASS, 17/17 checks, disposable PG 17.11) |
| Target confirmed by owner | **no** |
| Approval record | **none** |
| Applied to hosted Supabase | **no** |
| Phase 3 execution result | **BLOCKED — awaiting explicit owner confirmation and approval** |
