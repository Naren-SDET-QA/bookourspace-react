import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { ConversationRepository, sanitizePreferences } from '../src/server/ai/conversationRepository.ts';
import { EscalationRepository, isSensitiveAction } from '../src/server/ai/escalationRepository.ts';
import {
  ALLOWED_MIME_TYPES, KnowledgeIngestionRepository, MAX_INGESTION_BYTES, validateIngestion,
} from '../src/server/ai/knowledgeIngestion.ts';
import { registerEnterpriseAiApi } from '../src/server/ai/enterpriseApi.ts';
import fs from 'node:fs';

// ---------------------------------------------------------------------------
// Minimal in-memory SQL fakes: repositories are tested against their real SQL
// text and parameters without a live database.
// ---------------------------------------------------------------------------

function conversationPool() {
  const conversations = new Map();
  const messages = [];
  let sequence = 0;
  return {
    conversations, messages,
    async query(text, params = []) {
      const sql = String(text).replace(/\s+/g, ' ').trim().toLowerCase();
      if (sql.startsWith('insert into public.ai_conversations')) {
        const [id, userId, language, preferences] = params;
        const row = {
          id, user_id: userId, language, preferences: JSON.parse(String(preferences)),
          turns: 0, summary: '', updated_at: new Date().toISOString(),
          expires_at: new Date(Date.now() + 86400000).toISOString(),
        };
        conversations.set(id, row);
        return { rows: [row] };
      }
      if (sql.startsWith('select') && sql.includes('from public.ai_conversations') && sql.includes('where user_id = $1')) {
        const rows = [...conversations.values()].filter((item) => item.user_id === params[0]);
        return { rows: rows.slice(0, Number(params[1] || 20)) };
      }
      if (sql.startsWith('insert into public.ai_conversation_messages')) {
        const [conversationId, role, content, intent] = params;
        messages.push({ id: String(++sequence), conversation_id: conversationId, role, content, intent, created_at: new Date().toISOString() });
        return { rows: [] };
      }
      if (sql.startsWith('select') && sql.includes('from public.ai_conversation_messages')) {
        const [conversationId, userId] = params;
        const owner = [...conversations.values()].find((item) => item.id === conversationId && item.user_id === userId);
        if (!owner) return { rows: [] };
        return { rows: messages.filter((item) => item.conversation_id === conversationId).reverse().slice(0, 12) };
      }
      if (sql.startsWith('select') && sql.includes('from public.ai_conversations') && sql.includes('where id = $1 and user_id = $2')) {
        const [id, userId] = params;
        const row = [...conversations.values()].find((item) => item.id === id && item.user_id === userId);
        return { rows: row ? [row] : [] };
      }
      if (sql.startsWith('update public.ai_conversations') && sql.includes('turns = turns + 1')) {
        const [id, userId, summary] = params;
        const row = [...conversations.values()].find((item) => item.id === id && item.user_id === userId);
        if (row) { row.turns += 1; row.summary = String(summary || row.summary); row.updated_at = new Date().toISOString(); }
        return { rows: [] };
      }
      if (sql.startsWith('update public.ai_conversations') && sql.includes('turns = 0')) {
        const [id, userId] = params;
        const row = [...conversations.values()].find((item) => item.id === id && item.user_id === userId);
        if (row) { row.turns = 0; row.summary = ''; }
        return { rows: [] };
      }
      if (sql.startsWith('delete from public.ai_conversation_messages')) {
        const conversationId = params[0];
        for (let index = messages.length - 1; index >= 0; index -= 1) {
          if (messages[index].conversation_id === conversationId) messages.splice(index, 1);
        }
        return { rows: [] };
      }
      if (sql.startsWith('delete from public.ai_conversations where id = $1 and user_id = $2')) {
        const [id, userId] = params;
        const exists = [...conversations.values()].some((item) => item.id === id && item.user_id === userId);
        if (exists) conversations.delete(id);
        return { rows: exists ? [{ id }] : [] };
      }
      if (sql.startsWith('delete from public.ai_conversations') && sql.includes('expires_at <= now()')) {
        return { rows: [] };
      }
      throw new Error(`UNEXPECTED_SQL: ${text}`);
    },
  };
}

