/**
 * Migration deployment eligibility.
 *
 * The global manifest is a reviewed inventory, not an authorization to apply
 * every file to every target. This module is the single decision point for:
 *
 *   - which manifest migrations are hosted-eligible and which are local-only;
 *   - whether a target is the recorded Production project, the local target, or
 *     unknown (unknown is always refused; there is no implicit fallback);
 *   - whether the Production designation is signed and the owner authorization
 *     fact is present;
 *   - whether an allowlist may authorize a hosted apply or is only a stale /
 *     local-prototype artefact.
 *
 * Every failure is a MigrationPolicyError with a stable code so shell callers
 * and tests can assert the exact refusal without matching free-form prose.
 *
 * Nothing here connects to a database, reads a credential or writes a file.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_POLICY_PATH = 'supabase/migration-deployment-policy.json';
export const DEFAULT_MANIFEST_PATH = 'supabase/MIGRATION_MANIFEST.json';

export class MigrationPolicyError extends Error {
  constructor(code, message, detail = {}) {
    super(message);
    this.name = 'MigrationPolicyError';
    this.code = code;
    this.detail = detail;
  }
}

function refuse(code, message, detail = {}) {
  throw new MigrationPolicyError(code, message, detail);
}

export function versionDigest(versions) {
  return createHash('sha256').update(versions.join('\n')).digest('hex');
}

function resolveFrom(repoRoot, candidate) {
  return path.isAbsolute(candidate) ? candidate : path.resolve(repoRoot, candidate);
}

function readTargetProfile(repoRoot, profileRel) {
  const profilePath = resolveFrom(repoRoot, profileRel);
  if (!fs.existsSync(profilePath)) {
    refuse('MIGRATION_POLICY_TARGET_PROFILE_MISSING', `tracked target profile is missing: ${profileRel}`);
  }
  const values = {};
  for (const line of fs.readFileSync(profilePath, 'utf8').split('\n')) {
    const stripped = line.trim();
    if (!stripped || stripped.startsWith('#') || !stripped.includes('=')) continue;
    const index = stripped.indexOf('=');
    values[stripped.slice(0, index).trim()] = stripped.slice(index + 1).trim();
  }
  return values;
}

/**
 * Load the policy and cross-check it against the tracked target profile. The
 * profile stays the source of truth for the approved Production reference and
 * the retired references; a policy that disagrees is refused rather than
 * silently preferred.
 */
export function loadPolicy(repoRoot = process.cwd(), policyPath = DEFAULT_POLICY_PATH) {
  const absolute = resolveFrom(repoRoot, policyPath);
  if (!fs.existsSync(absolute)) {
    refuse('MIGRATION_POLICY_MISSING', `migration deployment policy is missing: ${policyPath}`);
  }
  let policy;
  try {
    policy = JSON.parse(fs.readFileSync(absolute, 'utf8'));
  } catch (error) {
    refuse('MIGRATION_POLICY_INVALID', `migration deployment policy is not valid JSON: ${error.message}`);
  }
  if (!policy || policy.schemaVersion !== 1 || !policy.hostedTarget || !policy.hostedTarget.ref) {
    refuse('MIGRATION_POLICY_INVALID', 'migration deployment policy is missing schemaVersion 1 or hostedTarget.ref');
  }
  const profile = readTargetProfile(repoRoot, policy.targetProfile || 'supabase/backup/react-target.conf');
  if (profile.BOS_APPROVED_REF !== policy.hostedTarget.ref) {
    refuse(
      'MIGRATION_POLICY_TARGET_MISMATCH',
      `policy Production reference ${policy.hostedTarget.ref} does not match the tracked target profile ${profile.BOS_APPROVED_REF ?? '(missing)'}`,
    );
  }
  policy.retiredRefs = String(profile.BOS_REJECTED_REFS || '').split(/\s+/).filter(Boolean);
  policy.targetProfileRef = profile.BOS_APPROVED_REF;
  return policy;
}

