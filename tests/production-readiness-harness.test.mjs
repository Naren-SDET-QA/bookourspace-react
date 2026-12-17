import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function run(script, env = {}) {
  return spawnSync('bash', [script], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

test('pending production migrations validate locally without connecting', () => {
  const result = run('supabase/tests/validate_pending_production_migrations.sh');
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /PASS: pending migrations/);
});

test('Cloud Run substitution validator refuses placeholders and development refs', () => {
  const missing = run('deploy/cloudrun/validate-apply-substitutions.sh', {
    SUPABASE_PROJECT_ID: '',
    APP_URL: '',
    SUPABASE_PUBLISHABLE_KEY: '',
  });
  assert.equal(missing.status, 2);

  const legacyDevelopment = run('deploy/cloudrun/validate-apply-substitutions.sh', {
    SUPABASE_PROJECT_ID: 'ezrxykyocgbolpaebnqx',
    APP_URL: 'https://example.invalid',
    SUPABASE_PUBLISHABLE_KEY: 'pub',
  });
  assert.equal(legacyDevelopment.status, 2);
  assert.match(legacyDevelopment.stderr, /development project|placeholder/i);

  const placeholder = run('deploy/cloudrun/validate-apply-substitutions.sh', {
    SUPABASE_PROJECT_ID: 'REPLACE_WITH_PRODUCTION_SUPABASE_PROJECT_REF',
    APP_URL: 'https://example.invalid',
    SUPABASE_PUBLISHABLE_KEY: 'pub',
  });
  assert.equal(placeholder.status, 2);
});

test('Cloud Run apply wrapper never deploys without matching owner approval', () => {
  const result = run('deploy/cloudrun/apply-service.sh', {
    SUPABASE_PROJECT_ID: 'abcdabcdabcdabcdabcd',
    APP_URL: 'https://api.example.invalid',
    SUPABASE_PUBLISHABLE_KEY: 'pub',
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Apply not authorized/);
});

test('production installer refuses an unset or development project ref', () => {
  const unset = run('supabase/install_production_migrations.sh', {
    BOS_PRODUCTION_SUPABASE_PROJECT_ID: '',
  });
  assert.equal(unset.status, 2);
  assert.match(unset.stderr, /unset/);

  const mumbai = run('supabase/install_production_migrations.sh', {
    BOS_PRODUCTION_SUPABASE_PROJECT_ID: 'obkfgxjzlscungkhbyvq',
  });
  assert.equal(mumbai.status, 2);
  assert.match(mumbai.stderr, /Owner must approve backup then apply against obkfgxjzlscungkhbyvq/);
  assert.doesNotMatch(mumbai.stderr, /Refusing a retired or placeholder project/);

  const legacy = run('supabase/install_production_migrations.sh', {
    BOS_PRODUCTION_SUPABASE_PROJECT_ID: 'ezrxykyocgbolpaebnqx',
  });
  assert.equal(legacy.status, 2);
  assert.match(legacy.stderr, /retired or placeholder/);
});

test('production installer preflight covers every authoritative pending migration', () => {
  const installer = fs.readFileSync(path.join(root, 'supabase/install_production_migrations.sh'), 'utf8');
  const pending = [
    '20261129100000_application_session_revocations.sql',
    '20261130120000_advertisement_campaigns.sql',
    '20261201000000_pin_catalog_function_search_paths.sql',
    '20261203050000_gate_public_stay_quote_and_calendar.sql',
    '20261203120000_pin_business_helper_search_paths.sql',
    '20261204120000_ad_public_projection_security_invoker.sql',
    '20261205123000_stay_confirmation_grants_forward.sql',
    '20261205124500_stay_confirm_booking_revoke_authenticated.sql',
    '20261205140000_authenticated_rpc_search_path_conformance.sql',
    '20261206120000_guard_booking_money_columns.sql',
    '20261206130000_pg_partial_refund_settlement.sql',
    '20261206140000_bound_refund_and_claim_amounts.sql',
    '20261213090000_bind_stay_property_listing_ownership.sql',
    '20261214120000_service_booking_transition_rpc.sql',
    '20261214130000_legacy_payment_ledger_rpc.sql',
  ];
  for (const filename of pending) {
    assert.match(installer, new RegExp(filename.replaceAll('.', '\\.'), 'u'), `installer must preflight ${filename}`);
  }
  assert.equal(
    (installer.match(/supabase\/migrations\/2026\d+_[^\s]+\.sql/g) || []).length,
    pending.length,
    'production installer must not preflight a stale subset or duplicate a pending migration',
  );
});

test('hosted migration apply requires canonical per-migration approvals before connection', () => {
  const installer = fs.readFileSync(path.join(root, 'supabase/install_mumbai_migrations.sh'), 'utf8');
  const approvalGuard = installer.indexOf('scripts/validate-migration-approvals.mjs');
  const connectionGuard = installer.indexOf('DATABASE_URL=');
  assert.ok(approvalGuard >= 0, 'Mumbai installer must invoke the canonical migration-approval validator');
  assert.ok(connectionGuard > approvalGuard, 'approval validation must precede database URL handling');
  assert.match(installer, /per-migration R-6 approvals are incomplete or stale/);
});

test('Cloud Run and Docker probes use process liveness, not PostgreSQL readiness', () => {
  const yaml = fs.readFileSync(path.join(root, 'deploy/cloudrun/service.yaml'), 'utf8');
  assert.match(yaml, /startupProbe:[\s\S]*path: \/health\/live/);
  assert.match(yaml, /livenessProbe:[\s\S]*path: \/health\/live/);
  assert.doesNotMatch(yaml, /startupProbe:[\s\S]*path: \/api\/health/);
  assert.doesNotMatch(yaml, /livenessProbe:[\s\S]*path: \/api\/live/);

  const dockerfile = fs.readFileSync(path.join(root, 'deploy/cloudrun/Dockerfile'), 'utf8');
  assert.match(dockerfile, /HEALTHCHECK[\s\S]*\/health\/live/);
  assert.doesNotMatch(dockerfile, /HEALTHCHECK[\s\S]*\/api\/live/);
  assert.match(dockerfile, /VITE_BOS_LOCAL_DEV_AUTH=0/);
});

test('hosted RLS harness opens no connection without approval', () => {
  const result = run('supabase/tests/run_hosted_rls_two_account.sh');
  assert.equal(result.status, 2);
  assert.match(result.stderr, /No hosted connection was opened/);
});
