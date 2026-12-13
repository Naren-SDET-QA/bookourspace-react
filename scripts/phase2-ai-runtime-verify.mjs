#!/usr/bin/env node
/**
 * Phase 2 real-runtime verification for the enterprise RAG API.
 *
 * Uses a disposable PostgreSQL 17 + pgvector cluster, real local Ollama
 * (qwen2.5:3b + nomic-embed-text) and the actual Express API handlers. It never
 * calls a paid provider and never touches hosted Supabase.
 *
 * Usage: npx tsx scripts/phase2-ai-runtime-verify.mjs
 * Evidence written to docs/ai/PHASE2_RUNTIME_VERIFICATION.json
 */
import fs from 'node:fs';
import express from 'express';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { Pool } from 'pg';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';
import { createEmbeddingProvider } from '../src/server/ai/embeddingProvider.ts';
import { createOllamaLlm } from '../src/server/ai/localOllama.ts';
import { upsertListingEmbedding } from '../src/server/ai/ragRepository.ts';
import { registerMultiAgentSearchApi } from '../src/server/ai/multiAgentSearchApi.ts';
import { registerEnterpriseAiApi } from '../src/server/ai/enterpriseApi.ts';
import { ConversationRepository } from '../src/server/ai/conversationRepository.ts';
import { EscalationRepository } from '../src/server/ai/escalationRepository.ts';
import { KnowledgeIngestionRepository } from '../src/server/ai/knowledgeIngestion.ts';

const USER = '00000000-0000-4000-8000-0000000000aa';
const OTHER = '00000000-0000-4000-8000-0000000000bb';
const ADMIN = '00000000-0000-4000-8000-0000000000cc';
const EVIDENCE_PATH = 'docs/ai/PHASE2_RUNTIME_VERIFICATION.json';

const embeddings = createEmbeddingProvider({ provider: 'ollama', timeoutMs: 30000 });
const realLlm = createOllamaLlm({ timeoutMs: 90000 });
const evidence = { startedAt: new Date().toISOString(), checks: [], measurements: {} };

function record(check, detail) {
  evidence.checks.push({ check, ...detail });
  console.log(`[check] ${check}: ${JSON.stringify(detail)}`);
}

function countingLlm(inner, options = {}) {
  const counter = { generate: 0, checkAvailable: 0, forceAnswers: options.forceAnswers || null };
  counter.llm = {
    model: `${inner.model || 'qwen2.5:3b'}-wrapped`,
    async checkAvailable() {
      counter.checkAvailable += 1;
      if (options.slowCheckMs) await new Promise((resolve) => setTimeout(resolve, options.slowCheckMs));
      return inner.checkAvailable();
    },
    async generate(prompt, system) {
      counter.generate += 1;
      if (counter.forceAnswers) {
        const index = Math.min(counter.generate - 1, counter.forceAnswers.length - 1);
        return counter.forceAnswers[index];
      }
      if (options.delayMs) await new Promise((resolve) => setTimeout(resolve, options.delayMs));
      return inner.generate(prompt, system);
    },
  };
  return counter;
}

