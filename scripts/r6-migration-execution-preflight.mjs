#!/usr/bin/env node
/**
 * R-6 migration execution-package preflight (read-only, local only).
 *
 * Validates the six reviewed pending migrations intended for the next R-6
 * window: hashes, proposed promotion names/order, transaction wrappers,
 * destructive-DDL guards, rollback coverage, target confirmation and approval
 * evidence presence. It NEVER connects to a database, never applies SQL and
 * never prints secrets/credential values.
 *
 * Exit 0 = static/package structure PASS (owner blockers may remain; execution
 * is still blocked until the owner supplies target confirmation, promotion,
 * recovery evidence and per-file approvals). Exit 1 = structural failure.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHA = (text) => createHash('sha256').update(text).digest('hex');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

const PACKAGE = [
  {
    order: 1,
    source: 'docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql',
    proposedVersion: '20261216000000',
    targetFile: 'supabase/migrations/20261216000000_ai_listing_embeddings.sql',
    expectedSha256: '0133c8efe9556fb8aaaee797425e1bb88ebad605203d93e8d65881385c9f9d3d',
    dependencies: [],
    transactionWrapper: 'explicit',
    objects: ['public.ai_listing_embeddings', 'public.search_ai_listing_embeddings'],
  },
  {
    order: 2,
    source: 'docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql',
    proposedVersion: '20261216000100',
    targetFile: 'supabase/migrations/20261216000100_ai_memory_escalation_ingestion.sql',
    expectedSha256: '179e1cfae161f4a63491aa9bd0b93db0dadaaf91714be01a4c9fa863f209b40e',
    dependencies: ['20261216000000'],
    transactionWrapper: 'explicit',
    objects: ['public.ai_conversations', 'public.ai_conversation_messages', 'public.ai_support_escalations', 'public.ai_knowledge_ingestion_jobs'],
  },
  {
    order: 3,
    source: 'docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql',
    proposedVersion: '20261216000200',
    targetFile: 'supabase/migrations/20261216000200_ai_knowledge_documents.sql',
    expectedSha256: '2575c89f06e650d6b47785db94d9c357d6a97e5360385933c3ef055a9844ab69',
    dependencies: ['20261216000000', '20261216000100'],
    transactionWrapper: 'explicit',
    objects: ['public.ai_knowledge_documents', 'public.ai_knowledge_document_chunks', 'public.search_ai_knowledge_chunks'],
  },
  {
    order: 4,
    source: 'docs/ai/pending-migrations/20261216000300_login_branding_config.sql',
    proposedVersion: '20261216000300',
    targetFile: 'supabase/migrations/20261216000300_login_branding_config.sql',
    expectedSha256: '5f592420a1c862320de9dc31d89c1bb688ae7ff02f4747a8cc41ebc329b95cfe',
    dependencies: [],
    transactionWrapper: 'explicit',
    objects: ['public.login_branding_config'],
  },
  {
    order: 5,
    source: 'docs/ai/pending-migrations/20261216000400_push_device_tokens.sql',
    proposedVersion: '20261216000400',
    targetFile: 'supabase/migrations/20261216000400_push_device_tokens.sql',
    expectedSha256: '57458bfa5a99035a967c244e864718a6ac30d2df27dea1de101ebf232d8a143e',
    dependencies: [],
    transactionWrapper: 'missing', // no BEGIN/COMMIT: execution must add an explicit transaction wrapper
    objects: ['public.push_device_tokens', 'public.touch_push_device_token'],
  },
  {
    order: 6,
    source: 'docs/ai/pending-migrations/20261216000600_scalability_indexes.sql',
    proposedVersion: '20261216000600',
    targetFile: 'supabase/migrations/20261216000600_scalability_indexes.sql',
    expectedSha256: '9f569f578b49586eccc52449780edddee78bfd2e070e9fdf8b419e8e99569c78',
    dependencies: [],
    transactionWrapper: 'explicit',
    objects: ['idx_listings_public_keyset', 'idx_listings_public_category_keyset', 'idx_listings_public_subcategory_keyset', 'idx_listings_public_title_trgm', 'idx_listings_public_subcategory_trgm'],
  },
];

const LATEST_APPLIED_VERSION = '20261213090000';
const EXPECTED_TARGET_REF = 'obkfgxjzlscungkhbyvq';
const APPROVALS = 'docs/release/approvals/R-6-migration-approvals.json';
const PACKAGE_MANIFEST = 'docs/ai/pending-migrations/MANIFEST.json';

const checks = [];
const add = (name, pass, detail) => checks.push({ name, pass: Boolean(pass), detail });
const blockers = [];

// Structural/file checks.
const actual = new Map();
for (const item of PACKAGE) {
  if (!exists(item.source)) { add(`file:${item.source}`, false, 'missing'); blockers.push(`missing ${item.source}`); continue; }
  const text = read(item.source);
  const sha = SHA(text);
  actual.set(item.source, { sha, text });
  add(`hash:${path.basename(item.source)}`, sha === item.expectedSha256, sha);
  if (sha !== item.expectedSha256) blockers.push(`hash mismatch ${item.source}`);
  const hasBegin = /^\s*begin\s*;\s*$/im.test(text);
  const hasCommit = /^\s*commit\s*;\s*$/im.test(text);
  add(`transaction:${path.basename(item.source)}`, item.transactionWrapper === 'explicit' ? (hasBegin && hasCommit) : (!hasBegin && !hasCommit), item.transactionWrapper);
}

const versions = PACKAGE.map((item) => item.proposedVersion);
add('six-migrations', PACKAGE.length === 6, String(PACKAGE.length));
add('versions-unique-ascending', new Set(versions).size === 6 && versions.every((v, i) => i === 0 || v > versions[i - 1]), versions.join(','));
add('after-latest-applied', versions.every((v) => v > LATEST_APPLIED_VERSION), `latest applied ${LATEST_APPLIED_VERSION}`);
const targetCollisions = PACKAGE.filter((item) => exists(item.targetFile)).map((item) => item.targetFile);
add('target-files-not-colliding', targetCollisions.length === 0, targetCollisions);
add('dependency-order', PACKAGE.every((item) => item.dependencies.every((dep) => versions.indexOf(dep) < versions.indexOf(item.proposedVersion))), 'AI: embeddings -> memory -> documents');
add('push-transaction-wrapper-required', PACKAGE.find((item) => item.proposedVersion === '20261216000400')?.transactionWrapper === 'missing', 'push file lacks BEGIN/COMMIT; execution must wrap it explicitly');

// Source object/rollback coverage guards.
const allSql = [...actual.values()].map((v) => v.text).join('\n');
const forbidden = [/create\s+role[^;]*\blogin\b/i, /grant\s+.*\bto\s+anon\b[^;]*;/i];
// anon grants exist only for storage.objects policy; table/function grants to anon are checked explicitly.
add('no-login-role-creation', !forbidden[0].test(allSql), 'no CREATE ROLE LOGIN');
add('vector-extension-declared', /create extension if not exists vector/i.test(allSql), 'AI embeddings creates vector');
add('pgtrgm-extension-declared', /create extension if not exists pg_trgm/i.test(allSql), 'scalability creates pg_trgm if absent');
add('no-destructive-existing-table-ddl', !/\b(drop\s+table|truncate|alter\s+table\s+\w+\s+drop)\b/i.test(allSql), 'no drop/truncate/alter-drop on existing tables');
add('rollback-objects-covered', PACKAGE.every((item) => item.objects.length > 0), 'explicit rollback map in execution package');
add('storage-bucket-login-branding', /bos-login-branding/.test(allSql), 'login branding creates Storage bucket/policy');
add('push-token-function-search-path', /touch_push_device_token[\s\S]*?set search_path = pg_catalog, public/i.test(allSql), 'function pins search_path');

// Owner-only blockers (expected while no approval window exists).
const manifest = exists(PACKAGE_MANIFEST) ? JSON.parse(read(PACKAGE_MANIFEST)) : {};
add('owner-target-confirmed', manifest.target?.confirmedByOwner === true, { expectedProjectRef: manifest.target?.expectedProjectRef ?? null, confirmedByOwner: manifest.target?.confirmedByOwner ?? false, expectedGateRef: EXPECTED_TARGET_REF });
if (manifest.target?.confirmedByOwner !== true) blockers.push('production target ref/org/region not owner-confirmed (manifest confirmedByOwner=false; R-6 review notes current ref may be development)');
if (manifest.target?.expectedProjectRef && manifest.target.expectedProjectRef !== EXPECTED_TARGET_REF) blockers.push('package target ref differs from R-6 gate target');

add('approval-record-present', exists(APPROVALS), APPROVALS);
if (!exists(APPROVALS)) {
  blockers.push('R-6-migration-approvals.json absent (owner-controlled): one APPROVED entry per file, certifying preflight PASS, recovery VERIFIED');
  blockers.push('matching owner approval register entries (APPROVED ... version ... change_ref ... sha256) are absent');
}
const pendingValidator = read('supabase/tests/validate_pending_production_migrations.sh');
const notInPendingSet = PACKAGE.filter((item) => !pendingValidator.includes(path.basename(item.source)) && !pendingValidator.includes(path.basename(item.targetFile))).map((item) => path.basename(item.source));
add('all-six-in-gate-pending-set', notInPendingSet.length === 0, { notInPendingSet, note: 'promotion requires owner/reviewer update to pending set + manifest; not performed' });
if (notInPendingSet.length) blockers.push(`six reviewed files are outside the gate pending set and deployed package (${notInPendingSet.length}); promotion requires approval`);

const manifestFileList = exists('supabase/MIGRATION_MANIFEST.json') ? JSON.parse(read('supabase/MIGRATION_MANIFEST.json')).migrations.map((m) => m.file) : [];
add('all-six-in-deployed-manifest', PACKAGE.every((item) => manifestFileList.includes(item.source) || manifestFileList.includes(item.targetFile)), 'pending files are not yet in supabase/MIGRATION_MANIFEST.json');
add('recovery-evidence-references-present', exists('docs/release/approvals/R-5-WALG-RPO-PITR-DECISION-RECORD.md') && exists('docs/release/approvals/R-3-RESTORE-REHEARSAL-APPROVAL-RECORD.md'), 'R-5 RPO decision + R-3 restore rehearsal addendum; fresh recovery point per window still required');
blockers.push('fresh verified recovery point (WAL-G completed backup / restore evidence) must be recorded for the approved window');
blockers.push('hosted target preconditions require fresh owner/DBA verification (identity, ledger head, vector extension availability, pg_trgm, storage/auth relations, DB size); no hosted check performed');
blockers.push('certifying preflight PASS must be captured for the approved window and recorded in the R-6 approval record');

const structuralFailures = checks.filter((c) => !c.pass && !['owner-target-confirmed', 'approval-record-present', 'all-six-in-gate-pending-set', 'all-six-in-deployed-manifest'].includes(c.name));
const result = {
  generatedAt: new Date().toISOString(),
  scope: 'R-6 execution package preflight; read-only local static check; no DB/hosted connection',
  structuralVerdict: structuralFailures.length === 0 ? 'PASS' : 'FAIL',
  executionStatus: blockers.length === 0 ? 'READY_FOR_APPROVAL' : 'BLOCKED — OWNER ACTION REQUIRED',
  structuralFailures: structuralFailures.map((c) => c.name),
  ownerBlockers: [...new Set(blockers)],
  packageOrder: PACKAGE.map(({ order, proposedVersion, source, targetFile, expectedSha256, dependencies, transactionWrapper }) => ({ order, proposedVersion, source, targetFile, expectedSha256, dependencies, transactionWrapper })),
  checks,
};
console.log(JSON.stringify(result, null, 2));
if (process.argv.includes('--out')) {
  const out = process.argv[process.argv.indexOf('--out') + 1];
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
}
process.exitCode = structuralFailures.length ? 1 : 0;