export function loadManifest(repoRoot = process.cwd(), manifestPath = DEFAULT_MANIFEST_PATH) {
  const absolute = resolveFrom(repoRoot, manifestPath);
  if (!fs.existsSync(absolute)) {
    refuse('MIGRATION_POLICY_MANIFEST_INVALID', `migration manifest is missing: ${manifestPath}`);
  }
  try {
    return JSON.parse(fs.readFileSync(absolute, 'utf8'));
  } catch (error) {
    refuse('MIGRATION_POLICY_MANIFEST_INVALID', `migration manifest is not valid JSON: ${error.message}`);
  }
}

/**
 * Classify every manifest migration.
 *
 * `enforceReviewedSet` is true for the repository manifest: the reviewed version
 * digest, hosted count and local-only count must all match, so adding, removing
 * or reordering a migration without an explicit reclassification is refused.
 * Explicit non-repository manifests (test fixtures) may disable only the digest
 * pin; they still cannot smuggle a local-only version into a hosted set.
 */
export function evaluateClassification({ manifest, policy, enforceReviewedSet = true }) {
  if (!manifest || !Array.isArray(manifest.migrations) || manifest.migrations.length === 0) {
    refuse('MIGRATION_POLICY_MANIFEST_INVALID', 'manifest has no migrations array');
  }
  const seen = new Set();
  for (const migration of manifest.migrations) {
    const version = String(migration?.version ?? '');
    if (!/^\d{14}$/.test(version)) {
      refuse('MIGRATION_POLICY_MANIFEST_INVALID', `manifest version is not 14 digits: ${version || '(empty)'}`);
    }
    if (seen.has(version)) {
      refuse('MIGRATION_POLICY_MANIFEST_INVALID', `manifest lists duplicate version ${version}`);
    }
    seen.add(version);
  }

  const localEntries = Array.isArray(policy?.localOnly) ? policy.localOnly : null;
  if (!localEntries) {
    refuse('MIGRATION_POLICY_INVALID', 'policy is missing the explicit localOnly classification list');
  }
  const localOnlyVersions = [];
  for (const entry of localEntries) {
    const version = String(entry?.version ?? '');
    if (!/^\d{14}$/.test(version)) {
      refuse('MIGRATION_POLICY_INVALID', `localOnly entry has no valid 14-digit version: ${version || '(empty)'}`);
    }
    if (localOnlyVersions.includes(version)) {
      refuse('MIGRATION_POLICY_INVALID', `localOnly lists ${version} twice`);
    }
    if (!seen.has(version)) {
      if (enforceReviewedSet) {
        refuse(
          'MIGRATION_POLICY_UNKNOWN_MIGRATION',
          `policy classifies ${version} as local-only but the migration is not in the manifest`,
        );
      }
      // Explicit fixture manifests are not the repository inventory; a policy
      // entry for a migration they do not contain is simply not applicable.
      continue;
    }
    localOnlyVersions.push(version);
  }

  const manifestVersions = manifest.migrations.map((migration) => migration.version);

  if (enforceReviewedSet) {
    const classification = policy?.classification || {};
    if (!classification.reviewedVersionDigest) {
      refuse('MIGRATION_POLICY_INVALID', 'policy is missing classification.reviewedVersionDigest');
    }
    const actualDigest = versionDigest(manifestVersions);
    if (actualDigest !== classification.reviewedVersionDigest) {
      refuse(
        'MIGRATION_POLICY_UNCLASSIFIED_MIGRATION',
        'the manifest version set has changed since the reviewed classification; classify every migration before any hosted plan',
        { expectedDigest: classification.reviewedVersionDigest, actualDigest },
      );
    }
    const expectedHosted = manifestVersions.length - localOnlyVersions.length;
    if (Number(classification.hostedEligibleCount) !== expectedHosted) {
      refuse(
        'MIGRATION_POLICY_INVALID',
        `policy hostedEligibleCount ${classification.hostedEligibleCount} does not match the classified manifest (${expectedHosted})`,
      );
    }
    if (Number(classification.localOnlyCount) !== localOnlyVersions.length) {
      refuse(
        'MIGRATION_POLICY_INVALID',
        `policy localOnlyCount ${classification.localOnlyCount} does not match the localOnly list (${localOnlyVersions.length})`,
      );
    }
  }

  const localSet = new Set(localOnlyVersions);
  const hosted = manifest.migrations.filter((migration) => !localSet.has(migration.version));
  const localOnly = manifest.migrations.filter((migration) => localSet.has(migration.version));
  return {
    manifestVersions,
    hostedVersions: hosted.map((migration) => migration.version),
    localOnlyVersions,
    hosted,
    localOnly,
  };
}