function escalationPool() {
  const rows = [];
  return {
    rows,
    async query(text, params = []) {
      const sql = String(text).replace(/\s+/g, ' ').trim().toLowerCase();
      const now = Date.now();
      if (sql.startsWith('insert into public.ai_support_escalations')) {
        const [id, userId, conversationId, reason, summary, requestedAction, hours] = params;
        const row = {
          id, user_id: userId, conversation_id: conversationId, reason, summary,
          requested_action: requestedAction, status: 'pending',
          created_at: new Date().toISOString(),
          expires_at: new Date(now + Number(hours) * 3600000).toISOString(),
        };
        rows.push(row);
        return { rows: [row] };
      }
      if (sql.startsWith('select * from public.ai_support_escalations where id = $1 and user_id = $2')) {
        return { rows: rows.filter((row) => row.id === params[0] && row.user_id === params[1]) };
      }
      if (sql.startsWith('select * from public.ai_support_escalations where user_id = $1')) {
        return { rows: rows.filter((row) => row.user_id === params[0]).slice(0, Number(params[1] || 20)) };
      }
      if (sql.startsWith("select * from public.ai_support_escalations where status = 'pending'")) {
        return { rows: rows.filter((row) => row.status === 'pending' && new Date(row.expires_at).getTime() > now) };
      }
      if (sql.startsWith('update public.ai_support_escalations set status = $2')) {
        const [id, status, decidedBy, note] = params;
        const row = rows.find((item) => item.id === id && item.status === 'pending' && new Date(item.expires_at).getTime() > now);
        if (!row) return { rows: [] };
        row.status = status; row.decided_by = decidedBy; row.decided_at = new Date().toISOString(); row.decision_note = note;
        return { rows: [row] };
      }
      if (sql.startsWith('update public.ai_support_escalations') && sql.includes("status = 'expired'")) {
        const expired = rows.filter((row) => row.status === 'pending' && new Date(row.expires_at).getTime() <= now);
        for (const row of expired) row.status = 'expired';
        return { rows: expired };
      }
      throw new Error(`UNEXPECTED_SQL: ${text}`);
    },
  };
}

function ingestionPool() {
  const rows = [];
  return {
    rows,
    async query(text, params = []) {
      const sql = String(text).replace(/\s+/g, ' ').trim().toLowerCase();
      if (sql.startsWith('insert into public.ai_knowledge_ingestion_jobs')) {
        const [id, requestedBy, sourceType, storagePath, mimeType, bytes, checksum, listingId, maxAttempts, idempotencyKey] = params;
        const duplicate = rows.some((row) => row.requested_by === requestedBy && row.idempotency_key === idempotencyKey);
        if (duplicate) return { rows: [] };
        const row = {
          id, requested_by: requestedBy, source_type: sourceType, storage_path: storagePath,
          mime_type: mimeType, bytes, checksum, listing_id: listingId, status: 'queued',
          attempts: 0, max_attempts: maxAttempts, idempotency_key: idempotencyKey,
          created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        };
        rows.push(row);
        return { rows: [row] };
      }
      if (sql.startsWith('select * from public.ai_knowledge_ingestion_jobs where requested_by = $1 and idempotency_key = $2')) {
        return { rows: rows.filter((row) => row.requested_by === params[0] && row.idempotency_key === params[1]) };
      }
      if (sql.startsWith('select * from public.ai_knowledge_ingestion_jobs where id = $1 and requested_by = $2')) {
        return { rows: rows.filter((row) => row.id === params[0] && row.requested_by === params[1]) };
      }
      if (sql.startsWith('select * from public.ai_knowledge_ingestion_jobs where requested_by = $1')) {
        return { rows: rows.filter((row) => row.requested_by === params[0]) };
      }
      if (sql.startsWith('update public.ai_knowledge_ingestion_jobs set status = \'processing\'')) {
        const next = rows.find((row) => row.status === 'queued' || (row.status === 'failed' && row.attempts < row.max_attempts));
        if (!next) return { rows: [] };
        next.status = 'processing'; next.attempts += 1;
        return { rows: [next] };
      }
      if (sql.startsWith('update public.ai_knowledge_ingestion_jobs set status = \'completed\'')) {
        const row = rows.find((item) => item.id === params[0]);
        if (row) { row.status = 'completed'; row.completed_at = new Date().toISOString(); }
        return { rows: [] };
      }
      if (sql.startsWith('update public.ai_knowledge_ingestion_jobs set status = case')) {
        const row = rows.find((item) => item.id === params[0]);
        if (!row) return { rows: [] };
        row.status = row.attempts < row.max_attempts ? 'queued' : 'failed';
        row.last_error_code = params[1];
        return { rows: [{ status: row.status }] };
      }
      if (sql.startsWith('delete from public.ai_knowledge_ingestion_jobs') && sql.includes('status = \'completed\'')) {
        return { rows: [] };
      }
      throw new Error(`UNEXPECTED_SQL: ${text}`);
    },
  };
}

