#!/usr/bin/env node
/**
 * Phase 3 production-configuration readiness check (no deployment, no hosted
 * connection). Verifies AI optionality and fail-closed behaviour on a
 * disposable PostgreSQL cluster, plus the production environment contract.
 *
 * Output: docs/ai/PHASE3_PRODUCTION_READINESS_RESULTS.json
 */
import fs from 'node:fs';
import express from 'express';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { Pool } from 'pg';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';
import { registerMultiAgentSearchApi } from '../src/server/ai/multiAgentSearchApi.ts';
import { registerEnterpriseAiApi } from '../src/server/ai/enterpriseApi.ts';
import { ConversationRepository } from '../src/server/ai/conversationRepository.ts';
import { EscalationRepository } from '../src/server/ai/escalationRepository.ts';
import { KnowledgeIngestionRepository } from '../src/server/ai/knowledgeIngestion.ts';
import { createEmbeddingProvider } from '../src/server/ai/embeddingProvider.ts';

const USER = '00000000-0000-4000-8000-0000000000aa';
const ADMIN = '00000000-0000-4000-8000-0000000000cc';
const OUTPUT = 'docs/ai/PHASE3_PRODUCTION_READINESS_RESULTS.json';

const ENV_CONTRACT = [
  ['BOS_ENABLE_LIVE_RAG', 'explicit AI enable flag (unset ⇒ AI disabled)'],
  ['OLLAMA_BASE_URL', 'local Ollama endpoint (defaults to localhost)'],
  ['OLLAMA_LLM_MODEL', 'qwen model tag (defaults to qwen2.5:3b)'],
  ['OLLAMA_EMBED_MODEL', 'embedding model tag (defaults to nomic-embed-text)'],
  ['BOS_LISTINGS_DATABASE_URL', 'PostgreSQL target for RAG/memory/approvals'],
  ['VITE_SUPABASE_URL', 'Supabase project URL for storage/auth'],
  ['SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY', 'server-only Storage reader for documents'],
  ['BOS_AI_MAINTENANCE_CONFIRM', 'required only for scheduled maintenance on production/hosted'],
];

function envPresence() {
  return ENV_CONTRACT.map(([name, purpose]) => {
    if (name.includes('|')) {
      const [first, second] = name.split('|');
      return { name, purpose, present: Boolean(process.env[first] || process.env[second]) };
    }
    return { name, purpose, present: Boolean(process.env[name]) };
  });
}

async function startApp({ pool, conversations, escalations, ingestion, env = {}, withCoreRoute = false }) {
  const app = express();
  app.use(express.json());
  if (withCoreRoute) app.get('/api/health', (_req, res) => res.json({ ok: true, core: 'available' }));
  registerMultiAgentSearchApi(app, {
    pool,
    provider: createEmbeddingProvider({ provider: 'deterministic', dimensions: 768 }),
    llm: { model: 'disabled-in-config-check', async checkAvailable() { throw new Error('AI_DISABLED_FOR_CONFIG_CHECK'); }, async generate() { throw new Error('AI_DISABLED_FOR_CONFIG_CHECK'); } },
    env: { BOS_ENABLE_LIVE_RAG: '1', ...env },
    resolveSubject: (req) => (req.headers['x-test-user'] ? String(req.headers['x-test-user']) : null),
    conversations,
    deadlineMs: 5000,
  });
  registerEnterpriseAiApi(app, {
    pool,
    conversations,
    escalations,
    ingestion,
    resolveSubject: (req) => (req.headers['x-test-user'] ? String(req.headers['x-test-user']) : null),
    isAdmin: (req) => req.headers['x-test-admin'] === '1',
  });
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((resolve) => server.close(resolve)) };
}