/**
 * Refuse any hosted apply set that contains a local-only migration, a version
 * the classification does not know, or a duplicate.
 */
export function assertHostedApplyVersions({ versions, classified }) {
  const list = Array.isArray(versions) ? versions.map(String) : [];
  const duplicates = list.filter((version, index) => list.indexOf(version) !== index);
  if (duplicates.length) {
    refuse('MIGRATION_POLICY_APPLY_SET_INVALID', `hosted apply set lists duplicate version(s): ${[...new Set(duplicates)].join(', ')}`);
  }
  const localSet = new Set(classified.localOnlyVersions);
  const hostedSet = new Set(classified.hostedVersions);
  const localOnly = list.filter((version) => localSet.has(version));
  if (localOnly.length) {
    refuse(
      'MIGRATION_POLICY_LOCAL_ONLY_IN_HOSTED_SET',
      `local-only migration(s) cannot enter a hosted apply set: ${localOnly.join(', ')}`,
      { versions: localOnly },
    );
  }
  const unknown = list.filter((version) => !hostedSet.has(version) && !localSet.has(version));
  if (unknown.length) {
    refuse(
      'MIGRATION_POLICY_UNCLASSIFIED_MIGRATION',
      `unclassified migration(s) in the apply set: ${unknown.join(', ')}`,
      { versions: unknown },
    );
  }
  return { hosted: list.filter((version) => hostedSet.has(version)), localOnlyExcluded: [...localSet] };
}

/**
 * Resolve a target. Only the recorded Production reference or the local target
 * is known. An empty reference is unknown, never Production.
 */
export function resolveHostedTarget({ ref, policy }) {
  if (!policy?.hostedTarget?.ref) {
    refuse('MIGRATION_POLICY_INVALID', 'policy has no hostedTarget.ref');
  }
  if (!ref) {
    refuse('MIGRATION_POLICY_UNKNOWN_TARGET', 'no migration target supplied; there is no implicit Production fallback');
  }
  if ((policy.localTargets || []).includes(ref) || ref === 'local') {
    return { kind: 'local', ref: 'local', environment: 'local' };
  }
  if (ref === policy.hostedTarget.ref) {
    return { kind: 'production', ...policy.hostedTarget };
  }
  if ((policy.retiredRefs || []).includes(ref)) {
    refuse('MIGRATION_POLICY_RETIRED_TARGET', `migration target ${ref} is a retired project and is never a valid target`);
  }
  refuse(
    'MIGRATION_POLICY_UNKNOWN_TARGET',
    `unknown migration target ${ref}; only ${policy.hostedTarget.ref} (Production) or the local target is accepted`,
  );
}

/**
 * The Production designation must be signed in the policy and accompanied by
 * the exact owner authorization fact. An unsigned record blocks execution.
 */
export function assertOwnerAuthorization({ policy, env = process.env }) {
  const authorization = policy?.hostedTarget?.authorization || {};
  const envVar = authorization.envVar || 'BOS_MIGRATION_OWNER_AUTHORIZATION';
  if (authorization.status !== 'signed' || !authorization.decisionId) {
    refuse(
      'MIGRATION_POLICY_OWNER_AUTHORIZATION_UNSIGNED',
      `the Production designation recorded in ${policy?.hostedTarget?.designationRecord || 'the owner decision record'} is unsigned; hosted execution is blocked`,
      { status: authorization.status || 'missing', envVar },
    );
  }
  const supplied = env[envVar];
  if (!supplied) {
    refuse(
      'MIGRATION_POLICY_OWNER_AUTHORIZATION_MISSING',
      `${envVar} is required for hosted execution; no authorization fact was supplied`,
      { envVar },
    );
  }
  const expected = `${policy.hostedTarget.ref}:${authorization.decisionId}`;
  if (supplied !== expected) {
    refuse(
      'MIGRATION_POLICY_OWNER_AUTHORIZATION_MISMATCH',
      `${envVar} does not match the signed decision recorded in the policy`,
      { envVar },
    );
  }
  return { decisionId: authorization.decisionId, envVar };
}

