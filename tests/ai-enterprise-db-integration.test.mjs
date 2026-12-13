import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { Pool } from 'pg';
import { startDisposablePostgres } from './lib/disposable-postgres.mjs';
import { ConversationRepository } from '../src/server/ai/conversationRepository.ts';
import { EscalationRepository } from '../src/server/ai/escalationRepository.ts';
import {
  KnowledgeIngestionRepository,
  validateIngestion,
} from '../src/server/ai/knowledgeIngestion.ts';
import {
  KnowledgeIngestionWorker,
  createDefaultIngestionProcessor,
  resetIngestionWorkerMetricsForTests,
} from '../src/server/ai/ingestionWorker.ts';
import { createEmbeddingProvider } from '../src/server/ai/embeddingProvider.ts';
import { searchPublishedRagListings } from '../src/server/ai/ragRepository.ts';
import { createDocumentIngestionProcessor } from '../src/server/ai/documentIngestion.ts';

/**
 * Real PostgreSQL 17 + pgvector integration for the pending enterprise AI
 * migration. Runs against a disposable cluster only; hosted Supabase is never
 * touched. Applies the same stubs, baseline, migrations and pending AI
 * migrations that production promotion would use.
 */

const USER_A = '00000000-0000-4000-8000-0000000000aa';
const USER_B = '00000000-0000-4000-8000-0000000000bb';
let db;
let pool;
let conversations;
let escalations;
let ingestion;

before(async () => {
  db = await startDisposablePostgres({ dirPrefix: 'bos-phase2-ai.', database: 'phase2_ai' });
  pool = new Pool({ connectionString: db.url, max: 6 });
  await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', 'utf8'));
  await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql', 'utf8'));
  await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql', 'utf8'));
  await pool.query(`insert into auth.users (id, email) values ($1,'a@example.test'),($2,'b@example.test') on conflict (id) do nothing`, [USER_A, USER_B]);
  const listings = [
    ['hall-a', USER_A, 'Grand Function Hall', 'venue-banquet', 'Function Halls', 'venues', 85000, 'day', 'active', { city: 'Hyderabad', area: 'Madhapur', capacity: 500, amenities: ['parking'], description: 'Large hall with parking' }],
    ['hall-b', USER_B, 'Private Hall B', 'venue-banquet', 'Function Halls', 'venues', 50000, 'day', 'active', { city: 'Hyderabad', area: 'Gachibowli', capacity: 200, amenities: [], description: 'Another hall' }],
  ];
  for (const [id, owner, title, category, subcategory, entity, price, unit, status, payload] of listings) {
    await pool.query(
      `insert into public.listings (id, owner_id, title, category_id, subcategory, entity_type, price, price_unit, status, payload)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)`,
      [id, owner, title, category, subcategory, entity, price, unit, status, JSON.stringify(payload)],
    );
  }
  conversations = new ConversationRepository(pool);
  escalations = new EscalationRepository(pool);
  ingestion = new KnowledgeIngestionRepository(pool);
});

after(async () => {
  if (pool) await pool.end();
  if (db) db.stop();
});

async function asRole(userId, work) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('set local role authenticated');
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: userId, role: 'authenticated' })]);
    const result = await work(client);
    await client.query('rollback');
    return result;
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

