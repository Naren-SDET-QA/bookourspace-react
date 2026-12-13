# BookOurSpace — Phase 4: Production Deployment Readiness

**Date:** 2026-12-14 (Asia/Kolkata)
**Starting commits:** `a4b9f68`, `6738236` (verified at HEAD when Phase 4 started)
**Scope:** close the remaining production-readiness engineering gaps without deploying, applying hosted migrations, changing credentials or adding paid services. All database work was on disposable PostgreSQL 17 + pgvector; AI models are local Ollama only.

---

## 1. Repository state

| Check | Result |
|---|---|
| Starting HEAD | `6738236` |
| Owner work preserved | 4 modified tracked files + 124 untracked docs (never staged) |
| Hosted migrations applied | **none** |
| Deployment / push | **none** |
| Paid services added | **none** |

---

## 2. Migration identity, pending set and approval-gate mismatch — BLOCKED (owner action)

New package manifest: `docs/ai/pending-migrations/MANIFEST.json`
New checker: `scripts/phase4-ai-migration-package-check.mjs`
Evidence: `docs/ai/PHASE4_MIGRATION_PACKAGE_RESULTS.json`

```bash
node scripts/phase4-ai-migration-package-check.mjs
# verdict: BLOCKED — owner blockers shown below
```

| Check | Result |
|---|---|
| Package manifest present | PASS |
| SHA-256 hashes match files | PASS (`0133c8ef…`, `179e1cfa…`, `2575c89f…`) |
| Versions unique/ascending, dependencies declared | PASS |
| Not already in deployed package | PASS (deployed manifest: 97 migrations) |
| Target identity consistent with R-6 gate | PASS (`obkfgxjzlscungkhbyvq`) |
| Gate pending-set mismatch | **confirmed** — AI files are outside the gate's 13-file pending set |
| Version order compatible with applied package | **BLOCKED** — `20261211000000` precedes the latest applied migration `20261213090000`, so promotion must **re-timestamp** (proposal: `20261216000000`, `20261216000100`, `20261216000200`; content/hashes unchanged) |
| Target confirmed by owner | **BLOCKED** — manifest records `confirmedByOwner: false`; no owner confirmation exists |
| R-6 approval record present | **BLOCKED** — `docs/release/approvals/R-6-migration-approvals.json` absent |

No hosted migration was applied. The approval package from Phase 3 remains the promotion runbook; this phase additionally proves the ordering conflict and defines a concrete re-timestamp plan.

---

## 3. Scheduler production configuration — PASS (implementation), installation owner-only

Hardened `scripts/phase3-ai-maintenance-runner.mjs` (invoked by `npm run ai:maintenance`) via `src/server/ai/maintenanceRuntime.ts`:

| Requirement | Implementation | Evidence |
|---|---|---|
| Locking / no overlap | PostgreSQL session advisory lock `pg_try_advisory_lock(728314991)`; released automatically on connection close/crash; concurrent run exits 0 with `status:"skipped", reason:"LOCK_HELD"` | 6/6 tests incl. held-lock and post-run re-acquire |
| Retries | Bounded exponential retries only for transient DB errors (connection/timeout/deadlock/serialization); permanent SQL errors surface immediately (`BOS_AI_MAINTENANCE_ATTEMPTS`, default 3) | `withRetries` test: transient succeeds on attempt 3; permission error not retried |
| Monitoring | Machine-readable JSON summary (`status`, lock, target, attempts, durations, counts, failure codes) and exit codes **0** ok/skipped, **2** run failure, **3** completed with terminal job failures; optional stdout logs already bounded/redacted | terminal-failure test exits 3; hosted target guard test exits 2 |
| Recovery | Stale `processing` jobs recovered, expired approvals transitioned, expired conversations removed, terminal failures surfaced; no Redis/BullMQ/paid scheduler | tests/ai-maintenance-runner.test.mjs 6/6 on real disposable PG |
| Safety | Refuses hosted Supabase/production target unless `BOS_AI_MAINTENANCE_CONFIRM=1`; failure output has stable codes only | guard tests |

