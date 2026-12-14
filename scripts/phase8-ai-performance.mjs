#!/usr/bin/env node
/**
 * Phase 8 local AI API performance harness.
 * Starts disposable PostgreSQL, seeds a small catalogue, and measures the real
 * Express route against local Ollama (nomic-embed-text + qwen2.5:3b).
 */
import express from 'express';
import { Pool } from 'pg';
import fs from 'node:fs';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';
import { createEmbeddingProvider } from '../src/server/ai/embeddingProvider.ts';
import { createOllamaLlm } from '../src/server/ai/localOllama.ts';
import { upsertListingEmbedding } from '../src/server/ai/ragRepository.ts';
import { registerMultiAgentSearchApi } from '../src/server/ai/multiAgentSearchApi.ts';

const LISTINGS = [
  { id: 'perf-hotel', title: 'Budget Business Hotel Hitech City', sectionType: 'hotel_stay', categoryId: 'hotel', subcategory: 'Business Hotel', city: 'Hyderabad', area: 'Hitech City', price: 2500, priceUnit: 'night', capacity: 2, amenities: ['wifi'], description: 'Affordable business hotel.' },
  { id: 'perf-hotel-2', title: 'Lakeview Boutique Hotel Hyderabad', sectionType: 'hotel_stay', categoryId: 'hotel', subcategory: 'Boutique Hotel', city: 'Hyderabad', area: 'Banjara Hills', price: 4500, priceUnit: 'night', capacity: 4, amenities: ['wifi', 'breakfast'], description: 'Boutique hotel near the lake.' },
  { id: 'perf-hall', title: 'Grand Function Hall Madhapur', sectionType: 'venues', categoryId: 'venue-banquet', subcategory: 'Function Halls', city: 'Hyderabad', area: 'Madhapur', price: 85000, priceUnit: 'day', capacity: 800, amenities: ['parking', 'catering'], description: 'Large function hall.' },
  { id: 'perf-class', title: 'NEET Foundation Coaching Hyderabad', sectionType: 'classes', categoryId: 'class-neet', subcategory: 'NEET Coaching', city: 'Hyderabad', area: 'Kukatpally', price: 15000, priceUnit: 'month', capacity: 30, amenities: ['faculty'], description: 'NEET coaching.' },
  { id: 'perf-movie', title: 'Pushpa 2 The Rule', sectionType: 'movies', categoryId: 'movie', subcategory: 'Action', city: 'Hyderabad', area: 'Madhapur', price: 250, priceUnit: 'ticket', amenities: [], description: 'Action movie.' },
];

const pct = (values, p) => { const sorted = [...values].sort((a, b) => a - b); return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]; };
const summary = (values) => ({
  count: values.length,
  min: Math.round(Math.min(...values)),
  avg: Math.round(values.reduce((a, b) => a + b, 0) / values.length),
  p50: Math.round(pct(values, 0.5)),
  p95: Math.round(pct(values, 0.95)),
  p99: Math.round(pct(values, 0.99)),
  max: Math.round(Math.max(...values)),
});