test('real PostgreSQL: memory create/resume/reset/delete and cross-user isolation', async () => {
  const created = await conversations.getOrCreate({ userId: USER_A, language: 'te', preferences: { city: 'Hyderabad' } });
  assert.equal(created.language, 'te');
  await conversations.appendTurn({ conversationId: created.id, userId: USER_A, role: 'user', content: 'halls in Hyderabad', intent: 'discovery' });
  await conversations.appendTurn({ conversationId: created.id, userId: USER_A, role: 'assistant', content: 'Grand Function Hall', intent: 'discovery' });

  const resumed = await conversations.get({ conversationId: created.id, userId: USER_A });
  assert.equal(resumed.turns.length, 2);
  assert.equal(resumed.conversation.turns, 2);
  assert.equal(await conversations.get({ conversationId: created.id, userId: USER_B }), null);
  await assert.rejects(conversations.getOrCreate({ userId: USER_B, conversationId: created.id }), /CONVERSATION_FORBIDDEN/);
  await assert.rejects(conversations.appendTurn({ conversationId: created.id, userId: USER_B, role: 'user', content: 'hijack', intent: 'x' }), /CONVERSATION_FORBIDDEN/);

  assert.equal(await conversations.reset({ conversationId: created.id, userId: USER_B }), false);
  assert.equal(await conversations.reset({ conversationId: created.id, userId: USER_A }), true);
  assert.equal((await conversations.get({ conversationId: created.id, userId: USER_A })).turns.length, 0);

  assert.equal(await conversations.delete({ conversationId: created.id, userId: USER_B }), false);
  assert.equal(await conversations.delete({ conversationId: created.id, userId: USER_A }), true);
  assert.equal(await conversations.get({ conversationId: created.id, userId: USER_A }), null);
});

test('real PostgreSQL: retention cleanup deletes only expired conversations', async () => {
  const live = await conversations.getOrCreate({ userId: USER_A });
  const expired = await conversations.getOrCreate({ userId: USER_A });
  await pool.query(`update public.ai_conversations set expires_at = now() - interval '1 day' where id = $1`, [expired.id]);
  const removed = await conversations.cleanupExpired(500);
  assert.equal(removed, 1);
  assert.equal(await conversations.get({ conversationId: expired.id, userId: USER_A }), null);
  assert.ok(await conversations.get({ conversationId: live.id, userId: USER_A }));
});

test('real PostgreSQL: escalation lifecycle, expiry and unauthorized approval rejection', async () => {
  const created = await escalations.create({ userId: USER_A, reason: 'refund request', summary: 'double charged', requestedAction: 'refund' });
  assert.equal(created.status, 'pending');
  assert.equal(await escalations.get({ id: created.id, userId: USER_B }), null);
  await assert.rejects(escalations.decide({ id: created.id, decidedBy: '', decision: 'approved' }), /APPROVER_IDENTITY_REQUIRED/);
  const approved = await escalations.decide({ id: created.id, decidedBy: USER_B, decision: 'approved', note: 'verified' });
  assert.equal(approved.status, 'approved');
  assert.equal(approved.decidedBy, USER_B);
  await assert.rejects(escalations.decide({ id: created.id, decidedBy: USER_B, decision: 'rejected' }), /ESCALATION_NOT_PENDING_OR_EXPIRED/);

  const expired = await escalations.create({ userId: USER_A, reason: 'late request' });
  await pool.query(`update public.ai_support_escalations set expires_at = now() - interval '1 minute' where id = $1`, [expired.id]);
  await assert.rejects(escalations.decide({ id: expired.id, decidedBy: USER_B, decision: 'approved' }), /ESCALATION_NOT_PENDING_OR_EXPIRED/);
  assert.ok((await escalations.expireStale()) >= 1);
  assert.equal((await escalations.get({ id: expired.id, userId: USER_A })).status, 'expired');
});

function listingJob(key, overrides = {}) {
  return validateIngestion({
    requestedBy: USER_A,
    sourceType: 'listing_media',
    storagePath: 'listings/hall-a/photo.png',
    mimeType: 'image/png',
    bytes: 4096,
    checksum: 'a'.repeat(64),
    listingId: 'hall-a',
    idempotencyKey: key,
    ...overrides,
  }).value;
}