Production env contract: `BOS_LISTINGS_DATABASE_URL`, `OLLAMA_BASE_URL`, optional model/retention/timeout values, `BOS_AI_MAINTENANCE_CONFIRM=1` only for the approved target. **Scheduler installation is deliberately not performed.**

---

## 4. Telugu RAG — free multilingual embedding evaluation — PASS (recommendation), activation owner-only

New evidence: `docs/ai/PHASE4_EMBEDDING_MODEL_COMPARISON.json` and full best-run `docs/ai/PHASE4_EMBEDDING_V2MOE_RESULTS.json`.
Harness: real-catalogue benchmark (181 real listings, 202 cases, PostgreSQL 17 + pgvector, real Ollama embeddings).

Evaluated three free local models, all **768-dimensional** (no `vector(768)` schema/migration change):

| Model | Thresholds EN/TE | English Recall@5 / P@5 / MRR | English title Hit@5 | Telugu Recall@5 / P@5 / MRR | Telugu title Hit@5 / MRR |
|---|---|---|---|---|---|
| `nomic-embed-text` (current) | 0.48 / 0.30 | 0.7424 / 0.4896 / 0.9655 | 1.000 | 0.6000 / 0.1200 / 0.5367 | 0.975 / 0.797 |
| `paraphrase-multilingual` | 0.48 / 0.30 | 0.4909 / 0.8074 / 0.5661 | 1.000 | 0.5833 / 0.1492 / 0.4561 | 0.975 / 0.735 |
| `paraphrase-multilingual` | 0.35 / 0.25 | 0.6682 / 0.5028 / 0.8764 | 1.000 | 0.6167 / 0.1233 / 0.4700 | 0.975 / 0.735 |
| **`nomic-embed-text-v2-moe` (recommended)** | **0.32 / 0.22** | **0.7462 / 0.4915 / 0.9828** | **1.000** | **1.0000 / 0.2000 / 0.9667** | **1.000 / 1.000** |

- **English regression:** none material at 0.32/0.22 versus baseline (Recall@5 +0.0038, MRR +0.0173, P@5 −0.0098, exact-title parity).
- **Telugu improvement:** category Recall@5 **0.60 → 1.00**, MRR **0.537 → 0.967**, title hit 0.975 → 1.000, title MRR 0.797 → 1.000.
- `paraphrase-multilingual` was rejected: it degraded English and did not fix Telugu.
- Unsupported-answer rate stayed **0** for all runs.
- Configuration is now env-driven in the API: `BOS_AI_MATCH_THRESHOLD_EN` / `BOS_AI_MATCH_THRESHOLD_TE` (invalid/out-of-range values fall back to nomic defaults 0.48/0.30; test-covered).
- Activation is an owner decision: `ollama pull nomic-embed-text-v2-moe`, set `OLLAMA_EMBED_MODEL=nomic-embed-text-v2-moe`, `OLLAMA_EMBED_DIMENSIONS=768`, thresholds `0.32/0.22`, then **re-index** existing embeddings (model-bound; the ingestion path re-embeds when `embedding_model` changes). Rollback is an env change only (same schema/dimensions).
- Caveat: measured on repository catalogue fixtures (181 listings, single city), not live production traffic.

---

## 5. Release readiness — BLOCKED (two owner actions)

Ran the gate with read-only GitHub environment metadata (no writes, no credentials changed):

```bash
CI=true GITHUB_REPOSITORY=Naren-SDET-QA/bookourspace-react npm run release:readiness
```

**13 PASS, 2 BLOCKED.** All signing/build checks pass (protected workflow, ephemeral cleanup, signing order, certificate fingerprint, version inputs, no publishing step, no local signing material). GitHub `android-release` environment exists with branch policy + 5-minute wait timer, but:

