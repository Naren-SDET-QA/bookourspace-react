#!/usr/bin/env node
/**
 * Phase 5 production-rollout authorization & safety preflight.
 *
 * Read-only. It refuses to proceed unless explicit owner authorization exists
 * for every production-mutating gate (migration approval, target confirmation,
 * deployment config, reviewers, Play credentials, reindex/scheduler
 * authorization, backup evidence). It never deploys, migrates, changes
 * credentials or scrapes secrets.
 *
 * Exit codes: 0 = all gates pass (rollout may proceed), 2 = STOP (gate failed).
 * Output: docs/ai/PHASE5_PREFLIGHT_RESULTS.json
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { readPendingMigrations, TARGET_REF, MANIFEST_PATH } from './validate-migration-approval.mjs';

const OUTPUT = 'docs/ai/PHASE5_PREFLIGHT_RESULTS.json';
const AI_PACKAGE = 'docs/ai/pending-migrations/MANIFEST.json';
const APPROVALS = 'docs/release/approvals/R-6-migration-approvals.json';
const checks = [];
const blockers = [];

function add(name, status, detail = {}) {
  checks.push({ name, status, ...detail });
  if (status !== 'PASS') blockers.push(name);
}

function read(file) { return fs.readFileSync(file, 'utf8'); }
function sha256(file) { return createHash('sha256').update(read(file)).digest('hex'); }

function envPresent(names) {
  return names.filter((name) => Boolean(process.env[name]));
}

async function probe(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { method: 'GET', signal: controller.signal, redirect: 'manual' });
    return { reachable: true, status: response.status };
  } catch {
    return { reachable: false };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  // 1. Owner authorization record (R-6) with certifying preflight + recovery.
  let ownerAuthorization = null;
  if (!fs.existsSync(APPROVALS)) {
    add('owner-authorization-record', 'BLOCKED', {
      path: APPROVALS,
      required: 'owner-created per-file approvals with target_ref, APPROVED decisions, certifying preflight PASS and recovery VERIFIED',
    });
  } else {
    try {
      const approvals = JSON.parse(read(APPROVALS));
      ownerAuthorization = {
        targetRef: approvals.target_ref,
        certifyingPreflight: approvals.certifying_preflight?.status,
        recovery: approvals.recovery_verification?.status,
        approvals: Array.isArray(approvals.approvals) ? approvals.approvals.length : 0,
      };
      const valid = approvals.target_ref === TARGET_REF
        && approvals.certifying_preflight?.status === 'PASS'
        && approvals.recovery_verification?.status === 'VERIFIED'
        && (approvals.approvals || []).every((item) => item.decision === 'APPROVED');
      add('owner-authorization-record', valid ? 'PASS' : 'BLOCKED', ownerAuthorization);
    } catch {
      add('owner-authorization-record', 'BLOCKED', { path: APPROVALS, error: 'unreadable approval record' });
    }
  }

  // 2. Migration package: hashes, ordering and gate pending set.
  const packageManifest = JSON.parse(read(AI_PACKAGE));
  const deployed = JSON.parse(read(MANIFEST_PATH));
  const latestVersion = deployed.migrations.map((item) => String(item.file).split('/').pop()).sort().at(-1).slice(0, 14);
  const hashMismatch = packageManifest.migrations.filter((item) => sha256(item.file) !== item.sha256);
  const gatePending = readPendingMigrations().map(String);
  const outsidePending = packageManifest.migrations.filter((item) => !gatePending.some((file) => file.endsWith(item.file.split('/').pop())));
  const needsRetimestamp = packageManifest.migrations.some((item) => item.version <= latestVersion);
  add('migration-hashes', hashMismatch.length === 0 ? 'PASS' : 'FAIL', { mismatches: hashMismatch.map((item) => item.file) });
  add('migration-package-consistent', needsRetimestamp || outsidePending.length > 0 ? 'BLOCKED' : 'PASS', {
    latestAppliedVersion: latestVersion,
    requiresRetimestamp: needsRetimestamp,
    filesOutsideGatePendingSet: outsidePending.map((item) => item.file),
    gatePendingCount: gatePending.length,
  });

  // 3. Deployment target and API origin (no invented hostnames).
  const apiOrigin = process.env.VITE_NATIVE_API_ORIGIN || process.env.BOS_API_ORIGIN || '';
  const originValid = /^https:\/\/[^/\s]+$/.test(apiOrigin) && !/localhost|127\.0\.0\.1/.test(apiOrigin);
  const health = originValid ? await probe(`${apiOrigin}/api/health`) : null;
  add('deployment-api-origin', originValid && health?.reachable && health.status >= 200 && health.status < 300 ? 'PASS' : 'BLOCKED', {
    configured: originValid,
    health,
    ownerAction: 'deploy the API and provide the canonical HTTPS origin (do not invent it)',
  });
  const gcpArtifacts = fs.existsSync('deploy/cloudrun/cloudbuild.yaml');
  add('hosting-target-restriction', gcpArtifacts ? 'BLOCKED' : 'PASS', {
    detail: gcpArtifacts
      ? 'the only existing API deployment artifact targets Google Cloud Run, while the Phase 5 restriction forbids GCP; an approved non-GCP hosting target or an explicit owner exemption is required'
      : 'no conflicting hosting artifact found',
  });

  // 4. Production Supabase identity/configuration (names only).
  const supabaseRequired = ['VITE_SUPABASE_PROJECT_ID', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY', 'BOS_LISTINGS_DATABASE_URL'];
  const missingSupabase = supabaseRequired.filter((name) => !process.env[name]);
  add('production-supabase-config', missingSupabase.length === 0 ? 'PASS' : 'BLOCKED', { missing: missingSupabase });

  // 5. Embedding model availability and re-index authorization.
  const v2Present = (() => {
    try {
      return execFileSync('ollama', ['list'], { encoding: 'utf8' }).includes('nomic-embed-text-v2-moe');
    } catch { return false; }
  })();
  const reindexAuthorized = fs.existsSync('docs/ai/PHASE5_REINDEX_AUTHORIZATION.md');
  add('embedding-model-ready', v2Present && reindexAuthorized ? 'PASS' : 'BLOCKED', {
    modelInstalledLocally: v2Present,
    reindexAuthorizationRecord: reindexAuthorized,
    ownerAction: 'approve the v2-moe switch and production re-index window (document in PHASE5_REINDEX_AUTHORIZATION.md)',
  });

  // 6. Scheduler installation authorization.
  const schedulerAuthorized = fs.existsSync('docs/ai/PHASE5_SCHEDULER_AUTHORIZATION.md');
  add('scheduler-install-authorization', schedulerAuthorized ? 'PASS' : 'BLOCKED', {
    ownerAction: 'document approval of the host + schedule + alert routing in PHASE5_SCHEDULER_AUTHORIZATION.md',
  });

  // 7. GitHub release environment reviewers (read-only).
  let reviewers = { required: 0, preventSelfReview: null };
  try {
    const repo = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' })
      .trim().replace(/.*github\.com[:/]([^/]+\/[^/.]+)(\.git)?$/, '$1');
    const metadata = JSON.parse(execFileSync('gh', ['api', `repos/${repo}/environments/android-release`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    const rule = (metadata.protection_rules || []).find((item) => item.type === 'required_reviewers');
    reviewers = { required: Number(rule?.reviewers?.length || 0), preventSelfReview: rule?.prevent_self_review ?? null };
  } catch { reviewers = { required: 0, preventSelfReview: null, query: 'unavailable' }; }
  add('github-required-reviewers', reviewers.required >= 1 && reviewers.preventSelfReview === true ? 'PASS' : 'BLOCKED', reviewers);

  // 8. Play Console credentials/authorization.
  const playEnv = envPresent(['PLAY_SERVICE_ACCOUNT_JSON', 'GOOGLE_PLAY_SERVICE_ACCOUNT', 'PLAY_CONSOLE_SERVICE_ACCOUNT']);
  add('play-console-authorization', playEnv.length > 0 ? 'PASS' : 'BLOCKED', {
    configuredCredentialNames: playEnv,
    note: 'no Play credentials are available in this environment; do not invent them',
  });

  // 9. Pre-deployment backup evidence and rollback assets.
  const backupEvidence = fs.existsSync('docs/release/approvals/R-6-migration-approvals.json')
    || fs.existsSync('docs/ai/PHASE5_BACKUP_EVIDENCE.md');
  add('backup-evidence', backupEvidence ? 'PASS' : 'BLOCKED', {
    required: 'owner/operator pre-deploy backup record (restore-point timestamp + verification)',
  });
  const rollbackAssets = ['scripts/backup_database.sh', 'scripts/verify_backup_restore.sh', 'supabase/recovery/logical_restore_rehearsal.sh']
    .every((file) => fs.existsSync(file));
  add('rollback-assets', rollbackAssets ? 'PASS' : 'FAIL');

  // 10. Smoke-test credentials (without them production smoke cannot run).
  const smokeCredentials = envPresent(['BOS_SMOKE_ORIGIN', 'BOS_SMOKE_SESSION_TOKEN']);
  add('production-smoke-credentials', smokeCredentials.length === 2 ? 'PASS' : 'BLOCKED', {
    configured: smokeCredentials,
    note: 'smoke tests were intentionally not executed against production',
  });

  const result = {
    generatedAt: new Date().toISOString(),
    startingCommit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    authorization: blockers.length === 0 ? 'GRANTED' : 'NOT_GRANTED',
    verdict: blockers.length === 0 ? 'PROCEED' : 'STOPPED',
    checks,
    blockers,
    productionMutationsPerformed: false,
    ownerAuthorization,
    requiredAuthorizations: [
      'R-6 migration approval record with target_ref, APPROVED decisions, certifying preflight PASS and recovery VERIFIED',
      'explicit confirmation of the production Supabase project identity and migration window',
      'approved API hosting target (the existing artifact is Cloud Run/GCP, excluded by this phase restriction) and canonical HTTPS origin',
      'production Supabase/Auth/Storage/Payment environment configuration via the approved secret manager',
      'v2-moe re-index authorization and scheduler installation authorization records',
      'second GitHub reviewer + prevent-self-review',
      'Play Console service-account credentials and submission authorization',
      'pre-deploy backup/restore-point evidence and smoke-test session credentials',
    ],
  };
  fs.writeFileSync(OUTPUT, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.verdict === 'PROCEED' ? 0 : 2;
}

main().catch((error) => {
  console.log(JSON.stringify({ verdict: 'STOPPED', error: 'PREFLIGHT_FAILED', message: String(error?.message || error) }));
  process.exit(2);
});
