import express from 'express';
import { Pool } from 'pg';
import { registerMultiAgentSearchApi } from '../src/server/ai/multiAgentSearchApi';
import { createEmbeddingProvider } from '../src/server/ai/embeddingProvider';
import { upsertListingEmbedding } from '../src/server/ai/ragRepository';

const pool = new Pool({ host: process.env.PGHOST ?? '127.0.0.1', port: Number(process.env.PGPORT), user: 'postgres', database: 'postgres' });
const ownerId = (await pool.query('select id from auth.users order by created_at limit 1')).rows[0]?.id;
if (!ownerId) throw new Error('NO_LOCAL_AUTH_OWNER');
await pool.query(`insert into public.listings (id, owner_id, title, category_id, subcategory, entity_type, price, price_unit, status, payload)
  values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
  on conflict (id) do nothing`, [
  'e2e-hall', ownerId, 'Vijayawada Wedding Hall', 'venues', 'wedding', 'venues', 200000, 'event', 'active',
  { city: 'Vijayawada', capacity: 600, amenities: ['parking', 'catering'], description: 'Wedding hall with parking and catering' },
]);
const provider = createEmbeddingProvider({ provider: 'ollama' });
await upsertListingEmbedding(pool, provider, { id: 'e2e-hall', title: 'Vijayawada Wedding Hall', categoryId: 'venues', subcategory: 'wedding', sectionType: 'venues', city: 'Vijayawada', area: '', price: 200000, priceUnit: 'event', published: true, tags: ['parking', 'catering'], highlights: [], amenities: ['parking', 'catering'], capacity: 600, description: 'Wedding hall with parking and catering', sourceRef: 'listing:e2e-hall' });
const app = express(); app.use(express.json()); registerMultiAgentSearchApi(app, { pool, env: { ...process.env, BOS_ENABLE_LIVE_RAG: '1' }, provider, resolveSubject: () => 'e2e-user' });
const server = await new Promise<import('node:http').Server>((resolve) => { const s = app.listen(0, () => resolve(s)); });
const address = server.address(); if (!address || typeof address === 'string') throw new Error('NO_SERVER_ADDRESS');
const requestStarted = Date.now();
const response = await fetch(`http://127.0.0.1:${address.port}/api/ai/multi-agent-search`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer disposable-test-token' }, body: JSON.stringify({ query: 'Find wedding halls in Vijayawada', matchThreshold: 0.1, filters: { city: 'Vijayawada', capacity: 500, amenities: ['parking'] } }) });
const body = await response.json() as { ok?: boolean; localAi?: boolean; retrieval?: { candidateCount?: number }; sources?: unknown[]; answer?: string };
console.log(JSON.stringify({ status: response.status, localAi: body.localAi, candidateCount: body.retrieval?.candidateCount, sources: body.sources?.length, answerLength: body.answer?.length, totalLatencyMs: Date.now() - requestStarted }));
server.close(); await pool.end();
if (response.status !== 200 || body.localAi !== true || !body.sources?.length || !body.answer) process.exitCode = 1;