| Blocker | Evidence | Owner action |
|---|---|---|
| Required reviewers | environment `protection_rules` has only `branch_policy` and `wait_timer`; no `required_reviewers` | add a second GitHub account as required reviewer |
| Prevent self-review | rule absent | enable "prevent self-review" |
| Play Store submission | local signing/version checks pass (Phase 27/28 evidence); Data Safety, content rating, store listing, account-deletion/support URLs, upload certificate/Play App Signing enrollment, submission remain owner actions | Play Console owner steps |
| `VITE_NATIVE_API_ORIGIN` | still absent; public `https://bookourspace.com/api/health` returns **404** (static site) | deploy the API and set the origin |

No Play Console submission or publication was performed.

---

## 6. Infrastructure verification — BLOCKED on deployment/config (7 PASS / 4 BLOCKED)

Evidence: `docs/ai/PHASE4_INFRASTRUCTURE_SECURITY_RESULTS.json` (`scripts/phase4-infrastructure-security-check.mjs`, read-only).

| Check | Status | Detail |
|---|---|---|
| Public API origin | **BLOCKED** | `bookourspace.com/api/health` → 404; site root 200 (static); `VITE_NATIVE_API_ORIGIN` unset |
| Ollama availability | PASS | local daemon reachable; `qwen2.5:3b` + `nomic-embed-text` present (plus evaluated v2-moe) |
| Supabase production config | **BLOCKED** | project URL/server secret not configured in this environment; identity cannot be confirmed without owner input |
| Backups/rollback assets | PASS | backup/verify/restore-rehearsal scripts present; restore rehearsal test 3 pass / 1 skip; migration rollback verified on PG17 |
| Android signing workflow | PASS | protected environment, secret names, ephemeral cleanup, no publish step |
| GitHub required reviewers | **BLOCKED** | read-only API shows no required-reviewer rule |
| Play Store prerequisites | **BLOCKED** | submission owner actions outstanding |
| AI rate limiting | PASS | `POST /api/ai/*` 30 req/min per subject, fail-closed 503 when limiter unavailable; 10/10 rate-limit tests |
| AI-disabled fallback | PASS | Phase 3 evidence: AI 503 while core health 200 |
| Monitoring without paid tracing | PASS | redacted metrics + `GET /api/ai/metrics` + maintenance JSON; no Sentry/Datadog/NewRelic/OTel dependencies |
| Operational recovery | PASS | advisory-lock runner, bounded retries, stale-job recovery, expiry/retention; tests 6/6 |

Local Supabase Auth/RLS/rollback evidence remains from Phase 2/3: owner-scoped RLS with real `authenticated`/`anon`/`service_role` roles, cross-user isolation, approval authorization, and transactional rollback proof.

---

## 7. Security and operations verification

- **AI-disabled fallback:** PASS — `BOS_ENABLE_LIVE_RAG=0` returns 503 for AI while core routes stay 200.
- **Rate limits:** PASS — AI POST bucket 30/min; auth 20/min; payment/booking 120/min; fail-closed `RATE_LIMIT_SERVICE_UNAVAILABLE`; tests 10/10.
- **Monitoring:** PASS — request ID/intent/routing/retrieval/latency/retries/outcome metrics, redacted logs, admin-only metrics endpoint; no paid tracing.
- **Operational recovery:** PASS — single-flight maintenance via PG advisory lock, transient retries, exit codes for alerting, stale/interrupted job recovery, retention/expiry cleanup; no external scheduler dependency.
- **Booking/payment/inventory authority:** unchanged; AI remains explain-only, all transaction state remains in deterministic services.

---

## 8. Independent gate verdicts

| # | Gate | Verdict |
|---|---|---|
| 1 | Migration identity / pending set / approval | **BLOCKED** — target confirmation, re-timestamp + package promotion, R-6 approval record |
| 2 | Scheduler production configuration | **PASS** (locking, retries, monitoring, recovery tested); installation = owner ops |
| 3 | Telugu RAG multilingual evaluation | **PASS** — v2-moe recommended, no English regression; activation/reindex = owner decision |
| 4 | Release readiness | **BLOCKED** — required reviewers + prevent-self-review; Play submission owner actions |
| 5 | Infrastructure (API origin, Supabase config, backups, Ollama) | **BLOCKED** — API origin and Supabase production config; backups/Ollama PASS |
| 6 | Security & operational readiness | **PASS** — AI-disabled fallback, rate limits, monitoring, recovery |
| 7 | Final production deployment readiness | **NO-GO** |

