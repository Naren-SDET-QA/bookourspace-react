# BookOurSpace — Phase 5: Controlled Production Rollout Report

**Date:** 2026-12-14 (Asia/Kolkata)
**Starting commit:** `a8f0029` (verified at HEAD)
**Execution decision:** **STOPPED AT THE SAFETY GATE — no production rollout executed.**
Phase 5 is explicitly conditional on **explicit owner authorization**, and none of the required authorization evidence exists in the repository or environment:
no R-6 migration approval record, no confirmed production target, no production API origin, no production Supabase/runtime configuration, no Play Console credentials, no second GitHub reviewer, no re-index/scheduler authorizations, and no smoke session credentials.
Per the restrictions, no credential or owner confirmation was invented and no approval was bypassed.

> **Final production acceptance: NOT ACCEPTED — NO-GO.**
> This report does not claim production readiness; it records the verified stop, the exact blockers, and the prepared rollout tooling.

---

## 1. Verified starting state

| Check | Result |
|---|---|
| Starting HEAD | `a8f0029` |
| Prior commits present | `6738236`, `a4b9f68`, `ad32647` |
| Owner work preserved | 4 pre-existing modified tracked files + 124 untracked docs (never staged) |
| Production mutations performed | **none** |
| Hosted migrations applied | **none** |
| Deployment / push | **none** |
| Credentials changed / created | **none** |
| Paid services added | **none** |

---

## 2. Task-by-task status

| # | Task | Status | Evidence / reason |
|---|---|---|---|
| 1 | Confirm production Supabase identity and migration approval | **BLOCKED** | `docs/release/approvals/R-6-migration-approvals.json` absent; production identity not owner-confirmed (`docs/ai/pending-migrations/MANIFEST.json` → `confirmedByOwner:false`) |
| 2 | Resolve migration timestamps/pending set; verify hashes | **BLOCKED** | Build-time hashes verified PASS; package remains outside the gate's pending set and requires re-timestamp/promotion (`20261211000000` precedes applied `20261213090000`). Promotion is itself an approval step, so not performed. |
| 3 | Deploy API; configure `VITE_NATIVE_API_ORIGIN`/Supabase | **BLOCKED** | No canonical origin, no deployment credentials, no production config. Existing `deploy/cloudrun` target is **GCP**, excluded by this phase's "no GCP" restriction. No deployment. |
| 4 | Configure v2-moe and re-index | **BLOCKED** | Model installed/evaluated locally (Phase 4 PASS: Telugu Recall@5 0.60→1.00, no English regression), but no production re-index authorization/window; no production Ollama verified. No re-index. |
| 5 | Install maintenance scheduler + monitoring | **BLOCKED** | Runner hardened and tested (lock/retries/exit codes/recovery, 6/6) but installation authorization absent; nothing installed. |
| 6 | Second GitHub reviewer + prevent-self-review | **BLOCKED** | Read-only GitHub API: `android-release` has only `branch_policy` + `wait_timer`; no required reviewer rule. No settings changed. |
| 7 | Complete Play Console prerequisites | **BLOCKED** | No Play Console credential/authorization present; signing checks pass but Data Safety, content rating, store listing, app access and submission remain owner actions. |
| 8 | Production smoke tests | **NOT EXECUTED** | No origin/session token/confirmation; smoke harness refuses unsafe runs (dry-run `safeToRun:false`). Zero production traffic generated. |
| 9 | Monitor errors/latency/resources/backup health | **NOT APPLICABLE** | No production deployment exists to monitor. Local observability/rate-limit/recovery evidence unchanged from Phase 4. |
| 10 | Verify rollback procedures | **PARTIAL (local evidence)** | Migration rollback proved on disposable PG (transactional rollback leaves zero objects); restore rehearsal tests pass locally. Production rollback cannot be exercised before a deployment. |

---

## 3. Safety-gate evidence

Read-only preflight: `scripts/phase5-rollout-preflight.mjs` → `docs/ai/PHASE5_PREFLIGHT_RESULTS.json`

```text
authorization: NOT_GRANTED
verdict: STOPPED
productionMutationsPerformed: false
PASS     migration-hashes
PASS     rollback-assets
BLOCKED  owner-authorization-record
BLOCKED  migration-package-consistent
BLOCKED  deployment-api-origin
BLOCKED  hosting-target-restriction      (existing Cloud Run/GCP artifact vs no-GCP restriction)
BLOCKED  production-supabase-config
BLOCKED  embedding-model-ready           (re-index authorization missing)
BLOCKED  scheduler-install-authorization
BLOCKED  github-required-reviewers
BLOCKED  play-console-authorization
BLOCKED  backup-evidence
BLOCKED  production-smoke-credentials
```

The script exits `2` (STOP) on any blocker; it never deploys, migrates, changes credentials or prints secrets.

---

## 4. Prepared rollout tooling (built and validated, not run against production)

| Artifact | Purpose | Validation |
|---|---|---|
| `scripts/phase5-rollout-preflight.mjs` | Read-only authorization/safety gate for all 11 required records | Executed: **STOPPED**, 11 blockers, exit 2 |
| `scripts/phase5-production-smoke.mjs` | Non-mutating production smoke (health, session, protected route, booking read, AI policy/insufficient evidence, escalations/ingestion reads) | `--dry-run`: exits 2 with `safeToRun:false`; refuses HTTP/localhost/missing token/non-confirmed runs |
| `docs/ai/PHASE5_AUTHORIZATION_REQUIREMENTS.md` | Exact owner authorization/evidence checklist | N/A (requirements only) |
| `docs/ai/PHASE5_SMOKE_DRYRUN.json` | Dry-run evidence | `safeToRun:false`, 8 planned checks |

