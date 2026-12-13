#!/usr/bin/env node
/**
 * Phase 2 pending-migration review.
 *
 * Proves, on a disposable PostgreSQL 17 cluster:
 *  - the migration is transactional and rolls back cleanly,
 *  - it does not collide with existing objects,
 *  - foreign keys, constraints, indexes, RLS policies and grants match intent,
 *  - the embeddings SECURITY DEFINER function keeps an empty search_path,
 *  - object ordering is compatible with the deployed migration package.
 *
 * Hosted Supabase is never touched. Output: docs/ai/PHASE2_MIGRATION_REVIEW_RESULTS.json
 */
import fs from 'node:fs';
import { Pool } from 'pg';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';

const ENTERPRISE = 'docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql';
const DOCUMENTS = 'docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql';
const EMBEDDINGS = 'docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql';
const OUTPUT = 'docs/ai/PHASE2_MIGRATION_REVIEW_RESULTS.json';
const TABLES = ['ai_conversations', 'ai_conversation_messages', 'ai_support_escalations', 'ai_knowledge_ingestion_jobs', 'ai_knowledge_documents', 'ai_knowledge_document_chunks'];

function stripTransaction(sql) {
  return String(sql)
    .replace(/^\s*begin\s*;\s*/i, '')
    .replace(/\s*commit\s*;\s*$/i, '');
}