test('conversation memory isolates users, resumes, resets and deletes', async () => {
  const repo = new ConversationRepository(conversationPool());
  const created = await repo.getOrCreate({ userId: 'user-a', language: 'te', preferences: { city: 'Hyderabad', password: 'secret' } });
  assert.equal(created.language, 'te');
  assert.deepEqual(created.preferences, { city: 'Hyderabad' });

  await repo.appendTurn({ conversationId: created.id, userId: 'user-a', role: 'user', content: 'halls in Hyderabad', intent: 'discovery' });
  await repo.appendTurn({ conversationId: created.id, userId: 'user-a', role: 'assistant', content: 'Top match: Grand Hall', intent: 'discovery' });
  const resumed = await repo.get({ conversationId: created.id, userId: 'user-a' });
  assert.equal(resumed.turns.length, 2);
  assert.equal(resumed.conversation.turns, 2);

  assert.equal(await repo.get({ conversationId: created.id, userId: 'user-b' }), null);
  await assert.rejects(repo.getOrCreate({ userId: 'user-b', conversationId: created.id }), /CONVERSATION_FORBIDDEN/);
  await assert.rejects(repo.appendTurn({ conversationId: created.id, userId: 'user-b', role: 'user', content: 'hijack', intent: 'discovery' }), /CONVERSATION_FORBIDDEN/);

  assert.equal(await repo.reset({ conversationId: created.id, userId: 'user-b' }), false);
  assert.equal(await repo.reset({ conversationId: created.id, userId: 'user-a' }), true);
  const afterReset = await repo.get({ conversationId: created.id, userId: 'user-a' });
  assert.equal(afterReset.turns.length, 0);

  assert.equal(await repo.delete({ conversationId: created.id, userId: 'user-b' }), false);
  assert.equal(await repo.delete({ conversationId: created.id, userId: 'user-a' }), true);
  assert.equal(await repo.get({ conversationId: created.id, userId: 'user-a' }), null);
  assert.deepEqual(sanitizePreferences({ city: 'Pune', reminders: true, maxBudget: 5000 }), { city: 'Pune', maxBudget: 5000 });
});

test('escalation lifecycle requires a human decision and rejects re-decisions', async () => {
  const repo = new EscalationRepository(escalationPool());
  const created = await repo.create({ userId: 'user-a', reason: 'refund request', summary: 'charged twice', requestedAction: 'refund' });
  assert.equal(created.status, 'pending');
  assert.equal(isSensitiveAction('refund'), true);

  assert.equal(await repo.get({ id: created.id, userId: 'user-b' }), null);
  await assert.rejects(repo.decide({ id: created.id, decidedBy: '', decision: 'approved' }), /APPROVER_IDENTITY_REQUIRED/);

  const approved = await repo.decide({ id: created.id, decidedBy: 'admin-1', decision: 'approved', note: 'verified duplicate' });
  assert.equal(approved.status, 'approved');
  assert.equal(approved.decidedBy, 'admin-1');
  await assert.rejects(repo.decide({ id: created.id, decidedBy: 'admin-1', decision: 'rejected' }), /ESCALATION_NOT_PENDING_OR_EXPIRED/);

  const other = await repo.create({ userId: 'user-a', reason: 'booking help', requestedAction: 'support' });
  assert.equal((await repo.listForUser('user-a')).length, 2);
  assert.equal((await repo.listPending()).length, 1);
  assert.equal((await repo.decide({ id: other.id, decidedBy: 'admin-1', decision: 'rejected' })).status, 'rejected');
});

test('expired escalations cannot be approved after expiry', async () => {
  const pool = escalationPool();
  const repo = new EscalationRepository(pool);
  const created = await repo.create({ userId: 'user-a', reason: 'policy question' });
  const row = pool.rows.find((item) => item.id === created.id);
  row.expires_at = new Date(Date.now() - 1000).toISOString();
  await assert.rejects(repo.decide({ id: created.id, decidedBy: 'admin-1', decision: 'approved' }), /ESCALATION_NOT_PENDING_OR_EXPIRED/);
  assert.equal(await repo.expireStale(), 1);
  assert.equal((await repo.get({ id: created.id, userId: 'user-a' })).status, 'expired');
});

