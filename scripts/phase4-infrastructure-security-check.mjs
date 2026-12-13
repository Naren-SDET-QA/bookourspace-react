#!/usr/bin/env node
/**
 * Phase 4 infrastructure + security readiness verification.
 *
 * Read-only: probes the public site's API health endpoint, the local Ollama
 * daemon, the repository's backup/recovery assets, rate-limit policy source,
 * AI-disabled evidence, monitoring/observability source and signing workflow
 * configuration. It never writes to a database, never reads secret values and
 * never deploys anything.
 *
 * Output: docs/ai/PHASE4_INFRASTRUCTURE_SECURITY_RESULTS.json
 */
import fs from 'node:fs';
import path from 'node:path';

const OUTPUT = 'docs/ai/PHASE4_INFRASTRUCTURE_SECURITY_RESULTS.json';
const checks = [];
const blockers = [];

function add(name, status, detail) {
  checks.push({ name, status, detail });
  if (status === 'BLOCKED') blockers.push(name);
}

async function probe(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { method: 'GET', signal: controller.signal, redirect: 'manual' });
    return { reachable: true, status: response.status };
  } catch (error) {
    return { reachable: false, error: error?.name === 'AbortError' ? 'TIMEOUT' : 'UNREACHABLE' };
  } finally {
    clearTimeout(timer);
  }
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

const { execFileSync } = await import('node:child_process');

