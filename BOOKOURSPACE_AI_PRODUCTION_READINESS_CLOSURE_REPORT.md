# BookOurSpace — AI Production Readiness Closure Report

Date: 2026-12-14  
Scope: remaining local Ollama multi-agent RAG gaps only

## Final verdict

**NO-GO**

The local security, ownership, failure-recovery, bilingual retrieval and authenticated concurrency checks pass. Production enablement remains **NO-GO** because the R-6 migration approval is absent and hosted project/application evidence is not authorized in this run.

## This closure round

Safe local implementation completed:

- `src/server/ai/retrievalPlanner.ts` now derives Telugu→English expansion pairs from the authoritative BookOurSpace category catalogue instead of relying only on a hand-maintained vocabulary list.
- `tests/ai-supervisor-guardrails.test.mjs` adds a regression assertion for a Telugu catalogue category expansion.
- `scripts/phase8-ai-performance.mjs` now measures authenticated local API concurrency at 1, 5, 10, 25 and 50.
- `src/server/ai/retrievalPlanner.ts` now prefers exact authoritative catalogue-term matches when semantic retrieval returns nearby same-section services.

No OpenAI or paid AI API was introduced. No hosted migration, deployment, credential change or production write was performed.

## Targeted execution results

### Isolation, RLS and conversation ownership

Command:

```text
node --test tests/ai-enterprise-db-integration.test.mjs \
  tests/ai-supervisor-guardrails.test.mjs \
  tests/ai-multi-agent-search-api.test.mjs \
  tests/ai-rag-phase4.test.mjs
```

Result: **34 passed, 0 failed, 0 skipped**.

Evidence includes:

- cross-user conversation read, append, reset and delete rejection;
- retention cleanup limited to expired rows;
- PostgreSQL 17 disposable RLS restricting authenticated users to their own rows and denying writes;
- knowledge document/chunk owner isolation;
- service-role-only retrieval functions and grants;
- ingestion idempotency, atomic claims, rollback and tenant ownership;
- cross-user conversation IDs rejected at the API boundary.

No hosted Supabase RLS state was accessed or inferred from these local results.

### Prompt injection and tool authorization

Result: **PASS locally**.

The tests verify prompt-injection text remains untrusted source data, grounded sources remain attached, PII/secrets are redacted from observability, and the supervisor/guardrails enforce allowlisted tools, agent counts, tool calls, retrieval attempts, LLM calls and deadlines. The AI tool set contains no booking confirmation, payment, refund, availability mutation or role-management capability.

### Provider, embedding, database and agent failure recovery

Result: **PASS locally**.

Covered and passing:

- Ollama/provider unavailable → `AI_SERVICE_UNAVAILABLE`;
- embedding failure → safe service-unavailable response;
- empty/invalid model response → `AI_INVALID_RESPONSE`;
- database/retrieval failure → safe retrieval error;
- overall deadline → `AI_TIMEOUT`;
- bounded concurrency → `AI_BUSY` behavior;
- recovered model/provider becomes usable on the next request;
- empty retrieval → honest insufficient-evidence response without model invocation;
- transactional worker rollback leaves jobs recoverable.

### English/Telugu retrieval quality

Command:

```text
npx tsx scripts/phase3-ai-real-catalogue-benchmark.mjs
```

Result: **202 labeled cases, 0 unsupported queries answered with evidence** against disposable PostgreSQL 17 + pgvector and local `nomic-embed-text` (768d).

| Measure | English before | English after | Telugu before | Telugu after |
|---|---:|---:|---:|---:|
| Category recall@5 | 0.7424 | 0.7424 | 0.6000 | **0.8000** |
| Category precision@5 | 0.4896 | 0.4896 | 0.1200 | **0.3333** |
| Routing accuracy | 0.9184 | 0.9184 | 0.9900 | 0.9900 |
| Exact-title hit@5 | 1.0000 | 1.0000 | 0.9750 | **1.0000** |
| Exact-title MRR | 1.0000 | 1.0000 | 0.7967 | **0.9104** |

Telugu broad category precision improved from 0.16 to 0.3333 without reducing recall or exact-title quality. The benchmark still uses one representative Hyderabad catalogue and is not a native-speaker production-wide quality claim. No paid model was introduced.

### Ollama evidence

The local endpoint responded to `/api/tags`, including `qwen2.5:3b` and `nomic-embed-text:latest`. No model download or configuration change was made.

### Disposable authenticated API concurrency benchmark

The disposable harness started PostgreSQL 17, applied the pending AI schema locally, seeded a test listing, started the actual Express AI route, and resolved every request to a disposable authenticated subject. It used local Ollama and no hosted credentials. Twenty requests were sent at each concurrency level; all returned HTTP 200.

| Concurrency | Requests | p50 | p95 | p99 | RPS | CPU user/system |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 20 | 73 ms | 84 ms | 84 ms | 14 | 194/17 ms |
| 5 | 20 | 94 ms | 133 ms | 133 ms | 45 | 96/8 ms |
| 10 | 20 | 160 ms | 197 ms | 197 ms | 51 | 77/7 ms |
| 25 | 20 | 299 ms | 375 ms | 375 ms | 53 | 92/8 ms |
| 50 | 20 | 279 ms | 356 ms | 356 ms | 56 | 67/8 ms |

All levels reported status 200 and zero request failures. The process RSS increased from 111 MB to 137 MB, with 26 MB heap after the run. PostgreSQL pool state ended at total 1, idle 1, waiting 0. Embedding latency was p50 21 ms and p95 148 ms. The run intentionally exercised insufficient-evidence responses, so the LLM generation counter was zero; it is therefore an API/embedding/concurrency benchmark, not a Qwen generation capacity test.