test('ingestion validation enforces type, size, ownership, references and idempotency', async () => {
  const valid = validateIngestion({
    requestedBy: 'user-a',
    storagePath: 'knowledge/user-a/policy.pdf',
    mimeType: 'application/pdf',
    bytes: 2048,
    checksum: 'a'.repeat(64),
    idempotencyKey: 'ingest-key-1',
  });
  assert.equal(valid.ok, true);

  const wrongType = validateIngestion({
    requestedBy: 'user-a', storagePath: 'knowledge/user-a/file.exe', mimeType: 'application/x-msdownload',
    bytes: 1024, checksum: 'b'.repeat(64), idempotencyKey: 'ingest-key-2',
  });
  assert.equal(wrongType.errors.includes('UNSUPPORTED_FILE_TYPE'), true);

  const tooBig = validateIngestion({
    requestedBy: 'user-a', storagePath: 'knowledge/user-a/file.pdf', mimeType: 'application/pdf',
    bytes: MAX_INGESTION_BYTES + 1, checksum: 'c'.repeat(64), idempotencyKey: 'ingest-key-3',
  });
  assert.equal(tooBig.errors.includes('INVALID_FILE_SIZE'), true);

  const foreignPath = validateIngestion({
    requestedBy: 'user-a', storagePath: 'knowledge/user-b/file.pdf', mimeType: 'application/pdf',
    bytes: 1024, checksum: 'd'.repeat(64), idempotencyKey: 'ingest-key-4',
  });
  assert.equal(foreignPath.errors.includes('STORAGE_PATH_NOT_OWNED'), true);

  const bytesBody = validateIngestion({ requestedBy: 'user-a', content: 'raw-bytes' });
  assert.equal(bytesBody.errors.includes('FILE_BYTES_NOT_ACCEPTED'), true);

  const notOwner = validateIngestion({
    requestedBy: 'user-a', sourceType: 'listing_media', storagePath: 'listings/hall-9/photo.png',
    mimeType: 'image/png', bytes: 1024, checksum: 'e'.repeat(64), listingId: 'hall-9', idempotencyKey: 'ingest-key-5',
  }, { ownsListing: () => false });
  assert.equal(notOwner.errors.includes('LISTING_NOT_OWNED'), true);

  const pool = ingestionPool();
  const repo = new KnowledgeIngestionRepository(pool);
  const value = valid.value;
  const first = await repo.enqueue(value);
  assert.equal(first.idempotent, false);
  assert.equal(first.job.status, 'queued');
  const duplicate = await repo.enqueue(value);
  assert.equal(duplicate.idempotent, true);
  assert.equal(duplicate.job.id, first.job.id);
  assert.deepEqual(ALLOWED_MIME_TYPES.includes('application/pdf'), true);
});

test('ingestion jobs claim once, retry bounded and complete', async () => {
  const repo = new KnowledgeIngestionRepository(ingestionPool());
  const { job } = await repo.enqueue(validateIngestion({
    requestedBy: 'user-a', storagePath: 'knowledge/user-a/doc.txt', mimeType: 'text/plain',
    bytes: 1000, checksum: 'f'.repeat(64), idempotencyKey: 'job-key-1',
  }).value);

  const firstClaim = await repo.claimNext();
  assert.equal(firstClaim.id, job.id);
  assert.equal(firstClaim.status, 'processing');
  assert.equal(firstClaim.attempts, 1);
  assert.equal(await repo.claimNext(), null);

  assert.equal(await repo.fail(job.id, 'EXTRACTION_FAILED'), 'queued');
  const secondClaim = await repo.claimNext();
  assert.equal(secondClaim.attempts, 2);
  assert.equal(await repo.fail(job.id, 'EXTRACTION_FAILED'), 'queued');
  const thirdClaim = await repo.claimNext();
  assert.equal(thirdClaim.attempts, 3);
  assert.equal(await repo.fail(job.id, 'EXTRACTION_FAILED'), 'failed');
  assert.equal(await repo.claimNext(), null);
  assert.equal(await repo.get({ id: job.id, requestedBy: 'user-b' }), null);
  await repo.complete(job.id);
  assert.equal((await repo.get({ id: job.id, requestedBy: 'user-a' })).status, 'completed');
});