async function main() {
  const db = await startDisposablePostgres({ dirPrefix: 'bos-phase8-perf.', database: 'phase8_perf' });
  const pool = new Pool({ connectionString: db.url });
  try {
    await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', 'utf8'));
    const ownerId = '00000000-0000-4000-8000-0000000000bb';
    await pool.query(`insert into auth.users (id, email) values ($1, 'phase8perf@example.test') on conflict (id) do nothing`, [ownerId]);
    const embeddingTimes = [];
    const llmTimes = [];
    const baseProvider = createEmbeddingProvider({ provider: 'ollama', timeoutMs: 20000 });
    const baseLlm = createOllamaLlm({ timeoutMs: 60000 });
    const provider = { model: baseProvider.model, dimensions: baseProvider.dimensions, async embed(texts) { const start = performance.now(); const result = await baseProvider.embed(texts); embeddingTimes.push(performance.now() - start); return result; } };
    const llm = { model: baseLlm.model, checkAvailable: () => baseLlm.checkAvailable(), async generate(prompt, system) { const start = performance.now(); const result = await baseLlm.generate(prompt, system); llmTimes.push(performance.now() - start); return result; } };
    for (const listing of LISTINGS) {
      await pool.query(
        `insert into public.listings (id,owner_id,title,category_id,subcategory,entity_type,price,price_unit,status,payload)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9::jsonb)`,
        [listing.id, ownerId, listing.title, listing.categoryId, listing.subcategory, listing.sectionType, listing.price, listing.priceUnit,
          JSON.stringify({ city: listing.city, area: listing.area, capacity: listing.capacity, amenities: listing.amenities, description: listing.description })],
      );
      await upsertListingEmbedding(pool, baseProvider, { ...listing, tags: listing.amenities, highlights: [], published: true, sourceRef: `listing:${listing.id}` });
    }

    const app = express();
    app.use(express.json());
    registerMultiAgentSearchApi(app, {
      pool, provider, llm, env: { BOS_ENABLE_LIVE_RAG: '1' }, resolveSubject: () => 'phase8-perf-user', maxConcurrency: 50, deadlineMs: 60000,
    });
    const server = await new Promise((resolve) => { const instance = app.listen(0, () => resolve(instance)); });
    const address = server.address();
    const origin = `http://127.0.0.1:${address.port}`;
    const request = async () => {
      const start = performance.now();
      const response = await fetch(`${origin}/api/ai/multi-agent-search`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: 'budget hotel in Hyderabad under 5000', language: 'en', filters: { city: 'Hyderabad', sectionType: 'hotel_stay' } }),
      });
      const body = await response.json();
      return { ms: performance.now() - start, status: response.status, sources: body.sources?.length || 0 };
    };

    // Explicitly unload qwen so the first request measures model load.
    await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'qwen2.5:3b', messages: [{ role: 'user', content: 'x' }], stream: false, keep_alive: 0 }) }).catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const cold = await request();
    const warmup = [await request(), await request()];

    const cpuBefore = process.cpuUsage();
    const memBefore = process.memoryUsage();
    const sequentialTimes = [];
    const sequentialStatuses = {};
    for (let index = 0; index < 100; index += 1) {
      const result = await request();
      sequentialTimes.push(result.ms);
      sequentialStatuses[result.status] = (sequentialStatuses[result.status] || 0) + 1;
    }
    const cpuAfter = process.cpuUsage(cpuBefore);
    const memAfter = process.memoryUsage();
    const poolStats = { total: pool.totalCount, idle: pool.idleCount, waiting: pool.waitingCount };

    const concurrencyResults = {};
    for (const concurrency of [1, 5, 10, 25, 50]) {
      const count = 20;
      const results = [];
      const cpuStart = process.cpuUsage();
      const wallStart = performance.now();
      let sent = 0;
      while (sent < count) {
        const batch = Math.min(concurrency, count - sent);
        results.push(...await Promise.all(Array.from({ length: batch }, () => request())));
        sent += batch;
      }
      const wall = performance.now() - wallStart;
      const cpu = process.cpuUsage(cpuStart);
      concurrencyResults[concurrency] = {
        requests: count,
        wallMs: Math.round(wall),
        rps: Math.round((count / wall) * 1000),
        latency: summary(results.map((item) => item.ms)),
        statuses: [...new Set(results.map((item) => item.status))],
        cpuUserMs: Math.round(cpu.user / 1000),
        cpuSystemMs: Math.round(cpu.system / 1000),
      };
    }

    const ollamaState = await fetch('http://127.0.0.1:11434/api/ps').then((response) => response.json()).catch(() => null);
    console.log(JSON.stringify({
      coldFirstRequestMs: Math.round(cold.ms),
      warmupMs: warmup.map((item) => Math.round(item.ms)),
      sequential: summary(sequentialTimes),
      sequentialStatuses,
      embedding: summary(embeddingTimes),
      llm: summary(llmTimes),
      concurrency: concurrencyResults,
      cpuDuringSequential: { userMs: Math.round(cpuAfter.user / 1000), systemMs: Math.round(cpuAfter.system / 1000) },
      memory: { rssBeforeMb: Math.round(memBefore.rss / 1048576), rssAfterMb: Math.round(memAfter.rss / 1048576), heapAfterMb: Math.round(memAfter.heapUsed / 1048576) },
      pool: poolStats,
      ollama: ollamaState?.models?.map((model) => ({ name: model.name, sizeVram: model.size_vram, size: model.size })) || [],
      note: 'Local loopback, single Express process, local Ollama. Not a production SLO.',
    }, null, 2));
    server.close();
  } finally {
    await pool.end();
    db.stop();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