test('real PostgreSQL: ingestion idempotency, atomic claim, rollback and retry backoff', async () => {
  const first = await ingestion.enqueue(listingJob('real-key-1'));
  assert.equal(first.idempotent, false);
  const duplicate = await ingestion.enqueue(listingJob('real-key-1'));
  assert.equal(duplicate.idempotent, true);
  assert.equal(duplicate.job.id, first.job.id);

  await ingestion.enqueue(listingJob('real-key-2'));
  const claims = await Promise.all([ingestion.claimNext(), ingestion.claimNext()]);
  const ids = claims.filter(Boolean).map((job) => job.id);
  assert.equal(new Set(ids).size, ids.length, 'concurrent claims must never return the same job');

  assert.equal((await ingestion.fail(ids[0], 'EXTRACTION_FAILED')), 'queued');
  const retryRow = await pool.query('select status, attempts, next_attempt_at from public.ai_knowledge_ingestion_jobs where id = $1', [ids[0]]);
  assert.equal(retryRow.rows[0].status, 'queued');
  assert.equal(Number(retryRow.rows[0].attempts), 1);
  assert.ok(new Date(retryRow.rows[0].next_attempt_at).getTime() > Date.now(), 'retry must be delayed by backoff');

  await ingestion.enqueue(listingJob('real-key-rollback'));
  const client = await pool.connect();
  let rolledBackId;
  try {
    await client.query('begin');
    const claimed = await client.query(
      `update public.ai_knowledge_ingestion_jobs
          set status='processing', attempts=attempts+1
        where id in (select id from public.ai_knowledge_ingestion_jobs where status='queued' order by created_at limit 1)
        returning id`,
    );
    assert.equal(claimed.rows.length, 1);
    rolledBackId = claimed.rows[0].id;
    await client.query('rollback');
  } finally {
    client.release();
  }
  const rolledBack = await pool.query('select status from public.ai_knowledge_ingestion_jobs where id = $1', [rolledBackId]);
  assert.equal(rolledBack.rows[0].status, 'queued', 'a rolled-back claim must not stay processing');

  await pool.query(`update public.ai_knowledge_ingestion_jobs set next_attempt_at = now() - interval '1 second' where id = $1`, [ids[0]]);
  const reclaimed = await ingestion.claimNext();
  assert.equal(reclaimed.id, ids[0]);
  assert.equal(reclaimed.attempts, 2);
  await ingestion.complete(reclaimed.id);
  assert.equal((await ingestion.get({ id: reclaimed.id, requestedBy: USER_A })).status, 'completed');
  const snapshot = await ingestion.statusSnapshot();
  assert.equal(typeof snapshot.completed, 'number');
});

test('real PostgreSQL: worker indexes listing media and isolates tenant ownership', async () => {
  resetIngestionWorkerMetricsForTests();
  const provider = createEmbeddingProvider({ provider: 'deterministic', dimensions: 768 });
  const processor = createDefaultIngestionProcessor(pool, provider);
  const worker = new KnowledgeIngestionWorker({ repository: ingestion, processor, concurrency: 2 });

  await ingestion.enqueue(listingJob('worker-real-1'));
  const summary = await worker.runOnce({ maxJobs: 5 });
  assert.ok(summary.completed >= 1);
  const embedding = await pool.query('select embedding_model, embedding_dimensions from public.ai_listing_embeddings where listing_id = $1', ['hall-a']);
  assert.equal(embedding.rows[0].embedding_dimensions, 768);
  // Use the exact indexed content so the deterministic test embedding produces
  // a positive cosine similarity; the real Ollama path is exercised separately.
  const indexedContent = ['Grand Function Hall', 'venues', 'venue-banquet', 'Function Halls',
    'Hyderabad', 'Madhapur', 'Large hall with parking'].join('\n');
  const rows = await searchPublishedRagListings(pool, {
    queryText: indexedContent,
    queryEmbedding: (await provider.embed([indexedContent]))[0],
    matchThreshold: 0,
    matchCount: 5,
  });
  assert.ok(rows.some((row) => row.id === 'hall-a'));

  // A job for another tenant's listing must fail closed, never index it.
  const foreign = validateIngestion({
    requestedBy: USER_A, sourceType: 'listing_media', storagePath: 'listings/hall-b/photo.png',
    mimeType: 'image/png', bytes: 2048, checksum: 'b'.repeat(64), listingId: 'hall-b', idempotencyKey: 'worker-real-foreign',
  }).value;
  const foreignJob = await ingestion.enqueue(foreign);
  const foreignSummary = await worker.runOnce({ maxJobs: 5 });
  assert.ok(foreignSummary.requeued >= 1);
  assert.equal(foreignJob.job.status, 'queued');
  const foreignEmbedding = await pool.query('select 1 from public.ai_listing_embeddings where listing_id = $1', ['hall-b']);
  assert.equal(foreignEmbedding.rows.length, 0);

  // Documents require an extractor; they must fail with a stable code, not hang.
  const document = validateIngestion({
    requestedBy: USER_A, sourceType: 'document', storagePath: `knowledge/${USER_A}/policy.pdf`,
    mimeType: 'application/pdf', bytes: 1024, checksum: 'c'.repeat(64), idempotencyKey: 'worker-real-doc',
  }).value;
  await ingestion.enqueue(document);
  const docSummary = await worker.runOnce({ maxJobs: 5 });
  assert.ok(docSummary.requeued >= 1);
});