test('enterprise API: auth, admin-only approvals, metrics and ingestion validation', async () => {
  const conversations = new ConversationRepository(conversationPool());
  const escalations = new EscalationRepository(escalationPool());
  const ingestion = new KnowledgeIngestionRepository(ingestionPool());

  const app = express();
  app.use(express.json());
  registerEnterpriseAiApi(app, {
    conversations,
    escalations,
    ingestion,
    resolveSubject: (req) => (req.headers['x-test-user'] ? String(req.headers['x-test-user']) : null),
    isAdmin: (req) => req.headers['x-test-admin'] === '1',
  });
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const call = (path, options = {}) => fetch(`${origin}${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(options.headers || {}),
    },
  });

  try {
    assert.equal((await call('/api/ai/escalations', { method: 'POST', body: '{}' })).status, 401);

    const created = await call('/api/ai/escalations', {
      method: 'POST', headers: { 'x-test-user': 'user-a' },
      body: JSON.stringify({ reason: 'refund request', summary: 'charged twice', requestedAction: 'refund' }),
    });
    assert.equal(created.status, 201);
    const createdBody = await created.json();
    assert.equal(createdBody.requiresHumanApproval, true);
    assert.equal(createdBody.escalation.status, 'pending');

    const userDecision = await call(`/api/ai/escalations/${createdBody.escalation.id}/decision`, {
      method: 'POST', headers: { 'x-test-user': 'user-a' },
      body: JSON.stringify({ decision: 'approved' }),
    });
    assert.equal(userDecision.status, 403);

    const adminDecision = await call(`/api/ai/escalations/${createdBody.escalation.id}/decision`, {
      method: 'POST', headers: { 'x-test-user': 'admin-1', 'x-test-admin': '1' },
      body: JSON.stringify({ decision: 'approved', note: 'verified' }),
    });
    assert.equal(adminDecision.status, 200);
    assert.equal((await adminDecision.json()).escalation.status, 'approved');

    assert.equal((await call('/api/ai/metrics', { headers: { 'x-test-user': 'user-a' } })).status, 403);
    assert.equal((await call('/api/ai/metrics', { headers: { 'x-test-user': 'admin-1', 'x-test-admin': '1' } })).status, 200);

    const badIngest = await call('/api/ai/knowledge/ingest', {
      method: 'POST', headers: { 'x-test-user': 'user-a' },
      body: JSON.stringify({ storagePath: 'knowledge/user-a/x.exe', mimeType: 'application/x-msdownload', bytes: 10, checksum: 'z'.repeat(64), idempotencyKey: 'key-12345678' }),
    });
    assert.equal(badIngest.status, 400);
    assert.equal((await badIngest.json()).error, 'INGESTION_INVALID');

    const goodIngest = await call('/api/ai/knowledge/ingest', {
      method: 'POST', headers: { 'x-test-user': 'user-a' },
      body: JSON.stringify({ storagePath: 'knowledge/user-a/x.pdf', mimeType: 'application/pdf', bytes: 1024, checksum: 'a'.repeat(64), idempotencyKey: 'key-87654321' }),
    });
    assert.equal(goodIngest.status, 202);
    assert.equal((await goodIngest.json()).job.status, 'queued');

    const conversation = await conversations.getOrCreate({ userId: 'user-a' });
    const foreignRead = await call(`/api/ai/conversations/${conversation.id}`, { headers: { 'x-test-user': 'user-b' } });
    assert.equal(foreignRead.status, 404);
    const ownRead = await call(`/api/ai/conversations/${conversation.id}`, { headers: { 'x-test-user': 'user-a' } });
    assert.equal(ownRead.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('pending enterprise migration enables RLS and keeps AI tables server-write-only', () => {
  const migration = fs.readFileSync(
    new URL('../docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql', import.meta.url),
    'utf8',
  );
  for (const table of ['ai_conversations', 'ai_conversation_messages', 'ai_support_escalations', 'ai_knowledge_ingestion_jobs']) {
    assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(migration, new RegExp(`revoke all on table public\\.${table} from public, anon, authenticated`));
  }
  assert.match(migration, /user_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /requested_by = \(select auth\.uid\(\)\)/);
  assert.match(migration, /unique \(requested_by, idempotency_key\)/);
  assert.match(migration, /check \(status in \('pending','approved','rejected','expired'\)\)/);
  assert.doesNotMatch(migration, /grant\s+(insert|update|delete)[^;]*to\s+(anon|authenticated)/i);
  assert.match(migration, /grant select, insert, update, delete on table public\.ai_conversations to service_role/);
});
