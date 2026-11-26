import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadPolicy,
  loadManifest,
  evaluateClassification,
  assertHostedApplyVersions,
  assertHostedAllowlist,
  assertLocalPrototypeAllowlist,
  assertOwnerAuthorization,
  resolveHostedTarget,
  versionDigest,
} from '../supabase/tests/lib/migration_deployment_policy.mjs';
import { reconcile } from '../supabase/tests/migration_history_reconcile.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROD_REF = 'obkfgxjzlscungkhbyvq';
const AUTH_ENV = 'BOS_MIGRATION_OWNER_AUTHORIZATION';
const REAL_ALLOWLIST = 'supabase/migration-allowlists/hosted-dev-20261122.json';

const code = (expected) => (error) => error?.code === expected;

function synthetic({ versions, localOnly = [], signed = false, retiredRefs = [] }) {
  const policy = {
    schemaVersion: 1,
    targetProfile: 'supabase/backup/react-target.conf',
    hostedTarget: {
      environment: 'production',
      ref: PROD_REF,
      designationRecord: 'B5_OWNER_DECISION_RECORD_20261122.md',
      authorization: signed
        ? { status: 'signed', decisionId: 'DEC-1', envVar: AUTH_ENV }
        : { status: 'unsigned', decisionId: null, envVar: AUTH_ENV },
    },
    localTargets: ['local'],
    localOnly: localOnly.map((version) => ({ version })),
    classification: {
      reviewedVersionDigest: versionDigest(versions),
      hostedEligibleCount: versions.length - localOnly.length,
      localOnlyCount: localOnly.length,
    },
    supersededAllowlists: [],
    retiredRefs,
  };
  const manifest = {
    migrations: versions.map((version, index) => ({
      order: index + 1,
      version,
      name: `migration_${index + 1}`,
      file: `supabase/migrations/${version}_migration_${index + 1}.sql`,
      bytes: 1,
      sha256: 'a'.repeat(64),
    })),
  };
  return { manifest, policy };
}

function allowlistFor(policy, versions, overrides = {}) {
  return {
    target: { kind: 'production', ref: policy.hostedTarget.ref },
    alreadyApplied: [],
    apply: versions.map((version) => ({ version })),
    excluded: [],
    noop: [],
    ...overrides,
  };
}

test('repository classification keeps the local-only remediation out of the hosted set', () => {
  const policy = loadPolicy(REPO_ROOT);
  const manifest = loadManifest(REPO_ROOT);
  const classified = evaluateClassification({ manifest, policy, enforceReviewedSet: true });

  assert.deepEqual(classified.localOnlyVersions, ['20261125180000']);
  assert.equal(classified.hostedVersions.includes('20261125180000'), false);
  assert.equal(classified.hostedVersions.length, manifest.migrations.length - 1);
  assert.equal(classified.hostedVersions.length, policy.classification.hostedEligibleCount);
  assert.equal(classified.localOnlyVersions.length, policy.classification.localOnlyCount);
});

test('a local-only migration is rejected from a hosted apply set', () => {
  const policy = loadPolicy(REPO_ROOT);
  const manifest = loadManifest(REPO_ROOT);
  const classified = evaluateClassification({ manifest, policy, enforceReviewedSet: true });

  assert.throws(
    () => assertHostedApplyVersions({ versions: ['20261125180000'], classified }),
    code('MIGRATION_POLICY_LOCAL_ONLY_IN_HOSTED_SET'),
  );
});

test('an approved hosted migration is accepted only when every gate passes', () => {
  const { manifest, policy } = synthetic({
    versions: ['20260101000000', '20260102000000'],
    signed: true,
  });
  const classified = evaluateClassification({ manifest, policy, enforceReviewedSet: true });
  const env = { [AUTH_ENV]: `${policy.hostedTarget.ref}:DEC-1` };

  assert.doesNotThrow(() => assertOwnerAuthorization({ policy, env }));
  const result = assertHostedAllowlist({
    allowlist: allowlistFor(policy, ['20260101000000', '20260102000000']),
    allowlistPath: 'supabase/migration-allowlists/production-approved.json',
    classified,
    policy,
    env,
    repoRoot: REPO_ROOT,
  });
  assert.deepEqual(result.applyVersions, ['20260101000000', '20260102000000']);
});

test('the stale hosted-dev allowlist cannot authorize a hosted apply', () => {
  const policy = loadPolicy(REPO_ROOT);
  const manifest = loadManifest(REPO_ROOT);
  const classified = evaluateClassification({ manifest, policy, enforceReviewedSet: true });
  const allowlist = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, REAL_ALLOWLIST), 'utf8'));

  assert.throws(
    () =>
      assertHostedAllowlist({
        allowlist,
        allowlistPath: REAL_ALLOWLIST,
        classified,
        policy,
        env: { [AUTH_ENV]: `${PROD_REF}:DEC-1` },
        repoRoot: REPO_ROOT,
      }),
    code('MIGRATION_POLICY_STALE_ALLOWLIST'),
  );

  // It remains usable as a loopback prototype input, but only after the policy
  // has explicitly recorded it as superseded.
  const prototype = assertLocalPrototypeAllowlist({
    allowlist,
    allowlistPath: REAL_ALLOWLIST,
    classified,
    policy,
    repoRoot: REPO_ROOT,
  });
  assert.equal(prototype.governance.superseded, true);
  assert.match(prototype.warning, /local loopback prototype input/);
});

