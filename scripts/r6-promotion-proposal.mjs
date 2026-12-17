#!/usr/bin/env node
/**
 * Generate REVIEWER-INSPECTION artifacts for R-6 six-migration promotion.
 * Writes ONLY under docs/release/approvals/r6-promotion/ and
 * docs/release/evidence/r6/. It never modifies supabase/migrations,
 * supabase/MIGRATION_MANIFEST.json, supabase/migrations.sha256 or the real
 * pending validator. Promotion remains an owner-authorized action.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROPOSAL = path.join(ROOT, 'docs/release/approvals/r6-promotion');
const EVIDENCE = path.join(ROOT, 'docs/release/evidence/r6/R6-PROMOTION-VALIDATION.json');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', ...opts });

const TARGETS = [
  { source: 'docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', target: '20261216000000_ai_listing_embeddings.sql', sha: '0133c8efe9556fb8aaaee797425e1bb88ebad605203d93e8d65881385c9f9d3d' },
  { source: 'docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql', target: '20261216000100_ai_memory_escalation_ingestion.sql', sha: '179e1cfae161f4a63491aa9bd0b93db0dadaaf91714be01a4c9fa863f209b40e' },
  { source: 'docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql', target: '20261216000200_ai_knowledge_documents.sql', sha: '2575c89f06e650d6b47785db94d9c357d6a97e5360385933c3ef055a9844ab69' },
  { source: 'docs/ai/pending-migrations/20261216000300_login_branding_config.sql', target: '20261216000300_login_branding_config.sql', sha: '5f592420a1c862320de9dc31d89c1bb688ae7ff02f4747a8cc41ebc329b95cfe' },
  { source: 'docs/ai/pending-migrations/20261216000400_push_device_tokens.sql', target: '20261216000400_push_device_tokens.sql', sha: '57458bfa5a99035a967c244e864718a6ac30d2df27dea1de101ebf232d8a143e' },
  { source: 'docs/ai/pending-migrations/20261216000600_scalability_indexes.sql', target: '20261216000600_scalability_indexes.sql', sha: '9f569f578b49586eccc52449780edddee78bfd2e070e9fdf8b419e8e99569c78' },
];
const PROTECTED = [
  'supabase/MIGRATION_MANIFEST.json', 'supabase/migrations.sha256',
  'supabase/tests/validate_pending_production_migrations.sh',
  ...TARGETS.map((t) => `docs/ai/pending-migrations/${path.basename(t.source)}`),
];
const before = new Map(PROTECTED.map((rel) => [rel, sha(read(rel))]));
const realMigrations = fs.readdirSync(path.join(ROOT, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort();

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bos-r6-promotion.'));
try {
  // Temp mirror for exact generator/validator verification.
  fs.mkdirSync(path.join(tmp, 'supabase/migrations'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'supabase/tests'), { recursive: true });
  for (const f of realMigrations) fs.copyFileSync(path.join(ROOT, 'supabase/migrations', f), path.join(tmp, 'supabase/migrations', f));
  fs.copyFileSync(path.join(ROOT, 'supabase/schema_and_rls.sql'), path.join(tmp, 'supabase/schema_and_rls.sql'));
  fs.copyFileSync(path.join(ROOT, 'supabase/backfill_existing_google_profiles.sql'), path.join(tmp, 'supabase/backfill_existing_google_profiles.sql'));
  fs.copyFileSync(path.join(ROOT, 'supabase/tests/migration_manifest.mjs'), path.join(tmp, 'supabase/tests/migration_manifest.mjs'));
  for (const t of TARGETS) {
    const bytes = read(t.source);
    if (sha(bytes) !== t.sha) throw new Error(`source hash changed: ${t.source}`);
    fs.writeFileSync(path.join(tmp, 'supabase/migrations', t.target), bytes);
  }
  run(process.execPath, [path.join(tmp, 'supabase/tests/migration_manifest.mjs'), '--write']);
  run(process.execPath, [path.join(tmp, 'supabase/tests/migration_manifest.mjs')]);
  const proposedManifest = fs.readFileSync(path.join(tmp, 'supabase/MIGRATION_MANIFEST.json'), 'utf8');
  const proposedHashes = fs.readFileSync(path.join(tmp, 'supabase/migrations.sha256'), 'utf8');

  // Proposed validator: six-file pending set + pinned hashes + push wrapper guard.
  let validator = read('supabase/tests/validate_pending_production_migrations.sh').toString();
  const varAnchor = "STAY_BINDING='supabase/migrations/20261213090000_bind_stay_property_listing_ownership.sql'";
  const newVars = `${varAnchor}
AI_EMBEDDINGS='supabase/migrations/20261216000000_ai_listing_embeddings.sql'
AI_MEMORY='supabase/migrations/20261216000100_ai_memory_escalation_ingestion.sql'
AI_DOCUMENTS='supabase/migrations/20261216000200_ai_knowledge_documents.sql'
LOGIN_BRANDING='supabase/migrations/20261216000300_login_branding_config.sql'
PUSH_TOKENS='supabase/migrations/20261216000400_push_device_tokens.sql'
SCALABILITY_INDEXES='supabase/migrations/20261216000600_scalability_indexes.sql'`;
  if (!validator.includes(varAnchor)) throw new Error('validator var anchor missing');
  validator = validator.replace(varAnchor, newVars);
  const pendingBlock = /PENDING_FILES=\([\s\S]*?\)\nTRANSACTIONAL_FILES=\([\s\S]*?\)\n/;
  if (!pendingBlock.test(validator)) throw new Error('pending/transactional block missing');
  validator = validator.replace(pendingBlock,
    'PENDING_FILES=("$AI_EMBEDDINGS" "$AI_MEMORY" "$AI_DOCUMENTS" "$LOGIN_BRANDING" "$PUSH_TOKENS" "$SCALABILITY_INDEXES")\n' +
    'TRANSACTIONAL_FILES=("$AI_EMBEDDINGS" "$AI_MEMORY" "$AI_DOCUMENTS" "$LOGIN_BRANDING" "$SCALABILITY_INDEXES")\n');
  const shaAnchor = "expect_sha \"$STAY_BINDING\" 'cd9654abc4216a9040c9b423dc19f584c14510f3c16bc2468f6507cff77a72f0'";
  if (!validator.includes(shaAnchor)) throw new Error('validator sha anchor missing');
  const newSha = TARGETS.map((t) => `expect_sha "$${({ '20261216000000_ai_listing_embeddings.sql': 'AI_EMBEDDINGS', '20261216000100_ai_memory_escalation_ingestion.sql': 'AI_MEMORY', '20261216000200_ai_knowledge_documents.sql': 'AI_DOCUMENTS', '20261216000300_login_branding_config.sql': 'LOGIN_BRANDING', '20261216000400_push_device_tokens.sql': 'PUSH_TOKENS', '20261216000600_scalability_indexes.sql': 'SCALABILITY_INDEXES' })[t.target]}" '${t.sha}'`).join('\n');
  const guard = `\n${newSha}\n# Push-token migration intentionally has no BEGIN/COMMIT; execute with --single-transaction.\nif grep -Eiq '^[[:space:]]*(begin|commit)[[:space:]]*;' "$PUSH_TOKENS"; then\n  fail 'push-token migration must not contain BEGIN/COMMIT; execute with --single-transaction'\nfi\ngrep -F 'push_device_tokens_select_own' "$PUSH_TOKENS" >/dev/null || fail 'push-token RLS policy missing'\ngrep -F 'touch_push_device_token' "$PUSH_TOKENS" >/dev/null || fail 'push-token function missing'`;
  validator = validator.replace(shaAnchor, shaAnchor + guard);
  fs.writeFileSync(path.join(tmp, 'supabase/tests/validate_pending_production_migrations.sh'), validator);
  if (proposedManifest !== fs.readFileSync(path.join(tmp, 'supabase/MIGRATION_MANIFEST.json'), 'utf8')) throw new Error('manifest drift');
  const validatorOutput = run('bash', [path.join(tmp, 'supabase/tests/validate_pending_production_migrations.sh')]);

  // Reviewer artifacts.
  fs.rmSync(PROPOSAL, { recursive: true, force: true });
  fs.mkdirSync(path.join(PROPOSAL, 'target-files'), { recursive: true });
  fs.mkdirSync(path.join(PROPOSAL, 'supabase/tests'), { recursive: true });
  for (const t of TARGETS) fs.writeFileSync(path.join(PROPOSAL, 'target-files', t.target), read(t.source));
  fs.writeFileSync(path.join(PROPOSAL, 'supabase/MIGRATION_MANIFEST.json'), proposedManifest);
  fs.writeFileSync(path.join(PROPOSAL, 'supabase/migrations.sha256'), proposedHashes);
  fs.writeFileSync(path.join(PROPOSAL, 'supabase/tests/validate_pending_production_migrations.sh'), validator);

  const diffFor = (label, oldFile, newText) => {
    const oldTmp = path.join(tmp, 'old');
    fs.writeFileSync(oldTmp, oldFile);
    const newTmp = path.join(tmp, 'new');
    fs.writeFileSync(newTmp, newText);
    try { return run('diff', ['-u', '--label', `a/${label}`, '--label', `b/${label}`, oldTmp, newTmp]); }
    catch (e) { if (e.status === 1 && e.stdout) return e.stdout; throw e; }
  };
  let patch = '';
  patch += diffFor('supabase/MIGRATION_MANIFEST.json', read('supabase/MIGRATION_MANIFEST.json').toString(), proposedManifest);
  patch += diffFor('supabase/migrations.sha256', read('supabase/migrations.sha256').toString(), proposedHashes);
  patch += diffFor('supabase/tests/validate_pending_production_migrations.sh', read('supabase/tests/validate_pending_production_migrations.sh').toString(), validator);
  for (const t of TARGETS) {
    const newText = read(t.source).toString();
    try { patch += run('diff', ['-u', '--label', '/dev/null', '--label', `b/supabase/migrations/${t.target}`, '/dev/null', path.join(PROPOSAL, 'target-files', t.target)]); }
    catch (e) { if (e.status === 1 && e.stdout) patch += e.stdout; else throw e; }
  }
  fs.writeFileSync(path.join(PROPOSAL, 'R6-PROMOTION.patch'), patch);

  // Confirm protected working-tree files were not modified.
  const changed = PROTECTED.filter((rel) => sha(read(rel)) !== before.get(rel));
  if (changed.length) throw new Error(`protected files changed: ${changed.join(', ')}`);
  const manifestObj = JSON.parse(proposedManifest);
  const result = {
    generatedAt: new Date().toISOString(),
    scope: 'reviewer-inspection promotion proposal only; no promotion performed',
    actualProtectedFilesUnchanged: changed.length === 0,
    proposalDir: path.relative(ROOT, PROPOSAL),
    targets: TARGETS.map((t) => ({ source: t.source, targetFile: `supabase/migrations/${t.target}`, sha256: t.sha })),
    proposedManifest: { migrationCount: manifestObj.migrationCount, lastSix: manifestObj.migrations.slice(-6).map((m) => ({ order: m.order, version: m.version, file: m.file, sha256: m.sha256 })) },
    tempMirrorVerification: { migrationManifestVerify: 'PASS', proposedValidator: 'PASS', validatorOutput: validatorOutput.trim().split('\n').slice(-3) },
    pendingValidatorProposal: { pendingFiles: ['20261216000000_ai_listing_embeddings.sql', '20261216000100_ai_memory_escalation_ingestion.sql', '20261216000200_ai_knowledge_documents.sql', '20261216000300_login_branding_config.sql', '20261216000400_push_device_tokens.sql', '20261216000600_scalability_indexes.sql'], pushTransactionGuard: true },
    notes: [
      'No files under supabase/migrations, supabase/MIGRATION_MANIFEST.json, supabase/migrations.sha256 or supabase/tests/validate_pending_production_migrations.sh were changed.',
      'Legacy 13 pending-set entries are already applied in the authoritative ledger; proposal replaces PENDING_FILES with the six new files while retaining their pins/checks.',
      'tests/pending-package-consistency.test.mjs reads the newest docs/release/evidence/hosted-readonly/*/hosted-migration-ledger.json (currently 2026-12-05, 85 rows); reviewer must update that evidence/test expectation when promoting so the old pending set does not fail.',
    ],
  };
  fs.mkdirSync(path.dirname(EVIDENCE), { recursive: true });
  fs.writeFileSync(EVIDENCE, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result, null, 2));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