test('real PostgreSQL: concurrent workers claim distinct jobs and complete each once', async () => {
  resetIngestionWorkerMetricsForTests();
  const provider = createEmbeddingProvider({ provider: 'deterministic', dimensions: 768 });
  const processed = [];
  const processor = {
    async process(job) {
      processed.push(job.id);
      await createDefaultIngestionProcessor(pool, provider).process(job);
    },
  };
  for (let index = 0; index < 4; index += 1) {
    await ingestion.enqueue(validateIngestion({
      requestedBy: USER_A, sourceType: 'listing_media', storagePath: `listings/hall-a/photo-${index}.png`,
      mimeType: 'image/png', bytes: 1024, checksum: 'd'.repeat(64), listingId: 'hall-a',
      idempotencyKey: `concurrent-worker-${index}`,
    }).value);
  }
  const workerA = new KnowledgeIngestionWorker({ repository: ingestion, processor, concurrency: 2 });
  const workerB = new KnowledgeIngestionWorker({
    repository: new KnowledgeIngestionRepository(pool), processor, concurrency: 2,
  });
  const [summaryA, summaryB] = await Promise.all([workerA.runOnce({ maxJobs: 8 }), workerB.runOnce({ maxJobs: 8 })]);
  assert.equal(processed.length, new Set(processed).size, 'a job must never be processed twice');
  assert.equal(summaryA.completed + summaryB.completed, 4);
});

test('real PostgreSQL: documents are extracted, chunked, retrievable and tenant-scoped', async () => {
  const text = 'BookOurSpace refund policy. Refunds require an authorised review and are processed after checkout inspection. '
    + 'Security deposit is refundable after checkout inspection. '.repeat(12);
  const bytes = Buffer.from(text);
  const checksum = crypto.createHash('sha256').update(bytes).digest('hex');
  const job = await ingestion.enqueue(validateIngestion({
    requestedBy: USER_A, sourceType: 'document', storagePath: `knowledge/${USER_A}/policy.txt`,
    mimeType: 'text/plain', bytes: bytes.length, checksum, idempotencyKey: 'document-real-1',
  }).value);
  const provider = createEmbeddingProvider({ provider: 'deterministic', dimensions: 768 });
  const processor = createDocumentIngestionProcessor({ pool, provider, readObject: async () => bytes });
  await processor.process(job.job);
  await ingestion.complete(job.job.id);

  const documents = await pool.query('select id, chunk_count, total_chars, content_sha256 from public.ai_knowledge_documents where job_id = $1', [job.job.id]);
  assert.equal(documents.rows.length, 1);
  assert.ok(documents.rows[0].chunk_count >= 1);
  assert.equal(documents.rows[0].content_sha256, checksum);
  const chunks = await pool.query('select chunk_index, content, vector_dims(embedding) as dims from public.ai_knowledge_document_chunks where document_id = $1 order by chunk_index', [documents.rows[0].id]);
  assert.equal(chunks.rows.length, documents.rows[0].chunk_count);
  assert.ok(chunks.rows.every((row) => row.dims === 768));
  assert.match(chunks.rows[0].content, /refund/i);

  // Idempotent re-run replaces chunks without duplicating the document.
  await processor.process(job.job);
  const afterRerun = await pool.query('select count(*)::int as docs from public.ai_knowledge_documents where job_id = $1', [job.job.id]);
  assert.equal(afterRerun.rows[0].docs, 1);
  const chunkCount = await pool.query('select count(*)::int as count from public.ai_knowledge_document_chunks where document_id = $1', [documents.rows[0].id]);
  assert.equal(chunkCount.rows[0].count, documents.rows[0].chunk_count);

  const [queryEmbedding] = await provider.embed(['refund policy security deposit']);
  const retrieved = await pool.query(
    'select document_id, chunk_index, content, relevance_score from public.search_ai_knowledge_chunks($1::vector,$2,5,$3)',
    [JSON.stringify(queryEmbedding), 'refund policy security deposit', USER_A],
  );
  assert.ok(retrieved.rows.length >= 1);
  assert.equal(retrieved.rows[0].document_id, documents.rows[0].id);
  const foreignRetrieval = await pool.query(
    'select document_id from public.search_ai_knowledge_chunks($1::vector,$2,5,$3)',
    [JSON.stringify(queryEmbedding), 'refund policy security deposit', USER_B],
  );
  assert.equal(foreignRetrieval.rows.length, 0);

  const visible = await asRole(USER_A, async (client) => (await client.query('select count(*)::int as count from public.ai_knowledge_documents')).rows[0].count);
  const hidden = await asRole(USER_B, async (client) => (await client.query('select count(*)::int as count from public.ai_knowledge_documents')).rows[0].count);
  assert.ok(visible >= 1);
  assert.equal(hidden, 0);

  // A tampered object fails closed and is retried, never indexed.
  const badJob = await ingestion.enqueue(validateIngestion({
    requestedBy: USER_A, sourceType: 'document', storagePath: `knowledge/${USER_A}/bad.txt`,
    mimeType: 'text/plain', bytes: bytes.length, checksum: 'f'.repeat(64), idempotencyKey: 'document-real-bad',
  }).value);
  await assert.rejects(processor.process(badJob.job), /DOCUMENT_CHECKSUM_MISMATCH/);
});

