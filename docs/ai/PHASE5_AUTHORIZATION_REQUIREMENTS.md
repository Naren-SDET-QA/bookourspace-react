# Phase 5 — Required Owner Authorizations (not an authorization)

This file lists the evidence Phase 5 requires **before any production-mutating
step**. It is a requirements checklist, not an approval. Creating an empty or
self-asserted file does not authorize a rollout; the owner/operator must supply
the real records and credentials through the approved channels.

| # | Authorization / evidence | Consumed by | Status |
|---|---|---|---|
| 1 | R-6 approval record at `docs/release/approvals/R-6-migration-approvals.json` with `target_ref`, APPROVED decision per AI migration (exact SHA-256), certifying preflight PASS, recovery VERIFIED, approved window | `scripts/phase5-rollout-preflight.mjs`, migration gate | **missing** |
| 2 | Explicit confirmation of the production Supabase project identity (ref `obkfgxjzlscungkhbyvq` or the owner-selected target) and the migration window | preflight, approval package | **missing** |
| 3 | Migration promotion decision: re-timestamp the three AI migrations (`20261216000000/000100/000200` proposal), promote into `supabase/migrations`, update manifest/sha256/pending validator | migration gate | **pending** |
| 4 | Approved API hosting target and canonical HTTPS origin (`VITE_NATIVE_API_ORIGIN`); note the existing `deploy/cloudrun` artifact is GCP, while this phase forbids GCP | preflight, deploy | **missing** |
| 5 | Production runtime secret configuration (Supabase URL/project/keys, `BOS_LISTINGS_DATABASE_URL`, HMAC, payment provider, Ollama host/model) supplied via the approved secret manager — never committed | deploy | **missing** |
| 6 | v2-moe re-index authorization record (`docs/ai/PHASE5_REINDEX_AUTHORIZATION.md`): model, window, re-index scope, rollback to nomic | preflight | **missing** |
| 7 | Scheduler installation authorization (`docs/ai/PHASE5_SCHEDULER_AUTHORIZATION.md`): host, schedule, alert routing, confirmation env | preflight | **missing** |
| 8 | GitHub `android-release` required reviewer (second account) + prevent-self-review enabled | preflight, release gate | **missing** |
| 9 | Play Console service-account credential and submission authorization (Data Safety, content rating, store listing, app access, version) | preflight, Play | **missing** |
| 10 | Pre-deployment backup/restore-point evidence (`PHASE5_BACKUP_EVIDENCE.md` or the R-6 recovery verification) | preflight | **missing** |
| 11 | Smoke-test session credentials (`BOS_SMOKE_ORIGIN`, `BOS_SMOKE_SESSION_TOKEN`, `BOS_SMOKE_CONFIRM=1`) | smoke harness | **missing** |

Resume command after all items are present:

```bash
node scripts/phase5-rollout-preflight.mjs   # must print authorization: GRANTED
# then follow docs/ai/PHASE5_PRODUCTION_ROLLOUT_REPORT.md §7
```
