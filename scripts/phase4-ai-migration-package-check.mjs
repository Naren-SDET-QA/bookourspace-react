#!/usr/bin/env node
/**
 * Phase 4 AI migration package consistency check.
 *
 * Resolves the mismatch between the reviewed AI migrations (docs/ai/pending),
 * the deployed migration package (supabase/MIGRATION_MANIFEST.json) and the
 * R-6 approval gate (which only accepts files in its pending set). Read-only:
 * it never connects to a database and never applies anything.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { readPendingMigrations, TARGET_REF, MANIFEST_PATH } from './validate-migration-approval.mjs';

const PACKAGE_MANIFEST = 'docs/ai/pending-migrations/MANIFEST.json';
const APPROVALS = 'docs/release/approvals/R-6-migration-approvals.json';
const OUTPUT = 'docs/ai/PHASE4_MIGRATION_PACKAGE_RESULTS.json';

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const read = (file) => fs.readFileSync(file, 'utf8');

function main() {
  const checks = [];
  const add = (name, pass, detail) => checks.push({ name, pass, ...(detail ? { detail } : {}) });
  const manifest = JSON.parse(read(PACKAGE_MANIFEST));
  const deployed = JSON.parse(read(MANIFEST_PATH));
  const pendingSet = readPendingMigrations();
  const deployedFiles = new Set(deployed.migrations.map((item) => item.file));
  const latestDeployed = [...deployed.migrations].map((item) => item.file.split('/').pop()).sort().at(-1);
  const latestVersion = String(latestDeployed).slice(0, 14);

  const migrations = Array.isArray(manifest.migrations) ? manifest.migrations : [];
  add('package-manifest-present', Boolean(manifest.package), { package: manifest.package, status: manifest.status });

  const hashMismatches = [];
  for (const migration of migrations) {
    if (!fs.existsSync(migration.file)) hashMismatches.push(`${migration.file}:missing`);
    else if (sha256(read(migration.file)) !== migration.sha256) hashMismatches.push(`${migration.file}:hash`);
  }
  add('hashes-match-package-manifest', hashMismatches.length === 0, { mismatches: hashMismatches });

  const versions = migrations.map((item) => item.version);
  const ascending = versions.every((version, index) => index === 0 || version > versions[index - 1]);
  add('versions-unique-and-ascending', new Set(versions).size === versions.length && ascending, { versions });

  const missingDeps = migrations.flatMap((item) => (item.dependsOn || [])
    .filter((dependency) => !versions.includes(dependency))
    .map((dependency) => `${item.version}->${dependency}`));
  add('dependencies-declared', missingDeps.length === 0, { missing: missingDeps });

  const insideDeployed = migrations.filter((item) => deployedFiles.has(item.file)).map((item) => item.file);
  add('not-in-deployed-package', insideDeployed.length === 0, { deployedMigrationCount: deployed.migrationCount, insideDeployed });

  const gateFiles = pendingSet.map((file) => String(file));
  const inGatePending = migrations.filter((item) => gateFiles.some((file) => file.endsWith(item.file.split('/').pop())));
  add('gate-pending-set-mismatch', inGatePending.length === 0, {
    gatePendingCount: gateFiles.length,
    aiFilesInGatePendingSet: inGatePending.map((item) => item.file),
    resolution: 'promote files into supabase/migrations and add them to the reviewed pending set before requesting approval',
  });

  const requiresRetimestamp = migrations.some((item) => item.version <= latestVersion);
  add('version-order-compatible-with-applied-package', !requiresRetimestamp, {
    latestAppliedVersion: latestVersion,
    requiresRetimestamp,
    proposed: manifest.retimestamp?.proposed ?? null,
  });

  add('target-identity-consistent-with-gate', manifest.target?.expectedProjectRef === TARGET_REF, {
    gateTargetRef: TARGET_REF,
    packageExpectedRef: manifest.target?.expectedProjectRef,
  });
  add('target-confirmed-by-owner', manifest.target?.confirmedByOwner === true, {
    confirmedByOwner: manifest.target?.confirmedByOwner,
    ownerAction: 'explicitly confirm the production project ref/window',
  });
  add('approval-record-present', fs.existsSync(APPROVALS), {
    approvalRecordPath: APPROVALS,
    ownerAction: 'create the R-6 per-file approval record with certifying preflight PASS and recovery VERIFIED',
  });

  const structuralFailures = checks.filter((item) => !item.pass
    && ['hashes-match-package-manifest', 'versions-unique-and-ascending', 'dependencies-declared', 'not-in-deployed-package', 'package-manifest-present'].includes(item.name));
  const ownerBlockers = checks.filter((item) => !item.pass).map((item) => item.name);
  const result = {
    generatedAt: new Date().toISOString(),
    verdict: structuralFailures.length > 0 ? 'FAIL' : ownerBlockers.length > 0 ? 'BLOCKED' : 'READY',
    structuralFailures: structuralFailures.map((item) => item.name),
    ownerBlockers,
    checks,
    package: {
      files: migrations.map((item) => ({ version: item.version, file: item.file, sha256: item.sha256 })),
      retimestampProposal: manifest.retimestamp?.proposed ?? null,
      status: manifest.status,
    },
    deployed: { migrationCount: deployed.migrationCount, latestVersion },
    hostedApplied: false,
  };
  fs.writeFileSync(OUTPUT, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.verdict === 'FAIL' ? 1 : 0;
}

main();