test('real PostgreSQL: RLS limits authenticated users to their own rows and denies writes', async () => {
  const memoryA = await conversations.getOrCreate({ userId: USER_A });
  const memoryB = await conversations.getOrCreate({ userId: USER_B });
  await conversations.appendTurn({ conversationId: memoryA.id, userId: USER_A, role: 'user', content: 'A only', intent: 'discovery' });
  await conversations.appendTurn({ conversationId: memoryB.id, userId: USER_B, role: 'user', content: 'B only', intent: 'discovery' });

  const visibleA = await asRole(USER_A, async (client) => {
    const conversationsRows = await client.query('select id from public.ai_conversations order by id');
    const messagesRows = await client.query('select content from public.ai_conversation_messages');
    return { ids: conversationsRows.rows.map((row) => row.id), messages: messagesRows.rows.map((row) => row.content) };
  });
  assert.ok(visibleA.ids.includes(memoryA.id));
  assert.equal(visibleA.ids.includes(memoryB.id), false, 'user A must never see user B conversations');
  assert.deepEqual(visibleA.messages, ['A only']);

  await assert.rejects(asRole(USER_A, async (client) => {
    await client.query(`insert into public.ai_conversations (id, user_id) values (gen_random_uuid(), $1)`, [USER_A]);
  }), /permission denied|new row violates row-level security/i);
  await assert.rejects(asRole(USER_A, async (client) => {
    await client.query(`update public.ai_conversations set summary = 'tampered' where user_id = $1`, [USER_A]);
  }), /permission denied/i);

  const grants = await pool.query(
    `select table_name, privilege_type from information_schema.role_table_grants
      where grantee = 'authenticated' and table_name like 'ai_%' order by table_name, privilege_type`,
  );
  for (const row of grants.rows) {
    const table = String(row.table_name);
    if (['ai_conversations', 'ai_conversation_messages', 'ai_support_escalations', 'ai_knowledge_ingestion_jobs'].includes(table)) {
      assert.equal(row.privilege_type, 'SELECT', `${table} must be read-only for authenticated`);
    }
  }

  // No client write policy exists either; anonymous callers have no grants.
  const anon = await pool.query(
    `select count(*)::int as count from information_schema.role_table_grants
      where grantee = 'anon' and table_name like 'ai_%'`,
  );
  assert.equal(anon.rows[0].count, 0);
});
