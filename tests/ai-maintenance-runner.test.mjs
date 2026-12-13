import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { Pool } from 'pg';
import { startDisposablePostgres } from './lib/disposable-postgres.mjs';
import {
  KnowledgeIngestionRepository,
  validateIngestion,
} from '../src/server/ai/knowledgeIngestion.ts';

const USER = '00000000-0000-4000-8000-0000000000aa';
let db;
let pool;

before(async () => {
  db = await startDisposablePostgres({ dirPrefix: 'bos-phase3-maint.', database: 'phase3_maint' });
  pool = new Pool({ connectionString: db.url });
  await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', 'utf8'));
  await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql', 'utf8'));
  await pool.query(`insert into auth.users (id,email) values ($1,'maint@test') on conflict (id) do nothing`, [USER]);
  await pool.query(
    `insert into public.listings (id,owner_id,title,category_id,subcategory,entity_type,price,price_unit,status,payload)
     values ('maint-hall',$1,'Maintenance Hall','venue-banquet','Function Halls','venues',50000,'day','active',$2::jsonb)`,
    [USER, JSON.stringify({ city: 'Hyderabad', area: 'Madhapur', capacity: 300, amenities: ['parking'], description: 'hall' })],
  );
  const ingestion = new KnowledgeIngestionRepository(pool);
  await ingestion.enqueue(validateIngestion({
    requestedBy: USER, sourceType: 'listing_media', storagePath: 'listings/maint-hall/photo.png',
    mimeType: 'image/png', bytes: 1024, checksum: 'a'.repeat(64), listingId: 'maint-hall',
    idempotencyKey: 'maintenance-job-1',
  }).value);
  await pool.query(
    `insert into public.ai_conversations (id,user_id,language,expires_at) values (gen_random_uuid(),$1,'en',now() - interval '1 day')`,
    [USER],
  );
  await pool.query(
    `insert into public.ai_support_escalations (id,user_id,reason,status,expires_at) values (gen_random_uuid(),$1,'old request','pending',now() - interval '1 hour')`,
    [USER],
  );
  await pool.query(
    `insert into public.ai_knowledge_ingestion_jobs
       (id,requested_by,source_type,storage_path,mime_type,bytes,checksum,status,attempts,max_attempts,idempotency_key,updated_at)
     values (gen_random_uuid(),$1,'document','knowledge/$1/stale.pdf','application/pdf',10,$2,'processing',1,3,'stale-job',now() - interval '2 hours')`,
    [USER, 'b'.repeat(64)],
  );
});

after(async () => {
  if (pool) await pool.end();
  if (db) db.stop();
});

function runRunner(env) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/phase3-ai-maintenance-runner.mjs'], {
      cwd: process.cwd(),
      env: { ...process.env, ...env },
    });
    let stdout = ''; let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += String(chunk); });
    child.stderr.on('data', (chunk) => { stderr += String(chunk); });
    child.once('exit', (code) => resolve({ code, stdout, stderr }));
  });
}

test('maintenance runner processes the bounded batch and maintenance tasks', async () => {
  const result = await runRunner({
    NODE_ENV: 'test',
    BOS_LISTINGS_DATABASE_URL: db.url,
    BOS_AI_MAINTENANCE_EMBEDDING: 'deterministic',
    BOS_AI_MAINTENANCE_MAX_JOBS: '5',
  });
  assert.equal(result.code, 0, result.stderr + result.stdout);
  const summary = JSON.parse(result.stdout.trim());
  assert.equal(summary.ok, true);
  assert.ok(summary.worker.completed >= 1);
  assert.ok(summary.conversationsDeleted >= 1);
  assert.ok(summary.escalatedExpired >= 1);
  assert.ok(summary.staleJobsRecovered >= 1);

  const expiredConversations = await pool.query(`select count(*)::int as count from public.ai_conversations where expires_at < now()`);
  assert.equal(expiredConversations.rows[0].count, 0);
  const expiredEscalations = await pool.query(`select count(*)::int as count from public.ai_support_escalations where status = 'expired'`);
  assert.ok(expiredEscalations.rows[0].count >= 1);
  const completedJobs = await pool.query(`select count(*)::int as count from public.ai_knowledge_ingestion_jobs where status = 'completed'`);
  assert.ok(completedJobs.rows[0].count >= 1);
  const embedding = await pool.query(`select count(*)::int as count from public.ai_listing_embeddings where listing_id = 'maint-hall'`);
  assert.equal(embedding.rows[0].count, 1);
});

test('maintenance runner refuses hosted and production targets without explicit confirmation', async () => {
  const hosted = await runRunner({
    NODE_ENV: 'development',
    BOS_LISTINGS_DATABASE_URL: 'postgres://postgres@db.obkfgxjzlscungkhbyvq.supabase.co:5432/postgres',
  });
  assert.equal(hosted.code, 2);
  assert.match(hosted.stdout, /MAINTENANCE_CONFIRMATION_REQUIRED/);
  assert.equal(hosted.stdout.includes('postgres://'), false);

  const production = await runRunner({
    NODE_ENV: 'production',
    BOS_LISTINGS_DATABASE_URL: 'postgres://postgres@127.0.0.1:1/does_not_exist',
  });
  assert.equal(production.code, 2);
  assert.match(production.stdout, /MAINTENANCE_CONFIRMATION_REQUIRED/);
});

test('maintenance runner reports a stable code when tables are not migrated', async () => {
  const bare = await startDisposablePostgres({ dirPrefix: 'bos-phase3-bare.', database: 'phase3_bare' });
  try {
    const result = await runRunner({
      NODE_ENV: 'test',
      BOS_LISTINGS_DATABASE_URL: bare.url,
      BOS_AI_MAINTENANCE_EMBEDDING: 'deterministic',
    });
    assert.equal(result.code, 2);
    assert.match(result.stdout, /AI_TABLES_NOT_MIGRATED/);
  } finally {
    bare.stop();
  }
});
