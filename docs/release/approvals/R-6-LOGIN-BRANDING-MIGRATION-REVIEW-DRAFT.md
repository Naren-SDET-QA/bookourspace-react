# R-6 Login & Branding Migration — Review / Ordering Reconciliation (DRAFT)

**Status:** DRAFT — **NOT APPROVED**, not promoted, not applied.  
**Date:** 2026-12-14 (Asia/Kolkata)  
**Prepared by:** production-readiness execution (automated review; not an owner approval)  
**Target:** R-6 gate target ref currently `obkfgxjzlscungkhbyvq` — this is the **development** project in the current workspace and is **not** owner-confirmed as production.

## Why this draft exists

The existing enterprise-AI package requires all three pending AI migrations to be
re-timestamped after the latest applied migration (`20261213090000`) before they can
be appended. The login-branding migration was originally dated `20261216000000`,
which collides with the proposed first AI timestamp. It has been renamed to
`20261216000300` so the complete reviewed pending order is unambiguous.

## Reconciled pending order (proposed)

| Order | Proposed version | File | SHA-256 | Depends on |
|---:|---|---|---|---|
| 1 | 20261216000000 | docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql (retimestamp at promotion) | 0133c8efe9556fb8aaaee797425e1bb88ebad605203d93e8d65881385c9f9d3d | — |
| 2 | 20261216000100 | docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql (retimestamp) | 179e1cfae161f4a63491aa9bd0b93db0dadaaf91714be01a4c9fa863f209b40e | embeddings |
| 3 | 20261216000200 | docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql (retimestamp) | 2575c89f06e650d6b47785db94d9c357d6a97e5360385933c3ef055a9844ab69 | embeddings, memory/escalation |
| 4 | 20261216000300 | docs/ai/pending-migrations/20261216000300_login_branding_config.sql | 5f592420a1c862320de9dc31d89c1bb688ae7ff02f4747a8cc41ebc329b95cfe | independently additive; no AI dependency |

Latest deployed migration: `20261213090000_bind_stay_property_listing_ownership.sql` (97 deployed files).
All four pending files must be promoted into `supabase/migrations` with the proposed
versions, added to the reviewed R-6 pending set, and approved **one file at a time**
by the owner with the required approval record/register entry. The login-branding
file creates its own table, RLS policy and Storage bucket; it does not depend on AI
tables and must still be applied in the approved order above.

## Login-branding migration facts

- File bytes:     2831
- SHA-256: `5f592420a1c862320de9dc31d89c1bb688ae7ff02f4747a8cc41ebc329b95cfe`
- Adds singleton `public.login_branding_config` with RLS (active-admin SELECT only; no client writes), service-role grants, a public-read `bos-login-branding` Storage bucket with 5 MB limits, and no service-role/credential material.
- Authentication code is not modified.
- The public config API falls back to the built-in default if the relation is absent, so login remains functional before application.

## Required owner actions (not performed here)

1. Confirm the production Supabase project reference (the current ref is the designated development project).
2. Promote/retimestamp the four files as above, update `supabase/MIGRATION_MANIFEST.json` and the reviewed pending set, and capture new hashes.
3. Approve each file individually with a non-placeholder change reference, two-part approver identity, window, scope and register entry.
4. Execute in an approved database-owner session with a verified recovery point; re-run the per-file approval gate immediately before each apply.
5. Re-verify RLS, Storage policy, API authorization and the Admin publish flow against the target.

No hosted migration, credential change, deployment or approval was performed by this draft.
