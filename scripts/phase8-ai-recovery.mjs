#!/usr/bin/env node
/**
 * Phase 8 local recovery matrix against disposable PostgreSQL + local Ollama.
 * Never touches production or the shared development services.
 */
import express from 'express';
import { Pool } from 'pg';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';
import { createEmbeddingProvider } from '../src/server/ai/embeddingProvider.ts';
import { createOllamaLlm } from '../src/server/ai/localOllama.ts';
import { upsertListingEmbedding } from '../src/server/ai/ragRepository.ts';
import { registerMultiAgentSearchApi } from '../src/server/ai/multiAgentSearchApi.ts';

const OLLAMA = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
const evidence = { startedAt: new Date().toISOString(), steps: [], productionTouched: false };
const log = (message) => console.error(`[recovery] ${message}`);

function startApi(pool, options = {}) {
  const app = express();
  app.use(express.json());
  registerMultiAgentSearchApi(app, {
    pool,
    provider: options.provider ?? createEmbeddingProvider({ provider: 'ollama', baseUrl: options.ollamaBaseUrl || OLLAMA, timeoutMs: 8000, retries: 0 }),
    llm: options.llm ?? createOllamaLlm({ baseUrl: options.ollamaBaseUrl || OLLAMA, timeoutMs: 20000, retries: 0 }),
    env: { BOS_ENABLE_LIVE_RAG: '1' },
    resolveSubject: () => 'phase8-recovery',
    maxConcurrency: 4,
    deadlineMs: 25000,
  });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function call(api) {
  const started = performance.now();
  try {
    const response = await fetch(`${api.url}/api/ai/multi-agent-search`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'wedding hall in Hyderabad with parking', filters: { city: 'Hyderabad', sectionType: 'venues' } }),
    });
    const body = await response.json();
    return { status: response.status, error: body.error, sources: body.sources?.length ?? 0, ms: Math.round(performance.now() - started) };
  } catch (error) {
    return { status: 0, error: String(error?.name || error), ms: Math.round(performance.now() - started) };
  }
}

async function closeApi(api) {
  if (!api) return;
  api.server.closeAllConnections?.();
  await new Promise((resolve) => api.server.close(resolve));
}

async function main() {
  const db = await startDisposablePostgres({ dirPrefix: 'bos-phase8-recovery.', database: 'phase8_recovery' });
  let pool = new Pool({ connectionString: db.url, connectionTimeoutMillis: 3000 });
  pool.on('error', () => log('pool idle client disconnected'));
  let api;
  try {
    await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', 'utf8'));
    const ownerId = '00000000-0000-4000-8000-0000000000cc';
    await pool.query(`insert into auth.users (id, email) values ($1, 'recovery@example.test') on conflict (id) do nothing`, [ownerId]);
    const listing = { id: 'recovery-hall', title: 'Recovery Function Hall Hyderabad', sectionType: 'venues', categoryId: 'venue-banquet', subcategory: 'Function Halls', city: 'Hyderabad', area: 'Madhapur', price: 80000, priceUnit: 'day', capacity: 500, amenities: ['parking'], description: 'Wedding function hall with parking.' };
    await pool.query(`insert into public.listings (id,owner_id,title,category_id,subcategory,entity_type,price,price_unit,status,payload) values ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9::jsonb)`,
      [listing.id, ownerId, listing.title, listing.categoryId, listing.subcategory, listing.sectionType, listing.price, listing.priceUnit, JSON.stringify({ city: listing.city, area: listing.area, capacity: listing.capacity, amenities: listing.amenities, description: listing.description })]);
    await upsertListingEmbedding(pool, createEmbeddingProvider({ provider: 'ollama', baseUrl: OLLAMA }), { ...listing, tags: listing.amenities, highlights: [], published: true, sourceRef: `listing:${listing.id}` });

    api = await startApi(pool);
    log('baseline');
    evidence.steps.push({ step: 'baseline', ...(await call(api)) });

    // Ollama unavailable: same API shape, dependency pointed at a closed port.
    const down = await startApi(pool, { ollamaBaseUrl: 'http://127.0.0.1:9' });
    log('ollama_unavailable');
    evidence.steps.push({ step: 'ollama_unavailable', ...(await call(down)) });
    await closeApi(down);

    // Dependency returns: a fresh API instance against the same DB/Ollama.
    const recovered = await startApi(pool);
    log('ollama_recovered');
    evidence.steps.push({ step: 'ollama_recovered', ...(await call(recovered)) });
    await closeApi(recovered);

    // API process restart: close and start a new process-equivalent server.
    await closeApi(api);
    api = await startApi(pool);
    log('api_restart');
    evidence.steps.push({ step: 'api_restart', ...(await call(api)) });

    // PostgreSQL restart on the disposable cluster only.
    const pgData = `${db.tmpRoot}/pgdata`;
    log('postgres_restart');
    const restart = spawnSync('pg_ctl', ['-D', pgData, '-m', 'fast', '-w', 'restart', '-o', `-p ${db.port} -k /tmp -c listen_addresses=127.0.0.1`], { encoding: 'utf8', timeout: 30000 });
    evidence.steps.push({ step: 'postgres_restart', exitCode: restart.status });
    await new Promise((resolve) => setTimeout(resolve, 1000));
    log('postgres_recovered_same_pool');
    evidence.steps.push({ step: 'postgres_recovered_same_pool', ...(await call(api)) });
    // If a stale pooled client failed, retry once as a reconnecting process would.
    if (evidence.steps.at(-1).status !== 200) evidence.steps.push({ step: 'postgres_recovered_retry', ...(await call(api)) });

    // Timeout mapping (no external disruption).
    const timeoutApi = await startApi(pool, { provider: { model: 'timeout', dimensions: 768, async embed() { const error = new Error('The operation was aborted due to timeout'); error.name = 'TimeoutError'; throw error; } } });
    log('embedding_timeout');
    evidence.steps.push({ step: 'embedding_timeout', ...(await call(timeoutApi)) });
    await closeApi(timeoutApi);

    // Empty retrieval.
    await pool.query('delete from public.ai_listing_embeddings');
    log('empty_retrieval');
    evidence.steps.push({ step: 'empty_retrieval', ...(await call(api)) });
  } finally {
    await closeApi(api);
    await pool.end();
    db.stop();
    evidence.finishedAt = new Date().toISOString();
    console.log(JSON.stringify(evidence, null, 2));
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