test('a missing owner authorization fact is rejected', () => {
  const { manifest, policy } = synthetic({
    versions: ['20260101000000', '20260102000000'],
    signed: true,
  });
  const classified = evaluateClassification({ manifest, policy, enforceReviewedSet: true });

  assert.throws(() => assertOwnerAuthorization({ policy, env: {} }), code('MIGRATION_POLICY_OWNER_AUTHORIZATION_MISSING'));
  assert.throws(
    () =>
      assertHostedAllowlist({
        allowlist: allowlistFor(policy, ['20260101000000', '20260102000000']),
        allowlistPath: 'supabase/migration-allowlists/production-approved.json',
        classified,
        policy,
        env: {},
        repoRoot: REPO_ROOT,
      }),
    code('MIGRATION_POLICY_OWNER_AUTHORIZATION_MISSING'),
  );
});

test('an unsigned Production designation cannot authorize hosted execution', () => {
  const { policy } = synthetic({ versions: ['20260101000000'], signed: false });
  assert.throws(
    () => assertOwnerAuthorization({ policy, env: { [AUTH_ENV]: `${PROD_REF}:DEC-1` } }),
    code('MIGRATION_POLICY_OWNER_AUTHORIZATION_UNSIGNED'),
  );
  const repositoryPolicy = loadPolicy(REPO_ROOT);
  assert.throws(
    () => assertOwnerAuthorization({ policy: repositoryPolicy, env: { [AUTH_ENV]: `${PROD_REF}:DEC-1` } }),
    code('MIGRATION_POLICY_OWNER_AUTHORIZATION_UNSIGNED'),
  );
});

test('manifest and allowlist disagreement is rejected', () => {
  const { manifest, policy } = synthetic({
    versions: ['20260101000000', '20260102000000'],
    signed: true,
  });
  const classified = evaluateClassification({ manifest, policy, enforceReviewedSet: true });
  const env = { [AUTH_ENV]: `${PROD_REF}:DEC-1` };

  assert.throws(
    () =>
      assertHostedAllowlist({
        allowlist: allowlistFor(policy, ['20260101000000']),
        allowlistPath: 'supabase/migration-allowlists/production-approved.json',
        classified,
        policy,
        env,
        repoRoot: REPO_ROOT,
      }),
    code('MIGRATION_POLICY_MANIFEST_ALLOWLIST_DISAGREEMENT'),
  );

  assert.throws(
    () =>
      assertHostedAllowlist({
        allowlist: allowlistFor(policy, ['20260101000000', '20260102000000', '20260103000000']),
        allowlistPath: 'supabase/migration-allowlists/production-approved.json',
        classified,
        policy,
        env,
        repoRoot: REPO_ROOT,
      }),
    (error) =>
      error?.code === 'MIGRATION_POLICY_UNCLASSIFIED_MIGRATION' ||
      error?.code === 'MIGRATION_POLICY_MANIFEST_ALLOWLIST_DISAGREEMENT',
  );
});

test('an unknown migration classification is rejected', () => {
  const { manifest, policy } = synthetic({ versions: ['20260101000000', '20260102000000'] });
  const tampered = {
    ...manifest,
    migrations: [
      ...manifest.migrations,
      { order: 3, version: '20260103000000', name: 'unreviewed', file: 'supabase/migrations/20260103000000_unreviewed.sql' },
    ],
  };
  assert.throws(
    () => evaluateClassification({ manifest: tampered, policy, enforceReviewedSet: true }),
    code('MIGRATION_POLICY_UNCLASSIFIED_MIGRATION'),
  );

  const orphanPolicy = {
    ...policy,
    localOnly: [{ version: '20260109000000' }],
    classification: {
      reviewedVersionDigest: versionDigest(['20260101000000', '20260102000000']),
      hostedEligibleCount: 1,
      localOnlyCount: 1,
    },
  };
  assert.throws(
    () => evaluateClassification({ manifest, policy: orphanPolicy, enforceReviewedSet: true }),
    code('MIGRATION_POLICY_UNKNOWN_MIGRATION'),
  );
});

test('an unknown or retired target is rejected with no Production fallback', () => {
  const policy = loadPolicy(REPO_ROOT);

  assert.throws(() => resolveHostedTarget({ ref: null, policy }), code('MIGRATION_POLICY_UNKNOWN_TARGET'));
  assert.throws(() => resolveHostedTarget({ ref: '', policy }), code('MIGRATION_POLICY_UNKNOWN_TARGET'));
  assert.throws(() => resolveHostedTarget({ ref: 'zzzzzzzzzzzzzzzzzzzz', policy }), code('MIGRATION_POLICY_UNKNOWN_TARGET'));
  assert.throws(
    () => resolveHostedTarget({ ref: policy.retiredRefs[0], policy }),
    code('MIGRATION_POLICY_RETIRED_TARGET'),
  );
  assert.equal(resolveHostedTarget({ ref: policy.hostedTarget.ref, policy }).kind, 'production');
  assert.equal(resolveHostedTarget({ ref: 'local', policy }).kind, 'local');
});

test('hosted history reconciliation never counts a local-only migration as pending', () => {
  const { manifest } = synthetic({
    versions: ['20260101000000', '20260102000000', '20260103000000'],
    localOnly: ['20260103000000'],
  });

  const fullyApplied = reconcile(manifest, ['20260101000000', '20260102000000'], {
    localOnlyVersions: ['20260103000000'],
  });
  assert.equal(fullyApplied.ok, true);
  assert.equal(fullyApplied.pendingCount, 0);
  assert.equal(fullyApplied.nextVersion, null);

  const leaked = reconcile(manifest, ['20260101000000', '20260102000000', '20260103000000'], {
    localOnlyVersions: ['20260103000000'],
  });
  assert.equal(leaked.ok, false);
  assert.deepEqual(leaked.localOnlyOnRemote, ['20260103000000']);
});