async function startApp({ pool, conversations, llm, env = {}, deadlineMs = 30000, ingestion, escalations, worker, includeCoreRoute = false, maxConcurrency = 8 }) {
  const app = express();
  app.use(express.json());
  if (includeCoreRoute) {
    app.get('/api/health', (_req, res) => res.json({ ok: true, core: 'available' }));
  }
  registerMultiAgentSearchApi(app, {
    pool,
    provider: embeddings,
    llm,
    env: { BOS_ENABLE_LIVE_RAG: '1', ...env },
    resolveSubject: (req) => (req.headers['x-test-user'] ? String(req.headers['x-test-user']) : null),
    conversations,
    deadlineMs,
    maxConcurrency,
  });
  registerEnterpriseAiApi(app, {
    pool,
    conversations,
    escalations,
    ingestion,
    worker,
    resolveSubject: (req) => (req.headers['x-test-user'] ? String(req.headers['x-test-user']) : null),
    isAdmin: (req) => req.headers['x-test-admin'] === '1',
  });
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function call(origin, path, { method = 'POST', user = USER, admin = false, body } = {}) {
  const started = Date.now();
  const response = await fetch(`${origin}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(user ? { 'x-test-user': user } : {}),
      ...(admin ? { 'x-test-admin': '1' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, body: payload, latencyMs: Date.now() - started };
}

async function main() {
  const db = await startDisposablePostgres({ dirPrefix: 'bos-phase2-runtime.', database: 'phase2_runtime' });
  const pool = new Pool({ connectionString: db.url, max: 8 });
  const instrumentation = { queries: [] };
  const instrumentedPool = {
    query: (text, params) => {
      instrumentation.queries.push(String(text));
      return pool.query(text, params);
    },
  };
  const conversations = new ConversationRepository(instrumentedPool);
  const escalations = new EscalationRepository(instrumentedPool);
  const ingestion = new KnowledgeIngestionRepository(instrumentedPool);
  const conversationsForApp = new ConversationRepository(pool);

  try {
    await pool.query(`create extension if not exists vector`);
    await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', 'utf8'));
    await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql', 'utf8'));
    await pool.query(`insert into auth.users (id,email) values ($1,'a@test'),($2,'b@test'),($3,'admin@test') on conflict (id) do nothing`, [USER, OTHER, ADMIN]);

    const listings = [
      ['hall-hyd-grand', 'Grand Function Hall Madhapur', 'venues', 'venue-banquet', 'Function Halls', 85000, 'day', { city: 'Hyderabad', area: 'Madhapur', capacity: 800, amenities: ['parking', 'catering'], description: 'Large air-conditioned function hall with parking and catering.' }],
      ['stay-hyd-budget', 'Budget Business Hotel Hitech City', 'hotel_stay', 'hotel', 'Business Hotel', 2500, 'night', { city: 'Hyderabad', area: 'Hitech City', capacity: 2, amenities: ['wifi'], description: 'Affordable business hotel.' }],
      ['class-hyd-neet', 'NEET Foundation Coaching Hyderabad', 'classes', 'class-neet', 'NEET Coaching', 15000, 'month', { city: 'Hyderabad', area: 'Kukatpally', capacity: 30, amenities: ['mock tests'], description: 'NEET foundation coaching with weekly mock tests.' }],
      ['movie-pushpa', 'Pushpa 2 The Rule', 'movies', 'movie', 'Action', 250, 'ticket', { city: 'Hyderabad', area: 'Madhapur', capacity: 1, amenities: ['imax'], description: 'Telugu action movie showtimes.' }],
    ];
    for (const [id, title, section, category, subcategory, price, unit, payload] of listings) {
      await pool.query(
        `insert into public.listings (id,owner_id,title,category_id,subcategory,entity_type,price,price_unit,status,payload)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9::jsonb)`,
        [id, USER, title, category, subcategory, section, price, unit, JSON.stringify(payload)],
      );
      await upsertListingEmbedding(pool, embeddings, {
        id, title, sectionType: section, categoryId: category, subcategory,
        city: payload.city, area: payload.area, price, priceUnit: unit,
        description: payload.description, amenities: payload.amenities, capacity: payload.capacity,
        published: true, sourceRef: `listing:${id}`,
      });
    }

    // 1. Model availability and embedding dimensions.
    await realLlm.checkAvailable();
    const [embedding] = await embeddings.embed(['function hall in hyderabad']);
    record('ollama-models', { qwenAvailable: true, llmModel: realLlm.model, embeddingDimensions: embedding.length, embeddingModel: embeddings.model });

    // 2. Happy path: discovery through the real API with real Qwen.
    const llmCounter = countingLlm(realLlm);
    const base = await startApp({ pool: instrumentedPool, conversations: conversationsForApp, llm: llmCounter.llm, escalations, ingestion });
    try {
      const discovery = await call(base.origin, '/api/ai/multi-agent-search', {
        body: { query: 'find a wedding function hall in Hyderabad', language: 'en', filters: { city: 'Hyderabad', sectionType: 'venues' } },
      });
      record('discovery-answer', {
        status: discovery.status,
        intent: discovery.body.intent,
        specialists: discovery.body.specialists,
        sources: (discovery.body.sources || []).map((source) => source.sourceRef),
        groundedAnswerLength: String(discovery.body.answer || '').length,
        memory: discovery.body.memory,
        evaluation: discovery.body.evaluation,
        latencyMs: discovery.latencyMs,
      });
      evidence.conversationId = discovery.body.conversationId;

      // 3. Policy/support must not retrieve listing evidence or call the model.
      const before = {
        retrievalQueries: instrumentation.queries.filter((sql) => sql.includes('search_ai_listing_embeddings')).length,
        llm: llmCounter.generate,
      };
      const policy = await call(base.origin, '/api/ai/multi-agent-search', { body: { query: 'what is your refund policy?', language: 'en' } });
      const support = await call(base.origin, '/api/ai/multi-agent-search', { body: { query: 'I need to talk to a human agent', language: 'en' } });
      const after = {
        retrievalQueries: instrumentation.queries.filter((sql) => sql.includes('search_ai_listing_embeddings')).length,
        llm: llmCounter.generate,
      };
      record('policy-support-no-retrieval', {
        policyStatus: policy.status, policyIntent: policy.body.intent, policySources: policy.body.sources,
        supportStatus: support.status, supportIntent: support.body.intent, escalationRecommended: support.body.escalationRecommended,
        retrievalDelta: after.retrievalQueries - before.retrievalQueries, llmDelta: after.llm - before.llm,
      });

      // 4. Unsupported query: honest insufficient evidence, no model call.
      const llmBeforeUnsupported = llmCounter.generate;
      const unsupported = await call(base.origin, '/api/ai/multi-agent-search', { body: { query: 'helicopter charter in Dubai', language: 'en' } });
      record('insufficient-evidence', {
        status: unsupported.status,
        insufficientEvidence: unsupported.body.insufficientEvidence,
        sources: unsupported.body.sources,
        llmCallsDuringRequest: llmCounter.generate - llmBeforeUnsupported,
        answerPreview: String(unsupported.body.answer || '').slice(0, 120),
      });

      // 5. Persistent memory resume and cross-user rejection.
      const resumed = await call(base.origin, '/api/ai/multi-agent-search', {
        body: { query: 'show budget hotel in Hyderabad', language: 'en', conversationId: evidence.conversationId, filters: { city: 'Hyderabad', sectionType: 'hotel_stay' } },
      });
      const foreign = await call(base.origin, '/api/ai/multi-agent-search', {
        user: OTHER,
        body: { query: 'show budget hotel in Hyderabad', language: 'en', conversationId: evidence.conversationId },
      });
      const memoryRow = await pool.query('select count(*)::int as count from public.ai_conversation_messages where conversation_id = $1', [evidence.conversationId]);
      record('persistent-memory', {
        resumeStatus: resumed.status,
        sameConversation: resumed.body.conversationId === evidence.conversationId,
        memoryMode: resumed.body.memory,
        storedTurns: memoryRow.rows[0].count,
        foreignStatus: foreign.status,
        foreignError: foreign.body.error,
      });
    } finally {
      await base.close();
    }

    // 6. Evaluator rejects a policy-violating model answer (forced, deterministic).
    const forcedViolation = countingLlm(realLlm, { forceAnswers: ['Grand Function Hall booking is confirmed and your payment is successful.'] });
    const violationApp = await startApp({ pool: instrumentedPool, conversations: new ConversationRepository(pool), llm: forcedViolation.llm });
    try {
      const response = await call(violationApp.origin, '/api/ai/multi-agent-search', {
        body: { query: 'find a function hall in Hyderabad', filters: { city: 'Hyderabad', sectionType: 'venues' } },
      });
      record('evaluator-policy-rejection', {
        status: response.status,
        answerClaimsConfirmation: /booking is confirmed|payment is successful/i.test(String(response.body.answer || '')),
        usedDeterministicFallback: /only confirm what the published listings show/i.test(String(response.body.answer || '')),
        answerPreview: String(response.body.answer || '').slice(0, 160),
        llmCalls: forcedViolation.generate,
        evaluation: response.body.evaluation,
      });
    } finally {
      await violationApp.close();
    }

    // 7. Bounded regeneration: first answer ungrounded, second grounded.
    const forcedRetry = countingLlm(realLlm, { forceAnswers: ['It is quite nice.', 'Grand Function Hall Madhapur is a matching published option.'] });
    const retryApp = await startApp({ pool: instrumentedPool, conversations: new ConversationRepository(pool), llm: forcedRetry.llm });
    try {
      const response = await call(retryApp.origin, '/api/ai/multi-agent-search', {
        body: { query: 'find a function hall in Hyderabad', filters: { city: 'Hyderabad', sectionType: 'venues' } },
      });
      record('evaluator-bounded-regeneration', {
        status: response.status,
        llmCalls: forcedRetry.generate,
        answerMentionsSource: /Grand Function Hall/.test(String(response.body.answer || '')),
        answerPreview: String(response.body.answer || '').slice(0, 160),
        evaluation: response.body.evaluation,
      });
    } finally {
      await retryApp.close();
    }

    // 8. Timeout, Ollama-unavailable and AI-disabled fail closed; core route stays up.
    const slowLlm = countingLlm(realLlm, { delayMs: 4000 });
    const timeoutApp = await startApp({ pool: instrumentedPool, conversations: new ConversationRepository(pool), llm: slowLlm.llm, deadlineMs: 1200 });
    try {
      const response = await call(timeoutApp.origin, '/api/ai/multi-agent-search', { body: { query: 'find a function hall in Hyderabad', filters: { city: 'Hyderabad', sectionType: 'venues' } } });
      record('timeout', { status: response.status, error: response.body.error, latencyMs: response.latencyMs });
    } finally { await timeoutApp.close(); }

    const deadLlm = createOllamaLlm({ baseUrl: 'http://127.0.0.1:1', timeoutMs: 1500 });
    const deadApp = await startApp({
      pool: instrumentedPool, conversations: new ConversationRepository(pool), llm: deadLlm,
      includeCoreRoute: true,
    });
    try {
      const ai = await call(deadApp.origin, '/api/ai/multi-agent-search', { body: { query: 'find a function hall in Hyderabad' } });
      const core = await call(deadApp.origin, '/api/health', { method: 'GET' });
      record('ollama-unavailable', { aiStatus: ai.status, aiError: ai.body.error, coreStatus: core.status, coreBody: core.body });
    } finally { await deadApp.close(); }

    const disabledApp = await startApp({
      pool: instrumentedPool, conversations: new ConversationRepository(pool), llm: realLlm.llm || realLlm,
      env: { BOS_ENABLE_LIVE_RAG: '0' }, includeCoreRoute: true,
    });
    try {
      const ai = await call(disabledApp.origin, '/api/ai/multi-agent-search', { body: { query: 'find a function hall in Hyderabad' } });
      const core = await call(disabledApp.origin, '/api/health', { method: 'GET' });
      record('ai-disabled', { aiStatus: ai.status, aiError: ai.body.error, coreStatus: core.status });
    } finally { await disabledApp.close(); }

    // 9. Database connection failure is a safe 503 (no internals leak).
    const brokenPool = new Pool({ connectionString: 'postgres://postgres@127.0.0.1:1/does_not_exist', connectionTimeoutMillis: 800 });
    const brokenApp = await startApp({ pool: brokenPool, conversations: null, llm: null });
    try {
      const response = await call(brokenApp.origin, '/api/ai/multi-agent-search', { body: { query: 'find a function hall in Hyderabad' } });
      record('database-connection-failure', { status: response.status, error: response.body.error, leakedInternals: /127\.0\.0\.1|does_not_exist|password/i.test(JSON.stringify(response.body)) });
    } finally { await brokenApp.close(); await brokenPool.end().catch(() => {}); }

    // 10. Real escalation + human approval + unauthorized rejection.
    const adminApp = await startApp({ pool: instrumentedPool, conversations: new ConversationRepository(pool), llm: realLlm.llm || realLlm, escalations, ingestion });
    try {
      const created = await call(adminApp.origin, '/api/ai/escalations', {
        body: { reason: 'refund request', summary: 'charged twice', requestedAction: 'refund' },
      });
      const userDecision = await call(adminApp.origin, `/api/ai/escalations/${created.body.escalation?.id}/decision`, { body: { decision: 'approved' } });
      const adminDecision = await call(adminApp.origin, `/api/ai/escalations/${created.body.escalation?.id}/decision`, { admin: true, body: { decision: 'approved', note: 'verified duplicate' } });
      const reDecision = await call(adminApp.origin, `/api/ai/escalations/${created.body.escalation?.id}/decision`, { admin: true, body: { decision: 'rejected' } });
      record('human-approval-lifecycle', {
        createStatus: created.status,
        createState: created.body.escalation?.status,
        userDecisionStatus: userDecision.status,
        adminDecisionStatus: adminDecision.status,
        adminDecisionState: adminDecision.body.escalation?.status,
        reDecisionStatus: reDecision.status,
      });
    } finally { await adminApp.close(); }

    // 11. Rate/concurrency limit enforcement (maxConcurrency=1) with a slow model.
    const slowForLimit = countingLlm(realLlm, { delayMs: 2500 });
    const limitApp = await startApp({ pool: instrumentedPool, conversations: new ConversationRepository(pool), llm: slowForLimit.llm, maxConcurrency: 1 });
    try {
      const first = call(limitApp.origin, '/api/ai/multi-agent-search', { body: { query: 'find function hall in Hyderabad', filters: { city: 'Hyderabad', sectionType: 'venues' } } });
      await new Promise((resolve) => setTimeout(resolve, 400));
      const second = await call(limitApp.origin, '/api/ai/multi-agent-search', { body: { query: 'find function hall in Hyderabad' } });
      const firstResult = await first;
      record('rate-limit', { firstStatus: firstResult.status, secondStatus: second.status, secondError: second.body.error });
    } finally { await limitApp.close(); }

    // 11. Concurrency: 6 parallel real API requests bounded, no crashes.
    const concurrencyApp = await startApp({ pool: instrumentedPool, conversations: new ConversationRepository(pool), llm: realLlm.llm || realLlm });
    try {
      const startedAt = Date.now();
      const results = await Promise.all(Array.from({ length: 6 }, (_, index) => call(concurrencyApp.origin, '/api/ai/multi-agent-search', {
        body: { query: `find function halls in Hyderabad variant ${index}`, filters: { city: 'Hyderabad', sectionType: 'venues' } },
      })));
      record('concurrency', {
        requests: results.length,
        statuses: results.reduce((acc, item) => { acc[item.status] = (acc[item.status] ?? 0) + 1; return acc; }, {}),
        maxLatencyMs: Math.max(...results.map((item) => item.latencyMs)),
        totalMs: Date.now() - startedAt,
        memoryRssMb: Number((process.memoryUsage().rss / 1024 / 1024).toFixed(1)),
      });
    } finally { await concurrencyApp.close(); }

    evidence.measurements = {
      durationMs: Date.now() - new Date(evidence.startedAt).getTime(),
      processRssMb: Number((process.memoryUsage().rss / 1024 / 1024).toFixed(1)),
      cpuUsage: process.cpuUsage(),
    };
    evidence.completedAt = new Date().toISOString();
    fs.writeFileSync(EVIDENCE_PATH, JSON.stringify(evidence, null, 2));
    console.log('RUNTIME_JSON_START');
    console.log(JSON.stringify({ checks: evidence.checks.map((item) => ({ check: item.check, ...item })), measurements: evidence.measurements }, null, 2));
    console.log('RUNTIME_JSON_END');
  } finally {
    await pool.end();
    db.stop();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