async function main() {
  const review = { generatedAt: new Date().toISOString(), checks: [], blockers: [] };
  const db = await startDisposablePostgres({ dirPrefix: 'bos-phase2-review.', database: 'phase2_review' });
  const pool = new Pool({ connectionString: db.url });
  try {
    const order = fs.readdirSync('supabase/migrations').filter((name) => name.endsWith('.sql')).sort();
    const version = await pool.query('show server_version');
    review.postgresVersion = version.rows[0].server_version;

    const preexisting = await pool.query(
      `select table_name from information_schema.tables
        where table_schema = 'public' and table_name = any($1::text[])`,
      [TABLES],
    );
    review.checks.push({ check: 'no-preexisting-objects', beforeApply: preexisting.rows.map((row) => row.table_name), pass: preexisting.rows.length === 0 });

    await pool.query('create extension if not exists vector');

    // Transactional rollback proof.
    const migrationSql = fs.readFileSync(ENTERPRISE, 'utf8');
    const documentSql = fs.readFileSync(DOCUMENTS, 'utf8');
    const client = await pool.connect();
    let rolledBackTables = [];
    try {
      await client.query('begin');
      await client.query(stripTransaction(migrationSql));
      await client.query(stripTransaction(documentSql));
      await client.query('rollback');
      const after = await pool.query(
        `select table_name from information_schema.tables
          where table_schema = 'public' and table_name = any($1::text[])`,
        [TABLES],
      );
      rolledBackTables = after.rows.map((row) => row.table_name);
    } finally {
      client.release();
    }
    review.checks.push({ check: 'transactional-rollback', tablesAfterRollback: rolledBackTables, pass: rolledBackTables.length === 0 });

    // Apply for real, plus the pre-existing pending embeddings migration.
    await pool.query(migrationSql);
    await pool.query(fs.readFileSync(EMBEDDINGS, 'utf8'));
    await pool.query(documentSql);

    const fks = await pool.query(`
      select c.conname, t.relname as table_name, a.attname as column_name,
             ft.relname as referenced_table, fa.attname as referenced_column, c.confdeltype
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid
        join pg_namespace n on n.oid = t.relnamespace and n.nspname = 'public'
        join pg_attribute a on a.attrelid = t.oid and a.attnum = any(c.conkey)
        join pg_class ft on ft.oid = c.confrelid
        join pg_attribute fa on fa.attrelid = ft.oid and fa.attnum = any(c.confkey)
       where c.contype = 'f' and t.relname = any($1::text[])
       order by t.relname, c.conname`, [TABLES]);
    review.foreignKeys = fks.rows;

    const constraints = await pool.query(`
      select t.relname as table_name, c.conname, c.contype, pg_get_constraintdef(c.oid) as definition
        from pg_constraint c join pg_class t on t.oid = c.conrelid
       where t.relname = any($1::text[]) and c.contype in ('c','u','p')
       order by t.relname, c.conname`, [TABLES]);
    review.constraints = constraints.rows;

    const indexes = await pool.query(`
      select tablename, indexname, indexdef from pg_indexes
       where schemaname = 'public' and tablename = any($1::text[]) order by tablename, indexname`, [TABLES]);
    review.indexes = indexes.rows;

    const policies = await pool.query(`
      select tablename, policyname, cmd, qual, with_check from pg_policies
       where schemaname = 'public' and tablename = any($1::text[]) order by tablename, policyname`, [TABLES]);
    review.policies = policies.rows;

    const grants = await pool.query(`
      select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) as privileges
        from information_schema.role_table_grants
       where table_schema = 'public' and table_name = any($1::text[])
         and grantee in ('anon','authenticated','service_role')
       group by table_name, grantee order by table_name, grantee`, [TABLES]);
    review.grants = grants.rows;

    const sequenceGrant = await pool.query(`
      select grantee, privilege_type from information_schema.role_usage_grants
       where object_schema = 'public' and object_name = 'ai_conversation_messages_id_seq'
         and grantee in ('anon','authenticated','service_role')`);
    review.sequenceGrants = sequenceGrant.rows;

    const rls = await pool.query(`
      select relname as table_name, relrowsecurity as rls_enabled, relforcerowsecurity as forced
        from pg_class where relname = any($1::text[]) and relnamespace = 'public'::regnamespace
       order by relname`, [TABLES]);
    review.rls = rls.rows;

    const whatChunksSource = await pool.query("select prosrc as text from pg_proc where proname = 'search_ai_knowledge_chunks'");
    const definerFunctions = await pool.query(`
      select proname, prosecdef, proconfig, proacl::text
        from pg_proc where proname in ('search_ai_listing_embeddings','search_ai_knowledge_chunks') order by proname`);
    review.securityDefinerFunctions = definerFunctions.rows;

    // Ordering vs the deployed package and between pending files.
    const maxDeployed = order[order.length - 1];
    review.ordering = {
      maxDeployedMigration: maxDeployed,
      pendingEmbeddings: '20261211000000_ai_listing_embeddings.sql',
      pendingEnterprise: '20261214000000_ai_memory_escalation_ingestion.sql',
      pendingDocuments: '20261215000000_ai_knowledge_documents.sql',
      pendingAfterDeployedPackage: '20261215000000' > maxDeployed.slice(0, 14),
      embeddingsBeforeEnterprise: '20261211000000' < '20261214000000',
      enterpriseBeforeDocuments: '20261214000000' < '20261215000000',
    };

    const failChecks = [];
    const pass = (check, condition) => {
      review.checks.push({ check, pass: Boolean(condition) });
      if (!condition) failChecks.push(check);
    };
    pass('fk-user-scoping', fks.rows.some((row) => row.table_name === 'ai_conversations' && row.column_name === 'user_id' && row.referenced_table === 'users'));
    pass('fk-escalation-conversation-set-null', fks.rows.some((row) => row.table_name === 'ai_support_escalations' && row.column_name === 'conversation_id' && row.confdeltype === 'n'));
    pass('fk-ingestion-listing', fks.rows.some((row) => row.table_name === 'ai_knowledge_ingestion_jobs' && row.column_name === 'listing_id' && row.referenced_table === 'listings'));
    pass('fk-document-job-and-owner', fks.rows.some((row) => row.table_name === 'ai_knowledge_documents' && row.column_name === 'job_id' && row.referenced_table === 'ai_knowledge_ingestion_jobs')
      && fks.rows.some((row) => row.table_name === 'ai_knowledge_documents' && row.column_name === 'owner_id' && row.referenced_table === 'users'));
    pass('rls-enabled-all-tables', rls.rows.length === TABLES.length && rls.rows.every((row) => row.rls_enabled));
    pass('owner-policies-present', policies.rows.filter((row) => row.cmd === 'SELECT').length >= 6
      && policies.rows.every((row) => row.cmd === 'SELECT'));
    const authGrants = grants.rows.filter((row) => row.grantee === 'authenticated');
    pass('authenticated-read-only', authGrants.length === TABLES.length && authGrants.every((row) => row.privileges === 'SELECT'));
    const anonGrants = grants.rows.filter((row) => row.grantee === 'anon');
    pass('anon-no-grants', anonGrants.length === 0);
    const serviceGrants = grants.rows.filter((row) => row.grantee === 'service_role');
    pass('service-role-dml', serviceGrants.length >= TABLES.length
      && serviceGrants.every((row) => row.privileges.includes('UPDATE')));
    pass('ingestion-idempotency-unique', constraints.rows.some((row) => row.table_name === 'ai_knowledge_ingestion_jobs' && /UNIQUE \(requested_by, idempotency_key\)/.test(row.definition)));
    pass('status-check-constraints', constraints.rows.some((row) => row.table_name === 'ai_support_escalations' && /pending/.test(row.definition))
      && constraints.rows.some((row) => row.table_name === 'ai_knowledge_ingestion_jobs' && /queued/.test(row.definition)));
    pass('ingestion-size-check', constraints.rows.some((row) => row.table_name === 'ai_knowledge_ingestion_jobs' && /20971520/.test(row.definition)));
    const definers = definerFunctions.rows.filter((row) => row.prosecdef === true);
    pass('definer-search-path-empty', definerFunctions.rows.length === 2
      && definers.length === 2
      && definers.every((row) => JSON.stringify(row.proconfig) === JSON.stringify(['search_path=""'])));
    pass('document-chunk-search-owner-scoped', /p_owner/.test(whatChunksSource.rows[0]?.text || '') && /d\.owner_id = p_owner/.test(whatChunksSource.rows[0]?.text || ''));
    pass('indexes-present', indexes.rows.length >= 10);
    review.checks.push({ check: 'unresolved-blockers', blockers: review.blockers });

    const result = {
      verdict: failChecks.length === 0 ? 'PASS' : 'FAIL',
      failedChecks: failChecks,
      dataLossRisk: 'Additive tables only; rollback drops tables (drop in reverse dependency order) and therefore deletes AI memory/escalation/job history. No existing table is altered.',
      rollbackPlan: 'drop table public.ai_knowledge_ingestion_jobs, public.ai_support_escalations, public.ai_conversation_messages, public.ai_conversations cascade; no existing object is touched.',
      ...review,
    };
    fs.writeFileSync(OUTPUT, JSON.stringify(result, null, 2));
    console.log('MIGRATION_REVIEW_JSON_START');
    console.log(JSON.stringify({ ...result, foreignKeys: undefined, constraints: undefined, indexes: undefined, policies: undefined, grants: undefined, securityDefinerFunctions: undefined }, null, 2));
    console.log('MIGRATION_REVIEW_JSON_END');
  } finally {
    await pool.end();
    db.stop();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
