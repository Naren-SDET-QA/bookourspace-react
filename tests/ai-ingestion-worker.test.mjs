import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KnowledgeIngestionRepository,
  validateIngestion,
} from '../src/server/ai/knowledgeIngestion.ts';
import {
  KnowledgeIngestionWorker,
  getIngestionWorkerMetrics,
  resetIngestionWorkerMetricsForTests,
} from '../src/server/ai/ingestionWorker.ts';

function workerPool() {
  const rows = [];
  return {
    rows,
    async query(text, params = []) {
      const sql = String(text).replace(/\s+/g, ' ').trim().toLowerCase();
      if (sql.startsWith('insert into public.ai_knowledge_ingestion_jobs')) {
        const [id, requestedBy, sourceType, storagePath, mimeType, bytes, checksum, listingId, maxAttempts, idempotencyKey] = params;
        const row = {
          id, requested_by: requestedBy, source_type: sourceType, storage_path: storagePath,
          mime_type: mimeType, bytes, checksum, listing_id: listingId, status: 'queued',
          attempts: 0, max_attempts: maxAttempts, idempotency_key: idempotencyKey,
          next_attempt_at: new Date().toISOString(),
          created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        };
        rows.push(row);
        return { rows: [row] };
      }
      if (sql.startsWith('update public.ai_knowledge_ingestion_jobs set status = \'processing\'')) {
        const next = rows.find((row) => (row.status === 'queued' || (row.status === 'failed' && row.attempts < row.max_attempts))
          && new Date(row.next_attempt_at).getTime() <= Date.now());
        if (!next) return { rows: [] };
        next.status = 'processing'; next.attempts += 1;
        return { rows: [next] };
      }
      if (sql.startsWith('update public.ai_knowledge_ingestion_jobs set status = \'completed\'')) {
        const row = rows.find((item) => item.id === params[0]);
        if (row) row.status = 'completed';
        return { rows: [] };
      }
      if (sql.startsWith('update public.ai_knowledge_ingestion_jobs set status = case')) {
        const row = rows.find((item) => item.id === params[0]);
        if (!row) return { rows: [] };
        row.last_error_code = params[1];
        if (row.attempts < row.max_attempts) row.status = 'queued';
        else row.status = 'failed';
        row.next_attempt_at = new Date(Date.now() + 85_000).toISOString();
        return { rows: [{ status: row.status }] };
      }
      if (sql.startsWith('update public.ai_knowledge_ingestion_jobs') && sql.includes('worker_interrupted')) {
        const stale = rows.filter((row) => row.status === 'processing');
        for (const row of stale) row.status = 'queued';
        return { rows: stale.map((row) => ({ id: row.id })) };
      }
      if (sql.startsWith('select status, count(*)')) {
        const counts = {};
        for (const row of rows) counts[row.status] = (counts[row.status] ?? 0) + 1;
        return { rows: Object.entries(counts).map(([status, count]) => ({ status, count })) };
      }
      throw new Error(`UNEXPECTED_SQL: ${text}`);
    },
  };
}

function jobInput(idempotencyKey) {
  return validateIngestion({
    requestedBy: '00000000-0000-4000-8000-0000000000aa',
    sourceType: 'listing_media',
    storagePath: 'listings/hall-1/photo.png',
    mimeType: 'image/png',
    bytes: 2048,
    checksum: 'a'.repeat(64),
    listingId: 'hall-1',
    idempotencyKey,
  }).value;
}

test('worker processes a bounded batch once and records metrics', async () => {
  resetIngestionWorkerMetricsForTests();
  const repository = new KnowledgeIngestionRepository(workerPool());
  await repository.enqueue(jobInput('worker-key-1'));
  await repository.enqueue(jobInput('worker-key-2'));
  const processed = [];
  const worker = new KnowledgeIngestionWorker({
    repository,
    concurrency: 2,
    processor: { async process(job) { processed.push(job.id); } },
  });
  const summary = await worker.runOnce({ maxJobs: 10 });
  assert.equal(summary.claimed, 2);
  assert.equal(summary.completed, 2);
  assert.equal(summary.failed, 0);
  assert.equal(processed.length, 2);
  assert.deepEqual(summary.statuses, { queued: 0, processing: 0, completed: 2, failed: 0 });
  const metrics = getIngestionWorkerMetrics();
  assert.equal(metrics.runs, 1);
  assert.equal(metrics.completed, 2);
  assert.equal(metrics.failed, 0);
});

test('worker bounds batch size and honours max jobs', async () => {
  resetIngestionWorkerMetricsForTests();
  const repository = new KnowledgeIngestionRepository(workerPool());
  for (let index = 0; index < 5; index += 1) await repository.enqueue(jobInput(`bounded-key-${index}`));
  let processed = 0;
  const worker = new KnowledgeIngestionWorker({
    repository,
    concurrency: 4,
    processor: { async process() { processed += 1; } },
  });
  const summary = await worker.runOnce({ maxJobs: 2 });
  assert.equal(summary.claimed, 2);
  assert.equal(processed, 2);
});

test('worker retries failures with bounded attempts and records failure codes', async () => {
  resetIngestionWorkerMetricsForTests();
  const repository = new KnowledgeIngestionRepository(workerPool());
  await repository.enqueue(jobInput('retry-key-1'));
  let attempts = 0;
  const worker = new KnowledgeIngestionWorker({
    repository,
    concurrency: 1,
    processor: { async process() { attempts += 1; throw new Error('LISTING_NOT_PUBLISHED'); } },
  });
  const first = await worker.runOnce({ maxJobs: 5 });
  assert.equal(first.requeued, 1);
  assert.equal(first.failed, 0);
  // Backoff must elapse before the next claim.
  const immediate = await worker.runOnce({ maxJobs: 5 });
  assert.equal(immediate.claimed, 0);

  const pool = repository['pool'];
  pool.rows[0].next_attempt_at = new Date(Date.now() - 1000).toISOString();
  const second = await worker.runOnce({ maxJobs: 5 });
  assert.equal(second.requeued, 1);
  pool.rows[0].next_attempt_at = new Date(Date.now() - 1000).toISOString();
  const third = await worker.runOnce({ maxJobs: 5 });
  assert.equal(third.failed, 1);
  assert.equal(attempts, 3);
  assert.equal(getIngestionWorkerMetrics().failureCodes.LISTING_NOT_PUBLISHED, 3);
});

test('worker recovers interrupted processing jobs and never reuses a claim twice', async () => {
  const repository = new KnowledgeIngestionRepository(workerPool());
  await repository.enqueue(jobInput('recover-key-1'));
  const claimed = await repository.claimNext();
  assert.equal(claimed.status, 'processing');
  const recovered = await repository.recoverStaleProcessing(0);
  assert.equal(recovered, 1);
  const reclaimed = await repository.claimNext();
  assert.equal(reclaimed.id, claimed.id);
  assert.equal(reclaimed.attempts, 2);
});

test('worker processor errors never leak into job error codes', async () => {
  const repository = new KnowledgeIngestionRepository(workerPool());
  await repository.enqueue(jobInput('safe-error-key-1'));
  const worker = new KnowledgeIngestionWorker({
    repository,
    processor: { async process() { throw new Error('OLLAMA failed with token ghp_secret123'); } },
  });
  await worker.runOnce({ maxJobs: 1 });
  assert.equal(repository['pool'].rows[0].last_error_code, 'INGESTION_PROCESSING_FAILED');
});
