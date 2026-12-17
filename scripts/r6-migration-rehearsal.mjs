#!/usr/bin/env node
/**
 * R-6 disposable PostgreSQL 17 rehearsal for the six-migration execution package.
 *
 * Applies the reviewed pending migrations in proposed order on an isolated
 * loopback cluster (baseline + all 97 deployed migrations), verifies objects/RLS/
 * grants/functions/indexes/Storage, then executes the packaged reverse-order
 * rollback and verifies complete removal. Never connects to Supabase/hosted.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.join(ROOT, 'docs/release/evidence/r6/R6-DISPOSABLE-REHEARSAL.json');
const sha256 = (text) => createHash('sha256').update(text).digest('hex');

const PACKAGE = [
  { order: 1, version: '20261216000000', source: 'docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', wrapper: 'explicit' },
  { order: 2, version: '20261216000100', source: 'docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql', wrapper: 'explicit' },
  { order: 3, version: '20261216000200', source: 'docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql', wrapper: 'explicit' },
  { order: 4, version: '20261216000300', source: 'docs/ai/pending-migrations/20261216000300_login_branding_config.sql', wrapper: 'explicit' },
  { order: 5, version: '20261216000400', source: 'docs/ai/pending-migrations/20261216000400_push_device_tokens.sql', wrapper: 'explicit-wrapper-added-at-execution' },
  { order: 6, version: '20261216000600', source: 'docs/ai/pending-migrations/20261216000600_scalability_indexes.sql', wrapper: 'explicit' },
];

const NEW_TABLES = [
  'ai_listing_embeddings', 'ai_conversations', 'ai_conversation_messages', 'ai_support_escalations',
  'ai_knowledge_ingestion_jobs', 'ai_knowledge_documents', 'ai_knowledge_document_chunks',
  'login_branding_config', 'push_device_tokens',
];
const NEW_INDEXES = [
  'idx_listings_public_keyset', 'idx_listings_public_category_keyset', 'idx_listings_public_subcategory_keyset',
  'idx_listings_public_title_trgm', 'idx_listings_public_subcategory_trgm',
];
const NEW_FUNCTIONS = ['search_ai_listing_embeddings', 'search_ai_knowledge_chunks', 'touch_push_device_token'];

const ROLLBACK_SQL = `
begin;
drop index if exists public.idx_listings_public_title_trgm;
drop index if exists public.idx_listings_public_subcategory_trgm;
drop index if exists public.idx_listings_public_subcategory_keyset;
drop index if exists public.idx_listings_public_category_keyset;
drop index if exists public.idx_listings_public_keyset;
drop function if exists public.touch_push_device_token(uuid);
drop table if exists public.push_device_tokens;
drop policy if exists "Public reads login branding artwork" on storage.objects;
drop policy if exists "Active admins read login branding" on public.login_branding_config;
drop table if exists public.login_branding_config;
delete from storage.buckets where id = 'bos-login-branding';
drop function if exists public.search_ai_knowledge_chunks;
drop function if exists public.search_ai_listing_embeddings;
drop table if exists public.ai_knowledge_document_chunks;
drop table if exists public.ai_knowledge_documents;
drop table if exists public.ai_knowledge_ingestion_jobs;
drop table if exists public.ai_support_escalations;
drop table if exists public.ai_conversation_messages;
drop table if exists public.ai_conversations;
drop table if exists public.ai_listing_embeddings;
commit;
`;

const checks = [];
const add = (name, pass, detail) => checks.push({ name, pass: Boolean(pass), ...(detail ? { detail } : {}) });

async function objectSnapshot(pool) {
  const tables = await pool.query(
    `select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname = any($1::text[]) order by c.relname`, [NEW_TABLES]);
  const indexes = await pool.query(
    `select indexname, indexdef from pg_indexes where schemaname='public' and indexname = any($1::text[]) order by indexname`, [NEW_INDEXES]);
  const functions = await pool.query(
    `select p.proname, p.prosecdef, p.proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname='public' and p.proname = any($1::text[]) order by p.proname`, [NEW_FUNCTIONS]);
  const bucket = await pool.query(`select id, public, file_size_limit, allowed_mime_types from storage.buckets where id='bos-login-branding'`);
  return { tables: tables.rows, indexes: indexes.rows, functions: functions.rows, bucket: bucket.rows };
}

async function main() {
  const result = {
    generatedAt: new Date().toISOString(),
    scope: 'disposable loopback PostgreSQL 17; baseline + 97 deployed migrations; six pending applied in proposed order; reverse rollback',
    hostedTouched: false,
    packageOrder: PACKAGE.map((item) => ({
      order: item.order, version: item.version, source: item.source,
      sha256: sha256(fs.readFileSync(path.join(ROOT, item.source), 'utf8')),
      transactionWrapper: item.wrapper,
    })),
    checks,
    verdict: 'PENDING',
  };
  const db = await startDisposablePostgres({ dirPrefix: 'bos-r6-rehearsal.', database: 'r6_rehearsal' });
  const pool = new Pool({ connectionString: db.url });
  try {
    const pgVersion = (await pool.query('show server_version')).rows[0].server_version;
    result.postgresVersion = pgVersion;
    const before = await objectSnapshot(pool);
    add('preflight-new-objects-absent', before.tables.length === 0 && before.indexes.length === 0 && before.functions.length === 0 && before.bucket.length === 0,
      { tables: before.tables.length, indexes: before.indexes.length, functions: before.functions.length, bucketRows: before.bucket.length });

    // Baseline sentinel rows for post-rollback preservation.
    const sentinel = await pool.query(`select count(*)::int as c from public.profiles`);
    result.baselineProfiles = sentinel.rows[0].c;

    for (const item of PACKAGE) {
      const sql = fs.readFileSync(path.join(ROOT, item.source), 'utf8');
      const body = item.wrapper === 'explicit-wrapper-added-at-execution' ? `begin;\n${sql}\ncommit;` : sql;
      const started = Date.now();
      await pool.query(body);
      add(`apply:${item.version}`, true, { ms: Date.now() - started, file: item.source });
    }

    const after = await objectSnapshot(pool);
    add('all-nine-tables-created', after.tables.length === NEW_TABLES.length, after.tables.map((t) => t.relname));
    add('all-new-tables-rls-enabled', after.tables.length === NEW_TABLES.length && after.tables.every((t) => t.relrowsecurity), after.tables);
    add('five-scalability-indexes-created', after.indexes.length === NEW_INDEXES.length, after.indexes.map((i) => i.indexname));
    add('three-functions-created', after.functions.length === NEW_FUNCTIONS.length, after.functions.map((f) => f.proname));
    add('login-branding-bucket', after.bucket.length === 1 && after.bucket[0].public === true && Number(after.bucket[0].file_size_limit) === 5242880, after.bucket);

    const policies = await pool.query(
      `select tablename, policyname, cmd from pg_policies where schemaname='public' and tablename = any($1::text[]) order by tablename, policyname`, [NEW_TABLES]);
    result.policies = policies.rows;
    const aiPolicyTables = ['ai_conversations', 'ai_conversation_messages', 'ai_support_escalations', 'ai_knowledge_ingestion_jobs', 'ai_knowledge_documents', 'ai_knowledge_document_chunks'];
    add('ai-owner-select-policies', aiPolicyTables.every((t) => policies.rows.some((r) => r.tablename === t && r.cmd === 'SELECT')), policies.rows);
    add('login-admin-select-policy', policies.rows.some((r) => r.tablename === 'login_branding_config' && r.policyname === 'Active admins read login branding' && r.cmd === 'SELECT'), null);
    add('push-own-select-policy', policies.rows.some((r) => r.tablename === 'push_device_tokens' && r.policyname === 'push_device_tokens_select_own' && r.cmd === 'SELECT'), null);
    const storagePolicy = await pool.query(`select policyname from pg_policies where schemaname='storage' and tablename='objects' and policyname='Public reads login branding artwork'`);
    add('storage-login-branding-policy', storagePolicy.rows.length === 1, storagePolicy.rows);

    const grants = await pool.query(
      `select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) as privileges
         from information_schema.role_table_grants
        where table_schema='public' and table_name = any($1::text[])
          and grantee in ('anon','authenticated','service_role')
        group by table_name, grantee order by table_name, grantee`, [NEW_TABLES]);
    result.grants = grants.rows;
    const anonPublic = grants.rows.filter((r) => r.grantee === 'anon' && r.table_name !== 'login_branding_config');
    add('anon-no-new-table-grants', anonPublic.length === 0, anonPublic);
    const authTables = ['ai_conversations', 'ai_conversation_messages', 'ai_support_escalations', 'ai_knowledge_ingestion_jobs', 'ai_knowledge_documents', 'ai_knowledge_document_chunks', 'login_branding_config', 'push_device_tokens'];
    const authAdmin = grants.rows.filter((r) => r.grantee === 'authenticated');
    add('authenticated-select-only', authAdmin.length === authTables.length && authTables.every((t) => authAdmin.some((r) => r.table_name === t && r.privileges === 'SELECT')), authAdmin);
    add('embeddings-no-client-grants', !grants.rows.some((r) => r.table_name === 'ai_listing_embeddings' && ['anon', 'authenticated'].includes(r.grantee)), grants.rows.filter((r) => r.table_name === 'ai_listing_embeddings'));
    const serviceDmlTables = ['ai_conversations', 'ai_conversation_messages', 'ai_support_escalations', 'ai_knowledge_ingestion_jobs', 'ai_knowledge_documents', 'ai_knowledge_document_chunks', 'login_branding_config'];
    const serviceDml = grants.rows.filter((r) => r.grantee === 'service_role' && serviceDmlTables.includes(r.table_name));
    add('service-role-dml-for-ai-login', serviceDml.length === serviceDmlTables.length && serviceDml.every((r) => r.privileges.includes('INSERT')), { count: serviceDml.length });
    add('embeddings-service-role-select-only', grants.rows.some((r) => r.table_name === 'ai_listing_embeddings' && r.grantee === 'service_role' && r.privileges === 'SELECT'), grants.rows.filter((r) => r.table_name === 'ai_listing_embeddings'));

    const funcRows = after.functions;
    add('ai-search-functions-security-definer-empty-path', funcRows.filter((f) => f.proname.startsWith('search_ai_')).length === 2
      && funcRows.filter((f) => f.proname.startsWith('search_ai_')).every((f) => f.prosecdef === true && JSON.stringify(f.proconfig) === JSON.stringify(['search_path=""'])), funcRows);
    add('push-function-security-invoker', funcRows.some((f) => f.proname === 'touch_push_device_token' && f.prosecdef === false && JSON.stringify(f.proconfig) === JSON.stringify(['search_path=pg_catalog, public'])), funcRows);

    const pushConstraint = await pool.query(
      `select conname, pg_get_constraintdef(oid) as def from pg_constraint where conrelid='public.push_device_tokens'::regclass and contype in ('u','c')`);
    add('push-token-unique-constraint', pushConstraint.rows.some((r) => /UNIQUE \(provider, token_sha256\)/.test(r.def)), pushConstraint.rows.map((r) => r.def));

    // Reverse-order rollback per package.
    await pool.query(ROLLBACK_SQL);
    const rolled = await objectSnapshot(pool);
    add('rollback-tables-removed', rolled.tables.length === 0, rolled.tables);
    add('rollback-indexes-removed', rolled.indexes.length === 0, rolled.indexes);
    add('rollback-functions-removed', rolled.functions.length === 0, rolled.functions);
    add('rollback-bucket-removed', rolled.bucket.length === 0, rolled.bucket);
    const rollbackStoragePolicy = await pool.query(`select policyname from pg_policies where schemaname='storage' and tablename='objects' and policyname='Public reads login branding artwork'`);
    add('rollback-storage-policy-removed', rollbackStoragePolicy.rows.length === 0, rollbackStoragePolicy.rows);
    const baselineTables = await pool.query(`select to_regclass('public.listings') as listings, to_regclass('public.profiles') as profiles`);
    add('baseline-tables-preserved', Boolean(baselineTables.rows[0].listings && baselineTables.rows[0].profiles), baselineTables.rows[0]);
    const extensions = await pool.query(`select extname from pg_extension where extname in ('vector','pg_trgm') order by extname`);
    result.extensionsAfterRollback = extensions.rows.map((r) => r.extname);
    add('extension-state-recorded', extensions.rows.length >= 1, result.extensionsAfterRollback);

    const failures = checks.filter((c) => !c.pass).map((c) => c.name);
    result.failedChecks = failures;
    result.verdict = failures.length === 0 ? 'PASS' : 'FAIL';
    fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
    fs.writeFileSync(OUTPUT, `${JSON.stringify(result, null, 2)}\n`);
    console.log(JSON.stringify({ verdict: result.verdict, postgresVersion: result.postgresVersion, failedChecks: failures, checkCount: checks.length, output: path.relative(ROOT, OUTPUT) }, null, 2));
    if (failures.length) process.exitCode = 1;
  } finally {
    await pool.end();
    db.stop();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