function normaliseRelative(repoRoot, candidate) {
  const absolute = resolveFrom(repoRoot, String(candidate ?? ''));
  return path.relative(repoRoot, absolute).split(path.sep).join('/');
}

export function allowlistGovernance({ allowlistPath, policy, repoRoot = process.cwd() }) {
  const relative = normaliseRelative(repoRoot, allowlistPath);
  const entry = (policy?.supersededAllowlists || []).find((item) => item.path === relative) || null;
  return { path: relative, superseded: Boolean(entry), entry };
}

/**
 * A hosted allowlist must: not be superseded, declare the Production target,
 * carry a signed owner authorization, and match the hosted-eligible set minus
 * the buckets it records as already applied / excluded / no-op.
 */
export function assertHostedAllowlist({ allowlist, allowlistPath, classified, policy, env = process.env, repoRoot = process.cwd() }) {
  const governance = allowlistGovernance({ allowlistPath, policy, repoRoot });
  if (governance.superseded) {
    refuse(
      'MIGRATION_POLICY_STALE_ALLOWLIST',
      `allowlist ${governance.path} is superseded and cannot authorize a hosted apply: ${governance.entry.reason}`,
      { path: governance.path },
    );
  }
  if (allowlist?.target?.kind !== 'production' || allowlist?.target?.ref !== policy.hostedTarget.ref) {
    refuse(
      'MIGRATION_POLICY_ALLOWLIST_TARGET_MISMATCH',
      `allowlist target must be {kind: production, ref: ${policy.hostedTarget.ref}}`,
      { target: allowlist?.target ?? null },
    );
  }
  assertOwnerAuthorization({ policy, env });

  const applyVersions = (allowlist.apply || []).map((entry) => entry.version);
  assertHostedApplyVersions({ versions: applyVersions, classified });

  const appliedSet = new Set((allowlist.alreadyApplied || []).map((entry) => entry.version));
  const excludedSet = new Set((allowlist.excluded || []).map((entry) => entry.version));
  const noopSet = new Set((allowlist.noop || []).map((entry) => entry.version));
  const expected = classified.hostedVersions.filter(
    (version) => !appliedSet.has(version) && !excludedSet.has(version) && !noopSet.has(version),
  );
  const missing = expected.filter((version) => !applyVersions.includes(version));
  const extra = applyVersions.filter((version) => !expected.includes(version));
  if (missing.length || extra.length) {
    refuse(
      'MIGRATION_POLICY_MANIFEST_ALLOWLIST_DISAGREEMENT',
      'allowlist.apply does not match the hosted-eligible manifest minus applied/excluded/no-op',
      { missingFromApply: missing, unexpectedInApply: extra },
    );
  }
  return { governance, applyVersions, expected };
}

/**
 * A loopback prototype input may reference a superseded allowlist, but it still
 * may not carry a local-only migration in its executable set, and every version
 * it names must be classified.
 */
export function assertLocalPrototypeAllowlist({ allowlist, allowlistPath, classified, policy, repoRoot = process.cwd() }) {
  const governance = allowlistGovernance({ allowlistPath, policy, repoRoot });
  const hostedSet = new Set(classified.hostedVersions);
  const localSet = new Set(classified.localOnlyVersions);
  const referenced = ['apply', 'excluded', 'noop', 'alreadyApplied'].flatMap((name) =>
    (allowlist?.[name] || []).map((entry) => entry.version),
  );
  const unknown = referenced.filter((version) => !hostedSet.has(version) && !localSet.has(version));
  if (unknown.length) {
    refuse(
      'MIGRATION_POLICY_UNCLASSIFIED_MIGRATION',
      `allowlist references unclassified migration(s): ${[...new Set(unknown)].join(', ')}`,
    );
  }
  assertHostedApplyVersions({ versions: (allowlist?.apply || []).map((entry) => entry.version), classified });
  return {
    governance,
    warning: governance.superseded
      ? `${governance.path} is superseded for hosted authorization; using it only as a local loopback prototype input`
      : null,
  };
}