Reproduction run with the same disposable harness:

| Concurrency | Requests | p50 | p95 | p99 | RPS | CPU user/system |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 20 | 58 ms | 88 ms | 88 ms | 16 | 136/14 ms |
| 5 | 20 | 93 ms | 135 ms | 135 ms | 45 | 85/8 ms |
| 10 | 20 | 161 ms | 200 ms | 200 ms | 50 | 60/5 ms |
| 25 | 20 | 295 ms | 373 ms | 373 ms | 54 | 94/8 ms |
| 50 | 20 | 293 ms | 369 ms | 369 ms | 54 | 64/8 ms |

The reproduction again returned 200 for all 100 requests. RSS was 127 MB before and 152 MB after; heap after was 27 MB. The two runs are directionally consistent. They remain local single-process measurements and are not production capacity or SLO evidence.

Existing repository evidence reports local Ollama serialization and prior concurrency-10 p95 around 8.8 seconds, with an application concurrency cap of 4 and `AI_BUSY` protection. This is historical evidence, not a new 1/5/10/25/50 run and not a production SLO.

## pgvector and migration review

`node scripts/phase4-ai-migration-package-check.mjs` returned **BLOCKED** with no structural hash or dependency failures. Passing checks include package hashes, ascending package order, declared dependencies, exclusion from the deployed package, target-reference consistency and pending-set safety.

The exact owner-controlled blockers are:

1. The first AI migration version `20261211000000` precedes the latest applied migration `20261213090000`; the package must be coordinated and retimestamped as proposed by the manifest:
   `20261216000000`, `20261216000100`, `20261216000200`.
2. The production target is not confirmed by the owner.
3. `docs/release/approvals/R-6-migration-approvals.json` is absent.

The pending SQL uses `vector(768)`, HNSW/GIN indexes, RLS, revoked public/anon/authenticated access where appropriate, service-role-only search functions, explicit owner predicates and restricted `SECURITY DEFINER` execution. Local rollback review is documented; no hosted migration was applied.

### Final R-6 approval package (prepared, not approved)

| Item | Current state | Required before approval |
|---|---|---|
| Target project | Manifest/gate agree on `obkfgxjzlscungkhbyvq`; owner confirmation is false | Owner confirms target and maintenance window independently |
| Apply order | Embeddings → memory/escalation/ingestion → knowledge documents | Promote with coordinated timestamps `20261216000000`, `20261216000100`, `20261216000200` |
| Content integrity | Current SHA-256 values match manifest | Recompute after retimestamp and preserve SQL bytes |
| Compatibility | Current first version precedes applied `20261213090000` | Approval package uses only retimestamped versions after latest applied version |
| Recovery | Local rollback review exists | Owner supplies approved backup/PITR point and recovery verification |
| Approval record | Missing at `docs/release/approvals/R-6-migration-approvals.json` | Authorized reviewers create per-file APPROVED decisions with certifying preflight PASS and recovery VERIFIED |
| Execution | Not applied | Explicit migration approval and separate execution window required |

The migration package checker remains **BLOCKED** only on owner approval/target/order gates; no structural hash or dependency defect was found.

## Additional readiness check

`node scripts/phase3-ai-production-readiness-check.mjs` returned local **PASS** for authentication-required behavior, policy operation without a model, persistent-memory availability, admin-only approval, AI-disabled core availability and fail-closed missing-migration behavior. This does not override the R-6 or hosted-environment blockers.

## Defects and code changes

The reproducible Telugu retrieval gap was corrected with catalogue-derived expansion. The performance harness was extended to include 25 and 50 concurrency. Targeted lint and AI regression passed after the changes.

Files changed:

- `src/server/ai/retrievalPlanner.ts`
- `src/server/ai/multiAgentSearchApi.ts`
- `scripts/phase3-ai-real-catalogue-benchmark.mjs`
- `tests/ai-supervisor-guardrails.test.mjs`
- `scripts/phase8-ai-performance.mjs`
- `BOOKOURSPACE_AI_PRODUCTION_READINESS_CLOSURE_REPORT.md`

## Gate ownership matrix

| Gate | Owner action required | Engineering status |
|---|---|---|
| R-6 target identity/window | Yes | Package target consistency verified |
| R-6 reviewer approvals and recovery evidence | Yes | Approval gate correctly fails closed |
| Hosted migration execution | Yes, explicit approval | Not performed |
| Local Telugu relevance logic/tests | No | Implemented and regression-tested |
| Local RLS/isolation/security regression | No | Passing in disposable PostgreSQL |
| Local concurrency and resource baseline | No | Reproduced at all requested levels |
| Production capacity/SLO and Qwen generation benchmark | Shared/owner environment | Local embedding benchmark complete; Qwen generation not exercised by this workload |
| Native-speaker Telugu acceptance set | Product/QA owner | Current labeled fixture is not sufficient for release sign-off |

## Required next actions

- Repeat the local benchmark with a query that produces grounded evidence and invokes Qwen, then compare model latency separately from embedding/API latency.
- Independently confirm the intended Supabase target and migration window.
- Retimestamp the three AI migrations only in the approved promotion package, preserving file content and SHA-256 values.
- Create the R-6 approval record with per-file approvals, certifying preflight PASS, recovery VERIFIED and target reference.
- Reassess broad Telugu category discovery before production claims.

No production credentials, hosted migrations, deployments, commits or pushes were performed.