async function call(origin, path, { method = 'POST', user = USER, admin = false, body } = {}) {
  const response = await fetch(`${origin}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(user ? { 'x-test-user': user } : {}), ...(admin ? { 'x-test-admin': '1' } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
}

async function main() {
  const checks = [];
  const record = (check, detail) => { checks.push({ check, pass: detail.pass !== false, ...detail }); };

  // Static env contract (names only, never values).
  record('environment-contract', { entries: envPresence(), pass: true });

  const db = await startDisposablePostgres({ dirPrefix: 'bos-phase3-prod.', database: 'phase3_prod' });
  const pool = new Pool({ connectionString: db.url });
  try {
    await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', 'utf8'));
    await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql', 'utf8'));
    await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql', 'utf8'));
    await pool.query(`insert into auth.users (id,email) values ($1,'u@test'),($2,'a@test') on conflict (id) do nothing`, [USER, ADMIN]);
    const conversations = new ConversationRepository(pool);
    const escalations = new EscalationRepository(pool);
    const ingestion = new KnowledgeIngestionRepository(pool);

    const app = await startApp({ pool, conversations, escalations, ingestion, withCoreRoute: true });
    try {
      record('auth-required', {
        ...(await call(app.origin, '/api/ai/multi-agent-search', { user: null, body: { query: 'refund policy' } })),
        pass: (await call(app.origin, '/api/ai/multi-agent-search', { user: null, body: { query: 'refund policy' } })).status === 401,
      });
      const policy = await call(app.origin, '/api/ai/multi-agent-search', { body: { query: 'what is the refund policy?' } });
      record('policy-works-without-model', { status: policy.status, intent: policy.body.intent, sources: policy.body.sources, pass: policy.status === 200 && policy.body.intent === 'policy' });
      const memory = await pool.query('select count(*)::int as count from public.ai_conversations where user_id = $1', [USER]);
      record('persistent-memory-available', { conversations: memory.rows[0].count, pass: memory.rows[0].count >= 1 });
      const userDecision = await call(app.origin, '/api/ai/escalations', { body: { reason: 'refund', requestedAction: 'refund' } });
      const decisionId = userDecision.body.escalation?.id;
      const forbidden = await call(app.origin, `/api/ai/escalations/${decisionId}/decision`, { body: { decision: 'approved' } });
      const admin = await call(app.origin, `/api/ai/escalations/${decisionId}/decision`, { admin: true, body: { decision: 'approved' } });
      record('admin-only-approval', { createStatus: userDecision.status, userDecisionStatus: forbidden.status, adminStatus: admin.status, pass: userDecision.status === 201 && forbidden.status === 403 && admin.status === 200 });
    } finally { await app.close(); }

    // AI disabled must not affect core routes.
    const disabled = await startApp({ pool, conversations, escalations, ingestion, env: { BOS_ENABLE_LIVE_RAG: '0' }, withCoreRoute: true });
    try {
      const ai = await call(disabled.origin, '/api/ai/multi-agent-search', { body: { query: 'refund policy' } });
      const core = await call(disabled.origin, '/api/health', { method: 'GET' });
      record('ai-disabled-core-available', { aiStatus: ai.status, aiError: ai.body.error, coreStatus: core.status, pass: ai.status === 503 && core.status === 200 });
    } finally { await disabled.close(); }
  } finally { await pool.end(); db.stop(); }

  // Missing migration: enterprise features fail closed, AI policy still answers
  // with in-memory memory so a missing AI migration cannot break core flows.
  const bare = await startDisposablePostgres({ dirPrefix: 'bos-phase3-prod-bare.', database: 'phase3_prod_bare' });
  const barePool = new Pool({ connectionString: bare.url });
  try {
    await barePool.query(`create extension if not exists vector`);
    const conversations = new ConversationRepository(barePool);
    const app = await startApp({
      pool: barePool, conversations,
      escalations: new EscalationRepository(barePool), ingestion: new KnowledgeIngestionRepository(barePool),
      withCoreRoute: true,
    });
    try {
      const policy = await call(app.origin, '/api/ai/multi-agent-search', { body: { query: 'what is the refund policy?' } });
      const escalation = await call(app.origin, '/api/ai/escalations', { body: { reason: 'help' } });
      const metrics = await call(app.origin, '/api/ai/metrics', { method: 'GET', admin: true });
      record('missing-migration-fail-closed', {
        policyStatus: policy.status, memoryMode: policy.body.memory,
        escalationStatus: escalation.status, metricsStatus: metrics.status,
        pass: policy.status === 200 && policy.body.memory === 'ephemeral' && escalation.status === 503 && metrics.status === 200,
      });
    } finally { await app.close(); }
  } finally { await barePool.end(); bare.stop(); }

  const result = {
    generatedAt: new Date().toISOString(),
    verdict: checks.every((check) => check.pass) ? 'PASS' : 'FAIL',
    checks,
    rollbackReadiness: 'Additive migrations only; down-migration drops the AI tables (reverse FK order). Rollback rehearsal in PHASE2_MIGRATION_REVIEW_RESULTS.json left zero objects.',
    rlsReadiness: 'RLS owner predicates, authenticated SELECT-only and anon-no-grants verified against PostgreSQL 17 in PHASE2_MIGRATION_REVIEW_RESULTS.json and tests/ai-enterprise-db-integration.test.mjs.',
  };
  fs.writeFileSync(OUTPUT, JSON.stringify(result, null, 2));
  console.log('PRODUCTION_READINESS_JSON_START');
  console.log(JSON.stringify(result, null, 2));
  console.log('PRODUCTION_READINESS_JSON_END');
}

main().catch((error) => { console.error(error); process.exit(1); });