**Final: NO-GO for deployment or hosted migration.** The engineering work is ready; the remaining blockers are owner/ops decisions and infrastructure provisioning. No deployment, push, hosted migration, credential change, or paid dependency was performed.

---

## 9. Validation evidence

```text
npm test                 → 1053 tests, 1052 pass, 0 fail, 1 env skip
npm run lint             → tsc + eslint + Supabase guard PASS
npm run build            → PASS
npm run release:readiness (CI metadata) → 13 PASS / 2 BLOCKED
node tests/ai-maintenance-runner.test.mjs → 6/6 PASS (lock, retries, exit codes, recovery)
node tests/distributed-api-rate-limit.test.mjs → 10/10 PASS
node tests/logical-restore-rehearsal.test.mjs → 3 pass / 1 skip
node scripts/phase4-ai-migration-package-check.mjs → BLOCKED (3 owner blockers, hashes/order verified)
node scripts/phase4-infrastructure-security-check.mjs → 7 PASS / 4 BLOCKED
embedding comparison (202 real-catalogue cases, 3 free 768-d models) → v2-moe 0.32/0.22 chosen
```

## 10. Owner decisions / remaining actions

1. **Migration:** confirm `obkfgxjzlscungkhbyvq` + window; re-timestamp the three AI migrations to `20261216000000/000100/000200`; promote into `supabase/migrations`; update manifest/sha256/pending validator; create R-6 approval record; run the gate per file, then apply. Nothing was applied.
2. **Scheduler:** install `npm run ai:maintenance` on the approved host (cron/systemd/platform scheduler, 1–5 min) with `BOS_AI_MAINTENANCE_CONFIRM=1`; alert on exit 2/3 and `status:"completed_with_failures"`.
3. **Embedding model:** approve switch to `nomic-embed-text-v2-moe` (768-d), set model/threshold env, re-index listings, and validate on live catalogue before enabling Telugu traffic; rollback is env-only.
4. **Release:** add a second GitHub account as required reviewer + prevent self-review; supply `VITE_NATIVE_API_ORIGIN` after deploying the API; complete Play Console prerequisites and submission.
5. **Infrastructure:** deploy the API, configure hosted Supabase project identity/server secret, keep backups and the restore rehearsal cadence.
6. **Security:** keep AI rate limits and observability enabled; do not disable the fail-closed AI/migration guards.

## 11. Files changed in Phase 4

| File | Change |
|---|---|
| `docs/ai/pending-migrations/MANIFEST.json` (new) | AI package identity/hashes/retimestamp plan |
| `scripts/phase4-ai-migration-package-check.mjs` (new) | package vs deployed manifest vs gate consistency |
| `docs/ai/PHASE4_MIGRATION_PACKAGE_RESULTS.json` (new) | evidence |
| `src/server/ai/maintenanceRuntime.ts` (new) | advisory lock + bounded transient retries |
| `scripts/phase3-ai-maintenance-runner.mjs` | lock, retries, exit codes, monitoring summary |
| `tests/ai-maintenance-runner.test.mjs` | lock/retry/terminal-failure tests (6) |
| `src/server/ai/multiAgentSearchApi.ts` | env-calibrated match thresholds per embedding model |
| `tests/ai-multi-agent-search-api.test.mjs` | threshold override coverage |
| `scripts/phase3-ai-real-catalogue-benchmark.mjs` | model/threshold/output parameters |
| `docs/ai/PHASE4_EMBEDDING_MODEL_COMPARISON.json`, `PHASE4_EMBEDDING_V2MOE_RESULTS.json` (new) | model comparison evidence |
| `scripts/phase4-infrastructure-security-check.mjs` (new) | infra/security readiness checks |
| `docs/ai/PHASE4_INFRASTRUCTURE_SECURITY_RESULTS.json` (new) | evidence |
| `docs/ai/PHASE4_PRODUCTION_DEPLOYMENT_READINESS.md` (new) | this report |