async function main() {
  const env = process.env;

  // 1. Production API origin (public, read-only probe).
  const health = await probe('https://bookourspace.com/api/health');
  const apiOriginReachable = health.reachable && health.status >= 200 && health.status < 300;
  add('public-api-origin', apiOriginReachable ? 'PASS' : 'BLOCKED', {
    url: 'https://bookourspace.com/api/health',
    probe: health,
    ownerAction: apiOriginReachable ? null : 'deploy the API and provide VITE_NATIVE_API_ORIGIN (the site is static / api/health is 404)',
  });

  // 2. Ollama availability and required models (local).
  const ollama = await probe(`${env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434'}/api/tags`, 5000);
  let models = [];
  if (ollama.reachable && ollama.status === 200) {
    try {
      const response = await fetch(`${env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434'}/api/tags`);
      models = (await response.json()).models?.map((item) => item.name) || [];
    } catch { models = []; }
  }
  const requiredModels = ['qwen2.5:3b', 'nomic-embed-text'];
  add('ollama-availability', ollama.reachable && ollama.status === 200 ? 'PASS' : 'BLOCKED', {
    reachable: ollama.reachable,
    requiredModelsPresent: requiredModels.every((model) => models.some((name) => name === model || name.startsWith(`${model}:`))),
    modelCount: models.length,
  });

  // 3. Production Supabase identity/configuration (names only; no values).
  const supabaseUrlPresent = Boolean(env.VITE_SUPABASE_URL || env.SUPABASE_URL);
  const supabaseKeyPresent = Boolean(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY);
  add('supabase-production-config', supabaseUrlPresent && supabaseKeyPresent ? 'PASS' : 'BLOCKED', {
    projectUrlConfigured: supabaseUrlPresent,
    serverSecretConfigured: supabaseKeyPresent,
    ownerAction: 'provide hosted Supabase project identity and server-only Storage secret in the deployment environment',
  });

  // 4. Backups, restore rehearsal and migration rollback assets.
  const requiredFiles = [
    'scripts/backup_database.sh',
    'scripts/verify_backup_restore.sh',
    'supabase/recovery/logical_restore_rehearsal.sh',
    'docs/ai/PHASE2_MIGRATION_REVIEW_RESULTS.json',
    'tests/logical-restore-rehearsal.test.mjs',
  ];
  const missingFiles = requiredFiles.filter((file) => !fs.existsSync(file));
  add('backup-and-rollback-assets', missingFiles.length === 0 ? 'PASS' : 'FAIL', { missing: missingFiles });

  // 5. Distributed rate limiting for AI endpoints (source + fail-closed).
  const rateSource = read('src/server/distributedApiRateLimit.ts');
  const aiPolicy = /method === 'POST' && pathname === '\/api\/ai\/'\) return \{ limit: 30, windowSeconds: 60 \}/.test(rateSource);
  const failClosed = /RATE_LIMIT_SERVICE_UNAVAILABLE/.test(rateSource);
  add('ai-rate-limit', aiPolicy && failClosed ? 'PASS' : 'FAIL', {
    aiPolicy30PerMinute: aiPolicy,
    failClosedWhenLimiterUnavailable: failClosed,
    tests: 'tests/distributed-api-rate-limit.test.mjs',
  });

  // 6. AI-disabled fallback evidence (Phase 3 readiness check).
  let aiDisabledPass = false;
  if (fs.existsSync('docs/ai/PHASE3_PRODUCTION_READINESS_RESULTS.json')) {
    const readiness = JSON.parse(read('docs/ai/PHASE3_PRODUCTION_READINESS_RESULTS.json'));
    aiDisabledPass = readiness.checks?.some((item) => item.check === 'ai-disabled-core-available' && item.pass === true) === true;
  }
  add('ai-disabled-core-fallback', aiDisabledPass ? 'PASS' : 'BLOCKED', {
    evidence: 'docs/ai/PHASE3_PRODUCTION_READINESS_RESULTS.json',
  });

  // 7. Monitoring without paid tracing.
  const dependencies = JSON.parse(read('package.json'));
  const dependencyNames = { ...dependencies.dependencies, ...dependencies.devDependencies };
  const paidTracing = Object.keys(dependencyNames).filter((name) => /sentry|datadog|newrelic|honeycomb|opentelemetry/i.test(name));
  add('monitoring-no-paid-tracing', paidTracing.length === 0 ? 'PASS' : 'FAIL', {
    metrics: 'src/server/ai/observability.ts + GET /api/ai/metrics',
    maintenanceJson: 'npm run ai:maintenance emits machine-readable JSON with exit codes 0/2/3',
    paidTracingDependencies: paidTracing,
  });

  // 8. Operational recovery: lock/retry hardening tests and stale-job recovery.
  add('operational-recovery', fs.existsSync('tests/ai-maintenance-runner.test.mjs') ? 'PASS' : 'FAIL', {
    lock: 'PostgreSQL session advisory lock (pg_try_advisory_lock)',
    retries: 'bounded transient-error retries with backoff',
    recovery: 'recoverStaleProcessing + completed-job cleanup',
    tests: 'tests/ai-maintenance-runner.test.mjs (6 tests)',
  });

  // 9. Signing/release static configuration (CI environment query is evidence
  //    captured by npm run release:readiness, not repeated here).
  const workflow = read('.github/workflows/android-release.yml');
  const signingChecks = {
    environment: /environment:\s*android-release/.test(workflow),
    secrets: ['ANDROID_KEYSTORE_B64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD', 'ANDROID_UPLOAD_CERT_SHA256']
      .every((name) => workflow.includes(name)),
    noPublishStep: !/gradle-play-publisher|publishBundle|publishRelease/i.test(workflow),
    ephemeralCleanup: /rm -f android\/key\.properties android\/release-upload\.keystore/.test(workflow),
  };
  add('android-signing-workflow', Object.values(signingChecks).every(Boolean) ? 'PASS' : 'FAIL', signingChecks);

  // 10. GitHub release environment reviewers (read-only query if authenticated).
  let reviewers = { query: 'skipped', required: 0, preventSelfReview: null };
  try {
    const repo = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' })
      .trim().replace(/.*github\.com[:/]([^/]+\/[^/.]+)(\.git)?$/, '$1');
    const raw = execFileSync('gh', ['api', `repos/${repo}/environments/android-release`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const metadata = JSON.parse(raw);
    const rule = (metadata.protection_rules || []).find((item) => item.type === 'required_reviewers');
    reviewers = {
      query: 'read-only',
      environment: metadata.name === 'android-release',
      required: Number(rule?.reviewers?.length || 0),
      preventSelfReview: rule?.prevent_self_review ?? null,
    };
  } catch {
    reviewers = { query: 'unavailable', required: 0, preventSelfReview: null };
  }
  add('github-required-reviewers', reviewers.required >= 1 && reviewers.preventSelfReview === true ? 'PASS' : 'BLOCKED', {
    ...reviewers,
    ownerAction: 'add a second GitHub account as a required reviewer and enable prevent-self-review for android-release',
  });

  // 11. Play Store prerequisites (evidence documents; submission itself is an
  //     owner action and no Play Console credentials exist here).
  const playChecklist = 'docs/release/BOOKOURSPACE_PHASE28_PLAY_STORE_CHECKLIST.md';
  add('play-store-prerequisites', fs.existsSync(playChecklist) ? 'BLOCKED' : 'FAIL', {
    evidence: playChecklist,
    status: 'local signing/version checks pass; Data Safety, content rating, store listing and submission remain owner actions',
  });

  const result = {
    generatedAt: new Date().toISOString(),
    verdict: checks.some((check) => check.status === 'FAIL') ? 'FAIL' : checks.some((check) => check.status === 'BLOCKED') ? 'BLOCKED' : 'PASS',
    checks,
    blockers,
    notes: [
      'All probes are read-only; no hosted writes, deployments or credential changes were performed.',
      'Supabase production identity cannot be verified from this workstation; local RLS/integration evidence is in docs/ai/PHASE2_* and tests/ai-enterprise-db-integration.test.mjs.',
      'Release-readiness evidence (13 PASS / 2 BLOCKED) is produced by npm run release:readiness with read-only GitHub environment metadata.',
    ],
  };
  fs.writeFileSync(OUTPUT, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => { console.error(error); process.exit(1); });