Smoke harness safety properties: HTTPS-only, non-local, no path, explicit `BOS_SMOKE_CONFIRM=1`, authenticated session required, GET-only plus one read-only AI search POST, no booking/payment/inventory writes, JSON evidence output.

---

## 5. Rollback and recovery procedure (verified locally, not executed in production)

1. **Migration rollback:** additive AI tables only; reverse-order drop plan verified by transactional rollback on disposable PostgreSQL 17.11 (`docs/ai/PHASE2_MIGRATION_REVIEW_RESULTS.json`). Core booking/payment/inventory tables are untouched.
2. **Embedding model rollback:** v2-moe and nomic both use `vector(768)`; rollback is env-only (`OLLAMA_EMBED_MODEL=nomic-embed-text`, thresholds `0.48/0.30`) plus re-index of model-bound rows.
3. **Scheduler rollback:** disable the scheduled invocation; the runner only performs bounded maintenance and does not participate in request serving.
4. **Release rollback:** no Play submission occurred; on a future rollout, the previously published artifact/candidate remains authoritative.
5. **Data recovery:** backup/restore-preflight/rehearsal scripts are present and the logical restore rehearsal passes locally; a production restore point must be recorded pre-apply (currently missing evidence).

---

## 6. Why the rollout was stopped rather than partially executed

- The phase instruction is conditional: “Execute … **only after explicit owner authorization**.”
- Restrictions forbid bypassing approvals, inventing credentials/confirmations, GCP/AWS dependencies, and continuing past a failed production safety gate.
- Every remaining task is production-mutating (hosted migration, API deploy, re-index, scheduler install, GitHub/Play configuration), and the preflight gate failed on 11 independent requirements.
- The only safe work was read-only verification plus building/validating the rollout harnesses, which is complete.

---

## 7. Resume procedure once authorization exists

1. Supply all 11 items in `docs/ai/PHASE5_AUTHORIZATION_REQUIREMENTS.md` (owner records + secret-manager config; never commit secrets).
2. `node scripts/phase5-rollout-preflight.mjs` must print `authorization: "GRANTED"` and `verdict: "PROCEED"`.
3. Record a production restore point; verify backup health.
4. Freeze merge window and confirm reviewers present (`release:readiness` must be 15/15 after reviewer configuration).
5. Promote/re-timestamp migrations, run the R-6 gate per file, apply in order, and run post-apply RLS/repository checks.
6. Deploy the API on an approved non-GCP target; resolve the canonical HTTPS origin from the platform (never infer); set `VITE_NATIVE_API_ORIGIN` and runtime secrets.
7. Approve and perform the v2-moe re-index; verify retrieval metrics; keep nomic thresholds as rollback.
8. Install the maintenance scheduler with alert routing; confirm lock/exit-code behaviour on the host.
9. Run `node scripts/phase5-production-smoke.mjs` with confirmed origin/session; require `ok:true` and zero failed checks.
10. Monitor errors/latency/resources/backup health for the agreed soak window; if any gate fails, stop and roll back using §5.
11. Complete Play Console submission only after the API and reviewers are live; retain a second reviewer approval.

---

## 8. Final acceptance

| Gate | Verdict |
|---|---|
| Owner authorization evidence | **BLOCKED** (missing) |
| Migration approval + pending set + timestamps | **BLOCKED** |
| API deployment / production origin | **BLOCKED** (and existing target conflicts with no-GCP restriction) |
| Production Supabase/Auth/RLS configuration | **BLOCKED** |
| v2-moe production configuration + re-index | **BLOCKED** |
| Scheduler installation | **BLOCKED** |
| GitHub reviewer / prevent-self-review | **BLOCKED** |
| Play Console prerequisites | **BLOCKED** |
| Production smoke | **NOT EXECUTED** |
| Production monitoring | **NOT APPLICABLE** (no deployment) |
| Rollback | **PARTIAL** — local verification only |
| **Final production acceptance** | **NO-GO / NOT ACCEPTED** |

No production readiness is claimed. No deployment, migration, credential change, paid service, push or production traffic occurred.

---

## 9. Evidence and changed files

| File | Purpose |
|---|---|
| `scripts/phase5-rollout-preflight.mjs` (new) | read-only authorization/safety gate |
| `scripts/phase5-production-smoke.mjs` (new) | guarded, non-mutating smoke harness |
| `docs/ai/PHASE5_PREFLIGHT_RESULTS.json` (new) | preflight STOP evidence (11 blockers) |
| `docs/ai/PHASE5_SMOKE_DRYRUN.json` (new) | dry-run evidence (`safeToRun:false`) |
| `docs/ai/PHASE5_AUTHORIZATION_REQUIREMENTS.md` (new) | required owner authorizations |
| `docs/ai/PHASE5_PRODUCTION_ROLLOUT_REPORT.md` (new) | this report |

Validation for the new tooling: preflight executed and correctly stopped; smoke dry-run executed and correctly refused; lint/build re-run for the added scripts.
